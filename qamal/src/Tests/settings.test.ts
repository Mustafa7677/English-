import { describe, expect, it } from 'vitest';
import { DEFAULTS, eased, goalOf, guessQuality, kindFor, Memory, playOf, RANGE, repair, rulesOf, Way, type Play } from '../Client/settings.ts';
import { finest, Pace } from '../Client/pace.ts';
import { exchange, USUAL } from '../Game/shop.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import { QUALITY, type PictureName } from '../Rendering/renderer.ts';
import { USUAL_CROSS } from '../UI/crossMath.ts';
import { say, setLanguage, TEXT } from '../UI/text.ts';

describe('settings', () => {
  it('begin in Kazakh', () => { expect(DEFAULTS.language).toBe('kk'); });
  it('survive being stored', () => { const s = { ...DEFAULTS, sensitivity: 3.2, language: 'ru' as const, primary: 'ayu' }; expect(repair(JSON.parse(JSON.stringify(s)))).toEqual(s); });
  it('are repaired when the stored ones are broken, old or from someone who edited them', () => {
    expect(repair(null)).toEqual(DEFAULTS); expect(repair('hello')).toEqual(DEFAULTS); expect(repair([])).toEqual(DEFAULTS);
    expect(repair({ sensitivity: 'fast', master: NaN, effects: 7, brightness: -3, language: 'de', quality: 'best', primary: 'tulki', sidearm: 'laser', invertY: 1, rate: 'yes' })).toEqual({ ...DEFAULTS, effects: 1, brightness: 0.6 });
    expect(repair({ invertY: true, rate: true })).toEqual({ ...DEFAULTS, invertY: true, rate: true });
  });
  it('remember the match that was chosen last, within its limits', () => {
    expect(repair({ era: DEFAULTS.era, mode: 'teams', bots: 5, level: 3, name: '  Мадина\n ' })).toEqual({ ...DEFAULTS, mode: 'teams', bots: 5, level: 3, name: 'Мадина' }); expect(repair({ mode: 'war', bots: 99, level: -4, name: 7 })).toEqual({ ...DEFAULTS, bots: 9, level: 0 }); expect(repair({ bots: 2.6, level: 1.2 })).toEqual({ ...DEFAULTS, bots: 3, level: 1 }); expect([...repair({ name: 'ғ'.repeat(90) }).name].length).toBe(16);
  });
  it('keep the ticket of whoever has signed in, and nothing else in its place', () => { const ticket = 'a0'.repeat(32); expect(repair({ ticket }).ticket).toBe(ticket); for (const x of ['', 'x', `${ticket}0`, ticket.toUpperCase(), 5, null, {}]) expect(repair({ ticket: x }).ticket).toBe(''); expect(DEFAULTS.ticket).toBe(''); });
  it('remember whether bots play in a room, and switch them off for whoever has asked for none of them before', () => { expect(DEFAULTS.roomFill).toBe(true); expect(repair({ roomFill: false, roomBots: 7 })).toEqual({ ...DEFAULTS, roomFill: false, roomBots: 7 }); for (const x of ['no', 0, null]) expect(repair({ roomFill: x }).roomFill).toBe(true); expect(repair({ roomBots: 0 })).toEqual({ ...DEFAULTS, roomFill: false }); expect(repair({ roomBots: 0, roomFill: true })).toEqual(DEFAULTS); });
  it('remember the last room apart from the last match with bots', () => { expect(repair({ era: DEFAULTS.era, roomMode: 'together', roomBots: 7, bots: 0 })).toEqual({ ...DEFAULTS, roomMode: 'together', roomBots: 7, bots: 1 }); expect(repair({ roomMode: 'x', roomBots: 3.4 })).toEqual({ ...DEFAULTS, roomBots: 3 }); expect(repair({ roomBots: 40 }).roomBots).toBe(9); expect(repair({ era: DEFAULTS.era, mode: 'together' }).mode, 'only with friends').toBe('bomb'); });
  it('begin with the competitive rounds, and show them once to whoever has played before they were made', () => { expect(DEFAULTS.mode).toBe('bomb'); expect(DEFAULTS.roomMode).toBe('bomb'); const old = repair({ mode: 'free', roomMode: 'teams', level: 2, bots: 7 }); expect(old.mode).toBe('bomb'); expect(old.roomMode).toBe('bomb'); expect([old.level, old.bots]).toEqual([2, 7]); const again = repair(JSON.parse(JSON.stringify({ ...old, mode: 'race', roomMode: 'teams' }))); expect(again.mode).toBe('race'); expect(again.roomMode).toBe('teams'); });
  it('may hold practice, which is not for a room', () => { expect(repair({ era: DEFAULTS.era, mode: 'practice' }).mode).toBe('practice'); expect(repair({ era: DEFAULTS.era, roomMode: 'practice' }).roomMode).toBe('bomb'); });
  it('remember the town, as long as there is one of that name', () => { expect(DEFAULTS.map).toBe('sarai'); expect(MAP_IDS.length).toBeGreaterThan(1); for (const map of MAP_IDS) expect(repair({ map }).map).toBe(map); for (const map of ['atlantis', '', 5, null, {}, 'toString', '__proto__']) expect(repair({ map }).map, String(map)).toBe('sarai'); });
  it('remember where the buttons for fingers were put, and how large they are', () => { const pad = { size: 1.2, wide: { fire: [-20, -30.5, 1.5] }, tall: {} }; expect(repair({ pad }).pad).toEqual(pad); for (const bad of ['left', null, [], 3]) expect(repair({ pad: bad }).pad).toEqual(DEFAULTS.pad); expect(repair(null).pad, 'everybody has their own').not.toBe(repair(null).pad); });
  it('remember what stands in the stall, for each side, and mend it when it is broken', () => { expect(DEFAULTS.loadout).toEqual(USUAL); const loadout = exchange(USUAL, 1, 'mid', USUAL[1]!.mid[0]!, USUAL[1]!.mid.at(-1)!); expect(repair(JSON.parse(JSON.stringify({ ...DEFAULTS, loadout }))).loadout).toEqual(loadout); for (const bad of ['x', null, [], 3, { 1: { mid: 5 } }]) expect(repair({ loadout: bad }).loadout).toEqual(USUAL); });
  it('remember the crosshair, and mend it when it is broken', () => { expect(DEFAULTS.cross).toEqual(USUAL_CROSS); const cross = { ...USUAL_CROSS, colour: 'cyan' as const, size: 0.6, moves: false }; expect(repair({ cross }).cross).toEqual(cross); for (const bad of ['x', null, [], 3, { size: {} }]) expect(repair({ cross: bad }).cross).toEqual(USUAL_CROSS); });
  it('remember how one looks through a scope, holds the weapon and reads the display', () => {
    const own = { scoped: 0.6, hand: 'left' as const, calm: true, turns: false, digits: false }; expect(repair(own)).toEqual({ ...DEFAULTS, ...own }); expect(repair({ scoped: 40, hand: 'both', calm: 1, turns: 'no', digits: null })).toEqual({ ...DEFAULTS, scoped: RANGE.scoped[1] }); expect([DEFAULTS.scoped, DEFAULTS.hand, DEFAULTS.calm, DEFAULTS.turns, DEFAULTS.digits]).toEqual([1, 'right', false, true, true]);
  });
  it('are kept in the browser, and live without it where storing is forbidden', () => {
    const box = new Map<string, string>(), m = new Memory(() => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); } })); m.save({ ...DEFAULTS, master: 0.25 }); expect(m.load().master).toBe(0.25); box.forEach((_, k) => box.set(k, '{broken')); expect(m.load()).toEqual(DEFAULTS);
    const no = new Memory(() => { throw new Error('SecurityError'); }); expect(no.load()).toEqual(DEFAULTS); expect(() => no.save(DEFAULTS)).not.toThrow();
  });
  it('choose the picture quality by the machine', () => {
    expect(guessQuality({ gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)', touch: false, cores: 12 })).toBe('high'); expect(guessQuality({ gpu: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', touch: false, cores: 8 })).toBe('high');
    expect(guessQuality({ gpu: 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', touch: false, cores: 8 })).toBe('medium'); expect(guessQuality({ gpu: '', touch: false, cores: 8 })).toBe('medium'); expect(guessQuality({ gpu: 'Adreno (TM) 650', touch: true, cores: 8 })).toBe('low'); expect(guessQuality({ gpu: 'Google SwiftShader', touch: false, cores: 4 })).toBe('low');
  });
});

describe('a lighter picture', () => {
  it('is the simplest that one may choose where there was a finer one, and goes on below it', () => {
    for (const q of ['ultra', 'high', 'medium'] as const) expect([0, 1, 2].map((n) => eased(q, n))).toEqual([q, 'low', 'light']); expect([0, 1, 2].map((n) => eased('low', n))).toEqual(['low', 'light', 'lightest']); expect([0, 1, 2].map((n) => eased('light', n))).toEqual(['light', 'lightest', 'lightest']);
  });
  it('cannot be chosen, nor come out of the storage', () => { for (const quality of ['light', 'lightest']) expect(repair({ quality }).quality).toBe('auto'); });
  it('takes less than half of what the one before it takes of the graphics card, where that depends on it', () => {
    const card = (n: PictureName): number => { const q = QUALITY[n]; return 6 * q.sky ** 2 * 8 + q.shadow ** 2 * 5 + 2 * 44 * q.texture ** 2 * 4 * (4 / 3) + finest(n, 852, 393, 3)[1] ** 2 * 852 * 393 * 28; }, [low, light, lightest] = (['low', 'light', 'lightest'] as const).map(card) as [number, number, number]; expect(low / 1048576).toBeLessThan(135); expect(light).toBeLessThan(low * 0.42); expect(lightest).toBeLessThan(light * 0.5);
  });
  it('is made up of fewer points, but one can still read it', () => { const [low, light, lightest] = (['low', 'light', 'lightest'] as const).map((q) => finest(q, 852, 393, 3)) as [number, number][]; expect(light![1]).toBeLessThan(low![1]); expect(lightest![1]).toBeLessThan(light![1]); for (const [least, most] of [light!, lightest!]) { expect(least).toBeGreaterThan(1); expect(least).toBeLessThan(most); } });
});

describe('the rules of a match', () => {
  it('are those that were chosen, for a match alone and for a room', () => {
    const s = { ...DEFAULTS, mode: 'teams' as const, bots: 3, level: 2, roomMode: 'together' as const, roomBots: 5 }; expect(rulesOf(s, false)).toEqual({ mode: 'teams', bots: 3, level: 2, goal: 40 }); expect(rulesOf(s, true)).toEqual({ mode: 'together', bots: 5, level: 2, goal: 40 }); expect(rulesOf({ ...s, mode: 'practice' }, false), 'nobody wins there').toBe(null);
  });
  it('are five against five to 13 with the bomb, or to 6 when the match should be short', () => {
    for (const room of [false, true]) expect(rulesOf({ ...DEFAULTS, bots: 2, roomBots: 3 }, room)).toEqual({ mode: 'bomb', bots: 9, level: DEFAULTS.level, goal: 13, warm: true, friendly: true }); expect(rulesOf({ ...DEFAULTS, length: 'short' }, false)!.goal).toBe(6); expect(rulesOf({ ...DEFAULTS, length: 'short', mode: 'free' }, false)!.goal, 'only with the bomb').toBe(20);
  });
  it('have no bots in a room where they are switched off, whatever is played, but against them one cannot play without them', () => {
    const s = { ...DEFAULTS, roomFill: false, roomBots: 5, bots: 3 }, plays = ['bomb', 'light', 'pairs', 'teams', 'free', 'race', 'snipers'] as const; for (const play of plays) { const on = rulesOf({ ...s, roomFill: true, roomMode: play }, true)!; expect(on.bots, play).toBe(play === 'bomb' || play === 'light' ? 9 : play === 'pairs' ? 3 : 5); expect(rulesOf({ ...s, roomMode: play }, true), 'nothing else changes').toEqual({ ...on, bots: 0 }); expect(rulesOf({ ...s, mode: play }, false), 'nor for one alone').toEqual(rulesOf({ ...s, mode: play, roomFill: true }, false)); } expect(rulesOf({ ...s, roomMode: 'together' }, true)!.bots).toBe(5);
  });
  it('let everybody warm up before a match with the bomb, and only there', () => { for (const mode of ['teams', 'together', 'free', 'race', 'snipers'] as const) expect(rulesOf({ ...DEFAULTS, mode }, false)).not.toHaveProperty('warm'); });
  it('spare the own side when that was switched off', () => { expect(rulesOf({ ...DEFAULTS, friendly: false }, false)).not.toHaveProperty('friendly'); expect(rulesOf({ ...DEFAULTS, mode: 'teams' }, false)).not.toHaveProperty('friendly'); });
  it('know the light match and two against two, alone and in a room', () => {
    for (const room of [false, true]) {
      const rules = (play: 'light' | 'pairs', more = {}): ReturnType<typeof rulesOf> => rulesOf({ ...DEFAULTS, bots: 7, roomBots: 2, level: 2, mode: play, roomMode: play, ...more }, room);
      expect(rules('light'), 'five against five, and nobody hurts the own side').toEqual({ mode: 'bomb', kind: 'light', bots: 9, level: 2, goal: 8, warm: true }); expect(rules('pairs')).toEqual({ mode: 'bomb', kind: 'pairs', bots: 3, level: 2, goal: 9, warm: true, friendly: true });
      expect(rules('pairs', { friendly: false })).not.toHaveProperty('friendly'); for (const play of ['light', 'pairs'] as const) expect(rules(play, { length: 'short' })!.goal, 'only the competitive match can be short').toBe(goalOf(play, { length: 'full' }));
    }
  });
  it('tell what was chosen, also when they came from another page', () => {
    for (const play of ['bomb', 'light', 'pairs', 'teams', 'together', 'free', 'race', 'snipers'] as const) { expect(playOf(rulesOf({ ...DEFAULTS, roomMode: play }, true)!)).toBe(play); expect(repair({ era: DEFAULTS.era, roomMode: play }).roomMode).toBe(play); }
    expect((['bomb', 'light', 'pairs', 'teams', 'practice'] as Play[]).map(kindFor)).toEqual(['match', 'light', 'pairs', null, null]);
  });
  it('are kept between visits', () => { expect(repair({ length: 'short', friendly: false })).toEqual({ ...DEFAULTS, length: 'short', friendly: false }); expect(repair({ length: 'endless', friendly: 'no' })).toEqual(DEFAULTS); });
});

describe('the way back into a room', () => {
  it('is known after the page was loaded anew, until one leaves the room', () => {
    const box = new Map<string, string>(), way = (): Way => new Way(() => ({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); } })); expect(way().last()).toBe(null); way().keep('48213', true); expect(way().last()).toEqual({ code: '48213', mine: true }); way().keep('10001', false); expect(way().last()).toEqual({ code: '10001', mine: false }); way().keep('', false); expect(way().last()).toBe(null);
  });
  it('leads nowhere when something else is stored there, or nothing may be', () => {
    for (const bad of ['{broken', 'null', '5', '{}', '[]', '["12",true]', '[48213,true]', '"48213"']) expect(new Way(() => ({ getItem: () => bad, setItem: () => {} })).last(), bad).toBe(null);
    const no = new Way(() => { throw new Error('SecurityError'); }); expect(no.last()).toBe(null); expect(() => no.keep('48213', true)).not.toThrow();
  });
});

describe('pace', () => {
  /** Plays on a machine whose frames take as long as the function says. Returns how often the size of the picture changed. */
  const play = (p: Pace, ms: (scale: number) => number, frames: number): number => { let n = 0; for (let i = 0; i < frames; i++) if (p.push(ms(p.scale) / 1000)) n++; return n; };
  it('leaves a fluent picture alone', () => { const p = new Pace(); expect(play(p, () => 16.7, 600)).toBe(0); expect(p.scale).toBe(1); });
  it('draws fewer pixels until the graphics card keeps up, and not fewer than that', () => { const p = new Pace(), card = (s: number): number => Math.max(16.7, 3 + 30 * s * s); play(p, card, 900); expect(card(p.scale)).toBeLessThan(24); expect(p.scale).toBeGreaterThan(0.7); });
  it('has a limit, so that the picture stays readable', () => { const p = new Pace(); play(p, (s) => 5 + 90 * s * s, 3000); expect(p.scale).toBe(0.5); });
  it('sees at once when it is not the pixels that take the time, and draws all of them', () => {
    // a processor that is too slow, and a phone that saves power and shows only thirty pictures a second
    for (const ms of [33.3, 28, 41]) { const p = new Pace(0.5, 1), low: number[] = []; let n = 0; for (let i = 0; i < 6000; i++) { if (p.push(ms / 1000)) n++; low.push(p.scale); } expect(p.scale, `${ms} ms`).toBe(1); expect(n).toBeLessThan(14); expect(Math.min(...low), 'never far below').toBeGreaterThan(0.8); expect(low.filter((s) => s < 1).length, 'and only for a moment').toBeLessThan(300); }
    const p = new Pace(0.5, 1, 0.7); play(p, () => 33.3, 2400); expect(p.scale, 'also from a cautious beginning').toBe(1);
  });
  it('is not impressed by a few hitches', () => { const p = new Pace(); let n = 0; for (let i = 0; i < 900; i++) if (p.push(i % 40 < 2 ? 0.12 : 0.0167)) n++; expect(n).toBe(0); });
  it('begins with a middling picture where it is told to and gets finer when there is time', () => { const p = new Pace(1.2, 2, 1.6); expect(p.scale).toBe(1.6); play(p, (s) => Math.max(16.7, 2 + 3 * s * s), 1500); expect(p.scale).toBe(2); p.reset(); expect(p.scale).toBe(1.6); });
  it('stops getting finer where it would be too slow', () => { const p = new Pace(1, 2, 1.2), card = (s: number): number => Math.max(16.7, 1 + 9 * s * s); play(p, card, 1500); expect(card(p.scale)).toBeLessThan(24); expect(p.scale).toBeGreaterThan(1.3); expect(play(p, card, 3000)).toBeLessThan(10); });
  it('comes back when there is time again, but does not swing', () => { const p = new Pace(); play(p, (s) => 34 * s * s, 90); const low = p.scale; expect(low).toBeLessThan(1); play(p, () => 16.7, 2500); expect(p.scale).toBeGreaterThan(low); expect(play(p, (s) => (s > 0.9 ? 25 : 16.7), 6000)).toBeLessThan(13); });
  it('takes new limits when the window changes', () => { const p = new Pace(1, 2, 1.6); expect(p.range(1.1, 1.4)).toBe(true); expect(p.scale).toBe(1.4); expect(p.range(1.1, 1.8)).toBe(false); expect(p.scale).toBe(1.4); });
});

describe('how fine the picture is', () => {
  it('uses the small pixels of a phone, also with the simplest quality', () => { const [least, most] = finest('low', 825, 319, 2.6); expect(most).toBeGreaterThan(1.9); expect(most).toBeLessThanOrEqual(2.6); expect(least, 'never fewer than the page has').toBeGreaterThan(1.05); expect(finest('high', 825, 319, 2.6)[1]).toBe(2.6); });
  it('draws no more than the screen shows', () => { expect(finest('ultra', 1280, 720, 1)[1]).toBe(1); expect(finest('medium', 1920, 1080, 1)[1]).toBeGreaterThan(0.99); expect(finest('high', 1512, 982, 2)[1]).toBeCloseTo(1.58, 1); });
  it('spares simple computers with big screens', () => { const [least, most] = finest('low', 1920, 1080, 1); expect(most).toBeGreaterThan(0.7); expect(most).toBeLessThan(0.8); expect(least).toBeGreaterThan(0.35); expect(least).toBeLessThan(most); });
});

describe('texts', () => {
  it('exist in all three languages', () => { for (const [k, t] of Object.entries(TEXT)) for (const l of ['kk', 'ru', 'en'] as const) expect(t[l]?.trim().length, `${k}.${l}`).toBeGreaterThan(0); });
  it('have the same places for numbers and names in each of them, and none that nothing fills', () => { for (const [k, t] of Object.entries(TEXT)) { const places = (s: string): string => [...s.matchAll(/\{([^}]*)\}/g)].map((x) => x[1]!).sort().join(); for (const l of ['kk', 'ru', 'en'] as const) { expect(places(t[l]), `${k}.${l}`).toMatch(/^(\d(,\d)*)?$/); expect(places(t[l]), `${k}.${l}`).toBe(places(t.kk)); } } });
  it('are written in the letters of their language', () => { for (const [k, t] of Object.entries(TEXT)) { expect(t.en, k).not.toMatch(/[Ѐ-ӿ]/); expect(t.ru, k).not.toMatch(/[әғқңөұүһі]/i); expect(t.kk, `${k} has the Latin "i" or another letter that only looks right`).not.toMatch(/[Ѐ-ӿ][a-z]|[a-z][Ѐ-ӿ]/i); } });
  it('speak the chosen language', () => { setLanguage('kk'); expect(say('begin')).toBe('Бастау'); setLanguage('en'); expect(say('begin')).toBe('Start'); expect(say({ kk: 'а', ru: 'б', en: 'c' })).toBe('c'); setLanguage('kk'); });
  it('fill in numbers', () => { setLanguage('en'); expect(say('freeRule', 24)).toContain('24'); expect(say('freeRule', 24)).not.toContain('{'); setLanguage('kk'); });
});
