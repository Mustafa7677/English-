/**
 * What the pages of one room tell each other: every page shows the whole of its own state again and again, as short rows of
 * numbers. A message that gets lost is no matter, because the next one says everything anew; hits and falls carry numbers
 * and are repeated for a while, so that each of them counts once. Nothing that comes from outside is trusted.
 */
import { MODES, type Rules } from '../Game/match.ts';
import { MONEY } from '../Config/index.ts';
import { PLANS, type Plan } from '../Game/economy.ts';
import { CALLS, type Call } from '../Game/session.ts';
import { CAUSES, FEATS, STAGES, type Past, type SiegeState, type SiteId } from '../Game/siege.ts';
import { BEACONS, type BeaconKind } from '../Game/signals.ts';
import { kindOf, KINDS } from '../Game/terms.ts';
import { BOT_NAMES, tidy } from '../Game/names.ts';
import { worded } from '../Game/words.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import type { Look } from '../Models/person.ts';
import { v3, wrap180, type V3 } from '../Physics/vec.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';

/** Another number means that two pages do not understand each other. */
const VERSION = 11;
/** Bytes that a room carries for one page, with something to spare. */
const ROOM = 4096 - 40, letters = new TextEncoder(), bytes = (x: unknown): number => letters.encode(JSON.stringify(x)).length;
/** Most people, hits, falls, grenades, things on the ground, words and lines of text in one message; most rounds in a match. */
const PEOPLE = 12, HITS = 36, FALLS = 12, THROWS = 10, THINGS = 12, WORDS = 6, LINES = 2, ROUNDS = 60;
const GROUPS: readonly HitGroup[] = ['head', 'chest', 'stomach', 'arm', 'leg'], RELOADS = ['no', 'part', 'full'] as const;

export interface Person {
  id: number; team: number; look: Look; pos: V3; vel: V3; yaw: number; pitch: number; duck: number; ground: boolean; ladder: boolean; /** Has fallen and is not back yet. */ down: boolean; safe: boolean;
  /** Loads a weapon that still has rounds (or holds a grenade without its pin), or an empty one. */ reload: (typeof RELOADS)[number]; weapon: string; hp: number; /** Shots, swings and throws of this life. */ uses: number; /** The last swing was a stab, the last throw one from below. */ stab: boolean; /** How far they look through the scope, 0 for not at all. */ zoom: number; /** Rounds in the weapon in hand, and beside it. */ mag: number; reserve: number;
  kills: number; /** So many of them by a hit on the head. */ heads: number; deaths: number; /** Lives so far. */ life: number; /** Which of the names a bot has, -1 for a person. */ bot: number;
  /** Plants or defuses the bomb. */ works: boolean; /** Puts the bomb down. */ sheds: boolean; /** Wants to be on the other side from the next round on. */ wish: boolean; /** Wants a timeout for the own side. */ asks: boolean;
  /** With the bomb: money, what protects them, tools, whether they want to begin. */ money: number; armor: number; helmet: boolean; tools: boolean; ready: boolean; assists: number; stars: number; dealt: number; /** Everything that they carry except the blade, and how much of it: a grenade more than once. */ pack: string[];
}
/** `by` has hit `who`. */
export interface Hit { n: number; who: number; by: number; w: string; group: HitGroup; damage: number; dir: V3; /** Bits of HOW. */ how: number }
/** `who` has fallen, by the hand of `by` or (0) by their own. */
export interface Fall { n: number; who: number; by: number; w: string | null; head: boolean; dir: V3; how: number; /** Who has helped, or 0. */ aid: number }
/** `by` has let something go that lies on the ground now; without a weapon it is tools. */
export interface Laid { id: number; w: string | null; mag: number; reserve: number; p: V3; yaw: number; by: number }
/** `by` has thrown a grenade `age` seconds ago, and how it left the hand. */
export interface Toss { n: number; by: number; w: string; age: number; pos: V3; vel: V3 }
/** `by` says something to their own side, or points at something; `alone`: without a word that tells what it is. `many`: how many of the others they count. */
export interface Said { n: number; by: number; what: Call | null; mark: BeaconKind | null; alone: boolean; site: SiteId | null; many: number; p: V3 }
/** The player of the page has written something; `down`: they had fallen then. */
export interface Line { n: number; text: string; all: boolean; down: boolean }
/** The page whose player has the number `to` was heard last when its clock said `t`, `held` seconds before this message. */
export interface Echo { to: number; t: number; held: number }
/** What the keeper of the room alone decides. `winner`: number of a person, or minus the number of a side. */
export interface Verdict { /** The town in which the room plays. */ map: string; over: boolean; left: number; winner: number; rules: Rules; /** What people who have left had done for the two sides. */ past: [number, number] }
export interface News { /** Clock of the page, seconds. */ t: number; /** Number of its player. */ me: number; name: string; /** The side on which its player is or would like to be, 0 for none. */ side: number; /** How often the room has got a keeper, if this page is it; otherwise 0. */ term: number; round: number; people: Person[]; hits: Hit[]; falls: Fall[]; throws: Toss[]; said: Said[]; lines: Line[]; /** Things that lie on the ground, and the numbers of those that have been taken. */ laid: Laid[]; taken: number[]; /** Broken panes as bits. */ glass: number; /** From time to time. */ echoes: Echo[]; keeper: Verdict | null; /** From the keeper, in the mode with the bomb. */ siege: SiegeState | null }

const r = Math.round, dir = (d: V3): number[] => [r(d.x * 100), r(d.y * 100), r(d.z * 100)];
const row = (p: Person): number[] => [p.id, (p.ground ? 1 : 0) | (p.ladder ? 2 : 0) | (p.down ? 4 : 0) | (p.safe ? 8 : 0) | (p.works ? 16 : 0) | (p.look === 'def' ? 32 : 0) | (p.stab ? 64 : 0) | (RELOADS.indexOf(p.reload) << 7) | (r(p.duck * 15) << 9) | (p.team << 13) | (p.sheds ? 32768 : 0) | (p.wish ? 65536 : 0) | (p.asks ? 131072 : 0) | (p.zoom << 18), r(p.pos.x * 10), r(p.pos.y * 10), r(p.pos.z * 10), r(wrap180(p.yaw) * 10), r(p.pitch * 10), r(p.vel.x), r(p.vel.y), r(p.vel.z), weapon(p.weapon).n, Math.ceil(p.hp), p.uses, p.kills, p.deaths, p.life, p.bot, p.money, (p.helmet ? 1 : 0) | (p.tools ? 2 : 0) | (p.ready ? 4 : 0) | (Math.ceil(p.armor) << 3), p.assists, p.stars, r(p.dealt), p.heads, p.mag, p.reserve, packed(p.pack)];
/** Guns by their numbers, six bits for each of the two places; grenades by how many there are, two bits for each kind; last of all whether there is a stun gun. */
const NADES = ['he', 'flash', 'smoke', 'molotov', 'incendiary', 'decoy'], SPARK = 24, packed = (l: readonly string[]): number => { let v = 0; for (const id of l) { const w = weapon(id), k = NADES.indexOf(id); if (k >= 0) v += 1 << (12 + k * 2); else if (w.slot <= 2) v |= w.n << ((w.slot - 1) * 6); else if (id === 'jasyn') v |= 1 << SPARK; } return v; };
const unpacked = (v: number): string[] => { const out: string[] = []; for (const [i, slot] of [1, 2].entries()) { const w = WEAPONS[(v >> (i * 6)) & 63]; if (w && w.slot === slot) out.push(w.id); } if (v >> SPARK) out.push('jasyn'); NADES.forEach((id, k) => { for (let n = Math.min(weapon(id).max, (v >> (12 + k * 2)) & 3); n > 0; n--) out.push(id); }); return out; };

/** Marks are written like words, from this number on. */
const MARKS = 64;
const plan = (p: Plan | null): number => (p ? PLANS.indexOf(p) + 1 : 0), SITES = [null, 'A', 'B'] as const, siegeRow = (s: SiegeState): number[] => [STAGES.indexOf(s.stage), r(s.left * 100), s.round, s.match, ...s.wins, (s.set ? 1 : 0) | (s.lonely ? 2 : 0) | (SITES.indexOf(s.site) << 2), s.turns, s.winner, s.cause ? CAUSES.indexOf(s.cause) + 1 : 0, s.by, r(s.p.x * 10), r(s.p.y * 10), r(s.p.z * 10), r(wrap180(s.yaw) * 10), ...s.losses, ...s.pays, s.best ? FEATS.indexOf(s.best.feat) + 1 : 0, s.best?.who ?? 0, s.best?.n ?? 0, plan(s.plans[0]) * 6 + plan(s.plans[1]), ...s.rests, s.rest?.side ?? 0, r((s.rest?.left ?? 0) * 100)], past = (l: readonly Past[]): string => l.slice(-ROUNDS).map((x) => (x.side - 1) * 4 + CAUSES.indexOf(x.cause)).join('');

/** One message, small enough for a room. When there is too much to tell, the oldest words and hits are left out, then things on the ground, of which the keeper tells again and again, and grenades only at last. Echoes can wait. */
export function pack(n: News): Record<string, unknown> {
  const h = n.hits.slice(-HITS).map((x) => [x.n, x.who, x.by, weapon(x.w).n, GROUPS.indexOf(x.group), r(x.damage), ...dir(x.dir), x.how]), d = n.falls.slice(-FALLS).map((x) => [x.n, x.who, x.by, x.w ? weapon(x.w).n : -1, (x.head ? 1 : 0) | (x.how << 1), ...dir(x.dir), x.aid]), k = n.keeper, w = n.throws.slice(-THROWS).map((x) => [x.n, x.by, weapon(x.w).n, r(x.age * 100), r(x.pos.x * 10), r(x.pos.y * 10), r(x.pos.z * 10), r(x.vel.x), r(x.vel.y), r(x.vel.z)]), l = n.laid.slice(-THINGS).map((x) => [x.id, x.w ? weapon(x.w).n : -1, x.mag, x.reserve, r(x.p.x), r(x.p.y), r(x.p.z * 10), r(wrap180(x.yaw)), x.by]), y = n.echoes.map((x) => [x.to, r(x.t * 1000), r(x.held * 1000)]), words = n.said.slice(-WORDS).map((x) => [x.n, x.by, x.mark ? MARKS + BEACONS.indexOf(x.mark) : CALLS.indexOf(x.what!), SITES.indexOf(x.site), x.mark ? +x.alone : x.many, r(x.p.x), r(x.p.y), r(x.p.z * 10)]), lines = n.lines.slice(-LINES).map((x) => [x.n, (x.all ? 1 : 0) | (x.down ? 2 : 0), x.text]);
  const o: Record<string, unknown> = { v: VERSION, t: r(n.t * 1000), i: n.me, n: n.name, ...(n.side ? { c: n.side } : {}), k: n.term, r: n.round, f: n.people.map(row), h, d, w, g: n.glass, q: k ? [(k.over ? 1 : 0) | (k.rules.friendly ? 2 : 0) | (k.rules.warm ? 4 : 0) | (KINDS.indexOf(kindOf(k.rules)) << 3), r(k.left * 100), k.winner, MODES.indexOf(k.rules.mode), k.rules.bots, k.rules.level, k.rules.goal, ...k.past, MAP_IDS.indexOf(k.map)] : null, ...(n.siege ? { s: siegeRow(n.siege), e: past(n.siege.past) } : {}), ...(l.length ? { l } : {}), ...(n.taken.length ? { u: n.taken.slice(-THINGS) } : {}), ...(words.length ? { o: words } : {}), ...(lines.length ? { m: lines } : {}), ...(y.length ? { y } : {}) }; if (y.length && bytes(o) > ROOM) delete o.y;
  for (let size = bytes(o); size > ROOM && h.length + d.length + w.length + l.length > 0;) size -= bytes((words.length > 1 ? words : lines.length > 1 ? lines : h.length > 12 ? h : l.length > 1 ? l : h.length > 8 ? h : d.length > 3 ? d : l.length ? l : h.length ? h : d.length ? d : w).shift()) + 1; return o;
}

/** A whole number, but only within limits: this game sends no others. */
const int = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && v >= lo && v <= hi ? r(v) : null);
/** As many whole numbers as there are limits, or nothing at all. */
function ints(x: unknown, limits: readonly (readonly [number, number])[]): number[] | null { if (!Array.isArray(x) || x.length < limits.length) return null; const out: number[] = []; for (let i = 0; i < limits.length; i++) { const v = int(x[i], ...limits[i]!); if (v === null) return null; out.push(v); } return out; }
const ID = [0, 2 ** 31] as const, COUNT = [0, 1e9] as const, ARM = [0, WEAPONS.length - 1] as const, WAY = [-100, 100] as const, SPOT = [-200000, 200000] as const, PACE = [-5000, 5000] as const, SCORE = [0, 9999] as const;
const PERSON = [ID, [0, 2 ** 20 - 1], SPOT, SPOT, SPOT, [-1800, 1800], [-900, 900], PACE, PACE, PACE, ARM, [0, 100], COUNT, SCORE, SCORE, COUNT, [-1, BOT_NAMES.length - 1], [0, MONEY.most], [0, 807], SCORE, SCORE, [0, 1e6], SCORE, [0, 999], [0, 999], [0, 2 ** (SPARK + 1) - 1]] as const, ECHO = [ID, [0, 1e12], [0, 60000]] as const, HIT = [COUNT, ID, ID, ARM, [0, GROUPS.length - 1], [0, 1000], WAY, WAY, WAY, [0, 15]] as const, FALL = [COUNT, ID, ID, [-1, WEAPONS.length - 1], [0, 31], WAY, WAY, WAY, ID] as const, LAID = [ID, [-1, WEAPONS.length - 1], [0, 999], [0, 999], [-20000, 20000], [-20000, 20000], SPOT, [-180, 180], ID] as const, TOSS = [COUNT, ID, ARM, [0, 6000], SPOT, SPOT, SPOT, PACE, PACE, PACE] as const, SAID = [COUNT, ID, [0, MARKS + BEACONS.length - 1], [0, 2], [0, 9], [-20000, 20000], [-20000, 20000], SPOT] as const, VERDICT = [[0, 31], [0, 6000], [-2, 2 ** 31], [0, MODES.length - 1], [0, 9], [0, 3], [1, 999], SCORE, SCORE, [0, MAP_IDS.length - 1]] as const, SIEGE = [[0, STAGES.length - 1], [0, 20000], SCORE, COUNT, SCORE, SCORE, [0, 11], COUNT, [0, 2], [0, CAUSES.length], ID, SPOT, SPOT, SPOT, [-1800, 1800], [0, MONEY.lossMost], [0, MONEY.lossMost], [0, MONEY.most], [0, MONEY.most], [0, FEATS.length], ID, [0, 99], [0, 35], [0, 9], [0, 9], [0, 2], [0, 6000]] as const;
const list = <T>(x: unknown, most: number, read: (v: unknown) => T | null): T[] => (Array.isArray(x) ? x.slice(-most).map(read).filter((v): v is T => v !== null) : []), way = (a: number[], i: number): V3 => v3(a[i]! / 100, a[i + 1]! / 100, a[i + 2]! / 100);

const person = (x: unknown): Person | null => {
  const a = ints(x, PERSON); if (!a) return null; const [id, f, px, py, pz, yaw, pitch, vx, vy, vz, w, hp, uses, kills, deaths, life, bot, money, gear, assists, stars, dealt, heads, mag, reserve, pack] = a as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number], on = (b: number): boolean => (f & b) !== 0;
  return { id, team: Math.min(2, (f >> 13) & 3), look: on(32) ? 'def' : 'att', pos: v3(px / 10, py / 10, pz / 10), vel: v3(vx, vy, vz), yaw: yaw / 10, pitch: pitch / 10, duck: ((f >> 9) & 15) / 15, ground: on(1), ladder: on(2), down: on(4), safe: on(8), reload: RELOADS[(f >> 7) & 3] ?? 'no', weapon: WEAPONS[w]!.id, hp, uses, stab: on(64), zoom: (f >> 18) & 3, mag, reserve, kills, heads, deaths, life, bot, works: on(16), sheds: on(32768), wish: on(65536), asks: on(131072), money, armor: gear >> 3, helmet: (gear & 1) !== 0, tools: (gear & 2) !== 0, ready: (gear & 4) !== 0, assists, stars, dealt, pack: unpacked(pack) };
};
const hit = (x: unknown): Hit | null => { const a = ints(x, HIT); return a && { n: a[0]!, who: a[1]!, by: a[2]!, w: WEAPONS[a[3]!]!.id, group: GROUPS[a[4]!]!, damage: a[5]!, dir: way(a, 6), how: a[9]! }; };
const fall = (x: unknown): Fall | null => { const a = ints(x, FALL); return a && { n: a[0]!, who: a[1]!, by: a[2]!, w: WEAPONS[a[3]!]?.id ?? null, head: (a[4]! & 1) !== 0, dir: way(a, 5), how: a[4]! >> 1, aid: a[8]! }; };
const laid = (x: unknown): Laid | null => { const a = ints(x, LAID), w = a && WEAPONS[a[1]!]; return a && (a[1]! < 0 || (w && w.slot !== 3 && w.slot !== 5)) ? { id: a[0]!, w: w?.id ?? null, mag: w ? Math.min(a[2]!, w.grenade ? 1 : w.mag) : 0, reserve: w ? Math.min(a[3]!, w.reserve) : 0, p: v3(a[4]!, a[5]!, a[6]! / 10), yaw: a[7]!, by: a[8]! } : null; };
const toss = (x: unknown): Toss | null => { const a = ints(x, TOSS), w = a && WEAPONS[a[2]!]!; return w?.grenade ? { n: a![0]!, by: a![1]!, w: w.id, age: a![3]! / 100, pos: v3(a![4]! / 10, a![5]! / 10, a![6]! / 10), vel: v3(a![7]!, a![8]!, a![9]!) } : null; };
const said = (x: unknown): Said | null => { const a = ints(x, SAID); if (!a) return null; const what = CALLS[a[2]!] ?? null, mark = BEACONS[a[2]! - MARKS] ?? null; return what || mark ? { n: a[0]!, by: a[1]!, what, mark, alone: !!mark && a[4] === 1, site: SITES[a[3]!] ?? null, many: mark ? 0 : a[4]!, p: v3(a[5]!, a[6]!, a[7]! / 10) } : null; };
const line = (x: unknown): Line | null => { const a = ints(x, [COUNT, [0, 3]]), text = a && typeof (x as unknown[])[2] === 'string' ? worded(((x as unknown[])[2] as string).slice(0, 400)) : ''; return a && text ? { n: a[0]!, text, all: (a[1]! & 1) !== 0, down: (a[1]! & 2) !== 0 } : null; };
const echo = (x: unknown): Echo | null => { const a = ints(x, ECHO); return a && { to: a[0]!, t: a[1]! / 1000, held: a[2]! / 1000 }; };
const verdict = (x: unknown): Verdict | null => { const a = ints(x, VERDICT), k = a ? a[0]! >> 3 : 0, kind = KINDS[k]; return !a || !kind || (k && MODES[a[3]!] !== 'bomb') ? null : { map: MAP_IDS[a[9]!]!, over: (a[0]! & 1) !== 0, left: a[1]! / 100, winner: a[2]!, rules: { mode: MODES[a[3]!]!, bots: a[4]!, level: a[5]!, goal: a[6]!, ...((a[0]! & 2) !== 0 && { friendly: true }), ...((a[0]! & 4) !== 0 && { warm: true }), ...(kind !== 'match' && { kind }) }, past: [a[7]!, a[8]!] }; };
const rounds = (x: unknown): Past[] => (typeof x === 'string' && /^[0-7]{0,60}$/.test(x) ? [...x].map((d) => ({ side: (+d >> 2) + 1, cause: CAUSES[+d & 3]! })) : []);
const siege = (x: unknown, e: unknown): SiegeState | null => { const a = ints(x, SIEGE); return a && { stage: STAGES[a[0]!]!, left: a[1]! / 100, round: a[2]!, match: a[3]!, wins: [a[4]!, a[5]!], set: (a[6]! & 1) !== 0, lonely: (a[6]! & 2) !== 0, site: SITES[a[6]! >> 2] ?? null, turns: a[7]!, winner: a[8]!, cause: CAUSES[a[9]! - 1] ?? null, by: a[10]!, p: v3(a[11]! / 10, a[12]! / 10, a[13]! / 10), yaw: a[14]! / 10, losses: [a[15]!, a[16]!], pays: [a[17]!, a[18]!], best: a[19] ? { feat: FEATS[a[19]! - 1]!, who: a[20]!, n: a[21]! } : null, plans: [PLANS[Math.floor(a[22]! / 6) - 1] ?? null, PLANS[(a[22]! % 6) - 1] ?? null], rests: [a[23]!, a[24]!], rest: a[25] ? { side: a[25]!, left: a[26]! / 100 } : null, past: rounds(e) }; };

/** Reads what another page has sent; nothing when it is not a message of this game. */
export function unpack(x: unknown): News | null {
  if (!x || typeof x !== 'object') return null; const o = x as Record<string, unknown>, t = int(o.t, 0, 1e12), me = int(o.i, ...ID); if (o.v !== VERSION || t === null || me === null || !Array.isArray(o.f)) return null;
  return { t: t / 1000, me, name: typeof o.n === 'string' ? tidy(o.n.slice(0, 200)) : '', side: int(o.c, 0, 2) ?? 0, term: int(o.k, 0, 1e6) ?? 0, round: int(o.r, 0, 1e6) ?? 0, people: list(o.f, PEOPLE, person), hits: list(o.h, HITS, hit), falls: list(o.d, FALLS, fall), throws: list(o.w, THROWS, toss), said: list(o.o, WORDS, said), lines: list(o.m, LINES, line), laid: list(o.l, THINGS, laid), taken: list(o.u, THINGS, (v) => int(v, ...ID)), glass: int(o.g, 0, 2 ** 31 - 1) ?? 0, echoes: list(o.y, PEOPLE, echo), keeper: verdict(o.q), siege: siege(o.s, o.e) };
}
