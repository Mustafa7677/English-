import { describe, expect, it } from 'vitest';
import { nameStrips, WORD } from '../UI/bricks.ts';

describe('the name of the game', () => {
  it('is written in a grid of even lines', () => { expect(new Set(WORD.map((r) => r.length)).size).toBe(1); expect(WORD.join('')).toMatch(/^[#.]+$/); });
  it('is laid of strips that cover every sign once and nothing else', () => {
    const laid = new Map<string, number>(); for (const { x, y, w } of nameStrips()) { expect(w).toBeGreaterThan(0); for (let i = 0; i < w; i++) laid.set(`${x + i},${y}`, (laid.get(`${x + i},${y}`) ?? 0) + 1); }
    WORD.forEach((row, y) => [...row].forEach((c, x) => expect(laid.get(`${x},${y}`) ?? 0, `cell ${x},${y}`).toBe(c === '#' ? 1 : 0)));
  });
  it('uses as few strips as there are runs in the lines', () => { expect(nameStrips()).toHaveLength(WORD.reduce((n, r) => n + (r.match(/#+/g)?.length ?? 0), 0)); });
});
