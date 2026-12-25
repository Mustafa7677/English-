/** The stall in the mode with the bomb: what it has for which side, what that costs, who may take it, and what somebody else would take in their place. */
import { MONEY } from '../Config/index.ts';
import { TEAM } from '../Maps/types.ts';
import { carried, codeOf, insert, remove, usable } from '../Weapons/arms.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';
import { consolation, needOf, RIFLE, type Plan } from './economy.ts';
import type { Fighter } from './fighter.ts';

/** Number of a weapon, or 'vest', 'helmet' (which comes with a vest) or 'tools' for the bomb. */
export type Ware = string;
export interface Shelf { id: 'gear' | 'pistols' | 'mid' | 'rifles' | 'grenades'; wares: readonly Ware[] }
/** Everything there is. What comes first here stands first in the stall as long as nobody has changed that. */
export const SHELVES: readonly Shelf[] = [
  { id: 'gear', wares: ['vest', 'helmet', 'tools', 'jasyn'] },
  { id: 'pistols', wares: ['tulki', 'torgai', 'bodene', 'qarsaq', 'susar', 'aibalta'] },
  { id: 'mid', wares: ['ara', 'qarlygash', 'saryshaian', 'shegirtke', 'kirpi', 'qaban', 'nar', 'borsyq', 'ayu', 'qodas', 'bura'] },
  { id: 'rifles', wares: ['tarlan', 'tarpan', 'qasqyr', 'sunqar', 'burkit', 'lashyn', 'jebe', 'naizagai', 'dauyl'] },
  { id: 'grenades', wares: ['flash', 'smoke', 'he', 'molotov', 'incendiary', 'decoy'] },
];
const ALL = new Set(SHELVES.flatMap((s) => s.wares));
/** The shelves on which everybody decides for themselves what stands there, and for how many things there is room on one. The rest waits in the storeroom. */
export const OWN = ['pistols', 'mid', 'rifles'] as const; export type Own = (typeof OWN)[number]; export const PLACES = 5;
/** For each side everything that belongs on those shelves, in the order in which somebody wants to have it. */
export type Loadout = Readonly<Record<number, Readonly<Record<Own, readonly Ware[]>>>>;
/** What has been paid for in this round, and how armor and helmet were before. */
export interface Receipt { id: Ware; paid: number; armor: number; helmet: boolean }
/** What everybody has who begins with nothing. */
export const startKit = (team: number): string[] => [team === TEAM.DEF ? 'torgai' : 'tulki', 'qanjar'];

/** What somebody has on them, as far as the stall is concerned. */
export interface Pockets { team: number; money: number; armor: number; helmet: boolean; tools: boolean; /** A stun gun with its charge. */ spark: boolean; /** Main weapon and sidearm. */ guns: [string | null, string | null]; /** How many of each kind of grenade. */ nades: Record<string, number> }
export function pocketsOf(f: Fighter): Pockets {
  const gun = (slot: number): string | null => f.arms.items.find((x) => x.w.slot === slot)?.w.id ?? null, nades: Record<string, number> = {}; for (const x of f.arms.items) if (x.w.grenade && x.mag > 0) nades[x.w.id] = x.mag;
  return { team: f.team, money: f.money, armor: f.armor, helmet: f.helmet, tools: f.tools, spark: f.arms.items.some((x) => x.w.id === 'jasyn' && usable(x)), guns: [gun(1), gun(2)], nades };
}
const loaded = (p: Pockets): number => Object.values(p.nades).reduce((a, b) => a + b, 0);
const forSide = (id: Ware, team: number): boolean => (id === 'tools' ? team === TEAM.DEF : !isWeapon(id) || weapon(id).team === TEAM.NONE || weapon(id).team === team);
const made = (id: Shelf['id'], team: number): Ware[] => SHELVES.find((s) => s.id === id)!.wares.filter((x) => forSide(x, team)), own = (id: Shelf['id']): id is Own => (OWN as readonly string[]).includes(id);
/** Makes a whole loadout of whatever was stored. */
export function mendLoadout(raw: unknown): Loadout {
  const row = (team: number, id: Own): Ware[] => { const all = made(id, team), l = (raw as Partial<Record<number, Partial<Record<Own, unknown>>>> | null | undefined)?.[team]?.[id], mine = Array.isArray(l) ? (l as unknown[]).filter((x, i): x is Ware => all.includes(x as Ware) && l.indexOf(x) === i) : []; return [...mine, ...all.filter((x) => !mine.includes(x))]; };
  return Object.fromEntries([TEAM.ATT, TEAM.DEF].map((t) => [t, Object.fromEntries(OWN.map((id) => [id, row(t, id)]))])) as unknown as Loadout;
}
/** The loadout of whoever has changed nothing. */
export const USUAL = mendLoadout(null);
/** Two things of a shelf change places; so one comes out of the storeroom, or both get other digits. */
export function exchange(l: Loadout, team: number, shelf: Own, a: Ware, b: Ware): Loadout { const s = [...l[team]![shelf]], i = s.indexOf(a), k = s.indexOf(b); if (i < 0 || k < 0) return l; s[i] = b; s[k] = a; return { ...l, [team]: { ...l[team]!, [shelf]: s } }; }
const rowsOf = (l: Loadout, team: number): Readonly<Record<Own, readonly Ware[]>> => l[team] ?? l[TEAM.ATT]!;
/** What stands in the stall for a side, and what waits in the storeroom. */
export const waresFor = (team: number, l: Loadout = USUAL): Shelf[] => SHELVES.map((s) => ({ id: s.id, wares: own(s.id) ? rowsOf(l, team)[s.id].slice(0, PLACES) : made(s.id, team) }));
export const storeFor = (team: number, l: Loadout = USUAL): { id: Own; wares: readonly Ware[] }[] => OWN.map((id) => ({ id, wares: rowsOf(l, team)[id].slice(PLACES) }));
export function priceOf(p: Pockets, id: Ware): number { if (id === 'tools') return MONEY.tools; if (id === 'vest') return MONEY.vest; if (id === 'helmet') return p.helmet ? MONEY.vest : p.armor >= 100 ? MONEY.helmet : MONEY.vest + MONEY.helmet; return weapon(id).price; }

/** Why somebody cannot have it: it is not for their side, they have it already, they cannot carry more, or it is too dear. */
export type Why = 'side' | 'have' | 'full' | 'money';
export function refuse(p: Pockets, id: Ware): Why | null {
  if (!ALL.has(id) || !forSide(id, p.team)) return 'side'; if (id === 'vest' ? p.armor >= 100 : id === 'helmet' ? p.armor >= 100 && p.helmet : id === 'tools' ? p.tools : false) return 'have';
  if (isWeapon(id)) { const w = weapon(id); if (w.grenade ? (p.nades[id] ?? 0) >= w.max : w.slot > 2 ? p.spark : p.guns.includes(id)) return 'have'; if (w.grenade && loaded(p) >= MONEY.grenades) return 'full'; }
  return priceOf(p, id) > p.money ? 'money' : null;
}
/** Puts something into somebody's pockets and takes the money out of them. */
function pocket(q: Pockets, id: Ware): void { q.money -= priceOf(q, id); if (id === 'tools') q.tools = true; else if (id === 'vest') q.armor = 100; else if (id === 'helmet') { q.armor = 100; q.helmet = true; } else { const w = weapon(id); if (w.grenade) q.nades[id] = (q.nades[id] ?? 0) + 1; else if (w.slot > 2) q.spark = true; else q.guns[w.slot - 1] = id; } }
const copyOf = (p: Pockets): Pockets => ({ ...p, guns: [...p.guns], nades: { ...p.nades } });
/** What a list costs for somebody with these pockets, one thing after the other. */
export function costOf(p: Pockets, l: readonly Ware[]): number { const q = copyOf(p); for (const id of l) pocket(q, id); return p.money - q.money; }
/** Takes the money and hands it over. False if that is not possible. */
export function buy(f: Fighter, id: Ware): boolean {
  const p = pocketsOf(f); if (refuse(p, id)) return false; const note: Receipt = { id, paid: priceOf(p, id), armor: f.armor, helmet: f.helmet };
  if (id === 'tools') f.tools = true; else if (id === 'vest') f.armor = 100; else if (id === 'helmet') { f.armor = 100; f.helmet = true; } else {
    const w = weapon(id), old = f.arms.items.find((x) => x.w === w); if (!w.grenade) { f.bought = f.bought.filter((r) => !isWeapon(r.id) || codeOf(weapon(r.id)) !== codeOf(w)); insert(f.arms, carried(w), w.slot <= 2); } else if (old) old.mag++; else insert(f.arms, { w, mag: 1, reserve: 0 });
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
export function sell(f: Fighter, id: Ware, most: number = MONEY.most): boolean {
  const r = f.bought.findLast((x) => x.id === id && untouched(f, x)); if (!r) return false; f.bought.splice(f.bought.indexOf(r), 1); f.money = Math.min(most, f.money + r.paid);
  if (id === 'tools') f.tools = false; else if (!isWeapon(id)) { f.armor = r.armor; f.helmet = r.helmet; } else { const i = f.arms.items.findIndex((x) => x.w.id === id), c = f.arms.items[i]!; if (c.w.grenade && c.mag > 1) c.mag--; else remove(f.arms, i); } return true;
}

/** What stands for the one side where the other has something that is made only for it. */
const TWINS: readonly (readonly [Ware, Ware])[] = [['tulki', 'torgai'], ['qarsaq', 'susar'], ['ara', 'qarlygash'], ['kirpi', 'qaban'], ['tarlan', 'tarpan'], ['qasqyr', 'sunqar'], ['burkit', 'lashyn'], ['molotov', 'incendiary']];
const twin = (id: Ware, team: number): Ware => { const t = forSide(id, team) ? undefined : TWINS.find((x) => x.includes(id)); return t ? t[t[0] === id ? 1 : 0] : id; };
/** Shelves of somebody's stall as a question: does this stand there? */
const stock = (team: number, l: Loadout | undefined): ((id: Ware) => boolean) => { if (!l) return () => true; const all = new Set(waresFor(team, l).flatMap((s) => s.wares)); return (id) => all.has(id); };
/** What somebody has bought in an earlier round, as far as they miss it now and can pay for it. */
export function again(p: Pockets, last: readonly Ware[], only?: Loadout): Ware[] {
  const q = copyOf(p), out: Ware[] = [], there = stock(q.team, only); for (const x of last) { const id = twin(x, q.team); if (!there(id) || refuse(q, id)) continue; if (isWeapon(id) && weapon(id).slot === 1 && q.guns[0]) continue; /* they have found another one */ pocket(q, id); out.push(id); } return out;
}

export interface Taste { /** Likes the long rifle, if there is money for it. */ sniper?: boolean; /** What a round of saving has to leave. */ keep?: number; /** Any whole number: people do not all begin with the same. */ n?: number; /** Takes only what stands in this stall, and of the cheaper guns the first one there. */ only?: Loadout }
/** Guns for whoever cannot pay for a rifle; the more often a name stands here, the more often it is seen. */
const LIGHT: Readonly<Record<number, readonly Ware[]>> = { [TEAM.ATT]: ['ara', 'saryshaian', 'borsyq', 'kirpi', 'ara', 'nar', 'saryshaian', 'ayu'], [TEAM.DEF]: ['qarlygash', 'saryshaian', 'borsyq', 'qaban', 'qarlygash', 'nar', 'saryshaian', 'ayu'] };
/** The cheap rifle, and the one with a scope. */
const PLAIN: Readonly<Record<number, Ware>> = { [TEAM.ATT]: 'tarlan', [TEAM.DEF]: 'tarpan' }, SCOPED: Readonly<Record<number, Ware>> = { [TEAM.ATT]: 'burkit', [TEAM.DEF]: 'lashyn' };
/** Better pistols: the handy one and the heavy one. */
const HAND: Readonly<Record<number, readonly [Ware, Ware]>> = { [TEAM.ATT]: ['qarsaq', 'aibalta'], [TEAM.DEF]: ['susar', 'aibalta'] };
const FIRE: Readonly<Record<number, Ware>> = { [TEAM.ATT]: 'molotov', [TEAM.DEF]: 'incendiary' };
/** What 800 are good for: a vest, a better pistol, grenades, or the tools. */
const FIRST: Readonly<Record<number, readonly (readonly Ware[])[]>> = { [TEAM.ATT]: [['vest'], ['he', 'smoke', 'flash'], ['smoke', 'flash', 'flash'], ['vest'], ['aibalta'], ['qarsaq', 'smoke'], ['bodene', 'smoke', 'flash']], [TEAM.DEF]: [['vest'], ['tools', 'smoke'], ['susar', 'he'], ['vest'], ['tools', 'flash', 'flash'], ['bodene', 'tools'], ['aibalta']] };
/** A gun of this price is as good as any. Whoever has so much money may try something that is seldom seen. */
const GOOD = 2600, RICH = 11000;
/** What somebody with these pockets should take in such a round, in this order. */
export function basket(p: Pockets, plan: Plan, o: Taste = {}): Ware[] {
  const q = copyOf(p), { team } = q, out: Ware[] = [], n = o.n ?? 0, there = stock(team, o.only), starter = startKit(team)[0]!;
  const get = (id: Ware, keep = 0): boolean => { if (!there(id) || refuse(q, id) || q.money - priceOf(q, id) < keep) return false; pocket(q, id); out.push(id); return true; };
  const armor = (keep = 0): void => { if (!get('helmet', keep)) get('vest', keep); }, bare = q.armor < 60;
  if (plan === 'pistol') { for (const id of FIRST[team]![n % 7]!) get(id); return out; }
  if (plan === 'eco') { const keep = o.keep ?? needOf(team) - consolation(2); if (!q.guns[0] && (q.guns[1] ?? starter) === starter) get(HAND[team]![0], keep); if (!q.nades.flash) get('flash', keep + 300); return out; }
  // ---- a gun, with something left for a vest
  const spare = bare ? MONEY.vest : 0, had = q.guns[0], poor = had !== null && weapon(had).price < GOOD, best = RIFLE[team]!, stall = o.only && waresFor(team, o.only), row = (id: Own): readonly Ware[] => stall!.find((s) => s.id === id)!.wares;
  const rifles = stall ? row('rifles').filter((id) => weapon(id).class === 'rifle').sort((a, b) => Number(b === best) - Number(a === best) || weapon(b).price - weapon(a).price) : [best, PLAIN[team]!], turn = Math.floor(n / 3) % 8, light = stall ? row('mid') : [...LIGHT[team]!.slice(turn), ...LIGHT[team]!.slice(0, turn)];
  const long = !!o.sniper && !(had && weapon(had).class === 'sniper' && !poor) && q.money >= weapon('naizagai').price + spare + (had && !poor ? 2500 : 0) && get('naizagai');
  if (!long && !had) { const whim = !stall && plan === 'full' ? (q.money > RICH && n % 6 === 1 ? (n % 4 === 1 ? 'bura' : 'dauyl') : n % 5 === 3 && q.money > needOf(team) + 1000 ? SCOPED[team]! : null) : null; if (!whim || !get(whim)) for (const id of [...rifles, ...light, HAND[team]![0]]) if (get(id, spare)) break; } else if (!long && poor && q.money >= needOf(team) + 600) for (const id of rifles) if (weapon(id).price >= GOOD && get(id)) break;
  // ---- then what keeps one alive, and what helps the others
  if (bare || !q.helmet) armor(); if (q.guns[0] || plan === 'full') { if (n % 2 === 0) get('tools', 200); get('smoke'); get('flash'); get('tools'); get(n % 2 ? 'he' : FIRE[team]!); get('flash'); get(n % 2 ? FIRE[team]! : 'he'); } else { get('flash'); get('tools'); }
  if (q.armor < 100) get('vest', 1500); if (q.guns[1] === null || (q.guns[1] === starter && q.money > 4000)) get(HAND[team]![n % 2 ? 0 : 1]!); return out;
}
