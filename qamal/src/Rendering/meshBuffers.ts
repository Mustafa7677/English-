/** Converts modelled meshes and architecture faces into compact GPU buffers. */
import * as THREE from 'three';
import type { Face, MapData } from '../Maps/types.ts';
import { rgbe } from '../Maps/lightData.ts';
import { faceFrame } from '../Maps/lightmap.ts';
import { hollows } from '../Maps/recess.ts';
import { drop } from '../Engine/memory.ts';
import type { MeshKit } from '../Models/meshKit.ts';
import { C } from '../Physics/surfaces.ts';
import { cross, dot, norm, sub, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';

export type LayerOf = (mat: string) => number;
/** The strongest tint that fits: it is kept in a byte per colour. What is stronger loses its hue, so bright parts need a bright material. */
export const TINT_MOST = 2.5;
const TINT = 255 / TINT_MOST;
const u8 = (x: number): number => Math.max(0, Math.min(255, Math.round(x)));
const i8 = (x: number): number => Math.max(-127, Math.min(127, Math.round(x * 127)));

/** The graphics card keeps its own copy of what it gets, so the page lets go of what will never change. */
function letGo(this: THREE.BufferAttribute): void { const a = this.array; this.array = new (a.constructor as new (n: number) => THREE.TypedArray)(0); drop(a); }
export function onceGiven(g: THREE.BufferGeometry): THREE.BufferGeometry { for (const a of [...Object.values(g.attributes), g.index]) if (a instanceof THREE.BufferAttribute) a.onUpload(letGo); return g; }

/** `baked` adds per-vertex light: colour as RGBE and the reflection capture index. */
export function kitGeometry(kit: MeshKit, layer: LayerOf, baked?: { light: Uint8Array; env: Uint8Array } | null): THREE.BufferGeometry {
  const n = kit.vertexCount, g = new THREE.BufferGeometry(), { pos, nor: from, uv, wear, which, idx } = kit, nor = new Int8Array(n * 4), tm = new Uint8Array(n * 4), coats = new Uint8Array(kit.coats.length * 4);
  kit.coats.forEach(({ mat, tint }, i) => coats.set([u8(tint[0] * TINT), u8(tint[1] * TINT), u8(tint[2] * TINT), layer(mat)], i * 4)); const all = new Uint32Array(coats.buffer), out = new Uint32Array(tm.buffer);
  for (let i = 0; i < n; i++) { nor[i * 4] = i8(from[i * 3]!); nor[i * 4 + 1] = i8(from[i * 3 + 1]!); nor[i * 4 + 2] = i8(from[i * 3 + 2]!); nor[i * 4 + 3] = i8(wear[i]!); out[i] = all[which[i]!]!; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aNw', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aTm', new THREE.BufferAttribute(tm, 4, true));
  if (baked !== undefined) { g.setAttribute('aLight', new THREE.BufferAttribute(baked?.light ?? fallbackLight(kit), 4, true)); g.setAttribute('aEnv', new THREE.BufferAttribute(baked?.env ?? new Uint8Array(n), 1, false)); }
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? idx : new Uint16Array(idx), 1));
  g.computeBoundingSphere();
  return onceGiven(g);
}
/** Plain sky-above light for maps that have not been baked yet. */
function fallbackLight(kit: MeshKit): Uint8Array {
  const n = kit.vertexCount, { nor } = kit, o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const k = 0.55 + 0.45 * nor[i * 3 + 2]!; rgbe(k * 1.5, k * 1.45, k * 1.35, o, i * 4); }
  return o;
}

/** Faces reach a hair over their edges, HU: where walls are split differently side by side the rasteriser would leave pin holes. */
const OVER = 0.02;
/** An edge that ends within another wall stays this far short of it, HU. Drawn level with that wall's face it would shimmer through. */
const UNDER = 0.75;
/** How far the edge from corner `i` moves outwards; `o` points that way. It only draws back where the strip it gives up is out of sight. */
function reach(f: Face, i: number, o: V3, walls: Walls): number {
  const a = f.p[i]!, b = f.p[(i + 1) % f.p.length]!, n = f.n, back = Math.min(UNDER, Math.max(...f.p.map((q) => -dot(sub(q, a), o))) / 4), at = (p: V3, d: number): V3 => v3(p.x - o.x * d + n.x * 0.5, p.y - o.y * d + n.y * 0.5, p.z - o.z * d + n.z * 0.5);
  return [0.05, back + 0.05].every((d) => walls.covered(at(a, d), at(b, d), C.SOLID)) ? -back : OVER;
}
/** The corners of a face as they are drawn: every edge moved within the plane of the face. */
function drawn(f: Face, walls: Walls): V3[] {
  const k = f.p.length, out = f.p.map((a, i) => norm(cross(sub(f.p[(i + 1) % k]!, a), f.n))), by = out.map((o, i) => reach(f, i, o, walls));
  return f.p.map((p, i) => {
    const h = (i + k - 1) % k, a = out[h]!, b = out[i]!, x = by[h]!, y = by[i]!, c = dot(a, b), straight = c > 0.98, q = straight ? 1 + c : 1 - c * c, s = straight ? Math.max(x, y) / q : (x - c * y) / q, t = straight ? s : (y - c * x) / q;
    const d = v3(a.x * s + b.x * t, a.y * s + b.y * t, a.z * s + b.z * t), m = Math.min(1, (4 * Math.max(Math.abs(x), Math.abs(y))) / Math.max(1e-9, Math.hypot(d.x, d.y, d.z))); return v3(p.x + d.x * m, p.y + d.y * m, p.z + d.z * m);
  });
}
/** What is solid as it is drawn. */
export type Walls = Pick<CollisionWorld, 'contentsAt' | 'covered'>;
/** Only the walls of a map, hollow where doors and windows stand back in them. Props are left out: they are drawn slimmer than the boxes they stop bullets with. */
export function wallsOf(map: Pick<MapData, 'brushes' | 'objects' | 'recesses'>): Walls {
  const w = new CollisionWorld(map.brushes.filter((b) => b.contents & C.SOLID && !map.objects[b.owner]?.kind.startsWith('prop.'))), open = hollows(map.recesses);
  return { contentsAt: (p) => { const c = w.contentsAt(p); return c && open(p, p) ? 0 : c; }, covered: (a, b, mask) => w.covered(a, b, mask) && !open(a, b) };
}
/** `envOf` gives the reflection capture of a face, `walls` comes from `wallsOf`; lmH = 0 means there is no baked light. */
export function faceGeometry(faces: Face[], layer: LayerOf, lmW: number, lmH: number, envOf: (f: Face) => number, walls: Walls): THREE.BufferGeometry {
  let n = 0, t = 0;
  for (const f of faces) { n += f.p.length; t += f.p.length - 2; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tan = new Int8Array(n * 4), uv = new Float32Array(n * 2), lm = new Float32Array(n * 2), edge = new Float32Array(n * 4), info = new Uint8Array(n * 4), tint = new Uint8Array(n * 4), con = new Float32Array(n), idx = new Uint32Array(t * 3);
  let v = 0, q = 0;
  for (const f of faces) {
    const { t: T, b: B } = faceFrame(f), lA = layer(f.mat), lB = layer(f.mat2), base = v, rot = ((f.uvRot % 360) + 360) % 360;
    const k = f.p.length, probe = envOf(f), corners = drawn(f, walls);
    f.p.forEach((p, i) => {
      const at = corners[i]!; pos[v * 3] = at.x; pos[v * 3 + 1] = at.y; pos[v * 3 + 2] = at.z;
      nor[v * 4] = i8(f.n.x); nor[v * 4 + 1] = i8(f.n.y); nor[v * 4 + 2] = i8(f.n.z); nor[v * 4 + 3] = probe;
      tan[v * 4] = i8(T.x); tan[v * 4 + 1] = i8(T.y); tan[v * 4 + 2] = i8(T.z); tan[v * 4 + 3] = 127;
      uv[v * 2] = dot(at, T) * f.uvScale; uv[v * 2 + 1] = dot(at, B) * f.uvScale;
      if (f.lm && lmH > 0) { lm[v * 2] = (f.lm.x + 0.5 + ((dot(p, f.u) - f.s0) / Math.max(1e-6, f.w)) * (f.lm.w - 1)) / lmW; lm[v * 2 + 1] = (f.lm.y + 0.5 + ((dot(p, f.v) - f.t0) / Math.max(1e-6, f.h)) * (f.lm.h - 1)) / lmH; }
      const e = f.edge.slice(i * 4, i * 4 + 4) as [number, number, number, number];
      edge.set(rot === 90 ? [e[2], e[3], e[1], e[0]] : rot === 180 ? [e[1], e[0], e[3], e[2]] : rot === 270 ? [e[3], e[2], e[0], e[1]] : e, v * 4);
      con[v] = f.contact[i]!;
      info[v * 4] = lA; info[v * 4 + 1] = lB; info[v * 4 + 2] = u8(f.wear * 255);
      tint[v * 4] = u8(f.tint[0] * TINT); tint[v * 4 + 1] = u8(f.tint[1] * TINT); tint[v * 4 + 2] = u8(f.tint[2] * TINT);
      v++;
    });
    for (let i = 1; i < k - 1; i++) { idx[q++] = base; idx[q++] = base + i; idx[q++] = base + i + 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(tan, 4, true));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aLm', new THREE.BufferAttribute(lm, 2)); g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aContact', new THREE.BufferAttribute(con, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return onceGiven(g);
}
