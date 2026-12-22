import { describe, expect, it } from 'vitest';
import { bricksOf, gapOf, onRadar, roundsOf, share } from '../UI/hudMath.ts';

describe('numbers of the display', () => {
  it('opens the crosshair exactly as far as shots may stray', () => { expect(gapOf(0, 73.74, 720)).toBe(0); expect(gapOf(73.74 / 2, 73.74, 720)).toBeCloseTo(360, 6); expect(gapOf(1, 20, 720)).toBeGreaterThan(gapOf(1, 73.74, 720)); });
  it('shows health as ten bricks; the last one stays until the end', () => { expect(bricksOf(100)).toBe(10); expect(bricksOf(91)).toBe(10); expect(bricksOf(90)).toBe(9); expect(bricksOf(1)).toBe(1); expect(bricksOf(0.2)).toBe(1); expect(bricksOf(0)).toBe(0); });
  it('lays the magazine in courses that fit', () => { expect(roundsOf(30)).toEqual({ perRow: 30, rows: 1 }); expect(roundsOf(5)).toEqual({ perRow: 5, rows: 1 }); const b = roundsOf(100); expect(b.rows).toBeGreaterThan(1); expect(b.perRow * b.rows).toBeGreaterThanOrEqual(100); expect(b.perRow).toBeLessThanOrEqual(40); });
  it('finds a place on the picture of the map', () => { const r = { x0: -1824, y0: 1608, scale: 7.0625, size: 512 }; expect(onRadar(r, -1824, 1608)).toEqual([0, 0]); const [x, y] = onRadar(r, -1824 + 706.25, 1608 - 353.125); expect(x).toBeCloseTo(100, 6); expect(y).toBeCloseTo(50, 6); });
  it('counts accuracy without dividing by nothing', () => { expect(share(0, 0)).toBeNull(); expect(share(3, 4)).toBe(75); expect(share(1, 3)).toBe(33); });
});
