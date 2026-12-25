/** How a match with the bomb is divided: two halves, then an overtime of two short halves whenever both sides have won the same number of rounds. A match with an end has one round more in its last part, which decides. All of it follows from the number of the round. */
import { TERMS, type Kind } from './terms.ts';

export interface Part { /** The two halves, then two for every overtime, from 0 on. */ n: number; /** Its first and its last round. */ first: number; last: number; /** To which overtime it belongs, 0 for none. */ extra: number; /** Everybody changes sides when it begins. */ turn: boolean }
/** `goal`: rounds that win the match before any overtime. */
export function partOf(round: number, goal: number, kind: Kind = 'match'): Part {
  const half = Math.max(1, goal - 1), { extra, overtimes } = TERMS[kind], more = overtimes ? 0 : 1; if (round <= half) return { n: 0, first: 1, last: half, extra: 0, turn: false }; if (!overtimes || round <= half * 2) return { n: 1, first: half + 1, last: half * 2 + more, extra: 0, turn: true };
  const end = overtimes * 2 - 1, k = Math.min(end, Math.floor((round - half * 2 - 1) / extra)), first = half * 2 + k * extra + 1; return { n: k + 2, first, last: first + extra - (k === end ? 0 : 1), extra: 1 + (k >> 1), turn: k % 2 === 1 };
}
/** Rounds with which a side has won the match, as things stand in this round. */
export const targetOf = (round: number, goal: number, kind: Kind = 'match'): number => goal + partOf(round, goal, kind).extra * TERMS[kind].extra;
/** The last round that there can be, unless it comes to another overtime. */
export function lastOf(round: number, goal: number, kind: Kind = 'match'): number { const p = partOf(round, goal, kind); return p.n % 2 ? p.last : partOf(p.last + 1, goal, kind).last; }
