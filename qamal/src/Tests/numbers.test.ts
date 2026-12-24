import { describe, expect, it } from 'vitest';
import { absorb } from '../Game/armor.ts';
import { damageTo } from '../Weapons/ballistics.ts';
import { weapon } from '../Weapons/defs.ts';

/** What the plan of the game says about every gun: side that may buy it, price, damage, shots per minute, rounds, spare rounds, share that goes through armor, seconds for loading and for drawing, share of the damage left after 500 HU, speed with it. */
const PLAN: Readonly<Record<string, readonly [number, number, number, number, number, number, number, number, number, number, number]>> = {
  torgai: [2, 200, 35, 353, 12, 24, 0.505, 2.2, 1, 0.91, 240], tulki: [1, 200, 30, 400, 20, 60, 0.47, 2.3, 1, 0.85, 240], susar: [2, 500, 32, 400, 20, 40, 0.91, 2.2, 1, 0.81, 240], aibalta: [0, 700, 53, 267, 7, 21, 0.93, 2.2, 1, 0.85, 230],
  ara: [1, 1050, 29, 800, 30, 90, 0.575, 2.6, 1, 0.8, 240], saryshaian: [0, 1400, 30, 750, 30, 90, 0.625, 3.1, 1, 0.87, 235], bura: [0, 5200, 32, 750, 100, 200, 0.8, 5.7, 1.1, 0.97, 196],
  tarlan: [1, 1800, 30, 667, 35, 140, 0.775, 3, 1.1, 0.98, 219], qasqyr: [1, 2700, 36, 600, 30, 90, 0.775, 2.4, 1, 0.98, 215], tarpan: [2, 1950, 30, 667, 25, 100, 0.7, 3.3, 1, 0.96, 222], sunqar: [2, 2900, 33, 667, 30, 120, 0.7, 3.1, 1.1, 0.97, 225],
  jebe: [0, 1700, 88, 48, 10, 20, 0.85, 3.7, 1, 0.98, 230], naizagai: [0, 4750, 115, 41, 5, 10, 0.975, 3.7, 1.3, 0.99, 200],
};
const GUARD = { armor: 100, helmet: true }, BARE = { armor: 0, helmet: false };
/** What one hit takes, close by. */
const hit = (id: string, g: 'head' | 'chest' | 'leg', who: typeof GUARD): number => { const w = weapon(id); return absorb(who, damageTo(w, g, 100), g, w).health; };

describe('the numbers of the guns', () => {
  it('are those of the plan', () => {
    for (const [id, [team, price, damage, rate, mag, reserve, armor, reload, draw, falloff, speed]] of Object.entries(PLAN)) {
      const w = weapon(id); expect({ team: w.team, price: w.price, damage: w.damage, mag: w.mag, reserve: w.reserve, armor: w.armor, falloff: w.falloff, speed: w.speed, reload: w.time.reload, empty: w.time.reloadEmpty, draw: w.time.draw }, id).toEqual({ team, price, damage, mag, reserve, armor, falloff, speed, reload, empty: reload, draw }); expect(Math.abs(60 / w.interval - rate), `${id}: shots per minute`).toBeLessThan(1.5);
    }
    const w = weapon('ayu'); expect(w).toMatchObject({ team: 0, price: 1050, damage: 26, mag: 8, reserve: 32, armor: 0.5, falloff: 0.7 }); expect(w.time).toMatchObject({ shellStart: 0.7, reload: 0.5, draw: 1 }); expect(60 / w.interval).toBeCloseTo(68, 0); expect(weapon('naizagai').speedScoped).toBe(100);
  });

  it('let one hit in the head decide where it should, and nowhere else', () => {
    for (const id of ['qasqyr', 'jebe', 'naizagai', 'aibalta', 'susar', 'bura']) expect(hit(id, 'head', GUARD), `${id}, helmet`).toBeGreaterThanOrEqual(100);
    for (const id of ['sunqar', 'tarlan', 'tarpan', 'ara', 'saryshaian', 'torgai', 'tulki']) { expect(hit(id, 'head', GUARD), `${id}, helmet`).toBeLessThan(100); expect(hit(id, 'head', BARE), `${id}, no helmet`).toBeGreaterThanOrEqual(100); }
  });

  it('let only the heavy sniper rifle bring somebody down with one hit in the body, but not in a leg', () => {
    for (const id of Object.keys(PLAN)) expect(hit(id, 'chest', GUARD) >= 100, id).toBe(id === 'naizagai'); expect(hit('naizagai', 'leg', BARE)).toBeLessThan(100); const w = weapon('ayu'); expect(hit('ayu', 'chest', GUARD) * w.pellets, 'all pellets at the end of a gun').toBeGreaterThanOrEqual(100);
  });
});
