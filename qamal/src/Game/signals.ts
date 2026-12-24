/** What people of one side point at for the others, and how often somebody may say something. */
import { DT } from '../Config/index.ts';
import { MASK } from '../Physics/surfaces.ts';
import { angleDelta, DEG, dist, forwardVec, ma, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { chestOf, headOf, towards } from './aim.ts';
import { foes, type Fighter } from './fighter.ts';
import type { Match } from './match.ts';

/** A place, an enemy who stands there, the bomb, or a gun on the ground. */
export const BEACONS = ['place', 'foe', 'bomb', 'gun'] as const;
export type BeaconKind = (typeof BEACONS)[number];
export interface Beacon { readonly who: Fighter; readonly kind: BeaconKind; readonly p: V3; /** Seconds for which it is still to be seen. */ left: number }

/** Seconds for which a place is pointed out; an enemy does not stay there for long. */
export const SHOWN: Readonly<Record<BeaconKind, number>> = { place: 8, foe: 5, bomb: 8, gun: 8 };
/** Somebody points again after so many seconds. */
const POINT = 0.5;
/** Seconds between two things that somebody says, and how many of them there may be in such a time. */
const PAUSE = 0.6, MANY = 4, WHILE = 8;
/** Eyes reach so far, HU; a place that is only guessed is no farther away than this. */
const FAR = 6000, GUESS = 2600;
/** So many degrees beside the middle of the view an enemy or a thing is still meant; whoever says that there is one means it from farther away. */
const OFF = 3, WIDE = 28;
/** A thing lies where the view meets the ground, or so near to that place, HU. */
const BESIDE = 44;

/** The enemy whom somebody has in view next to the middle of it. */
export function aimedAt(m: Match, f: Fighter, off: number): Fighter | null {
  const e = eyePos(f.player); let best: Fighter | null = null, least = off; for (const o of m.all) {
    if (o.dead > 0 || !foes(f, o)) continue; const p = o.player.pos, a = towards(e, p.x, p.y, p.z + chestOf(o)), d = Math.max(0, Math.hypot(angleDelta(f.yaw, a.yaw) * Math.cos(f.pitch * DEG), a.pitch - f.pitch) - Math.atan2(20, a.d) / DEG);
    if (d < least && (m.air.sees(e, v3(p.x, p.y, p.z + chestOf(o))) || m.air.sees(e, v3(p.x, p.y, p.z + headOf(o))))) { least = d; best = o; }
  } return best;
}

export class Signals {
  /** One for everybody who has pointed at something. */ list: Beacon[] = [];
  private m: Match; private spoken = new Map<Fighter, number[]>(); private pointed = new Map<Fighter, number>();
  constructor(m: Match) { this.m = m; }
  clear(): void { this.list = []; this.spoken.clear(); this.pointed.clear(); }
  tick(): void { if (!this.list.length) return; for (const b of this.list) b.left -= DT; this.list = this.list.filter((b) => b.left > 0); }

  /** May somebody say something now? If they may, it counts. */
  speak(f: Fighter): boolean { const t = this.m.time, l = (this.spoken.get(f) ?? []).filter((x) => t - x < WHILE && x <= t); if (l.length >= MANY || t - (l.at(-1) ?? -99) < PAUSE) return false; l.push(t); this.spoken.set(f, l); return true; }
  /** Somebody points at what they look at; `want`: they say what it is. */
  point(f: Fighter, want: BeaconKind | null = null): Beacon | null {
    const t = this.m.time, was = this.pointed.get(f); if (!want && was !== undefined && t >= was && t - was < POINT) return null; const q = this.look(f, want); if (!q) return null; this.pointed.set(f, t); return this.put(f, q.kind, q.p);
  }
  put(who: Fighter, kind: BeaconKind, p: V3): Beacon { const b: Beacon = { who, kind, p: { ...p }, left: SHOWN[kind] }; this.list = [...this.list.filter((x) => x.who !== who), b]; return b; }
  of(f: Fighter): Beacon | null { return this.list.find((b) => b.who === f) ?? null; }

  private look(f: Fighter, want: BeaconKind | null): { kind: BeaconKind; p: V3 } | null {
    const { m } = this, e = eyePos(f.player), hit = m.world.ray(e, ma(e, forwardVec(f.pitch, f.yaw), FAR), MASK.SIGHT), at = hit.hit ? ma(hit.end, hit.normal, 2) : null, off = want ? WIDE : OFF, s = m.siege, b = s && !s.done && s.stage !== 'warm' ? s.bomb : null;
    const o = want === 'place' || want === 'gun' ? null : aimedAt(m, f, off), body = o && v3(o.player.pos.x, o.player.pos.y, o.player.pos.z + chestOf(o)); if (body && want !== 'bomb') return { kind: 'foe', p: body }; if (body && b?.by === o) return { kind: 'bomb', p: body };
    /** Does something small lie in view there? */ const seen = (p: V3): boolean => { const q = v3(p.x, p.y, p.z + 6), a = towards(e, q.x, q.y, q.z); return ((at !== null && dist(at, p) < BESIDE) || Math.hypot(angleDelta(f.yaw, a.yaw) * Math.cos(f.pitch * DEG), a.pitch - f.pitch) < off) && m.air.sees(e, q); };
    if (want !== 'foe' && b && !b.by && seen(b.p)) return { kind: 'bomb', p: { ...b.p } }; if (!want) { const g = m.loot.things.filter((t) => t.w && t.w.slot <= 2 && seen(t.p)).sort((x, y) => dist(x.p, at ?? e) - dist(y.p, at ?? e))[0]; if (g) return { kind: 'gun', p: { ...g.p } }; }
    if (at && (!want || dist(e, at) < GUESS)) return { kind: want ?? 'place', p: at }; return want ? { kind: want, p: { ...f.player.pos } } : null;
  }
}
