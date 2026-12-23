import { describe, expect, it } from 'vitest';
import { columns, rim, wall, WORD, type Brick } from '../UI/bricks.ts';

const COLS = 90, ROWS = 40, LEFT = 5, BASE = 22, bricks = wall(COLS, ROWS, LEFT, BASE);
const at = new Map<string, Brick>(); for (const b of bricks) for (let i = 0; i < b.w; i++) at.set(`${b.x + i},${b.y}`, b);

describe('the wall of the menus', () => {
  it('has no gaps and no brick on top of another', () => { expect(bricks.reduce((n, b) => n + b.w, 0)).toBe(COLS * ROWS); expect(at.size).toBe(COLS * ROWS); for (const b of bricks) { expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.w).toBeLessThanOrEqual(COLS); } });
  it('spells the name with glazed bricks, upright', () => {
    const w = WORD[0]!.length; expect(new Set(WORD.map((r) => r.length)).size).toBe(1); let glazed = 0;
    for (let y = 0; y < WORD.length; y++) for (let x = 0; x < w; x++) { const want = WORD[WORD.length - 1 - y]![x] === '#', is = at.get(`${LEFT + x},${BASE + y}`)!.glaze; expect(is, `cell ${x},${y}`).toBe(want); if (want) glazed++; }
    expect(bricks.filter((b) => b.glaze).reduce((n, b) => n + b.w, 0)).toBe(glazed);
  });
  it('is bonded: a joint never runs through two courses of plain brick', () => { for (let y = 0; y < 18; y++) { const joints = (row: number): Set<number> => new Set(bricks.filter((b) => b.y === row && b.x > 0).map((b) => b.x)), a = joints(y), b = joints(y + 1); for (const x of a) expect(b.has(x), `joint ${x} in courses ${y} and ${y + 1}`).toBe(false); } });
  it('is laid from the ground up', () => { for (let i = 1; i < bricks.length; i++) expect(bricks[i]!.y).toBeGreaterThanOrEqual(bricks[i - 1]!.y); });
  it('ends in teeth, and stands wider at its foot like a fortress', () => { for (let y = 0; y < ROWS - 1; y++) expect(rim(y, ROWS)).not.toBe(rim(y + 1, ROWS)); for (let y = 0; y < ROWS; y++) expect(rim(y, ROWS)).toBeGreaterThanOrEqual(0); expect(rim(0, ROWS)).toBeGreaterThan(rim(ROWS - 2, ROWS) + 1); });
});

describe('the openings behind which the towns lie', () => {
  /** Free part of the wall on a long phone, on a short one, on one between them, and on the screen of a computer. */
  const long = [411, 278, 15, 10] as const, short = [219, 318, 12, 8] as const, between = [318, 318, 12, 8] as const, large = [615, 656, 24, 16] as const, name = 95;
  it('stand in as many columns as make them largest', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => columns(n, ...long, name))).toEqual([1, 2, 2, 2, 3, 3, 3]); expect(columns(5, ...short, name)).toBe(2); expect(columns(5, ...between, name)).toBe(2); expect(columns(5, ...large, 107)).toBe(2);
  });
  it('are never narrower than the name under them, if there is room at all', () => { for (let n = 1; n < 12; n++) for (let w = 100; w < 900; w += 37) for (const h of [200, 320, 700]) { const c = columns(n, w, h, 12, 8, name); expect(c).toBeGreaterThanOrEqual(1); expect(c).toBeLessThanOrEqual(n); if (c > 1) expect((w - 12 * (c - 1)) / c, `${n} on ${w}×${h}`).toBeGreaterThanOrEqual(name); } });
});
