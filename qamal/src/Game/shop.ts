/** The stall in the mode with the bomb: what it has for which side, what that costs, who may take it, and what somebody else would take in their place. */
import { MONEY } from '../Config/index.ts';
import { TEAM } from '../Maps/types.ts';
import { carried, insert, remove } from '../Weapons/arms.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';
import { consolation, needOf, RIFLE, type Plan } from './economy.ts';
import type { Fighter } from './fighter.ts';

/** Number of a weapon, or 'vest', 'helmet' (which comes with a vest) or 'tools' for the bomb. */
export type Ware = string;
export interface Shelf { id: 'gear' | 'pistols' | 'mid' | 'rifles' | 'grenades'; wares: readonly Ware[] }
export const SHELVES: readonly Shelf[] = [
  { id: 'gear', wares: ['vest', 'helmet', 'tools'] },
  { id: 'pistols', wares: ['tulki', 'torgai', 'susar', 'aibalta'] },
  { id: 'mid', wares: ['ara', 'saryshaian', 'ayu', 'bura'] },
  { id: 'rifles', wares: ['tarlan', 'tarpan', 'qasqyr', 'sunqar', 'jebe', 'naizagai'] },
  { id: 'grenades', wares: ['flash', 'smoke', 'he', 'molotov', 'incendiary'] },
];
const ALL = new Set(SHELVES.flatMap((s) => s.wares));
/** What has been paid for in this round, and how armor and helmet were before. */
export interface Receipt { id: Ware; paid: number; armor: number; helmet: boolean }
/** What everybody has who begins with nothing. */
export const startKit = (team: number): string[] => [team === TEAM.DEF ? 'torgai' : 'tulki', 'qanjar'];

/** What somebody has on them, as far as the stall is concerned. */
export interface Pockets { team: number; money: number; armor: number; helmet: boolean; tools: boolean; /** Main weapon and sidearm. */ guns: [string | null, string | null]; /** How many of each kind of grenade. */ nades: Record<string, number> }
export function pocketsOf(f: Fighter): Pockets {
  const gun = (slot: number): string | null => f.arms.items.find((x) => x.w.slot === slot)?.w.id ?? null, nades: Record<string, number> = {}; for (const x of f.arms.items) if (x.w.grenade && x.mag > 0) nades[x.w.id] = x.mag;
  return { team: f.team, money: f.money, armor: f.armor, helmet: f.helmet, tools: f.tools, guns: [gun(1), gun(2)], nades };
}
const loaded = (p: Pockets): number => Object.values(p.nades).reduce((a, b) => a + b, 0);
const forSide = (id: Ware, team: number): boolean => (id === 'tools' ? team === TEAM.DEF : !isWeapon(id) || weapon(id).team === TEAM.NONE || weapon(id).team === team);
export const waresFor = (team: number): Shelf[] => SHELVES.map((s) => ({ id: s.id, wares: s.wares.filter((id) => forSide(id, team)) }));
export function priceOf(p: Pockets, id: Ware): number { if (id === 'tools') return MONEY.tools; if (id === 'vest') return MONEY.vest; if (id === 'helmet') return p.helmet ? MONEY.vest : p.armor >= 100 ? MONEY.helmet : MONEY.vest + MONEY.helmet; return weapon(id).price; }

/** Why somebody cannot have it: it is not for their side, they have it already, they cannot carry more, or it is too dear. */
export type Why = 'side' | 'have' | 'full' | 'money';
export function refuse(p: Pockets, id: Ware): Why | null {
  if (!ALL.has(id) || !forSide(id, p.team)) return 'side'; if (id === 'vest' ? p.armor >= 100 : id === 'helmet' ? p.armor >= 100 && p.helmet : id === 'tools' ? p.tools : false) return 'have';
  if (isWeapon(id)) { const w = weapon(id); if (w.grenade ? (p.nades[id] ?? 0) >= w.max : p.guns.includes(id)) return 'have'; if (w.grenade && loaded(p) >= MONEY.grenades) return 'full'; }
  return priceOf(p, id) > p.money ? 'money' : null;
}
/** Takes the money and hands it over. False if that is not possible. */
export function buy(f: Fighter, id: Ware): boolean {
  const p = pocketsOf(f); if (refuse(p, id)) return false; const note: Receipt = { id, paid: priceOf(p, id), armor: f.armor, helmet: f.helmet };
  if (id === 'tools') f.tools = true; else if (id === 'vest') f.armor = 100; else if (id === 'helmet') { f.armor = 100; f.helmet = true; } else {
    const w = weapon(id), old = f.arms.items.find((x) => x.w === w); if (!w.grenade) { f.bought = f.bought.filter((r) => !isWeapon(r.id) || weapon(r.id).slot !== w.slot); insert(f.arms, carried(w), true); } else if (old) old.mag++; else insert(f.arms, { w, mag: 1, reserve: 0 });
  }
  f.money -= note.paid; f.bought.push(note); return true;
}

/** Is it still as it came from the stall? */
function untouched(f: Fighter, r: Receipt): boolean {
  if (r.id === 'tools') return f.tools; if (!isWeapon(r.id)) return f.armor >= 100 && f.bought.findLast((x) => x.id === 'vest' || x.id === 'helmet') === r;
  const c = f.arms.items.find((x) => x.w.id === r.id); return !!c && (c.w.grenade ? c.mag > 0 : c.mag === c.w.mag && c.reserve === c.w.reserve);
}
/** What somebody could give back now. */
export const sellable = (f: Fighter): Ware[] => [...new Set(f.bought.filter((r) => untouched(f, r)).map((r) => r.id))];
/** Gives it back for the same money. False if that is not possible. */
export function sell(f: Fighter, id: Ware): boolean {
  const r = f.bought.findLast((x) => x.id === id && untouched(f, x)); if (!r) return false; f.bought.splice(f.bought.indexOf(r), 1); f.money = Math.min(MONEY.most, f.money + r.paid);
  if (id === 'tools') f.tools = false; else if (!isWeapon(id)) { f.armor = r.armor; f.helmet = r.helmet; } else { const i = f.arms.items.findIndex((x) => x.w.id === id), c = f.arms.items[i]!; if (c.w.grenade && c.mag > 1) c.mag--; else remove(f.arms, i); } return true;
}

export interface Taste { /** Likes the long rifle, if there is money for it. */ sniper?: boolean; /** What a round of saving has to leave. */ keep?: number; /** Any whole number: people do not all begin with the same. */ n?: number }
/** Guns from the best to the cheapest. */
const DOWN: Readonly<Record<number, readonly Ware[]>> = { [TEAM.ATT]: ['qasqyr', 'tarlan', 'saryshaian', 'ara', 'aibalta'], [TEAM.DEF]: ['sunqar', 'tarpan', 'saryshaian', 'ayu', 'susar'] };
/** Better pistols: the handy one and the heavy one. */
const HAND: Readonly<Record<number, readonly [Ware, Ware]>> = { [TEAM.ATT]: ['aibalta', 'aibalta'], [TEAM.DEF]: ['susar', 'aibalta'] };
const FIRE: Readonly<Record<number, Ware>> = { [TEAM.ATT]: 'molotov', [TEAM.DEF]: 'incendiary' };
/** What 800 are good for: a vest, a better pistol, grenades, or the tools. */
const FIRST: Readonly<Record<number, readonly (readonly Ware[])[]>> = { [TEAM.ATT]: [['vest'], ['he', 'smoke', 'flash'], ['smoke', 'flash', 'flash'], ['vest'], ['aibalta']], [TEAM.DEF]: [['vest'], ['tools', 'smoke'], ['susar', 'he'], ['vest'], ['tools', 'flash', 'flash']] };
/** What somebody with these pockets should take in such a round, in this order. */
export function basket(p: Pockets, plan: Plan, o: Taste = {}): Ware[] {
  const q: Pockets = { ...p, guns: [...p.guns], nades: { ...p.nades } }, out: Ware[] = [], n = o.n ?? 0, rifle = RIFLE[q.team]!;
  const get = (id: Ware, keep = 0): boolean => { if (refuse(q, id) || q.money - priceOf(q, id) < keep) return false; q.money -= priceOf(q, id); if (id === 'tools') q.tools = true; else if (id === 'vest') q.armor = 100; else if (id === 'helmet') { q.armor = 100; q.helmet = true; } else if (weapon(id).grenade) q.nades[id] = (q.nades[id] ?? 0) + 1; else q.guns[weapon(id).slot - 1] = id; out.push(id); return true; };
  const armor = (keep = 0): void => { if (!get('helmet', keep)) get('vest', keep); }, bare = q.armor < 60;
  if (plan === 'pistol') { for (const id of FIRST[q.team]![n % 5]!) get(id); return out; }
  if (plan === 'eco') { const keep = o.keep ?? needOf(q.team) - consolation(2); if (!q.guns[0] && (q.guns[1] === null || startKit(q.team).includes(q.guns[1]))) get(HAND[q.team]![0], keep); if (!q.nades.flash) get('flash', keep + 300); return out; }
  // ---- a gun, with something left for a vest
  const spare = bare ? MONEY.vest : 0, poor = q.guns[0] !== null && ![rifle, 'naizagai', 'bura'].includes(q.guns[0]);
  if (o.sniper && q.guns[0] !== 'naizagai' && q.money >= weapon('naizagai').price + spare + (q.guns[0] && !poor ? 2500 : 0)) get('naizagai'); else if (!q.guns[0]) { if (plan === 'full' && n % 4 === 3 && q.money > needOf(q.team) + 1500 && q.team === TEAM.DEF) get('tarpan'); else for (const id of DOWN[q.team]!) if (get(id, spare)) break; } else if (poor && q.money >= needOf(q.team) + 600) get(rifle);
  // ---- then what keeps one alive, and what helps the others
  if (bare || !q.helmet) armor(); if (q.guns[0] || plan === 'full') { if (n % 2 === 0) get('tools', 200); get('smoke'); get('flash'); get('tools'); get(n % 2 ? 'he' : FIRE[q.team]!); get('flash'); get(n % 2 ? FIRE[q.team]! : 'he'); } else { get('flash'); get('tools'); }
  if (q.armor < 100) get('vest', 1500); if (q.guns[1] === null || (startKit(q.team).includes(q.guns[1]) && q.money > 4000)) get(HAND[q.team]![n % 2 ? 0 : 1]!); return out;
}
