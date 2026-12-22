/** Draws the practice dummies and the rails they ride on. */
import * as THREE from 'three';
import { axisAngle, Xf } from '../Animation/xf.ts';
import type { Dummy } from '../Game/dummies.ts';
import { DUMMY_LOOKS, dummyModel, railModel } from '../Models/dummy.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';

/** Farther away a dummy is a handful of pixels and needs no shadow of its own. */
const SHADOW_AT = 1100;
interface Item { d: Dummy; body: THREE.Mesh; base: THREE.Mesh; mat: THREE.RawShaderMaterial; still: THREE.Mesh | null; /** Places at the last two ticks. */ a: Xf; b: Xf }

export class DummyView {
  readonly items: Item[] = []; private g: GameRenderer; private geo: THREE.BufferGeometry[] = []; private depth: THREE.RawShaderMaterial; private still = new THREE.Group();
  constructor(g: GameRenderer, layer: LayerOf, dummies: readonly Dummy[]) {
    this.g = g; this.depth = g.mats.depth({}, {}); const looks = Array.from({ length: DUMMY_LOOKS }, (_, v) => this.keep(kitGeometry(dummyModel(v).body, layer))), foot = [this.keep(kitGeometry(dummyModel(0).base, layer)), this.keep(kitGeometry(dummyModel(0, true).base, layer))];
    for (const d of dummies) {
      const mat = g.mats.objectMaterial(), body = rawMesh(looks[d.id % looks.length]!, mat), base = rawMesh(foot[d.spot.to ? 1 : 0]!, mat); let still: THREE.Mesh | null = null;
      for (const m of [body, base]) { m.userData.cast = true; m.userData.depth = this.depth; m.frustumCulled = true; g.dynamic.add(m); }
      if (d.spot.to) { const dx = d.spot.to[0] - d.spot.x, dy = d.spot.to[1] - d.spot.y, len = Math.hypot(dx, dy), rm = g.mats.objectMaterial(); still = rawMesh(this.keep(kitGeometry(railModel(len), layer)), rm); setXf(still, new Xf(d.spot.x, d.spot.y, d.pos.z).rot(axisAngle(0, 0, 1, (Math.atan2(dy, dx) * 180) / Math.PI))); g.lightObject(rm, d.spot.x + dx / 2, d.spot.y + dy / 2, d.pos.z + 12); still.frustumCulled = true; this.still.add(still); }
      this.items.push({ d, body, base, mat, still, a: d.xf.clone(), b: d.xf.clone() });
    }
    this.still.matrixAutoUpdate = false; g.scene.add(this.still);
  }
  private keep(x: THREE.BufferGeometry): THREE.BufferGeometry { this.geo.push(x); return x; }
  /** After every tick. */
  tick(): void { for (const i of this.items) { i.a.copy(i.b); i.b.copy(i.d.xf); } }
  /** `alpha` is the place of the picture between the last two ticks. */
  update(cam: { x: number; y: number; z: number }, alpha = 1): void {
    for (const { d, body, base, mat, a, b } of this.items) {
      BODY.lerp(a, b, alpha); setXf(body, BODY); const far = Math.hypot(BODY.x - cam.x, BODY.y - cam.y), yaw = d.spot.to ? (Math.atan2(d.spot.to[1] - d.spot.y, d.spot.to[0] - d.spot.x) * 180) / Math.PI : d.yaw; setXf(base, FOOT.pos(BODY.x, BODY.y, BODY.z).rot(axisAngle(0, 0, 1, yaw))); body.userData.cast = base.userData.cast = far < SHADOW_AT;
      const c = BODY.point(0, 0, 44, MID); this.g.lightObject(mat, c[0]!, c[1]!, c[2]! + 4);
    }
  }
  dispose(): void { for (const i of this.items) { this.g.dynamic.remove(i.body, i.base); i.mat.dispose(); } this.g.scene.remove(this.still); for (const x of this.geo) x.dispose(); }
}
const FOOT = new Xf(), BODY = new Xf(), MID = [0, 0, 0];
