import { describe, expect, it } from 'vitest';
import { Logbook } from '../Client/logbook.ts';

const MINUTE = 60_000, DAY = 1440 * MINUTE;
type Store = Record<string, string>;
/** One device with its clock and its storage, on which one page after another is opened. */
class Device {
  t = 1_800_000_000_000; store: Store = {}; tabs: Record<string, Store> = {}; alive = new Set<string>(); broken = false;
  private box(of: () => Store): () => Pick<Storage, 'getItem' | 'setItem'> { return () => { if (this.broken) throw new Error('no'); return { getItem: (k) => of()[k] ?? null, setItem: (k, v) => { of()[k] = v; } }; }; }
  open(tab = 'first'): Promise<Logbook> { return Logbook.open(this.box(() => this.store), this.box(() => (this.tabs[tab] ??= {})), () => this.t, async (id) => this.alive.has(id)); }
  /** A page that is there for so long at a step, in ms. */
  async at(step: string, ms = 3000, tab = 'first'): Promise<Logbook> { const b = await this.open(tab); b.step(step); for (let i = 0; i < ms; i += 1000) { this.t += 1000; b.beat(); } return b; }
}
const seen = (b: Logbook): unknown[] => [b.ease, b.fall, b.asks], ALL = ['files 10%', 'textures 50%', 'menu', 'play'];

describe('the logbook', () => {
  it('lets the first start be an ordinary one', async () => { expect(seen(await new Device().open())).toEqual([0, null, false]); });
  it('finds nothing wrong with a page that was closed', async () => { for (const step of ALL) { const d = new Device(); (await d.at(step)).rest(true); d.t += 1000; expect(seen(await d.open())).toEqual([0, null, false]); } });
  it('makes the start after a death lighter, and says where it was, however late somebody goes on', async () => {
    for (const step of ALL) for (const wait of [1500, 40 * MINUTE]) { const d = new Device(); await d.at(step); d.t += wait; const b = await d.open(); expect(seen(b)).toEqual([1, { step, ease: 0 }, false]); }
  });
  it('stays with the light picture for a month, however well that goes', async () => {
    const d = new Device(); await d.at('warm 92%'); d.t += 1500; (await d.at('menu', 60_000)).rest(true); for (let i = 0; i < 3; i++) { d.t += 9 * DAY; const b = await d.at('menu', 60_000, `visit ${i}`); expect(seen(b)).toEqual([1, null, false]); b.rest(true); } d.t += 4 * DAY; expect(seen(await d.open())).toEqual([0, null, false]);
  });
  it('asks before it tries the lightest one, when the light one has died too', async () => {
    const d = new Device(); await d.at('textures 50%'); d.t += 1000; await d.at('level 88%'); d.t += 20 * MINUTE; const b = await d.at('menu', 0); expect(seen(b)).toEqual([2, { step: 'level 88%', ease: 1 }, true]); b.beat(); d.t += 1000; const c = await d.open(); expect(seen(c)).toEqual([2, { step: 'menu', ease: 2 }, true]); c.step('menu'); c.rest(true); d.t += DAY; expect(seen(await d.open())).toEqual([2, null, false]);
  });
  it('asks as well when the link is opened once more in a new tab, on a device that has died before', async () => { const d = new Device(); await d.at('textures 50%'); d.t += 1000; await d.at('play'); d.t += 20 * MINUTE; expect(seen(await d.open('second'))).toEqual([2, { step: 'play', ease: 1 }, true]); });
  it('does not take it for a death when somebody shut the app around it, which nobody tells a page', async () => { for (const step of ['menu', 'play']) { const d = new Device(); await d.at(step, 30_000); d.t += 5 * MINUTE; expect(seen(await d.open('second'))).toEqual([0, null, false]); } });
  it('is careful only once when a page vanished while it was loading, unless that happens again', async () => {
    const d = new Device(); await d.at('textures 50%'); d.t += 5 * MINUTE; const b = await d.at('menu', 30_000, 'second'); expect(seen(b)).toEqual([1, { step: 'textures 50%', ease: 0 }, false]); b.rest(true); d.t += DAY; const c = await d.at('files 0%', 3000, 'third'); expect(seen(c)).toEqual([0, null, false]);
    d.t += 5 * MINUTE; const e = await d.at('files 0%', 3000, 'fourth'); expect(seen(e)).toEqual([1, { step: 'files 0%', ease: 0 }, false]); e.rest(true); d.t += 1000; expect(seen(await d.open())).toEqual([1, null, false]); // that one was left before it could show anything
  });
  it('is careful once, too, when the next page comes at once and nobody knows whether it is the same tab', async () => { const d = new Device(); await d.at('play', 30_000); d.t += 3000; const b = await d.at('menu', 30_000, 'second'); expect(seen(b)).toEqual([1, { step: 'play', ease: 0 }, false]); b.rest(true); d.t += 1000; expect(seen(await d.open('third'))).toEqual([0, null, false]); });
  it('knows that another window is still open', async () => { for (const tab of ['first', 'second']) { const d = new Device(), a = await d.at('play'); d.alive.add(a.id); d.t += 1000; expect(seen(await d.open(tab)), tab).toEqual([0, null, false]); } });
  it('counts a death only while the page was looked at', async () => { const d = new Device(), a = await d.at('play'); a.rest(true); a.beat(); d.t += 2000; expect((await d.open()).fall).toBeNull(); const f = new Device(), b = await f.at('play'); b.rest(true); b.rest(false); f.t += 2000; expect((await f.open()).fall).toEqual({ step: 'play', ease: 0 }); });
  it('remembers a graphics card that gave up', async () => { const d = new Device(), a = await d.at('play'); expect(a.fell()).toBe(1); a.step('files 0%'); a.rest(true); d.t += DAY; const b = await d.open(); expect(seen(b)).toEqual([1, null, false]); expect(b.fell()).toBe(2); expect(b.asks).toBe(false); });
  it('remembers where the last three have ended, until the light picture is given up', async () => {
    const d = new Device(); expect((await d.at('menu')).falls).toEqual([]); d.t += 1000; await d.at('textures 50%'); d.t += 1000; const b = await d.at('play'); expect(b.falls).toEqual([{ step: 'menu', ease: 0 }, { step: 'textures 50%', ease: 1 }]); b.fell(); expect(b.falls.at(-1)).toEqual({ step: 'play, card', ease: 2 }); d.t += 1000; const c = await d.at('menu'), last = [{ step: 'textures 50%', ease: 1 }, { step: 'play, card', ease: 2 }, { step: 'play', ease: 2 }]; expect(c.falls).toEqual(last); c.rest(true); d.t += DAY; const e = await d.at('menu'); expect(e.falls).toEqual(last); e.forgive(); e.rest(true); expect((await d.open()).falls).toEqual([]);
    const f = new Device(); await f.at('menu'); f.t += 1000; (await f.at('menu')).rest(true); f.t += 31 * DAY; expect((await f.open()).falls).toEqual([]);
  });
  it('does not take a page that only tells of trouble for one that loads', async () => { for (const step of ['asked', 'trouble']) { const d = new Device(); await d.at(step, 30_000); d.t += 5 * MINUTE; expect(seen(await d.open('second'))).toEqual([0, null, false]); } });
  it('begins anew when the player chooses the picture', async () => { const d = new Device(); await d.at('textures 50%'); d.t += 1000; const b = await d.at('menu'); expect(b.ease).toBe(1); b.forgive(); expect(b.ease).toBe(0); b.rest(true); d.t += 1000; expect(seen(await d.open())).toEqual([0, null, false]); });
  it('gets along without a storage, and with rubbish in it', async () => {
    const d = new Device(); d.broken = true; const b = await d.at('menu'); b.rest(true); b.forgive(); expect(seen(b)).toEqual([0, null, false]); d.broken = false;
    for (const junk of ['', '{', 'null', '7', '[]', '{"v":1}', '{"v":0,"step":"play","at":1}', JSON.stringify({ v: 1, id: 3, step: {}, at: 'x', rests: 0, ease: 9, strikes: -4, since: null, good: 1 }), JSON.stringify({ v: 1, id: 'a', step: 'menu', at: 1, rests: true, ease: 0, strikes: 2, since: d.t, good: true, falls: 'x' })]) { d.store = Object.fromEntries([['qamal.log', junk]]); expect(seen(await d.open()), junk).toEqual([0, null, false]); }
  });
  it('writes little: a step, and now and then that it still lives', async () => { const d = new Device(); let n = 0; d.store = new Proxy({}, { set: (o: Store, k: string, v: string) => { n++; o[k] = v; return true; } }); const b = await d.open(); n = 0; for (let i = 0; i < 300; i++) b.step('files 3 %'); expect(n).toBe(1); b.step('play'); n = 0; for (let i = 0; i < 60 * 60; i++) { d.t += 1000 / 60; b.beat(); } expect(n).toBeGreaterThan(9); expect(n).toBeLessThan(21); });
});
