import { describe, expect, it } from 'vitest';
import { DEFAULTS, guessQuality, Memory, repair } from '../Client/settings.ts';
import { Pace } from '../Client/pace.ts';
import { say, setLanguage, TEXT } from '../UI/text.ts';

describe('settings', () => {
  it('begin in Kazakh', () => { expect(DEFAULTS.language).toBe('kk'); });
  it('survive being stored', () => { const s = { ...DEFAULTS, sensitivity: 3.2, language: 'ru' as const, primary: 'ayu' }; expect(repair(JSON.parse(JSON.stringify(s)))).toEqual(s); });
  it('are repaired when the stored ones are broken, old or from someone who edited them', () => {
    expect(repair(null)).toEqual(DEFAULTS); expect(repair('hello')).toEqual(DEFAULTS); expect(repair([])).toEqual(DEFAULTS);
    expect(repair({ sensitivity: 'fast', master: NaN, effects: 7, brightness: -3, language: 'de', quality: 'best', primary: 'tulki', sidearm: 'laser', invertY: 1 })).toEqual({ ...DEFAULTS, effects: 1, brightness: 0.6 });
  });
  it('remember the match that was chosen last, within its limits', () => {
    expect(repair({ mode: 'teams', bots: 5, level: 3, name: '  Мадина\n ' })).toEqual({ ...DEFAULTS, mode: 'teams', bots: 5, level: 3, name: 'Мадина' }); expect(repair({ mode: 'war', bots: 99, level: -4, name: 7 })).toEqual({ ...DEFAULTS, bots: 9, level: 0 }); expect(repair({ bots: 2.6, level: 1.2 })).toEqual({ ...DEFAULTS, bots: 3, level: 1 }); expect([...repair({ name: 'ғ'.repeat(90) }).name].length).toBe(16);
  });
  it('keep the ticket of whoever has signed in, and nothing else in its place', () => { const ticket = 'a0'.repeat(32); expect(repair({ ticket }).ticket).toBe(ticket); for (const x of ['', 'x', `${ticket}0`, ticket.toUpperCase(), 5, null, {}]) expect(repair({ ticket: x }).ticket).toBe(''); expect(DEFAULTS.ticket).toBe(''); });
  it('remember the last room apart from the last match with bots, and a room may have none', () => { expect(repair({ roomMode: 'together', roomBots: 0, bots: 0 })).toEqual({ ...DEFAULTS, roomMode: 'together', roomBots: 0, bots: 1 }); expect(repair({ roomMode: 'x', roomBots: 3.4 })).toEqual({ ...DEFAULTS, roomBots: 3 }); expect(repair({ roomBots: 40 }).roomBots).toBe(9); expect(repair({ mode: 'together' }).mode, 'only with friends').toBe('free'); });
  it('are kept in the browser, and live without it where storing is forbidden', () => {
    const box = new Map<string, string>(), m = new Memory(() => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); } })); m.save({ ...DEFAULTS, master: 0.25 }); expect(m.load().master).toBe(0.25); box.forEach((_, k) => box.set(k, '{broken')); expect(m.load()).toEqual(DEFAULTS);
    const no = new Memory(() => { throw new Error('SecurityError'); }); expect(no.load()).toEqual(DEFAULTS); expect(() => no.save(DEFAULTS)).not.toThrow();
  });
  it('choose the picture quality by the machine', () => {
    expect(guessQuality({ gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)', touch: false, cores: 12 })).toBe('high'); expect(guessQuality({ gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', touch: false, cores: 8 })).toBe('high');
    expect(guessQuality({ gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', touch: false, cores: 8 })).toBe('medium'); expect(guessQuality({ gpu: '', touch: false, cores: 8 })).toBe('medium'); expect(guessQuality({ gpu: 'Adreno (TM) 650', touch: true, cores: 8 })).toBe('low'); expect(guessQuality({ gpu: 'Google SwiftShader', touch: false, cores: 4 })).toBe('low');
  });
});

describe('pace', () => {
  /** Plays on a machine whose frames take as long as the function says. Returns how often the size of the picture changed. */
  const play = (p: Pace, ms: (scale: number) => number, frames: number): number => { let n = 0; for (let i = 0; i < frames; i++) if (p.push(ms(p.scale) / 1000)) n++; return n; };
  it('leaves a fluent picture alone', () => { const p = new Pace(); expect(play(p, () => 16.7, 600)).toBe(0); expect(p.scale).toBe(1); });
  it('draws fewer pixels until the graphics card keeps up', () => { const p = new Pace(), card = (s: number): number => Math.max(16.7, 3 + 26 * s * s); play(p, card, 600); expect(card(p.scale)).toBeLessThan(21); expect(p.scale).toBeGreaterThan(0.6); });
  it('has a limit, so that the picture stays readable', () => { const p = new Pace(); play(p, (s) => 5 + 90 * s * s, 3000); expect(p.scale).toBe(0.5); });
  it('gives the pixels back when they are not what takes the time', () => { const p = new Pace(), n = play(p, () => 33.3, 6000); expect(p.scale).toBe(1); expect(n).toBeLessThan(14); });
  it('is not impressed by a single hitch', () => { const p = new Pace(); play(p, () => 16.7, 100); p.push(0.4); play(p, () => 16.7, 100); expect(p.scale).toBe(1); });
  it('comes back when there is time again, but does not swing', () => { const p = new Pace(); play(p, (s) => 34 * s * s, 90); const low = p.scale; expect(low).toBeLessThan(1); play(p, () => 16.7, 2500); expect(p.scale).toBeGreaterThan(low); expect(play(p, (s) => (s > 0.9 ? 24 : 16.7), 6000)).toBeLessThan(12); });
});

describe('texts', () => {
  it('exist in all three languages', () => { for (const [k, t] of Object.entries(TEXT)) for (const l of ['kk', 'ru', 'en'] as const) expect(t[l]?.trim().length, `${k}.${l}`).toBeGreaterThan(0); });
  it('are written in the letters of their language', () => { for (const [k, t] of Object.entries(TEXT)) { expect(t.en, k).not.toMatch(/[Ѐ-ӿ]/); expect(t.ru, k).not.toMatch(/[әғқңөұүһі]/i); expect(t.kk, `${k} has the Latin "i" or another letter that only looks right`).not.toMatch(/[Ѐ-ӿ][a-z]|[a-z][Ѐ-ӿ]/i); } });
  it('speak the chosen language', () => { setLanguage('kk'); expect(say('begin')).toBe('Бастау'); setLanguage('en'); expect(say('begin')).toBe('Start'); expect(say({ kk: 'а', ru: 'б', en: 'c' })).toBe('c'); setLanguage('kk'); });
  it('fill in numbers', () => { setLanguage('en'); expect(say('freeRule', 24)).toContain('24'); expect(say('freeRule', 24)).not.toContain('{'); setLanguage('kk'); });
});
