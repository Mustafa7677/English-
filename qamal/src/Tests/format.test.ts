import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { lastOf, partOf, targetOf } from '../Game/format.ts';
import type { Kind } from '../Game/terms.ts';

/** All parts of a match from its first round to round `n`. */
const parts = (goal: number, n: number, kind?: Kind): string[] => { const out: string[] = []; for (let r = 1; r <= n; r++) { const p = partOf(r, goal, kind); if (r === p.first) out.push(`${p.first}-${p.last}${p.turn ? ' turn' : ''}${p.extra ? ` extra ${p.extra}` : ''}`); expect(r >= p.first && r <= p.last, `round ${r}`).toBe(true); expect(p.n, `round ${r}`).toBe(out.length - 1); } return out; };
const targets = (goal: number, kind: Kind | undefined, ...l: number[]): number[] => l.map((r) => targetOf(r, goal, kind));

describe('the course of a match', () => {
  it('is two halves, then overtimes of three and three rounds, and sides change in the middle of each', () => {
    expect(parts(13, 36)).toEqual(['1-12', '13-24 turn', '25-27 extra 1', '28-30 turn extra 1', '31-33 extra 2', '34-36 turn extra 2']); expect(parts(6, 16)).toEqual(['1-5', '6-10 turn', '11-13 extra 1', '14-16 turn extra 1']); expect(BOMB.extra).toBe(3);
  });
  it('asks for more rounds with every overtime', () => { expect(targets(13, undefined, 1, 12, 13, 24, 25, 30, 31, 36, 37)).toEqual([13, 13, 13, 13, 16, 16, 19, 19, 22]); expect(targetOf(10, 6)).toBe(6); expect(targetOf(11, 6)).toBe(9); });
  it('is one round long when one round is enough', () => { expect(partOf(1, 1)).toMatchObject({ first: 1, last: 1, turn: false }); expect(targetOf(1, 1)).toBe(1); });
  it('has no overtime when it is a light one: the fifteenth round decides', () => { expect(parts(8, 15, 'light')).toEqual(['1-7', '8-15 turn']); expect(targets(8, 'light', 1, 14, 15)).toEqual([8, 8, 8]); });
  it('has a single short overtime for two against two: whoever wins ten first', () => { expect(parts(9, 19, 'pairs')).toEqual(['1-8', '9-16 turn', '17-17 extra 1', '18-19 turn extra 1']); expect(targets(9, 'pairs', 1, 16, 17, 18, 19)).toEqual([9, 9, 10, 10, 10]); });
  it('ends with a certain round, if there is nothing more than what has come so far', () => {
    expect([1, 12, 24, 25, 28, 31].map((r) => lastOf(r, 13))).toEqual([24, 24, 24, 30, 30, 36]); expect([1, 8, 15].map((r) => lastOf(r, 8, 'light'))).toEqual([15, 15, 15]); expect([1, 16, 17, 19].map((r) => lastOf(r, 9, 'pairs'))).toEqual([16, 16, 19, 19]); expect(lastOf(3, 6)).toBe(10);
  });
});
