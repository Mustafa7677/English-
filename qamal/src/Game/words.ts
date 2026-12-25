/** What people write to each other: one short line at a time, and not too often. */

/** Most letters of a line. */
export const LETTERS = 90;
/** One line without gaps at its ends and without signs that nobody sees. */
export const worded = (s: string): string => [...s.replace(/[\p{Cc}\p{Z}]+/gu, ' ').replace(/\p{C}+/gu, '').trim()].slice(0, LETTERS).join('').trim();

/** Somebody may do something again after `pause` seconds, and not more than `many` times `within` so many. */
export class Pace {
  private pause: number; private many: number; private within: number; private l: number[] = [];
  constructor(pause: number, many: number, within: number) { this.pause = pause; this.many = many; this.within = within; }
  /** May they do it at the time `t`? If they may, it counts. */
  may(t: number): boolean { this.l = this.l.filter((x) => t - x < this.within && x <= t); if (this.l.length >= this.many || t - (this.l.at(-1) ?? -Infinity) < this.pause) return false; this.l.push(t); return true; }
}
