/** GPU meshes of a model made of separately moving parts (weapons, grenades, devices). */
import * as THREE from 'three';
import type { Xf } from '../Animation/xf.ts';
import type { PartKit } from '../Models/weapons/parts.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';

export type PartGeometry = Map<string, { geo: THREE.BufferGeometry; pivot: [number, number, number] }>;
export function partGeometry(kit: PartKit, layer: LayerOf): PartGeometry {
  const o: PartGeometry = new Map(); for (const [name, p] of kit.parts) o.set(name, { geo: kitGeometry(p.kit, layer), pivot: p.pivot });
  return o;
}
/** Writes a rigid transform (and uniform scale) into a mesh that manages its own world matrix. */
export function setXf(o: THREE.Object3D, t: Xf, s = 1): void {
  const { qx: x, qy: y, qz: z, qw: w } = t, e = o.matrixWorld.elements;
  e[0] = (1 - 2 * (y * y + z * z)) * s; e[1] = 2 * (x * y + z * w) * s; e[2] = 2 * (x * z - y * w) * s; e[3] = 0;
  e[4] = 2 * (x * y - z * w) * s; e[5] = (1 - 2 * (x * x + z * z)) * s; e[6] = 2 * (y * z + x * w) * s; e[7] = 0;
  e[8] = 2 * (x * z + y * w) * s; e[9] = 2 * (y * z - x * w) * s; e[10] = (1 - 2 * (x * x + y * y)) * s; e[11] = 0;
  e[12] = t.x; e[13] = t.y; e[14] = t.z; e[15] = 1;
}
export function rawMesh(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.frustumCulled = false; return m;
}
export class PartMeshes {
  readonly group = new THREE.Group();
  readonly meshes = new Map<string, THREE.Mesh>();
  constructor(parts: PartGeometry, mat: THREE.Material) { this.group.matrixAutoUpdate = false; for (const [name, p] of parts) { const m = rawMesh(p.geo, mat); this.meshes.set(name, m); this.group.add(m); } }
  set material(m: THREE.Material) { for (const x of this.meshes.values()) x.material = m; }
  place(name: string, t: Xf, visible = true, scale = 1): void { const m = this.meshes.get(name); if (!m) return; m.visible = visible; if (visible) setXf(m, t, scale); }
}
