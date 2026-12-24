/** How a match with the bomb is divided: two halves, then an overtime of two short halves as often as both sides have won the same number of rounds. All of it follows from the number of the round. */
import { BOMB } from '../Config/index.ts';

export interface Part { /** The two halves, then two for every overtime, from 0 on. */ n: number; /** Its first and its last round. */ first: number; last: number; /** To which overtime it belongs, 0 for none. */ extra: number; /** Everybody changes sides when it begins. */ turn: boolean }
/** `goal`: rounds that win the match before any overtime. */
export function partOf(round: number, goal: number): Part {
  const half = Math.max(1, goal - 1), { extra } = BOMB; if (round <= half) return { n: 0, first: 1, last: half, extra: 0, turn: false }; if (round <= half * 2) return { n: 1, first: half + 1, last: half * 2, extra: 0, turn: true };
  const k = Math.floor((round - half * 2 - 1) / extra), first = half * 2 + k * extra + 1; return { n: k + 2, first, last: first + extra - 1, extra: 1 + (k >> 1), turn: k % 2 === 1 };
}
/** Rounds with which a side has won the match, as things stand in this round. */
export const targetOf = (round: number, goal: number): number => goal + partOf(round, goal).extra * BOMB.extra;
