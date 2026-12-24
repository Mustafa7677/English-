/**
 * How a bot uses its grenades. When it knows about where somebody is, it now and then thinks one through: it stands still,
 * tries throws in its mind, one in every tick, takes the grenade in hand and throws it that way. Then it waits for the bang.
 */
import { DT, LOB } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import type { Hand } from '../Game/aim.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Command } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, clamp, DEG, dist, len2D, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { inHand, KIND, usable } from '../Weapons/arms.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import { foresee, launchOf } from '../Weapons/lob.ts';
import type { Skill } from './brain.ts';
import type { Task } from './plan.ts';
import { kindOf, type Kind } from './throws.ts';

/** Throws that are tried in turn: strength, degrees downward, degrees beside the straight way. These have reached hidden places most often in the towns. */
const TRIES: readonly (readonly [number, number, number])[] = [[1, -3, 0], [1, 3, -7], [1, -3, 14], [1, -21, 14], [1, 15, -24], [1, -33, 0], [0.5, -3, 24], [1, 3, 7], [1, -3, -14], [1, -39, -7], [1, 3, -24], [1, -9, 14], [0.5, -39, 0], [1, -27, 7], [1, -45, -7], [1, 15, 14], [1, -57, 0], [0.5, -57, 0], [1, -69, 0], [1, -69, 7]];
/** Nearest and farthest place worth a grenade, HU. */
const NEAR = 380, FAR = 1300;
/** Seconds after which it gives up. */
const LONG = 6;
/** How gladly each kind is taken, and how far from the place it may go off, HU. */
const KINDS: Readonly<Record<Kind, readonly [number, number]>> = { blast: [5, 200], flash: [4, 420], smoke: [1.2, 130], fire: [4, 140] };
/** So near to somebody of the own side nothing is thrown that hurts, HU, if it could hurt them. */
const SPARED: Readonly<Partial<Record<Kind, number>>> = { blast: 340, fire: 230 };
/** Small changes of a throw that has been rehearsed from about here, degrees; it is good when it ends so near to where it should, HU, and is not made when it ends farther away than the last number. */
const MEND: readonly (readonly [number, number])[] = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2], [2.4, 0], [-2.4, 0], [0, 2.6], [0, -2.6], [2, 2], [-2, -2]], GOOD = 45, BAD = 170;

interface Plan { w: WeaponDef; kind: Kind; /** A throw that is known already. */ task: Task | null; to: V3; at: number; tried: number; /** Which side is left. */ side: number; /** Distance of the best throw so far. */ best: number; yaw: number; pitch: number; power: number; /** It is known how. */ sure: boolean; /** It is out of the hand since then. */ out: number }

export class Lobber {
  private f: Fighter; private m: Match; private rng: Rng; private plan: Plan | null = null; private next = 0;
  constructor(f: Fighter, m: Match, rng: Rng) { this.f = f; this.m = m; this.rng = rng; }
  /** A new life begins. */
  rest(t: number): void { this.plan = null; this.next = t + this.rng.range(0, 1.5); }
  /** Something else matters more. */
  drop(): void { this.plan = null; }
  private begin(w: WeaponDef, kind: Kind, to: V3, t: number, task: Task | null = null): void { this.plan = { w, kind, task, to: { ...to }, at: t, tried: 0, side: this.rng.sign(), best: Infinity, yaw: 0, pitch: 0, power: 1, sure: false, out: -1 }; }
  /** Makes a throw that has been rehearsed from where it stands. */
  ask(k: Task, t: number): void { if (this.plan) return; const i = this.f.arms.items.find((x) => usable(x) && kindOf(x.w) === k.line.kind); if (!i) { k.state = 'done'; return; } this.begin(i.w, k.line.kind, k.line.to, t, k); }
  /** Something should go to a place now, the first of these kinds that it has. */
  aim(p: V3, kinds: readonly Kind[], t: number): void { if (this.plan) return; for (const k of kinds) { const i = this.f.arms.items.find((x) => usable(x) && kindOf(x.w) === k); if (i) { this.begin(i.w, k, p, t); return; } } }
  /** Somebody must be there. */
  consider(p: V3, s: Skill, t: number): void {
    if (this.plan || t < this.next) return; const d = dist(p, this.f.player.pos); if (d < NEAR || d > FAR) return; if (!this.rng.chance(s.nade)) { this.next = t + this.rng.range(2, 5); return; }
    const mate = this.m.rules.friendly ? Math.min(...this.m.all.map((o) => (o !== this.f && o.team === this.f.team && o.dead <= 0 ? dist(o.player.pos, p) : Infinity))) : Infinity, have = this.f.arms.items.flatMap((i) => { const kind = usable(i) ? kindOf(i.w) : null; return kind && mate > (SPARED[kind] ?? 0) ? [{ w: i.w, kind }] : []; }); let k = this.rng.range(0, have.reduce((n, i) => n + KINDS[i.kind][0], 0)); const i = have.find((x) => (k -= KINDS[x.kind][0]) <= 0) ?? have[0]; if (!i) { this.next = t + 4; return; } this.begin(i.w, i.kind, p, t);
  }
  /** Works the keys while a grenade is thought of, thrown or on its way. False when there is none. */
  step(c: Command, s: Skill, hand: Hand, t: number): boolean {
    const p = this.plan, a = this.f.arms; if (!p) return false; if (p.out >= 0) return this.wait(p, c, s, hand, t); if (t - p.at > LONG) { if (p.task) p.task.state = 'done'; this.plan = null; return false; } if (len2D(this.f.player.vel) > 25) return true;
    if (!p.sure) { this.think(p, s); return this.plan !== null; } const mine = inHand(a).w === p.w; if (!mine) { if (a.phase !== 'throw') c.select = KIND + p.w.n; } this.turn(c, p.yaw, p.pitch, s, hand); if (!mine) return true; const keys = p.power < 1 ? B.FIRE | B.ALT : B.FIRE;
    if (a.phase === 'ready' || a.phase === 'pin' || (a.phase === 'held' && Math.hypot(angleDelta(c.yaw, p.yaw), c.pitch - p.pitch) > 1.2)) c.buttons |= keys; else if (a.phase === 'throw' && a.loaded) { p.out = t; if (p.task) p.task.state = 'done'; this.next = t + this.rng.range(7, 16); } return true;
  }
  /** One throw in the mind. The best that is near enough is taken once all have been tried, a very good one at once. */
  private think(p: Plan, s: Skill): void {
    const e = eyePos(this.f.player), g = p.w.grenade!, w = this.m.world, rest = g.trigger === 'rest', ends = (yaw: number, pitch: number, power: number): V3 => foresee(launchOf(w, e, yaw, pitch, power, v3()), w, rest ? LOB.patience : g.fuse, g.trigger).pos;
    if (p.task) { const l = p.task.line, [a, b] = MEND[p.tried++]!, d = dist(ends(l.yaw + a, l.pitch + b, l.power), l.to); if (d < p.best) { p.best = d; p.yaw = l.yaw + a; p.pitch = l.pitch + b; p.power = l.power; } if (p.best > GOOD && p.tried < MEND.length) return; if (p.best > BAD) { p.task.state = 'done'; this.plan = null; return; } p.sure = true; const err = s.miss * 0.1; p.yaw += this.rng.gauss() * err; p.pitch = clamp(p.pitch + this.rng.gauss() * err, -80, 80); return; }
    const [power, pitch, off] = TRIES[p.tried++]!, yaw = Math.atan2(p.to.y - e.y, p.to.x - e.x) / DEG + off * p.side, most = KINDS[p.kind][1], at = ends(yaw, pitch, power), d = dist(at, v3(p.to.x, p.to.y, p.to.z + (rest ? 0 : 36)));
    if (d < p.best && d < most && (rest || w.visible(v3(at.x, at.y, at.z + 4), v3(p.to.x, p.to.y, p.to.z + 44))) && (!p.w.damage || dist(at, e) > g.radius * 0.8)) { p.best = d; p.yaw = yaw; p.pitch = pitch; p.power = power; }
    if (p.best > most * 0.4 && p.tried < TRIES.length) return; if (p.best === Infinity) { this.plan = null; return; } p.sure = true; const err = s.miss * 0.5; p.yaw += this.rng.gauss() * err; p.pitch = clamp(p.pitch + this.rng.gauss() * err, -80, 80);
  }
  /** Until it goes off: eyes on the place, or away from a flash. */
  private wait(p: Plan, c: Command, s: Skill, hand: Hand, t: number): boolean {
    const g = p.w.grenade!; if (g.trigger !== 'time' || t - p.out > g.fuse + 0.05) { this.plan = null; return false; } this.turn(c, p.w.damage ? p.yaw : p.yaw + 150, 0, s, hand); return true;
  }
  private turn(c: Command, yaw: number, pitch: number, s: Skill, hand: Hand): void { const [y, x] = hand.step(c.yaw, c.pitch, yaw, pitch, Math.max(9, s.snap), Math.max(260, s.turn), DT, [0, 0], 1); c.yaw += y; c.pitch = clamp(c.pitch + x, -88, 88); }
}
