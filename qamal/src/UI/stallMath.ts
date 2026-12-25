/** What the stall shows, worked out apart from the page so that it can be tested. */
import { purseOf } from '../Bots/buyer.ts';
import { consolation, type Plan } from '../Game/economy.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { again, basket, costOf, pocketsOf, priceOf, refuse, sellable, startKit, USUAL, waresFor, type Loadout, type Pockets, type Shelf, type Ware, type Why } from '../Game/shop.ts';
import { angleDelta, DEG } from '../Physics/vec.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';

export interface Tile { id: Ware; price: number; /** The digit for it in its column. */ key: number; /** Why it cannot be bought now; 'own': nobody can throw it over to somebody else. */ why: Why | 'own' | null; /** It can be given back. */ back: boolean; /** So many of it somebody has. */ many: number; /** How fast one runs with it, HU per second, and what a fall with it is worth; null for what is no gun. */ speed: number | null; reward: number | null }
export interface Column { id: Shelf['id']; tiles: Tile[] }
/** Things that are taken all at once. */
export interface Bundle { list: Ware[]; cost: number }
/** `kit`: what goes with the plan of the side; `again`: the same as in the last round in which something was bought. */
export interface Stall { money: number; /** What there is at least in the next round, even if this one is lost; null when there is none for which one could save. */ next: number | null; /** Seconds for which it stays open; null as long as nobody can tell. */ left: number | null; open: boolean; plan: Plan | null; kit: Bundle; again: Bundle; columns: Column[] }

const having = (p: Pockets, id: Ware): number => (id === 'vest' ? Number(p.armor > 0) : id === 'helmet' ? Number(p.helmet) : id === 'tools' ? Number(p.tools) : isWeapon(id) && weapon(id).grenade ? p.nades[id] ?? 0 : Number(p.guns.includes(id) || (id === 'jasyn' && p.spark)));
/** Degrees beside the middle of the view within which somebody is meant. */
const MEANT = 12;
/** Those of the own side for whom a gun can be bought, always in the same order. */
export const matesOf = (m: Match, f: Fighter): Fighter[] => m.all.filter((o) => o !== f && o.team === f.team && o.dead <= 0);
/** The main gun and the sidearm of somebody, wherever they are played. */
const gunsOf = (m: Match, o: Fighter): Ware[] => m.belongings(o).filter((i) => i.w.slot <= 2).map((i) => i.w.id);
/** What somebody holds in the first place; null for nothing. */
export const mainOf = (m: Match, o: Fighter): Ware | null => gunsOf(m, o).find((id) => weapon(id).slot === 1) ?? null;
/** The best that somebody has: the main gun, otherwise the sidearm. */
export const bestOf = (m: Match, o: Fighter): Ware | null => mainOf(m, o) ?? gunsOf(m, o)[0] ?? null;
/** For whom one would buy: at whom the player looks, otherwise the poorest of those without a gun. */
export function needy(m: Match, f: Fighter): Fighter | null {
  const l = matesOf(m, f), a = f.player.pos, off = (o: Fighter): number => Math.abs(angleDelta(f.yaw, Math.atan2(o.player.pos.y - a.y, o.player.pos.x - a.x) / DEG)), seen = l.filter((o) => off(o) < MEANT).sort((x, y) => off(x) - off(y))[0];
  return seen ?? l.sort((x, y) => Number(mainOf(m, x) !== null) - Number(mainOf(m, y) !== null) || x.money - y.money)[0] ?? null;
}
/** Null when there is nothing to buy in this mode. `own`: what stands in the stall of this player. `mate`: somebody else who is to have it. */
export function stallOf(m: Match, f: Fighter, own: Loadout = USUAL, mate: Fighter | null = null): Stall | null {
  const s = m.siege; if (!s) return null; if (m.decides && !m.warm && !s.plans[f.team - 1]) purseOf(m, f.team); const p = pocketsOf(f), back = sellable(f), plan = m.warm ? 'full' : s.plans[f.team - 1] ?? null, list = plan ? basket(p, plan, { n: f.id, only: own }) : [], same = m.warm ? [] : again(p, f.before, own), of = (l: Ware[]): Bundle => ({ list: l, cost: costOf(p, l) }), gun = (id: Ware): Pick<Tile, 'speed' | 'reward'> => { const w = isWeapon(id) && !weapon(id).grenade ? weapon(id) : null; return { speed: w && w.speed, reward: w && w.killReward }; };
  return { money: f.money, next: m.warm || s.final ? null : Math.min(s.terms.most, f.money + consolation(s.losses[f.team - 1] ?? 0)), left: s.waits ? null : s.trade, open: s.sells(f), plan, kit: of(list), again: of(same), columns: waresFor(f.team, own).map((c) => ({ id: c.id, tiles: c.wares.map((id, i): Tile => { const t = { id, price: priceOf(p, id), key: i + 1, ...gun(id) }; if (!mate) return { ...t, why: refuse(p, id), back: back.includes(id), many: having(p, id) }; const fits = isWeapon(id) && weapon(id).slot <= 2; return { ...t, why: !fits ? 'own' : t.price > p.money ? 'money' : null, back: false, many: Number(fits && gunsOf(m, mate).includes(id)) }; }) })) };
}
/** What a tap on a thing does: another one of it, as long as that is possible, otherwise it goes back. */
export const tap = (t: Pick<Tile, 'why' | 'back'>): 'buy' | 'back' | null => (t.why === null ? 'buy' : t.back ? 'back' : null);
/** The gun that lies in the stall for whoever begins with nothing. */
export const starter = (f: Fighter): Ware => startKit(f.team)[0]!;

/** The name of a gun and its bore, which has to stand back where there is little room. */
export const wordsOf = (name: string): [string, string] => { const i = name.search(/[- ]\.?\d+$/); return i < 0 ? [name, ''] : [name.slice(0, i), name.slice(i)]; };

/** Digits choose a column first and then a thing in it. */
export class Digits {
  /** From 1 on, 0 for none. */ column = 0;
  /** The thing that is meant, if one is. */
  press(code: string, s: Stall): Ware | null { const n = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1]; if (!n) return null; if (!this.column) { if (s.columns[+n - 1]) this.column = +n; return null; } return s.columns[this.column - 1]?.tiles[+n - 1]?.id ?? null; }
  /** One step back; false when there is none. */
  back(): boolean { const was = this.column; this.column = 0; return was > 0; }
}
