/** Layout of the light atlas. Pure and deterministic: the baker and the game compute the same rectangles. */
import type { Face } from './types.ts';
import type { V3 } from '../Physics/vec.ts';
import { cross, dot, norm, v3 } from '../Physics/vec.ts';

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

/**
 * Leads from the atlas back to the world: point = s * (p.u) + t * (p.v) + d * (p.n). The texture axes of slopes and
 * arches are laid flat, not tilted with the face, so the three axes are not at right angles there.
 */
export function faceSolve(n: V3, u: V3, v: V3): { s: V3; t: V3; d: V3 } {
  const a = cross(v, n), b = cross(n, u), c = cross(u, v), k = 1 / dot(u, a), x = (w: V3): V3 => v3(w.x * k, w.y * k, w.z * k); return { s: x(a), t: x(b), d: x(c) };
}
/**
 * How far a bent face stands off its plane at a point of the atlas. `poly` holds the outline (s, t, s, t ...) and `rise`
 * the distance of each corner; the triangles fan out from the first corner, as in the mesh.
 */
export function bendAt(poly: ArrayLike<number>, rise: ArrayLike<number>, first: number, n: number, s: number, t: number): number {
  const o = first * 2, ax = poly[o]!, ay = poly[o + 1]!, r = rise[first]!, px = s - ax, py = t - ay; let best = -Infinity, out = 0;
  for (let k = first + 1; k < first + n - 1; k++) {
    const bx = poly[k * 2]! - ax, by = poly[k * 2 + 1]! - ay, cx = poly[k * 2 + 2]! - ax, cy = poly[k * 2 + 3]! - ay, det = bx * cy - by * cx; if (Math.abs(det) < 1e-6) continue;
    const v = (px * cy - py * cx) / det, w = (bx * py - by * px) / det, m = Math.min(v, w, 1 - v - w); if (m > best) { best = m; out = r + (rise[k]! - r) * v + (rise[k + 1]! - r) * w; }
  }
  return out;
}
/** Directions along the face in which the light gradient is stored: those of the wall shader. */
export function lightFrame(f: Pick<Face, 'n' | 'u' | 'v' | 'uvRot'>): { t: V3; b: V3 } { const { t: a } = faceFrame(f as Face), k = dot(a, f.n), t = norm(v3(a.x - f.n.x * k, a.y - f.n.y * k, a.z - f.n.z * k)); return { t, b: cross(f.n, t) }; }

/** Spatial chunk a point belongs to; faces, trim and visibility all use it. */
export const CHUNK = 700;
export const chunkKey = (x: number, y: number): string => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
