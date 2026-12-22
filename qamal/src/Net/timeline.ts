/**
 * Messages arrive unevenly; people have to move evenly. So others are shown as they were a moment ago: far enough back that the
 * next message is nearly always there already, and no farther.
 */
import { clamp } from '../Physics/vec.ts';

/** Seconds for which the way of the messages is remembered. */
const WINDOW = 3;
/** Nobody is shown later than this, or moved on by guessing for longer than this, seconds. */
const LATEST = 0.35, GUESS = 0.15;
/** The two states around a moment, the share of the way between them, and for how long the last one has to be thought on. */
export interface Moment<S> { a: S; b: S; k: number; ahead: number }

export class Timeline<S extends { t: number }> {
  private list: S[] = []; /** When messages came, by how much the clocks differed then, and how old the one before had become. */ private seen: { at: number; gap: number; wait: number }[] = []; private first = 0; private back = 0.1; private shown: number | null = null;
  get last(): S | undefined { return this.list.at(-1); }

  /** Takes a new state. False when it is not new. */
  push(s: S, now: number): boolean {
    let last = this.last; if (last && s.t <= last.t) { if (last.t - s.t < 2) return false; this.list = []; this.seen = []; this.shown = null; last = undefined; } // much earlier: the page has begun anew
    const was = this.seen.at(-1); if (was && last && now - was.at - (s.t - last.t) > 0.4) this.seen = []; // the other page has slept, or the way has become longer
    this.list.push(s); if (this.list.length > 48) this.list.shift(); this.seen.push({ at: now, gap: now - s.t, wait: now - (last?.t ?? s.t - 0.05) }); while (now - this.seen[0]!.at > WINDOW) this.seen.shift();
    // a few late ones do not hold up everybody
    this.first = this.seen.reduce((m, x) => Math.min(m, x.gap), Infinity); const waits = this.seen.map((x) => x.wait - this.first).sort((a, b) => b - a); this.back = clamp(waits[Math.floor(waits.length * 0.06)]! + 0.012, 0.04, LATEST); return true;
  }

  /** The moment to show `dt` seconds after the last one; nothing as long as nothing has come. */
  look(now: number, dt: number): Moment<S> | null {
    const l = this.list, n = l.length; if (!n) return null; const want = now - this.first - this.back, off = this.shown === null ? Infinity : want - this.shown - dt; if (this.shown === null || Math.abs(off) > 0.4) this.shown = want; else this.shown += dt * (1 + clamp(off * 3, -0.2, 0.2));
    const t = this.shown; let i = n - 1; while (i > 0 && l[i]!.t > t) i--; const a = l[i]!, b = l[i + 1]; if (i > 1) l.splice(0, i - 1); if (b && t > a.t) return { a, b, k: (t - a.t) / (b.t - a.t), ahead: 0 }; return { a, b: a, k: 0, ahead: clamp(t - a.t, 0, GUESS) };
  }
}
