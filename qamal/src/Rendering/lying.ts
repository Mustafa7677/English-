/** How something lies on the ground, and how it gets there out of a hand. */
import { axisAngle, qmul, type N4, Xf } from '../Animation/xf.ts';
import { DOWN, type Thing } from '../Game/loot.ts';
import type { PartKit } from '../Models/weapons/parts.ts';
import { clamp, DEG, lerp, type V3 } from '../Physics/vec.ts';

/** The box around a model, in the space of the weapon. */
export interface Size { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
/** Parts that are only to be seen for a moment while somebody works at the weapon. */
export const HIDDEN = ['shell', 'flame'];
export function sizeOf(k: PartKit): Size {
  const s: Size = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const [name, { kit: { pos } }] of k.parts) if (!HIDDEN.includes(name)) for (let i = 0; i < pos.length; i += 3) { s.x0 = Math.min(s.x0, pos[i]!); s.x1 = Math.max(s.x1, pos[i]!); s.y0 = Math.min(s.y0, pos[i + 1]!); s.y1 = Math.max(s.y1, pos[i + 1]!); s.z0 = Math.min(s.z0, pos[i + 2]!); s.z1 = Math.max(s.z1, pos[i + 2]!); }
  return s;
}

/** So high over the ground nothing shimmers through it; how high something is thrown up; turns about its length and about the upright on the way. */
const OVER = 0.12, TOSS = 16, ROLL = 0.75, SPIN = 0.55;
const lean = (n: V3): N4 => { const l = Math.hypot(n.x, n.y); return l < 1e-4 ? [0, 0, 0, 1] : axisAngle(-n.y, n.x, 0, Math.atan2(l, n.z) / DEG); };
/** Where the model of a thing is at an age: flat on one side, its middle over its place. `n` is the slope of the ground, `k` how much larger it is drawn. */
export function lie(s: Size, t: Thing, n: V3, age: number, k: number, out: Xf): Xf {
  const side = t.id % 2 ? -1 : 1, left = 1 - clamp(age / DOWN, 0, 1), flat = qmul(axisAngle(0, 0, 1, t.yaw + left * 360 * SPIN * side), axisAngle(1, 0, 0, side * 90 + left * 360 * ROLL * side)); out.rot(qmul(lean(n), flat));
  // half of its thickness over the ground, along the slope
  const up = ((s.y1 - s.y0) / 2) * k + OVER, x = t.p.x + n.x * up, y = t.p.y + n.y * up, z = t.p.z + n.z * up, w = 1 - left, c = out.dir(((s.x0 + s.x1) / 2) * k, ((s.y0 + s.y1) / 2) * k, ((s.z0 + s.z1) / 2) * k, C);
  return out.pos(lerp(t.from.x, x, w) - c[0]!, lerp(t.from.y, y, w) - c[1]!, t.from.z + TOSS * w + (z - t.from.z - TOSS) * w * w - c[2]!);
}
const C = [0, 0, 0];
