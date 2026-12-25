/** What the display tells about a round with the bomb, worked out apart from the page so that it can be tested. */
import { BOMB } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Left } from '../Game/roll.ts';
import { partOf } from '../Game/format.ts';
import { ATTACK, DEFEND, startOf, type Siege, type SiteId, type Stage } from '../Game/siege.ts';
import type { Site } from '../Maps/types.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import type { Mark } from './radar.ts';
import type { TextKey } from './text.ts';

/** Signs over a site and over the bomb hang so high above the ground, HU. */
const HIGH = 72, LOW = 26;
/** Whoever stands so close to the bomb, HU, sees it without a sign. */
const NEAR = 130;
type Field = Pick<Match, 'me' | 'all' | 'people'>;

/** Time as on a clock; a second that has begun counts whole. */
export const clock = (sec: number): string => { const n = Math.max(0, Math.ceil(sec - 1e-3)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
/** Somebody on the plate. Health, bomb and tools are known of the own side only. */
export interface Tag { id: number; name: string; me: boolean; up: boolean; hp: number | null; bomb: boolean; tools: boolean }
/** A side on the plate: people on their feet and rounds won. */
export interface Half { team: number; wins: number; up: number; tags: Tag[] }
/** `site`: where the bomb ticks; `short`: the last seconds; `word`, `of`: what stands below the clock; `calm`: nobody fights for the round yet, or any more for this half. Defenders stand on the left, attackers on the right. */
export interface Plate { round: number; stage: Stage; time: string; short: boolean; site: SiteId | null; word: TextKey; of: string | number; calm: boolean; halves: [Half, Half] }
/** Seconds that count as the last ones. */
const LAST = 10;
export function plateOf(m: Field, s: Siege, digits = true): Plate {
  const half = (team: number): Half => { const own = team === m.me.team, l = m.all.filter((f) => f.team === team).sort((a, b) => Number(b === m.me) - Number(a === m.me) || a.id - b.id); return { team, wins: s.wins[team - 1]!, up: l.filter((f) => f.dead <= 0).length, tags: l.map((f) => ({ id: f.id, name: f.name, me: f === m.me, up: f.dead <= 0, hp: own ? Math.ceil(f.hp) : null, bomb: own && s.bomb.by === f, tools: own && f.tools })) }; };
  const site = s.stage === 'ticking' ? s.bomb.site : null, warm = s.stage === 'warm', { rest } = s;
  return { round: s.round, stage: s.stage, time: site && !digits ? '' : clock(rest ? rest.left : s.left), word: site ? 'bombAt' : warm ? 'warmUp' : rest ? 'timeout' : 'round', of: site ?? (warm || rest ? '' : s.round), calm: warm || s.still, short: (s.stage === 'hunt' || (s.stage === 'ticking' && digits)) && s.left <= LAST, site, halves: [half(DEFEND), half(ATTACK)] };
}

/** Seconds for which nothing covers the picture when the bomb goes off. */
export const SHOW = 1.3;
/** The occasions on which something is called out over the picture. */
export type News = 'ready' | 'planted' | 'over' | 'start' | 'rest' | 'lone';
/** `team`: the side in whose colour it stands; `n`: the number that belongs into the line; `note`: what is special about this round, or who has planted the bomb; `whose`: the name that belongs into it. */
export interface Call { head: TextKey; line: TextKey; n: number | null; site: SiteId | null; team: number; note: TextKey | null; whose: string; best: { name: string; me: boolean; feat: TextKey; n: number } | null }
const LONE = { me: 'leftMe', mate: 'leftMate', foe: 'leftFoe' } as const, FEAT = { falls: 'bestFalls', planted: 'bestPlanted', defused: 'bestDefused' } as const;
/** `changed`: the player was on the other side before; `left`: who is the last one of their side. */
export function callOf(n: News, s: Siege, m: Match, changed: boolean, left: Left = 'me'): Call {
  const { me } = m, attack = me.team === ATTACK, plain = { n: null, site: null, note: null, whose: '', best: null };
  if (n === 'ready') return { ...plain, head: attack ? (changed ? 'nowAttack' : 'youAttack') : changed ? 'nowDefend' : 'youDefend', line: attack ? (s.bomb.by === me ? 'youCarry' : 'plantTask') : 'guardTask', team: me.team, note: s.wins.some((w) => w >= s.target - 1) ? 'matchPoint' : s.fresh ? 'pistolRound' : s.part.extra && s.round === s.part.first && !s.part.turn ? 'extraTime' : s.round === s.part.last ? 'lastOfHalf' : null };
  if (n === 'start') return { ...plain, head: 'startsNow', line: attack ? 'plantTask' : 'guardTask', team: me.team }; if (n === 'rest') { const side = s.rest?.side ?? me.team, left = s.rests[side - 1] ?? 0; return { ...plain, head: side === ATTACK ? 'attRest' : 'defRest', line: left ? 'restsLeft' : 'lastRest', n: left, team: side }; }
  if (n === 'lone') { const foe = left === 'foe', side = foe ? me.team : ATTACK + DEFEND - me.team; return { ...plain, head: LONE[left], line: foe ? 'leftOurs' : 'leftRivals', n: s.standing(side), team: ATTACK + DEFEND - side }; }
  if (n === 'planted') { const f = s.deed; return { ...plain, head: 'plantedAt', line: attack ? 'keepIt' : 'defuseIt', site: s.bomb.site, team: ATTACK, note: f && (f === me ? 'youPlanted' : 'hePlanted'), whose: f?.name ?? '' }; }
  const b = s.best, f = b && m.all.find((o) => o.id === b.who); return { ...plain, head: s.winner === ATTACK ? 'attWin' : 'defWin', line: s.cause === 'fallen' ? (s.winner === ATTACK ? 'defFell' : 'attFell') : s.cause === 'time' ? 'timeUp' : s.cause === 'blown' ? 'hasBlown' : 'hasDefused', team: s.winner, best: b && f ? { name: f.name, me: f === me, feat: FEAT[b.feat], n: b.n } : null };
}

/** What stands over the table in the break before another half. `sum`: money that everybody begins with; `waits`: the player wants to go on, others have not said so yet. */
export interface Break { head: 'sidesChange' | 'extraTime'; sum: number; left: number; waits: boolean }
export function breakOf(s: Siege, m: Match): Break | null {
  if (s.stage !== 'half') return null; const next = partOf(s.round + 1, m.rules.goal, s.kind); return { head: next.turn ? 'sidesChange' : 'extraTime', sum: startOf(next, s.terms), left: Math.ceil(s.left), waits: m.me.ready && m.people.some((f) => !m.bot(f) && !f.ready) };
}

/** What the player is asked below the plate: to say that they are ready, or whether a timeout that somebody of their side wants suits them. `note`: why, with the name `who` in it; `done`: they have answered; `aside`: the table is open, so it stands beside that. */
export interface Ask { what: 'ready' | 'rest'; note: TextKey | null; who: string; done: boolean; aside: boolean }
export function askOf(s: Siege, m: Match): Ask | null {
  const { me } = m, warm = s.stage === 'warm', aside = s.stage === 'half', { waits } = s; if (m.phase === 'end' || (warm && !waits && s.left <= BOMB.prompt)) return null;
  if (warm || aside || s.rest || waits) return { what: 'ready', note: aside ? null : waits ? 'warmWait' : me.ready ? (m.takers.some((f) => f !== me && !f.ready) ? 'waitReady' : null) : warm ? 'warmTask' : null, who: '', done: me.ready, aside };
  const f = !me.asks && !me.works && s.rests[me.team - 1]! > 0 ? m.takers.find((o) => o !== me && o.team === me.team && o.asks) : null; return f ? { what: 'rest', note: 'wantsRest', who: f.name, done: false, aside } : null;
}

/** Before a round it is still on its way to its carrier, and in the warm-up there is none. The other side does not know where it is, unless it ticks or they see it lie there. */
const known = (s: Siege, me: Fighter, sees: boolean): boolean => s.bomb.set || (!s.bomb.by && s.stage !== 'ready' && s.stage !== 'warm' && (me.team === ATTACK || sees));
const middle = (q: Site): { x: number; y: number } => ({ x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 });
/** What is pointed out in the picture: the letter of a site, or the bomb. */
export interface Pointer { kind: 'site' | 'bomb'; id: string; p: V3 }
/** `eye`: the one through whose eyes the round is seen; `sees`: the bomb lies in sight. */
export function pointersOf(m: Match, s: Siege, eye: Fighter, sees: boolean): Pointer[] {
  const b = s.bomb, bomb: Pointer = { kind: 'bomb', id: b.site ?? '', p: v3(b.p.x, b.p.y, b.p.z + LOW) }, at = eye.player.pos, bombs = Math.hypot(at.x - b.p.x, at.y - b.p.y, at.z - b.p.z) > NEAR ? [bomb] : []; if (s.done) return []; if (s.stage === 'ticking') return bombs;
  const here = s.siteAt(at), sites = s.sites.filter((q) => q.id !== here).map((q): Pointer => ({ kind: 'site', id: q.id, p: v3(middle(q).x, middle(q).y, q.z0 + HIGH) })); return known(s, m.me, sees) ? [...sites, ...bombs] : sites;
}
/** Signs of a size that would cover each other move apart to the left and to the right: by how much each. */
export function apart(l: readonly { x: number; y: number }[], w: number, h: number): number[] {
  const d = l.map(() => 0); for (let round = 0; round < 12; round++) { let still = true; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i]!, b = l[j]!, gap = b.x + d[j]! - a.x - d[i]!; if (Math.abs(b.y - a.y) >= h || Math.abs(gap) >= w - 0.5) continue; const push = (w - Math.abs(gap)) / 2, way = gap < 0 ? -1 : 1; d[i]! -= way * push; d[j]! += way * push; still = false; } if (still) break; } return d;
}
/** The same for the small map. Whoever has the bomb is marked there for the own side. */
export function blipsOf(m: Match, s: Siege, eye: Fighter, sees: boolean): Mark[] {
  const b = s.bomb, sites = [...s.sites].sort((a, c) => a.id.localeCompare(c.id)).map((q): Mark => ({ ...middle(q), kind: 'site', word: q.id, ...(s.stage === 'ticking' && b.site === q.id && { hot: true }) })), f = b.by, p = f ? f.player.pos : b.p, mate = !!f && f !== eye && f.team === m.me.team;
  return !s.done && (mate || (!f && known(s, m.me, sees))) ? [...sites, { x: p.x, y: p.y, kind: 'bomb' }] : sites;
}
/** Metres, as people say them. */
export const metres = (hu: number): number => Math.round(hu * 0.0254);
