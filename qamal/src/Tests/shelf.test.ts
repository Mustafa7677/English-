/** The store of recordings: they are made beside the game where that is possible, and no picture waits for them. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { make, soundsOf, STARTERS, variants, type Made } from '../Audio/bank.ts';
import { cuesOf } from '../Audio/cues.ts';
import { ROOMS } from '../Audio/synth.ts';
import { Shelf, type Hire } from '../Audio/shelf.ts';
import { v3 } from '../Physics/vec.ts';
import { WEAPONS } from '../Weapons/defs.ts';

/** A helper that answers when the test says so. */
class Helper {
  asked: string[] = []; hired = 0; closed = 0; private answer: Parameters<Hire>[0] = () => {}; private lost: () => void = () => {};
  readonly hire: Hire = (answer, lost) => { this.hired++; this.answer = answer; this.lost = lost; return { ask: (key, n) => { this.asked.push(`${key}|${n}`); }, close: () => { this.closed++; } }; };
  /** Hands over the oldest one that is still open, or this one. */
  give(job = this.asked[0]!): void { this.asked.splice(this.asked.indexOf(job), 1); const [key, n] = job.split('|') as [string, string]; this.answer(key, +n, new Float32Array([+n + 1])); }
  fail(): void { this.lost(); }
}
/** Nobody has this sound: whoever makes it on the spot would show it. */
const FEW = ['press', 'hover', 'dry', 'word', 'beep'];

describe('the store of recordings', () => {
  beforeEach(() => { vi.stubGlobal('AudioBuffer', class { duration: number; constructor(o: { length: number }) { this.duration = o.length / 44100; } copyToChannel(): void {} }); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('has a recipe for every name: loops of the town and answers of rooms as well', () => { const sides = (w: Made): number => (w.length > 2 ? 1 : w.length); expect(sides(make('air:drip', 0))).toBe(1); for (const k of ROOMS) expect(sides(make(`room:${k}`, 0)), k).toBe(2); expect(make('dry', 0)).toEqual(make('dry', 0)); });
  it('makes them itself, a few at a time, when nobody helps', () => { const s = new Shelf(); s.prepare(FEW); expect(s.work(0, 0.02)).toBe(4); let n = 9; while (n > 0) n = s.work(4, 0.02); expect(s.pick('dry')).not.toBeNull(); });
  it('keeps only one recording of each thing where memory is short', () => {
    const s = new Shelf(null, 1), key = STARTERS(['tulki']).find((k) => variants(k) > 1)!; s.prepare([key]); expect(s.work(0, 0.02)).toBe(0); const b = s.pick(key); expect(b).not.toBeNull(); for (let i = 0; i < 20; i++) expect(s.pick(key)).toBe(b); expect(s.work(0, 0.02)).toBe(0);
  });
  it('and makes at once what is missing then', () => { const s = new Shelf(), got: AudioBuffer[] = []; expect(s.pick('press')).not.toBeNull(); s.when('room:room', (b) => got.push(b)); expect(got).toHaveLength(1); });

  it('has them made beside the game, in the wished order, a few ahead', () => {
    const h = new Helper(), s = new Shelf(h.hire); s.prepare(FEW); expect(h.asked).toEqual(['press|0', 'hover|0', 'dry|0']); h.give(); expect(h.asked).toEqual(['hover|0', 'dry|0', 'word|0']); expect(s.pick('press')).not.toBeNull(); expect(s.work(4, 0.02), 'what is left').toBe(4);
  });
  it('never makes one twice', () => { const h = new Helper(), s = new Shelf(h.hire); s.prepare(['press', 'dry']); s.prepare(['dry', 'press', 'word']); h.give(); s.prepare(['press']); while (h.asked.length) h.give(); expect(h.hired).toBe(1); expect(s.work(4, 0.02)).toBe(0); });
  it('does not wait: what is missing is asked for before all the rest, and told when it is there', () => {
    const h = new Helper(), s = new Shelf(h.hire), late: AudioBuffer[] = []; s.prepare([...FEW, 'shot:qasqyr']); expect(s.pick('shot:qasqyr', (b) => late.push(b))).toBeNull(); h.give(); const job = h.asked.at(-1)!; expect(job).toMatch(/^shot:qasqyr/); expect(late).toEqual([]); h.give(job); expect(late).toHaveLength(1); expect(s.pick('shot:qasqyr'), 'any of them will do').toBe(late[0]); s.pick('kill:head'); h.give(); expect(h.asked.at(-1), 'also what nobody has ordered').toBe('kill:head|0');
  });
  it('uses what there is while another one of the same name is still being made', () => { const h = new Helper(), s = new Shelf(h.hire); s.prepare(['strike:stone']); h.give(); for (let i = 0; i < 20; i++) expect(s.pick('strike:stone')).not.toBeNull(); expect(variants('strike:stone')).toBeGreaterThan(1); });
  it('sends the helper home when nothing is left, and calls again when there is more', () => { const h = new Helper(), s = new Shelf(h.hire); s.prepare(['press']); s.work(4, 0.02); expect(h.closed).toBe(0); h.give(); s.work(4, 0.02); expect(h.closed).toBe(1); s.work(4, 0.02); expect(h.closed).toBe(1); s.prepare(['dry']); expect(h.hired).toBe(2); expect(h.asked).toEqual(['dry|0']); });

  it('goes on alone when the helper fails, and those who wait get theirs', () => { const h = new Helper(), s = new Shelf(h.hire), got: AudioBuffer[] = []; s.prepare(FEW); s.when('room:room', (b) => got.push(b)); h.fail(); expect(got).toHaveLength(1); expect(s.work(0, 0.02)).toBe(4); let n = 9; while (n > 0) n = s.work(4, 0.02); expect(h.hired).toBe(1); expect(s.pick('beep')).not.toBeNull(); });
  it('and also when there can be none at all', () => { const s = new Shelf(() => { throw new Error('SecurityError'); }); expect(() => s.prepare(FEW)).not.toThrow(); expect(s.pick('press')).not.toBeNull(); });
  it('does not wait for ever for one who never answers', () => { const h = new Helper(), s = new Shelf(h.hire); s.prepare(FEW); for (let i = 0; i < 40; i++) s.work(4, 0.02); h.give(); for (let i = 0; i < 100; i++) s.work(4, 0.02); expect(h.closed, 'slow is not silent').toBe(0); expect(s.pick('dry')).toBeNull(); for (let i = 0; i < 400; i++) s.work(4, 0.02); expect(h.closed).toBe(1); expect(s.pick('dry')).not.toBeNull(); });
  it('a page that has slept does not count its sleep', () => { const h = new Helper(), s = new Shelf(h.hire); s.prepare(FEW); s.work(4, 3600); s.work(4, 0.02); expect(h.closed).toBe(0); });
  it('whoever cannot use a recording is told of, and the rest goes on', () => { const h = new Helper(), s = new Shelf(h.hire), told: unknown[] = []; s.refused = (e) => told.push(e); s.prepare(['press', 'dry']); s.when('press', () => { throw new Error('NotSupportedError'); }); h.give(); h.give(); expect(told).toHaveLength(1); expect(s.pick('dry')).not.toBeNull(); });
  it('begins with what is heard in the menu', () => { const all = STARTERS(['qasqyr', 'tulki', 'he']); expect(all.indexOf('press')).toBeLessThan(3); expect(all.indexOf('air:wind')).toBeLessThan(all.indexOf('shot:qasqyr')); expect(all.indexOf('room:court')).toBeLessThan(all.indexOf('shot:qasqyr')); expect(new Set(all).size).toBe(all.length); });
  it('knows beforehand how every weapon sounds, so that no fight waits for it', () => { const all = new Set([...STARTERS([]), ...WEAPONS.flatMap(soundsOf)]), p = v3(100, 0, 0); for (const w of WEAPONS) for (const c of w.grenade ? cuesOf({ type: 'burst', w, p, by: null }, v3()) : w.slot < 4 && w.class !== 'melee' ? cuesOf({ type: 'shot', w, flights: [], tracer: false }, v3()) : []) expect(all, w.id).toContain(c.key); expect(all).toContain('shot:jasyn'); expect(all).toContain('blast:decoy'); });
});
