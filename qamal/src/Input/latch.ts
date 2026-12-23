/** A button for work that takes seconds: it goes on while a finger holds it, and after a short tap until it is stopped. */

/** A finger that lies there for a shorter time has tapped, seconds. */
const TAP = 0.35;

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
