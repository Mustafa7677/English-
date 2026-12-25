/**
 * The hand that helps whoever has signed in, and only while they pull the trigger themselves. When somebody can be seen near
 * the middle of the picture it goes the last bit to them the way a practised hand does, lets the shot off when the weapon
 * points there, stays with them as long as the trigger is held and keeps a burst together. It never turns, fires, loads or
 * changes a weapon on its own, no bullet flies anywhere but to the middle of the picture, and whoever turns away is let go.
 */
import { CAM, DT, SHOOT } from '../Config/index.ts';
import data from '../Config/hand.json' with { type: 'json' };
import { Rng } from '../Engine/random.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, clamp, DEG, dist, ma, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { inHand, zoomFov, type ArmsState } from '../Weapons/arms.ts';
import { Hand, towards } from './aim.ts';
import { Lineup } from './lineup.ts';
import type { Aim, Command, Mark, Session } from './session.ts';

export interface Keys { buttons: number; pressed: number; select: number | null; /** Where a shot of this tick goes, and how a grenade flies. */ sure?: (() => Aim) | null; lob?: Command['lob'] }
/** How this meeting goes; no two are the same. `low` is the place on the body, 0 head .. 1 chest. */
interface Form { at: number; /** Time for the way there. */ dur: number; low: number; err: [number, number]; noise: [number, number]; snap: number; settle: number }
type Part = 'head' | 'chest';
/** Radius of a head, HU. Nobody moves so far in a tick, HU: they have been put somewhere else, as at the start of a round. */
const HEAD = 5, JUMP = 80;
/** Share of the way that a hand has covered after a share of the time: gentle at both ends. */
const covered = (s: number): number => { const k = clamp(s, 0, 1); return k * k * k * (10 + k * (6 * k - 15)); };

/** Where the middle of the picture points: the view and what the kick of the weapon does to it. */
const middle = (view: Aim, a: ArmsState): Aim => ({ yaw: view.yaw + a.punch[1], pitch: view.pitch - a.punch[0] });

export class Helper {
  /** What the last tick has added to yaw and pitch, so that the picture can show it evenly. */ readonly step: [number, number] = [0, 0];
  private rng: Rng; private lineup: Lineup; private hand = new Hand(); private t = 0;
  /** View after the last tick: what differs now was turned by the player. */ private mine: Aim | null = null; /** How fast the player turns, degrees a tick. */ private turn = 0;
  /** Where everybody was seen from the player's eyes, and how fast that changes, degrees per second. */ private ways = new Map<number, { yaw: number; pitch: number; ride: [number, number] }>();
  /** Whom the hand goes to, what of them is seen and when that was last, and how it goes there. */ private who: number | null = null; private part: Part = 'head'; private last = 0; private form: Form = { at: 0, dur: 0, low: 0, err: [0, 0], noise: [0, 0], snap: 17, settle: 0.1 };
  /** Where the player was in the last tick. */ private at: V3 | null = null;
  /** Nobody new is noticed before. */ private next = 0; private away = 0; private free = 0; /** Since when a shot waits for the weapon to point there; negative when none does. */ private pull = -1;
  /** Where the middle of the picture was to be. */ private goal: Aim | null = null; private kick: [number, number] = [0, 0]; /** What was held down of the kick and has not been given back yet; `k` is how strong it was then. */ private low: { x: number; y: number; k: number; until: number } | null = null;
  constructor(seed: number) { this.rng = new Rng(seed); this.lineup = new Lineup(new Rng(seed ^ 0x51ed27)); }
  /** The view for a picture between two ticks, `part` 0..1: what the hand added last comes in evenly, what the player turns is there at once. */
  shown(view: Aim, part: number): Aim { return { yaw: view.yaw - this.step[0] * (1 - part), pitch: view.pitch - this.step[1] * (1 - part) }; }

  /** One tick, before the session takes the view and the keys. */
  help(g: Session, view: Aim, c: Keys): void {
    this.t += DT; this.step[0] = this.step[1] = 0; c.sure = c.lob = null; const { pos } = g.player, away = !!this.at && dist(this.at, pos) > JUMP; this.at = v3(pos.x, pos.y, pos.z);
    if (g.dead > 0 || away) { this.rest(); this.lineup.rest(); this.ways.clear(); this.mine = null; this.turn = 0; if (g.dead > 0) return; }
    const own: [number, number] = this.mine ? [angleDelta(this.mine.yaw, view.yaw), view.pitch - this.mine.pitch] : [0, 0], w = inHand(g.arms).w; this.turn += (own[0] - this.turn) * 0.5;
    if (w.grenade) { this.rest(); this.lineup.think(g, w, view, g.marks(), DT); c.lob = (x) => this.lineup.launch(g, x); } else if (w.melee) this.rest(); else this.fire(g, view, c, own);
    this.mine = { yaw: view.yaw, pitch: view.pitch };
  }
  private range(r: readonly number[]): number { return this.rng.range(r[0]!, r[1]!); }
  private rest(): void { this.who = this.goal = this.low = null; this.pull = -1; this.hand.rest(); }
  private add(view: Aim, x: number, y: number): void { const p = clamp(view.pitch + y, -CAM.pitchLimit, CAM.pitchLimit); this.step[0] += x; this.step[1] += p - view.pitch; view.yaw += x; view.pitch = p; }

  private fire(g: Session, view: Aim, c: Keys, own: readonly [number, number]): void {
    const a = g.arms, h = inHand(a), t = this.t, held = (c.buttons & B.FIRE) !== 0, ready = a.phase === 'ready' && h.mag > 0 && a.cycleIn <= 0 && Math.max(a.cycle, a.wait) <= SHOOT.clickBuffer + DT;
    // where the eyes are when a shot of this tick goes off
    const e = ma(eyePos(g.player), g.player.vel, DT), all = g.blind > data.blind ? [] : g.marks(); this.follow(e, all); const rise = [(a.punch[1] - this.kick[0]) / DT, (this.kick[1] - a.punch[0]) / DT] as const; this.kick = [a.punch[1], a.punch[0]];
    if (!ready) this.pull = -1; else if (c.pressed & B.FIRE) { this.pull = t; this.free = 0; } if (!ready || (this.pull < 0 && !(held && h.w.auto))) { this.drop(view); this.giveBack(view, a); return; }
    const lens = zoomFov(a, CAM.fovVertical) / CAM.fovVertical, spin = Math.abs(this.turn) > data.spin * DT; let wait = false, to: Aim, fix = data.fix * lens, tilt = fix;
    if (spin) { const mid = middle(view, a), by = this.passing(g, e, mid, all); this.who = this.goal = this.low = null; this.hand.rest(); if (!by) wait = t - this.pull < data.stop && this.nearest(g, e, mid, all) !== null; else if (by.n > 0.5) wait = true; else { this.goal = by.goal; fix = Math.abs(this.turn) + 0.5; tilt = data.tilt; } } // perhaps it is only a turn that went too far
    else { this.away = this.turnedAway(view, own) ? 0 : this.away; const m = this.choose(g, e, view, all, this.pull === t); if (m) wait = !this.go(g, e, view, m, rise, data.near * lens); else this.goal = null; }
    // ---- the shot waits until the weapon points there, but never long
    if (this.pull >= 0) { if (wait && t - this.pull < (spin ? data.pass : data.most)) { c.buttons &= ~B.FIRE; c.pressed &= ~B.FIRE; } else if (Math.max(a.wait, a.cycle) <= DT) { c.buttons |= B.FIRE; c.pressed |= B.FIRE; this.pull = -1; } else if (t - this.pull > data.most) this.pull = -1; }
    // ---- a bullet goes to the middle of the picture; between two ticks that has passed over what was aimed at
    to = middle(view, a); if (this.goal) { const x = angleDelta(to.yaw, this.goal.yaw), y = this.goal.pitch - to.pitch; to = { yaw: to.yaw + clamp(x, -fix, fix), pitch: to.pitch + clamp(y, -tilt, tilt) }; }
    c.sure = () => { const s = data.tight * g.cone ** data.bend; return { yaw: to.yaw + this.rng.gauss() * s, pitch: to.pitch + this.rng.gauss() * s }; };
  }

  // ---------------------------------------------------------------- eyes
  private follow(e: V3, all: readonly Mark[]): void {
    for (const id of this.ways.keys()) if (!all.some((m) => m.id === id)) this.ways.delete(id);
    for (const m of all) { const at = towards(e, m.head.x, m.head.y, m.head.z), w = this.ways.get(m.id); if (!w) { this.ways.set(m.id, { yaw: at.yaw, pitch: at.pitch, ride: [0, 0] }); continue; } const r = [angleDelta(w.yaw, at.yaw) / DT, (at.pitch - w.pitch) / DT] as const; for (const i of [0, 1] as const) w.ride[i] = Math.abs(r[i]) > 900 ? 0 : w.ride[i] + (r[i] - w.ride[i]) * 0.18; w.yaw = at.yaw; w.pitch = at.pitch; }
  }
  /** What of somebody can be seen from there. */
  private sees(g: Session, e: V3, m: Mark): Part | null { return g.air.sees(e, m.head) ? 'head' : g.air.sees(e, m.chest) ? 'chest' : null; }
  /** Who can be seen nearest to the middle of the picture, but not far from it. */
  private nearest(g: Session, e: V3, mid: Aim, all: readonly Mark[]): { m: Mark; part: Part } | null {
    const reach = (zoomFov(g.arms, CAM.fovVertical) / 2) * data.reach; let best = Infinity, out: { m: Mark; part: Part } | null = null;
    for (const m of all) { const at = towards(e, m.head.x, m.head.y, m.head.z), low = towards(e, m.chest.x, m.chest.y, m.chest.z), off = Math.hypot(angleDelta(mid.yaw, at.yaw), clamp(mid.pitch, at.pitch, Math.max(at.pitch, low.pitch)) - mid.pitch), k = off + at.d / 120; if (off > reach * Math.min(1, Math.sqrt(data.far / at.d)) || k >= best) continue; const part = this.sees(g, e, m); if (part) { best = k; out = { m, part }; } } return out;
  }
  /** Whom the player means: the one the hand is with already, or whoever is nearest. `now`: the trigger has just been pulled. */
  private choose(g: Session, e: V3, view: Aim, all: readonly Mark[], now: boolean): Mark | null {
    const t = this.t; if (this.who !== null) { const m = all.find((x) => x.id === this.who), part = m && this.sees(g, e, m); if (part) { this.part = part; this.last = t; } if (m && t - this.last < data.lost) return m; this.drop(view); this.next = t + this.range(m ? data.react : data.next); }
    if (t < this.free) return null; const mid = middle(view, g.arms), to = this.nearest(g, e, mid, all); if (!to) this.next = Math.max(this.next, t + this.range(data.react)); if (!to || (!now && t < this.next)) return null; this.meet(e, mid, to.m, to.part); return to.m;
  }
  private meet(e: V3, mid: Aim, m: Mark, part: Part): void {
    const r = this.rng, at = towards(e, m.head.x, m.head.y, m.head.z), size = Math.atan(HEAD / at.d) / DEG, x = angleDelta(mid.yaw, at.yaw), y = at.pitch - mid.pitch, way = Math.hypot(x, y); this.who = m.id; this.part = part; this.last = this.t; this.away = 0; this.low = null; this.hand.rest(); if (this.pull >= 0) this.pull = this.t;
    const f: Form = (this.form = { at: this.t - DT, dur: 0, low: part === 'chest' ? 1 : 0, err: [-x, -y], noise: [0, 0], snap: this.range(data.snap), settle: this.range(data.settle) }); if (part === 'head' && way < size * 0.8) return; // it points there already
    const good = r.chance(data.good[0]! - data.good[1]! * way), k = size * (good ? data.fine : data.rough); f.err = [r.gauss() * k, r.gauss() * k]; if (part === 'head') f.low = good ? Math.abs(r.gauss()) * 0.08 : r.range(0.3, 1); f.dur = Math.min(data.most, (data.flick[0]! + data.flick[1]! * Math.log2(1 + way / size)) * (1 + clamp(r.gauss(), -2, 2) * data.vary));
  }
  /** In the middle of a spin: who comes by the middle of the picture next, in how many ticks, and where a shot has to go then. */
  private passing(g: Session, e: V3, mid: Aim, all: readonly Mark[]): { n: number; goal: Aim } | null {
    const v = this.turn; let best: { n: number; goal: Aim } | null = null;
    for (const m of all) { const at = towards(e, m.head.x, m.head.y, m.head.z), n = angleDelta(mid.yaw, at.yaw) / v; if (n < -0.5 || n > data.pass / DT || Math.abs(at.pitch - mid.pitch) > data.tall || (best && n >= best.n)) continue; const p = this.sees(g, e, m); if (!p) continue; const k = (Math.atan(HEAD / at.d) / DEG) * data.fine * 1.3, o = p === 'head' ? at : towards(e, m.chest.x, m.chest.y, m.chest.z); best = { n, goal: { yaw: o.yaw + this.rng.gauss() * k, pitch: o.pitch + Math.abs(this.rng.gauss()) * k } }; } return best;
  }

  // ---------------------------------------------------------------- hands
  /** The player knows better: they turn away from whom the hand has gone to. */
  private turnedAway(view: Aim, own: readonly [number, number]): boolean {
    const w = this.who === null ? undefined : this.ways.get(this.who); if (!w) return false; const n = Math.hypot(own[0], own[1]); if (n > 0.02 && own[0] * angleDelta(view.yaw, w.yaw) + own[1] * (w.pitch - view.pitch) < 0) this.away += n; else this.away *= 0.9; if (this.away < data.away) return false; this.who = this.goal = this.low = null; this.hand.rest(); this.free = this.t + data.free; return true;
  }
  /** Moves on towards somebody. True when the weapon points there. */
  private go(g: Session, e: V3, view: Aim, m: Mark, rise: readonly [number, number], near: number): boolean {
    const f = this.form, k = f.low, at = towards(e, m.head.x + (m.chest.x - m.head.x) * k, m.head.y + (m.chest.y - m.head.y) * k, m.head.z + (m.chest.z - m.head.z) * k), size = Math.atan(HEAD / at.d) / DEG, ride = this.ways.get(m.id)!.ride, { yaw, pitch } = middle(view, g.arms), s0 = f.dur > 0 ? (this.t - DT - f.at) / f.dur : 1, s1 = f.dur > 0 ? (this.t - f.at) / f.dur : 1;
    // ---- the first guess is a little wrong and gets better, and no hand is quite still
    if (s0 >= 1) { f.low += ((this.part === 'chest' ? 1 : 0) - f.low) * (1 - Math.exp(-DT / data.climb)); for (const i of [0, 1] as const) { f.err[i] *= Math.exp(-DT / f.settle); f.noise[i] += -f.noise[i] * 4 * DT + this.rng.gauss() * data.wobble * Math.sqrt(8 * DT) * 0.6; } } const to = (this.goal = { yaw: at.yaw + f.err[0] + f.noise[0] * size * 0.8, pitch: at.pitch + f.err[1] + f.noise[1] * size * 0.8 }), x = angleDelta(yaw, to.yaw), y = to.pitch - pitch;
    if (s0 < 1) { const n = s1 >= 1 ? 1 : (covered(s1) - covered(s0)) / (1 - covered(s0)); this.hand.v[0] = (x * n) / DT; this.hand.v[1] = (y * n) / DT; this.add(view, x * n, y * n); return s1 >= data.there || Math.hypot(x, y) * (1 - n) < near; }
    // ---- then it stays there and holds down the kick, as far as it knows it
    const v = [ride[0] * data.lead - rise[0] * data.known, ride[1] * data.lead - rise[1] * data.known] as const, o = this.hand.step(yaw + v[0] * DT, pitch + v[1] * DT, to.yaw, to.pitch, f.snap, data.turn, DT, v); this.add(view, o[0], o[1]); return true;
  }
  /** Lets go of whom the hand was with. */
  private drop(view: Aim): void {
    if (this.who !== null && this.goal) { const k = Math.hypot(this.kick[0], this.kick[1]), x = angleDelta(view.yaw, this.goal.yaw), y = this.goal.pitch - view.pitch, l = Math.hypot(x, y), n = Math.min(1, k / Math.max(1e-6, l)); this.low = k > 0.05 && l > data.slight ? { x: x * n, y: y * n, k, until: 0 } : null; } this.who = this.goal = null; this.hand.rest();
  }
  /** While the weapon comes to rest the view goes back as far as the hand had held it down, so that the picture stays where it is. */
  private giveBack(view: Aim, a: ArmsState): void {
    const l = this.low; if (!l) return; l.until ||= this.t + data.back; const k = Math.hypot(a.punch[0], a.punch[1]); if (this.t > l.until) { this.low = null; return; } if (k < l.k) { const n = 1 - k / l.k; this.add(view, l.x * n, l.y * n); l.x *= 1 - n; l.y *= 1 - n; } l.k = k; if (k < 0.03) this.low = null;
  }
}
