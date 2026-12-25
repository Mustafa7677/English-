/** Small calculations of the display, apart from the page so that they can be tested. */
import type { Reason } from '../Game/economy.ts';
import { roundsOf, strayOf, type Fighter } from '../Game/fighter.ts';
import type { Session } from '../Game/session.ts';
import type { RadarImage } from '../Maps/lightData.ts';
import { DEG } from '../Physics/vec.ts';
import { codeOf, inHand, usable, type Carried } from '../Weapons/arms.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import { nameFor, type TextKey } from './text.ts';

/** Pixels between the middle of the picture and the edge of a cone of `cone` degrees. */
export const gapOf = (cone: number, fov: number, height: number): number => (Math.tan(cone * DEG) / Math.tan((fov / 2) * DEG)) * (height / 2);
/** What can be taken in hand: the number of the weapon and how to ask for it, the key for it, its name, how many of it there are. */
export const beltOf = (items: readonly Carried[], now: Carried): { id: string; code: number; key: string; name: string; many: number; now: boolean }[] => items.filter(usable).map((i) => ({ id: i.w.id, code: codeOf(i.w), key: String(i.w.slot), name: nameFor(i.w), many: i.w.grenade ? i.mag : 1, now: i.w === now.w }));
/** What stands in the two lower corners: health, the weapon in hand with its rounds, and how far a shot of it may stray, degrees. `up`: whoever it belongs to stands. */
export interface Corners { hp: number; w: WeaponDef; mag: number; reserve: number; cone: number; up: boolean }
/** Those of the player, or of `f`, whom they watch. */
export function cornersOf(g: Pick<Session, 'arms' | 'hp' | 'dead' | 'cone'>, f: Fighter | null): Corners {
  if (f) { const [mag, reserve] = roundsOf(f); return { hp: Math.ceil(f.hp), w: inHand(f.arms).w, mag, reserve, cone: strayOf(f), up: f.dead <= 0 }; } const { w, mag, reserve } = inHand(g.arms); return { hp: Math.ceil(g.hp), w, mag, reserve, cone: g.cone, up: g.dead <= 0 };
}
/** What one has to know at the beginning of a match. Each of it is said once in a visit (`known`), because a question may want to stand in its place. */
export function firstWord(fingers: boolean, m: { siege: unknown; issued: boolean } | null, known: Set<string>): TextKey | null { const key: TextKey = fingers ? 'touchHelp' : !m ? 'rackHint' : m.siege ? 'siegeHint' : m.issued ? 'issuedHint' : 'matchHint'; if (known.has(key)) return null; known.add(key); return key; }
/** Pixel of the picture of the map for a place in the world. */
export const onRadar = (r: Pick<RadarImage, 'x0' | 'y0' | 'scale'>, x: number, y: number): [number, number] => [(x - r.x0) / r.scale, (r.y0 - y) / r.scale];
/** How far the small map and the arrow of whoever looks along `yaw` are turned on it, degrees to the right: either the map turns, and their way is up, or north stays at the top. */
export const headingOf = (yaw: number, turns: boolean): { map: number; own: number } => (turns ? { map: yaw - 90, own: 0 } : { map: 0, own: 90 - yaw });
/** Keeps something on a round map: what lies farther from the middle than `r` stands at the rim, in the same direction. */
export const atRim = (x: number, y: number, r: number): [number, number] => { const k = Math.max(1, Math.hypot(x, y) / r); return [x / k, y / k]; };
/** A sum that somebody has got or given. */
export const signed = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}$${Math.abs(n)}`;
const PAID: Readonly<Record<Reason, TextKey>> = { win: 'paidWin', loss: 'paidLoss', laid: 'paidLaid', guard: 'paidGuard', hand: 'paidHand', late: 'paidLate', mate: 'paidMate' };
/** The line that tells what money was for. */
export const paidOf = (sum: number, why: Reason): { kind: 'more' | 'less'; sum: string; words: TextKey } => ({ kind: sum > 0 ? 'more' : 'less', sum: signed(sum), words: PAID[why] });
/** What somebody has just paid and earned. */
export class Till {
  /** Seconds for which a sum is shown, and in which several things that are bought make one sum. */ static readonly SHOWN = 4; private static readonly ONE = 0.8; private was: number | null = null; private list: { n: number; at: number }[] = [];
  /** Takes the money as it is now and tells the sums to show. The first one it hears of is where somebody begins. */
  push(money: number, t: number): number[] {
    const n = this.was === null ? 0 : money - this.was, last = this.list.at(-1); this.was = money; if (n) { if (last && last.n < 0 === n < 0 && t - last.at < Till.ONE) { last.n += n; last.at = t; } else this.list.push({ n, at: t }); }
    while (this.list.length && t - this.list[0]!.at > Till.SHOWN) this.list.shift(); return this.list.map((x) => x.n);
  }
  reset(): void { this.was = null; this.list = []; }
}
/** Hits in percent, null before the first shot. */
export const share = (hits: number, shots: number): number | null => (shots > 0 ? Math.round((hits / shots) * 100) : null);
/** Pictures per second. */
export class Rate {
  private n = 0; private t = 0;
  /** Call once per picture with its length in seconds; tells a number every half a second. */
  push(dt: number): number | null { this.n++; this.t += dt; if (this.t < 0.5) return null; const r = Math.round(this.n / this.t); this.n = this.t = 0; return r; }
}
