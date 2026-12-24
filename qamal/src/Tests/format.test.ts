import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { partOf, targetOf } from '../Game/format.ts';

/** All parts of a match from its first round to round `n`. */
const parts = (goal: number, n: number): string[] => { const out: string[] = []; for (let r = 1; r <= n; r++) { const p = partOf(r, goal); if (r === p.first) out.push(`${p.first}-${p.last}${p.turn ? ' turn' : ''}${p.extra ? ` extra ${p.extra}` : ''}`); expect(r >= p.first && r <= p.last, `round ${r}`).toBe(true); expect(p.n, `round ${r}`).toBe(out.length - 1); } return out; };

describe('the course of a match', () => {
  it('is two halves, then overtimes of three and three rounds, and sides change in the middle of each', () => {
    expect(parts(13, 36)).toEqual(['1-12', '13-24 turn', '25-27 extra 1', '28-30 turn extra 1', '31-33 extra 2', '34-36 turn extra 2']); expect(parts(6, 16)).toEqual(['1-5', '6-10 turn', '11-13 extra 1', '14-16 turn extra 1']); expect(BOMB.extra).toBe(3);
  });
  it('asks for more rounds with every overtime', () => { expect([1, 12, 13, 24, 25, 30, 31, 36, 37].map((r) => targetOf(r, 13))).toEqual([13, 13, 13, 13, 16, 16, 19, 19, 22]); expect(targetOf(10, 6)).toBe(6); expect(targetOf(11, 6)).toBe(9); });
  it('is one round long when one round is enough', () => { expect(partOf(1, 1)).toMatchObject({ first: 1, last: 1, turn: false }); expect(targetOf(1, 1)).toBe(1); });
});
