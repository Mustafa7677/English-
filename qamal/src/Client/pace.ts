/** How fine the picture is: as many pixels as the graphics card manages, and fewer only where that really makes it more fluent. */
import type { PictureName } from '../Rendering/renderer.ts';

/** Millions of pixels: at most for each quality, and the fewest with which a picture is still readable. */
const MOST: Record<PictureName, number> = { lightest: 0.45, light: 0.7, low: 1.15, medium: 2.1, high: 3.7, ultra: 8.3 }, LEAST = 0.36;
/** Pixels to draw for every pixel of the page, from the coarsest to the finest picture. `ratio`: how many the screen has for it. */
export function finest(q: PictureName, w: number, h: number, ratio: number): [number, number] { const area = Math.max(1, w * h) / 1e6, most = Math.min(ratio, Math.sqrt(MOST[q] / area)); return [Math.min(most, Math.sqrt(LEAST / area)), most]; }

/** Frames looked at together, and how many of the longest are taken for hitches; seconds of a usual frame that is too long, and of one that leaves room. */
const LOOK = 24, HITCHES = 3, SLOW = 1 / 42, EASY = 1 / 55;
/** Fewer pixels have helped if at least this share of what could be hoped for was gained. For how many looks that answer holds. */
const HELP = 0.3, HOLDS = 120;

export class Pace {
  /** Pixels for every pixel of the page. */ scale: number; min: number; max: number; private first: number;
  private frames: number[] = []; private calm = 0; private patience = 4; /** What was changed last and how long frames took before. */ private trial: { from: number; t: number } | null = null; /** So long takes a frame however few pixels it has. */ private floor = 0; private sure = 0;
  constructor(min = 0.5, max = 1, first = max) { this.min = min; this.max = max; this.scale = this.first = first; }
  /** Call with the length of every frame in seconds. True when the scale has changed. */
  push(dt: number): boolean {
    this.frames.push(dt); if (this.frames.length < LOOK) return false; let t = 0; for (const f of this.frames.sort((a, b) => a - b).slice(0, LOOK - HITCHES)) t += f / (LOOK - HITCHES); this.frames = [];
    if (this.sure > 0 && --this.sure === 0) this.floor = 0; const was = this.trial; this.trial = null;
    if (was && was.from > this.scale && t > was.t * (1 - HELP * (1 - (this.scale / was.from) ** 2))) { this.floor = t; this.sure = HOLDS; return this.set(was.from); }
    if (t > Math.max(SLOW, this.floor * 1.1)) {
      this.calm = 0; if (was && was.from < this.scale) { this.patience = Math.min(256, this.patience * 2); return this.set(was.from); }
      return this.scale > this.min && this.attempt(this.scale * 0.86, t);
    }
    if (t > Math.max(EASY, this.floor * 1.05) || this.scale >= this.max || ++this.calm < this.patience) return false; this.calm = 0; return this.attempt(this.scale * 1.12, t);
  }
  private set(to: number): boolean { const old = this.scale; this.scale = Math.min(this.max, Math.max(this.min, to)); return this.scale !== old; }
  private attempt(to: number, t: number): boolean { this.trial = { from: this.scale, t }; return this.set(to); }
  /** Other limits, for instance in another window. True when the scale has changed. */
  range(min: number, max: number, first = this.first): boolean { this.min = min; this.max = max; this.first = first; this.trial = null; return this.set(this.scale); }
  /** Begins anew, for instance after the quality was changed. */
  reset(): void { this.scale = this.first; this.frames = []; this.trial = null; this.calm = this.floor = this.sure = 0; this.patience = 4; }
}
