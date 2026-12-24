import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Handling } from '../Animation/handling.ts';
import { FirstPerson } from '../Client/firstPerson.ts';
import { CAM, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { ATTACK } from '../Game/siege.ts';
import { unpackModel } from '../Models/modelFile.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import type { GameRenderer } from '../Rendering/renderer.ts';
import { inHand, newArms } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

const ARMS = unpackModel(gunzipSync(readFileSync(new URL('../../public/models/arms-att.bin', import.meta.url))));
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
  it('go on with what the other hands were doing', () => {
    const e = new Eyes(), w = weapon('qasqyr'); e.hands.on({ type: 'reload', w, dur: 2, empty: true }, e.mate.arms); for (let t = 0; t < 0.8; t += DT) e.hands.vm.update({ yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: DT }); const { vm } = e.first.hands, heard: string[] = []; e.first.sit(e.mate, e.hands); expect(vm.busy).toBe(true); expect(vm.clip.dur).toBeCloseTo(2, 6); expect(vm.time).toBeCloseTo(0.8, 1); vm.onEvent = (n) => heard.push(n); e.see(1.5); expect(vm.busy, 'and come to rest').toBe(false); expect(heard).toContain('magIn');
  });
  it('look through the scope of the other one', () => { const e = new Eyes(); e.arm('naizagai', 'qanjar'); e.first.sit(e.mate, e.hands); e.see(0.2); expect(e.first.fov).toBeCloseTo(CAM.fovVertical, 1); e.mate.arms.zoom = 1; e.see(0.5); expect(e.first.fov).toBeLessThan(45); expect([e.first.scope > 0.9, e.first.armsVisible]).toEqual([true, false]); e.first.sit(null); e.see(DT); expect(e.first.scope, 'the own eyes have none').toBeLessThan(0.1); expect(e.first.fov).toBeCloseTo(CAM.fovVertical, 1); });
  it('know how the other one moves, what blinds them, and how their weapon kicks', () => { const e = new Eyes(); e.first.sit(e.mate, e.hands); e.mate.player.vel = v3(50, 0, 0); e.mate.blind = 2; e.p.m.me.blind = 0; expect(e.first.vel.x).toBe(50); expect(e.first.blind).toBe(2); e.see(DT); const { pitch } = e.first.cam; e.mate.arms.punch[0] = 3; e.see(DT * 2); expect(pitch - e.first.cam.pitch).toBeCloseTo(3, 1); e.first.sit(null); expect([e.first.vel.x, e.first.blind]).toEqual([0, 0]); });
  it('sink with the other one who falls, and stand again when they are those of the next', () => {
    const e = new Eyes(), feet = e.mate.player.pos.z; e.first.sit(e.mate, e.hands); e.see(0.2); e.mate.dead = Infinity; e.first.fall(null); e.see(0.8); expect(e.first.cam.z - feet).toBeLessThan(14); expect(e.first.cam.roll).toBeGreaterThan(20); expect(e.first.armsVisible).toBe(false); const next = e.p.side(ATTACK).find((f) => f !== e.mate && f !== e.p.m.me)!; e.first.sit(next, e.hands); e.see(DT); expect(e.first.cam.z - next.player.pos.z).toBeGreaterThan(55); expect(Math.abs(e.first.cam.roll)).toBeLessThan(1);
  });
  it('are not begun anew as long as they are the same', () => { const e = new Eyes(); e.first.sit(e.mate, e.hands); e.see(0.1); e.first.fall(null); e.see(0.3); const { z } = e.first.cam; e.first.sit(e.mate, e.hands); e.see(DT); expect(e.first.cam.z).toBeLessThan(z + 0.5); });
});
