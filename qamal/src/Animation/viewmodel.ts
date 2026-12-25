/** Plays first-person clips and adds the living layers: recoil, sway, bob, breathing, jumps and landings. */
import graspData from '../Config/grasp.json' with { type: 'json' };
import { blendPose, FIST, newPose, OPEN, PINCH, POINT, RELAX, type HandPose } from '../Models/hand.ts';
import { EXTRA_HOLDS, HOLDS, type HandAt } from '../Models/weapons/holds.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { idleClip, type Clip, type HandKey, type Key } from './clips.ts';
import { damp, euler, smooth01, Xf } from './xf.ts';

const GRASP = graspData as unknown as Record<string, Record<string, HandPose>>, NAMED: Record<string, HandPose> = { open: OPEN, relax: RELAX, point: POINT, pinch: PINCH, fist: FIST };
/** Places that do not depend on the weapon, in view space, for the left hand unless noted. */
const PLACES: Record<string, HandAt> = {
  low: { on: '', p: [3.5, 8.2, -17], q: euler(-100, -34, -20), pose: 'relax' },
  steady: { on: '', p: [9.5, 6.4, -9.4], q: euler(-140, -6, -30), pose: 'relax' },
};
/** Is it held with both hands? The other one comes to a grenade only for the pin. */
export const twoHands = (id: string): boolean => !!HOLDS[id]?.fore && !['smoke', 'flash', 'he', 'incendiary', 'decoy', 'molotov'].includes(id);
export interface Kick { back: number; up: number; roll: number; side: number }
export interface ViewInput {
  /** View angles, degrees. */ yaw: number; pitch: number; /** Velocity in the view's own axes: forward, left, up. */ vf: number; vl: number; vz: number;
  /** Stride phase 0..1 of the movement state and how strongly the player walks (0..1). */ phase: number; stride: number; grounded: boolean; crouch: number; /** 0..1 */ scope: number; dt: number;
}

/** Cubic through the keys with tangents from the neighbours; keys marked `s` are full stops. */
function curve(keys: readonly Key[], t: number, out: number[]): boolean {
  let i = 0; while (i < keys.length - 1 && keys[i + 1]!.t <= t) i++;
  const a = keys[i]!, b = keys[Math.min(keys.length - 1, i + 1)]!; if (a === b || t <= a.t) { for (let c = 0; c < 6; c++) out[c] = a.v[c]!; return a.show ?? true; }
  const p = keys[Math.max(0, i - 1)]!, n = keys[Math.min(keys.length - 1, i + 2)]!, h = b.t - a.t, u = (t - a.t) / h, u2 = u * u, u3 = u2 * u;
  for (let c = 0; c < 6; c++) {
    const ma = a.s || p === a ? 0 : (b.v[c]! - p.v[c]!) / (b.t - p.t), mb = b.s || n === b ? 0 : (n.v[c]! - a.v[c]!) / (n.t - a.t);
    out[c] = (2 * u3 - 3 * u2 + 1) * a.v[c]! + (u3 - 2 * u2 + u) * h * ma + (-2 * u3 + 3 * u2) * b.v[c]! + (u3 - u2) * h * mb;
  }
  let show = true; for (let j = 0; j <= i; j++) if (keys[j]!.show !== undefined) show = keys[j]!.show!; return show;
}
class Spring { x = 0; v = 0; k: number; d: number; constructor(k: number, d: number) { this.k = k; this.d = d; } step(dt: number, target = 0): number { const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((target - this.x) * this.k - this.v * this.d) * h; this.x += this.v * h; } return this.x; } }

export class ViewModel {
  id = ''; clip: Clip = idleClip(true); time = 0; rate = 1; private loop = false; private hasLeft = true;
  /** Resting place adjustments from the player's settings (forward, left, up). */
  offset: [number, number, number] = [0, 0, 0];
  /** Share of the usual swinging. */ swing = 1;
  onEvent: ((name: string) => void) | null = null; onDone: (() => void) | null = null;
  readonly gun = new Xf(); readonly hands = { r: { xf: new Xf(), pose: newPose(), show: true }, l: { xf: new Xf(), pose: newPose(), show: true } };
  readonly parts = new Map<string, { xf: Xf; show: boolean }>();
  /** The slide stays open after the last shot. */ locked = false; empty = false;
  private from: { gun: Xf; r: Xf; l: Xf; rp: HandPose; lp: HandPose; parts: Map<string, Xf> } | null = null; private blend = 1; private blendTime = 0.12;
  private rec = { x: new Spring(260, 24), z: new Spring(240, 23), pitch: new Spring(230, 20), roll: new Spring(180, 17), yaw: new Spring(180, 17) };
  private sway = { y: new Spring(120, 19), p: new Spring(120, 19), roll: new Spring(90, 15) }; private land = new Spring(150, 17); private air = new Spring(90, 16); private tilt = new Spring(60, 14); private lastYaw = NaN; private lastPitch = 0; private wasGrounded = true; private lastVz = 0;
  private cycle = 9; private cycleLen = 0.1; private breathe = 0; private bobAmt = 0;

  /** Switches the held item. The clip should be the drawing motion. */
  setWeapon(id: string, clip: Clip): void { this.id = id; this.hasLeft = twoHands(id); this.parts.clear(); if (id) for (const n of weaponModel(id).parts.keys()) this.parts.set(n, { xf: new Xf(), show: true }); this.locked = false; this.cycle = 9; this.from = null; this.blend = 1; this.start(clip, false); }
  /** Takes over what other hands are doing, in the middle of it: the same thing, the same motion, the same moment. */
  join(o: ViewModel): void {
    this.id = o.id; this.hasLeft = o.hasLeft; this.clip = o.clip; this.time = o.time; this.rate = o.rate; this.loop = o.loop; this.locked = o.locked; this.empty = o.empty; this.auto = o.auto; this.cycle = o.cycle; this.cycleLen = o.cycleLen; this.from = null; this.blend = 1;
    this.parts.clear(); for (const n of o.parts.keys()) this.parts.set(n, { xf: new Xf(), show: true });
  }
  /** After a jump to another place or into another body: nothing swings any more. */
  settle(): void { this.lastYaw = NaN; this.wasGrounded = true; this.lastVz = this.bobAmt = 0; for (const s of [...Object.values(this.rec), ...Object.values(this.sway), this.land, this.air, this.tilt]) s.x = s.v = 0; }
  play(clip: Clip, blend = 0.12, loop = false): void { this.snapshot(blend); this.start(clip, loop); }
  idle(blend = 0.16): void { this.play(idleClip(this.hasLeft), blend); }
  get busy(): boolean { return this.time < this.clip.dur && this.clip.gun.length > 1; }
  private start(c: Clip, loop: boolean): void { this.clip = c; this.time = 0; this.loop = loop; }
  private snapshot(t: number): void { this.from = { gun: this.gun.clone(), r: this.hands.r.xf.clone(), l: this.hands.l.xf.clone(), rp: newPose(this.hands.r.pose), lp: newPose(this.hands.l.pose), parts: new Map([...this.parts].map(([n, p]) => [n, p.xf.clone()])) }; this.blend = 0; this.blendTime = t; }

  /** A shot: springs take the kick and the action cycles. */
  shot(k: Kick, interval: number, last: boolean): void {
    const r = (Math.sin(this.breathe * 91.7) + Math.sin(this.breathe * 37.3)) * 0.5; this.rec.x.v -= k.back * 34; this.rec.z.v += k.up * 5; this.rec.pitch.v -= k.up * 62; this.rec.roll.v += k.roll * 60 * (r > 0 ? 1 : -1) * (0.6 + Math.abs(r) * 0.6); this.rec.yaw.v += k.side * 50 * r;
    this.cycle = 0; this.cycleLen = Math.min(0.11, interval * 0.8); this.locked = last;
  }
  update(i: ViewInput): void {
    const dt = i.dt, H = HOLDS[this.id]; if (!H) return;
    // ---- clip time and events
    const t0 = this.time / this.clip.dur; this.time += dt * this.rate; let t1 = this.time / this.clip.dur;
    for (const [t, name] of this.clip.ev) if (t >= t0 && t < t1 && (t > 0 || t0 === 0)) this.onEvent?.(name);
    if (t1 >= 1) { if (this.loop) { this.time %= this.clip.dur; t1 = this.time / this.clip.dur; } else { if (t0 < 1) { const d = this.onDone; this.onDone = null; d?.(); if (this.time / this.clip.dur < 1) t1 = this.time / this.clip.dur; } t1 = Math.min(1, t1); } }
    // ---- living layers
    if (Number.isNaN(this.lastYaw)) { this.lastYaw = i.yaw; this.lastPitch = i.pitch; }
    let dy = i.yaw - this.lastYaw; dy -= Math.round(dy / 360) * 360; const dp = i.pitch - this.lastPitch; this.lastYaw = i.yaw; this.lastPitch = i.pitch; const calm = (1 - i.scope * 0.8) * this.swing, lim = (x: number, m: number): number => Math.max(-m, Math.min(m, x)), rate = dt > 0 ? 1 / dt : 0;
    const sy = this.sway.y.step(dt, lim(-dy * rate * 0.0052, 1.25)) * calm, sp = this.sway.p.step(dt, lim(dp * rate * 0.0052, 1.0)) * calm, sr = this.sway.roll.step(dt, lim(-dy * rate * 0.018, 4)) * calm;
    if (i.grounded && !this.wasGrounded) this.land.v -= lim(-this.lastVz * 0.055, 26); this.wasGrounded = i.grounded; this.lastVz = i.vz;
    const land = this.land.step(dt) * this.swing, air = this.air.step(dt, i.grounded ? 0 : lim(-i.vz * 0.0022, 0.8)) * this.swing, tilt = this.tilt.step(dt, lim(-i.vl / 250, 1.2) * 2.2) * this.swing;
    this.breathe += dt; this.bobAmt += ((i.grounded ? i.stride : 0) - this.bobAmt) * damp(9, dt); const w = i.phase * Math.PI * 2, bob = this.bobAmt * calm, by = Math.sin(w) * 0.34 * bob, bz = -Math.abs(Math.cos(w)) * 0.3 * bob + 0.15 * bob, br = Math.sin(this.breathe * 1.35), br2 = Math.sin(this.breathe * 0.81 + 1.3);
    const R = this.rec, rx = R.x.step(dt), rz = R.z.step(dt), rp = R.pitch.step(dt), rr = R.roll.step(dt), ry = R.yaw.step(dt);
    // ---- weapon
    curve(this.clip.gun, t1, V); const g = this.gun, run = this.bobAmt * (1 - i.crouch);
    g.pos(H.rest[0] + this.offset[0] + V[0]! + rx - run * 0.45 - Math.abs(sp) * 0.1, H.rest[1] + this.offset[1] + V[1]! + sy + by + i.crouch * 0.35, H.rest[2] + this.offset[2] + V[2]! + rz + sp + bz + land * 0.8 + air + br * 0.035 * calm - run * 0.16 + i.crouch * 0.3);
    Q1.rot(euler(H.rest[3] + V[3]! + rr + sr + tilt + by * 1.6 - i.crouch * 2.5, H.rest[4] + V[4]! + rp + sp * 1.6 - land * 1.3 - air * 2.4 + bz * 1.4 + br2 * 0.16 * calm, H.rest[5] + V[5]! + ry - sy * 1.5 + by * 1.1)); g.rot([Q1.qx, Q1.qy, Q1.qz, Q1.qw]);
    // ---- parts
    this.cycle += dt; const c = this.cycle / this.cycleLen, open = c < 0.3 ? smooth01(c / 0.3) : c < 1 ? 1 - smooth01((c - 0.3) / 0.7) : 0;
    for (const [name, p] of this.parts) {
      const keys = this.clip.parts[name]; p.show = true; p.xf.pos(0, 0, 0).rot([0, 0, 0, 1]);
      if (keys) { p.show = curve(keys, t1, V); const o = weaponModel(this.id).parts.get(name)!.pivot; p.xf.rot(euler(V[3]!, V[4]!, V[5]!)); const q = p.xf.dir(-o[0], -o[1], -o[2], T3); p.xf.pos(o[0] + V[0]! + q[0]!, o[1] + V[1]! + q[1]!, o[2] + V[2]! + q[2]!); }
      else if (name === 'slide' || (name === 'bolt' && this.auto)) p.xf.pos(-H.travel * (this.locked && name === 'slide' ? Math.max(open, c > 0.3 ? 0.94 : 0) : open), 0, 0);
      else if (name === 'hammer') { const o = weaponModel(this.id).parts.get(name)!.pivot, a = this.locked ? 40 : 28 + open * 30 - (c < 0.06 ? 40 : 0); p.xf.rot(euler(0, -a, 0)); const q = p.xf.dir(-o[0], -o[1], -o[2], T3); p.xf.pos(o[0] + q[0]!, o[1] + q[1]!, o[2] + q[2]!); }
      else if (name === 'trigger' && c < 1.2) { const o = weaponModel(this.id).parts.get(name)!.pivot; p.xf.rot(euler(0, 14 * (1 - c / 1.2), 0)); const q = p.xf.dir(-o[0], -o[1], -o[2], T3); p.xf.pos(o[0] + q[0]!, o[1] + q[1]!, o[2] + q[2]!); }
      else if (name === 'belt') { p.show = !this.empty; p.xf.pos(0, (open * -0.3), 0); }
      else if (name === 'shell' || name === 'flame') p.show = false;
    }
    // ---- hands
    this.hand('r', this.clip.rh, t1); this.hand('l', this.clip.lh, t1);
    // ---- cross-fade from the interrupted pose
    if (this.from && this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / this.blendTime); const f = this.from, s = smooth01(this.blend); g.lerp(f.gun, g, s); this.hands.r.xf.lerp(f.r, this.hands.r.xf, s); this.hands.l.xf.lerp(f.l, this.hands.l.xf, s);
      blendPose(f.rp, this.hands.r.pose, s, this.hands.r.pose); blendPose(f.lp, this.hands.l.pose, s, this.hands.l.pose); for (const [n, p] of this.parts) { const q = f.parts.get(n); if (q && p.show) p.xf.lerp(q, p.xf, s); }
    }
  }
  /** Self-loading weapons move their bolt with every shot. */ auto = true;
  private hand(side: 'r' | 'l', keys: readonly HandKey[], t: number): void {
    let i = 0; while (i < keys.length - 1 && keys[i + 1]!.t <= t) i++; const a = keys[i]!, b = keys[Math.min(keys.length - 1, i + 1)]!, h = this.hands[side];
    this.place(a, h.xf, PA); if (a === b || t <= a.t) { copyPose(PA, h.pose); return; }
    const u = smooth01((t - a.t) / (b.t - a.t)); this.place(b, X2, PB); h.xf.lerp(h.xf, X2, u);
    // hands travel in a slight arc and open on the way
    if (a.at !== b.at) { const arc = Math.sin(u * Math.PI); h.xf.z -= arc * 0.7; h.xf.x -= arc * 0.5; blendPose(PA, PB, u, h.pose); const o = arc * 0.45; if (a.at !== 'low' && b.at !== 'low') blendPose(h.pose, RELAX, o, h.pose); } else blendPose(PA, PB, u, h.pose);
  }
  private place(k: HandKey, out: Xf, pose: HandPose): void {
    const H = HOLDS[this.id]!, own = k.at === 'shell' ? H.mag : k.at === 'keys' || k.at === 'belt' ? EXTRA_HOLDS[this.id]?.[k.at] : (H as unknown as Record<string, HandAt | null | undefined>)[k.at], h = own ?? PLACES[k.at] ?? PLACES.low!;
    out.pos(h.p[0], h.p[1], h.p[2]).rot(h.q); if (k.v) { out.x += k.v[0]; out.y += k.v[1]; out.z += k.v[2]; }
    if (h.on) { const p = this.parts.get(h.on); if (p && (h.on !== 'slide' || this.clip.parts.slide)) out.mul(p.xf, out); out.mul(this.gun, out); }
    copyPose(k.pose ? NAMED[k.pose]! : h.pose ? NAMED[h.pose]! : (GRASP[this.id]?.[k.at === 'shell' ? 'mag' : k.at] ?? RELAX), pose);
  }
  /** Part placement for the renderer, in view space. */
  readonly partAt = (name: string, out: Xf): boolean => { const p = this.parts.get(name); if (!p || !p.show) return false; out.mul(this.gun, p.xf); return true; };
  /** A point of the weapon (muzzle, ejection port) in view space. */
  point(x: number, y: number, z: number, out: number[] = [0, 0, 0]): number[] { return this.gun.point(x, y, z, out); }
}
const V = [0, 0, 0, 0, 0, 0], T3 = [0, 0, 0], Q1 = new Xf(), X2 = new Xf(), PA = newPose(), PB = newPose(), copyPose = (a: HandPose, b: HandPose): void => { for (let i = 0; i < 15; i++) b.c[i] = a.c[i]!; for (let i = 0; i < 5; i++) b.s[i] = a.s[i]!; };
