/** How a view is turned by a hand: quick at first, careful at the end, sometimes a little too far. Used by bots. */
import { angleDelta, clamp, DEG, type V3 } from '../Physics/vec.ts';
import { eyeHeight } from '../Player/moveState.ts';
import type { Fighter } from './fighter.ts';

export class Hand {
  /** Speed of the turn, degrees per second: yaw and pitch. */ readonly v: [number, number] = [0, 0];
  /**
   * One step towards a target. `snap` is how eagerly the hand follows, 1/s, `most` its greatest speed, `ride` the movement of the
   * target itself. Returns what is to be added to yaw and pitch.
   */
  step(yaw: number, pitch: number, toYaw: number, toPitch: number, snap: number, most: number, dt: number, ride: readonly [number, number] = [0, 0], damping = 0.82): [number, number] {
    const e = [angleDelta(yaw, toYaw), toPitch - pitch] as const, out: [number, number] = [0, 0];
    for (const i of [0, 1] as const) { const a = snap * snap * e[i] - 2 * damping * snap * (this.v[i] - ride[i]), top = i ? most * 0.6 : most; this.v[i] = clamp(this.v[i] + a * dt, -top, top); out[i] = this.v[i] * dt; }
    return out;
  }
  rest(): void { this.v[0] = this.v[1] = 0; }
}
/** Places on a body worth aiming at, HU over the feet. */
export const headOf = (f: Fighter): number => eyeHeight(f.player) + 0.8;
export const chestOf = (f: Fighter): number => eyeHeight(f.player) - 14.5 + 3 * f.player.duck;
/** Angles from a point to another. */
export function towards(from: V3, x: number, y: number, z: number): { yaw: number; pitch: number; d: number } { const dx = x - from.x, dy = y - from.y, dz = z - from.z, f = Math.hypot(dx, dy); return { yaw: Math.atan2(dy, dx) / DEG, pitch: -Math.atan2(dz, f) / DEG, d: Math.hypot(f, dz) }; }
