/** All recordings that exist so far. A helper makes them beside the game where the browser allows it; else the game does it itself in quiet moments. */
import { drop } from '../Engine/memory.ts';
import { make, variants, type Made } from './bank.ts';
import { RATE } from './synth.ts';

/** Somebody who makes recordings elsewhere: is asked for one by name and number, and answers whenever it is ready. */
export interface Helper { ask(key: string, n: number): void; close(): void }
export type Hire = (answer: (key: string, n: number, made: Made) => void, lost: () => void) => Helper;
type Use = (b: AudioBuffer) => void;
/** Orders that lie with the helper: enough that it never waits, few enough that what is urgent comes soon. */
const AHEAD = 3;
/** Seconds without an answer after which the helper counts as lost, and how much of them one picture can bring: a page that slept has not waited. */
const SILENT = 6, STEP = 0.1;

const buffer = (w: Made): AudioBuffer => { const c = Array.isArray(w) ? w : [w], b = new AudioBuffer({ length: c[0]!.length, sampleRate: RATE, numberOfChannels: c.length }); c.forEach((x, i) => { b.copyToChannel(x, i); drop(x); }); return b; };
const read = (job: string): [string, number] => { const i = job.lastIndexOf('|'); return [job.slice(0, i), +job.slice(i + 1)]; };

export class Shelf {
  private store = new Map<string, (AudioBuffer | undefined)[]>(); private last = new Map<string, number>(); /** Whatever was ever ordered. */ private known = new Set<string>(); /** Not begun yet, in the wished order. */ private jobs: string[] = []; /** With the helper. */ private out: string[] = [];
  private waiting = new Map<string, Use[]>(); private hire: Hire | null; private helper: Helper | null = null; private silent = 0;
  /** Somebody could not use what was made for them. */ refused = (e: unknown): void => { console.error(e); };
  /** `most`: at most so many recordings of the same thing. */ private most: number;
  constructor(hire: Hire | null = null, most = Infinity) { this.hire = hire; this.most = most; }
  private count(key: string): number { return Math.min(this.most, variants(key)); }

  /** Orders these; nobody waits for them. */
  prepare(keys: readonly string[]): void { for (const k of keys) this.order(k); this.send(); }
  private order(key: string): void { for (let i = 0; i < this.count(key); i++) { const job = `${key}|${i}`; if (!this.known.has(job)) { this.known.add(job); this.jobs.push(job); } } }
  /** Goes on with what was ordered: with nobody to help for about `ms` milliseconds, else it only watches the helper. Returns how much is left. */
  work(ms: number, dt: number): number {
    if (this.helper) { if (!this.out.length) this.leave(); else if ((this.silent += Math.min(dt, STEP)) > SILENT) this.alone(); }
    else if (this.jobs.length) { const end = performance.now() + ms; do this.take(...read(this.jobs[0]!)); while (this.jobs.length && performance.now() < end); }
    return this.jobs.length + this.out.length;
  }
  /** One of the recordings behind a name, not the same twice in a row. Null while the first of them is still being made: `late` gets it then. */
  pick(key: string, late?: Use): AudioBuffer | null {
    const have = this.store.get(key); if (!have && this.hurry(key)) { if (late) this.waiting.set(key, [...(this.waiting.get(key) ?? []), late]); return null; }
    const n = this.count(key), l = this.last.get(key) ?? -1; let i = Math.floor(Math.random() * n); if (i === l) i = (i + 1) % n; if (have && !have[i]) i = have.findIndex((x) => x); this.last.set(key, i); return this.take(key, i);
  }
  /** Hands it over as soon as it is there, at once if it can. */
  when(key: string, use: Use): void { const b = this.pick(key, use); if (b) use(b); }

  /** Made here and now, unless it is there. */
  private take(key: string, i: number): AudioBuffer { const at = this.jobs.indexOf(`${key}|${i}`); if (at >= 0) this.jobs.splice(at, 1); this.known.add(`${key}|${i}`); return this.store.get(key)?.[i] ?? this.keep(key, i, make(key, i)); }
  private keep(key: string, i: number, made: Made): AudioBuffer { const b = buffer(made); let l = this.store.get(key); if (!l) this.store.set(key, (l = [])); l[i] = b; const wait = this.waiting.get(key); this.waiting.delete(key); for (const f of wait ?? []) try { f(b); } catch (e) { this.refused(e); } return b; }

  // ---------------------------------------------------------------- the helper
  private staff(): boolean {
    if (this.helper) return true; if (!this.hire) return false;
    try { const h: Helper = this.hire((key, n, made) => { if (this.helper === h) this.got(key, n, made); }, () => { if (this.helper === h) this.alone(); }); this.helper = h; return true; } catch { this.hire = null; return false; }
  }
  private send(): void { while (this.jobs.length && this.out.length < AHEAD && this.staff()) { if (!this.out.length) this.silent = 0; const job = this.jobs.shift()!; this.out.push(job); this.helper!.ask(...read(job)); } }
  private got(key: string, n: number, made: Made): void { const at = this.out.indexOf(`${key}|${n}`); if (at < 0) return; this.silent = 0; this.out.splice(at, 1); this.keep(key, n, made); this.send(); }
  /** Puts a name before all others. False when nobody can be asked. */
  private hurry(key: string): boolean {
    const mine = (job: string): boolean => read(job)[0] === key; if (!this.staff()) return false;
    if (!this.out.some(mine)) { this.order(key); const at = this.jobs.findIndex(mine); if (at > 0) this.jobs.unshift(...this.jobs.splice(at, 1)); } this.send(); return true;
  }
  private leave(): void { this.helper!.close(); this.helper = null; }
  /** Nobody helps any more: those who wait get theirs now, the rest is made here. */
  private alone(): void { this.leave(); this.hire = null; this.jobs.unshift(...this.out.splice(0)); for (const key of [...this.waiting.keys()]) this.take(key, 0); }
}
