/** Converts modelled meshes and architecture faces into compact GPU buffers. */
import * as THREE from 'three';
import { material } from '../Materials/library.ts';
import type { Face } from '../Maps/types.ts';
import { faceFrame } from '../Maps/lightmap.ts';
import type { MeshKit } from '../Models/meshKit.ts';
import { dot } from '../Physics/vec.ts';

export type LayerOf = (mat: string) => number;
const u8 = (x: number): number => Math.max(0, Math.min(255, Math.round(x)));
const i8 = (x: number): number => Math.max(-127, Math.min(127, Math.round(x * 127)));

export function kitGeometry(kit: MeshKit, layer: LayerOf, light?: Uint8Array | null): THREE.BufferGeometry {
  const n = kit.pos.length / 3, g = new THREE.BufferGeometry();
  const nor = new Int8Array(n * 4), uv = new Float32Array(n * 2), tm = new Uint8Array(n * 4), cache = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    nor[i * 4] = i8(kit.nor[i * 3]!); nor[i * 4 + 1] = i8(kit.nor[i * 3 + 1]!); nor[i * 4 + 2] = i8(kit.nor[i * 3 + 2]!); nor[i * 4 + 3] = i8(kit.wear[i]!);
    uv[i * 2] = kit.uv[i * 2]!; uv[i * 2 + 1] = kit.uv[i * 2 + 1]!;
    const m = kit.mats[i]!; let l = cache.get(m); if (l === undefined) { l = layer(m); cache.set(m, l); }
    tm[i * 4] = u8(kit.tint[i * 3]! * 102); tm[i * 4 + 1] = u8(kit.tint[i * 3 + 1]! * 102); tm[i * 4 + 2] = u8(kit.tint[i * 3 + 2]! * 102); tm[i * 4 + 3] = l;
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(kit.pos), 3));
  g.setAttribute('aNw', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aTm', new THREE.BufferAttribute(tm, 4, true));
  if (light !== undefined) g.setAttribute('aLight', new THREE.BufferAttribute(light ?? fallbackLight(kit), 4, true));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(kit.idx) : new Uint16Array(kit.idx), 1));
  g.computeBoundingSphere();
  return g;
}
/** Plain sky-above light for maps that have not been baked yet. */
function fallbackLight(kit: MeshKit): Uint8Array {
  const n = kit.pos.length / 3, o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const k = 0.55 + 0.45 * kit.nor[i * 3 + 2]!; o.set(encodeRGBE(k * 1.5, k * 1.45, k * 1.35), i * 4); }
  return o;
}
export function encodeRGBE(r: number, g: number, b: number): [number, number, number, number] {
  const m = Math.max(r, g, b);
  if (m < 1e-9) return [0, 0, 0, 0];
  const e = Math.max(-127, Math.ceil(Math.log2(m) + 1e-9)), s = 256 / Math.pow(2, e);
  return [Math.min(255, Math.floor(r * s)), Math.min(255, Math.floor(g * s)), Math.min(255, Math.floor(b * s)), e + 128];
}

export function faceGeometry(faces: Face[], layer: LayerOf, lmW: number, lmH: number, probeOf: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  let n = 0, t = 0;
  for (const f of faces) { n += f.p.length; t += f.p.length - 2; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tan = new Int8Array(n * 4), uv = new Float32Array(n * 2), lm = new Float32Array(n * 2), edge = new Float32Array(n * 4), info = new Uint8Array(n * 4), tint = new Uint8Array(n * 4), con = new Float32Array(n), idx = new Uint32Array(t * 3);
  let v = 0, q = 0;
  for (const f of faces) {
    const { t: T, b: B } = faceFrame(f), lA = layer(f.mat), lB = layer(f.mat2), base = v, rot = ((f.uvRot % 360) + 360) % 360;
    material(f.mat);
    let cx = 0, cy = 0, cz = 0;
    for (const p of f.p) { cx += p.x; cy += p.y; cz += p.z; }
    const k = f.p.length, probe = probeOf(cx / k + f.n.x * 24, cy / k + f.n.y * 24, cz / k + f.n.z * 24);
    f.p.forEach((p, i) => {
      pos[v * 3] = p.x; pos[v * 3 + 1] = p.y; pos[v * 3 + 2] = p.z;
      nor[v * 4] = i8(f.n.x); nor[v * 4 + 1] = i8(f.n.y); nor[v * 4 + 2] = i8(f.n.z); nor[v * 4 + 3] = probe;
      tan[v * 4] = i8(T.x); tan[v * 4 + 1] = i8(T.y); tan[v * 4 + 2] = i8(T.z); tan[v * 4 + 3] = 127;
      uv[v * 2] = dot(p, T) * f.uvScale; uv[v * 2 + 1] = dot(p, B) * f.uvScale;
      if (f.lm && lmH > 0) { lm[v * 2] = (f.lm.x + 0.5 + ((dot(p, f.u) - f.s0) / Math.max(1e-6, f.w)) * (f.lm.w - 1)) / lmW; lm[v * 2 + 1] = (f.lm.y + 0.5 + ((dot(p, f.v) - f.t0) / Math.max(1e-6, f.h)) * (f.lm.h - 1)) / lmH; }
      const e = f.edge.slice(i * 4, i * 4 + 4) as [number, number, number, number];
      edge.set(rot === 90 ? [e[2], e[3], e[1], e[0]] : rot === 180 ? [e[1], e[0], e[3], e[2]] : rot === 270 ? [e[3], e[2], e[0], e[1]] : e, v * 4);
      con[v] = f.contact[i]!;
      info[v * 4] = lA; info[v * 4 + 1] = lB; info[v * 4 + 2] = u8(f.wear * 255);
      tint[v * 4] = u8(f.tint[0] * 102); tint[v * 4 + 1] = u8(f.tint[1] * 102); tint[v * 4 + 2] = u8(f.tint[2] * 102);
      v++;
    });
    for (let i = 1; i < k - 1; i++) { idx[q++] = base; idx[q++] = base + i; idx[q++] = base + i + 1; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aN', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aT', new THREE.BufferAttribute(tan, 4, true));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aLm', new THREE.BufferAttribute(lm, 2)); g.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4));
  g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(tint, 4, true)); g.setAttribute('aContact', new THREE.BufferAttribute(con, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return g;
}
