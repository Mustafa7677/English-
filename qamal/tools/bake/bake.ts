/**
 * Precomputes a level: light, visibility, navigation and radar.
 * Usage: node tools/bake/bake.ts [map ...] [--draft]
 * Output: public/maps/<id>.qmap (gzip). Deterministic for a given map.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { walkGrid, generateNav } from '../../src/Bots/navgen.ts';
import { mapHash, packBaked, type RawBake, type ViewCells } from '../../src/Maps/lightData.ts';
import { chunkKey, layoutLightmap } from '../../src/Maps/lightmap.ts';
import { PROPS } from '../../src/Maps/props.ts';
import { loadMap, MAP_IDS } from '../../src/Maps/registry.ts';
import type { MapData } from '../../src/Maps/types.ts';
import { material } from '../../src/Materials/library.ts';
import { MeshKit } from '../../src/Models/meshKit.ts';
import { dot, v3, type V3 } from '../../src/Physics/vec.ts';
import { MASK } from '../../src/Physics/surfaces.ts';
import { CollisionWorld } from '../../src/Physics/world.ts';
import { skyRadiance, sunDirection } from '../../src/Rendering/skyModel.ts';
import { buildBvh, Tracer } from './bvh.ts';
import type { Job, Shared } from './constants.ts';
import { drill } from './drill.ts';

const args = process.argv.slice(2), draft = args.includes('--draft'), ids = args.filter((a) => !a.startsWith('--')), T0 = Date.now();
const say = (s: string): void => console.log(`${((Date.now() - T0) / 1000).toFixed(1).padStart(6)} s  ${s}`);
const sab = (n: number, bytes = 4): SharedArrayBuffer => new SharedArrayBuffer(Math.max(1, n) * bytes);
const sharedF = (a: ArrayLike<number>): SharedArrayBuffer => { const b = sab(a.length); new Float32Array(b).set(a); return b; };
const sharedI = (a: ArrayLike<number>): SharedArrayBuffer => { const b = sab(a.length); new Int32Array(b).set(a); return b; };

async function bake(id: string): Promise<void> {
  const map = loadMap(id), world = new CollisionWorld(map.brushes), lay = layoutLightmap(map.faces), env = map.meta.env, sun = sunDirection(env);
  say(`${id}: ${map.faces.length} faces, ${map.props.length} props, lightmap ${lay.w}x${lay.h}`);

  // ---------------------------------------------------------------- geometry
  const keys: string[] = []; const chunkOf = (x: number, y: number): number => { const k = chunkKey(x, y); let i = keys.indexOf(k); if (i < 0) { i = keys.length; keys.push(k); } return i; };
  let nTri = 0, nVert = 0; for (const f of map.faces) nTri += f.p.length - 2; for (const d of map.details) { nTri += d.kit.idx.length / 3; nVert += d.kit.pos.length / 3; }
  const kits = map.props.map((p) => propKit(p.type, p.variant)); for (const k of kits) nTri += k.idx.length / 3;
  const v = new Float32Array(nTri * 9), kind = new Uint8Array(nTri), tid = new Int32Array(nTri), flag = new Uint8Array(nTri), alb = new Float32Array(nTri * 3), vid = new Int32Array(nTri * 3), chunk = new Uint8Array(nTri), owner = new Int32Array(nTri).fill(-2);
  const vPos = new Float32Array(nVert * 3), vNor = new Float32Array(nVert * 3), vMid = new Float32Array(nVert * 3), vArea = new Float32Array(nVert), pBox: number[][] = [], albedo = (m: string, t: ArrayLike<number>, o = 0): [number, number, number] => { const a = material(m).albedo; return [Math.min(0.88, a[0] * t[o]!), Math.min(0.88, a[1] * t[o + 1]!), Math.min(0.88, a[2] * t[o + 2]!)]; };
  let q = 0;
  const centre = (f: MapData['faces'][number]): V3 => { let x = 0, y = 0, z = 0; for (const p of f.p) { x += p.x; y += p.y; z += p.z; } const n = f.p.length; return v3(x / n, y / n, z / n); };
  map.faces.forEach((f, i) => {
    const a = albedo(f.mat, f.tint), b = albedo(f.mat2, [1, 1, 1]), w = f.mat2 === f.mat ? 0 : f.wear * 0.5, c = centre(f), ch = chunkOf(c.x, c.y);
    for (let k = 1; k < f.p.length - 1; k++, q++) { [f.p[0]!, f.p[k]!, f.p[k + 1]!].forEach((p, j) => { v[q * 9 + j * 3] = p.x; v[q * 9 + j * 3 + 1] = p.y; v[q * 9 + j * 3 + 2] = p.z; }); kind[q] = 0; tid[q] = i; chunk[q] = ch; for (let j = 0; j < 3; j++) alb[q * 3 + j] = a[j]! * (1 - w) + b[j]! * w; }
  });
  let vb = 0;
  for (const d of map.details) {
    const K = d.kit, n = K.pos.length / 3, [cx, cy] = d.key.split(',').map(Number) as [number, number], ch = chunkOf(cx * 700 + 1, cy * 700 + 1);
    vPos.set(K.pos, vb * 3); vNor.set(K.nor, vb * 3);
    for (let i = 0; i < K.idx.length; i += 3, q++) {
      for (let j = 0; j < 3; j++) { const p = K.idx[i + j]!; vid[q * 3 + j] = vb + p; for (let a = 0; a < 3; a++) v[q * 9 + j * 3 + a] = K.pos[p * 3 + a]!; }
      const V = (j: number, a: number): number => v[q * 9 + j * 3 + a]!, e = [0, 1, 2].map((a) => V(1, a) - V(0, a)), f = [0, 1, 2].map((a) => V(2, a) - V(0, a)), area = Math.hypot(e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!);
      for (let j = 0; j < 3; j++) { const p = vb + K.idx[i + j]!; vArea[p]! += area; for (let a = 0; a < 3; a++) vMid[p * 3 + a]! += ((V(0, a) + V(1, a) + V(2, a)) / 3) * area; }
      const p = K.idx[i]!, m = K.mats[p]!; kind[q] = 1; chunk[q] = ch; flag[q] = m === 'leaf' ? 1 : 0; alb.set(m === 'emissive' ? [0.3, 0.3, 0.3] : albedo(m, K.tint, p * 3), q * 3);
    }
    vb += n;
  }
  for (let i = 0; i < nVert; i++) for (let a = 0; a < 3; a++) vMid[i * 3 + a] = vArea[i]! > 1e-6 ? vMid[i * 3 + a]! / vArea[i]! : vPos[i * 3 + a]!;
  map.props.forEach((P, i) => {
    const K = kits[i]!, M = rotation(P.yaw, P.pitch, P.roll), ch = chunkOf(P.pos.x, P.pos.y), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; pBox.push(box);
    for (let k = 0; k < K.idx.length; k += 3, q++) {
      for (let j = 0; j < 3; j++) { const p = K.idx[k + j]! * 3, x = K.pos[p]! * P.scale, y = K.pos[p + 1]! * P.scale, z = K.pos[p + 2]! * P.scale; v[q * 9 + j * 3] = M[0]! * x + M[1]! * y + M[2]! * z + P.pos.x; v[q * 9 + j * 3 + 1] = M[3]! * x + M[4]! * y + M[5]! * z + P.pos.y; v[q * 9 + j * 3 + 2] = M[6]! * x + M[7]! * y + M[8]! * z + P.pos.z; for (let a = 0; a < 3; a++) { const e = v[q * 9 + j * 3 + a]!; box[a] = Math.min(box[a]!, e); box[a + 3] = Math.max(box[a + 3]!, e); } }
      const p = K.idx[k]!, m = K.mats[p]!; kind[q] = 2; tid[q] = i; owner[q] = i; chunk[q] = ch; flag[q] = m === 'leaf' ? 1 : 0;
      alb.set(m === 'emissive' ? [0.3, 0.3, 0.3] : albedo(m, [K.tint[p * 3]! * P.tint[0], K.tint[p * 3 + 1]! * P.tint[1], K.tint[p * 3 + 2]! * P.tint[2]]), q * 3);
    }
  });
  say(`${nTri} triangles, ${nVert} trim vertices, ${keys.length} chunks`);
  const B = buildBvh(v, nTri); say('tree built');
  const re = <T extends Uint8Array | Int32Array | Float32Array>(a: T, k: number): SharedArrayBuffer => { const b = new SharedArrayBuffer(a.byteLength), o = new (a.constructor as new (b: SharedArrayBuffer) => T)(b); for (let i = 0; i < nTri; i++) { const s = B.order[i]! * k; for (let j = 0; j < k; j++) o[i * k + j] = a[s + j]!; } return b; };

  // ---------------------------------------------------------------- shared inputs and outputs
  const fF = new Float32Array(map.faces.length * 16), fR = new Int32Array(map.faces.length * 4), pA = new Int32Array(map.faces.length * 2), poly: number[] = [], rise: number[] = [];
  map.faces.forEach((f, i) => { const a = (f.uvRot * Math.PI) / 180; fF.set([f.n.x, f.n.y, f.n.z, f.u.x, f.u.y, f.u.z, f.v.x, f.v.y, f.v.z, f.s0, f.t0, Math.max(1e-3, f.w), Math.max(1e-3, f.h), dot(f.p[0]!, f.n), Math.cos(a), Math.sin(a)], i * 16); fR.set([f.lm!.x, f.lm!.y, f.lm!.w, f.lm!.h], i * 4); pA.set([poly.length, f.p.length], i * 2); for (const p of f.p) { poly.push(dot(p, f.u), dot(p, f.v)); rise.push(dot(p, f.n) - dot(f.p[0]!, f.n)); } });
  // outlines must run counter-clockwise in face space for the inside test; the first corner stays, so the fan of triangles does too
  for (let i = 0; i < map.faces.length; i++) { const at = pA[i * 2]!, n = pA[i * 2 + 1]!; let A = 0; for (let k = 0; k < n; k++) { const a = at + k * 2, b = at + ((k + 1) % n) * 2; A += poly[a]! * poly[b + 1]! - poly[b]! * poly[a + 1]!; } if (A < 0) { const pts: number[] = [], up: number[] = []; for (let k = 0; k < n; k++) { const c = (n - k) % n; pts.push(poly[at + c * 2]!, poly[at + c * 2 + 1]!); up.push(rise[at / 2 + c]!); } for (let k = 0; k < n * 2; k++) poly[at + k] = pts[k]!; for (let k = 0; k < n; k++) rise[at / 2 + k] = up[k]!; } }
  const L: number[] = []; for (const l of map.lights) { const d = l.dir ?? v3(0, 0, -1), c = l.cone ? Math.cos((l.cone * Math.PI) / 180) : -1; L.push(l.pos.x, l.pos.y, l.pos.z, l.color[0] * l.power, l.color[1] * l.power, l.color[2] * l.power, l.radius, l.dir ? c : -1, d.x, d.y, d.z, 0); }
  const grid = walkGrid(world, map.spawns.map((s) => s.pos)), nav = generateNav(world, map); say(`navigation: ${grid.nodes.length} cells, ${nav.areas.length} areas, ${nav.spots.length} holding spots`);

  // view cells: every place a head can be
  const CS = 128, CZ = 96, b = map.bounds, cx0 = Math.floor(b.x0 / CS) * CS, cy0 = Math.floor(b.y0 / CS) * CS, cz0 = Math.floor(b.z0 / CZ) * CZ, nx = Math.ceil((b.x1 - cx0) / CS), ny = Math.ceil((b.y1 - cy0) / CS), nz = Math.ceil((b.z1 - cz0) / CZ), row = new Int32Array(nx * ny * nz).fill(-1), cAt: number[] = [];
  for (const n of grid.nodes) { const x = n.i * grid.cell, y = n.j * grid.cell; for (const [dx, dy] of [[-17, -17], [17, -17], [-17, 17], [17, 17]] as const) for (const dz of [10, 48, 96, 134]) { const i = Math.floor((x + dx - cx0) / CS), j = Math.floor((y + dy - cy0) / CS), k = Math.floor((n.z + dz - cz0) / CZ); if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue; const c = (k * ny + j) * nx + i; if (row[c]! < 0) { row[c] = cAt.length / 6; cAt.push(cx0 + i * CS, cy0 + j * CS, cz0 + k * CZ, CS, CZ, 0); } } }
  const stride = Math.ceil(keys.length / 8), nCell = cAt.length / 6;

  // light probes over the playable space
  const GS = 112, GZ = 80, zs = grid.nodes.map((n) => n.z), xs = grid.nodes.map((n) => n.i * grid.cell), ys = grid.nodes.map((n) => n.j * grid.cell), lo = (a: number[]): number => a.reduce((m, x) => Math.min(m, x), Infinity), hi = (a: number[]): number => a.reduce((m, x) => Math.max(m, x), -Infinity);
  const g = { x0: lo(xs) - 56, y0: lo(ys) - 56, z0: lo(zs) + 12, step: GS, stepZ: GZ, nx: Math.ceil((hi(xs) - lo(xs) + 112) / GS) + 1, ny: Math.ceil((hi(ys) - lo(ys) + 112) / GS) + 1, nz: Math.ceil((hi(zs) - lo(zs) + 170) / GZ) + 1 }, gAt: number[] = [];
  for (let k = 0; k < g.nz; k++) for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) gAt.push(g.x0 + i * GS, g.y0 + j * GS, g.z0 + k * GZ);
  // things are lit from places around their real outline: a carpet hangs below the nail it hangs on
  const pAt = pBox.flatMap(([x0, y0, z0, x1, y1, z1]) => [(x0! + x1!) / 2, (y0! + y1!) / 2, z0!, (x1! - x0!) / 2 + 10, (y1! - y0!) / 2 + 10, z1! - z0!]);
  const nT = lay.w * lay.h, P = map.props.length;
  const shared: Shared = {
    env, sun, nodes: B.nodes, tris: B.tris, kind: re(kind, 1), id: re(tid, 1), flags: re(flag, 1), owner: re(owner, 1), alb: re(alb, 3), vid: re(vid, 3), chunk: re(chunk, 1),
    face: sharedF(fF), rect: sharedI(fR), polyAt: sharedI(pA), poly: sharedF(poly), rise: sharedF(rise), lmW: lay.w, lmH: lay.h, vPos: sharedF(vPos), vNor: sharedF(vNor), vMid: sharedF(vMid), lights: sharedF(L),
    lmDir: sab(nT * 3), lmLamp: sab(nT * 3), lmInd: [sab(nT * 3), sab(nT * 3)], lmGrad: sab(nT * 2), lmAo: sab(nT), lmOk: sab(nT, 1), vDir: sab(nVert * 3), vLamp: sab(nVert * 3), vInd: [sab(nVert * 3), sab(nVert * 3)], vOk: sab(nVert, 1),
    pAt: sharedF(pAt), pSh: sab(P * 12), gAt: sharedF(gAt), gSh: sab(gAt.length * 4), gOk: sab(gAt.length / 3, 1), cAt: sharedF(cAt), cBits: sab(nCell * stride, 1), cStride: stride, counter: sab(1),
  };
  const workers = Array.from({ length: Math.max(1, cpus().length) }, () => new Worker(new URL('./worker.ts', import.meta.url), { workerData: shared }));
  const run = async (job: Job): Promise<void> => { Atomics.store(new Int32Array(shared.counter), 0, 0); await Promise.all(workers.map((w) => new Promise<void>((ok, no) => { w.once('message', () => { w.removeListener('error', no); ok(); }); w.once('error', no); w.postMessage(job); }))); say(`${job.job}${'rays' in job ? ` x${job.rays}` : ''} done`); };
  const F = (s: SharedArrayBuffer): Float32Array => new Float32Array(s), k = draft ? 0.35 : 1;
  // props start from plain sky light; everything else is solved
  const amb = [0, 0, 0]; skyRadiance(env, sun, 0, 0, 1, amb); { const s = F(shared.pSh); for (let i = 0; i < P; i++) for (let c = 0; c < 3; c++) s[i * 12 + c * 4] = amb[c]! * 1.2; }
  await run({ job: 'settle' }); await run({ job: 'direct' });
  await run({ job: 'gather', src: 0, rays: Math.round(36 * k), final: false }); fill(shared, 1, map, lay.w);
  await run({ job: 'props', src: 1, rays: 48 });
  await run({ job: 'gather', src: 1, rays: Math.round(48 * k), final: false }); fill(shared, 0, map, lay.w);
  await run({ job: 'props', src: 0, rays: 64 });
  await run({ job: 'gather', src: 0, rays: Math.round(200 * k), final: true }); fill(shared, 1, map, lay.w);
  await run({ job: 'props', src: 1, rays: 160 }); await run({ job: 'probes', src: 1, rays: 320 }); await run({ job: 'pvs', rays: 24000 });
  await Promise.all(workers.map((w) => w.terminate()));

  // ---------------------------------------------------------------- final light = lamps + bounced
  const lm = F(shared.lmInd[1]).slice(), lamp = F(shared.lmLamp), grad = F(shared.lmGrad).slice(), ao = F(shared.lmAo).slice();
  for (let r = 0; r < 2; r++) smooth(lm, grad, ao, map, lay.w, r + 1);
  for (let i = 0; i < lm.length; i++) lm[i]! += lamp[i]!;
  const vert = F(shared.vInd[1]).slice(), vl = F(shared.vLamp); for (let i = 0; i < vert.length; i++) vert[i]! += vl[i]!;

  // ---------------------------------------------------------------- visibility: a cell also sees what its neighbours see
  const raw = new Uint8Array(shared.cBits), bits = new Uint8Array(nCell * stride);
  for (let c = 0; c < row.length; c++) { const r = row[c]!; if (r < 0) continue; const i = c % nx, j = Math.floor(c / nx) % ny, kz = Math.floor(c / nx / ny); for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) { const x = i + dx, y = j + dy, z = kz + dz; if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue; const o = row[(z * ny + y) * nx + x]!; if (o < 0) continue; for (let s = 0; s < stride; s++) bits[r * stride + s]! |= raw[o * stride + s]!; } }
  let seen = 0; for (const x of bits) for (let y = x; y; y &= y - 1) seen++; say(`visibility: ${nCell} cells see ${(seen / nCell).toFixed(1)} of ${keys.length} chunks on average`);
  const cells: ViewCells = { x0: cx0, y0: cy0, z0: cz0, step: CS, stepZ: CZ, nx, ny, nz, row, stride, bits };

  // ---------------------------------------------------------------- reflection captures: greedy cover of walkable space
  const eyes = grid.nodes.filter((n, i) => i % 9 === 0 && !world.overlaps(v3(n.i * 16, n.j * 16, n.z + 76), 30, 30, 20, MASK.STATIC_SHADE)).map((n) => v3(n.i * 16, n.j * 16, n.z + 76)), targets = grid.nodes.filter((_, i) => i % 7 === 0).map((n) => v3(n.i * 16, n.j * 16, n.z + 60)), covered = new Uint8Array(targets.length), envs: number[] = [];
  const cover = eyes.map((e) => targets.map((t, i) => (Math.hypot(t.x - e.x, t.y - e.y, (t.z - e.z) * 2) < 620 && world.visible(e, t, MASK.STATIC_SHADE) ? i : -1)).filter((i) => i >= 0));
  for (let n = 0; n < 14; n++) { let best = -1, bs = 0; cover.forEach((c, i) => { let s = 0; for (const t of c) if (!covered[t]) s++; if (s > bs) { bs = s; best = i; } }); if (best < 0 || bs < targets.length * 0.006) break; for (const t of cover[best]!) covered[t] = 1; envs.push(eyes[best]!.x, eyes[best]!.y, eyes[best]!.z); }
  const nE = envs.length / 3, envOf = (p: V3): number => { let best = 0, bd = Infinity, any = 0, ad = Infinity; for (let i = 0; i < nE; i++) { const e = v3(envs[i * 3]!, envs[i * 3 + 1]!, envs[i * 3 + 2]!), d = Math.hypot(e.x - p.x, e.y - p.y, (e.z - p.z) * 2.2); if (d < ad) { ad = d; any = i; } if (d < bd && world.visible(p, e, MASK.STATIC_SHADE)) { bd = d; best = i; } } return bd < Infinity ? best : any; };
  const faceEnv = Uint8Array.from(map.faces, (f) => { const c = centre(f); return envOf(v3(c.x + f.n.x * 20, c.y + f.n.y * 20, c.z + f.n.z * 20)); }), propEnv = Uint8Array.from(map.props, (p) => envOf(v3(p.pos.x, p.pos.y, p.pos.z + 44)));
  const near = new Map<number, number>(), vertEnv = new Uint8Array(nVert); for (let i = 0; i < nVert; i++) { const x = vPos[i * 3]! + vNor[i * 3]! * 24, y = vPos[i * 3 + 1]! + vNor[i * 3 + 1]! * 24, z = vPos[i * 3 + 2]! + vNor[i * 3 + 2]! * 24, h = ((Math.floor(x / 64) + 512) * 1024 + (Math.floor(y / 64) + 512)) * 64 + Math.floor(z / 64) + 16; let e = near.get(h); if (e === undefined) { e = envOf(v3(x, y, z)); near.set(h, e); } vertEnv[i] = e; }
  say(`${nE} reflection captures`);

  // ---------------------------------------------------------------- radar picture: the lit floor as seen from above
  const tr = new Tracer(shared.nodes, shared.tris, new Uint8Array(shared.flags), new Int32Array(shared.owner)), SZ = 512, span = Math.max(hi(xs) - lo(xs), hi(ys) - lo(ys)) + 160, scale = span / SZ, rx = (lo(xs) + hi(xs)) / 2 - span / 2, ry = (lo(ys) + hi(ys)) / 2 - span / 2, top = new Map<number, number>(), low = new Map<number, number>();
  for (const n of grid.nodes) { const c = (n.i + 4096) * 8192 + n.j + 4096; top.set(c, Math.max(top.get(c) ?? -1e9, n.z)); low.set(c, Math.min(low.get(c) ?? 1e9, n.z)); }
  const kindT = new Uint8Array(shared.kind), idT = new Int32Array(shared.id), albT = new Float32Array(shared.alb), vidT = new Int32Array(shared.vid), dirL = F(shared.lmDir), dirV = F(shared.vDir), pS = F(shared.pSh);
  const picture = (z: Map<number, number>, only: boolean): Uint8Array | null => {
    const im = new Uint8Array(SZ * SZ * 4); let n = 0;
    for (let j = 0; j < SZ; j++) for (let i = 0; i < SZ; i++) {
      const x = rx + (i + 0.5) * scale, y = ry + span - (j + 0.5) * scale, c = (Math.round(x / 16) + 4096) * 8192 + Math.round(y / 16) + 4096, h = z.get(c); if (h === undefined || (only && top.get(c)! - h < 90)) continue;
      const t = tr.trace(x, y, h + 66, 0, 0, -1, 400), o = (j * SZ + i) * 4; if (t < 0) continue; n++; let E = [0, 0, 0]; const pz = h + 66 - tr.t;
      if (kindT[t] === 0) { const f = map.faces[idT[t]!]!, p = v3(x, y, pz), a = Math.round(((dot(p, f.u) - f.s0) / f.w) * (f.lm!.w - 1)), b2 = Math.round(((dot(p, f.v) - f.t0) / f.h) * (f.lm!.h - 1)), l = ((f.lm!.y + Math.max(0, Math.min(f.lm!.h - 1, b2))) * lay.w + f.lm!.x + Math.max(0, Math.min(f.lm!.w - 1, a))) * 3; E = [0, 1, 2].map((q2) => dirL[l + q2]! + lm[l + q2]! - lamp[l + q2]!); }
      else if (kindT[t] === 1) { const a = vidT[t * 3]! * 3; E = [0, 1, 2].map((q2) => dirV[a + q2]! + vert[a + q2]!); }
      else { const a = idT[t]! * 12, s = tr.trace(x, y, pz + 1, sun.x, sun.y, sun.z, 9000, true) < 0 ? sun.z * env.sunPower : 0; E = [0, 1, 2].map((q2) => pS[a + q2 * 4]! + pS[a + q2 * 4 + 3]! + s * env.sunColor[q2]!); }
      for (let q2 = 0; q2 < 3; q2++) { const l = ((albT[t * 3 + q2]! * E[q2]!) / Math.PI) * 0.9; im[o + q2] = Math.min(255, Math.pow(l / (1 + l), 1 / 2.2) * 255); }
      im[o + 3] = 255;
    }
    return n > 60 || !only ? im : null;
  };
  const upper = picture(top, false)!, lower = picture(low, true); say(`radar: ${SZ} px, ${scale.toFixed(2)} HU per pixel${lower ? ', two floors' : ''}`);

  nav.drills = drill(map, nav, world); say('throws tried out');
  const out: RawBake = { hash: mapHash(map), lmW: lay.w, lmH: lay.h, lm, grad, ao, vert, faceEnv, vertEnv, propEnv, props: F(shared.pSh).slice(), probes: { ...g, sh: F(shared.gSh).slice(), valid: new Uint8Array(shared.gOk).slice() }, envs: Float32Array.from(envs), cells, chunkKeys: keys, nav: nav.toFile(), radar: { x0: rx, y0: ry + span, scale, size: SZ, upper, lower } };
  const file = gzipSync(packBaked(out), { level: 9 }); mkdirSync('public/maps', { recursive: true }); writeFileSync(`public/maps/${id}.qmap`, file); say(`public/maps/${id}.qmap  ${(file.length / 1048576).toFixed(2)} MB`);
}

const kitCache = new Map<string, MeshKit>();
function propKit(type: string, variant: number): MeshKit {
  const key = `${type}|${variant % 5}`; let k = kitCache.get(key);
  if (!k) { const def = PROPS[type]!; k = new MeshKit(); def.build(k, 0, variant % 5); if (k.idx.length / 3 > 1800) { k = new MeshKit(); def.build(k, 1, variant % 5); } kitCache.set(key, k); }
  return k;
}
function rotation(yaw: number, pitch: number, roll: number): number[] {
  const D = Math.PI / 180, a = Math.cos(yaw * D), b = Math.sin(yaw * D), c = Math.cos(pitch * D), d = Math.sin(pitch * D), e = Math.cos(roll * D), f = Math.sin(roll * D);
  return [a * c, a * d * f - b * e, a * d * e + b * f, b * c, b * d * f + a * e, b * d * e - a * f, -d, c * f, c * e];
}

/** Replaces texels and vertices that lie inside other geometry with the average of their valid neighbours. */
function fill(S: Shared, dst: 0 | 1, map: MapData, W: number): void {
  const E = new Float32Array(S.lmInd[dst]), D = new Float32Array(S.lmDir), L = new Float32Array(S.lmLamp), G = new Float32Array(S.lmGrad), A = new Float32Array(S.lmAo), ok = new Uint8Array(S.lmOk), good = ok.slice();
  for (const f of map.faces) {
    const { x, y, w, h } = f.lm!;
    for (let r = 0; r < Math.max(w, h); r++) {
      const add: number[] = [];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const o = (y + j) * W + x + i; if (good[o]) continue; let n = 0; const s = new Float64Array(12);
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (i + a < 0 || j + b < 0 || i + a >= w || j + b >= h) continue; const p = o + b * W + a; if (!good[p]) continue; const k = a && b ? 0.5 : 1; n += k; for (let c = 0; c < 3; c++) { s[c]! += E[p * 3 + c]! * k; s[3 + c]! += D[p * 3 + c]! * k; s[6 + c]! += L[p * 3 + c]! * k; } s[9]! += G[p * 2]! * k; s[10]! += G[p * 2 + 1]! * k; s[11]! += A[p]! * k; }
        if (!n) continue; add.push(o); for (let c = 0; c < 3; c++) { E[o * 3 + c] = s[c]! / n; D[o * 3 + c] = s[3 + c]! / n; L[o * 3 + c] = s[6 + c]! / n; } G[o * 2] = s[9]! / n; G[o * 2 + 1] = s[10]! / n; A[o] = s[11]! / n;
      }
      if (!add.length) break; for (const o of add) good[o] = 1;
    }
  }
  const V = new Float32Array(S.vInd[dst]), VD = new Float32Array(S.vDir), VL = new Float32Array(S.vLamp), vo = new Uint8Array(S.vOk); let base = 0;
  for (const d of map.details) {
    const I = d.kit.idx, n = d.kit.pos.length / 3;
    for (let r = 0; r < 4; r++) {
      const s = new Map<number, number[]>();
      for (let i = 0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { const a = base + I[i + j]!; if (vo[a]) continue; for (let q = 1; q < 3; q++) { const b = base + I[i + ((j + q) % 3)]!; if (!vo[b]) continue; let t = s.get(a); if (!t) { t = new Array<number>(10).fill(0); s.set(a, t); } for (let c = 0; c < 3; c++) { t[c]! += V[b * 3 + c]!; t[3 + c]! += VD[b * 3 + c]!; t[6 + c]! += VL[b * 3 + c]!; } t[9]!++; } }
      if (!s.size) break; for (const [a, t] of s) { for (let c = 0; c < 3; c++) { V[a * 3 + c] = t[c]! / t[9]!; VD[a * 3 + c] = t[3 + c]! / t[9]!; VL[a * 3 + c] = t[6 + c]! / t[9]!; } vo[a] = 1; }
    }
    base += n;
  }
}

/** Removes sampling noise inside each face without blurring real light edges. */
function smooth(E: Float32Array, G: Float32Array, A: Float32Array, map: MapData, W: number, step: number): void {
  const K = [0.0625, 0.25, 0.375, 0.25, 0.0625];
  for (const f of map.faces) {
    const { x, y, w, h } = f.lm!; if (w < 4 && h < 4) continue; const oE = new Float32Array(w * h * 3), oG = new Float32Array(w * h * 2), oA = new Float32Array(w * h), lum = (o: number): number => Math.log2(E[o * 3]! * 0.21 + E[o * 3 + 1]! * 0.72 + E[o * 3 + 2]! * 0.07 + 0.002);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = (y + j) * W + x + i, l = lum(o); let n = 0; const s = [0, 0, 0, 0, 0, 0];
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const p = i + a * step, q = j + b * step; if (p < 0 || q < 0 || p >= w || q >= h) continue; const m = (y + q) * W + x + p, d = (lum(m) - l) / 0.28, k = K[a + 2]! * K[b + 2]! * Math.exp(-d * d); n += k; s[0]! += E[m * 3]! * k; s[1]! += E[m * 3 + 1]! * k; s[2]! += E[m * 3 + 2]! * k; s[3]! += G[m * 2]! * k; s[4]! += G[m * 2 + 1]! * k; s[5]! += A[m]! * k; }
      const t = j * w + i; for (let c = 0; c < 3; c++) oE[t * 3 + c] = s[c]! / n; oG[t * 2] = s[3]! / n; oG[t * 2 + 1] = s[4]! / n; oA[t] = s[5]! / n;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const o = (y + j) * W + x + i, t = j * w + i; for (let c = 0; c < 3; c++) E[o * 3 + c] = oE[t * 3 + c]!; G[o * 2] = oG[t * 2]!; G[o * 2 + 1] = oG[t * 2 + 1]!; A[o] = oA[t]!; }
  }
}
for (const id of ids.length ? ids : MAP_IDS) await bake(id);
