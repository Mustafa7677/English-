import { describe, expect, it } from 'vitest';
import { ALL, border, clash, clearest, inside, mend, ONE, PARTS, pick, PLAIN, shapeOf, toPixels, toSpot, type Area, type Box } from '../Input/layout.ts';

/** The page inside an app, the same phone with all of its screen, one with a notch, and one that stands upright. */
const app: Area = { w: 825, h: 319, l: 0, t: 0, r: 0, b: 0 }, full: Area = { w: 854, h: 384, l: 0, t: 0, r: 0, b: 0 }, notch: Area = { w: 844, h: 390, l: 47, t: 0, r: 47, b: 21 }, upright: Area = { w: 393, h: 740, l: 0, t: 24, r: 0, b: 16 };
const square = (x: number, y: number, half = 20): Box => ({ x, y, hw: half, hh: half, round: false }), ring = (x: number, y: number, r = 20): Box => ({ x, y, hw: r, hh: r, round: true });

describe('where the player has put the buttons', () => {
  it('knows a phone that lies from one that stands, at the same shape as the style sheet', () => { expect(shapeOf(app)).toBe('wide'); expect(shapeOf(upright)).toBe('tall'); expect(shapeOf({ ...app, w: 1300, h: 1000 })).toBe('tall'); expect(shapeOf({ ...app, w: 1301, h: 1000 })).toBe('wide'); });
  it('comes back to the pixel on the same screen', () => { for (const a of [app, full, notch, upright]) for (const [x, y] of [[a.l + 30, a.t + 40], [200, 300], [a.w - a.r - 25, a.h - a.b - 31], [a.w - a.r - 60, 50], [a.l + 12, a.h - 90]] as const) { const [px, py] = toPixels(toSpot(x, y, 1, a), a); expect(px).toBeCloseTo(x, 0); expect(py).toBeCloseTo(y, 0); } });
  it('does not throw a button that lies under a notch over to the other side', () => { const [x, y] = toPixels(toSpot(20, 385, 1, notch), notch); expect(x).toBeCloseTo(47, 0); expect(y).toBeGreaterThan(360); expect(toPixels(toSpot(840, 5, 1, notch), notch)[0]).toBeGreaterThan(790); });
  it('counts from the nearer sides, so that a button stays under its thumb on a larger screen', () => {
    // 60 to the left of the right side and 80 above the lower one, of 319
    const s = toSpot(825 - 60, 319 - 80, 1.5, app); expect(s[0]).toBeCloseTo(-18.8, 1); expect(s[1]).toBeCloseTo(-25.1, 1); expect(s[2]).toBe(1.5);
    const [x, y] = toPixels(s, full), k = 384 / 319; expect(854 - x).toBeCloseTo(60 * k, 0); expect(384 - y).toBeCloseTo(80 * k, 0);
    const [lx, ly] = toPixels(toSpot(50, 60, 1, app), full); expect(lx).toBeCloseTo(50 * k, 0); expect(ly).toBeCloseTo(60 * k, 0);
  });
  it('grows out of the corners when all buttons are made larger, so that the gaps grow as well', () => {
    const [x, y] = toPixels([-20, -30, 1], app, 1.25), k = 319 / 100; expect(825 - x).toBeCloseTo(25 * k, 0); expect(319 - y).toBeCloseTo(37.5 * k, 0); const [px, py] = toPixels(toSpot(700, 200, 1, app, 1.25), app, 1.25); expect(px).toBeCloseTo(700, 0); expect(py).toBeCloseTo(200, 0);
  });
  it('never loses a button behind the edge of the screen or under a notch', () => {
    expect(inside(-50, 400, 20, 30, app)).toEqual([22, 287]); expect(inside(900, -5, 20, 30, app)).toEqual([803, 32]); expect(inside(400, 150, 20, 30, app)).toEqual([400, 150]);
    expect(inside(0, 390, 20, 20, notch)).toEqual([69, 347]); expect(inside(844, 0, 20, 20, notch)).toEqual([775, 22]);
    expect(inside(10, 10, 300, 360, upright), 'what is too large lies in the middle').toEqual([196.5, 374]);
  });
});

describe('a stored arrangement', () => {
  it('begins with every button in its usual place', () => { expect(mend(undefined)).toEqual(PLAIN); expect(PLAIN).toEqual({ size: 1, wide: {}, tall: {} }); expect(mend(undefined)).not.toBe(PLAIN); expect(mend(null).wide).not.toBe(PLAIN.wide); });
  it('survives being stored', () => { const l = { size: 1.2, wide: { fire: [-20, -30, 1.5], stick: [22, -25, 0.8] }, tall: { jump: [-12.5, -40, 1] } }; expect(mend(JSON.parse(JSON.stringify(l)))).toEqual(l); });
  it('is repaired when it is broken, old or edited by hand', () => {
    for (const bad of [5, 'x', [], true, { size: 'large', wide: [], tall: null }, { size: NaN, wide: 7 }]) expect(mend(bad), JSON.stringify(bad)).toEqual(PLAIN);
    expect(mend({ size: 90, wide: { fire: [1, 2], aim: [1, 2, '3'], jump: [NaN, 1, 1], duck: null, tank: [1, 2, 3], reload: [-5, -6, 50] } })).toEqual({ size: ALL[1], wide: { reload: [-5, -6, ONE[1]] }, tall: {} });
    expect(mend({ size: 0, tall: { swap: [1e9, -1e9, -4] } })).toEqual({ size: ALL[0], wide: {}, tall: { swap: [400, -400, ONE[0]] } }); expect(Object.keys(mend(JSON.parse('{"wide":{"__proto__":[1,2,1],"toString":[1,2,1]}}')).wide)).toEqual([]);
  });
  it('can hold every button that there is', () => { const wide = Object.fromEntries(PARTS.map((p, i) => [p, [i + 1, -i - 1, 1]])); expect(mend({ size: 1, wide }).wide).toEqual(wide); expect(PARTS).toContain('fire'); expect(PARTS).toContain('stick'); expect(PARTS).toContain('talk'); expect(PARTS.indexOf('rack'), 'the old ones keep their place').toBe(11); });
});

describe('the side on which one walks', () => {
  it('is the left one, as long as the stick is there', () => { expect(border(67, 48, 825)).toEqual({ left: true, width: 825 * 0.42 }); expect(border(290, 48, 825)).toEqual({ left: true, width: 825 * 0.42 }); });
  it('reaches as far as the stick does', () => { expect(border(360, 60, 825)).toEqual({ left: true, width: 420 }); });
  it('is the right one for whoever has put the stick there', () => { expect(border(750, 48, 825)).toEqual({ left: false, width: 825 * 0.42 }); expect(border(450, 60, 825)).toEqual({ left: false, width: 435 }); });
});

describe('the button that a finger means', () => {
  const bs = [square(100, 100), square(145, 100), ring(300, 100, 40), square(320, 110, 12)];
  it('is the one under it', () => { expect(pick(95, 110, bs)).toBe(0); expect(pick(150, 85, bs)).toBe(1); expect(pick(280, 90, bs)).toBe(2); });
  it('is the smaller one where a large one lies below it', () => { expect(pick(322, 112, bs)).toBe(3); });
  it('may be missed by a little, because fingers are thick', () => { expect(pick(100, 128, bs)).toBe(0); expect(pick(124, 100, bs), 'between two the nearer one').toBe(1); expect(pick(120.5, 100, bs)).toBe(0); expect(pick(100, 160, bs)).toBe(-1); expect(pick(337, 137, bs), 'beyond the corner of a round one, but near').toBe(2); });
  it('is none where there are none', () => { expect(pick(10, 10, [])).toBe(-1); });
});

describe('buttons that lie on each other', () => {
  it('are found', () => { expect(clash(square(100, 100), square(130, 120))).toBe(true); expect(clash(square(100, 100), square(145, 100))).toBe(false); expect(clash(square(100, 100), square(100, 141))).toBe(false); });
  it('may touch', () => { expect(clash(square(100, 100), square(140, 100))).toBe(false); expect(clash(square(100, 100), square(139.6, 100))).toBe(false); });
  it('are judged by their shape: a round one has no corners', () => { expect(clash(ring(100, 100), ring(130, 130))).toBe(false); expect(clash(ring(100, 100), ring(125, 125))).toBe(true); expect(clash(ring(100, 100), square(136, 136))).toBe(false); expect(clash(square(136, 136), ring(100, 100))).toBe(false); expect(clash(ring(100, 100), square(130, 130))).toBe(true); expect(clash(ring(100, 100, 60), square(110, 100, 5)), 'one inside the other').toBe(true); });
});

describe('the sheet with the size', () => {
  const covered = (at: readonly [number, number], w: number, h: number, bs: Box[]): number => bs.reduce((n, b) => n + Math.max(0, Math.min(at[0] + w, b.x + b.hw) - Math.max(at[0], b.x - b.hw)) * Math.max(0, Math.min(at[1] + h, b.y + b.hh) - Math.max(at[1], b.y - b.hh)), 0);
  it('stands in the middle when nothing is there', () => { const [x, y] = clearest(300, 100, app, []); expect(x + 150).toBeCloseTo(412, -1); expect(y + 50).toBeCloseTo(160, -1); });
  it('covers no button as long as there is room somewhere', () => { const bs = [square(412, 160, 30), square(300, 100), square(620, 200), square(760, 60), ring(700, 220, 35), ring(70, 250, 48)]; for (const [w, h] of [[300, 100], [240, 130]] as const) { const at = clearest(w, h, app, bs); expect(covered(at, w, h, bs)).toBe(0); expect(at[0]).toBeGreaterThanOrEqual(0); expect(at[0] + w).toBeLessThanOrEqual(825); expect(at[1]).toBeGreaterThanOrEqual(0); expect(at[1] + h).toBeLessThanOrEqual(319); } });
  it('covers as little as possible when buttons are everywhere, and stays on the screen', () => { const bs: Box[] = []; for (let x = 40; x < 825; x += 80) for (let y = 40; y < 319; y += 80) bs.push(square(x, y, 35)); bs.splice(17, 1); const at = clearest(300, 100, app, bs); expect(at[0]).toBeGreaterThanOrEqual(0); expect(at[1] + 100).toBeLessThanOrEqual(319); expect(covered(at, 300, 100, bs)).toBeLessThan(300 * 100 * 0.8); });
  it('keeps clear of a notch', () => { const [x, y] = clearest(300, 100, notch, [square(422, 195, 60)]); expect(x).toBeGreaterThanOrEqual(47); expect(x + 300).toBeLessThanOrEqual(844 - 47); expect(y + 100).toBeLessThanOrEqual(390 - 21); });
});
