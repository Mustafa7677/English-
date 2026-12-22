/** Keeps the picture fluent: draws fewer pixels when frames take too long, more when there is time again. */

/** Frames looked at together; seconds of an average frame that is too long, and of one that leaves room. */
const LOOK = 30, SLOW = 1 / 48, EASY = 1 / 57;

export class Pace {
  /** Share of the full width and height. */ scale = 1; readonly min: number; readonly max: number;
  private n = 0; private sum = 0; private calm = 0; private patience = 4; /** Average before pixels were taken away. */ private before = 0; private off = false;
  constructor(min = 0.5, max = 1) { this.min = min; this.max = max; }
  /** Call with the length of every frame in seconds. True when the scale has changed. */
  push(dt: number): boolean {
    this.sum += Math.min(dt, 0.1); if (++this.n < LOOK) return false; const t = this.sum / this.n; this.n = this.sum = 0; if (this.off) return false;
    if (t > SLOW) {
      this.calm = 0; if (this.scale > this.min) { if (!this.before) this.before = t; this.patience = Math.min(256, this.patience * 2); this.scale = Math.max(this.min, this.scale * 0.86); return true; }
      if (this.before && t > this.before * 0.9) { this.off = true; this.scale = this.max; return true; } // pixels are not what takes the time
      return false;
    }
    this.before = 0; if (t < EASY && this.scale < this.max && ++this.calm >= this.patience) { this.calm = 0; this.scale = Math.min(this.max, this.scale + 0.1); return true; } return false;
  }
  /** Begins anew, for instance after the quality was changed. */
  reset(): void { this.scale = this.max; this.n = this.sum = this.calm = this.before = 0; this.patience = 4; this.off = false; }
}
