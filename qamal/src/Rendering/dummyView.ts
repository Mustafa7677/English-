/** Draws the practice dummies and the rails they ride on. */
import * as THREE from 'three';
import { axisAngle, Xf } from '../Animation/xf.ts';
import type { Dummy } from '../Game/dummies.ts';
import type { V3 } from '../Physics/vec.ts';
import { DUMMY_LOOKS, dummyModel, railModel } from '../Models/dummy.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';

/** Bullet holes of one dummy: a straight channel through the straw, so entry and exit both show. */
const HOLES = 12, HOLE_GLSL = /* glsl */ `
uniform vec4 uHole[${HOLES}]; uniform vec4 uHoleD[${HOLES}];
void holes(inout vec3 alb,inout float r,inout float m,vec4 nz){ for(int i=0;i<${HOLES};i++){ float R=uHole[i].w; if(R<=0.) continue; vec3 q=vLp-uHole[i].xyz; float a=dot(q,uHoleD[i].xyz); if(a<-3.||a>17.) continue; float e=length(q-uHoleD[i].xyz*a)/(R*(a>4.?1.35:1.))+(nz.r-.5)*.55; if(e>1.5) continue; float k=smoothstep(1.5,.95,e); alb=mix(alb,m>.3?vec3(.62,.6,.57):vec3(.62,.46,.2)*(.6+.8*nz.g),k*.75); float d=smoothstep(.95,.6,e); alb=mix(alb,vec3(.02,.016,.012),d); m*=1.-d; r=mix(r,.95,d); } }
void main(){`;
/** Farther away a dummy is a handful of pixels and needs no shadow of its own. */
const SHADOW_AT = 1100;
interface Item { d: Dummy; body: THREE.Mesh; base: THREE.Mesh; mat: THREE.RawShaderMaterial; still: THREE.Mesh | null; next: number; /** Places at the last two ticks. */ a: Xf; b: Xf }

export class DummyView {
  readonly items: Item[] = []; private g: GameRenderer; private geo: THREE.BufferGeometry[] = []; private depth: THREE.RawShaderMaterial; private still = new THREE.Group();
  constructor(g: GameRenderer, layer: LayerOf, dummies: readonly Dummy[]) {
    this.g = g; this.depth = g.mats.depth({}, {}); const looks = Array.from({ length: DUMMY_LOOKS }, (_, v) => this.keep(kitGeometry(dummyModel(v).body, layer))), foot = [this.keep(kitGeometry(dummyModel(0).base, layer)), this.keep(kitGeometry(dummyModel(0, true).base, layer))];
    for (const d of dummies) {
      const four = (): THREE.Vector4[] => Array.from({ length: HOLES }, () => new THREE.Vector4()), mat = g.mats.objectMaterial({}, { uHole: { value: four() }, uHoleD: { value: four() } }, (f) => f.replace('void main(){', HOLE_GLSL).replace('s.alb=alb;', 'holes(alb,r,m,texture(uNoise,vLp.yz*.09+vLp.xy*.05)); s.alb=alb;')), body = rawMesh(looks[d.id % looks.length]!, mat), base = rawMesh(foot[d.spot.to ? 1 : 0]!, mat); let still: THREE.Mesh | null = null;
      for (const m of [body, base]) { m.userData.cast = true; m.userData.depth = this.depth; m.frustumCulled = true; g.dynamic.add(m); }
      if (d.spot.to) { const dx = d.spot.to[0] - d.spot.x, dy = d.spot.to[1] - d.spot.y, len = Math.hypot(dx, dy), rm = g.mats.objectMaterial(); still = rawMesh(this.keep(kitGeometry(railModel(len), layer)), rm); setXf(still, new Xf(d.spot.x, d.spot.y, d.pos.z).rot(axisAngle(0, 0, 1, (Math.atan2(dy, dx) * 180) / Math.PI))); g.lightObject(rm, d.spot.x + dx / 2, d.spot.y + dy / 2, d.pos.z + 12); still.frustumCulled = true; this.still.add(still); }
      this.items.push({ d, body, base, mat, still, next: 0, a: d.xf.clone(), b: d.xf.clone() });
    }
    this.still.matrixAutoUpdate = false; g.scene.add(this.still);
  }
  private keep(x: THREE.BufferGeometry): THREE.BufferGeometry { this.geo.push(x); return x; }
  /** They stand in the town only while somebody practises. */
  show(yes: boolean): void { this.still.visible = yes; for (const i of this.items) i.body.visible = i.base.visible = yes; }
  /** After every tick. */
  tick(): void { for (const i of this.items) { i.a.copy(i.b); i.b.copy(i.d.xf); } }
  /** `alpha` is the place of the picture between the last two ticks. */
  update(cam: { x: number; y: number; z: number }, alpha = 1): void {
    if (!this.still.visible) return;
    for (const { d, body, base, mat, a, b } of this.items) {
      BODY.lerp(a, b, alpha); setXf(body, BODY); const far = Math.hypot(BODY.x - cam.x, BODY.y - cam.y), yaw = d.spot.to ? (Math.atan2(d.spot.to[1] - d.spot.y, d.spot.to[0] - d.spot.x) * 180) / Math.PI : d.yaw; setXf(base, FOOT.pos(BODY.x, BODY.y, BODY.z).rot(axisAngle(0, 0, 1, yaw))); body.userData.cast = base.userData.cast = far < SHADOW_AT;
      const c = BODY.point(0, 0, 44, MID); this.g.lightObject(mat, c[0]!, c[1]!, c[2]! + 4);
    }
  }
  /** A bullet went in at a point of the world. */
  hole(id: number, p: V3, dir: V3, radius: number): void {
    const i = this.items.find((x) => x.d.id === id); if (!i) return; const u = i.mat.uniforms, k = i.next; i.next = (k + 1) % HOLES; INV.invert(i.d.xf); const a = INV.point(p.x, p.y, p.z), d = INV.dir(dir.x, dir.y, dir.z); (u.uHole!.value as THREE.Vector4[])[k]!.set(a[0]!, a[1]!, a[2]!, radius); (u.uHoleD!.value as THREE.Vector4[])[k]!.set(d[0]!, d[1]!, d[2]!, 0);
  }
  /** All of them whole. */
  clear(): void { for (const i of this.items) this.mend(i.d.id); }
  /** Fresh sacks for the next round. */
  mend(id: number): void { const i = this.items.find((x) => x.d.id === id); if (i) { i.next = 0; for (const h of i.mat.uniforms.uHole!.value as THREE.Vector4[]) h.w = 0; } }
  dispose(): void { for (const i of this.items) { this.g.dynamic.remove(i.body, i.base); i.mat.dispose(); (i.still?.material as THREE.Material | undefined)?.dispose(); } this.depth.dispose(); this.g.scene.remove(this.still); for (const x of this.geo) x.dispose(); }
}
const FOOT = new Xf(), BODY = new Xf(), INV = new Xf(), MID = [0, 0, 0];
