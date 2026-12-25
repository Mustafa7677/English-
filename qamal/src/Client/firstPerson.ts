/** The eyes and hands of the player, or of whoever is watched: camera, recoil, scope and the first-person arms. */
import { idleClip } from '../Animation/clips.ts';
import { Handling } from '../Animation/handling.ts';
import { twoHands } from '../Animation/viewmodel.ts';
import { damp, euler, Xf } from '../Animation/xf.ts';
import { CAM } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Stage } from '../Game/session.ts';
import type { ModelFile } from '../Models/modelFile.ts';
import { HOLDS } from '../Models/weapons/holds.ts';
import type { Look } from '../Models/wear.ts';
import { angleDelta, clamp, DEG, len2D, lerp, smooth, type V3 } from '../Physics/vec.ts';
import { EyeTrack } from '../Player/eye.ts';
import type { LayerOf } from '../Rendering/meshBuffers.ts';
import type { CameraState, GameRenderer } from '../Rendering/renderer.ts';
import { ViewRig } from '../Rendering/viewRig.ts';
import { inHand, zoomFov, type ArmsEvent } from '../Weapons/arms.ts';
import { Quake } from './quake.ts';

/** Vertical angle of the picture of the weapon. */
const VIEW_FOV = 54;
/** Whoever falls sees the town from here above the ground, after so many seconds. */
const LOW = 11, SINK = 0.55;
/** Seconds in which the weapon goes over into the other hand, how far it sinks for that, and what is left of its swinging if the player wants it calm. */
const OVER = 0.32, DROP = 13, CALM = 0.35;
/** Where the rag of a bottle burns, in the space of the bottle. */
const RAG = [0.5, 0, 4.9] as const;

export class FirstPerson {
  readonly hands = new Handling(); readonly rig: ViewRig; readonly eye = new EyeTrack(); readonly cam: CameraState = { x: 0, y: 0, z: 64, yaw: 90, pitch: 0, roll: 0, fov: CAM.fovVertical, viewFov: VIEW_FOV };
  /** Whose eyes and hands they are; null for the player's own. */ who: Fighter | null = null; /** The ground trembles. */ readonly quake = new Quake(); /** 0..1: how far the eye is behind the scope. */ scope = 0; fov = CAM.fovVertical; /** The left hand holds the weapon now. */ left = false; private want = false; private over = OVER;
  private g: GameRenderer; private stage: Stage; /** Seconds since the fall, and where the one who did it stood. */ private down = 0; private from: V3 | null = null; private was = { up: 0, left: 0, gait: 0 }; private now = { up: 0, left: 0, gait: 0 }; private dip = 0; private dipV = 0; private roll = 0; private rollV = 0; private xf = new Xf();

  constructor(g: GameRenderer, layer: LayerOf, arms: Readonly<Record<Look, ModelFile>>, stage: Stage) { this.g = g; this.stage = stage; this.rig = new ViewRig(g.mats, layer); for (const look of ['att', 'def'] as const) this.rig.setArms(arms[look], look); g.viewScene.add(this.rig.group); this.hands.vm.offset = [1, 0, 0]; this.reset(); }
  private get p(): Pick<Fighter, 'player' | 'arms' | 'dead' | 'blind' | 'look'> { return this.who ?? this.stage.game; }
  /** How they move, and the seconds until they see again after a flash. */
  get vel(): V3 { return this.p.player.vel; }
  get blind(): number { return this.p.blind; }
  /** Goes over into somebody else, whose hands are doing what `hands` do, or (null) back into the player. */
  sit(f: Fighter | null, hands?: Handling): void {
    if (f === this.who) return; this.who = f; this.scope = this.roll = this.rollV = 0; this.fov = CAM.fovVertical; const { vm } = this.hands, { w } = inHand(this.p.arms);
    if (hands) this.hands.join(hands); else { vm.setWeapon(w.id, idleClip(twoHands(w.id))); vm.auto = w.time.cycle === undefined; vm.onDone = null; } vm.settle(); this.rig.setWeapon(vm.id); this.reset();
  }
  /** After a jump to another place. */
  reset(): void { this.eye.reset(this.p.player); this.dip = this.dipV = this.down = 0; this.from = null; this.quake.rest(); this.snap(); this.snap(); }
  private snap(): void { Object.assign(this.was, this.now); const a = this.p.arms; this.now.up = a.punch[0]; this.now.left = a.punch[1]; this.now.gait = this.p.player.gait; }
  onArms(e: ArmsEvent): void { this.hands.on(e, this.p.arms); if (e.type === 'draw') this.rig.setWeapon(e.w.id); if (e.type === 'fire') this.rollV += e.w.kick.roll * (Math.sin(this.p.arms.shots * 12.9898) > 0 ? 9 : -9); }
  /** The bomb is planted or defused with these hands; the next weapon that is drawn ends it. */
  work(what: 'plant' | 'defuse'): void { this.hands.work(what); this.rig.setWeapon(this.hands.vm.id); }
  onLand(speed: number): void { this.dipV -= Math.min(5.5, speed * CAM.landDip) * 16; }
  /** The player falls; the eyes turn to whoever did it. */
  fall(from: V3 | null): void { this.down = 1e-6; this.from = from; }
  /** The hand that shall hold the weapon: `slowly` it goes over below the picture, else it is there at once. */
  hold(left: boolean, slowly: boolean): void { if (left === this.want) return; this.want = left; if (slowly) this.over = this.over < OVER / 2 ? this.over : Math.max(0, OVER - this.over); else { this.left = left; this.over = OVER; } }
  set calm(yes: boolean) { this.hands.vm.swing = yes ? CALM : 1; }
  /** After every tick. */
  tick(): void { this.eye.update(this.p.player); this.snap(); }

  /** Everything that moves between ticks. */
  frame(yaw: number, pitch: number, alpha: number, dt: number): CameraState {
    const p = this.p, s = p.player, c = this.cam, vm = this.hands.vm, e = this.eye.at(alpha), up = lerp(this.was.up, this.now.up, alpha), left = lerp(this.was.left, this.now.left, alpha);
    for (let t = dt; t > 1e-6; t -= 0.008) { const h = Math.min(t, 0.008); this.dipV += (-this.dip * 210 - this.dipV * 24) * h; this.dip += this.dipV * h; this.rollV += (-this.roll * 260 - this.rollV * 22) * h; this.roll += this.rollV * h; }
    const fov = p.dead > 0 ? CAM.fovVertical : zoomFov(p.arms, CAM.fovVertical), zoomed = p.arms.zoom > 0 && p.dead <= 0; this.scope += ((zoomed ? 1 : 0) - this.scope) * damp(zoomed ? 22 : 16, dt); this.fov += (fov - this.fov) * damp(26, dt); if (Math.abs(fov - this.fov) < 0.05) this.fov = fov;
    if (this.over < OVER) { this.over += dt; if (this.over >= OVER / 2) this.left = this.want; } vm.offset[2] = this.over < OVER ? -DROP * Math.sin((this.over / OVER) * Math.PI) : 0;
    c.x = e.x; c.y = e.y; c.z = e.z + this.dip * vm.swing; c.yaw = yaw + left; c.pitch = clamp(pitch - up, -CAM.pitchLimit, CAM.pitchLimit); c.fov = this.fov;
    const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG), vf = s.vel.x * cy + s.vel.y * sy, vl = -s.vel.x * sy + s.vel.y * cy, run = clamp(len2D(s.vel) / 225, 0, 1); c.roll = this.roll * (1 - this.scope) - clamp(vl / 260, -1, 1) * 0.5 * vm.swing;
    const gait = lerp(this.was.gait, this.now.gait, alpha); vm.update({ yaw, pitch, vf, vl, vz: s.vel.z, phase: gait - Math.floor(gait), stride: run, grounded: s.onGround || s.onLadder, crouch: s.duck, scope: this.scope, dt });
    if (this.down > 0) this.sink(c, dt); const q = this.quake; q.step(dt); c.x += q.x; c.y += q.y; c.z += q.z; c.roll += q.roll * (1 - this.scope * 0.7); this.xf.pos(c.x, c.y, c.z).rot(euler(c.roll, c.pitch, c.yaw)); return c;
  }
  private sink(c: CameraState, dt: number): void {
    this.down += dt; const k = smooth(this.down / SINK), t = smooth((this.down - 0.2) / 0.7), feet = this.p.player.pos.z, o = this.from; c.z = lerp(c.z, Math.min(c.z, feet + LOW), k); c.roll += 24 * k; c.fov = lerp(c.fov, CAM.fovVertical, k);
    if (o) { const dx = o.x - c.x, dy = o.y - c.y; c.yaw += angleDelta(c.yaw, Math.atan2(dy, dx) / DEG) * t; c.pitch = lerp(c.pitch, clamp(-Math.atan2(o.z + 45 - c.z, Math.hypot(dx, dy)) / DEG, -50, 20), t); } else c.pitch = lerp(c.pitch, -12, t);
  }
  /** The weapon stays out of the picture while the eye is at the scope. */
  get armsVisible(): boolean { return this.scope < 0.6 && this.p.dead <= 0; }
  draw(): void { const c = this.cam; this.g.lightObject(this.rig.gloveMat, c.x, c.y, c.z); this.g.lightObject(this.rig.gunMat, c.x, c.y, c.z); this.rig.wear(this.p.look); this.rig.draw(this.xf, this.hands.vm.hands, this.hands.vm.partAt, this.left); }

  /** World place of a point of the weapon such that it appears where the weapon is drawn, although both pictures have different angles. */
  private place(p: readonly number[], depth: number): V3 {
    const v = this.hands.vm.point(p[0]!, p[1]!, p[2]!, V), k = Math.tan((this.cam.fov / 2) * DEG) / Math.tan((VIEW_FOV / 2) * DEG), f = v[0]! * depth, w = this.xf.point(f, v[1]! * k * depth * (this.left ? -1 : 1), v[2]! * k * depth, W); return { x: w[0]!, y: w[1]!, z: w[2]! };
  }
  get muzzle(): V3 { return this.place(HOLDS[this.hands.vm.id]?.muzzle ?? [20, 0, 0], 1); }
  /** The top of a burning rag in the hand, or nothing. */
  get flame(): V3 | null { return this.armsVisible && this.hands.vm.parts.get('flame')?.show ? this.place(RAG, 1) : null; }
  /** Where a case leaves the weapon, and its direction. */
  get port(): { p: V3; d: V3 } { const e = HOLDS[this.hands.vm.id]?.eject ?? [6, -1, 1, 0, -1, 0.4], p = this.place(e, 1), g = this.hands.vm.gun.dir(e[3]!, e[4]!, e[5]!, V), d = this.xf.dir(g[0]!, this.left ? -g[1]! : g[1]!, g[2]!, W); return { p, d: { x: d[0]!, y: d[1]!, z: d[2]! } }; }
  /** Muzzle in view space, for the flash that is drawn together with the weapon. */
  get tracerFrom(): V3 { return this.scope > 0.5 ? { x: this.cam.x, y: this.cam.y, z: this.cam.z - 6 } : this.muzzle; }
  get weaponId(): string { return inHand(this.p.arms).w.id; }
}
const V = [0, 0, 0], W = [0, 0, 0];
