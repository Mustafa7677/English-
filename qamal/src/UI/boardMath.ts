/** The table of a match with the bomb, lines about falls, whom one watches: worked out apart from the page so that it can be tested. */
import { foes, type Fighter } from '../Game/fighter.ts';
import { lastOf, partOf } from '../Game/format.ts';
import type { Match } from '../Game/match.ts';
import { placeAt } from '../Game/places.ts';
import { HOW, type Call, type GameEvent, type Word } from '../Game/session.ts';
import { ATTACK, DEFEND, type Past } from '../Game/siege.ts';
import type { Kind } from '../Game/terms.ts';
import { inHand } from '../Weapons/arms.ts';
import type { MapData } from '../Maps/types.ts';
import type { SignName } from './signs.ts';
import { bestOf } from './stallMath.ts';
import { say, type TextKey } from './text.ts';

export interface Entry { id: number; name: string; me: boolean; bot: boolean; up: boolean; /** Null for the other side, which keeps it for itself. */ money: number | null; kills: number; assists: number; deaths: number; /** Share of the falls that a hit on the head has brought about, percent; null before the first fall. */ heads: number | null; /** Health taken from enemies in one round. */ dealt: number; stars: number; /** Milliseconds to their page and back; null for bots and for the player. */ ping: number | null; bomb: boolean; tools: boolean; /** The best gun of somebody of the own side who stands. */ gun: string | null }
export interface Table { team: number; wins: number; list: Entry[] }
/** A round in the row of all rounds, played or still to come. `turn`: another half begins with it. */
export interface Cell { past: Past | null; turn: boolean }
/** Defenders above, attackers below. */
export interface Board { tables: [Table, Table]; cells: Cell[] }
/** Columns that are there only at times: how far away the pages of friends are. */
export const columnsOf = (b: Board): { ping: boolean } => ({ ping: b.tables.some((t) => t.list.some((e) => e.ping !== null)) });
/** More rounds than this do not fit into a row. */
const ROW = 30;
/** The two halves and the overtimes so far; of very long matches the oldest halves are left out. */
function cellsOf(past: readonly Past[], round: number, goal: number, kind: Kind): Cell[] {
  const first = (n: number): boolean => partOf(n, goal, kind).first === n, end = lastOf(round, goal, kind); let from = 0; while (end - from > ROW) from = partOf(from + 1, goal, kind).last; return Array.from({ length: end - from }, (_, i) => ({ past: past[from + i] ?? null, turn: i > 0 && first(from + i + 1) }));
}
export function boardOf(m: Match): Board | null {
  const s = m.siege; if (!s) return null; const rounds = Math.max(1, s.stage === 'ready' ? s.round - 1 : s.round), all = m.table;
  const table = (team: number): Table => { const own = team === m.me.team; return { team, wins: s.wins[team - 1]!, list: all.filter((f) => f.team === team).map((f) => ({ id: f.id, name: f.name, me: f === m.me, bot: f.kind === 'bot', up: f.dead <= 0, money: own ? f.money : null, kills: f.kills, assists: f.assists, deaths: f.deaths, heads: f.kills > 0 ? Math.min(100, Math.round((f.heads / f.kills) * 100)) : null, dealt: Math.round(f.dealt / rounds), stars: f.stars, ping: m.ping(f), bomb: own && s.bomb.by === f, tools: own && f.tools, gun: own && f.dead <= 0 ? bestOf(m, f) : null })) }; };
  return { tables: [table(DEFEND), table(ATTACK)], cells: cellsOf(s.past, s.stage === 'half' ? s.round + 1 : s.round, m.rules.goal, s.kind) };
}

/** Somebody in a line about a fall. */
export interface Named { name: string; team: number; me: boolean }
/** `before`: signs before the one who did it, `signs`: after the weapon. Without a weapon it was the height. */
export interface FallLine { by: Named | null; aid: Named | null; w: string | null; before: SignName[]; signs: SignName[]; who: Named; /** The player has done it, or has fallen. */ tone: 'did' | 'fell' | '' }
/** `brief`: where there is little room, who has helped is named only when it was the player. */
export function fallOf(e: Extract<GameEvent, { type: 'kill' }>, me: Fighter, brief = false): FallLine {
  const named = (f: Fighter | null): Named | null => f && { name: f.name, team: f.team, me: f === me }, by = e.by === e.who ? null : e.by;
  return { by: named(by), aid: named(brief && e.aid !== me ? null : e.aid), w: e.w?.id ?? null, before: e.how & HOW.BLIND ? ['blind'] : [], signs: [...(e.how & HOW.BARE ? ['bare' as const] : []), ...(e.how & HOW.SMOKE ? ['smoke' as const] : []), ...(e.how & HOW.WALL ? ['wall' as const] : []), ...(e.head ? ['head' as const] : [])], who: named(e.who)!, tone: e.who === me ? 'fell' : by === me || e.aid === me ? 'did' : '' };
}
/** Health that the player has taken from somebody and with how many hits, and the other way round. */
export interface Sums { given: number; hits: number; taken: number; blows: number }
const sumsOf = (me: Fighter, o: Fighter): Sums => { const g = o.harmed.get(me.id), t = me.harmed.get(o.id); return { given: Math.round(g?.lost ?? 0), hits: g?.hits ?? 0, taken: Math.round(t?.lost ?? 0), blows: t?.hits ?? 0 }; };
/** What passed between the player and whoever has brought them down, and what health the other has left. */
export const reportOf = (me: Fighter, by: Fighter): Sums & { left: number } => ({ ...sumsOf(me, by), left: Math.max(0, Math.ceil(by.hp)) });
/** Somebody of the other side with whom there was something in this round. */
export interface Toll extends Sums { id: number; name: string; team: number }
/** More of them do not fit on the screen, and there are no more. */
const TOLLS = 5;
/** What passed between the player and everybody of the other side, most harmed first. */
export const tollOf = (m: Match): Toll[] => m.people.filter((f) => foes(m.me, f)).map((f) => ({ id: f.id, name: f.name, team: f.team, ...sumsOf(m.me, f) })).filter((t) => t.hits || t.blows).sort((a, b) => b.given - a.given || b.taken - a.taken).slice(0, TOLLS);
/** All of it in one line, null when there was nothing. */
export const sumOf = (l: readonly Toll[]): { given: number; taken: number } | null => (l.length ? { given: l.reduce((n, t) => n + t.given, 0), taken: l.reduce((n, t) => n + t.taken, 0) } : null);
/** What stands beside the name of whoever one watches; their health and their rounds are where the own ones were. */
export const whomOf = (f: Fighter): { id: number; name: string; team: number; money: number; w: string } => ({ id: f.id, name: f.name, team: f.team, money: f.money, w: inHand(f.arms).w.id });

const CALLS: Readonly<Record<Call, TextKey>> = { spread: 'callSpread', rush: 'callRush', storm: 'callStorm', split: 'callSplit', feint: 'callFeint', go: 'callGo', turn: 'callTurn', seen: 'callSeen', bomb: 'callBomb', save: 'callSave', to: 'callTo', follow: 'callFollow', stay: 'callStay', help: 'callHelp', foe: 'callFoe', here: 'callHere', eco: 'callEco', buy: 'callBuy', force: 'callForce', gun: 'callGun', take: 'callTake', thanks: 'callThanks', welcome: 'callWelcome', yes: 'callYes', busy: 'callBusy', poor: 'callPoor' };
const COUNTS: readonly (TextKey | null)[] = [null, 'count1', 'count2', 'count3', 'count4', 'count5'];
/** With these one wants to know where that is. */
const PLACED: readonly Call[] = ['foe', 'here', 'help', 'stay'];
/** What people call out to their own side; {0} is the letter of a site. */
export const radioOf = (c: Call): TextKey => CALLS[c];
/** All that somebody has said: how many of the others there are, and where when that place has a name. */
export function lineOf(w: Word, map: MapData): string { const n = w.what === 'seen' ? COUNTS[w.n] : null, line = n ? say('callCount', w.site ?? '', say(n)) : say(CALLS[w.what], w.site ?? ''), at = PLACED.includes(w.what) ? placeAt(map, w.p) : null; return at ? say('callWhere', line, say(at)) : line; }
