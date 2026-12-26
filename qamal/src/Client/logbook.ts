/**
 * What a start leaves behind for the next one. A page that dies, on a phone mostly for want of memory, cannot say anything any more, so it writes down beforehand
 * how far it is. Whoever comes after it reads that, draws a lighter picture, and can say where the last one ended.
 */

/** How much lighter than usual: not at all, light, or as light as it gets. */
export type Ease = 0 | 1 | 2;
/** The end of a page that died: what it was doing, and how light its picture was already. */
export interface Fall { readonly step: string; readonly ease: Ease }
interface Entry { v: 1; id: string; /** What the page was doing, and when it last said so, ms. */ step: string; at: number; /** It was closed or put aside; whatever happens to it then is no fault of the game. */ rests: boolean; ease: Ease; /** How sure it is that this device needs a light picture: 1 = perhaps, more = yes. */ strikes: number; /** When that was found out, ms. */ since: number; /** It ran for a while without dying. */ good: boolean; /** The last ends, as long as they matter. */ falls: Fall[] }
type Box = () => Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'qamal.log', calmly = (f: () => void): void => { try { f(); } catch { /* it goes without */ } };
/** Milliseconds between two signs of life; so soon after the last one the next page can only have been opened because it died; until a page has proved itself; for which a light picture is kept. How many ends are remembered. */
const BEAT = 5_000, FRESH = 12_000, PROOF = 20_000, KEEP = 30 * 86_400_000, TRAIL = 3;
const loads = (step: string): boolean => /^(start|files|map|textures|level|warm)/.test(step), number = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), level = (x: unknown): x is Ease => x === 0 || x === 1 || x === 2, more = (e: Ease): Ease => (e ? 2 : 1);

function peek(tab: Box): string | null { try { return tab().getItem(KEY); } catch { return null; } }
function read(box: Box): Entry | null {
  try {
    const e = JSON.parse(box().getItem(KEY) ?? 'null') as Partial<Entry> | null; if (!e || e.v !== 1 || typeof e.id !== 'string' || typeof e.step !== 'string' || !number(e.at) || typeof e.rests !== 'boolean' || !level(e.ease) || !number(e.strikes) || e.strikes < 0 || !number(e.since) || typeof e.good !== 'boolean') return null;
    return { ...(e as Entry), falls: Array.isArray(e.falls) ? e.falls.filter((f: Partial<Fall> | null) => typeof f?.step === 'string' && level(f.ease)) : [] };
  } catch { return null; }
}

export class Logbook {
  /** How the last page died, if it did. */ readonly fall: Fall | null; private e: Entry; private box: Box; private now: () => number; /** When it was ready to be played with. */ private ready = 0;
  private constructor(box: Box, now: () => number, e: Entry, fall: Fall | null) { this.box = box; this.now = now; this.e = e; this.fall = fall; }

  /** `tab`: what is kept for this tab of the browser alone. `alive`: whether the page with that name is still open, in another window. */
  static async open(box: Box, tab: Box, now: () => number, alive: (id: string) => Promise<boolean>): Promise<Logbook> {
    const t = now(), old = read(box), e: Entry = { v: 1, id: Math.random().toString(36).slice(2, 12), step: 'start', at: t, rests: false, ease: 0, strikes: 0, since: t, good: false, falls: [] }; let fall: Fall | null = null;
    if (old) {
      if (t - old.since < KEEP) { e.strikes = old.strikes; e.since = old.since; e.falls = old.falls; }
      // a page of this same tab that went without a word has died. One of another tab may also have been shut together with the app around it, which nobody tells a page
      const same = peek(tab) === old.id, ago = t - old.at, likely = loads(old.step) || e.strikes > 1 || (ago >= 0 && ago < FRESH), sure = old.rests || !(same || likely) || (await alive(old.id)) ? 0 : same ? 2 : 1;
      if (sure) { fall = { step: old.step, ease: old.ease }; e.falls = [...e.falls, fall].slice(-TRAIL); e.strikes += sure; e.since = t; e.ease = more(old.ease); } else if (e.strikes === 1 && old.good) e.strikes = 0; else if (e.strikes) e.ease = old.ease;
    }
    const b = new Logbook(box, now, e, fall); b.write(); calmly(() => tab().setItem(KEY, e.id)); return b;
  }
  get id(): string { return this.e.id; }
  get ease(): Ease { return this.e.ease; }
  /** Where this device has stopped lately, the last one at the end. */
  get falls(): readonly Fall[] { return this.e.falls; }
  /** Even a light picture was too much, so the player decides whether to go on. */
  get asks(): boolean { return this.fall !== null && this.fall.ease > 0; }

  /** Before it is done: what the page does now. */
  step(name: string): void { if (name === this.e.step) return; if (loads(name)) this.ready = 0; else this.ready ||= this.now(); this.e.step = name; this.write(); }
  /** Call often; it says now and then that the page still lives. */
  beat(): void { const t = this.now(); if (this.e.rests || t - this.e.at < BEAT) return; if (this.ready && t - this.ready > PROOF) this.e.good = true; this.write(); }
  /** The page is closed or nobody sees it, or it is seen again. */
  rest(on: boolean): void { this.e.rests = on; this.write(); }
  /** The graphics card gave up. Returns how light the picture has to be from now on. */
  fell(): Ease { const { e } = this; e.falls = [...e.falls, { step: `${e.step}, card`, ease: e.ease }].slice(-TRAIL); e.ease = more(e.ease); e.strikes += 2; e.since = this.now(); this.write(); return e.ease; }
  /** The player has chosen a picture; that counts more than what happened before. */
  forgive(): void { this.e.ease = 0; this.e.strikes = 0; this.e.falls = []; this.write(); }
  private write(): void { this.e.at = this.now(); calmly(() => this.box().setItem(KEY, JSON.stringify(this.e))); }
}

const NAME = 'qamal ';
/** Every page holds a lock with its name for as long as it lives, so that another window can tell. */
export function hold(id: string): void { calmly(() => { void navigator.locks.request(NAME + id, () => new Promise(() => {})).catch(() => {}); }); }
export async function held(id: string): Promise<boolean> { try { const all = await Promise.race([navigator.locks.query(), new Promise<null>((r) => { setTimeout(() => r(null), 500); })]); return !!all?.held?.some((l) => l.name === NAME + id); } catch { return false; } }
