import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Handling } from '../Animation/handling.ts';
import { FirstPerson } from '../Client/firstPerson.ts';
import { CAM, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { ATTACK } from '../Game/siege.ts';
import { unpackModel, type ModelFile } from '../Models/modelFile.ts';
import { WEAR, type Look } from '../Models/wear.ts';
import { HOLDS } from '../Models/weapons/holds.ts';
import { DEG, dist, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import type { GameRenderer } from '../Rendering/renderer.ts';
import { inHand, newArms } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

const arms = (look: Look): ModelFile => unpackModel(gunzipSync(readFileSync(new URL(`../../public/models/arms-${look}.bin`, import.meta.url)))), ARMS = { att: arms('att'), def: arms('def') };
/** The eyes and hands of the player in a round, in front of a renderer that only takes things. */
class Eyes {
  readonly p = new Pilot().go(); readonly first: FirstPerson; readonly mate: Fighter; readonly hands = new Handling();
  constructor() {
    const g = { mats: { objectMaterial: () => new THREE.RawShaderMaterial() }, viewScene: new THREE.Group(), lightObject: () => {} } as unknown as GameRenderer; this.first = new FirstPerson(g, () => 0, ARMS, { game: this.p.m }); this.mate = this.p.side(ATTACK).find((f) => f !== this.p.m.me)!;
    this.p.put(this.p.m.me, v3(-350, -1300, 0)).put(this.mate, v3(-350, -1600, 0)); this.arm('qasqyr', 'tulki', 'qanjar'); this.see(0.1);
  }
  /** What the other one has, the first of it in the hands. */
  arm(...ids: string[]): void { const a = (this.mate.arms = newArms(ids.map(weapon))); a.phase = 'ready'; this.hands.vm.setWeapon(ids[0]!, { ...this.first.hands.vm.clip }); this.hands.vm.idle(0); }
  see(sec: number): this { for (let t = 0; t < sec - 1e-6; t += DT) { this.first.tick(); const f = this.first.who ?? this.p.m.me; this.first.frame(f.yaw, f.pitch, 1, DT); } return this; }
}

describe('the eyes and hands in the picture', () => {
  it('are those of the player at first', () => { const e = new Eyes(), { me } = e.p.m; expect(e.first.who).toBeNull(); expect(dist(e.first.cam, eyePos(me.player))).toBeLessThan(0.5); expect(e.first.weaponId).toBe(inHand(me.arms).w.id); });
  it('may be those of somebody else, with their weapon in the hands at once', () => {
    const e = new Eyes(); e.mate.yaw = 33; e.mate.pitch = 12; e.first.sit(e.mate, e.hands); e.see(DT); expect(e.first.who).toBe(e.mate); expect(dist(e.first.cam, eyePos(e.mate.player)), 'no way from one to the other').toBeLessThan(0.5); expect([e.first.cam.yaw, e.first.cam.pitch]).toEqual([33, 12]); expect([e.first.weaponId, e.first.hands.vm.id]).toEqual(['qasqyr', 'qasqyr']); expect(e.first.armsVisible).toBe(true); expect(e.first.hands.vm.offset).toEqual([1, 0, 0]);
  });
  it('wear the sleeves and gloves of the side that is playing, or that is watched', () => {
    const e = new Eyes(), { me } = e.p.m, { rig } = e.first, worn = (): THREE.BufferGeometry[] => { e.see(DT); e.first.draw(); const l: THREE.BufferGeometry[] = []; rig.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.visible && m.material === rig.gloveMat) l.push(m.geometry); }); return l; };
    const red = (g: THREE.BufferGeometry, look: Look): boolean => { const t = g.getAttribute('aTm').array, c = WEAR[look].sleeve.map((v) => Math.round(v * 102)); for (let i = 0; i < t.length; i += 4) if (c.every((v, k) => t[i + k] === v)) return true; return false; };
    const own = worn(); expect(own, 'two arms, not four').toHaveLength(2); expect(own.every((g) => red(g, 'att') && !red(g, 'def'))).toBe(true); me.look = 'def'; const other = worn(); expect(other).toHaveLength(2); expect(other.every((g) => red(g, 'def') && !red(g, 'att')), 'after the sides have changed').toBe(true);
    e.mate.look = 'att'; e.first.sit(e.mate, e.hands); expect(worn().every((g) => own.includes(g)), 'through the eyes of somebody else').toBe(true); e.first.sit(null); expect(worn().every((g) => other.includes(g))).toBe(true);
  });
  it('go on with what the other hands were doing', () => {
    const e = new Eyes(), w = weapon('qasqyr'); e.hands.on({ type: 'reload', w, dur: 2, empty: true }, e.mate.arms); for (let t = 0; t < 0.8; t += DT) e.hands.vm.update({ yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: DT }); const { vm } = e.first.hands, heard: string[] = []; e.first.sit(e.mate, e.hands); expect(vm.busy).toBe(true); expect(vm.clip.dur).toBeCloseTo(2, 6); expect(vm.time).toBeCloseTo(0.8, 1); vm.onEvent = (n) => heard.push(n); e.see(1.5); expect(vm.busy, 'and come to rest').toBe(false); expect(heard).toContain('magIn');
  });
  it('look through the scope of the other one', () => { const e = new Eyes(); e.arm('naizagai', 'qanjar'); e.first.sit(e.mate, e.hands); e.see(0.2); expect(e.first.fov).toBeCloseTo(CAM.fovVertical, 1); e.mate.arms.zoom = 1; e.see(0.5); expect(e.first.fov).toBeLessThan(45); expect([e.first.scope > 0.9, e.first.armsVisible]).toEqual([true, false]); e.first.sit(null); e.see(DT); expect(e.first.scope, 'the own eyes have none').toBeLessThan(0.1); expect(e.first.fov).toBeCloseTo(CAM.fovVertical, 1); });
  it('know how the other one moves, what blinds them, and how their weapon kicks', () => { const e = new Eyes(); e.first.sit(e.mate, e.hands); e.mate.player.vel = v3(50, 0, 0); e.mate.blind = 2; e.p.m.me.blind = 0; expect(e.first.vel.x).toBe(50); expect(e.first.blind).toBe(2); e.see(DT); const { pitch } = e.first.cam; e.mate.arms.punch[0] = 3; e.see(DT * 2); expect(pitch - e.first.cam.pitch).toBeCloseTo(3, 1); e.first.sit(null); expect([e.first.vel.x, e.first.blind]).toEqual([0, 0]); });
  it('sink with the other one who falls, and stand again when they are those of the next', () => {
    const e = new Eyes(), feet = e.mate.player.pos.z; e.first.sit(e.mate, e.hands); e.see(0.2); e.mate.dead = Infinity; e.first.fall(null); e.see(0.8); expect(e.first.cam.z - feet).toBeLessThan(14); expect(e.first.cam.roll).toBeGreaterThan(20); expect(e.first.armsVisible).toBe(false); const next = e.p.side(ATTACK).find((f) => f !== e.mate && f !== e.p.m.me)!; e.first.sit(next, e.hands); e.see(DT); expect(e.first.cam.z - next.player.pos.z).toBeGreaterThan(55); expect(Math.abs(e.first.cam.roll)).toBeLessThan(1);
  });
  it('hold the weapon in the left hand if the player likes that: everything is on the other side, as in a mirror', () => {
    const e = new Eyes(), { first } = e, side = (p: V3): number => { const a = (first.cam.yaw + 90) * DEG; return (p.x - first.cam.x) * Math.cos(a) + (p.y - first.cam.y) * Math.sin(a); }; first.sit(e.mate, e.hands); e.see(0.5); const right = side(first.muzzle), { port } = first, out = port.d.x * Math.cos((first.cam.yaw + 90) * DEG) + port.d.y * Math.sin((first.cam.yaw + 90) * DEG); expect(right, 'to the left of the middle is positive').toBeLessThan(0); expect(out).toBeLessThan(0);
    first.hold(true, false); e.see(0.05); expect(side(first.muzzle)).toBeCloseTo(-right, 1); const q = first.port; expect(q.d.x * Math.cos((first.cam.yaw + 90) * DEG) + q.d.y * Math.sin((first.cam.yaw + 90) * DEG), 'cases fly out there too').toBeGreaterThan(0); first.hold(false, false); e.see(0.05); expect(side(first.muzzle)).toBeCloseTo(right, 1);
  });
  it('are drawn as in a mirror then: hands and every part of the weapon, with their faces turned', () => {
    const e = new Eyes(), { first } = e; first.sit(e.mate, e.hands); e.see(0.3); const all = (): THREE.Matrix4[] => { first.draw(); const l: THREE.Matrix4[] = []; first.rig.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && o.visible) l.push(o.matrixWorld.clone()); }); return l; }, right = all(); expect(right.length).toBeGreaterThan(4); for (const m of right) expect(m.determinant()).toBeCloseTo(1, 5);
    first.hold(true, false); const left = all(), a = (first.cam.yaw + 90) * DEG, n = new THREE.Vector3(Math.cos(a), Math.sin(a), 0), at = new THREE.Vector3(first.cam.x, first.cam.y, first.cam.z); expect(left.length).toBe(right.length); for (const m of left) expect(m.determinant(), 'three.js turns the faces by this').toBeCloseTo(-1, 5);
    for (const [i, m] of left.entries()) { if (right[i]!.equals(new THREE.Matrix4())) continue; const p = new THREE.Vector3(8, 1, 2).applyMatrix4(right[i]!).sub(at), q = new THREE.Vector3(8, 1, 2).applyMatrix4(m).sub(at); expect(q.dot(n)).toBeCloseTo(-p.dot(n), 3); expect(q.z).toBeCloseTo(p.z, 3); }
  });
  it('take the weapon over into the other hand below the picture', () => {
    const e = new Eyes(), { first } = e; first.sit(e.mate, e.hands); e.see(0.5); const { z } = first.muzzle; first.hold(true, true); expect(first.left, 'not at once').toBe(false); let low = z, seen = false; for (let t = 0; t < 0.6; t += DT) { e.see(DT); if (first.left && !seen) { seen = true; expect(z - first.muzzle.z, 'it is out of sight then').toBeGreaterThan(5); } low = Math.min(low, first.muzzle.z); } expect(seen).toBe(true); expect(first.left).toBe(true); expect(first.muzzle.z).toBeCloseTo(z, 1);
  });
  it('swing less if the player wants them calm', () => {
    const most = (calm: boolean): number => { const e = new Eyes(), { first } = e; first.calm = calm; first.sit(e.mate, e.hands); e.see(0.3); let far = 0; for (let t = 0; t < 1; t += DT) { e.mate.yaw += 4; e.mate.player.vel = v3(0, 240, 0); e.mate.player.gait += 0.03; e.see(DT); far = Math.max(far, Math.abs(first.hands.vm.gun.y - HOLDS.qasqyr!.rest[1]!) + Math.abs(first.cam.roll)); } return far; }; const usual = most(false), calm = most(true); expect(calm).toBeLessThan(usual * 0.6); expect(calm, 'but they live').toBeGreaterThan(0.05);
  });
  it('are not begun anew as long as they are the same', () => { const e = new Eyes(); e.first.sit(e.mate, e.hands); e.see(0.1); e.first.fall(null); e.see(0.3); const { z } = e.first.cam; e.first.sit(e.mate, e.hands); e.see(DT); expect(e.first.cam.z).toBeLessThan(z + 0.5); });
});
