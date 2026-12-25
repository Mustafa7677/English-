/** Draws people: one skinned mesh for body and clothes, and the weapon in their hands. Where everything is comes from outside. */
import * as THREE from 'three';
import { carry, wayOf } from '../Animation/carry.ts';
import { Figure, FIGURE_BONES } from '../Animation/figure.ts';
import { Xf } from '../Animation/xf.ts';
import { MeshKit } from '../Models/meshKit.ts';
import { skinFromFile, type ModelFile } from '../Models/modelFile.ts';
import type { Look } from '../Models/person.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { DEG } from '../Physics/vec.ts';
import { WEAPONS } from '../Weapons/defs.ts';
import { instancedQuads } from './effectsView.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { COMMON_GLSL } from './shaderLib.ts';
import { BoneTexture, skinGeometry } from './skinned.ts';

/** Most people at the same time; from this distance on a simpler body does; farther away nobody needs a moving shadow, HU. */
const MOST = 24, FAR = 620, SHADOW_AT = 1500;
/** Parts of a weapon that move by themselves in the hands of others. The rest is one piece. */
const LOOSE = ['mag', 'bolt', 'slide', 'pump', 'cover'];
/** The spot is multiplied with the lit ground, so it is as dark in the sun as in the shade. */
const SPOT_VS = 'in vec3 position; in vec4 aP,aK; uniform mat4 viewMatrix,projectionMatrix; out vec2 vQ; out float vK; out vec3 vP; void main(){ vQ=position.xy; vK=aK.x; vP=vec3(aP.xy+position.xy*aP.w,aP.z+.35); vec4 v=viewMatrix*vec4(vP,1.); v.xyz*=.998; gl_Position=projectionMatrix*v; }';
const SPOT_FS = `${COMMON_GLSL} in vec2 vQ; in float vK; in vec3 vP; layout(location=0) out vec4 o; void main(){ float r=dot(vQ,vQ); if(r>1.) discard; float a=(1.-r)*(1.-r)*vK*(1.-fogAmount(vP)); o=vec4(vec3(1.-a),1.); }`;
interface Arm { still: THREE.BufferGeometry; loose: Map<string, THREE.BufferGeometry> }

/** A soft dark spot under somebody: place, radius, strength 0..1. */
export interface Shade { x: number; y: number; z: number; r: number; k: number }

/** One person as it is drawn. */
export class Doll {
  readonly figure = new Figure(); readonly root = new Xf(); shown = false; look: Look; readonly row: number; readonly body: THREE.Mesh; readonly gun: THREE.Mesh; readonly loose = new Map<string, THREE.Mesh>(); weapon = ''; readonly skin: THREE.RawShaderMaterial; readonly metal: THREE.RawShaderMaterial;
  constructor(look: Look, row: number, body: THREE.Mesh, gun: THREE.Mesh, skin: THREE.RawShaderMaterial, metal: THREE.RawShaderMaterial) { this.look = look; this.row = row; this.body = body; this.gun = gun; this.skin = skin; this.metal = metal; }
}

export class PeopleView {
  readonly dolls = new Set<Doll>(); private g: GameRenderer; private layer: LayerOf; private bones = new BoneTexture(FIGURE_BONES, MOST); private bodies: Record<string, THREE.BufferGeometry> = {}; private arms = new Map<string, Arm>(); private free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i); private gunDepth: THREE.RawShaderMaterial; private none = new THREE.BufferGeometry(); private spotAt = new Float32Array(MOST * 4); private spotLook = new Float32Array(MOST * 4); private spots: THREE.InstancedBufferGeometry; private spotMesh: THREE.Mesh; private dark: number; /** Materials of the rehearsal: the graphics card forgets a program with the last material that uses it. */ private kept: THREE.Material[] = [];
  constructor(g: GameRenderer, layer: LayerOf, file: ModelFile) { this.g = g; this.layer = layer; this.gunDepth = g.mats.depth({}, {}); for (const k of ['att', 'attFar', 'def', 'defFar']) this.bodies[k] = skinGeometry(skinFromFile(file.meta[k] as never, file.arrays, k), layer);
    this.dark = g.q.dynShadow ? 0.42 : 0.62; this.spots = instancedQuads({ aP: this.spotAt, aK: this.spotLook }); const m = g.mats.make(SPOT_VS, SPOT_FS, {}, {}); Object.assign(m, { transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); this.spotMesh = rawMesh(this.spots, m); this.spotMesh.renderOrder = 6; g.scene.add(this.spotMesh);
  }
  /** Soft dark spots on the ground: they tell where somebody stands, also where no moving shadow is drawn. */
  shade(list: readonly Shade[]): void { const n = (this.spots.instanceCount = Math.min(MOST, list.length)); for (let i = 0; i < n; i++) { const s = list[i]!; this.spotAt.set([s.x, s.y, s.z, s.r], i * 4); this.spotLook.set([s.k * this.dark, 0, 0, 0], i * 4); } if (n) for (const a of ['aP', 'aK']) this.spots.getAttribute(a).needsUpdate = true; }

  add(look: Look): Doll | null {
    const row = this.free.pop(); if (row === undefined) return null; const u = { uBones: { value: this.bones.tex }, uBoneRow: { value: row } }, skin = this.g.mats.objectMaterial({ SKINNED: 1 }, u), metal = this.g.mats.objectMaterial({}), body = rawMesh(this.bodies[look]!, skin), gun = rawMesh(this.none, metal);
    body.userData.depth = this.g.mats.depth({ SKINNED: 1 }, u); gun.userData.depth = this.gunDepth; const d = new Doll(look, row, body, gun, skin, metal); body.visible = gun.visible = false; this.g.dynamic.add(body, gun); this.dolls.add(d); return d;
  }
  remove(d: Doll): void { for (const m of this.take(d)) m.dispose(); }
  private take(d: Doll): THREE.Material[] { if (!this.dolls.delete(d)) return []; this.g.dynamic.remove(d.body, d.gun, ...d.loose.values()); this.free.push(d.row); return [d.skin, d.metal, d.body.userData.depth as THREE.Material]; }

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
   * the weapon are, in the space of the weapon, and whether they are to be seen; `light` is the height at which its light is taken.
   */
  place(d: Doll, weapon: string, gun: Xf, part: (name: string, out: Xf) => boolean, cam: { x: number; y: number; z: number }, light = 44): void {
    if (d.weapon !== weapon) this.hand(d, weapon); const r = d.root, far = Math.hypot(r.x - cam.x, r.y - cam.y, r.z - cam.z); d.body.geometry = this.bodies[far > FAR ? `${d.look}Far` : d.look]!; d.shown = d.body.visible = d.gun.visible = true; this.bones.write(d.row, 0, d.figure.bones, d.figure.inv, r); setXf(d.gun, gun);
    const cast = far < SHADOW_AT; d.body.userData.cast = d.gun.userData.cast = cast; for (const [n, m] of d.loose) { m.visible = far < FAR || n === 'mag' ? part(n, P) : false; m.userData.cast = cast; if (m.visible) setXf(m, P.mul(gun, P)); }
    this.g.lightObject(d.skin, r.x, r.y, r.z + light, true); this.g.lightObject(d.metal, gun.x, gun.y, gun.z, true);
  }
  private trial: { dolls: Doll[]; meshes: THREE.Mesh[] } | null = null;
  /** Puts one of everything in front of the eyes, so that the graphics card knows it before somebody comes round a corner. */
  rehearse(cam: { x: number; y: number; z: number; yaw: number }): void {
    const c = Math.cos(cam.yaw * DEG), s = Math.sin(cam.yaw * DEG), guns = WEAPONS.map((w) => w.id), dolls = (['att', 'def'] as const).flatMap((l) => this.add(l) ?? []), meshes: THREE.Mesh[] = [];
    dolls.forEach((d, i) => { const id = guns[i]!; d.root.pos(cam.x + c * 90 - s * (i ? 30 : -30), cam.y + s * 90 + c * (i ? 30 : -30), cam.z - 50).rot([0, 0, 0, 1]); d.figure.solve({ pitch: 0, eye: 64, duck: 0, vf: 0, vl: 0, gait: 0, ground: true, way: wayOf(id) }, carry(id)); this.place(d, id, P.pos(d.root.x, d.root.y, d.root.z + 40).rot([0, 0, 0, 1]), () => false, cam); for (const far of [false, true]) { const m = rawMesh(this.bodies[far ? `${d.look}Far` : d.look]!, d.skin); meshes.push(m); } });
    if (dolls[0]) for (const id of guns) { const a = this.arm(id); for (const g of [a.still, ...a.loose.values()]) { const m = rawMesh(g, dolls[0].metal); setXf(m, P.pos(cam.x + c * 80, cam.y + s * 80, cam.z).rot([0, 0, 0, 1])); meshes.push(m); } }
    if (meshes.length) this.g.dynamic.add(...meshes); this.shade([{ x: cam.x + c * 90, y: cam.y + s * 90, z: cam.z - 50, r: 20, k: 1 }]); this.trial = { dolls, meshes };
  }
  rested(): void { if (!this.trial) return; this.g.dynamic.remove(...this.trial.meshes); for (const d of this.trial.dolls) this.kept.push(...this.take(d)); this.trial = null; this.shade([]); }
  hide(d: Doll): void { d.shown = d.body.visible = d.gun.visible = false; for (const m of d.loose.values()) m.visible = false; }
  dispose(): void { for (const d of [...this.dolls]) this.remove(d); for (const b of Object.values(this.bodies)) b.dispose(); for (const a of this.arms.values()) { a.still.dispose(); for (const l of a.loose.values()) l.dispose(); } for (const m of this.kept) m.dispose(); this.bones.tex.dispose(); this.gunDepth.dispose(); this.g.scene.remove(this.spotMesh); this.spots.dispose(); (this.spotMesh.material as THREE.Material).dispose(); }
}
const P = new Xf();
/** Appends one mesh to another. */
function join(to: MeshKit, k: MeshKit): void { const base = to.pos.length / 3; for (const n of ['pos', 'nor', 'uv', 'tint', 'wear'] as const) for (const v of k[n]) to[n].push(v); for (const m of k.mats) to.mats.push(m); for (const i of k.idx) to.idx.push(base + i); }
