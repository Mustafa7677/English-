/** What the stall shows, worked out apart from the page so that it can be tested. */
import { purseOf } from '../Bots/buyer.ts';
import type { Plan } from '../Game/economy.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { basket, pocketsOf, priceOf, refuse, sellable, startKit, waresFor, type Pockets, type Shelf, type Ware, type Why } from '../Game/shop.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';

export interface Tile { id: Ware; price: number; /** The digit for it in its column. */ key: number; /** Why it cannot be bought now. */ why: Why | null; /** It can be given back. */ back: boolean; /** So many of it somebody has. */ many: number }
export interface Column { id: Shelf['id']; tiles: Tile[] }
/** `kit`: what goes with the plan of the side, all at once. */
export interface Stall { money: number; /** Seconds for which it stays open; null as long as nobody can tell. */ left: number | null; open: boolean; plan: Plan | null; kit: { list: Ware[]; cost: number }; columns: Column[] }

const having = (p: Pockets, id: Ware): number => (id === 'vest' ? Number(p.armor > 0) : id === 'helmet' ? Number(p.helmet) : id === 'tools' ? Number(p.tools) : isWeapon(id) && weapon(id).grenade ? p.nades[id] ?? 0 : Number(p.guns.includes(id)));
/** What a list costs for somebody with these pockets, one after the other. */
function costOf(p: Pockets, l: readonly Ware[]): number { let sum = 0, { armor, helmet } = p; for (const id of l) { sum += priceOf({ ...p, armor, helmet }, id); if (id === 'vest' || id === 'helmet') armor = 100; if (id === 'helmet') helmet = true; } return sum; }
/** Null when there is nothing to buy in this mode. */
export function stallOf(m: Match, f: Fighter): Stall | null {
  const s = m.siege; if (!s) return null; if (m.decides && !m.warm && !s.plans[f.team - 1]) purseOf(m, f.team); const p = pocketsOf(f), back = sellable(f), plan = m.warm ? 'full' : s.plans[f.team - 1] ?? null, list = plan ? basket(p, plan, { n: f.id }) : [];
  return { money: f.money, left: s.waits ? null : s.trade, open: s.sells(f), plan, kit: { list, cost: costOf(p, list) }, columns: waresFor(f.team).map((c) => ({ id: c.id, tiles: c.wares.map((id, i) => ({ id, price: priceOf(p, id), key: i + 1, why: refuse(p, id), back: back.includes(id), many: having(p, id) })) })) };
}
/** What a tap on a thing does: another one of it, as long as that is possible, otherwise it goes back. */
export const tap = (t: Pick<Tile, 'why' | 'back'>): 'buy' | 'back' | null => (t.why === null ? 'buy' : t.back ? 'back' : null);
/** The gun that lies in the stall for whoever begins with nothing. */
export const starter = (f: Fighter): Ware => startKit(f.team)[0]!;

/** Digits choose a column first and then a thing in it. */
export class Digits {
  /** From 1 on, 0 for none. */ column = 0;
  /** The thing that is meant, if one is. */
  press(code: string, s: Stall): Ware | null { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1]; if (!n) return null; if (!this.column) { if (s.columns[+n - 1]) this.column = +n; return null; } return s.columns[this.column - 1]?.tiles[+n - 1]?.id ?? null; }
  /** One step back; false when there is none. */
  back(): boolean { const was = this.column; this.column = 0; return was > 0; }
}
