/** Turns uneven frames into even ticks of the simulation. */
import { DT } from '../Config/index.ts';

/** More than this in one frame would only make the next frame later still; the game slows down instead. */
const MOST = 12;

export class Ticker {
  private rest = 0;
  /** Number of ticks to run now. */
  advance(dt: number): number { this.rest += Math.max(0, dt); let n = Math.floor(this.rest / DT + 1e-9); this.rest = Math.max(0, this.rest - n * DT); if (n > MOST) { n = MOST; this.rest = 0; } return n; }
  /** Place of the frame between the last two ticks, 0..1. */
  get alpha(): number { return Math.min(1 - 1e-9, this.rest / DT); }
}
