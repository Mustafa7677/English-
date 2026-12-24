import { describe, expect, it } from 'vitest';
import { absorb } from '../Game/armor.ts';
import { damageTo } from '../Weapons/ballistics.ts';
import { isGun, weapon, WEAPONS } from '../Weapons/defs.ts';

/** What the plan of the game says about every gun: side that may buy it, price, damage, shots per minute, rounds, spare rounds, share that goes through armor, seconds for loading and for drawing, share of the damage left after 500 HU, speed with it. */
const PLAN: Readonly<Record<string, readonly [number, number, number, number, number, number, number, number, number, number, number]>> = {
  torgai: [2, 200, 35, 353, 12, 24, 0.505, 2.2, 1, 0.91, 240], tulki: [1, 200, 30, 400, 20, 60, 0.47, 2.3, 1, 0.85, 240], susar: [2, 500, 32, 400, 20, 40, 0.91, 2.2, 1, 0.81, 240], aibalta: [0, 700, 53, 267, 7, 21, 0.93, 2.2, 1, 0.85, 230],
  ara: [1, 1050, 29, 800, 30, 90, 0.575, 2.6, 1, 0.8, 240], saryshaian: [0, 1400, 30, 750, 30, 90, 0.625, 3.1, 1, 0.87, 235], bura: [0, 5200, 32, 750, 100, 200, 0.8, 5.7, 1.1, 0.97, 196],
  tarlan: [1, 1800, 30, 667, 35, 140, 0.775, 3, 1.1, 0.98, 219], qasqyr: [1, 2700, 36, 600, 30, 90, 0.775, 2.4, 1, 0.98, 215], tarpan: [2, 1950, 30, 667, 25, 100, 0.7, 3.3, 1, 0.96, 222], sunqar: [2, 2900, 33, 667, 30, 120, 0.7, 3.1, 1.1, 0.97, 225],
  jebe: [0, 1700, 88, 48, 10, 20, 0.85, 3.7, 1, 0.98, 230], naizagai: [0, 4750, 115, 41, 5, 10, 0.975, 3.7, 1.3, 0.99, 200],
  bodene: [0, 300, 38, 400, 13, 26, 0.64, 2.2, 1, 0.9, 240], qarsaq: [1, 500, 33, 500, 18, 90, 0.906, 2.5, 1, 0.83, 240],
  qarlygash: [2, 1250, 26, 857, 30, 120, 0.6, 2.1, 1, 0.87, 240], borsyq: [0, 1200, 35, 667, 25, 100, 0.65, 3.5, 1, 0.75, 230], shegirtke: [0, 2350, 26, 857, 50, 100, 0.69, 3.4, 1, 0.86, 230], qaban: [2, 1300, 30, 71, 5, 32, 0.75, 2.4, 1, 0.45, 225], nar: [0, 1700, 35, 800, 150, 300, 0.71, 5.7, 1.1, 0.97, 150],
  burkit: [1, 3000, 30, 545, 30, 90, 1, 2.8, 1, 0.98, 210], lashyn: [2, 3300, 28, 600, 30, 90, 0.9, 3.8, 1, 0.98, 220], dauyl: [0, 5000, 80, 240, 20, 90, 0.825, 3.1, 1.1, 0.98, 215],
};
/** What a fall by them brings. */
const REWARD: Readonly<Record<string, number>> = { qarlygash: 600, borsyq: 600, shegirtke: 300, bodene: 300, qarsaq: 300, qaban: 900, kirpi: 900, qodas: 600, nar: 300, burkit: 300, lashyn: 300, dauyl: 300, jasyn: 100 };
const GUARD = { armor: 100, helmet: true }, BARE = { armor: 0, helmet: false };
/** What one hit takes, close by. */
const hit = (id: string, g: 'head' | 'chest' | 'leg', who: typeof GUARD): number => { const w = weapon(id); return absorb(who, damageTo(w, g, 100), g, w).health; };

describe('the numbers of the guns', () => {
  it('are those of the plan', () => {
    for (const [id, [team, price, damage, rate, mag, reserve, armor, reload, draw, falloff, speed]] of Object.entries(PLAN)) {
      const w = weapon(id); expect({ team: w.team, price: w.price, damage: w.damage, mag: w.mag, reserve: w.reserve, armor: w.armor, falloff: w.falloff, speed: w.speed, reload: w.time.reload, empty: w.time.reloadEmpty, draw: w.time.draw }, id).toEqual({ team, price, damage, mag, reserve, armor, falloff, speed, reload, empty: reload, draw }); expect(Math.abs(60 / w.interval - rate), `${id}: shots per minute`).toBeLessThan(1.5);
    }
    const w = weapon('ayu'); expect(w).toMatchObject({ team: 0, price: 1050, damage: 26, mag: 8, reserve: 32, armor: 0.5, falloff: 0.7 }); expect(w.time).toMatchObject({ shellStart: 0.7, reload: 0.5, draw: 1 }); expect(60 / w.interval).toBeCloseTo(68, 0); expect(weapon('naizagai').speedScoped).toBe(100);
    const k = weapon('kirpi'), q = weapon('qodas'); expect(k).toMatchObject({ team: 1, price: 1100, damage: 32, mag: 7, reserve: 32, armor: 0.75, falloff: 0.45, speed: 210, pellets: 8 }); expect(q).toMatchObject({ team: 0, price: 2000, damage: 20, mag: 7, reserve: 32, armor: 0.8, falloff: 0.7, speed: 215, pellets: 6, auto: true }); expect(60 / k.interval).toBeCloseTo(71, 0); expect(60 / q.interval).toBeCloseTo(171, 0);
    for (const [id, reward] of Object.entries(REWARD)) expect(weapon(id).killReward, `${id}: reward`).toBe(reward);
  });

  it('cover all the parts a gun can play: twenty-six of them, and a stun gun that is one of a kind', () => {
    expect(WEAPONS.filter(isGun)).toHaveLength(26); expect(weapon('jasyn')).toMatchObject({ team: 0, class: 'taser', slot: 3, price: 200, mag: 1, reserve: 0, armor: 1 }); expect(weapon('jasyn').range).toBeLessThan(250); for (const g of ['head', 'chest', 'leg'] as const) expect(hit('jasyn', g, GUARD), g).toBeGreaterThanOrEqual(100);
    for (const team of [1, 2]) for (const c of ['pistol', 'smg', 'rifle', 'sniper', 'shotgun', 'lmg']) expect(WEAPONS.some((w) => isGun(w) && w.class === c && (!w.team || w.team === team)), `${c} for side ${team}`).toBe(true);
    // each side has exactly one rifle with a glass on it
    for (const team of [1, 2]) expect(WEAPONS.filter((w) => w.class === 'rifle' && w.zoom.length && w.team === team).map((w) => w.id)).toEqual([team === 1 ? 'burkit' : 'lashyn']);
  });

  it('let one hit in the head decide where it should, and nowhere else', () => {
    for (const id of ['qasqyr', 'jebe', 'naizagai', 'aibalta', 'susar', 'bura', 'qarsaq', 'burkit', 'lashyn', 'dauyl']) expect(hit(id, 'head', GUARD), `${id}, helmet`).toBeGreaterThanOrEqual(100);
    for (const id of ['sunqar', 'tarlan', 'tarpan', 'ara', 'saryshaian', 'torgai', 'tulki', 'qarlygash', 'borsyq', 'shegirtke', 'bodene', 'nar']) { expect(hit(id, 'head', GUARD), `${id}, helmet`).toBeLessThan(100); expect(hit(id, 'head', BARE), `${id}, no helmet`).toBeGreaterThanOrEqual(100); }
  });

  it('let only the heavy sniper rifle bring somebody down with one hit in the body, but not in a leg', () => {
    for (const id of Object.keys(PLAN)) expect(hit(id, 'chest', GUARD) >= 100, id).toBe(id === 'naizagai'); expect(hit('naizagai', 'leg', BARE)).toBeLessThan(100); const w = weapon('ayu'); expect(hit('ayu', 'chest', GUARD) * w.pellets, 'all pellets at the end of a gun').toBeGreaterThanOrEqual(100); for (const id of ['qaban', 'kirpi']) expect(hit(id, 'chest', GUARD) * weapon(id).pellets, id).toBeGreaterThanOrEqual(100); expect(hit('qodas', 'chest', GUARD) * weapon('qodas').pellets, 'the quick one needs two').toBeLessThan(100);
  });
});
