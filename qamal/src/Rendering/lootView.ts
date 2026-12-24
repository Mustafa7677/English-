/** Draws what lies about on the ground: guns, grenades and tools that somebody has let go. */
import * as THREE from 'three';
import { Xf } from '../Animation/xf.ts';
import { DT } from '../Config/index.ts';
import { DOWN, type Thing } from '../Game/loot.ts';
import { Match } from '../Game/match.ts';
import type { Stage } from '../Game/session.ts';
import { MeshKit } from '../Models/meshKit.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { MASK } from '../Physics/surfaces.ts';
import { clamp, DEG, v3, type V3 } from '../Physics/vec.ts';
import { HIDDEN, lie, sizeOf, type Size } from './lying.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';

/** From this distance on, HU, something is drawn larger than it is, and at most so many times; small things are not seen farther than this, and cast no shadow from here on. */
const SMALL = 420, LARGEST = 1.7, GONE = { gun: 2600, small: 1100 }, SHADOW_AT = 620;
interface Shape { geo: THREE.BufferGeometry; size: Size }
interface Lying { mesh: THREE.Mesh; mat: THREE.RawShaderMaterial; n: V3; still: boolean; k: number }

export class LootView {
  private g: GameRenderer; private layer: LayerOf; private stage: Stage; private shapes = new Map<string, Shape>(); private shown = new Map<Thing, Lying>(); private idle: Lying[] = []; private depth: THREE.RawShaderMaterial;
  constructor(g: GameRenderer, layer: LayerOf, stage: Stage) { this.g = g; this.layer = layer; this.stage = stage; this.depth = g.mats.depth({}, {}); }
  private shape(id: string): Shape {
    let s = this.shapes.get(id); if (s) return s; const m = weaponModel(id, 1), all = new MeshKit(); for (const [name, p] of m.parts) if (!HIDDEN.includes(name)) all.append(p.kit);
    s = { geo: kitGeometry(all, this.layer), size: sizeOf(m) }; this.shapes.set(id, s); return s;
  }
  /** Builds what can lie about later, so that nothing has to wait for it. */
  prepare(...ids: readonly string[]): void { for (const id of ids) this.shape(id); }
  private take(t: Thing): Lying {
    let l = this.idle.pop(); const { geo } = this.shape(t.w?.id ?? 'kit'); if (!l) { const mat = this.g.mats.objectMaterial(), mesh = rawMesh(geo, mat); mesh.frustumCulled = true; mesh.userData.depth = this.depth; this.g.dynamic.add(mesh); l = { mesh, mat, n: v3(0, 0, 1), still: false, k: 0 }; }
    const r = this.stage.game.world.ray(v3(t.p.x, t.p.y, t.p.z + 10), v3(t.p.x, t.p.y, t.p.z - 12), MASK.SHOT); l.n = r.hit && r.normal.z > 0.6 ? { ...r.normal } : v3(0, 0, 1); l.mesh.geometry = geo; l.still = false; l.k = 0; this.shown.set(t, l); return l;
  }
  /** Call for every picture; `alpha` is its place between the last two ticks. */
  update(cam: V3, alpha: number): void {
    const { game } = this.stage, now = game instanceof Match ? game.loot.things : NONE; for (const [t, l] of this.shown) if (!now.includes(t)) { l.mesh.visible = false; this.shown.delete(t); this.idle.push(l); }
    for (const t of now) {
      const l = this.shown.get(t) ?? this.take(t), far = Math.hypot(t.p.x - cam.x, t.p.y - cam.y, t.p.z - cam.z), gun = t.w !== null && !t.w.grenade; if (!(l.mesh.visible = far < (gun ? GONE.gun : GONE.small))) continue;
      const k = clamp(far / SMALL, 1, LARGEST), age = t.age + (alpha - 1) * DT; l.mesh.userData.cast = far < SHADOW_AT; if (l.still && Math.abs(k - l.k) < 0.01) continue; setXf(l.mesh, lie(this.shape(t.w?.id ?? 'kit').size, t, l.n, age, k, X), k); l.k = k;
      if (!l.still) this.g.lightObject(l.mat, X.x, X.y, X.z + 8); l.still = age >= DOWN;
    }
  }
  private trial: THREE.Mesh[] = [];
  /** Puts one of them before the eyes: all of them are drawn by the same program. */
  rehearse(cam: V3 & { yaw: number }): void { const mat = this.g.mats.objectMaterial(), m = rawMesh(this.shape('kit').geo, mat); setXf(m, X.pos(cam.x + Math.cos(cam.yaw * DEG) * 80, cam.y + Math.sin(cam.yaw * DEG) * 80, cam.z).rot([0, 0, 0, 1])); m.userData.cast = true; m.userData.depth = this.depth; this.g.dynamic.add(m); this.trial.push(m); }
  rested(): void { for (const m of this.trial) this.g.dynamic.remove(m); }
  dispose(): void { this.rested(); for (const m of this.trial) (m.material as THREE.Material).dispose(); this.trial = []; for (const l of [...this.shown.values(), ...this.idle]) { this.g.dynamic.remove(l.mesh); l.mat.dispose(); } this.shown.clear(); this.idle = []; for (const s of this.shapes.values()) s.geo.dispose(); this.depth.dispose(); }
}
const X = new Xf(), NONE: readonly Thing[] = [];
