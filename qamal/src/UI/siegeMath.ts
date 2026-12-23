/** What the display tells about a round with the bomb, worked out apart from the page so that it can be tested. */
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { ATTACK, type Siege, type SiteId } from '../Game/siege.ts';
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
/** A side on the plate: people on their feet, people in all, rounds won. */
export interface Half { up: number; all: number; wins: number }
/** `site`: where the bomb ticks. */
export interface Plate { round: number; time: string; site: SiteId | null; halves: [Half, Half] }
export function plateOf(m: Field, s: Siege): Plate {
  const half = (team: number): Half => { const l = m.all.filter((f) => f.team === team); return { up: l.filter((f) => f.dead <= 0).length, all: l.length, wins: s.wins[team - 1]! }; };
  return { round: s.round, time: clock(s.left), site: s.stage === 'ticking' ? s.bomb.site : null, halves: [half(m.me.team), half(3 - m.me.team)] };
}

/** Seconds for which nothing covers the picture when the bomb goes off. */
export const SHOW = 1.3;
/** The occasions on which something is called out over the picture. */
export type News = 'ready' | 'planted' | 'over';
export interface Call { head: TextKey; line: TextKey; site: SiteId | null; tone: 'ours' | 'theirs' | '' }
/** `changed`: the player was on the other side before. */
export function callOf(n: News, s: Siege, me: Fighter, changed: boolean): Call {
  const attack = me.team === ATTACK, ours = s.winner === me.team; if (n === 'ready') return { head: attack ? (changed ? 'nowAttack' : 'youAttack') : changed ? 'nowDefend' : 'youDefend', line: attack ? (s.bomb.by === me ? 'youCarry' : 'plantTask') : 'guardTask', site: null, tone: '' };
  if (n === 'planted') return { head: 'plantedAt', line: attack ? 'keepIt' : 'defuseIt', site: s.bomb.site, tone: attack ? 'ours' : 'theirs' };
  return { head: ours ? 'roundOurs' : 'roundTheirs', line: s.cause === 'fallen' ? (ours ? 'theyFell' : 'weFell') : s.cause === 'time' ? 'timeUp' : s.cause === 'blown' ? 'hasBlown' : 'hasDefused', site: null, tone: ours ? 'ours' : 'theirs' };
}

/** Before a round it is still on its way to its carrier. The other side does not know where it is, unless it ticks or they see it lie there. */
const known = (s: Siege, me: Fighter, sees: boolean): boolean => s.bomb.set || (!s.bomb.by && s.stage !== 'ready' && (me.team === ATTACK || sees));
const middle = (q: Site): { x: number; y: number } => ({ x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 });
/** What is pointed out in the picture: the letter of a site, or the bomb. */
export interface Pointer { kind: 'site' | 'bomb'; id: string; p: V3 }
/** `eye`: the one through whose eyes the round is seen; `sees`: the bomb lies in sight. */
export function pointersOf(m: Match, s: Siege, eye: Fighter, sees: boolean): Pointer[] {
  const b = s.bomb, bomb: Pointer = { kind: 'bomb', id: b.site ?? '', p: v3(b.p.x, b.p.y, b.p.z + LOW) }, at = eye.player.pos, bombs = Math.hypot(at.x - b.p.x, at.y - b.p.y, at.z - b.p.z) > NEAR ? [bomb] : []; if (s.stage === 'over') return []; if (s.stage === 'ticking') return bombs;
  const here = s.siteAt(at), sites = m.map.sites.filter((q) => q.id !== here).map((q): Pointer => ({ kind: 'site', id: q.id, p: v3(middle(q).x, middle(q).y, q.z0 + HIGH) })); return known(s, m.me, sees) ? [...sites, ...bombs] : sites;
}
/** Signs of a size that would cover each other move apart to the left and to the right: by how much each. */
export function apart(l: readonly { x: number; y: number }[], w: number, h: number): number[] {
  const d = l.map(() => 0); for (let round = 0; round < 12; round++) { let still = true; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i]!, b = l[j]!, gap = b.x + d[j]! - a.x - d[i]!; if (Math.abs(b.y - a.y) >= h || Math.abs(gap) >= w - 0.5) continue; const push = (w - Math.abs(gap)) / 2, way = gap < 0 ? -1 : 1; d[i]! -= way * push; d[j]! += way * push; still = false; } if (still) break; } return d;
}
/** The same for the small map. Whoever has the bomb is marked there for the own side. */
export function blipsOf(m: Match, s: Siege, eye: Fighter, sees: boolean): Mark[] {
  const b = s.bomb, sites = [...m.map.sites].sort((a, c) => a.id.localeCompare(c.id)).map((q): Mark => ({ ...middle(q), kind: 'site', word: q.id, ...(s.stage === 'ticking' && b.site === q.id && { hot: true }) })), f = b.by, p = f ? f.player.pos : b.p, mate = !!f && f !== eye && f.team === m.me.team;
  return s.stage !== 'over' && (mate || (!f && known(s, m.me, sees))) ? [...sites, { x: p.x, y: p.y, kind: 'bomb' }] : sites;
}
/** Metres, as people say them. */
export const metres = (hu: number): number => Math.round(hu * 0.0254);
