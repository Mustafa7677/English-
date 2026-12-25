/** Buttons that tell a short tap from a finger that stays. */

/** A finger that lies there for a shorter time has tapped, seconds. */
const TAP = 0.35;

/** For work that takes seconds: it goes on while a finger holds it, and after a short tap until it is stopped. */
export class Latch {
  /** The work is wanted now. */ on = false; private finger = false; private since = 0; private before = false;
  /** A finger comes down on the button at a time in seconds. */
  down(t: number): void { this.before = this.on; this.on = this.finger = true; this.since = t; }
  up(t: number): void { if (!this.finger) return; this.finger = false; this.on = !this.before && t - this.since < TAP; }
  /** The player does something else. */
  other(): void { if (!this.finger) this.on = false; }
  /** There is nothing to do any more. */
  clear(): void { this.on = this.finger = false; }
}

/** A finger that stays so long, or slides so far (pixels), wants the wheel of phrases. */
const STAY = 0.22, SLIDE = 14;
/** For talking: a short tap points at something, a finger that stays or slides opens the wheel. */
export class Grip {
  open = false; private since = -1; private far = 0;
  down(t: number): void { this.since = t; this.far = 0; this.open = false; }
  /** The finger is so far from where it came down now. */
  slide(dx: number, dy: number): void { this.far = Math.max(this.far, Math.hypot(dx, dy)); }
  /** Call for every picture; true when the wheel has to open now. */
  frame(t: number): boolean { if (this.since < 0 || this.open || (t - this.since < STAY && this.far < SLIDE)) return false; return (this.open = true); }
  /** What the finger wanted; `late`: the wheel, but there was no picture in which it could have opened. */
  up(t: number): 'tap' | 'wheel' | 'late' | null { const { since, open, far } = this; this.clear(); return since < 0 ? null : open ? 'wheel' : t - since < STAY && far < SLIDE ? 'tap' : 'late'; }
  clear(): void { this.since = -1; this.open = false; }
}
