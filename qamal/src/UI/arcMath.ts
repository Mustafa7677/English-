/** Lines of the town in the picture: the way of a grenade, and the ring on the ground that it fills. */
import { DEG, forwardVec, lerp3, v3, type V3 } from '../Physics/vec.ts';
import type { CameraState } from '../Rendering/renderer.ts';

/** Nearer than this to the eye nothing is drawn, HU. */
const NEAR = 6;

/** A line through these points as it is seen: places as shares of the width and height of the picture. It is cut where it runs on behind the eye, so there may be several pieces. */
export function strokes(c: CameraState, aspect: number, points: readonly V3[]): [number, number][][] {
  const f = forwardVec(c.pitch, c.yaw), u = forwardVec(c.pitch - 90, c.yaw), s = Math.sin(c.yaw * DEG), k = Math.cos(c.yaw * DEG), t = Math.tan((c.fov / 2) * DEG), deep = (p: V3): number => (p.x - c.x) * f.x + (p.y - c.y) * f.y + (p.z - c.z) * f.z;
  const seen = (p: V3): [number, number] => { const x = p.x - c.x, y = p.y - c.y, z = p.z - c.z, d = deep(p); return [0.5 + (x * s - y * k) / d / t / aspect / 2, 0.5 - (x * u.x + y * u.y + z * u.z) / d / t / 2]; }, out: [number, number][][] = []; let now: [number, number][] | null = null;
  points.forEach((p, i) => {
    const d = deep(p), q = points[i - 1], was = q ? deep(q) : d, there = d >= NEAR, before = was >= NEAR; if (q && there !== before) { const cut = seen(lerp3(q, p, (NEAR - was) / (d - was))); if (there) out.push((now = [cut])); else { now?.push(cut); now = null; } }
    if (!there) return; if (!now) out.push((now = [])); now.push(seen(p));
  }); return out.filter((l) => l.length > 1);
}
/** A ring on level ground around `p`; the last point is the first one. */
export const ringAt = (p: V3, r: number, n = 32): V3[] => Array.from({ length: n + 1 }, (_, i) => { const a = ((i % n) / n) * Math.PI * 2; return v3(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, p.z); });
/** Cuts a line into the pieces that are seen and those that lie behind something; neighbours share a point. */
export function cutBy(points: readonly V3[], open: readonly boolean[]): { open: V3[][]; hidden: V3[][] } { const out = { open: [] as V3[][], hidden: [] as V3[][] }; for (let i = 1; i < points.length; i++) { const l = open[i] ? out.open : out.hidden; if (i === 1 || open[i] !== open[i - 1]) l.push([points[i - 1]!]); l.at(-1)!.push(points[i]!); } return out; }
