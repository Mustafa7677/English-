/** First-person arms and weapon on the GPU. The animation side decides where everything is; this only draws it. */
import * as THREE from 'three';
import { ArmRig } from '../Animation/arms.ts';
import { Xf, type N3 } from '../Animation/xf.ts';
import { ARM_BONES, type HandPose } from '../Models/hand.ts';
import { skinFromFile, type ModelFile, type SkinMeshData } from '../Models/modelFile.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import type { LayerOf } from './meshBuffers.ts';
import type { MaterialSet } from './materials.ts';
import { partGeometry, PartMeshes, rawMesh, type PartGeometry } from './partMeshes.ts';
import { BoneTexture, skinGeometry, skinMaterial } from './skinned.ts';

export interface HandState { xf: Xf; pose: HandPose; show: boolean }
const IDENT = new Xf(), SHOULDER: Record<'r' | 'l', N3> = { r: [-3.4, -8.2, -9.6], l: [-2.2, 8.4, -10.2] }, POLE: Record<'r' | 'l', N3> = { r: [-0.35, -0.75, -0.8], l: [-0.25, 0.7, -0.9] };

export class ViewRig {
  readonly group = new THREE.Group();
  readonly bones = new BoneTexture(ARM_BONES * 2, 1);
  readonly arms: Record<'r' | 'l', ArmRig> = { r: new ArmRig('r'), l: new ArmRig('l') };
  readonly gloveMat: THREE.RawShaderMaterial; gunMat: THREE.RawShaderMaterial;
  private meshes: Partial<Record<'r' | 'l', THREE.Mesh>> = {};
  private guns = new Map<string, PartGeometry>(); gun: PartMeshes | null = null; private layer: LayerOf; private weapon = '';
  constructor(mats: MaterialSet, layer: LayerOf) {
    this.layer = layer; this.group.matrixAutoUpdate = false; const D = { VIEWMODEL: 1, NO_FOG: 1 };
    this.gloveMat = skinMaterial(mats, this.bones, 0, D); this.gunMat = mats.objectMaterial(D);
  }
  /** Shows the sleeves and gloves of a team. */
  setArms(file: ModelFile): void {
    for (const s of ['r', 'l'] as const) {
      const old = this.meshes[s]; if (old) { this.group.remove(old); old.geometry.dispose(); }
      const d = skinFromFile(file.meta[s] as never, file.arrays, s) as SkinMeshData; if (s === 'l') { d.bone = d.bone.map((b, i) => (d.weight[i] ? b + ARM_BONES : 0)); }
      this.group.add((this.meshes[s] = rawMesh(skinGeometry(d, this.layer, s === 'l'), this.gloveMat)));
    }
  }
  setWeapon(id: string | null): void {
    if (this.weapon === (id ?? '')) return; if (this.gun) this.group.remove(this.gun.group); this.gun = null; this.weapon = id ?? ''; if (!id) return;
    let g = this.guns.get(id); if (!g) { g = partGeometry(weaponModel(id, 0), this.layer); this.guns.set(id, g); }
    this.gun = new PartMeshes(g, this.gunMat); this.group.add(this.gun.group);
  }
  set weaponMaterial(m: THREE.RawShaderMaterial) { this.gunMat = m; if (this.gun) this.gun.material = m; }
  /** `cam` places the view in the world; all other transforms are in view space (forward, left, up). */
  draw(cam: Xf, hands: Record<'r' | 'l', HandState>, parts: (name: string, out: Xf) => boolean): void {
    for (const s of ['r', 'l'] as const) { const h = hands[s], m = this.meshes[s]; if (!m) continue; m.visible = h.show; if (!h.show) continue; const a = this.arms[s]; a.solve(SHOULDER[s], h.xf, h.pose, POLE[s]); this.bones.write(0, s === 'r' ? 0 : ARM_BONES, a.bones, a.inv, cam); m.matrixWorld.identity(); }
    if (this.gun) for (const name of this.gun.meshes.keys()) { const show = parts(name, P); W.mul(cam, P); this.gun.place(name, W, show); }
    void IDENT;
  }
  dispose(): void { for (const m of Object.values(this.meshes)) m?.geometry.dispose(); for (const g of this.guns.values()) for (const p of g.values()) p.geo.dispose(); this.bones.tex.dispose(); this.gloveMat.dispose(); }
}
const P = new Xf(), W = new Xf();
