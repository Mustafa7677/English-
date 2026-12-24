/**
 * Everybody except the player as the screen shows them: smooth between two ticks, with hands that work their weapon, and
 * falling when they fall. Whom a wall hides costs next to nothing.
 */
import { shiftOf } from '../Animation/carry.ts';
import { idleClip } from '../Animation/clips.ts';
import { twoHands } from '../Animation/viewmodel.ts';
import { BONE } from '../Animation/figure.ts';
import { Handling } from '../Animation/handling.ts';
import { Ragdoll } from '../Animation/ragdoll.ts';
import { euler, qmul, Xf } from '../Animation/xf.ts';
import { CAM, DT, LOB } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Stage } from '../Game/session.ts';
import type { Look } from '../Models/person.ts';
import { HOLDS } from '../Models/weapons/holds.ts';
import { MASK } from '../Physics/surfaces.ts';
import { angleDelta, approach, clamp, DEG, forwardVec, lerp, saturate, v3, wrap180, type V3 } from '../Physics/vec.ts';
import { eyeHeight } from '../Player/moveState.ts';
import type { Doll, Shade } from '../Rendering/peopleView.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import { inHand, type ArmsEvent } from '../Weapons/arms.ts';
import type { WeaponDef } from '../Weapons/defs.ts';

/** Whoever draws the bodies. */
export interface Dolls {
  add(look: Look): Doll | null; remove(d: Doll): void; hide(d: Doll): void; /** Soft dark spots on the ground. */ shade(list: readonly Shade[]): void; dispose(): void;
  place(d: Doll, weapon: string, gun: Xf, part: (name: string, out: Xf) => boolean, cam: { x: number; y: number; z: number }, light?: number): void;
}
/** One tick in the life of somebody. */
interface Still { x: number; y: number; z: number; yaw: number; pitch: number; eye: number; duck: number; vx: number; vy: number; vz: number; gait: number; ground: boolean }
/** Seconds for which somebody who fell stays, and until they have sunk into the ground. */
const STAY = 7, SINK = 1.5;
/** Steps higher than this are turned into a glide; the glide is never longer than this. HU. */
const STEP = 4.5, MOST = 26;
/** Moving shadows are drawn up to here, so bodies count although nobody sees them, HU. */
const SHADOW = 800;
/** Behind so much smoke nothing at all is left of somebody. */
const THICK = 5;

const still = (f: Fighter): Still => { const s = f.player; return { x: s.pos.x, y: s.pos.y, z: s.pos.z, yaw: f.yaw, pitch: f.pitch, eye: eyeHeight(s), duck: s.duck, vx: s.vel.x, vy: s.vel.y, vz: s.vel.z, gait: s.gait, ground: s.onGround || s.onLadder }; };
class Guest {
  readonly f: Fighter; doll: Doll | null = null; readonly hands = new Handling(); a: Still; b: Still; life: number; lag = 0; /** Time that the hands have not seen yet. */ owed = 0; /** In the picture and not behind a wall or thick smoke. */ open = false; /** Not behind any smoke that hides who it is. */ clear = false; near = false; readonly gun = new Xf(); /** Between feet and eyes of the last picture. */ readonly at = v3(); eye = 64;
  constructor(f: Fighter) { this.f = f; this.life = f.life; this.a = this.b = still(f); this.take(); }
  /** Has the weapon of the moment in the hands, without drawing it. */
  take(): void { const w = inHand(this.f.arms).w, vm = this.hands.vm; vm.setWeapon(w.id, idleClip(twoHands(w.id))); vm.offset = shiftOf(w.id); vm.auto = w.time.cycle === undefined; vm.onDone = null; }
  readonly part = (n: string, o: Xf): boolean => { const p = this.hands.vm.parts.get(n); if (!p?.show) return false; o.copy(p.xf); return true; };
}
interface Fallen { who: Fighter; doll: Doll; rag: Ragdoll; weapon: string; gun: Xf; t: number; floor: number }
const whole = (_: string, o: Xf): boolean => { o.pos(0, 0, 0).rot([0, 0, 0, 1]); return true; };

export class Crowd {
  /** The hands of somebody click, or throw a case out. */ onHands: (f: Fighter, name: string) => void = () => {}; /** Through whose eyes the player sees: they are not in the picture themselves. */ hidden: Fighter | null = null;
  private dolls: Dolls; private stage: Stage; private shadows: boolean; private guests = new Map<Fighter, Guest>(); private fallen: Fallen[] = []; private n = 0;
  constructor(dolls: Dolls, stage: Stage, shadows: boolean) { this.dolls = dolls; this.stage = stage; this.shadows = shadows; }

  private guest(f: Fighter): Guest { let g = this.guests.get(f); if (!g) { g = new Guest(f); g.hands.vm.onEvent = (n) => this.onHands(f, n); this.guests.set(f, g); } return g; }
  /** After every tick. */
  tick(): void {
    const now = this.stage.game.people; for (const [f, g] of this.guests) if (!now.includes(f)) { if (g.doll) this.dolls.remove(g.doll); this.guests.delete(f); }
    for (const f of now) {
      const g = this.guest(f), s = still(f); if (g.life !== f.life) { g.life = f.life; g.a = g.b = s; g.lag = 0; g.take(); continue; }
      const dz = s.z - g.b.z + g.lag; if (s.ground && g.b.ground && Math.abs(s.z - f.player.pos.z) < 1 && Math.abs(dz) > STEP) g.lag = clamp(g.lag - dz, -MOST, MOST); g.lag = approach(g.lag, 0, Math.max(CAM.stepSmoothSpeed, Math.abs(g.lag) * 9) * DT); s.z += g.lag; g.a = g.b; g.b = s;
    }
  }
  /** Somebody works a weapon. */
  on(f: Fighter, e: ArmsEvent): void { const g = this.guest(f); g.hands.on(e, f.arms); if (e.type === 'draw') g.hands.vm.offset = shiftOf(e.w.id); }
  /** Somebody plants the bomb or defuses it. */
  labour(f: Fighter, what: 'plant' | 'defuse'): void { const { hands } = this.guest(f); hands.work(what); hands.vm.offset = shiftOf(hands.vm.id); }
  /** Somebody falls: `dir` is where the last hit pushes. */
  fall(f: Fighter, w: WeaponDef | null, dir: V3, head: boolean): void {
    const g = this.guest(f), id = inHand(f.arms).w.id; g.doll ??= this.dolls.add(f.look); if (!g.doll) return; const doll = g.doll; this.pose(g, 1, 0); g.doll = null;
    const k = clamp(60 + (w ? w.damage * w.pellets : 30) * 1.7, 90, 270), rag = new Ragdoll(this.stage.game.world, doll.figure, doll.root, g.gun, HOLDS[id]?.muzzle[0] ?? 12, { ...f.player.vel }, v3(dir.x * k, dir.y * k, Math.max(dir.z, -0.2) * k + 20), head ? 'head' : 'chest', (f.id % 9973) + f.life);
    doll.root.rot([0, 0, 0, 1]); this.fallen.push({ who: f, doll, rag, weapon: this.stage.game.drops && !inHand(f.arms).w.melee ? '' : id, gun: g.gun.clone(), t: 0, floor: doll.root.z }); if (this.fallen.length > (this.shadows ? 8 : 4)) this.dolls.remove(this.fallen.shift()!.doll);
  }

  // ---------------------------------------------------------------- one picture
  draw(cam: CameraState, alpha: number, dt: number, aspect: number): void {
    const look = view(cam, aspect), dark: Shade[] = []; this.n++;
    for (const g of this.guests.values()) {
      const f = g.f; g.owed += dt; if (f.dead > 0) { if (g.doll) this.dolls.hide(g.doll); continue; }
      if (f === this.hidden) { g.open = g.near = g.clear = false; if (g.doll?.shown) this.dolls.hide(g.doll); this.work(g, alpha); this.middle(g, alpha); continue; }
      const p = g.b, near = Math.hypot(p.x - cam.x, p.y - cam.y), needed = this.shadows && near < SHADOW, ahead = look(p.x, p.y, p.z + 36, 60); if (!ahead) g.open = g.near = g.clear = false; else if (!g.near || (this.n + f.id) % 3 === 0) { g.near = true; const m = this.before(cam, p); g.open = m < THICK; g.clear = m <= LOB.blind; }
      if (!needed && !g.open) { if (g.doll?.shown) this.dolls.hide(g.doll); if (g.owed > 0.25) this.work(g, 1); this.middle(g, alpha); continue; }
      g.doll ??= this.dolls.add(f.look); if (!g.doll) continue; this.pose(g, alpha, g.owed); const { id, parts } = g.hands.vm; this.dolls.place(g.doll, parts.get('body')?.show === false ? '' : id, g.gun, g.part, cam); const s = this.shadeOf(g); if (s) dark.push(s);
    }
    for (const b of [...this.fallen]) {
      b.t += dt; if (b.t > STAY + SINK) { this.dolls.remove(b.doll); this.fallen.splice(this.fallen.indexOf(b), 1); continue; } b.rag.step(dt); const m = b.rag.middle; if (b.who === this.hidden || (!look(m.x, m.y, m.z, 60) && !this.shadows)) { this.dolls.hide(b.doll); continue; }
      const r = b.doll.root, down = Math.max(0, b.t - STAY) / SINK; r.z = b.floor; b.rag.pose(b.doll.figure, r, b.gun); r.z -= down * down * 16; b.gun.z -= down * down * 6; this.dolls.place(b.doll, b.weapon, b.gun, whole, cam, clamp(m.z - r.z + 6, 4, 60)); dark.push({ x: m.x, y: m.y, z: m.z - 5, r: 24, k: 0.7 * saturate(b.t / 0.8) * (1 - down) });
    }
    this.dolls.shade(dark);
  }
  /** Place of somebody between the last two ticks. */
  private middle(g: Guest, k: number): void { const { a, b } = g; g.at.x = lerp(a.x, b.x, k); g.at.y = lerp(a.y, b.y, k); g.at.z = lerp(a.z, b.z, k); g.eye = lerp(a.eye, b.eye, k); }
  /** Brings the hands up to date. */
  private work(g: Guest, k: number): void {
    const { a, b } = g, yaw = a.yaw + angleDelta(a.yaw, b.yaw) * k, c = Math.cos(yaw * DEG), n = Math.sin(yaw * DEG), gait = lerp(a.gait, b.gait, k);
    g.hands.vm.update({ yaw, pitch: lerp(a.pitch, b.pitch, k), vf: b.vx * c + b.vy * n, vl: -b.vx * n + b.vy * c, vz: b.vz, phase: gait - Math.floor(gait), stride: clamp(Math.hypot(b.vx, b.vy) / 225, 0, 1), grounded: b.ground, crouch: b.duck, scope: 0, dt: g.owed }); g.owed = 0;
  }
  private pose(g: Guest, k: number, dt: number): void {
    g.owed = dt; this.work(g, k); this.middle(g, k); const { a, b } = g, d = g.doll!, yaw = a.yaw + angleDelta(a.yaw, b.yaw) * k, c = Math.cos(yaw * DEG), n = Math.sin(yaw * DEG), vx = lerp(a.vx, b.vx, k), vy = lerp(a.vy, b.vy, k), w = inHand(g.f.arms).w;
    d.root.pos(g.at.x, g.at.y, g.at.z).rot(euler(0, 0, yaw)); d.figure.solve({ pitch: lerp(a.pitch, b.pitch, k), eye: g.eye, duck: lerp(a.duck, b.duck, k), vf: vx * c + vy * n, vl: -vx * n + vy * c, gait: lerp(a.gait, b.gait, k), ground: b.ground, way: w.slot > 2 ? 'blade' : w.slot === 2 ? 'short' : 'long' }, g.hands.vm); g.gun.mul(d.root, d.figure.gun);
  }
  /** How much smoke is before the part of somebody that is seen best; more than any smoke if walls hide all of them. */
  private before(c: V3, p: Still): number { let least = Infinity; const { world: w, air } = this.stage.game, smoky = air.clouds.length > 0, l = Math.hypot(p.x - c.x, p.y - c.y) || 1, sx = (-(p.y - c.y) / l) * 17, sy = ((p.x - c.x) / l) * 17; for (const [side, up] of LOOKS) { const q = v3(p.x + sx * side, p.y + sy * side, p.z + p.eye * up); if (!w.visible(c, q)) continue; if (!smoky) return 0; least = Math.min(least, air.murk(c, q)); if (least <= LOB.blind) break; } return least; }
  private shadeOf(g: Guest): Shade | null { const p = g.at; if (g.b.ground) return { x: p.x, y: p.y, z: p.z, r: 19, k: 1 }; const t = this.stage.game.world.ray(v3(p.x, p.y, p.z + 4), v3(p.x, p.y, p.z - 130), MASK.SHOT); return t.hit ? { x: p.x, y: p.y, z: t.end.z, r: 19 + (p.z - t.end.z) * 0.12, k: saturate(1 - (p.z - t.end.z) / 120) } : null; }

  // ---------------------------------------------------------------- places on somebody
  /** Where the shots of somebody leave the weapon. */
  muzzle(f: Fighter): V3 { const g = this.guests.get(f), m = HOLDS[inHand(f.arms).w.id]?.muzzle; if (g?.doll?.shown && m) { const q = g.gun.point(m[0], m[1], m[2], T); return v3(q[0], q[1], q[2]); } const p = f.player.pos, d = forwardVec(f.pitch, f.yaw); return v3(p.x + d.x * 26, p.y + d.y * 26, p.z + eyeHeight(f.player) + d.z * 26 - 3); }
  /** Where a case leaves the weapon of somebody who is seen from near. */
  port(f: Fighter, cam: V3): { p: V3; d: V3 } | null { const g = this.guests.get(f), e = HOLDS[inHand(f.arms).w.id]?.eject; if (!g?.doll?.shown || !e || Math.hypot(g.at.x - cam.x, g.at.y - cam.y) > 520) return null; const p = g.gun.point(e[0], e[1], e[2], T), at = v3(p[0], p[1], p[2]), d = g.gun.dir(e[3], e[4], e[5], T); return { p: at, d: v3(d[0], d[1], d[2]) }; }
  /** Can the player see somebody now? */
  seen(f: Fighter): boolean { return !!this.guests.get(f)?.clear && f.dead <= 0; }
  /** A point over the head, for a name. */
  top(f: Fighter): V3 | null { const g = this.guests.get(f); return g && f.dead <= 0 ? v3(g.at.x, g.at.y, g.at.z + g.eye + 13) : null; }
  /** Where the eyes of somebody are at a share `alpha` of the way between the last two ticks; null for whoever has fallen. */
  eyes(f: Fighter, alpha: number): V3 | null { const g = this.guests.get(f); if (!g || f.dead > 0) return null; this.middle(g, alpha); return v3(g.at.x, g.at.y, g.at.z + g.eye); }
  /** Where somebody looks at a share `alpha` of the way between the last two ticks, degrees. */
  look(f: Fighter, alpha: number): { yaw: number; pitch: number } { const { a, b } = this.guest(f); return { yaw: wrap180(a.yaw + angleDelta(a.yaw, b.yaw) * alpha), pitch: lerp(a.pitch, b.pitch, alpha) }; }
  /** What the hands of somebody are doing. */
  handsOf(f: Fighter): Handling { return this.guest(f).hands; }
  /** Place of the bomb on the back of somebody; false when they are not in the picture. */
  back(f: Fighter, out: Xf): boolean { const d = this.guests.get(f)?.doll; if (!d?.shown || f.dead > 0) return false; out.mul(d.root, d.figure.bones[BONE.chest]!); out.mul(out, PACK); return true; }
  /** Takes everybody away. */
  clear(): void { for (const g of this.guests.values()) if (g.doll) this.dolls.remove(g.doll); for (const b of this.fallen) this.dolls.remove(b.doll); this.guests.clear(); this.fallen = []; this.dolls.shade([]); }
  dispose(): void { this.clear(); this.dolls.dispose(); }
}
/** Points that say whether somebody is in sight: share of half the width, share of the height of the eyes. */
const LOOKS = [[0, 1], [0, 0.72], [1, 0.8], [-1, 0.8], [0, 0.35], [0.7, 0.1], [-0.7, 0.1]] as const, T = [0, 0, 0];
/** The bomb on somebody's back, against the bone of the chest: its upper side looks backwards, its keys down. */
const PACK = new Xf(-6.4, 0, 3.2).rot(qmul(euler(0, -90, 0), euler(0, 0, 90)));
/** Is a ball in the picture? */
function view(c: CameraState, aspect: number): (x: number, y: number, z: number, r: number) => boolean {
  const f = forwardVec(c.pitch, c.yaw), u = forwardVec(c.pitch - 90, c.yaw), s = v3(Math.sin(c.yaw * DEG), -Math.cos(c.yaw * DEG), 0), t = Math.tan((c.fov / 2) * DEG);
  return (x, y, z, r) => { const dx = x - c.x, dy = y - c.y, dz = z - c.z, a = dx * f.x + dy * f.y + dz * f.z; return a > -r && Math.abs(dx * s.x + dy * s.y) < Math.max(0, a) * t * aspect * 1.05 + r * 1.3 && Math.abs(dx * u.x + dy * u.y + dz * u.z) < Math.max(0, a) * t * 1.05 + r * 1.3; };
}
