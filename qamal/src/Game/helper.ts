/**
 * The hand that helps whoever has signed in. It sees what stands in the picture and nothing else, needs its moment to
 * notice, turns the view the way a practised hand does, fires in bursts and holds the recoil down. The player walks and
 * looks around as always; whoever turns away is let go at once.
 */
import { CAM, DT } from '../Config/index.ts';
import data from '../Config/hand.json' with { type: 'json' };
import { Rng } from '../Engine/random.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, clamp, DEG, len2D, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { inHand, zoomFov } from '../Weapons/arms.ts';
import { recoilAt } from '../Weapons/defs.ts';
import { Hand, towards } from './aim.ts';
import type { Mark, Session } from './session.ts';

/** Keys for the eight ways of walking, counter-clockwise from straight ahead. */
const WAYS = [B.FWD, B.FWD | B.LEFT, B.LEFT, B.BACK | B.LEFT, B.BACK, B.BACK | B.RIGHT, B.RIGHT, B.FWD | B.RIGHT] as const, FEET = B.FWD | B.BACK | B.LEFT | B.RIGHT;
/** Somebody out of sight is looked for this long, and is somebody new after that; seconds. */
const LINGER = 0.22, FORGET = 0.8;
/** Up to here an expert fires while walking, HU. */
const NEAR = 240;

export interface Keys { buttons: number; pressed: number; select: number | null }
interface Sight { since: number; react: number; last: number; part: 'head' | 'chest' }
/** How this meeting goes; no two are the same. */
interface Form { at: number; snap: number; settle: number; head: boolean; err: [number, number]; noise: [number, number] }

export class Helper {
  /** What the last tick has added to yaw and pitch, so that the picture can show it evenly. */ readonly step: [number, number] = [0, 0];
  private rng: Rng; private hand = new Hand(); private t = 0; private turn = 0; private sights = new Map<number, Sight>(); private who: number | null = null; private form: Form = { at: 0, snap: 14, settle: 0.15, head: false, err: [0, 0], noise: [0, 0] };
  /** View after the last tick: what differs now was turned by the player. */ private mine: { yaw: number; pitch: number } | null = null; private away = 0; private free = 0; private pause = 0; private was: { yaw: number; pitch: number } | null = null; private ride: [number, number] = [0, 0];
  private burst = 0; private most = 0; private hold = 0; private shots = 0; private firing = false; private stopped = 0; private quiet = 0; private scoped = false; private zoomedAt = 0; private drawn = false; private alarm: { from: V3; at: number; off: [number, number] } | null = null;
  constructor(seed: number) { this.rng = new Rng(seed); }
  /** A hit came from there: somebody whom the player has not seen. An expert turns round, knowing only roughly where to. */
  feel(from: V3): void { if (this.who !== null || (this.alarm && this.t - this.alarm.at < data.startled)) return; this.alarm = { from: { ...from }, at: this.t + this.range(data.startle), off: [this.rng.gauss() * data.blur, this.rng.gauss() * data.blur * 0.4] }; }
  /** The view for a picture between two ticks, `part` 0..1: what the hand added last comes in evenly, what the player turns is there at once. */
  shown(view: { yaw: number; pitch: number }, part: number): { yaw: number; pitch: number } { return { yaw: view.yaw - this.step[0] * (1 - part), pitch: view.pitch - this.step[1] * (1 - part) }; }
  /** Has somebody in sight. */
  get busy(): boolean { return this.who !== null; }

  private range(r: readonly number[]): number { return this.rng.range(r[0]!, r[1]!); }
  private rest(): void { this.who = null; this.hand.rest(); this.was = null; this.firing = false; }

  /** One tick, before the session takes the view and the keys. `aspect`: width of the picture by its height. */
  help(g: Session, view: { yaw: number; pitch: number }, c: Keys, aspect = 16 / 9): void {
    this.t += DT; this.step[0] = this.step[1] = 0; if (g.dead > 0) { this.rest(); this.sights.clear(); this.mine = null; this.alarm = null; return; } const own = this.mine ? ([angleDelta(this.mine.yaw, view.yaw), view.pitch - this.mine.pitch] as const) : ([0, 0] as const), all = g.marks(), a = g.arms;
    if (a.shots !== this.shots) { this.burst += Math.max(0, a.shots - this.shots); this.shots = a.shots; this.quiet = 0; } this.look(g, view, all, aspect); const m = all.find((x) => x.id === this.who); if (m) { this.quiet = 0; this.alarm = null; this.fight(g, view, c, m, own); } else { this.turnRound(g, view, own); this.calm(g, c); } this.mine = { yaw: view.yaw, pitch: view.pitch };
  }

  // ---------------------------------------------------------------- eyes
  /** Which part of somebody can be seen in the picture. */
  private seen(g: Session, e: V3, view: { yaw: number; pitch: number }, m: Mark, aspect: number, margin: number): 'head' | 'chest' | null {
    const at = towards(e, m.chest.x, m.chest.y, m.chest.z), v = zoomFov(g.arms, CAM.fovVertical) / 2, h = Math.atan(Math.tan(v * DEG) * aspect) / DEG; if (Math.abs(angleDelta(view.yaw, at.yaw)) > h + margin || Math.abs(at.pitch - view.pitch) > v + margin) return null; return g.world.visible(e, m.chest) ? 'chest' : g.world.visible(e, m.head) ? 'head' : null;
  }
  private look(g: Session, view: { yaw: number; pitch: number }, all: readonly Mark[], aspect: number): void {
    const e = eyePos(g.player), t = this.t; for (const id of this.sights.keys()) if (!all.some((m) => m.id === id)) this.sights.delete(id);
    // whoever has just fallen is followed by a short breath
    if (this.who !== null && !this.sights.has(this.who)) { this.rest(); this.pause = t + this.range(data.next); this.burst = 0; }
    this.turn = (this.turn + 1) % Math.max(1, all.length); for (const m of new Set([all[this.turn], all.find((x) => x.id === this.who)])) {
      if (!m) continue; const now = m.id === this.who, part = this.seen(g, e, view, m, aspect, now ? 12 : -2); let s = this.sights.get(m.id); if (!part) { if (s && t - s.last > LINGER) { if (now) this.rest(); if (t - s.last > FORGET) this.sights.delete(m.id); } continue; }
      const at = towards(e, m.chest.x, m.chest.y, m.chest.z); if (!s) this.sights.set(m.id, (s = { since: t, react: this.range(data.react) + data.reactPerDegree * Math.abs(angleDelta(view.yaw, at.yaw)), last: t, part })); else if (t - s.last > LINGER) { s.since = t; s.react = this.range(data.react) * 0.7; } s.last = t; s.part = part;
    }
    if (t < this.free || t < this.pause) return; let best = this.who === null ? Infinity : this.worth(e, view, all.find((m) => m.id === this.who)!) * 0.55, pick: Mark | null = null; for (const m of all) { const s = this.sights.get(m.id); if (!s || m.id === this.who || t - s.last > LINGER || t - s.since < s.react) continue; const k = this.worth(e, view, m); if (k < best) { best = k; pick = m; } } if (pick) this.meet(e, view, pick);
  }
  /** The nearer to the middle of the picture, and the nearer at all, the sooner. */
  private worth(e: V3, view: { yaw: number; pitch: number }, m: Mark): number { const a = towards(e, m.chest.x, m.chest.y, m.chest.z); return Math.hypot(angleDelta(view.yaw, a.yaw), a.pitch - view.pitch) + a.d / 45; }
  private meet(e: V3, view: { yaw: number; pitch: number }, m: Mark): void {
    const a = towards(e, m.chest.x, m.chest.y, m.chest.z), r = this.rng, x = angleDelta(view.yaw, a.yaw), y = a.pitch - view.pitch, bad = r.chance(data.bad), k = data.off * (bad ? 2 : 1); this.who = m.id; this.was = null; this.ride = [0, 0]; this.away = 0; this.stopped = 0; this.most = 0; this.burst = 0;
    this.form = { at: this.t, snap: this.range(data.snap), settle: this.range(bad ? data.badSettle : data.settle), head: r.chance(a.d > 1000 ? data.head * 0.5 : data.head), err: [x * r.range(-k, k * 0.7) + r.gauss() * 0.5, y * r.range(-k, k) + x * r.range(-k, k) * 0.35 + r.gauss() * 0.35], noise: [0, 0] };
  }

  // ---------------------------------------------------------------- hands
  private press(c: Keys, bit: number): void { c.buttons |= bit; c.pressed |= bit; }
  private fight(g: Session, view: { yaw: number; pitch: number }, c: Keys, m: Mark, own: readonly [number, number]): void {
    const s = this.sights.get(m.id)!, f = this.form, a = g.arms, w = inHand(a).w, e = eyePos(g.player), up = s.part === 'head' || (f.head && w.class !== 'shotgun') ? m.head : m.chest, head = up === m.head, at = towards(e, up.x, up.y, up.z), d = at.d, to = [angleDelta(view.yaw, at.yaw), at.pitch - view.pitch] as const;
    // ---- the player knows better
    const turned = Math.hypot(own[0], own[1]); if (turned > 0.02 && own[0] * to[0] + own[1] * to[1] < 0) this.away += turned; else this.away *= 0.9; if (this.away > data.away) { this.away = 0; this.free = this.t + data.free; this.rest(); return; }
    // ---- aim: the first guess is a little wrong and gets better, the hand trembles, recoil is held down
    const k = Math.exp(-DT / f.settle), lens = a.zoom > 0 ? zoomFov(a, CAM.fovVertical) / CAM.fovVertical : 1; for (const i of [0, 1] as const) { f.err[i] *= k; f.noise[i] += (-f.noise[i] * 2.2 + this.rng.gauss() * data.wobble * 9) * DT; }
    if (this.was) { const r = [angleDelta(this.was.yaw, at.yaw) / DT, (at.pitch - this.was.pitch) / DT] as const; for (const i of [0, 1] as const) this.ride[i] += (r[i] - this.ride[i]) * 0.14; } this.was = { yaw: at.yaw, pitch: at.pitch }; recoilAt(w, a.spray, R); const far = Math.min(1, 260 / d + 0.35) * lens;
    const [x, y] = this.hand.step(view.yaw, view.pitch, at.yaw + f.err[0] + f.noise[0] * far - R[1] * data.recoil, at.pitch + f.err[1] + f.noise[1] * far + R[0] * data.recoil, f.snap, data.turn * Math.max(0.35, lens) * this.soft(f.at), DT, [this.ride[0] * data.lead, this.ride[1] * data.lead]); this.add(view, x, y);
    // ---- the weapon for it: no blade over a distance, a pistol when there is no time to load
    if (w.melee) { if (d > 110) c.select ??= 1; return; } if (w.slot === 1 && inHand(a).mag === 0 && d < 650 && a.items.some((i) => i.w.slot === 2 && i.mag > 0)) { c.select ??= 2; this.drawn = true; return; }
    const scope = w.class === 'sniper' && d > 300; if (scope && a.zoom === 0 && a.phase === 'ready' && a.cycle <= 0 && a.cycleIn <= 0) { if (Math.hypot(...to) < 6) { this.press(c, B.ALT); this.scoped = true; } this.zoomedAt = this.t; } else if (!scope && w.class === 'sniper' && a.zoom > 0) this.press(c, B.ALT);
    // ---- fire: when the shot would go near enough
    const size = Math.atan((head ? 5 : 8) / d) / DEG, off = Math.hypot(angleDelta(view.yaw + R[1], at.yaw) * Math.cos(at.pitch * DEG), at.pitch - (view.pitch - R[0])), wide = g.cone > size * 2.1 + 0.15 && d > NEAR, near = off < Math.max(size * data.loose, 0.22 * data.loose), ready = a.phase === 'ready' && (!scope || (a.zoom > 0 && this.t - this.zoomedAt > 0.16)); this.feet(g, view, c, wide && off < 40);
    if (this.hold > 0) this.hold -= DT; if (!this.most) this.most = w.auto ? Math.round(d < 320 ? this.rng.range(7, 13) : d < 720 ? this.rng.range(4, 7) : this.rng.range(2, 4)) : 1; if (this.burst >= this.most) { this.burst = this.most = 0; this.hold = w.auto ? this.rng.range(0.13, 0.3) + d / 5000 : w.class === 'sniper' ? 0.05 : this.rng.range(0.1, 0.19) + d / 7000; this.firing = false; }
    const go = ready && this.hold <= 0 && (near || (this.firing && w.auto && off < size * 2.4)) && (!wide || this.stopped > data.walk); if (go) { if (!this.firing) this.press(c, B.FIRE); else c.buttons |= B.FIRE; } this.firing = go && w.auto;
  }
  /** Over a distance an expert stands still for the shot, but never for long. */
  private feet(g: Session, view: { yaw: number }, c: Keys, stop: boolean): void {
    const v = g.player.vel, speed = len2D(v); if (!stop || !g.player.onGround) { this.stopped = Math.max(0, this.stopped - DT * 0.7); if (!this.firing) return; } if ((this.stopped += DT) > data.stop) return; c.buttons &= ~FEET; if (speed > 60) c.buttons |= WAYS[(Math.round((Math.atan2(v.y, v.x) / DEG + 180 - view.yaw) / 45) + 32) % 8]!;
  }
  /** Towards the place where a hit has come from, until somebody is seen there. */
  private turnRound(g: Session, view: { yaw: number; pitch: number }, own: readonly [number, number]): void {
    const a = this.alarm; if (!a || this.t < a.at) return; const e = eyePos(g.player), at = towards(e, a.from.x, a.from.y, a.from.z + 50), k = Math.min(at.d, 400) / Math.max(1, at.d) / DEG, yaw = at.yaw + a.off[0] * k * 2, pitch = at.pitch + a.off[1] * k, dx = angleDelta(view.yaw, yaw);
    if (this.t - a.at > data.startled || this.t < this.free || (Math.abs(own[0]) > 0.25 && own[0] * dx < 0) || Math.hypot(dx, pitch - view.pitch) < 2.5) { this.alarm = null; this.hand.rest(); return; } const [x, y] = this.hand.step(view.yaw, view.pitch, yaw, pitch, 10.5, data.turn * this.soft(a.at), DT); this.add(view, x, y);
  }
  /** No hand is at full speed at once. */
  private soft(since: number): number { return Math.min(1, 0.12 + (this.t - since) / data.start); }
  private add(view: { yaw: number; pitch: number }, x: number, y: number): void { const p = clamp(view.pitch + y, -CAM.pitchLimit, CAM.pitchLimit); this.step[0] = x; this.step[1] = p - view.pitch; view.yaw += x; view.pitch = p; }
  /** Nobody there: back to the weapon that is best, and a new magazine when little is left. */
  private calm(g: Session, c: Keys): void {
    const a = g.arms, h = inHand(a), before = this.quiet; this.quiet += DT; this.hold = 0; this.stopped = 0; const once = (at: number): boolean => before < at && this.quiet >= at; if (a.phase !== 'ready' || c.buttons & B.FIRE) return; if (this.scoped && a.zoom > 0 && this.quiet > 0.7) { this.press(c, B.ALT); return; } if (!a.zoom) this.scoped = false;
    if (this.drawn && once(0.5)) { this.drawn = false; c.select ??= 1; } else if (once(data.quiet) && h.w.mag && h.mag < h.w.mag * 0.35) this.press(c, B.RELOAD);
  }
}
const R: [number, number] = [0, 0];
