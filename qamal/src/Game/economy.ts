/** Money in the mode with the bomb: what a round is worth, and what a side should do with what it has. */
import { MONEY } from '../Config/index.ts';
import { TEAM } from '../Maps/types.ts';
import { clamp } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import type { Cause } from './siege.ts';

export { MONEY };

/** What a lost round is worth after so many steps of a row of them. */
export const consolation = (losses: number): number => MONEY.loss + MONEY.lossStep * clamp(losses, 0, MONEY.lossMost);
/** The row after one more round: a win takes back only one step. */
export const rowAfter = (losses: number, won: boolean): number => clamp(losses + (won ? -1 : 1), 0, MONEY.lossMost);

export interface Outcome { side: number; winner: number; cause: Cause; /** The bomb had been planted. */ planted: boolean; /** Steps of the row of lost rounds before this one. */ losses: number; /** The one who is paid still stands. */ alive: boolean; /** So many attackers have fallen. */ falls?: number }
/** What somebody gets when a round is over. */
export function wage(o: Outcome): number {
  const guard = o.side === TEAM.DEF ? (o.falls ?? 0) * MONEY.guard : 0; if (o.side === o.winner) return guard + (o.cause === 'blown' || o.cause === 'defused' ? MONEY.winBomb : MONEY.winRound);
  if (o.side === TEAM.ATT && o.cause === 'time' && o.alive) return 0; // they had it in their hands
  return guard + consolation(o.losses) + (o.side === TEAM.ATT && o.planted ? MONEY.planted : 0);
}

/** What money is paid for: a round that was won or lost, the bomb that had been planted all the same, attackers who have fallen, the own hand at the bomb; nothing for attackers who have let the time run out; and what it costs to bring down somebody of the own side. */
export type Reason = 'win' | 'loss' | 'laid' | 'guard' | 'hand' | 'late' | 'mate';
export interface Share { why: Reason; sum: number }
/** What a wage is made of. It is worked out from the sum, because the other pages of a room are told nothing else. */
export function sharesOf(side: number, winner: number, cause: Cause, sum: number): Share[] {
  const l: Share[] = [], add = (why: Reason, n: number): void => { if (n > 0) l.push({ why, sum: n }); }; if (sum <= 0) return l; if (side === winner) { const won = cause === 'blown' || cause === 'defused' ? MONEY.winBomb : MONEY.winRound; add('win', won); add('guard', sum - won); return l; }
  const odd = (sum - MONEY.loss) % MONEY.lossStep, extra = side === TEAM.ATT ? (odd ? MONEY.planted : 0) : odd; add('loss', sum - extra); add(side === TEAM.ATT ? 'laid' : 'guard', extra); return l;
}

/** The rifle that each side wants to have. */
export const RIFLE: Readonly<Record<number, string>> = { [TEAM.ATT]: 'qasqyr', [TEAM.DEF]: 'sunqar' };
/** The least with which somebody of this side has a good rifle, a vest and a helmet. */
export const needOf = (side: number): number => weapon(RIFLE[side]!).price + MONEY.vest + MONEY.helmet;

/** What a side does with its money: a first round with pistols, saving, trying it with less, everything, or all that is left because there is no next time. */
export type Plan = 'pistol' | 'eco' | 'force' | 'full' | 'last';
export const PLANS: readonly Plan[] = ['pistol', 'eco', 'force', 'full', 'last'];
/** What one of them has: a gun worth keeping, a vest that is still good. */
export interface Means { money: number; gun: boolean; vest: boolean }
export interface Outlook { side: number; means: readonly Means[]; losses: number; /** The first round of a half. */ first: boolean; /** There is no next round to save for. */ last: boolean; /** How much they like to risk, 0..1. */ daring: number }
/** Most of them, but one may be too poor. */
const MOST = 0.7;
export function planOf(o: Outlook): Plan {
  if (o.first) return 'pistol'; const n = o.means.length; if (!n) return 'eco'; const need = needOf(o.side), gear = MONEY.vest + MONEY.helmet, lacks = (m: Means): number => (m.gun ? 0 : need - gear) + (m.vest ? 0 : gear), share = (f: (m: Means) => boolean): number => o.means.filter(f).length / n;
  if (share((m) => m.money >= lacks(m)) >= MOST) return 'full'; if (o.last) return 'last'; const mean = o.means.reduce((s, m) => s + m.money, 0) / n; if (mean < 1200) return 'eco'; // nothing to try it with
  const later = share((m) => m.money + consolation(o.losses) >= lacks(m)) >= MOST; return o.daring > (mean > need * 0.75 ? 0.35 : later ? 0.85 : 0.5) ? 'force' : 'eco';
}
