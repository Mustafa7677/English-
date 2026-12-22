/** Layout of the light atlas. Pure and deterministic: the baker and the game compute the same rectangles. */
import type { Face } from './types.ts';
import type { V3 } from '../Physics/vec.ts';
import { v3 } from '../Physics/vec.ts';

export interface LightmapLayout { w: number; h: number; texels: number }

/** Places every face; the centre of its first texel lies exactly on its first edge, so nothing bleeds. */
export function layoutLightmap(faces: Face[], width = 2048): LightmapLayout {
  const order = faces.map((f) => {
    const s = f.lmScale / 2, w = Math.min(256, Math.max(2, Math.ceil(f.w / s) + 1)), h = Math.min(256, Math.max(2, Math.ceil(f.h / s) + 1));
    return { f, w, h };
  });
  const idx = order.map((_, i) => i).sort((a, b) => order[b]!.h - order[a]!.h || order[b]!.w - order[a]!.w || a - b);
  let x = 0, y = 0, row = 0, texels = 0;
  for (const i of idx) {
    const o = order[i]!;
    if (x + o.w > width) { x = 0; y += row; row = 0; }
    o.f.lm = { x, y, w: o.w, h: o.h };
    x += o.w; row = Math.max(row, o.h); texels += o.w * o.h;
  }
  return { w: width, h: Math.ceil((y + row) / 4) * 4, texels };
}

/** Texture frame of a face after its texture rotation. Baked light directions use the same frame. */
export function faceFrame(f: Face): { t: V3; b: V3 } {
  if (!f.uvRot) return { t: f.u, b: f.v };
  const a = (f.uvRot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return { t: v3(f.u.x * c + f.v.x * s, f.u.y * c + f.v.y * s, f.u.z * c + f.v.z * s), b: v3(-f.u.x * s + f.v.x * c, -f.u.y * s + f.v.y * c, -f.u.z * s + f.v.z * c) };
}

/** Spatial chunk a point belongs to; faces, trim and visibility all use it. */
export const CHUNK = 700;
export const chunkKey = (x: number, y: number): string => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
