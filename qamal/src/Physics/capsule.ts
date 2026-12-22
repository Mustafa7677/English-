/** Round-ended cylinders: the shape of body parts that bullets can hit. */
import { clamp, dot, sub, v3, type V3 } from './vec.ts';

export interface ShapeHit { /** 0..1 along the segment. */ fraction: number; n: V3 }

/** First touch of the segment a-b with the capsule p-q of radius r, or null. A start inside counts as an immediate touch. */
export function rayCapsule(a: V3, b: V3, p: V3, q: V3, r: number): ShapeHit | null {
  const d = sub(b, a), len = Math.hypot(d.x, d.y, d.z); if (len < 1e-9) return null;
  const u = v3(d.x / len, d.y / len, d.z / len), ax = sub(q, p), aa = dot(ax, ax);
  /** Vector from the nearest point of the axis to a point. */
  const off = (x: number, y: number, z: number): V3 => { const k = aa > 1e-9 ? clamp(((x - p.x) * ax.x + (y - p.y) * ax.y + (z - p.z) * ax.z) / aa, 0, 1) : 0; return v3(x - p.x - ax.x * k, y - p.y - ax.y * k, z - p.z - ax.z * k); };
  const s = off(a.x, a.y, a.z); if (dot(s, s) <= r * r) return { fraction: 0, n: v3(-u.x, -u.y, -u.z) };
  let best = Infinity;
  // side of the cylinder
  const o = sub(a, p), du = dot(ax, u), oa = dot(o, ax), A = aa - du * du;
  if (A > 1e-9 * aa) {
    const B = aa * dot(o, u) - oa * du, h = B * B - A * (aa * dot(o, o) - oa * oa - r * r * aa);
    if (h >= 0) { const t = (-B - Math.sqrt(h)) / A, y = oa + t * du; if (t >= 0 && y >= 0 && y <= aa) best = t; }
  }
  for (const c of [p, q]) { const e = sub(a, c), B = dot(e, u), h = B * B - dot(e, e) + r * r; if (h >= 0) { const t = -B - Math.sqrt(h); if (t >= 0 && t < best) best = t; } }
  if (best > len) return null;
  const n = off(a.x + u.x * best, a.y + u.y * best, a.z + u.z * best), l = Math.hypot(n.x, n.y, n.z) || 1;
  return { fraction: best / len, n: v3(n.x / l, n.y / l, n.z / l) };
}
