/**
 * The mind of a bot. It knows only what a person in its place could know: whom it sees in front of it, what it hears, who
 * has hurt it, and where somebody was last. It acts through the same keys and the same turning of the view as a player.
 */
import { DT } from '../Config/index.ts';
import data from '../Config/bots.json' with { type: 'json' };
import { Rng } from '../Engine/random.ts';
import { chestOf, Hand, headOf, towards } from '../Game/aim.ts';
import { foes, type Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { placeAt } from '../Game/places.ts';
import type { Command } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, clamp, DEG, len2D, v3, type V3 } from '../Physics/vec.ts';
import { eyePos, hullHeight } from '../Player/moveState.ts';
import { inHand } from '../Weapons/arms.ts';
import { recoilAt } from '../Weapons/defs.ts';
import { Buyer } from './buyer.ts';
import { Lobber } from './lobber.ts';
import { Mission, type Order } from './mission.ts';
import { LINK, type NavArea, type PathStep } from './navmesh.ts';
import { quartersOf } from './quarters.ts';

export type Skill = (typeof data.levels)[number];
export const LEVELS: readonly Skill[] = data.levels;
/** Keys for the eight ways of walking, counter-clockwise from straight ahead. */
const WAYS = [B.FWD, B.FWD | B.LEFT, B.LEFT, B.BACK | B.LEFT, B.BACK, B.BACK | B.RIGHT, B.RIGHT, B.FWD | B.RIGHT] as const;
/** Distance at which each kind of weapon is at its best, HU. */
const REACH: Partial<Record<string, number>> = { shotgun: 170, smg: 380, rifle: 640, lmg: 700, sniper: 1100, pistol: 420, melee: 40 };
/** How often it goes just anywhere, so that no quarter stays empty. Otherwise it goes where one can hold out, or where somebody is. And how often this is a place with a name of its own, small ones as often as large ones. */
const ROAM = 0.25, NAMED = 0.5;
/** Seconds for which a clue is worth following. */
const FRESH = 9;
/** For so many seconds it does not try a place again in which it got stuck, and it goes so much farther around it, HU. */
const AVOID = 40, DETOUR = 2500;
/** With so many seconds left until a flash has worn off it sees again. */
const DAZED = 0.5;
/** Somebody of the own side who falls so near tells it where the enemy is, HU. */
const BESIDE = 950;
/** From here one can tell a thing that lies on the ground from somebody who stands there, HU. */
const PLAIN = 700;
/** Beyond this distance they look through the sight of a rifle that has one, HU. */
const SIGHT = 780;
/** It keeps so far away from fire, and goes so much farther around it, HU. */
const SINGED = 24, ROUND = 900;
/** Whoever holds a place and is no farther from it than this still waits there for the others, HU. */
const STEPPED = 130;
/** Whoever is faster than this when somebody comes into view needs longer to aim, HU per second. */
const RUNS = 150;
/** Places where somebody may stand are looked at from distances between these, HU, and no farther beside the way than so many degrees; the same one again after so many seconds. */
const PEEK = [170, 1400, 100, 5] as const;
/** Half the room that a body of the own side takes in the line of fire, HU. */
const BODY = 21;

/** How long the ways through a quarter of the town seem to somebody: everybody likes other ones, and in every life anew. */
function liking(who: number, a: NavArea): number { const k = Math.imul(Math.floor((a.x0 + a.x1) / 1000) * 73856093 ^ Math.floor((a.y0 + a.y1) / 1000) * 19349663 ^ (who + 1) * 83492791, 2654435761) >>> 0; return 1 + 1.3 * ((k >>> 8) / 0x1000000) ** 1.5; }

export class Brain {
  /** Whom it sees now. */ foe: Fighter | null = null; /** Where somebody must be: seen, heard or felt. */ clue: { p: V3; at: number; who: Fighter; sure: boolean } | null = null;
  private f: Fighter; private m: Match; private rng: Rng; private hand = new Hand(); private skill: Skill; private t = 0; private turn = 0;
  /** Since when the enemy is in view, and which part of it. */ private since = 0; private part: 'head' | 'chest' = 'chest'; private want: 'head' | 'chest' = 'chest'; private gone = 0; private err: [number, number] = [0, 0]; private noise: [number, number] = [0, 0]; private was: { yaw: number; pitch: number } | null = null; private ride: [number, number] = [0, 0];
  private way: PathStep[] = []; private step = 0; private goal: V3 | null = null; private wait = 0; private gaze: number | null = null; private glance = 0; private glanceAt = 0;
  private burst = 0; private hold = 0; private shots = 0; private strafe = 0; private strafeFor = 0; private low = false; private keys = 0; private jump = 0; private stuck = 0; private probe = { x: 0, y: 0, t: 0 }; private aside = { way: 0, t: 0 }; private pick: number; private lobber: Lobber; private mission: Mission; private buyer: Buyer; private task: Order | null = null; private told = 0; private thrown = new Set<string>();

  constructor(f: Fighter, m: Match, seed: number) { this.f = f; this.m = m; this.rng = new Rng(seed); this.skill = LEVELS[clamp(m.rules.level, 0, LEVELS.length - 1)]!; this.pick = this.rng.int(0, 1000); this.lobber = new Lobber(f, m, new Rng(seed ^ 0x2f6e2b1)); this.mission = new Mission(f, m, new Rng(seed ^ 0x51c3a97)); this.buyer = new Buyer(f, m, new Rng(seed ^ 0x3b9d1f5)); }
  /** A new life begins. */
  wake(): void { this.pick = this.rng.int(0, 1000); this.foe = null; this.clue = null; this.way = []; this.goal = null; this.wait = this.hold = this.burst = this.jump = this.stuck = this.aside.t = 0; this.hand.rest(); this.keys = 0; this.gaze = null; this.skill = LEVELS[clamp(this.m.rules.level, 0, LEVELS.length - 1)]!; this.shots = this.f.arms.shots; this.lobber.rest(this.t); this.task = null; this.thrown.clear(); this.peeked.clear(); this.shun.clear(); this.probe.t = this.t; }

  // ---------------------------------------------------------------- what it notices
  /** Somebody is heard, or a thing that sounds like them. Whoever sees it lying there knows better from then on. */
  hear(o: Fighter, reach: number, lure: { n: number; p: V3 } | null = null): void {
    const a = this.f.player.pos, b = lure?.p ?? o.player.pos, d = Math.hypot(a.x - b.x, a.y - b.y) + Math.abs(a.z - b.z) * 1.5, r = reach * this.skill.ears; if (this.foe || d > r || this.f.dead > 0) return; if (lure && this.knows(lure, o)) return; if (d > 900 && !this.rng.chance(0.12)) return;
    if (this.clue && this.clue.sure && this.t - this.clue.at < 1.5) return; const blur = d * 0.14; this.clue = { p: v3(b.x + this.rng.range(-blur, blur), b.y + this.rng.range(-blur, blur), b.z), at: this.t, who: o, sure: false }; if (d < 900) { this.wait = 0; this.mission.heard(o, this.clue.p); }
  }
  private wise = new Set<number>();
  private knows(l: { n: number; p: V3 }, o: Fighter): boolean { if (this.wise.has(l.n)) return true; const e = eyePos(this.f.player), q = v3(l.p.x, l.p.y, l.p.z + 4), t = towards(e, q.x, q.y, q.z); if (t.d > PLAIN || Math.abs(angleDelta(this.f.yaw, t.yaw)) > this.skill.view / 2 || !this.m.air.sees(e, q)) return false; this.wise.add(l.n); const c = this.clue; if (c && !c.sure && c.who === o && Math.hypot(c.p.x - q.x, c.p.y - q.y) < 200) this.clue = null; return true; }
  /** Somebody of the own side has fallen near it: that is where the enemy is. */
  grieve(o: Fighter, by: Fighter): void { const a = this.f.player.pos, b = o.player.pos, p = by.player.pos; if (this.foe || this.f.dead > 0 || Math.hypot(a.x - b.x, a.y - b.y) > BESIDE || !this.rng.chance(0.3 + 0.7 * this.skill.wits)) return; const blur = 40 + Math.hypot(p.x - b.x, p.y - b.y) * 0.05; this.clue = { p: v3(p.x + this.rng.range(-blur, blur), p.y + this.rng.range(-blur, blur), p.z), at: this.t, who: by, sure: true }; this.wait = 0; }
  /** Somebody of the own side says where an enemy is. */
  warn(o: Fighter, p: V3): void { const c = this.clue; if (this.foe || this.f.dead > 0 || (c?.sure && this.t - c.at < 1.5)) return; this.clue = { p: { ...p }, at: this.t, who: o, sure: false }; this.wait = 0; }
  /** Is it on the way to something that lies there? */
  wants(id: number): boolean { return this.mission.wants(id); }
  feel(by: Fighter): void { if (this.foe === by) return; const p = by.player.pos; this.clue = { p: v3(p.x + this.rng.range(-40, 40), p.y + this.rng.range(-40, 40), p.z), at: this.t, who: by, sure: true }; this.wait = 0; this.way = []; this.mission.report(by); }
  /** Which part of somebody is in view. */
  private seen(o: Fighter): 'head' | 'chest' | null { const e = eyePos(this.f.player), p = o.player.pos, a = this.m.air; return a.sees(e, v3(p.x, p.y, p.z + chestOf(o))) ? 'chest' : a.sees(e, v3(p.x, p.y, p.z + headOf(o))) ? 'head' : null; }
  private inView(o: Fighter): number { const e = eyePos(this.f.player), p = o.player.pos, a = towards(e, p.x, p.y, p.z + 45), off = Math.hypot(angleDelta(this.f.yaw, a.yaw), (a.pitch - this.f.pitch) * 1.4); return off > this.skill.view / 2 && a.d > 90 ? Infinity : a.d * (this.foe === o ? 0.65 : 1) + off * 5; }
  private look(): void {
    if (this.f.blind > DAZED) { if (this.foe) this.lose(false); return; } const all = this.m.all; if (this.foe) { const f = this.foe; if (f.dead > 0) this.lose(true); else if (++this.gone % 2 === 0) { const p = this.seen(f); if (p) { this.part = p; this.clue = { p: { ...f.player.pos }, at: this.t, who: f, sure: true }; if (this.t - this.told > 0.7) { this.told = this.t; this.mission.report(f); } } else this.lose(false); } }
    // one other person per tick is enough: everybody is looked at several times a second
    this.turn = (this.turn + 1) % all.length; const o = all[this.turn]!; if (o === this.foe || o.dead > 0 || !foes(this.f, o)) return; const near = this.inView(o); if (!Number.isFinite(near) || (this.foe && near > this.inView(this.foe))) return; const p = this.seen(o); if (p) this.meet(o, p);
  }
  /** It holds a place and is there, or has only stepped aside a little. */
  private get posted(): boolean { const { task } = this, p = this.f.player.pos; return !!task?.hold && Math.hypot(task.to.x - p.x, task.to.y - p.y) < STEPPED && len2D(this.f.player.vel) < 90; }
  private meet(o: Fighter, part: 'head' | 'chest'): void {
    const s = this.skill, e = eyePos(this.f.player), a = towards(e, o.player.pos.x, o.player.pos.y, o.player.pos.z + 50), off = Math.abs(angleDelta(this.f.yaw, a.yaw)), known = this.clue?.who === o && this.t - this.clue.at < 1.6, waits = off < 40 && (this.watch > 1 || this.posted), runs = !waits && len2D(this.f.player.vel) > RUNS; this.foe = o; this.part = part; this.since = this.t - (waits ? s.react * 0.7 : known ? s.react * 0.55 : 0) + (runs ? s.react * 0.7 : 0); this.gone = 0; this.was = null; this.ride = [0, 0];
    this.told = this.t; this.mission.report(o); const k = s.miss * (0.45 + Math.min(1, off / 60)) * (waits ? 0.22 : known ? 0.6 : 1) * (runs ? 2 : 1), dir = this.rng.range(0, 6.283); this.err = [Math.cos(dir) * k * this.rng.range(0.6, 1.3), Math.sin(dir) * k * 0.6]; this.want = this.rng.chance(s.head * (waits ? 2 : 1)) ? 'head' : 'chest'; /* whoever waits already looks to where a head will be */ this.burst = 0; this.hold = 0; this.low = this.rng.chance(0.12 + 0.1 * s.stop) && a.d > 420; this.strafeFor = 0;
  }
  private lose(fell: boolean): void { if (fell) { this.clue = null; this.wait = this.rng.range(0, 0.6); this.resume(); } this.foe = null; this.low = false; this.gone = 0; }

  // ---------------------------------------------------------------- one tick
  think(): Command {
    this.t += DT; const f = this.f, c: Command = { buttons: 0, pressed: 0, yaw: f.yaw, pitch: f.pitch, select: null }; if (f.dead > 0 || this.m.phase === 'end' || this.m.siege?.stage === 'half') return c; this.buyer.step(this.skill, this.t); if (this.m.siege?.stage === 'ready') { this.ready(c); return c; } this.look(); this.task = this.mission.order(); if (this.clue && this.t - this.clue.at > FRESH) this.clue = null;
    if (this.foe && !this.mission.sticks()) this.fight(c, this.foe); else if (f.blind > DAZED) this.stagger(c); else if (!this.escape(c)) { const { task } = this; if (this.clue && !task?.task) this.lobber.consider(this.clue.p, this.skill, this.t); if (task?.toss && !this.thrown.has(task.toss.key) && len2D(f.player.vel) < 400) { this.thrown.add(task.toss.key); this.lobber.aim(task.toss.p, task.toss.kinds, this.t); } if (!this.lobber.step(c, this.skill, this.hand, this.t)) this.travel(c); } this.hands(c); c.pressed = c.buttons & ~this.keys; this.keys = c.buttons; return c;
  }
  private drift = 0; private course = 0; private keep = 0;
  /** Presses the keys for walking so that it goes in a direction of the world. There are only eight ways, so it changes between two of them. */
  private go(c: Command, yaw: number): void { if (--this.keep <= 0) { const want = angleDelta(c.yaw, yaw); this.course = Math.round((want + this.drift) / 45) * 45; this.drift = clamp(this.drift + want - this.course, -30, 30); this.keep = 5; } c.buttons |= WAYS[(Math.round(this.course / 45) + 16) % 8]!; }

  /** Before a round nobody can move: it looks to where it will go. */
  private ready(c: Command): void { this.task = this.mission.order(); const p = this.f.player.pos, to = this.task?.to; if (to && this.t - this.sought > 1.5) { this.sought = this.t; const way = this.m.nav?.path(p, to); const q = way?.find((s) => Math.hypot(s.x - p.x, s.y - p.y) > 150) ?? way?.at(-1); if (q) this.gaze = Math.atan2(q.y - p.y, q.x - p.x) / DEG + this.rng.range(-14, 14); } const [y, x] = this.hand.step(c.yaw, c.pitch, this.gaze ?? c.yaw, 0, 3, 120, DT, [0, 0], 1); c.yaw += y; c.pitch = clamp(c.pitch + x, -88, 88); this.probe.t = this.t; if (inHand(this.f.arms).w.slot !== 1 && this.f.arms.phase === 'ready' && this.f.arms.items.some((i) => i.w.slot === 1)) c.select = 1; }
  /** Out of a fire, the shortest way. */
  private escape(c: Command): boolean {
    const { fires } = this.m.air, p = this.f.player.pos; if (!fires.length || !this.m.air.burns(p, SINGED + 6)) return false; this.lobber.drop(); let best: number | null = null, least = Infinity; for (let i = 0; i < 12; i++) { const yaw = i * 30; if (!this.safe(yaw)) continue; let hot = 0; for (const d of [40, 80, 120, 170, 220]) if (this.m.air.burns(v3(p.x + Math.cos(yaw * DEG) * d, p.y + Math.sin(yaw * DEG) * d, p.z), SINGED)) hot++; const k = hot * 100 + Math.abs(angleDelta(c.yaw, yaw)) * 0.2; if (k < least) { least = k; best = yaw; } } if (best === null) return false; this.way = []; this.keep = 0; this.go(c, best); return true;
  }
  /** Does it burn a little farther on in that direction? */
  private flames(yaw: number): boolean { const { fires } = this.m.air, p = this.f.player.pos; if (!fires.length) return false; return [40, 75, 110].some((d) => { const q = v3(p.x + Math.cos(yaw * DEG) * d, p.y + Math.sin(yaw * DEG) * d, p.z); return fires.some((f) => f.near(q, SINGED)); }); }
  /** Is there anything left to shoot with in the first or second place? Only with the bomb rounds are counted. */
  private full(slot: number): boolean { return this.f.arms.items.some((i) => i.w.slot === slot && (!this.m.siege || i.mag + i.reserve > 0)); }
  private readonly peeked = new Map<V3, number>(); private peekAt = 0; private peekTo = 0; private peekFor = 0; /** How far down it looks: at such a corner, at the place where somebody comes up, along its way. */ private peekTilt = 0; private tilt = 0; private slope = 0;
  /** Looks into one of the corners where somebody may stand while it goes on; one of them is tried in every tick. */
  private peek(list: readonly V3[] | undefined, course: number): number | null {
    if (this.t < this.peekFor) return this.peekTo; if (!list?.length || this.skill.wits < 0.3) return null; const q = list[this.peekAt++ % list.length]!; if (this.t - (this.peeked.get(q) ?? -99) < PEEK[3]) return null; const e = eyePos(this.f.player), a = towards(e, q.x, q.y, q.z + 55); if (a.d < PEEK[0] || a.d > PEEK[1] || Math.abs(angleDelta(course, a.yaw)) > PEEK[2] || !this.m.air.sees(e, v3(q.x, q.y, q.z + 55))) return null; this.peeked.set(q, this.t); this.peekFor = this.t + this.rng.range(0.35, 0.75); this.peekTilt = a.pitch; return (this.peekTo = a.yaw);
  }

  /** Blinded: it gives way to one side and the other until it sees again. */
  private stagger(c: Command): void { this.lobber.drop(); if ((this.strafeFor -= DT) <= 0) { this.strafeFor = this.rng.range(0.3, 0.8); this.strafe = this.rng.sign(); } const to = c.yaw + this.strafe * 115; if (this.safe(to)) this.go(c, to); else this.strafe *= -1; c.yaw += Math.sin(this.t * 2.6 + this.pick) * 0.7; c.pitch += (12 - c.pitch) * 0.05; }

  private fight(c: Command, o: Fighter): void {
    this.lobber.drop(); const f = this.f, s = this.skill, a = f.arms, g = inHand(a), w = g.w, e = eyePos(f.player), p = o.player.pos, up = this.want === 'head' || this.part === 'head' ? headOf(o) : chestOf(o), at = towards(e, p.x, p.y, p.z + up), d = at.d, saw = this.t - this.since;
    // ---- aim: the first guess is wrong and gets better, the hand trembles, recoil is held down as well as it can
    const k = Math.exp(-DT / s.settle); if (saw > s.react * 0.5) { this.err[0] *= k; this.err[1] *= k; } for (const i of [0, 1] as const) this.noise[i] += (-this.noise[i] * 2.2 + this.rng.gauss() * s.wobble * 9) * DT;
    if (this.was) { const r = [angleDelta(this.was.yaw, at.yaw) / DT, (at.pitch - this.was.pitch) / DT] as const; this.ride[0] += (r[0] - this.ride[0]) * 0.14; this.ride[1] += (r[1] - this.ride[1]) * 0.14; } this.was = { yaw: at.yaw, pitch: at.pitch };
    recoilAt(w, a.spray, R); const far = Math.min(1, 260 / d + 0.35), toYaw = at.yaw + (this.err[0] + this.noise[0]) * far - R[1] * s.recoil, toPitch = at.pitch + (this.err[1] + this.noise[1]) * far + R[0] * s.recoil;
    if (saw > s.react * 0.45) { const [y, x] = this.hand.step(c.yaw, c.pitch, toYaw, toPitch, s.snap, s.turn, DT, [this.ride[0] * s.lead, this.ride[1] * s.lead]); c.yaw += y; c.pitch = clamp(c.pitch + x, -88, 88); }
    // ---- fire: when the shot would go near enough
    const size = Math.atan((up > 55 && this.want === 'head' ? 5 : 8) / d) / DEG, off = Math.hypot(angleDelta(c.yaw + R[1], at.yaw) * Math.cos(at.pitch * DEG), at.pitch - (c.pitch - R[0])), long = w.class === 'sniper', scope = long ? d > 300 : w.zoom.length > 0 && d > SIGHT, close = w.melee ? d < w.melee.slashRange * 0.92 : !w.grenade, speed = len2D(f.player.vel), steady = w.spread.move < 2.5 || speed < w.speed * 0.36 || d < 180 || !(this.pick % 100 < s.stop * 100);
    if (a.shots !== this.shots) { this.burst += a.shots - this.shots; this.shots = a.shots; } if (this.hold > 0 && (this.hold -= DT) <= 0) this.burst = 0;
    const most = w.auto ? (d < 320 ? 14 : d < 720 ? 6 : 3) : 1; if (this.burst >= most && this.hold <= 0) this.hold = (w.auto ? (d < 320 ? 0.12 : d < 720 ? 0.28 : 0.42) : w.class === 'sniper' ? 0.05 : 0.09 + d / 6000) * s.pause * this.rng.range(0.7, 1.4);
    if (scope && a.zoom === 0 && a.cycle <= 0 && a.cycleIn <= 0 && a.phase === 'ready' && saw > 0.12) c.buttons |= (this.keys & B.ALT) === 0 ? B.ALT : 0; if (!scope && a.zoom > 0) c.buttons |= (this.keys & B.ALT) === 0 ? B.ALT : 0;
    const ready = saw > s.react && a.phase === 'ready' && this.hold <= 0 && close && (!scope || !long || (a.zoom > 0 && saw > s.react + 0.22)); if (ready && steady && off < Math.max(size * s.loose, 0.32 * s.loose)) { if (this.covered(c, d)) { if (!this.strafe) { this.strafe = this.rng.sign(); this.strafeFor = this.rng.range(0.3, 0.7); } } else if (w.auto || w.melee || (this.keys & B.FIRE) === 0) c.buttons |= B.FIRE; }
    // ---- a pistol is quicker than a new magazine
    if (w.grenade) { if (a.phase !== 'throw' || a.loaded) c.select = this.full(1) ? 1 : this.full(2) ? 2 : 3; } // one whose pin is out goes towards them
    else if (w.slot === 1 && g.mag === 0 && ((d < 700 && s.head > 0.1 && f.arms.items.some((i) => i.w.slot === 2 && i.mag > 0)) || !this.full(1))) c.select = this.full(2) ? 2 : 3; else if (w.slot === 2 && g.mag === 0 && (this.full(1) || !this.full(2))) c.select = this.full(1) ? 1 : 3; else if (w.melee && (this.full(1) || this.full(2)) && d > w.melee.slashRange) c.select = this.full(1) ? 1 : 2;
    // ---- feet
    if ((this.strafeFor -= DT) <= 0) { this.strafeFor = this.rng.range(0.28, 0.95); this.strafe = this.rng.chance(s.strafe) ? this.rng.sign() : 0; } const best = REACH[w.class] ?? 600, stand = !steady && ready && off < 4 && (this.rng.chance(0.5) || speed > 60), sideways = at.yaw + this.strafe * 90; let to: number | null = this.strafe ? sideways : null;
    if (w.melee) { if (d > w.melee.slashRange * 0.7) to = this.follow(p, 0.25) ?? at.yaw; } else if (d > best * 1.5 && saw > 0.5 && !this.task?.hold) { const n = this.follow(p, 0.7); if (n !== null) to = n; } else if (d < best * 0.42 && w.class !== 'shotgun') to = at.yaw + 180 - this.strafe * 45; else if (w.class === 'shotgun' && d > 120) to = this.follow(p, 0.4) ?? at.yaw;
    // stopping is quicker against the way of walking
    if (stand) { if (speed > 70) { const v = Math.atan2(f.player.vel.y, f.player.vel.x) / DEG; this.go(c, v + 180); } } else if (to !== null) { if (this.safe(to) && !this.flames(to)) this.go(c, to); else this.strafe *= -1; }
    if (this.low && ready && d > 300) c.buttons |= B.DUCK;
  }
  /** Does somebody of the own side stand between it and what it aims at, `far` away? */
  private covered(c: Command, far: number): boolean {
    const f = this.f; if (!f.team) return false; const e = eyePos(f.player), x = Math.cos(c.yaw * DEG), y = Math.sin(c.yaw * DEG), fall = Math.tan(c.pitch * DEG);
    return this.m.all.some((o) => { if (o === f || o.team !== f.team || o.dead > 0) return false; const p = o.player.pos, dx = p.x - e.x, dy = p.y - e.y, along = dx * x + dy * y, z = e.z - fall * along - p.z; return along > 0 && along < far && Math.abs(dx * y - dy * x) < BODY && z > -6 && z < hullHeight(o.player) + 6; });
  }
  /** Is there floor in that direction, on about the same level? */
  private safe(yaw: number): boolean { const p = this.f.player.pos, x = p.x + Math.cos(yaw * DEG) * 46, y = p.y + Math.sin(yaw * DEG) * 46, n = this.m.nav; if (!n) return false; const a = n.find(v3(x, y, p.z), 26); return !!a && Math.abs(n.height(a, x, y) - p.z) < 34; }

  /** Nobody in sight: to the last clue, or on to another part of the town. */
  private travel(c: Command): void {
    const f = this.f, s = this.skill, p = f.player.pos, clue = this.clue, hot = clue && this.t - clue.at < 2.2; let calm = 0.55, yaw = c.yaw, pitch = 0;
    if (this.wait > 0) this.wait -= DT;
    const { task } = this, after = clue && (!task || Math.hypot(clue.p.x - p.x, clue.p.y - p.y) < task.chase);
    let to: number | null = null, slow = false; if (after && this.wait <= 0) { to = this.follow(clue.p, 0.5); if (Math.hypot(clue.p.x - p.x, clue.p.y - p.y) < 90) { this.clue = null; this.wait = this.rng.range(0.2, 1); this.resume(); } }
    else if (task) { if (Math.hypot(task.to.x - p.x, task.to.y - p.y) > task.near || Math.abs(task.to.z - p.z) > 60) { to = this.follow(task.to, 0.8); this.watch = 0; slow = !!task.quiet && !hot; } else { this.watch += DT; this.gaze = task.gaze; this.tilt = task.tilt ?? 0; if (task.work) { c.buttons |= B.USE; pitch = 38; } if (task.take && (this.keys & B.USE) === 0) { c.buttons |= B.USE; this.gaze = Math.atan2(task.take.p.y - p.y, task.take.p.x - p.x) / DEG; } if (task.task && len2D(f.player.vel) < 30) this.lobber.ask(task.task, this.t); } }
    else if (this.wait <= 0) { if (!this.goal) this.choose(); if (this.goal) { const g = this.goal; to = this.follow(g, 4); if (Math.hypot(g.x - p.x, g.y - p.y) < 40) { this.goal = null; this.wait = this.rng.chance(0.45) ? this.rng.range(0.4, 2.4) * (1.3 - 0.4 * s.stop) : 0; } } }
    if (to !== null && this.flames(to)) { if (this.t > this.balk) { this.balk = this.t + 1; this.way = []; } to = null; this.probe.t = this.t; }
    if (to !== null) { this.go(c, to); if (slow) c.buttons |= B.WALK; }
    // ---- eyes: at the clue, along the way, or around
    if (clue) { const a = towards(eyePos(f.player), clue.p.x, clue.p.y, clue.p.z + 55); if (hot || a.d < 700) { yaw = a.yaw; pitch = clamp(a.pitch, -35, 35); calm = hot ? 1 : 0.7; } else if (to !== null) yaw = this.ahead() ?? to; }
    else { if ((this.glanceAt -= DT) <= 0) { this.glanceAt = this.rng.range(0.7, 2.6); this.glance = this.rng.chance(0.5) ? this.rng.range(-55, 55) : 0; } const front = to !== null ? this.ahead() ?? to : this.gaze ?? c.yaw, corner = task?.take || task?.work ? null : this.peek(task?.wary, front); yaw = corner ?? front + this.glance * (to !== null ? 0.7 : task && this.gaze !== null ? 0.35 : 1); if (corner !== null) calm = 0.8; if (!task?.work || to !== null) pitch = corner !== null ? this.peekTilt : to !== null ? this.slope : task && this.gaze !== null ? this.tilt : 0; }
    const [y, x] = this.hand.step(c.yaw, c.pitch, yaw, pitch, s.snap * calm, s.turn * Math.max(0.4, calm), DT, [0, 0], 1); c.yaw += y; c.pitch = clamp(c.pitch + x, -88, 88);
    // ---- a quiet moment for a new magazine
    const g = inHand(f.arms); if (f.arms.phase === 'ready' && g.w.mag && g.mag < g.w.mag * (hot ? 0.25 : 0.6) && (this.keys & B.RELOAD) === 0 && (!clue || this.t - clue.at > 1.1)) c.buttons |= B.RELOAD; { const best = this.full(1) ? 1 : this.full(2) ? 2 : 3; if (g.w.slot !== best && (!hot || !this.full(g.w.slot)) && f.arms.phase === 'ready' && f.arms.items.some((i) => i.w.slot === best)) c.select = best; } if (f.arms.zoom > 0 && (this.keys & B.ALT) === 0) c.buttons |= B.ALT;
  }
  /** Direction of a point somewhat further along the way. */
  private ahead(): number | null { const p = this.f.player.pos; let left = 230, x = p.x, y = p.y, z = p.z; for (let i = this.step; i < this.way.length; i++) { const n = this.way[i]!, d = Math.hypot(n.x - x, n.y - y); if (d >= left || i === this.way.length - 1) { const k = d > 0 ? Math.min(1, left / d) : 0; x += (n.x - x) * k; y += (n.y - y) * k; z += (n.z - z) * k; break; } left -= d; x = n.x; y = n.y; z = n.z; } const e = eyePos(this.f.player), far = Math.hypot(x - p.x, y - p.y); this.slope = far > 60 ? clamp(Math.atan2(e.z - z - 60, far) / DEG, -30, 30) : 0; return far > 24 ? Math.atan2(y - p.y, x - p.x) / DEG : null; }

  /** The quarter in which it is. */ private here = -1;
  /** Takes down that somebody has come into a quarter. */
  private pass(p: V3): void { const n = this.m.nav, k = n ? quartersOf(this.m.map, n, this.m.world).names.indexOf(placeAt(this.m.map, p)?.en ?? '') : -1; if (k !== this.here && k >= 0) this.m.outings[k] = (this.m.outings[k] ?? 0) + 1; this.here = k; }
  /** It is on its way to where nobody has been yet. */ private scout = false;
  /** After a fight: whoever is on the way to an unknown quarter goes on, everybody else thinks of something new. */
  private resume(): void { this.way = []; if (!this.scout) this.goal = null; }
  /** To where nobody has been yet, or else to the one of a few quarters drawn by lot that bots have come into least often: no corner of a town stays forgotten. */
  private outing(quarters: V3[][], fresh: V3[][]): V3 { if (fresh.length) { this.scout = true; return this.rng.pick(this.rng.pick(fresh)); } const been = this.m.outings; let k = 0, few = Infinity; for (let i = 0; i < 4; i++) { const j = this.rng.int(0, quarters.length - 1), n = been[j]!; if (n < few) { few = n; k = j; } } return this.rng.pick(quarters[k]!); }
  /** Where next: often towards others, so that people meet, otherwise a place with a view. */
  private choose(): void {
    const n = this.m.nav, p = this.f.player.pos; if (!n) return; const q = quartersOf(this.m.map, n, this.m.world); this.scout = false; if (this.rng.chance(ROAM)) { const fresh = q.points.filter((_, i) => !this.m.outings[i]); this.goal = q.points.length && (fresh.length || this.rng.chance(NAMED)) ? this.outing(q.points, fresh) : n.anywhere(this.rng.next()); this.gaze = null; this.way = []; return; } const spots = q.posts, foe = this.m.all.filter((o) => foes(this.f, o) && o.dead <= 0), o = foe.length && this.rng.chance(0.62) ? this.rng.pick(foe) : null; let best: { x: number; y: number; z: number; yaw: number } | null = null, score = Infinity;
    for (const s of spots) { const d = o ? Math.hypot(s.x - o.player.pos.x, s.y - o.player.pos.y) : 0, own = Math.hypot(s.x - p.x, s.y - p.y), k = d + this.rng.range(0, o ? 900 : 1600) + (own < 300 ? 2000 : own * 0.25); if (k < score) { score = k; best = s; } }
    this.goal = best ? v3(best.x, best.y, best.z) : null; this.gaze = best?.yaw ?? null; this.way = [];
  }

  // ---------------------------------------------------------------- walking
  private target = v3(); /** When the way was looked up. */ private sought = -99; private from = v3(); /** Parts of the town in which it has got stuck, and until when it keeps away from them. */ private shun = new Map<number, number>(); /** Seconds for which it has been watching from its post. */ private watch = 0; /** When it may look for a way around a fire again. */ private balk = 0;
  /** Direction to walk in to get to `to`; the way is looked up again at least every `every` seconds when the target moves. */
  private follow(to: V3, every: number): number | null {
    const n = this.m.nav, p = this.f.player.pos; if (!n) return null;
    if (!this.way.length || (this.t - this.sought > every && Math.hypot(to.x - this.target.x, to.y - this.target.y) > 60)) { const way = n.path(p, to, { taste: (a) => liking(this.pick, a), danger: (id) => ((this.shun.get(id) ?? 0) > this.t ? DETOUR : 0) + (this.m.air.fires.length ? this.burnt(id) : 0) }); this.target = { ...to }; this.sought = this.t; this.step = 0; this.from = { ...p }; this.way = way ?? []; if (!way) { this.goal = null; this.clue = null; return null; } }
    // a ledge counts as reached only from above; until then it keeps pushing towards it
    let s = this.way[this.step]!; while (this.step < this.way.length - 1 && Math.hypot(s.x - p.x, s.y - p.y) < (s.kind === LINK.JUMP ? 26 : 12) && (s.kind === LINK.JUMP ? p.z > s.z - 6 && this.f.player.onGround : Math.abs(s.z - p.z) < 70)) { this.from = s; s = this.way[++this.step]!; }
    if (s.kind === LINK.JUMP && Math.hypot(s.x - p.x, s.y - p.y) < 50 && p.z < s.z - 6) this.jump = Math.max(this.jump, 0.3);
    // ---- stuck?
    const b = this.probe; if (this.t - b.t > 0.5) { if (!this.task) this.pass(p); const d = Math.hypot(p.x - b.x, p.y - b.y); this.stuck = this.t - b.t < 0.8 && d < 16 ? this.stuck + 1 : 0; this.probe = { x: p.x, y: p.y, t: this.t }; if (this.stuck === 1) { this.jump = 0.45; this.way = []; } else if (this.stuck > 1) { this.shun.set(s.area, this.t + AVOID); this.aside = { way: this.rng.pick([90, -90, 135, -135, 180]), t: this.rng.range(0.25, 0.6) }; this.way = this.stuck > 2 ? [] : this.way; if (this.stuck > 4) { this.goal = null; this.clue = null; this.stuck = 0; } } if (!this.way.length) return null; }
    // towards a point on the line a little ahead, not straight to its end: next to a corner every inch counts
    const lx = s.x - this.from.x, ly = s.y - this.from.y, l = Math.hypot(lx, ly), v = len2D(this.f.player.vel), at = l > 1 ? clamp(((p.x - this.from.x) * lx + (p.y - this.from.y) * ly) / l + (v < 50 ? 7 : 34), 0, l) / l : 1, yaw = Math.atan2(this.from.y + ly * at - p.y, this.from.x + lx * at - p.x) / DEG; if (this.aside.t > 0) { this.aside.t -= DT; if (this.safe(yaw + this.aside.way)) return yaw + this.aside.way; } return yaw;
  }
  /** What fire on the way costs. */
  private burnt(id: number): number { const a = this.m.nav!.areas.find((x) => x.id === id); return a && this.m.air.fires.some((f) => f.near(this.m.nav!.center(a), SINGED)) ? ROUND : 0; }
  /** Jumping keys: up, and the legs drawn in to get onto something high. */
  private hands(c: Command): void { if (this.jump <= 0) return; this.jump -= DT; const s = this.f.player; if (s.onGround && (this.keys & B.JUMP) === 0) c.buttons |= B.JUMP; else if (!s.onGround) c.buttons |= B.DUCK; }
}
const R: [number, number] = [0, 0];
