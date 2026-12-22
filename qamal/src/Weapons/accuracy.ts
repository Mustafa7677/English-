/** How far a shot may stray, and the direction a bullet finally takes. Pure functions, shared by game and tests. */
import { SHOOT } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import { angleVectors, DEG, lerp, saturate, v3, type V3 } from '../Physics/vec.ts';
import type { WeaponDef } from './defs.ts';

/** What the body of the shooter does to the aim. */
export interface Stance {
  /** Horizontal speed now and at best with this weapon, HU/s. */ speed: number; maxSpeed: number;
  grounded: boolean; ladder: boolean; /** 0 standing .. 1 crouched. */ duck: number;
  /** Seconds since the last landing and its speed, HU/s. */ sinceLand: number; landSpeed: number;
  /** Looking through the scope. */ scoped: boolean;
}

/** Radius of the cone around the aim point, degrees. `heat` is what earlier shots have added. */
export function coneOf(w: WeaponDef, s: Stance, heat: number): number {
  const p = w.spread, still = lerp(p.stand, p.crouch, s.duck);
  // small scope values are absolute (sniper rifles), large ones only narrow the usual cone (rifle sights)
  const base = s.scoped && p.scoped !== undefined ? (p.scoped > 0.5 ? still * p.scoped : p.scoped) : still;
  const run = saturate((s.speed / Math.max(1, s.maxSpeed) - SHOOT.moveFree) / (SHOOT.moveFull - SHOOT.moveFree));
  const air = s.ladder ? p.ladder : s.grounded ? 0 : p.air;
  const land = s.grounded ? p.land * saturate(s.landSpeed / SHOOT.landFull) ** 2 * tenth(s.sinceLand, SHOOT.landFade) : 0;
  return base + p.move * run + air + land + Math.min(heat, p.max);
}

/** Share left after `t` seconds of something that falls to a tenth in `time`. */
const tenth = (t: number, time: number): number => 10 ** (-t / Math.max(1e-3, time));
/** Heat left after `dt` seconds. */
export const coolDown = (heat: number, w: WeaponDef, dt: number): number => heat * tenth(dt, w.spread.recover);

/** Unit direction of one bullet: view angles, recoil offset (up and left, degrees) and a random place in the cone. */
export function scatter(yaw: number, pitch: number, up: number, left: number, cone: number, rng: Rng): V3 {
  const b = angleVectors(pitch - up, yaw + left), r = Math.tan(cone * rng.next() ** 0.7 * DEG), a = rng.next() * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
  const d = v3(b.fwd.x + b.right.x * x + b.up.x * y, b.fwd.y + b.right.y * x + b.up.y * y, b.fwd.z + b.right.z * x + b.up.z * y), l = 1 / Math.hypot(d.x, d.y, d.z);
  d.x *= l; d.y *= l; d.z *= l; return d;
}
