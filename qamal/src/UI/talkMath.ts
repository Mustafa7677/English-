/** What people of one side can tell each other on the screen, worked out apart from the page: the phrases of the wheel and which of them a hand means, marks in the picture, enemies whom others see. */
import { foes, type Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Call } from '../Game/session.ts';
import type { SiteId } from '../Game/siege.ts';
import type { BeaconKind } from '../Game/signals.ts';
import { chestOf } from '../Game/aim.ts';
import { angleDelta, clamp, DEG, dist, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import { onScreen } from './matchMath.ts';
import type { Mark } from './radar.ts';

export interface Phrase { what: Call; site: SiteId | null }
const P = (what: Call, site: SiteId | null = null): Phrase => ({ what, site });
/** The phrases clockwise from the top. Four of them always stand at the same place; the other four are about money as long as one can buy, and about the fight later. Where there is only one site something else stands at the place of the other. */
export function phrasesOf(m: Match): Phrase[] {
  const s = m.siege; if (!m.speaks(m.me)) return []; if (!s) return [P('foe'), P('help'), P('yes'), P('stay'), P('follow'), P('thanks')]; const buys = s.stage !== 'warm' && s.sells(m.me), to = (site: SiteId): Phrase => (s.sites.some((x) => x.id === site) ? P('to', site) : P(buys ? 'stay' : 'thanks'));
  return [P(buys ? 'eco' : 'foe'), to('B'), P(buys ? 'gun' : 'help'), P('yes'), P(buys ? 'thanks' : 'stay'), P('follow'), P(buys ? 'buy' : 'here'), to('A')];
}

/** A hand that has moved less than this, in pixels or counts of a mouse, means nothing yet; it need not come back from farther than that when it goes elsewhere. */
const REST = 24, FULL = 62;
/** Which of so many places around the middle lies where the hand has gone (to the right, down); -1 for none. */
export const meant = (x: number, y: number, n: number): number => (Math.hypot(x, y) < REST ? -1 : (Math.round((Math.atan2(x, -y) / DEG / 360) * n) + n) % n);
/** How far a hand has moved since the wheel was opened. */
export class Lean {
  x = 0; y = 0;
  push(dx: number, dy: number): void { const x = this.x + dx, y = this.y + dy, k = Math.min(1, FULL / Math.max(1e-6, Math.hypot(x, y))); this.x = x * k; this.y = y * k; }
  at(n: number): number { return meant(this.x, this.y, n); }
  clear(): void { this.x = this.y = 0; }
}
/** Where a phrase stands on a circle of radius 1 (to the right, down), and which way its words go from there: to the left (-1), to the right (1), both (0). */
export function seatOf(i: number, n: number): { x: number; y: number; side: -1 | 0 | 1 } { const a = (i / n) * 360 * DEG, x = Math.sin(a), y = -Math.cos(a); return { x, y, side: Math.abs(x) < 0.05 ? 0 : x < 0 ? -1 : 1 }; }

/** What lies out of the picture is told on this oval around its middle, shares of its width and height; what is nearer to the edge than so much counts as outside. */
const OVAL = [0.4, 0.33] as const, EDGE = 0.045;
/** Where a mark stands: at its place, or at the rim on the side to which one has to turn; then `out` is the way to it, degrees clockwise from the top. */
export function pinned(c: CameraState, aspect: number, p: V3, oval: readonly [number, number] = OVAL): { x: number; y: number; d: number; out: number | null } {
  const s = onScreen(c, aspect, p), d = dist(c, p); if (s && s.x > EDGE && s.x < 1 - EDGE && s.y > EDGE && s.y < 1 - EDGE) return { x: s.x, y: s.y, d, out: null };
  // in front of one the way goes from the middle to where it would be, behind one it is told as on a map
  const a = angleDelta(Math.atan2(p.y - c.y, p.x - c.x) / DEG, c.yaw) * DEG, x = s ? (s.x - 0.5) * aspect : Math.sin(a), y = s ? s.y - 0.5 : -Math.min(0, Math.cos(a)), l = Math.max(1e-6, Math.hypot(x, y)); return { x: 0.5 + (x / l) * oval[0], y: 0.5 + (y / l) * oval[1], d, out: Math.atan2(x, -y) / DEG };
}

/** On a phone that oval is a ring around the middle, where no thumb lies: shares of the height. Upright it ends where the picture does: share of the width. */
const RING = [0.3, 0.27] as const, WIDEST = 0.4;
export const rimOf = (aspect: number): [number, number] => [Math.min(RING[0] / aspect, WIDEST), RING[1]];
/** Whether the words beside a mark stand on its other side, for the picture ends too soon after it: so much room they need, px and as a share of the width. */
const WORDS = [130, 0.12] as const;
export const turned = (x: number, w: number): boolean => (1 - x) * w < Math.max(WORDS[0], w * WORDS[1]);

/** Something to which somebody of the own side points; `w`: the gun that lies there. */
export interface Flag { id: number; kind: BeaconKind; p: V3; name: string; me: boolean; w: string | null; /** Seconds for which it is still there. */ left: number }
export const flagsOf = (m: Match): Flag[] => (m.me.team ? m.beacons.filter((b) => b.who.team === m.me.team).map((b) => ({ id: b.who.id, kind: b.kind, p: b.p, name: b.who.name, me: b.who === m.me, left: b.left, w: b.kind === 'gun' ? m.loot.things.find((t) => dist(t.p, b.p) < 8)?.w?.id ?? null : null })) : []);
/** The same for the small map. */
export const pinsOf = (l: readonly Flag[]): Mark[] => l.map((f) => ({ x: f.p.x, y: f.p.y, kind: f.kind === 'foe' ? 'alarm' : 'pin' }));

/** Half of what somebody has in view, degrees to either side and up or down; how often it is looked at, and for how long an enemy who is seen no more stays on the map, seconds. */
const SEE = [58, 38] as const, EVERY = 0.2, STAY = 0.7;
/** Enemies whom anybody of the own side sees: all of them have the same map. */
export class Spotter {
  private known = new Map<Fighter, number>(); private next = -Infinity;
  clear(): void { this.known.clear(); this.next = -Infinity; }
  frame(m: Match, t: number): Fighter[] {
    if (t >= this.next) { this.next = t + EVERY; const eyes = m.me.team ? m.all.filter((f) => f.team === m.me.team && f.dead <= 0 && f.blind <= 0) : []; for (const o of m.all) if (o.dead <= 0 && eyes.some((f) => foes(f, o) && this.sees(m, f, o))) this.known.set(o, t); }
    for (const [o, at] of this.known) if (t - at > STAY || o.dead > 0 || !m.all.includes(o)) this.known.delete(o); return [...this.known.keys()];
  }
  private sees(m: Match, f: Fighter, o: Fighter): boolean { const e = eyePos(f.player), q = o.player.pos, p = v3(q.x, q.y, q.z + chestOf(o)), l = Math.hypot(p.x - e.x, p.y - e.y), yaw = Math.atan2(p.y - e.y, p.x - e.x) / DEG, pitch = Math.atan2(e.z - p.z, l) / DEG; return Math.abs(angleDelta(f.yaw, yaw)) < SEE[0] && Math.abs(pitch - f.pitch) < SEE[1] && m.air.sees(e, p); }
}
/** Signs near the middle of the picture are fainter, so that nothing hides behind them: from this share of its height on they are whole, and no fainter than so much. */
const CLEAR = 0.2, FAINT = 0.22;
export const faint = (x: number, y: number, aspect: number): number => clamp(FAINT + (1 - FAINT) * (Math.hypot((x - 0.5) * aspect, y - 0.5) / CLEAR), FAINT, 1);
