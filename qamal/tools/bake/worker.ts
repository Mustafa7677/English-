/**
 * Light transport worker. Light is solved by repeated gathering: every texel and trim vertex looks at the
 * scene, and what it sees was lit by the previous pass, so each pass adds one bounce.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { bendAt, faceSolve } from '../../src/Maps/lightmap.ts';
import { cross, dot, norm, v3 } from '../../src/Physics/vec.ts';
import { skyRadiance } from '../../src/Rendering/skyModel.ts';
import { Tracer } from './bvh.ts';
import { VBLOCK, type Job, type Shared } from './constants.ts';

const S = workerData as Shared;
const F32 = (b: SharedArrayBuffer): Float32Array => new Float32Array(b), I32 = (b: SharedArrayBuffer): Int32Array => new Int32Array(b), U8 = (b: SharedArrayBuffer): Uint8Array => new Uint8Array(b);
const kind = U8(S.kind), id = I32(S.id), alb = F32(S.alb), vid = I32(S.vid), chunk = U8(S.chunk), T = F32(S.tris), face = F32(S.face), rect = I32(S.rect), polyAt = I32(S.polyAt), poly = F32(S.poly), rise = F32(S.rise), vPos = F32(S.vPos), vNor = F32(S.vNor), vMid = F32(S.vMid), lights = F32(S.lights);
const LAMP = F32(S.lmLamp), VLAMP = F32(S.vLamp), lmDir = F32(S.lmDir), lmInd = [F32(S.lmInd[0]), F32(S.lmInd[1])] as const, lmGrad = F32(S.lmGrad), lmAo = F32(S.lmAo), lmOk = U8(S.lmOk), vDir = F32(S.vDir), vInd = [F32(S.vInd[0]), F32(S.vInd[1])] as const, vOk = U8(S.vOk), pAt = F32(S.pAt), pSh = F32(S.pSh), gAt = F32(S.gAt), gSh = F32(S.gSh), gOk = U8(S.gOk), cAt = F32(S.cAt), cBits = U8(S.cBits), counter = I32(S.counter);
const tr = new Tracer(S.nodes, S.tris, U8(S.flags), I32(S.owner)), W = S.lmW, FAR = 20000, sun = S.sun, sunE = S.env.sunColor.map((c) => c * S.env.sunPower) as [number, number, number], nF = face.length / 16, nV = vPos.length / 3, nL = lights.length / 12;

// sky lookup table over the octahedron
const N = 256, sky = new Float32Array(N * N * 3), tmp = [0, 0, 0];
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  let x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1; const z = 1 - Math.abs(x) - Math.abs(y), t = Math.max(-z, 0); x += x >= 0 ? -t : t; y += y >= 0 ? -t : t;
  const l = Math.hypot(x, y, z); skyRadiance(S.env, sun, x / l, y / l, z / l, tmp); sky.set(tmp, (j * N + i) * 3);
}

let Lr = 0, Lg = 0, Lb = 0, src = 0, tri = -1;
/** Radiance arriving from a direction. Returns the distance, negative when the ray hit the inside of something. */
function look(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, skip: number): number {
  const h = tr.trace(ox, oy, oz, dx, dy, dz, FAR, false, skip); tri = h;
  if (h < 0) {
    const m = 1 / (Math.abs(dx) + Math.abs(dy) + Math.abs(dz)); let x = dx * m, y = dy * m;
    if (dz < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b; }
    const i = Math.min(N - 1, ((x * 0.5 + 0.5) * N) | 0), j = Math.min(N - 1, ((y * 0.5 + 0.5) * N) | 0), o = (j * N + i) * 3;
    Lr = sky[o]!; Lg = sky[o + 1]!; Lb = sky[o + 2]!; return FAR;
  }
  const t = tr.t, k = kind[h]!, a = h * 3;
  if (tr.back && k !== 2) { Lr = Lg = Lb = 0; return -t; }
  let r = 0, g = 0, b = 0;
  if (k === 0) {
    const f = id[h]!, q = f * 16, e = f * 4, px = ox + dx * t, py = oy + dy * t, pz = oz + dz * t;
    const s = (px * face[q + 3]! + py * face[q + 4]! + pz * face[q + 5]! - face[q + 9]!) / face[q + 11]!, v = (px * face[q + 6]! + py * face[q + 7]! + pz * face[q + 8]! - face[q + 10]!) / face[q + 12]!;
    const w = rect[e + 2]!, l = rect[e + 3]!, i = Math.max(0, Math.min(w - 1, (s * (w - 1) + 0.5) | 0)), j = Math.max(0, Math.min(l - 1, (v * (l - 1) + 0.5) | 0)), o = ((rect[e + 1]! + j) * W + rect[e]! + i) * 3, I = lmInd[src]!;
    r = lmDir[o]! + I[o]!; g = lmDir[o + 1]! + I[o + 1]!; b = lmDir[o + 2]! + I[o + 2]!;
  } else if (k === 1) {
    const u = tr.u, v = tr.v, w = 1 - u - v, A = vid[a]! * 3, B = vid[a + 1]! * 3, C = vid[a + 2]! * 3, I = vInd[src]!;
    r = (vDir[A]! + I[A]!) * w + (vDir[B]! + I[B]!) * u + (vDir[C]! + I[C]!) * v; g = (vDir[A + 1]! + I[A + 1]!) * w + (vDir[B + 1]! + I[B + 1]!) * u + (vDir[C + 1]! + I[C + 1]!) * v; b = (vDir[A + 2]! + I[A + 2]!) * w + (vDir[B + 2]! + I[B + 2]!) * u + (vDir[C + 2]! + I[C + 2]!) * v;
  } else {
    const o = h * 9, p = id[h]! * 12; let nx = T[o + 4]! * T[o + 8]! - T[o + 5]! * T[o + 7]!, ny = T[o + 5]! * T[o + 6]! - T[o + 3]! * T[o + 8]!, nz = T[o + 3]! * T[o + 7]! - T[o + 4]! * T[o + 6]!; const m = (tr.back ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1); nx *= m; ny *= m; nz *= m;
    r = Math.max(0, pSh[p]! + pSh[p + 1]! * nx + pSh[p + 2]! * ny + pSh[p + 3]! * nz); g = Math.max(0, pSh[p + 4]! + pSh[p + 5]! * nx + pSh[p + 6]! * ny + pSh[p + 7]! * nz); b = Math.max(0, pSh[p + 8]! + pSh[p + 9]! * nx + pSh[p + 10]! * ny + pSh[p + 11]! * nz);
    const nl = nx * sun.x + ny * sun.y + nz * sun.z;
    if (nl > 0) { const x = ox + dx * t + nx * 0.5, y = oy + dy * t + ny * 0.5, z = oz + dz * t + nz * 0.5; if (tr.trace(x, y, z, sun.x, sun.y, sun.z, FAR, true) < 0) { r += sunE[0] * nl; g += sunE[1] * nl; b += sunE[2] * nl; } }
  }
  Lr = (r * alb[a]!) / Math.PI; Lg = (g * alb[a + 1]!) / Math.PI; Lb = (b * alb[a + 2]!) / Math.PI;
  return t;
}

let Er = 0, Eg = 0, Eb = 0;
/** Sun and lamps at a surface point. */
function direct(x: number, y: number, z: number, nx: number, ny: number, nz: number, withSun: boolean): void {
  Er = Eg = Eb = 0;
  if (withSun) { const nl = nx * sun.x + ny * sun.y + nz * sun.z; if (nl > 0 && tr.trace(x, y, z, sun.x, sun.y, sun.z, FAR, true) < 0) { Er = sunE[0] * nl; Eg = sunE[1] * nl; Eb = sunE[2] * nl; } }
}
/** Lamps only. With sphere = true light is collected from every side, as probes need. */
let Mr = 0, Mg = 0, Mb = 0; const sumDir = new Float32Array(9);
function lamps(x: number, y: number, z: number, nx: number, ny: number, nz: number, sphere: boolean, skip: number): void {
  Mr = Mg = Mb = 0; if (sphere) sumDir.fill(0);
  for (let i = 0; i < nL; i++) {
    const o = i * 12; let dx = lights[o]! - x, dy = lights[o + 1]! - y, dz = lights[o + 2]! - z; const R = lights[o + 6]!, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > R * R) continue;
    const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d;
    const nl = sphere ? 1 : nx * dx + ny * dy + nz * dz; if (nl <= 0) continue;
    const w = 1 - d2 / (R * R); let at = (w * w) / (d2 * 0.0016 + 1);
    if (lights[o + 7]! > -1) { const c = -(dx * lights[o + 8]! + dy * lights[o + 9]! + dz * lights[o + 10]!), q = (c - lights[o + 7]!) / (1 - lights[o + 7]!); if (q <= 0) continue; at *= Math.min(1, q * 2.5); }
    // lamps sit inside their own glass, so the last few units are not tested
    if (d > 14 && tr.trace(x, y, z, dx, dy, dz, d - 12, true, skip) >= 0) continue;
    const r = lights[o + 3]! * at, g = lights[o + 4]! * at, b = lights[o + 5]! * at;
    if (sphere) { Mr += r; Mg += g; Mb += b; sumDir[0]! += r * dx; sumDir[1]! += r * dy; sumDir[2]! += r * dz; sumDir[3]! += g * dx; sumDir[4]! += g * dy; sumDir[5]! += g * dz; sumDir[6]! += b * dx; sumDir[7]! += b * dy; sumDir[8]! += b * dz; }
    else { Mr += r * nl; Mg += g * nl; Mb += b * nl; }
  }
}

let ps = 0, pt = 0;
/** Moves a face-space point to at least `d` inside the outline. Returns how far it had to move. */
function inside(f: number, s: number, t: number, d: number): number {
  const at = polyAt[f * 2]!, n = polyAt[f * 2 + 1]!; ps = s; pt = t;
  for (let k = 0; k < 3; k++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const a = at + i * 2, b = at + ((i + 1) % n) * 2, ex = poly[b]! - poly[a]!, ey = poly[b + 1]! - poly[a + 1]!, l = Math.hypot(ex, ey); if (l < 1e-3) continue;
      const g = ((ps - poly[a]!) * -ey + (pt - poly[a + 1]!) * ex) / l; if (g < d) { ps += (-ey / l) * (d - g); pt += (ex / l) * (d - g); moved = true; }
    }
    if (!moved) break;
  }
  return Math.hypot(ps - s, pt - t);
}
const G1 = 0.7548776662466927, G2 = 0.5698402909980532, frac = (x: number): number => x - Math.floor(x), hash = (n: number): number => frac(Math.sin(n * 12.9898) * 43758.5453);

function facePass(f: number, job: Job): void {
  const q = f * 16, e = f * 4, X = rect[e]!, Y = rect[e + 1]!, w = rect[e + 2]!, h = rect[e + 3]!, nx = face[q]!, ny = face[q + 1]!, nz = face[q + 2]!, ux = face[q + 3]!, uy = face[q + 4]!, uz = face[q + 5]!, vx = face[q + 6]!, vy = face[q + 7]!, vz = face[q + 8]!, s0 = face[q + 9]!, t0 = face[q + 10]!, ds = face[q + 11]! / (w - 1), dt = face[q + 12]! / (h - 1), ca = face[q + 14]!, sa = face[q + 15]!;
  // from the atlas to the world: point = O + A * s + B * t, and for bent faces some way along C
  const N3 = v3(nx, ny, nz), { s: A, t: B, d: C } = faceSolve(N3, v3(ux, uy, uz), v3(vx, vy, vz)), D = face[q + 13]!, Ox = C.x * D + nx * 0.3, Oy = C.y * D + ny * 0.3, Oz = C.z * D + nz * 0.3, T0 = v3(ux * ca + vx * sa, uy * ca + vy * sa, uz * ca + vz * sa), lean = dot(T0, N3), { x: tx, y: ty, z: tz } = norm(v3(T0.x - nx * lean, T0.y - ny * lean, T0.z - nz * lean)), { x: bx, y: by, z: bz } = cross(N3, v3(tx, ty, tz)), reach = Math.hypot(ds, dt) * 1.5 + 1.5;
  const at = polyAt[f * 2]! / 2, nP = polyAt[f * 2 + 1]!; let bent = false; for (let k = 0; k < nP; k++) if (Math.abs(rise[at + k]!) > 0.02) bent = true; const off = (): number => (bent ? bendAt(poly, rise, at, nP, ps, pt) : 0);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = (Y + j) * W + X + i, o3 = o * 3; tr.reseed(o + 1);
    if (inside(f, s0 + i * ds, t0 + j * dt, 0.7) > reach) { if (job.job === 'direct') lmOk[o] = 0; continue; }
    if (job.job === 'direct') {
      let r = 0, g = 0, b = 0, lr = 0, lg = 0, lb = 0;
      for (let k = 0; k < 4; k++) { inside(f, s0 + (i + ((k & 1) - 0.5) * 0.55) * ds, t0 + (j + ((k >> 1) - 0.5) * 0.55) * dt, 0.7); const c = off(), x = A.x * ps + B.x * pt + C.x * c + Ox, y = A.y * ps + B.y * pt + C.y * c + Oy, z = A.z * ps + B.z * pt + C.z * c + Oz; direct(x, y, z, nx, ny, nz, true); r += Er; g += Eg; b += Eb; lamps(x, y, z, nx, ny, nz, false, -1); lr += Mr; lg += Mg; lb += Mb; }
      lmDir[o3] = (r + lr) / 4; lmDir[o3 + 1] = (g + lg) / 4; lmDir[o3 + 2] = (b + lb) / 4; LAMP[o3] = lr / 4; LAMP[o3 + 1] = lg / 4; LAMP[o3 + 2] = lb / 4; continue;
    }
    if (job.job !== 'gather') return;
    const n = job.final && w * h < 40 ? job.rays * 2 : job.rays, ja = hash(o * 1.37 + src), jb = hash(o * 2.11 + 7 + src); let r = 0, g = 0, b = 0, gx = 0, gy = 0, ao = 0, bad = 0;
    for (let k = 0; k < n; k++) {
      const a1 = frac(ja + k * G1), a2 = frac(jb + k * G2), ph = a1 * 6.283185307, rr = Math.sqrt(a2), lx = rr * Math.cos(ph), ly = rr * Math.sin(ph), lz = Math.sqrt(1 - a2);
      inside(f, s0 + (i + frac(k * 0.618034) - 0.5) * ds, t0 + (j + frac(k * 0.381966 + 0.3) - 0.5) * dt, 0.7);
      const c = off(), t = look(A.x * ps + B.x * pt + C.x * c + Ox, A.y * ps + B.y * pt + C.y * c + Oy, A.z * ps + B.z * pt + C.z * c + Oz, tx * lx + bx * ly + nx * lz, ty * lx + by * ly + ny * lz, tz * lx + bz * ly + nz * lz, -1);
      if (t < 0) { bad++; continue; }
      if (Lr > 14) Lr = 14; if (Lg > 14) Lg = 14; if (Lb > 14) Lb = 14;
      r += Lr; g += Lg; b += Lb; const Y1 = (Lr * 0.2126 + Lg * 0.7152 + Lb * 0.0722) / Math.max(lz, 0.22); gx += Y1 * lx; gy += Y1 * ly; ao += t > 72 ? 1 : t / 72;
    }
    const ok = n - bad, D2 = lmInd[1 - src]!;
    if (ok < n * 0.62) { lmOk[o] = 0; D2[o3] = D2[o3 + 1] = D2[o3 + 2] = 0; continue; }
    const m = Math.PI / n; D2[o3] = r * m; D2[o3 + 1] = g * m; D2[o3 + 2] = b * m; lmOk[o] = 1;
    if (job.final) { const E = Math.max(1e-5, (r * 0.2126 + g * 0.7152 + b * 0.0722)); lmGrad[o * 2] = gx / E; lmGrad[o * 2 + 1] = gy / E; lmAo[o] = ao / n; }
  }
}

/** Corners of planks and slats often lie under a rail or inside a wall and see nothing. Their light is taken from the nearest open place of their own faces. */
function settle(b0: number): void {
  const N = 32;
  for (let i = b0; i < Math.min(nV, b0 + VBLOCK); i++) {
    const o = i * 3, nx = vNor[o]!, ny = vNor[o + 1]!, nz = vNor[o + 2]!, s = nz < -0.99999 ? -1 : 1 / (1 + nz), tx = 1 - nx * nx * s, ty = -nx * ny * s, tz = -nx, bx = -nx * ny * s, by = 1 - ny * ny * s, bz = -ny; tr.reseed(i + 1);
    for (const k of [0, 0.08, 0.2, 0.4, 0.7, 1]) {
      const x = vPos[o]! + (vMid[o]! - vPos[o]!) * k, y = vPos[o + 1]! + (vMid[o + 1]! - vPos[o + 1]!) * k, z = vPos[o + 2]! + (vMid[o + 2]! - vPos[o + 2]!) * k; let bad = 0;
      for (let q = 0; q < N; q++) { const ph = frac(0.31 + q * G1) * 6.283185307, a2 = frac(0.17 + q * G2), rr = Math.sqrt(a2), lx = rr * Math.cos(ph), ly = rr * Math.sin(ph), lz = Math.sqrt(1 - a2); if (tr.trace(x + nx * 0.45, y + ny * 0.45, z + nz * 0.45, tx * lx + bx * ly + nx * lz, ty * lx + by * ly + ny * lz, tz * lx + bz * ly + nz * lz, FAR) >= 0 && tr.back) bad++; }
      // a corner that sees enough stays where it is
      if (bad > N * (k ? 0.25 : 0.45)) continue; vPos[o] = x; vPos[o + 1] = y; vPos[o + 2] = z; break;
    }
  }
}

function vertexPass(b0: number, job: Job): void {
  for (let i = b0; i < Math.min(nV, b0 + VBLOCK); i++) {
    const o = i * 3, nx = vNor[o]!, ny = vNor[o + 1]!, nz = vNor[o + 2]!, x = vPos[o]! + nx * 0.45, y = vPos[o + 1]! + ny * 0.45, z = vPos[o + 2]! + nz * 0.45; tr.reseed(7);
    if (job.job === 'direct') { direct(x, y, z, nx, ny, nz, true); lamps(x, y, z, nx, ny, nz, false, -1); vDir[o] = Er + Mr; vDir[o + 1] = Eg + Mg; vDir[o + 2] = Eb + Mb; VLAMP[o] = Mr; VLAMP[o + 1] = Mg; VLAMP[o + 2] = Mb; continue; }
    if (job.job !== 'gather') return;
    const n = job.rays >> 1; let r = 0, g = 0, b = 0, bad = 0;
    const s = nz < -0.99999 ? -1 : 1 / (1 + nz), tx = 1 - nx * nx * s, ty = -nx * ny * s, tz = -nx, bx = -nx * ny * s, by = 1 - ny * ny * s, bz = -ny;
    for (let k = 0; k < n; k++) {
      const ph = frac(0.31 + k * G1) * 6.283185307, a2 = frac(0.17 + k * G2), rr = Math.sqrt(a2), lx = rr * Math.cos(ph), ly = rr * Math.sin(ph), lz = Math.sqrt(1 - a2);
      if (look(x, y, z, tx * lx + bx * ly + nx * lz, ty * lx + by * ly + ny * lz, tz * lx + bz * ly + nz * lz, -1) < 0) { bad++; continue; }
      r += Math.min(14, Lr); g += Math.min(14, Lg); b += Math.min(14, Lb);
    }
    const D2 = vInd[1 - src]!, m = Math.PI / n; D2[o] = r * m; D2[o + 1] = g * m; D2[o + 2] = b * m; vOk[i] = bad > n * 0.45 ? 0 : 1;
  }
}

/** First-order irradiance around a point. Returns the share of rays that started inside something. */
function sphere(x: number, y: number, z: number, n: number, skip: number, out: Float64Array): number {
  let bad = 0; const c = (4 * Math.PI) / n;
  for (let k = 0; k < n; k++) {
    const cz = 1 - (2 * (k + 0.5)) / n, sz = Math.sqrt(1 - cz * cz), ph = k * 2.399963229728653, dx = sz * Math.cos(ph), dy = sz * Math.sin(ph);
    if (look(x, y, z, dx, dy, cz, skip) < 0) { bad++; continue; }
    const r = Math.min(16, Lr) * c, g = Math.min(16, Lg) * c, b = Math.min(16, Lb) * c;
    out[0]! += r * 0.25; out[1]! += r * dx * 0.5; out[2]! += r * dy * 0.5; out[3]! += r * cz * 0.5; out[4]! += g * 0.25; out[5]! += g * dx * 0.5; out[6]! += g * dy * 0.5; out[7]! += g * cz * 0.5; out[8]! += b * 0.25; out[9]! += b * dx * 0.5; out[10]! += b * dy * 0.5; out[11]! += b * cz * 0.5;
  }
  lamps(x, y, z, 0, 0, 1, true, skip);
  out[0]! += Mr * 0.25; out[4]! += Mg * 0.25; out[8]! += Mb * 0.25; for (let c3 = 0; c3 < 3; c3++) for (let a = 0; a < 3; a++) out[c3 * 4 + 1 + a]! += sumDir[c3 * 3 + a]! * 0.5;
  return bad / n;
}
const acc = new Float64Array(12), one = new Float64Array(12), spare = new Float64Array(12);
function propPass(i: number, rays: number): void {
  const o = i * 6, x = pAt[o]!, y = pAt[o + 1]!, z = pAt[o + 2]!, w = pAt[o + 3]!, d = pAt[o + 4]!, h = pAt[o + 5]!, pts = [[0, 0, 0.55], [0, 0, 1.08], [w, 0, 0.4], [-w, 0, 0.4], [0, d, 0.4], [0, -d, 0.4]]; let n = 0, best = 0.8; acc.fill(0); spare.fill(0);
  for (const [px, py, pz] of pts as [number, number, number][]) { one.fill(0); tr.reseed(i + 3); const bad = sphere(x + px, y + py, z + pz * h + 1, rays, i, one); if (bad > 0.12) { if (bad < best) { best = bad; for (let k = 0; k < 12; k++) spare[k] = one[k]! / (1 - bad); } continue; } for (let k = 0; k < 12; k++) acc[k]! += one[k]!; n++; }
  // a thing in a corner has walls all around it: the freest of its places will do
  if (!n && best < 0.8) { acc.set(spare); n = 1; }
  if (n) for (let k = 0; k < 12; k++) pSh[i * 12 + k] = acc[k]! / n;
}
function probePass(i: number, rays: number): void {
  acc.fill(0); tr.reseed(i + 11); const bad = sphere(gAt[i * 3]!, gAt[i * 3 + 1]!, gAt[i * 3 + 2]!, rays, -1, acc); gOk[i] = bad > 0.2 ? 0 : 1; for (let k = 0; k < 12; k++) gSh[i * 12 + k] = acc[k]!;
}
/** Which chunks can be seen from anywhere inside a cell. */
function cellPass(i: number, rays: number): void {
  const o = i * 6, x = cAt[o]!, y = cAt[o + 1]!, z = cAt[o + 2]!, w = cAt[o + 3]!, h = cAt[o + 4]!; tr.reseed(i + 5);
  for (let p = 0; p < 40; p++) {
    const px = x + (0.04 + 0.92 * tr.random()) * w, py = y + (0.04 + 0.92 * tr.random()) * w, pz = z + (0.03 + 0.94 * tr.random()) * h, n = Math.ceil(rays / 40); let bad = 0; const hits: number[] = [];
    for (let k = 0; k < n; k++) { const cz = 1 - 2 * tr.random(), sz = Math.sqrt(1 - cz * cz), ph = tr.random() * 6.283185307; const t = tr.trace(px, py, pz, sz * Math.cos(ph), sz * Math.sin(ph), cz * 0.8, FAR); if (t < 0) continue; if (tr.back && kind[t] === 0) bad++; else hits.push(chunk[t]!); }
    if (bad > n * 0.25) continue;
    for (const c of hits) cBits[i * S.cStride + (c >> 3)]! |= 1 << (c & 7);
  }
}

parentPort!.on('message', (job: Job) => {
  if ('src' in job) src = job.src;
  const nB = Math.ceil(nV / VBLOCK);
  for (;;) {
    const i = Atomics.add(counter, 0, 1);
    if (job.job === 'settle') { if (i < nB) settle(i * VBLOCK); else break; }
    else if (job.job === 'direct' || job.job === 'gather') { if (i < nF) facePass(i, job); else if (i < nF + nB) vertexPass((i - nF) * VBLOCK, job); else break; }
    else if (job.job === 'props') { if (i >= pAt.length / 6) break; propPass(i, job.rays); }
    else if (job.job === 'probes') { if (i >= gAt.length / 3) break; probePass(i, job.rays); }
    else { if (i >= cAt.length / 6) break; cellPass(i, job.rays); }
  }
  parentPort!.postMessage('done');
});
