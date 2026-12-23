/**
 * The hand that helps whoever has signed in. It turns the view to somebody in the picture the way a practised hand does,
 * and fires. Bullets go to a head that can be seen from where the player stands, also in the middle of a spin. The player
 * walks and looks around as always; whoever turns away is let go at once.
 */
import { CAM, DT } from '../Config/index.ts';
import data from '../Config/hand.json' with { type: 'json' };
import { Rng } from '../Engine/random.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, clamp, DEG, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { inHand, zoomFov } from '../Weapons/arms.ts';
import { Hand, towards } from './aim.ts';
import { Lineup } from './lineup.ts';
import type { Aim, Command, Mark, Session } from './session.ts';

/** Somebody out of sight is looked for this long, and is somebody new after that; seconds. */
const LINGER = 0.22, FORGET = 0.8;

export interface Keys { buttons: number; pressed: number; select: number | null; /** Where a shot of this tick goes, and how a grenade flies. */ sure?: (() => Aim) | null; lob?: Command['lob'] }
interface Sight { since: number; react: number; last: number; /** What can be seen of them, the head if possible. */ part: 'head' | 'chest' }
/** How this meeting goes; no two are the same. */
interface Form { at: number; snap: number; settle: number; err: [number, number]; noise: [number, number] }

export class Helper {
  /** What the last tick has added to yaw and pitch, so that the picture can show it evenly. */ readonly step: [number, number] = [0, 0];
  private rng: Rng; private hand = new Hand(); private t = 0; private turn = 0; private sights = new Map<number, Sight>(); private who: number | null = null; private form: Form = { at: 0, snap: 14, settle: 0.15, err: [0, 0], noise: [0, 0] };
  /** View after the last tick: what differs now was turned by the player. */ private mine: Aim | null = null; private away = 0; private free = 0; private pause = 0; /** The player spins round until then. */ private round = 0; private was: Aim | null = null; private ride: [number, number] = [0, 0];
  private hold = 0; private shots = 0; private firing = false; private quiet = 0; private drawn = false; private alarm: { from: V3; at: number; off: [number, number] } | null = null;
  private lineup: Lineup;
  constructor(seed: number) { this.rng = new Rng(seed); this.lineup = new Lineup(new Rng(seed ^ 0x51ed27)); }
  /** A hit came from there: somebody whom the player has not seen. An expert turns round, knowing only roughly where to. */
  feel(from: V3): void { if (this.who !== null || (this.alarm && this.t - this.alarm.at < data.startled)) return; this.alarm = { from: { ...from }, at: this.t + this.range(data.startle), off: [this.rng.gauss() * data.blur, this.rng.gauss() * data.blur * 0.4] }; }
  /** The view for a picture between two ticks, `part` 0..1: what the hand added last comes in evenly, what the player turns is there at once. */
  shown(view: Aim, part: number): Aim { return { yaw: view.yaw - this.step[0] * (1 - part), pitch: view.pitch - this.step[1] * (1 - part) }; }
  /** Has somebody in sight. */
  get busy(): boolean { return this.who !== null; }

  private range(r: readonly number[]): number { return this.rng.range(r[0]!, r[1]!); }
  private rest(): void { this.who = null; this.hand.rest(); this.was = null; this.firing = false; }

  /** One tick, before the session takes the view and the keys. `aspect`: width of the picture by its height. */
  help(g: Session, view: Aim, c: Keys, aspect = 16 / 9): void {
    this.t += DT; this.step[0] = this.step[1] = 0; c.sure = c.lob = null; if (g.dead > 0) { this.rest(); this.lineup.rest(); this.sights.clear(); this.mine = null; this.alarm = null; return; } if (inHand(g.arms).w.grenade) { this.throwing(g, view, c); return; } const own = this.mine ? ([angleDelta(this.mine.yaw, view.yaw), view.pitch - this.mine.pitch] as const) : ([0, 0] as const), all = g.marks(), a = g.arms, e = eyePos(g.player);
    if (Math.abs(own[0]) > data.spin * DT) { this.round = this.t + data.spun; this.rest(); } const round = this.t < this.round; this.hold -= DT; if (a.shots !== this.shots) { this.shots = a.shots; this.quiet = 0; if (!inHand(a).w.auto) this.hold = this.range(data.click); } this.look(g, e, view, all, aspect, round); const m = all.find((x) => x.id === this.who);
    if (round) this.passing(g, e, view, c, all); else if (m) { this.quiet = 0; this.alarm = null; this.fight(g, e, view, c, m, own); } else { this.turnRound(e, view, own); this.calm(g, c); }
    this.mine = { yaw: view.yaw, pitch: view.pitch }; const { yaw, pitch } = view; c.sure = () => this.bullet(g, { yaw, pitch }, all, aspect, round);
  }
  /** With a grenade in hand the player does everything alone, only the way it flies is a better one. */
  private throwing(g: Session, view: Aim, c: Keys): void { this.rest(); this.sights.clear(); this.alarm = null; this.quiet = 0; this.lineup.think(g, inHand(g.arms).w, view, g.marks(), DT); c.lob = (w) => this.lineup.launch(g, w); this.mine = { yaw: view.yaw, pitch: view.pitch }; }
  /** Where a bullet fired now goes: to whoever is nearest to the middle of the picture, all round while the player spins, and straight ahead if there is nobody. */
  private bullet(g: Session, view: Aim, all: readonly Mark[], aspect: number, round: boolean): Aim {
    const e = eyePos(g.player); let best = Infinity, out = view; for (const m of all) { const part = round ? this.part(g, e, m) : this.seen(g, e, view, m, aspect, 0); if (!part) continue; const p = m[part], at = towards(e, p.x, p.y, p.z), off = Math.hypot(angleDelta(view.yaw, at.yaw), at.pitch - view.pitch); if (off < best) { best = off; out = { yaw: at.yaw, pitch: at.pitch }; } } return out;
  }

  // ---------------------------------------------------------------- eyes
  /** What of somebody can be seen from there. */
  private part(g: Session, e: V3, m: Mark): 'head' | 'chest' | null { return g.air.sees(e, m.head) ? 'head' : g.air.sees(e, m.chest) ? 'chest' : null; }
  /** The same, but only in the picture or up to `margin` degrees beside it. */
  private seen(g: Session, e: V3, view: Aim, m: Mark, aspect: number, margin: number): 'head' | 'chest' | null {
    const at = towards(e, m.chest.x, m.chest.y, m.chest.z), v = zoomFov(g.arms, CAM.fovVertical) / 2, h = Math.atan(Math.tan(v * DEG) * aspect) / DEG; return Math.abs(angleDelta(view.yaw, at.yaw)) > h + margin || Math.abs(at.pitch - view.pitch) > v + margin ? null : this.part(g, e, m);
  }
  private look(g: Session, e: V3, view: Aim, all: readonly Mark[], aspect: number, round: boolean): void {
    const t = this.t; for (const id of this.sights.keys()) if (!all.some((m) => m.id === id)) this.sights.delete(id);
    // whoever has just fallen is followed by a short breath
    if (this.who !== null && !this.sights.has(this.who)) { this.rest(); this.pause = t + this.range(data.next); }
    this.turn = (this.turn + 1) % Math.max(1, all.length); for (const m of new Set([all[this.turn], all.find((x) => x.id === this.who)])) {
      if (!m) continue; const now = m.id === this.who, part = this.seen(g, e, view, m, aspect, now ? 12 : -2); let s = this.sights.get(m.id); if (!part) { if (s && t - s.last > LINGER) { if (now) this.rest(); if (t - s.last > FORGET) this.sights.delete(m.id); } continue; }
      const at = towards(e, m.chest.x, m.chest.y, m.chest.z); if (!s) this.sights.set(m.id, (s = { since: t, react: this.range(data.react) + data.reactPerDegree * Math.abs(angleDelta(view.yaw, at.yaw)), last: t, part })); else if (t - s.last > LINGER) { s.since = t; s.react = this.range(data.react) * 0.7; } s.last = t; s.part = part;
    }
    if (round || t < this.free || t < this.pause) return; let best = this.who === null ? Infinity : this.worth(e, view, all.find((m) => m.id === this.who)!) * 0.55, pick: Mark | null = null; for (const m of all) { const s = this.sights.get(m.id); if (!s || m.id === this.who || t - s.last > LINGER || t - s.since < s.react) continue; const k = this.worth(e, view, m); if (k < best) { best = k; pick = m; } } if (pick) this.meet(e, view, pick);
  }
  /** The nearer to the middle of the picture, and the nearer at all, the sooner. */
  private worth(e: V3, view: Aim, m: Mark): number { const a = towards(e, m.chest.x, m.chest.y, m.chest.z); return Math.hypot(angleDelta(view.yaw, a.yaw), a.pitch - view.pitch) + a.d / 45; }
  private meet(e: V3, view: Aim, m: Mark): void {
    const a = towards(e, m.head.x, m.head.y, m.head.z), r = this.rng, x = angleDelta(view.yaw, a.yaw), y = a.pitch - view.pitch, k = data.off; this.who = m.id; this.was = null; this.ride = [0, 0]; this.away = 0;
    this.form = { at: this.t, snap: this.range(data.snap), settle: this.range(data.settle), err: [x * r.range(-k, k * 0.7) + r.gauss() * 0.3, y * r.range(-k, k) + x * r.range(-k, k) * 0.35 + r.gauss() * 0.2], noise: [0, 0] };
  }

  // ---------------------------------------------------------------- hands
  private press(c: Keys, bit: number): void { c.buttons |= bit; c.pressed |= bit; }
  private fight(g: Session, e: V3, view: Aim, c: Keys, m: Mark, own: readonly [number, number]): void {
    const f = this.form, a = g.arms, w = inHand(a).w, up = m[this.sights.get(m.id)!.part], at = towards(e, up.x, up.y, up.z), d = at.d, to = [angleDelta(view.yaw, at.yaw), at.pitch - view.pitch] as const;
    // ---- the player knows better
    const turned = Math.hypot(own[0], own[1]); if (turned > 0.02 && own[0] * to[0] + own[1] * to[1] < 0) this.away += turned; else this.away *= 0.9; if (this.away > data.away) { this.away = 0; this.free = this.t + data.free; this.rest(); return; }
    // ---- aim: the first guess is a little wrong and gets better, the hand trembles, the kick of the weapon is held down
    const k = Math.exp(-DT / f.settle), lens = a.zoom > 0 ? zoomFov(a, CAM.fovVertical) / CAM.fovVertical : 1, far = Math.min(1, 260 / d + 0.35) * lens; for (const i of [0, 1] as const) { f.err[i] *= k; f.noise[i] += (-f.noise[i] * 2.2 + this.rng.gauss() * data.wobble * 9) * DT; }
    if (this.was) { const r = [angleDelta(this.was.yaw, at.yaw) / DT, (at.pitch - this.was.pitch) / DT] as const; for (const i of [0, 1] as const) this.ride[i] += (r[i] - this.ride[i]) * 0.14; } this.was = { yaw: at.yaw, pitch: at.pitch };
    const [x, y] = this.hand.step(view.yaw, view.pitch, at.yaw + f.err[0] + f.noise[0] * far - a.punch[1], at.pitch + f.err[1] + f.noise[1] * far + a.punch[0], f.snap, data.turn * Math.max(0.35, lens) * this.soft(f.at), DT, [this.ride[0] * data.lead, this.ride[1] * data.lead]); this.add(view, x, y);
    // ---- the weapon for it: no blade over a distance, a pistol when there is no time to load
    if (w.melee) { if (d > 110) c.select ??= 1; return; } if (w.slot === 1 && inHand(a).mag === 0 && d < 650 && a.items.some((i) => i.w.slot === 2 && i.mag > 0)) { c.select ??= 2; this.drawn = true; return; }
    // ---- fire as soon as the weapon points about there
    const go = a.phase === 'ready' && this.hold <= 0 && Math.hypot(angleDelta(view.yaw, at.yaw) * Math.cos(at.pitch * DEG), at.pitch - view.pitch) < Math.max((Math.atan(5 / d) / DEG) * data.loose, data.near) + Math.hypot(a.punch[0], a.punch[1]); if (go) { if (!this.firing) this.press(c, B.FIRE); else c.buttons |= B.FIRE; } this.firing = go && w.auto;
  }
  /** In the middle of a spin: whoever comes by near enough is hit. */
  private passing(g: Session, e: V3, view: Aim, c: Keys, all: readonly Mark[]): void {
    if (g.arms.phase !== 'ready' || inHand(g.arms).w.melee || this.hold > 0) return; for (const m of all) { const at = towards(e, m.head.x, m.head.y, m.head.z); if (Math.hypot(angleDelta(view.yaw, at.yaw), at.pitch - view.pitch) < data.pass && this.part(g, e, m)) { this.press(c, B.FIRE); return; } }
  }
  /** Towards the place where a hit has come from, until somebody is seen there. */
  private turnRound(e: V3, view: Aim, own: readonly [number, number]): void {
    const a = this.alarm; if (!a || this.t < a.at) return; const at = towards(e, a.from.x, a.from.y, a.from.z + 50), k = Math.min(at.d, 400) / Math.max(1, at.d) / DEG, yaw = at.yaw + a.off[0] * k * 2, pitch = at.pitch + a.off[1] * k, dx = angleDelta(view.yaw, yaw);
    if (this.t - a.at > data.startled || this.t < this.free || (Math.abs(own[0]) > 0.25 && own[0] * dx < 0) || Math.hypot(dx, pitch - view.pitch) < 2.5) { this.alarm = null; this.hand.rest(); return; } const [x, y] = this.hand.step(view.yaw, view.pitch, yaw, pitch, 13, data.turn * this.soft(a.at), DT); this.add(view, x, y);
  }
  /** No hand is at full speed at once. */
  private soft(since: number): number { return Math.min(1, 0.12 + (this.t - since) / data.start); }
  private add(view: Aim, x: number, y: number): void { const p = clamp(view.pitch + y, -CAM.pitchLimit, CAM.pitchLimit); this.step[0] = x; this.step[1] = p - view.pitch; view.yaw += x; view.pitch = p; }
  /** Nobody there: back to the weapon that is best, and a new magazine when little is left. */
  private calm(g: Session, c: Keys): void {
    const a = g.arms, h = inHand(a), before = this.quiet; this.quiet += DT; const once = (at: number): boolean => before < at && this.quiet >= at; if (a.phase !== 'ready' || c.buttons & B.FIRE) return;
    if (this.drawn && once(0.5)) { this.drawn = false; c.select ??= 1; } else if (once(data.quiet) && h.w.mag && h.mag < h.w.mag * 0.35) this.press(c, B.RELOAD);
  }
}
