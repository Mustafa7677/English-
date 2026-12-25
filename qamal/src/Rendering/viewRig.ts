/** First-person arms and weapon on the GPU. The animation side decides where everything is; this only draws it. */
import * as THREE from 'three';
import { ArmRig, POLE, SHOULDER } from '../Animation/arms.ts';
import { Xf } from '../Animation/xf.ts';
import { ARM_BONES, longSleeve, type HandPose } from '../Models/hand.ts';
import { skinFromFile, type ModelFile, type SkinMeshData } from '../Models/modelFile.ts';
import type { Look } from '../Models/wear.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import type { LayerOf } from './meshBuffers.ts';
import type { MaterialSet } from './materials.ts';
import { partGeometry, PartMeshes, rawMesh, type PartGeometry } from './partMeshes.ts';
import { BoneTexture, skinGeometry, skinMaterial } from './skinned.ts';

export interface HandState { xf: Xf; pose: HandPose; show: boolean }
/** Everything as in a mirror that stands upright in the middle of the view: a point stays as far before the eye and as high, and changes sides. */
export function mirrorAt(cam: Xf, out: THREE.Matrix4): THREE.Matrix4 {
  const [x, y, z] = cam.dir(0, 1, 0, N) as [number, number, number], d = 2 * (x * cam.x + y * cam.y + z * cam.z);
  return out.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, d * x, -2 * x * y, 1 - 2 * y * y, -2 * y * z, d * y, -2 * x * z, -2 * y * z, 1 - 2 * z * z, d * z, 0, 0, 0, 1);
}
const N = [0, 0, 0];

export class ViewRig {
  readonly group = new THREE.Group();
  readonly bones = new BoneTexture(ARM_BONES * 2, 1);
  readonly arms: Record<'r' | 'l', ArmRig> = { r: new ArmRig('r'), l: new ArmRig('l') };
  readonly gloveMat: THREE.RawShaderMaterial; gunMat: THREE.RawShaderMaterial;
  /** Sleeves and gloves of both sides; those of one are shown. */ private pairs = new Map<Look, Partial<Record<'r' | 'l', THREE.Mesh>>>(); worn: Look = 'att';
  private guns = new Map<string, PartGeometry>(); gun: PartMeshes | null = null; private layer: LayerOf; private weapon = '';
  constructor(mats: MaterialSet, layer: LayerOf) {
    this.layer = layer; this.group.matrixAutoUpdate = false; const D = { VIEWMODEL: 1, NO_FOG: 1 };
    this.gloveMat = skinMaterial(mats, this.bones, 0, D); this.gunMat = mats.objectMaterial(D);
  }
  /** Keeps the sleeves and gloves of a side ready. */
  setArms(file: ModelFile, look: Look = 'att'): void {
    let pair = this.pairs.get(look); if (!pair) this.pairs.set(look, (pair = {})); for (const s of ['r', 'l'] as const) {
      const old = pair[s]; if (old) { this.group.remove(old); old.geometry.dispose(); }
      const d = skinFromFile(file.meta[s] as never, file.arrays, s) as SkinMeshData; longSleeve(d); if (s === 'l') { d.bone = d.bone.map((b, i) => (d.weight[i] ? b + ARM_BONES : 0)); }
      const m = (pair[s] = rawMesh(skinGeometry(d, this.layer, s === 'l'), this.gloveMat)); m.visible = false; this.group.add(m);
    }
  }
  /** Shows the sleeves and gloves of this side. */
  wear(look: Look): void { if (look === this.worn) return; for (const m of Object.values(this.pairs.get(this.worn) ?? {})) m.visible = false; this.worn = look; }
  setWeapon(id: string | null): void {
    if (this.weapon === (id ?? '')) return; if (this.gun) this.group.remove(this.gun.group); this.gun = null; this.weapon = id ?? ''; if (!id) return;
    this.gun = new PartMeshes(this.shape(id), this.gunMat); this.group.add(this.gun.group);
  }
  private shape(id: string): PartGeometry { let g = this.guns.get(id); if (!g) { g = partGeometry(weaponModel(id, 0), this.layer); this.guns.set(id, g); } return g; }
  /** Builds what will come into the hands all of a sudden. */
  prepare(...ids: string[]): void { for (const id of ids) this.shape(id); }
  set weaponMaterial(m: THREE.RawShaderMaterial) { this.gunMat = m; if (this.gun) this.gun.material = m; }
  /** `cam` places the view in the world; all other transforms are in view space (forward, left, up). `left`: the weapon is in the left hand, so everything changes sides; three.js turns the faces of what is mirrored by itself. */
  draw(cam: Xf, hands: Record<'r' | 'l', HandState>, parts: (name: string, out: Xf) => boolean, left = false): void {
    if (left) mirrorAt(cam, M); else M.identity();
    for (const s of ['r', 'l'] as const) { const h = hands[s], m = this.pairs.get(this.worn)?.[s]; if (!m) continue; m.visible = h.show; if (!h.show) continue; const a = this.arms[s]; a.solve(SHOULDER[s], h.xf, h.pose, POLE[s]); this.bones.write(0, s === 'r' ? 0 : ARM_BONES, a.bones, a.inv, cam); m.matrixWorld.copy(M); }
    if (this.gun) for (const name of this.gun.meshes.keys()) { const show = parts(name, P); W.mul(cam, P); this.gun.place(name, W, show); if (left && show) this.gun.meshes.get(name)!.matrixWorld.premultiply(M); }
  }
  dispose(): void { for (const p of this.pairs.values()) for (const m of Object.values(p)) m?.geometry.dispose(); for (const g of this.guns.values()) for (const p of g.values()) p.geo.dispose(); this.bones.tex.dispose(); this.gloveMat.dispose(); }
}
const P = new Xf(), W = new Xf(), M = new THREE.Matrix4();
