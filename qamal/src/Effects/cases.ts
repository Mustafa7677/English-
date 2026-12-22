/** Spent cases: thrown out of the weapon, they bounce, ring and come to lie. */
import { axisAngle, basis, qmul, Xf } from '../Animation/xf.ts';
import type { Rng } from '../Engine/random.ts';
import { MASK } from '../Physics/surfaces.ts';
import { dot, ma, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { FxDef } from '../Weapons/defs.ts';

export type CaseKind = Exclude<FxDef['case'], 'none'>;
/** Real sizes in inches: radius and length. */
export const CASE_SIZE: Record<CaseKind, readonly [number, number]> = { pistol: [0.2, 0.76], magnum: [0.27, 1.3], rifle: [0.2, 1.62], long: [0.3, 2.8], shell: [0.4, 2.7] };
export interface Case { live: boolean; kind: CaseKind; xf: Xf; v: V3; /** Axis and speed of the tumbling, degrees per second. */ axis: V3; spin: number; still: boolean; age: number }
const LIFE = 14;

export class Cases {
  readonly list: Case[] = []; private max: number; private world: CollisionWorld; private ring: (k: CaseKind, p: V3, speed: number, surface: number) => void;
  constructor(world: CollisionWorld, max: number, ring: (k: CaseKind, p: V3, speed: number, surface: number) => void) { this.world = world; this.max = max; this.ring = ring; }
  clear(): void { this.list.length = 0; }
  eject(kind: FxDef['case'], p: V3, dir: V3, vel: V3, r: Rng): void {
    if (kind === 'none') return; let c = this.list.find((x) => !x.live); if (!c) { if (this.list.length < this.max) { c = { live: true, kind, xf: new Xf(), v: v3(), axis: v3(), spin: 0, still: false, age: 0 }; this.list.push(c); } else c = this.list.reduce((a, b) => (b.age > a.age ? b : a)); }
    const s = r.range(95, 150) * (kind === 'shell' || kind === 'long' ? 0.8 : 1), j = (): number => r.range(-14, 14); c.live = true; c.kind = kind; c.still = false; c.age = 0; c.xf.pos(p.x, p.y, p.z).rot(axisAngle(r.range(-1, 1), r.range(-1, 1), 0.3, r.range(60, 120))); c.v = v3(dir.x * s + vel.x + j(), dir.y * s + vel.y + j(), dir.z * s + vel.z + r.range(30, 70)); c.axis = v3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)); c.spin = r.range(500, 1300);
  }
  step(dt: number): void {
    for (const c of this.list) {
      if (!c.live) continue; c.age += dt; if (c.age > LIFE) { c.live = false; continue; } if (c.still) continue;
      c.v.z -= 800 * dt; const from = v3(c.xf.x, c.xf.y, c.xf.z), rad = CASE_SIZE[c.kind][0], t = this.world.ray(from, ma(from, c.v, dt), MASK.SHOT); c.xf.rot(qmul(axisAngle(c.axis.x, c.axis.y, c.axis.z, c.spin * dt), [c.xf.qx, c.xf.qy, c.xf.qz, c.xf.qw]));
      if (!t.hit) { c.xf.pos(from.x + c.v.x * dt, from.y + c.v.y * dt, from.z + c.v.z * dt); continue; }
      const n = t.normal, at = ma(ma(from, c.v, dt * t.fraction), n, 0.05), into = dot(c.v, n), speed = -into; c.xf.pos(at.x, at.y, at.z); if (speed > 45) this.ring(c.kind, at, speed, t.surface);
      c.v = v3((c.v.x - n.x * into) * 0.6 - n.x * into * 0.36, (c.v.y - n.y * into) * 0.6 - n.y * into * 0.36, (c.v.z - n.z * into) * 0.6 - n.z * into * 0.36); c.spin *= 0.55;
      if (n.z > 0.7 && speed < 50) { // comes to rest on its side
        const a = c.xf.dir(0, 0, 1), k = a[0]! * n.x + a[1]! * n.y + a[2]! * n.z, x = a[0]! - n.x * k, y = a[1]! - n.y * k, z = a[2]! - n.z * k, l = Math.hypot(x, y, z), q = basis([n.x, n.y, n.z], l > 0.05 ? [x, y, z] : [1, 0, 0]); c.xf.pos(at.x + n.x * rad, at.y + n.y * rad, at.z + n.z * rad).rot(q); c.still = true;
      }
    }
  }
}
