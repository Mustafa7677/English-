import { describe, expect, it } from 'vitest';
import { coneOf } from '../Weapons/accuracy.ts';
import { weapon } from '../Weapons/defs.ts';
import { COLOURS, CROSS_RANGE, CROSSES, linesFrom, mendCross, trial, USUAL_CROSS, type Cross } from '../UI/crossMath.ts';

const cross = (n: Partial<Cross>): Cross => ({ ...USUAL_CROSS, ...n });

describe('the crosshair that the player has made', () => {
  it('survives being stored', () => { const c = cross({ colour: 'pink', size: 0.7, thick: 3, gap: -2, dot: false, rim: false, moves: false }); expect(mendCross(JSON.parse(JSON.stringify(c)))).toEqual(c); });
  it('is mended when what was stored is broken', () => {
    for (const bad of [null, undefined, 'x', 7, []]) expect(mendCross(bad)).toEqual(USUAL_CROSS); expect(mendCross({ colour: 'toString', size: 'long', thick: NaN, gap: Infinity, dot: 1, rim: 'no', moves: null })).toEqual(USUAL_CROSS); expect(mendCross({ size: 99, thick: 0, gap: -70 })).toEqual(cross({ size: CROSS_RANGE.size[1], thick: CROSS_RANGE.thick[0], gap: CROSS_RANGE.gap[0] })); expect(mendCross({ thick: 2.6, gap: 3.2 }), 'whole pixels').toMatchObject({ thick: 3, gap: 3 });
  });
  it('is never invisible: without lines there is a dot', () => { expect(mendCross({ size: 0, dot: false })).toMatchObject({ size: 0, dot: true }); expect(mendCross({ size: 0.4, dot: false }).dot).toBe(false); });
  it('belongs to nobody else, so that a change stays with whoever makes it', () => { expect(mendCross(null)).not.toBe(USUAL_CROSS); });
  it('can be taken as it is from a few that are ready: the usual one first, each another one, all of them possible', () => { expect(CROSSES[0]).toEqual(USUAL_CROSS); expect(CROSSES.length).toBeGreaterThan(3); expect(new Set(CROSSES.map((c) => JSON.stringify(c))).size).toBe(CROSSES.length); for (const c of CROSSES) expect(mendCross(c)).toEqual(c); });
  it('has colours that differ from each other and from walls of clay', () => {
    const rgb = Object.values(COLOURS).map((c) => { expect(c).toMatch(/^#[0-9a-f]{6}$/); return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); }), far = (a: number[], b: number[]): number => Math.hypot(...a.map((v, i) => v - b[i]!)); rgb.push([196, 164, 124]); for (const [i, a] of rgb.entries()) for (const b of rgb.slice(i + 1)) expect(far(a, b)).toBeGreaterThan(70);
  });
});

describe('where the lines of the crosshair begin', () => {
  it('as far from the middle as shots may stray, and a little farther', () => { expect(linesFrom(cross({ gap: 2 }), 10)).toBe(12); expect(linesFrom(cross({ gap: 5 }), 10.4)).toBe(15); });
  it('always at the same place if they should not move', () => { const c = cross({ moves: false, gap: 1 }); expect(linesFrom(c, 0)).toBe(linesFrom(c, 80)); expect(linesFrom({ ...c, gap: 4 }, 0) - linesFrom(c, 0)).toBe(3); });
  it('never beyond the middle', () => { expect(linesFrom(cross({ gap: -4 }), 1)).toBe(0); expect(linesFrom(cross({ gap: -4, moves: false }), 0)).toBeGreaterThanOrEqual(0); });
});

describe('the crosshair on trial', () => {
  const w = weapon('qasqyr'), rest = coneOf(w, { speed: 0, maxSpeed: 250, grounded: true, ladder: false, duck: 0, sinceLand: 9, landSpeed: 0, scoped: false }, 0);
  it('opens as with a burst of the rifle in the hands, and closes again', () => {
    const at = [0, 0.05, 0.3, 0.6].map((t) => trial(w, t)); expect(at[0]).toBeCloseTo(rest, 6); expect(at[2]!, 'every shot opens it more').toBeGreaterThan(at[1]!); expect(at[1]!).toBeGreaterThan(at[0]!); expect(trial(w, 5)).toBeCloseTo(rest, 2); let most = 0; for (let t = 0; t < 3; t += 0.01) most = Math.max(most, trial(w, t)); expect(most).toBeGreaterThan(rest * 2);
  });
});
