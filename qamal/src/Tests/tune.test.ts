import { describe, expect, it } from 'vitest';
import { STARTERS } from '../Audio/bank.ts';
import { LENGTH, notes, Player, STRINGS, TUNE_KEYS } from '../Audio/tune.ts';

const pitch = (n: { string: number; rate: number }): number => STRINGS[n.string]! * n.rate;

describe('the tune of the menu', () => {
  it('goes round without an end', () => { const a = notes(0, LENGTH), b = notes(LENGTH * 3, LENGTH * 4); expect(a.length).toBeGreaterThan(60); expect(b.map((n) => [n.string, n.rate])).toEqual(a.map((n) => [n.string, n.rate])); a.forEach((n, i) => expect(b[i]!.at - n.at).toBeCloseTo(LENGTH * 3, 6)); });
  it('loses no note and plays none twice, however it is cut into pieces', () => { const all = notes(0, LENGTH * 2).map((n) => n.at), parts: number[] = []; for (let t = 0; t < LENGTH * 2; t += 0.37) parts.push(...notes(t, Math.min(LENGTH * 2, t + 0.37)).map((n) => n.at)); expect(parts).toEqual(all); expect(all).toEqual([...all].sort((a, b) => a - b)); });
  it('stays with the notes that sound well together', () => { for (const n of notes(0, LENGTH)) { const half = 12 * Math.log2(pitch(n) / 196); expect(Math.abs(half - Math.round(half)), String(pitch(n))).toBeLessThan(0.01); expect([0, 3, 5, 7, 10]).toContain(((Math.round(half) % 12) + 12) % 12); } });
  it('is quiet, never crowded, and takes a breath', () => {
    const l = notes(0, LENGTH); for (const n of l) { expect(n.gain).toBeGreaterThan(0.05); expect(n.gain).toBeLessThanOrEqual(1); expect(l.filter((o) => Math.abs(o.at - n.at) < 0.02).length).toBeLessThanOrEqual(2); expect(n.rate).toBeGreaterThan(0.7); expect(n.rate).toBeLessThan(1.45); }
    const loud = (t: number): number => notes(t, t + 2.5).reduce((s, n) => s + n.gain, 0), all = Array.from({ length: Math.floor(LENGTH - 2.5) }, (_, i) => loud(i)); expect(Math.min(...all)).toBeLessThan(Math.max(...all) * 0.4); expect(LENGTH).toBeGreaterThan(25);
  });
  it('has its strings made in good time', () => { for (const k of TUNE_KEYS) expect(STARTERS(['tulki'])).toContain(k); expect(TUNE_KEYS).toHaveLength(STRINGS.length); });
  it('is handed out ahead of time, every note once', () => { const p = new Player(), got: number[] = []; for (let t = 5; t < 5 + LENGTH; t += 0.21) for (const n of p.ask(t)) { expect(n.when).toBeGreaterThanOrEqual(t); expect(n.when).toBeLessThan(t + 2); got.push(n.when); } const want = notes(0, LENGTH - 2).length; expect(got.length).toBeGreaterThanOrEqual(want); expect(got).toEqual([...got].sort((a, b) => a - b)); expect(new Set(got.map((x) => x.toFixed(4))).size).toBeGreaterThan(got.length * 0.7); });
  it('goes on after a sleep without making up for what was missed', () => { const p = new Player(); p.ask(1); p.ask(1.2); const l = p.ask(60); expect(l.length).toBeLessThan(20); expect(l.every((n) => n.when >= 60)).toBe(true); expect(l.length).toBeGreaterThan(0); });
  it('begins anew when it was stopped', () => { const p = new Player(), first = p.ask(3).map((n) => n.when - 3); p.ask(4); p.stop(); expect(p.ask(20).map((n) => +(n.when - 20).toFixed(6))).toEqual(first.map((x) => +x.toFixed(6))); });
});
