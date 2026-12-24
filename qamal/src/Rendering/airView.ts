/** Draws what is in the air: grenades on their way, and smoke as a body of light and shade that one can stand in. */
import * as THREE from 'three';
import { axisAngle, Xf } from '../Animation/xf.ts';
import { LOB } from '../Config/index.ts';
import { hazeOf, thicken } from '../Effects/haze.ts';
import { grain3D } from '../Effects/grain.ts';
import type { Airborne, Shell } from '../Game/airborne.ts';
import { GRENADES } from '../Game/kit.ts';
import { Cloud } from '../Game/smoke.ts';
import type { Stage } from '../Game/session.ts';
import { MeshKit } from '../Models/meshKit.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { clamp, damp, DEG, lerp, ma, v3, type V3 } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import { DEPTH_GLSL } from './effectsView.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { COMMON_GLSL } from './shaderLib.ts';

const SMOKE_VS = 'in vec3 position; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uLo,uHi; out vec3 vP; void main(){ vP=mix(uLo,uHi,position); gl_Position=projectionMatrix*(viewMatrix*vec4(vP,1.)); }';
/** Goes along the ray from where it enters the box of the cloud until it meets something solid, or until nothing comes through any more. */
const SMOKE_FS = `${COMMON_GLSL}${DEPTH_GLSL}` + /* glsl */ `
in vec3 vP; uniform mat4 viewMatrix; uniform vec3 uLo,uHi,uN,uSky,uLow; uniform sampler3D uVol,uGrain; layout(location=0) out vec4 o;
void main(){
  float s=sceneDist(); if(gun) discard; vec3 d=normalize(vP-uCam),f=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); float far=s/max(dot(d,f),1e-3);
  vec3 iv=1./mix(d,vec3(1e-5),vec3(lessThan(abs(d),vec3(1e-5)))),a=(uLo-uCam)*iv,b=(uHi-uCam)*iv,m=min(a,b),M=max(a,b); float t0=max(max(m.x,m.y),max(m.z,0.)),t1=min(min(M.x,M.y),min(M.z,far)); if(t1<=t0) discard;
  float T=1.,t=t0+STEP*ign(gl_FragCoord.xy),hit=-1.; vec3 L=vec3(0.);
  for(int i=0;i<LOOPS;i++){
    if(t>=t1||T<.02) break; vec3 p=uCam+d*t; vec2 v=textureLod(uVol,((p-uLo)/CELL+.5)/uN,0.).rg; if(v.x<.01){ t+=STEP*1.7; continue; }
    vec3 q=p-vec3(0.,0.,uTime*5.); vec2 n=textureLod(uGrain,q/190.,0.).rg*.6+textureLod(uGrain,q/67.+.37,0.).rg*.4; float k=smoothstep(n.x*.52,n.x*.52+.36,v.x),h=min(STEP,t1-t),e=1.-exp(-k*MURK*h);
    if(hit<0.&&k>.1) hit=t; L+=T*e*(uSunCol*v.y*(.02+.17*n.y)+mix(uLow,uSky,sat((p.z-uLo.z-24.)/170.))*(.62+.7*n.y)); T*=1.-e; t+=STEP;
  }
  float al=1.-T; if(al<.004) discard; vec3 p=uCam+d*(hit<0.?t0:hit);
  for(int i=0;i<uLightN;i++){ vec3 l=uLightPos[i].xyz-p; float R=uLightPos[i].w,q=dot(l,l),w=max(0.,1.-q/(R*R)); L+=uLightCol[i].rgb*(w*w/(q*.0016+1.)*.12*al); }
  o=vec4(mix(L,uFogCol.rgb*al,fogAmount(p)),al);
}`;
const BOX = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 1]), SIDES = [0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5];
/** A grenade far away is drawn larger than it is, or nobody would see it come. From this distance on, HU, and at most so many times. */
const SMALL = 260, LARGEST = 2.4;
/** Turns a second at a speed of 1 HU/s, degrees. */
const TUMBLE = 1.7;

interface Flying { mesh: THREE.Mesh; mat: THREE.RawShaderMaterial; turn: number; way: number }
interface Hanging { mesh: THREE.Mesh; mat: THREE.RawShaderMaterial; vol: THREE.Data3DTexture; data: Uint8Array; revision: number }

export class AirView {
  private g: GameRenderer; private layer: LayerOf; private stage: Stage; private shapes = new Map<string, THREE.BufferGeometry>(); private flying = new Map<Shell, Flying>(); private idle: Flying[] = []; private hanging = new Map<Cloud, Hanging>(); private box = new THREE.BufferGeometry(); private grain: THREE.Data3DTexture; private sun: V3; private loops: { LOOPS: number; STEP: string }; /** The graphics card forgets a program with the last material that uses it. */ private kept: THREE.Material[] = []; private smoky = false;
  constructor(g: GameRenderer, layer: LayerOf, stage: Stage) {
    this.g = g; this.layer = layer; this.stage = stage; const s = g.shared.uSunDir!.value as V3; this.sun = v3(s.x, s.y, s.z); this.loops = g.q.particles < 0.7 ? { LOOPS: 26, STEP: '15.' } : { LOOPS: 40, STEP: '10.' };
    this.box.setAttribute('position', new THREE.BufferAttribute(BOX, 3)); this.box.setIndex(SIDES); const N = 32; this.grain = this.volume(grain3D(N, this.sun), N, N, N); this.grain.wrapS = this.grain.wrapT = this.grain.wrapR = THREE.RepeatWrapping;
  }
  private volume(data: Uint8Array, x: number, y: number, z: number): THREE.Data3DTexture { const t = new THREE.Data3DTexture(data as Uint8Array<ArrayBuffer>, x, y, z); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
  private get air(): Airborne { return this.stage.game.air; }
  /** Call for every picture: `alpha` is its place between the last two ticks, `dt` the time since the last one. */
  update(cam: V3, alpha: number, dt: number): void { this.shells(cam, alpha, dt); this.clouds(cam); }
  /** Where the bottles that fly burn, as they were drawn last. */
  get rags(): { p: V3; k: number }[] { const l: { p: V3; k: number }[] = []; for (const [s, f] of this.flying) if (s.w.id === 'molotov') { const m = f.mesh.matrixWorld.elements; l.push({ p: v3(m[12], m[13], m[14]), k: 2.2 * Math.hypot(m[0]!, m[1]!, m[2]!) }); } return l; }
  /** How much of the light of a place comes to the eye. */
  veil(cam: V3): ((p: V3) => number) | undefined { const { air } = this; return air.clouds.length ? (p) => Math.exp(-air.murk(cam, p)) : undefined; }

  // ---------------------------------------------------------------- grenades
  private shape(id: string): THREE.BufferGeometry { let s = this.shapes.get(id); if (!s) this.shapes.set(id, (s = kitGeometry(thrown(id), this.layer))); return s; }
  private shells(cam: V3, alpha: number, dt: number): void {
    const now = this.air.shells; for (const [s, f] of this.flying) if (!now.includes(s)) { f.mesh.visible = false; this.flying.delete(s); this.idle.push(f); }
    for (const s of now) {
      let f = this.flying.get(s); if (!f) { f = this.idle.pop(); if (!f) { const mat = this.g.mats.objectMaterial(); f = { mesh: rawMesh(this.shape(s.w.id), mat), mat, turn: 0, way: 0 }; this.g.scene.add(f.mesh); } f.mesh.geometry = this.shape(s.w.id); f.mesh.visible = true; f.turn = s.n * 77; f.way = s.n * 137; this.flying.set(s, f); }
      const { pos: b, vel: v, still } = s.body, x = lerp(s.was.x, b.x, alpha), y = lerp(s.was.y, b.y, alpha), z = lerp(s.was.z, b.z, alpha), fast = Math.hypot(v.x, v.y, v.z), lying = Math.round((f.turn - 90) / 180) * 180 + 90;
      if (still || fast < 40) f.turn += (lying - f.turn) * damp(14, dt); else { f.turn += fast * TUMBLE * dt; if (Math.hypot(v.x, v.y) > 30) f.way = (Math.atan2(v.y, v.x) * 180) / Math.PI + 90; }
      setXf(f.mesh, W.mul(P.pos(x, y, z - (still ? 0.7 : 0)).rot(axisAngle(0, 0, 1, f.way)), Q.pos(0, 0, 0).rot(axisAngle(1, 0, 0, f.turn))), clamp(Math.hypot(x - cam.x, y - cam.y, z - cam.z) / SMALL, 1, LARGEST)); this.g.lightObject(f.mat, x, y, z + 6);
    }
  }

  // ---------------------------------------------------------------- smoke
  private clouds(cam: V3): void {
    const now = this.air.clouds; for (const [c, h] of this.hanging) if (!now.includes(c)) { this.take(h); this.hanging.delete(c); }
    // the farthest is drawn first
    const far = (c: Cloud): number => Math.hypot(c.pos.x - cam.x, c.pos.y - cam.y, c.pos.z - cam.z); [...now].sort((a, b) => far(b) - far(a)).forEach((c, i) => { let h = this.hanging.get(c); if (!h) this.hanging.set(c, (h = this.hang(c))); h.mesh.renderOrder = 7 + i / 100; if (h.revision !== c.revision) { h.revision = c.revision; thicken(c, h.data); h.vol.needsUpdate = true; } });
  }
  private hang(c: Cloud): Hanging {
    const { world } = this.stage.game, data = hazeOf(c, this.sun, (p) => world.visible(p, ma(p, this.sun, 3000))), vol = this.volume(data, c.nx, c.ny, c.nz), S = LOB.cell, e = this.g.irradiance(c.pos.x, c.pos.y, c.pos.z + 60), sky = (up: number): THREE.Vector3 => new THREE.Vector3(...[0, 4, 8].map((i) => Math.max(0.02, ((e[i]! + e[i + 3]! * up) / Math.PI) * 0.86)));
    const mat = this.g.mats.make(SMOKE_VS, SMOKE_FS, { ...this.loops, CELL: `${S}.`, MURK: (LOB.murk * 1.3).toFixed(4) }, { uVol: { value: vol }, uGrain: { value: this.grain }, uLo: { value: new THREE.Vector3(c.org.x, c.org.y, c.org.z) }, uHi: { value: new THREE.Vector3(c.org.x + (c.nx - 1) * S, c.org.y + (c.ny - 1) * S, c.org.z + (c.nz - 1) * S) }, uN: { value: new THREE.Vector3(c.nx, c.ny, c.nz) }, uSky: { value: sky(1) }, uLow: { value: sky(-1) } });
    Object.assign(mat, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.BackSide }); const mesh = rawMesh(this.box, mat); this.g.overlay.add(mesh); return { mesh, mat, vol, data, revision: c.revision };
  }
  private take(h: Hanging): void { this.g.overlay.remove(h.mesh); h.vol.dispose(); if (this.smoky) h.mat.dispose(); else { this.smoky = true; this.kept.push(h.mat); } }
  private trial: { cloud: Hanging; mat: THREE.RawShaderMaterial; meshes: THREE.Mesh[] } | null = null;
  /** Puts one of everything in front of the eyes, so that the graphics card knows it before the first one is thrown. */
  rehearse(cam: V3 & { yaw: number }): void {
    const c = Math.cos(cam.yaw * DEG), s = Math.sin(cam.yaw * DEG), at = (d: number): V3 => v3(cam.x + c * d, cam.y + s * d, cam.z), mat = this.g.mats.objectMaterial(), p = at(80), meshes = GRENADES.map((id) => { const m = rawMesh(this.shape(id), mat); setXf(m, P.pos(p.x, p.y, p.z).rot([0, 0, 0, 1])); return m; });
    this.g.scene.add(...meshes); this.trial = { cloud: this.hang(new Cloud(this.stage.game.world, at(60), weapon('smoke').grenade!).ahead(1)), mat, meshes };
  }
  rested(): void { const t = this.trial; if (!t) return; this.g.scene.remove(...t.meshes); this.take(t.cloud); this.kept.push(t.mat); this.trial = null; }
  dispose(): void { this.rested(); for (const h of this.hanging.values()) this.take(h); this.hanging.clear(); for (const m of this.kept) m.dispose(); for (const f of [...this.flying.values(), ...this.idle]) { this.g.scene.remove(f.mesh); f.mat.dispose(); } this.flying.clear(); this.idle = []; for (const s of this.shapes.values()) s.dispose(); this.box.dispose(); this.grain.dispose(); }
}
const P = new Xf(), Q = new Xf(), W = new Xf();
/** What is left of a grenade once it is on its way: neither ring nor spoon, but the rag of a bottle. */
function thrown(id: string): MeshKit { const all = new MeshKit(), { parts } = weaponModel(id, 1); for (const n of ['body', 'rag']) { const p = parts.get(n); if (p) all.append(p.kit); } return all; }
