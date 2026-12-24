/** A decoy that lies on the ground and sounds like the gun of whoever has thrown it. */
import { Rng } from '../Engine/random.ts';
import type { V3 } from '../Physics/vec.ts';
import type { Carried } from '../Weapons/arms.ts';
import { SLOT, weapon, type WeaponDef } from '../Weapons/defs.ts';

/** Seconds until it begins, the least time between two shots of a gun that fires one by one, and how long it takes a breath between bursts. */
const LEAD = 0.35, FINGER = 0.2, BREATH = [0.7, 2.3] as const;

/** The gun on somebody's shoulder, or else the one at their side. */
export const voiceOf = (items: readonly Carried[]): WeaponDef => (items.find((i) => i.w.slot === SLOT.PRIMARY) ?? items.find((i) => i.w.slot === SLOT.SIDEARM))?.w ?? weapon('tulki');

export class Lure {
  readonly gun: WeaponDef; /** Seconds since it came to rest. */ t = 0; private rng: Rng; private next = LEAD; private left: number;
  /** Where it was thrown from decides its rhythm, so that it is the same on every page. */
  constructor(gun: WeaponDef, from: V3) { this.gun = gun; this.rng = new Rng((Math.imul(Math.round(from.x), 73856093) ^ Math.imul(Math.round(from.y), 19349663)) >>> 0); this.left = this.many(); }
  /** Shots of one burst. */
  private many(): number { const w = this.gun; return w.class === 'lmg' ? this.rng.int(7, 13) : w.auto ? this.rng.int(3, 6) : this.rng.int(1, 3); }
  /** One tick. Does it fire now? */
  step(dt: number): boolean {
    this.t += dt; if (this.t < this.next) return false; const { gun: w, rng: r } = this; if (--this.left > 0) this.next += w.auto ? w.interval : Math.max(w.interval, FINGER) * r.range(1, 1.6); else { this.left = this.many(); this.next += Math.max(w.interval * 1.1, r.range(...BREATH)); } return true;
  }
}
