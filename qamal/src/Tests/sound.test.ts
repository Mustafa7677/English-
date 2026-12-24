import { describe, expect, it } from 'vitest';
import { AMBIENCE, ambience, blast, brass, clink, dryClick, flare, HANDLING, handling, hurt, pluck, RATE, ringing, ROOMS, room, shatter, shot, step, strike, thud, type Wave } from '../Audio/synth.ts';
import { Rng } from '../Engine/random.ts';
import { SURFACES } from '../Physics/surfaces.ts';
import { isGun, weapon, WEAPONS } from '../Weapons/defs.ts';

const peak = (w: Wave): number => w.reduce((m, x) => Math.max(m, Math.abs(x)), 0), mean = (w: Wave): number => w.reduce((s, x) => s + x, 0) / w.length, rms = (w: Wave, a = 0, b = w.length): number => { let s = 0; for (let i = a; i < b; i++) s += w[i]! * w[i]!; return Math.sqrt(s / Math.max(1, b - a)); };
/** Share of zero crossings per second: a rough measure of how bright a sound is. */
const bright = (w: Wave): number => { let n = 0, on = 0; const t = peak(w) * 0.05; for (let i = 1; i < w.length; i++) { if (Math.abs(w[i]!) > t || Math.abs(w[i - 1]!) > t) { on++; if (w[i]! * w[i - 1]! < 0) n++; } } return (n / Math.max(1, on)) * RATE; };
/** Seconds until only a hundredth of the energy is left. */
const length = (w: Wave): number => { let e = 0; for (const x of w) e += x * x; let s = 0; for (let i = 0; i < w.length; i++) { s += w[i]! * w[i]!; if (s > e * 0.99) return i / RATE; } return w.length / RATE; };
const guns = WEAPONS.filter(isGun);

describe('synthesised sounds', () => {
  const all = (): [string, Wave][] => [...guns.map((w): [string, Wave] => [w.id, shot(w.sound, new Rng(3))]), ...HANDLING.map((n): [string, Wave] => [n, handling(n, new Rng(3))]), ...SURFACES.flatMap((s): [string, Wave][] => [[`step ${s}`, step(s, new Rng(3))], [`hit ${s}`, strike(s, new Rng(3))]]), ['case', brass('rifle', true, new Rng(3))], ['shell', brass('shell', true, new Rng(3))], ['glass', shatter(new Rng(3))], ['thud', thud(new Rng(3))], ['dry', dryClick(new Rng(3))], ['hurt', hurt(new Rng(3))], ['clink', clink(true, new Rng(3))], ['clunk', clink(false, new Rng(3))], ['string', pluck(220, 0.8, 0.6, new Rng(3))]];
  it('are clean: no overload, no clicks at the ends, no offset', () => {
    for (const [name, w] of all()) { expect(w.every(Number.isFinite), name).toBe(true); expect(peak(w), name).toBeLessThanOrEqual(1); expect(peak(w), name).toBeGreaterThan(0.2); expect(Math.abs(w[0]!), name).toBeLessThan(0.02); expect(Math.abs(w[w.length - 1]!), name).toBeLessThan(0.002); expect(Math.abs(mean(w)), name).toBeLessThan(0.01); expect(w.length / RATE, name).toBeLessThan(2.6); }
  });
  it('are the same for the same seed and different for another', () => { const s = weapon('qasqyr').sound; expect(shot(s, new Rng(5))).toEqual(shot(s, new Rng(5))); expect(shot(s, new Rng(5))).not.toEqual(shot(s, new Rng(6))); });
  it('give every gun its own voice', () => {
    const v = (id: string): Wave => shot(weapon(id).sound, new Rng(3)); expect(length(v('naizagai'))).toBeGreaterThan(length(v('tulki')) * 1.5); expect(bright(v('naizagai'))).toBeLessThan(bright(v('susar')));
    for (const a of guns) { const w = v(a.id); expect(rms(w, 0, RATE * 0.05), a.id).toBeGreaterThan(rms(w, RATE * 0.25, RATE * 0.3) * 4); }
  });
  it('tell surfaces apart', () => { const s = (n: 'metal' | 'sand' | 'wood' | 'fabric' | 'stone' | 'grass'): Wave => step(n, new Rng(9)), h = (n: 'metal' | 'sand' | 'wood'): Wave => strike(n, new Rng(9)); expect(length(s('metal'))).toBeGreaterThan(length(s('fabric')) * 1.3); expect(bright(s('sand'))).toBeGreaterThan(bright(s('wood')) * 1.5); expect(bright(s('grass'))).toBeGreaterThan(bright(s('stone'))); expect(length(h('metal'))).toBeGreaterThan(length(h('sand')) * 1.5); expect(bright(h('metal'))).toBeGreaterThan(bright(h('wood'))); });
  it('let grenades go off: a deep boom, a sharp crack, a long hiss', () => {
    const [he, flash, smoke] = (['he', 'flash', 'smoke'] as const).map((k) => blast(k, new Rng(3))) as [Wave, Wave, Wave]; for (const w of [he, flash, smoke, ringing(new Rng(3))]) { expect(w.every(Number.isFinite)).toBe(true); expect(peak(w)).toBeLessThanOrEqual(1); expect(peak(w)).toBeGreaterThan(0.3); expect(Math.abs(w[0]!)).toBeLessThan(0.02); expect(Math.abs(w[w.length - 1]!)).toBeLessThan(0.002); expect(Math.abs(mean(w))).toBeLessThan(0.01); }
    expect(bright(flash)).toBeGreaterThan(bright(he) * 1.8); expect(length(he)).toBeGreaterThan(length(flash) * 1.4); expect(length(smoke)).toBeGreaterThan(1.4); expect(rms(he, 0, RATE * 0.1)).toBeGreaterThan(rms(he, RATE * 0.8, RATE * 0.9) * 4);
  });
  it('let a spark jump over: a snap, and a crackle that goes on for a while', () => {
    const w = shot(weapon('jasyn').sound, new Rng(3)), gun = shot(weapon('tulki').sound, new Rng(3)); expect(w.every(Number.isFinite)).toBe(true); expect(peak(w)).toBeLessThanOrEqual(1); expect(peak(w)).toBeGreaterThan(0.3); expect(Math.abs(w[0]!)).toBeLessThan(0.02); expect(Math.abs(w[w.length - 1]!)).toBeLessThan(0.002); expect(Math.abs(mean(w))).toBeLessThan(0.01); expect(w.length / RATE).toBeGreaterThan(0.45); expect(w.length / RATE).toBeLessThan(1.1); expect(bright(w)).toBeGreaterThan(bright(gun) * 1.2);
    // one hears single cracks, twenty or more in the time in which a pistol only rings out
    const cracks = (x: Wave): number => { const N = Math.round(RATE * 0.002), l: number[] = []; for (let i = Math.round(RATE * 0.08); i < RATE * 0.4; i += N) l.push(rms(x, i, i + N)); const most = Math.max(...l) * 0.4; return l.filter((v, i) => i > 0 && v > most && l[i - 1]! <= most).length; }; expect(cracks(w)).toBeGreaterThan(12); expect(rms(w, RATE * 0.08, RATE * 0.4), 'loud enough to be heard after the snap').toBeGreaterThan(rms(w, 0, RATE * 0.04) * 0.4); expect(rms(w, RATE * 0.3, RATE * 0.4), 'when the pistol has died away').toBeGreaterThan(rms(gun, RATE * 0.3, RATE * 0.4) * 8);
  });
  it('let fire take hold with a rush that is far softer than a blast', () => {
    const [rush, pop, he] = [flare(new Rng(3)), blast('pop', new Rng(3)), blast('he', new Rng(3))] as const; for (const w of [rush, pop]) { expect(w.every(Number.isFinite)).toBe(true); expect(peak(w)).toBeLessThanOrEqual(1); expect(peak(w)).toBeGreaterThan(0.3); expect(Math.abs(w[0]!)).toBeLessThan(0.02); expect(Math.abs(w[w.length - 1]!)).toBeLessThan(0.002); expect(Math.abs(mean(w))).toBeLessThan(0.01); }
    expect(length(rush)).toBeGreaterThan(length(pop) * 2); expect(rms(rush, RATE * 0.8, RATE), 'it goes on').toBeGreaterThan(rms(rush, 0, RATE * 0.3) * 0.08); expect(rms(rush, 0, RATE * 0.02) / peak(rush), 'it swells').toBeLessThan(rms(he, 0, RATE * 0.02) / peak(he));
  });
  it('keep a string in tune', () => { for (const f of [146.8, 196, 293.7]) { const w = pluck(f, 1, 0.5, new Rng(2)); let best = 0, lag = 0; const o = RATE * 0.2; for (let k = Math.floor(RATE / (f * 1.3)); k < RATE / (f * 0.77); k++) { let s = 0; for (let i = 0; i < 4000; i++) s += w[o + i]! * w[o + i + k]!; if (s > best) { best = s; lag = k; } } expect(Math.abs(RATE / lag / f - 1)).toBeLessThan(0.015); } });
});

describe('surroundings', () => {
  it('loop without a seam', () => { for (const k of AMBIENCE) { const w = ambience(k, new Rng(4)); expect(w.length / RATE, k).toBeGreaterThan(3); expect(peak(w), k).toBeLessThanOrEqual(1); let d = 0; for (let i = 1; i < w.length; i++) d = Math.max(d, Math.abs(w[i]! - w[i - 1]!)); expect(Math.abs(w[0]! - w[w.length - 1]!), k).toBeLessThanOrEqual(d); if (k !== 'drip' && k !== 'birds') { const a = rms(w, 0, RATE * 0.2), b = rms(w, w.length - RATE * 0.2), m = rms(w); expect(Math.min(a, b), k).toBeGreaterThan(m * 0.2); } } });
  it('answer with rooms of the right size', () => {
    const e = (k: (typeof ROOMS)[number]): number => length(room(k, new Rng(1))[0]); expect(e('hall')).toBeGreaterThan(e('room') * 1.8); expect(e('tunnel')).toBeGreaterThan(e('room'));
    for (const k of ROOMS) { const [l, r] = room(k, new Rng(1)); expect(l.length).toBe(r.length); expect(l).not.toEqual(r); expect(l.every(Number.isFinite)).toBe(true); expect(rms(l, l.length - 500)).toBeLessThan(rms(l, 0, 4000) * 0.05); }
  });
});
