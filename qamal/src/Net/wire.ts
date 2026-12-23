/**
 * What the pages of one room tell each other: every page shows the whole of its own state again and again, as short rows of
 * numbers. A message that gets lost is no matter, because the next one says everything anew; hits and falls carry numbers
 * and are repeated for a while, so that each of them counts once. Nothing that comes from outside is trusted.
 */
import { MODES, type Rules } from '../Game/match.ts';
import { CAUSES, STAGES, type SiegeState } from '../Game/siege.ts';
import { BOT_NAMES, tidy } from '../Game/names.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import type { Look } from '../Models/person.ts';
import { v3, wrap180, type V3 } from '../Physics/vec.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';

/** Another number means that two pages do not understand each other. */
const VERSION = 5;
/** Bytes that a room carries for one page, with something to spare for the letters of a name. */
const ROOM = 4096 - 72;
/** Most people, hits, falls and grenades in one message. */
const PEOPLE = 12, HITS = 36, FALLS = 12, THROWS = 10;
const GROUPS: readonly HitGroup[] = ['head', 'chest', 'stomach', 'arm', 'leg'], RELOADS = ['no', 'part', 'full'] as const;

export interface Person {
  id: number; team: number; look: Look; pos: V3; vel: V3; yaw: number; pitch: number; duck: number; ground: boolean; ladder: boolean; /** Has fallen and is not back yet. */ down: boolean; safe: boolean;
  /** Loads a weapon that still has rounds (or holds a grenade without its pin), or an empty one. */ reload: (typeof RELOADS)[number]; weapon: string; hp: number; /** Shots, swings and throws of this life. */ uses: number; /** The last swing was a stab, the last throw one from below. */ stab: boolean;
  kills: number; deaths: number; /** Lives so far. */ life: number; /** Which of the names a bot has, -1 for a person. */ bot: number;
  /** Plants or defuses the bomb. */ works: boolean; /** Puts the bomb down. */ sheds: boolean; /** Wants to be on the other side from the next round on. */ wish: boolean;
}
/** `by` has hit `who`. */
export interface Hit { n: number; who: number; by: number; w: string; group: HitGroup; damage: number; dir: V3 }
/** `who` has fallen, by the hand of `by` or (0) by their own. */
export interface Fall { n: number; who: number; by: number; w: string | null; head: boolean; dir: V3 }
/** `by` has thrown a grenade `age` seconds ago, and how it left the hand. */
export interface Toss { n: number; by: number; w: string; age: number; pos: V3; vel: V3 }
/** What the keeper of the room alone decides. `winner`: number of a person, or minus the number of a side. */
export interface Verdict { /** The town in which the room plays. */ map: string; over: boolean; left: number; winner: number; rules: Rules; /** What people who have left had done for the two sides. */ past: [number, number] }
export interface News { /** Clock of the page, seconds. */ t: number; /** Number of its player. */ me: number; name: string; /** How often the room has got a keeper, if this page is it; otherwise 0. */ term: number; round: number; people: Person[]; hits: Hit[]; falls: Fall[]; throws: Toss[]; /** Broken panes as bits. */ glass: number; keeper: Verdict | null; /** From the keeper, in the mode with the bomb. */ siege: SiegeState | null }

const r = Math.round, dir = (d: V3): number[] => [r(d.x * 100), r(d.y * 100), r(d.z * 100)];
const row = (p: Person): number[] => [p.id, (p.ground ? 1 : 0) | (p.ladder ? 2 : 0) | (p.down ? 4 : 0) | (p.safe ? 8 : 0) | (p.works ? 16 : 0) | (p.look === 'def' ? 32 : 0) | (p.stab ? 64 : 0) | (RELOADS.indexOf(p.reload) << 7) | (r(p.duck * 15) << 9) | (p.team << 13) | (p.sheds ? 32768 : 0) | (p.wish ? 65536 : 0), r(p.pos.x * 10), r(p.pos.y * 10), r(p.pos.z * 10), r(wrap180(p.yaw) * 10), r(p.pitch * 10), r(p.vel.x), r(p.vel.y), r(p.vel.z), weapon(p.weapon).n, Math.ceil(p.hp), p.uses, p.kills, p.deaths, p.life, p.bot];

const SITES = [null, 'A', 'B'] as const, siegeRow = (s: SiegeState): number[] => [STAGES.indexOf(s.stage), r(s.left * 100), s.round, s.match, ...s.wins, (s.flipped ? 1 : 0) | (s.set ? 2 : 0) | (s.lonely ? 4 : 0) | (SITES.indexOf(s.site) << 3), s.turns, s.winner, s.cause ? CAUSES.indexOf(s.cause) + 1 : 0, s.by, r(s.p.x * 10), r(s.p.y * 10), r(s.p.z * 10), r(wrap180(s.yaw) * 10)];

/** One message, small enough for a room. When there is too much to tell, the oldest hits are left out, and grenades only at last. */
export function pack(n: News): Record<string, unknown> {
  const h = n.hits.slice(-HITS).map((x) => [x.n, x.who, x.by, weapon(x.w).n, GROUPS.indexOf(x.group), r(x.damage), ...dir(x.dir)]), d = n.falls.slice(-FALLS).map((x) => [x.n, x.who, x.by, x.w ? weapon(x.w).n : -1, x.head ? 1 : 0, ...dir(x.dir)]), k = n.keeper, w = n.throws.slice(-THROWS).map((x) => [x.n, x.by, weapon(x.w).n, r(x.age * 100), r(x.pos.x * 10), r(x.pos.y * 10), r(x.pos.z * 10), r(x.vel.x), r(x.vel.y), r(x.vel.z)]);
  const o = { v: VERSION, t: r(n.t * 1000), i: n.me, n: n.name, k: n.term, r: n.round, f: n.people.map(row), h, d, w, g: n.glass, q: k ? [k.over ? 1 : 0, r(k.left * 100), k.winner, MODES.indexOf(k.rules.mode), k.rules.bots, k.rules.level, k.rules.goal, ...k.past, MAP_IDS.indexOf(k.map)] : null, ...(n.siege ? { s: siegeRow(n.siege) } : {}) };
  for (let size = JSON.stringify(o).length; size > ROOM && h.length + d.length + w.length > 0;) size -= JSON.stringify((h.length > 8 ? h : d.length > 3 ? d : h.length ? h : d.length ? d : w).shift()).length + 1; return o;
}

/** A whole number, but only within limits: this game sends no others. */
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && v >= lo && v <= hi ? r(v) : null);
/** As many whole numbers as there are limits, or nothing at all. */
function ints(x: unknown, limits: readonly (readonly [number, number])[]): number[] | null { if (!Array.isArray(x) || x.length < limits.length) return null; const out: number[] = []; for (let i = 0; i < limits.length; i++) { const v = int(x[i], ...limits[i]!); if (v === null) return null; out.push(v); } return out; }
const ID = [0, 2 ** 31] as const, COUNT = [0, 1e9] as const, ARM = [0, WEAPONS.length - 1] as const, WAY = [-100, 100] as const, SPOT = [-200000, 200000] as const, PACE = [-5000, 5000] as const, SCORE = [0, 9999] as const;
const PERSON = [ID, [0, 131071], SPOT, SPOT, SPOT, [-1800, 1800], [-900, 900], PACE, PACE, PACE, ARM, [0, 100], COUNT, SCORE, SCORE, COUNT, [-1, BOT_NAMES.length - 1]] as const, HIT = [COUNT, ID, ID, ARM, [0, GROUPS.length - 1], [0, 1000], WAY, WAY, WAY] as const, FALL = [COUNT, ID, ID, [-1, WEAPONS.length - 1], [0, 1], WAY, WAY, WAY] as const, TOSS = [COUNT, ID, ARM, [0, 6000], SPOT, SPOT, SPOT, PACE, PACE, PACE] as const, VERDICT = [[0, 1], [0, 6000], [-2, 2 ** 31], [0, MODES.length - 1], [0, 9], [0, 3], [1, 999], SCORE, SCORE, [0, MAP_IDS.length - 1]] as const, SIEGE = [[0, STAGES.length - 1], [0, 20000], SCORE, COUNT, SCORE, SCORE, [0, 23], COUNT, [0, 2], [0, CAUSES.length], ID, SPOT, SPOT, SPOT, [-1800, 1800]] as const;
const list = <T>(x: unknown, most: number, read: (v: unknown) => T | null): T[] => (Array.isArray(x) ? x.slice(-most).map(read).filter((v): v is T => v !== null) : []), way = (a: number[], i: number): V3 => v3(a[i]! / 100, a[i + 1]! / 100, a[i + 2]! / 100);

const person = (x: unknown): Person | null => {
  const a = ints(x, PERSON); if (!a) return null; const [id, f, px, py, pz, yaw, pitch, vx, vy, vz, w, hp, uses, kills, deaths, life, bot] = a as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number], on = (b: number): boolean => (f & b) !== 0;
  return { id, team: Math.min(2, (f >> 13) & 3), look: on(32) ? 'def' : 'att', pos: v3(px / 10, py / 10, pz / 10), vel: v3(vx, vy, vz), yaw: yaw / 10, pitch: pitch / 10, duck: ((f >> 9) & 15) / 15, ground: on(1), ladder: on(2), down: on(4), safe: on(8), reload: RELOADS[(f >> 7) & 3] ?? 'no', weapon: WEAPONS[w]!.id, hp, uses, stab: on(64), kills, deaths, life, bot, works: on(16), sheds: on(32768), wish: on(65536) };
};
const hit = (x: unknown): Hit | null => { const a = ints(x, HIT); return a && { n: a[0]!, who: a[1]!, by: a[2]!, w: WEAPONS[a[3]!]!.id, group: GROUPS[a[4]!]!, damage: a[5]!, dir: way(a, 6) }; };
const fall = (x: unknown): Fall | null => { const a = ints(x, FALL); return a && { n: a[0]!, who: a[1]!, by: a[2]!, w: WEAPONS[a[3]!]?.id ?? null, head: a[4] === 1, dir: way(a, 5) }; };
const toss = (x: unknown): Toss | null => { const a = ints(x, TOSS), w = a && WEAPONS[a[2]!]!; return w?.grenade ? { n: a![0]!, by: a![1]!, w: w.id, age: a![3]! / 100, pos: v3(a![4]! / 10, a![5]! / 10, a![6]! / 10), vel: v3(a![7]!, a![8]!, a![9]!) } : null; };
const verdict = (x: unknown): Verdict | null => { const a = ints(x, VERDICT); return a && { map: MAP_IDS[a[9]!]!, over: a[0] === 1, left: a[1]! / 100, winner: a[2]!, rules: { mode: MODES[a[3]!]!, bots: a[4]!, level: a[5]!, goal: a[6]! }, past: [a[7]!, a[8]!] }; };
const siege = (x: unknown): SiegeState | null => { const a = ints(x, SIEGE); return a && { stage: STAGES[a[0]!]!, left: a[1]! / 100, round: a[2]!, match: a[3]!, wins: [a[4]!, a[5]!], flipped: (a[6]! & 1) !== 0, set: (a[6]! & 2) !== 0, lonely: (a[6]! & 4) !== 0, site: SITES[a[6]! >> 3] ?? null, turns: a[7]!, winner: a[8]!, cause: CAUSES[a[9]! - 1] ?? null, by: a[10]!, p: v3(a[11]! / 10, a[12]! / 10, a[13]! / 10), yaw: a[14]! / 10 }; };

/** Reads what another page has sent; nothing when it is not a message of this game. */
export function unpack(x: unknown): News | null {
  if (!x || typeof x !== 'object') return null; const o = x as Record<string, unknown>, t = int(o.t, 0, 1e12), me = int(o.i, ...ID); if (o.v !== VERSION || t === null || me === null || !Array.isArray(o.f)) return null;
  return { t: t / 1000, me, name: typeof o.n === 'string' ? tidy(o.n.slice(0, 200)) : '', term: int(o.k, 0, 1e6) ?? 0, round: int(o.r, 0, 1e6) ?? 0, people: list(o.f, PEOPLE, person), hits: list(o.h, HITS, hit), falls: list(o.d, FALLS, fall), throws: list(o.w, THROWS, toss), glass: int(o.g, 0, 2 ** 31 - 1) ?? 0, keeper: verdict(o.q), siege: siege(o.s) };
}
