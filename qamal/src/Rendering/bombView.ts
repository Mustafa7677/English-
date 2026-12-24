/** Draws the bomb: on the ground, planted, or on the back of whoever brings it. It glows, and more so with every beep. */
import * as THREE from 'three';
import { axisAngle, Xf } from '../Animation/xf.ts';
import type { Fighter } from '../Game/fighter.ts';
import { Match } from '../Game/match.ts';
import type { Stage } from '../Game/session.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { clamp, damp, DEG, type V3 } from '../Physics/vec.ts';
import type { LayerOf } from './meshBuffers.ts';
import { partGeometry, PartMeshes, type PartGeometry } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';

/** Its light while nothing happens, at a beep, and when it has been defused; and how fast it goes out, per second. */
const GLOW = { rest: 2.4, beep: 30, dead: 0.05 }, FADE = 9;
/** On the ground it is drawn larger than in the hand, and the more so the farther away it is, or nobody would find it: so many times, from this distance on, HU, and at most. */
const LARGE = 1.35, SMALL = 300, LARGEST = 2.6;

export class BombView {
  private g: GameRenderer; private stage: Stage; private back: (f: Fighter, out: Xf) => boolean; private shape: PartGeometry; private mat: THREE.RawShaderMaterial; private parts: PartMeshes; private lit = 0; private at = new Xf(); private one = new Xf();
  /** `back`: puts it on the back of somebody; false when they are not in the picture. */
  constructor(g: GameRenderer, layer: LayerOf, stage: Stage, back: (f: Fighter, out: Xf) => boolean) { this.g = g; this.stage = stage; this.back = back; this.shape = partGeometry(weaponModel('resonator', g.q.dynShadow > 0 ? 0 : 1), layer); this.mat = g.mats.objectMaterial(); this.parts = new PartMeshes(this.shape, this.mat); this.parts.group.visible = false; g.scene.add(this.parts.group); }
  beep(): void { this.lit = 1; }
  /** Finds the place where it is seen; false when it is out of sight. */
  private find(): boolean {
    const { game } = this.stage, s = game instanceof Match ? game.siege : null; if (!s) return false; const b = s.bomb; if (b.by) return b.by.kind !== 'me' && !b.by.works && this.back(b.by, this.at);
    if (s.stage === 'ready' || s.stage === 'warm' || s.cause === 'blown') return false; this.at.pos(b.p.x, b.p.y, b.p.z).rot(axisAngle(0, 0, 1, b.yaw - 90)); return true;
  }
  private put(k: number): void { for (const [name, p] of this.shape) this.parts.place(name, this.one.pos(p.pivot[0] * k, p.pivot[1] * k, p.pivot[2] * k).rot([0, 0, 0, 1]).mul(this.at, this.one), true, k); }
  /** Call for every picture, when the people are in their places. */
  update(cam: V3, dt: number): void {
    this.lit *= Math.exp(-FADE * dt); const shown = (this.parts.group.visible = this.find()), a = this.at; if (!shown) return; const m = this.stage.game as Match, carried = !!m.siege!.bomb.by; this.put(carried ? 1 : clamp((Math.hypot(a.x - cam.x, a.y - cam.y, a.z - cam.z) / SMALL) * LARGE, LARGE, LARGEST));
    const u = this.mat.uniforms.uGlow!, dead = m.siege!.cause === 'defused', to = dead ? GLOW.dead : GLOW.rest + GLOW.beep * this.lit; u.value = dead ? u.value + (to - u.value) * damp(6, dt) : to; this.g.lightObject(this.mat, a.x, a.y, a.z + 6);
  }
  /** Shows it before the eyes, so that the graphics card knows it before it is needed. */
  rehearse(cam: V3 & { yaw: number }): void { this.at.pos(cam.x + Math.cos(cam.yaw * DEG) * 70, cam.y + Math.sin(cam.yaw * DEG) * 70, cam.z - 6).rot([0, 0, 0, 1]); this.put(1); this.parts.group.visible = true; }
  dispose(): void { this.g.scene.remove(this.parts.group); for (const p of this.shape.values()) p.geo.dispose(); this.mat.dispose(); }
}
