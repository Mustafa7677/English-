/** Skinned meshes: geometry upload and the shared bone texture. */
import * as THREE from 'three';
import { Xf } from '../Animation/xf.ts';
import type { SkinMeshData } from '../Models/modelFile.ts';
import { onceGiven, type LayerOf } from './meshBuffers.ts';
import type { MaterialSet, Uniforms } from './materials.ts';
import type { Defines } from './materials.ts';

export function skinGeometry(d: SkinMeshData, layer: LayerOf, mirror = false): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), tm = d.tm.slice(), L = d.mats.map(layer), pos = mirror ? d.pos.map((v, i) => (i % 3 === 1 ? -v : v)) : d.pos, nor = mirror ? d.nor.map((v, i) => (i % 4 === 1 ? -v : v)) : d.nor;
  for (let i = 3; i < tm.length; i += 4) tm[i] = L[tm[i]!]!;
  let idx = d.idx; if (mirror) { idx = d.idx.slice() as typeof idx; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = t; } }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aNw', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(d.uv, 2)); g.setAttribute('aTm', new THREE.BufferAttribute(tm, 4, true));
  g.setAttribute('aBone', new THREE.BufferAttribute(d.bone, 4, true)); g.setAttribute('aWeight', new THREE.BufferAttribute(d.weight, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return onceGiven(g);
}

/** One texture row per skeleton, three texels per bone. */
export class BoneTexture {
  readonly tex: THREE.DataTexture; readonly data: Float32Array; readonly w: number;
  constructor(bones: number, rows: number) {
    this.w = bones * 3; this.data = new Float32Array(this.w * rows * 4); this.tex = new THREE.DataTexture(this.data, this.w, rows, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
  }
  /** root * bone * inverse bind pose. */
  write(row: number, first: number, bones: readonly Xf[], inv: readonly Xf[], root: Xf | null): void {
    for (let i = 0; i < bones.length; i++) { M.mul(bones[i]!, inv[i]!); if (root) M.mul(root, M); M.rows(this.data, (row * this.w + (first + i) * 3) * 4); }
    this.tex.needsUpdate = true;
  }
}
const M = new Xf();
export function skinMaterial(mats: MaterialSet, bones: BoneTexture, row: number, defines: Defines, extra: Uniforms = {}): THREE.RawShaderMaterial { return mats.objectMaterial({ SKINNED: 1, ...defines }, { uBones: { value: bones.tex }, uBoneRow: { value: row }, ...extra }); }
