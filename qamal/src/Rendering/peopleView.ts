/** Draws people: one skinned mesh for body and clothes, and the weapon in their hands. Where everything is comes from outside. */
import * as THREE from 'three';
import { Figure, FIGURE_BONES } from '../Animation/figure.ts';
import { Xf } from '../Animation/xf.ts';
import { MeshKit } from '../Models/meshKit.ts';
import { skinFromFile, type ModelFile } from '../Models/modelFile.ts';
import type { Look } from '../Models/person.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { BoneTexture, skinGeometry } from './skinned.ts';

/** Most people at the same time; from this distance on a simpler body does; farther away nobody needs a moving shadow, HU. */
const MOST = 24, FAR = 620, SHADOW_AT = 1500;
/** Parts of a weapon that move by themselves in the hands of others. The rest is one piece. */
const LOOSE = ['mag', 'bolt', 'slide', 'pump', 'cover'];
interface Arm { still: THREE.BufferGeometry; loose: Map<string, THREE.BufferGeometry> }

/** One person as it is drawn. */
export class Doll {
  readonly figure = new Figure(); readonly root = new Xf(); shown = false; look: Look; readonly row: number; readonly body: THREE.Mesh; readonly gun: THREE.Mesh; readonly loose = new Map<string, THREE.Mesh>(); weapon = ''; readonly skin: THREE.RawShaderMaterial; readonly metal: THREE.RawShaderMaterial;
  constructor(look: Look, row: number, body: THREE.Mesh, gun: THREE.Mesh, skin: THREE.RawShaderMaterial, metal: THREE.RawShaderMaterial) { this.look = look; this.row = row; this.body = body; this.gun = gun; this.skin = skin; this.metal = metal; }
}

export class PeopleView {
  readonly dolls = new Set<Doll>(); private g: GameRenderer; private layer: LayerOf; private bones = new BoneTexture(FIGURE_BONES, MOST); private bodies: Record<string, THREE.BufferGeometry> = {}; private arms = new Map<string, Arm>(); private free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i); private gunDepth: THREE.RawShaderMaterial; private none = new THREE.BufferGeometry();
  constructor(g: GameRenderer, layer: LayerOf, file: ModelFile) { this.g = g; this.layer = layer; this.gunDepth = g.mats.depth({}, {}); for (const k of ['att', 'attFar', 'def', 'defFar']) this.bodies[k] = skinGeometry(skinFromFile(file.meta[k] as never, file.arrays, k), layer); }

  add(look: Look): Doll | null {
    const row = this.free.pop(); if (row === undefined) return null; const u = { uBones: { value: this.bones.tex }, uBoneRow: { value: row } }, skin = this.g.mats.objectMaterial({ SKINNED: 1 }, u), metal = this.g.mats.objectMaterial({}), body = rawMesh(this.bodies[look]!, skin), gun = rawMesh(this.none, metal);
    body.userData.depth = this.g.mats.depth({ SKINNED: 1 }, u); gun.userData.depth = this.gunDepth; const d = new Doll(look, row, body, gun, skin, metal); body.visible = gun.visible = false; this.g.dynamic.add(body, gun); this.dolls.add(d); return d;
  }
  remove(d: Doll): void { if (!this.dolls.delete(d)) return; this.g.dynamic.remove(d.body, d.gun, ...d.loose.values()); this.free.push(d.row); d.skin.dispose(); d.metal.dispose(); (d.body.userData.depth as THREE.Material).dispose(); }

  private arm(id: string): Arm {
    let a = this.arms.get(id); if (a) return a; const parts = weaponModel(id, 1).parts, all = new MeshKit(), loose = new Map<string, THREE.BufferGeometry>();
    for (const [name, p] of parts) if (LOOSE.includes(name)) loose.set(name, kitGeometry(p.kit, this.layer)); else if (!['shell', 'flame'].includes(name)) join(all, p.kit); a = { still: kitGeometry(all, this.layer), loose }; this.arms.set(id, a); return a;
  }
  private hand(d: Doll, id: string): void {
    d.weapon = id; for (const m of d.loose.values()) this.g.dynamic.remove(m); d.loose.clear(); if (!id) { d.gun.geometry = this.none; return; } const a = this.arm(id); d.gun.geometry = a.still;
    for (const [n, geo] of a.loose) { const m = rawMesh(geo, d.metal); m.userData.depth = this.gunDepth; m.visible = false; d.loose.set(n, m); this.g.dynamic.add(m); }
  }
  /**
   * Puts one person where its skeleton says. `gun` is the place of the weapon in the world; `part` tells where the moving parts of
   * the weapon are, in the space of the weapon, and whether they are to be seen.
   */
  place(d: Doll, weapon: string, gun: Xf, part: (name: string, out: Xf) => boolean, cam: { x: number; y: number; z: number }): void {
    if (d.weapon !== weapon) this.hand(d, weapon); const r = d.root, far = Math.hypot(r.x - cam.x, r.y - cam.y, r.z - cam.z); d.body.geometry = this.bodies[far > FAR ? `${d.look}Far` : d.look]!; d.shown = d.body.visible = d.gun.visible = true; this.bones.write(d.row, 0, d.figure.bones, d.figure.inv, r); setXf(d.gun, gun);
    const cast = far < SHADOW_AT; d.body.userData.cast = d.gun.userData.cast = cast; for (const [n, m] of d.loose) { m.visible = far < FAR || n === 'mag' ? part(n, P) : false; m.userData.cast = cast; if (m.visible) setXf(m, P.mul(gun, P)); }
    this.g.lightObject(d.skin, r.x, r.y, r.z + 44); this.g.lightObject(d.metal, gun.x, gun.y, gun.z);
  }
  hide(d: Doll): void { d.shown = d.body.visible = d.gun.visible = false; for (const m of d.loose.values()) m.visible = false; }
  dispose(): void { for (const d of [...this.dolls]) this.remove(d); for (const b of Object.values(this.bodies)) b.dispose(); for (const a of this.arms.values()) { a.still.dispose(); for (const l of a.loose.values()) l.dispose(); } this.bones.tex.dispose(); this.gunDepth.dispose(); }
}
const P = new Xf();
/** Appends one mesh to another. */
function join(to: MeshKit, k: MeshKit): void { const base = to.pos.length / 3; for (const n of ['pos', 'nor', 'uv', 'tint', 'wear'] as const) for (const v of k[n]) to[n].push(v); for (const m of k.mats) to.mats.push(m); for (const i of k.idx) to.idx.push(base + i); }
