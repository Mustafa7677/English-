/** Draws fire on the ground: upright tongues that turn to the eye. Effects/tongues.ts says where they stand. */
import * as THREE from 'three';
import { Tongues } from '../Effects/tongues.ts';
import type { Blaze } from '../Game/flames.ts';
import type { Stage } from '../Game/session.ts';
import { DEG, v3, type V3 } from '../Physics/vec.ts';
import { DEPTH_GLSL, instancedQuads } from './effectsView.ts';
import { rawMesh } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { COMMON_GLSL } from './shaderLib.ts';

/** Seen from above a tongue leans back, or nothing but its edge would be left of it. */
const VS = /* glsl */ `
in vec3 position; in vec4 aA,aB; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uCam; out vec2 vQ; out float vD; out vec3 vP; flat out vec4 vS;
void main(){
  vec3 d=uCam-aA.xyz; vec2 f=d.xy/max(length(d.xy),1.); float steep=clamp(d.z/max(length(d),1.),0.,1.)*.82; vec3 rt=vec3(-f.y,f.x,0.),up=vec3(-f*steep,sqrt(1.-steep*steep));
  float y=position.y*.5+.5; vQ=vec2(position.x,y); vS=vec4(aB.yzw,aA.w); vP=aA.xyz+rt*position.x*aA.w+up*(y*aB.x*1.12-min(3.,aB.x*.09)); vec4 v=viewMatrix*vec4(vP,1.); vD=-v.z; gl_Position=projectionMatrix*v;
}`;
/** Noise that rises tears the outline; what is hot is yellow and covers what lies behind, the rims are red and let it through. */
const FS = `${COMMON_GLSL}${DEPTH_GLSL}` + /* glsl */ `
in vec2 vQ; in float vD; in vec3 vP; flat in vec4 vS; layout(location=0) out vec4 o;
void main(){
  float s=sceneDist(); if(gun||s<vD-6.) discard; float y=vQ.y,t=uTime*(.62+.3*vS.z)+vS.x*13.; vec2 w=vec2(vQ.x*vS.w,y*46.)/210.+vec2(vS.x*7.1,vS.z*3.3);
  vec4 a=texture(uNoise,w-vec2(0.,t*.52)),b=texture(uNoise,w*2.3-vec2(.13,t*1.15)); float x=vQ.x+(a.r-.5)*1.5*y+(b.g-.5)*.55*y;
  float body=1.-abs(x)/mix(.98,.16,pow(y,.8)),k=body*1.25-y*.62+(a.g-.5)*1.5+(b.r-.5)*.9; k=smoothstep(.02,.95,k)*smoothstep(0.,.1,y)*smoothstep(1.,.72,y);
  k*=vS.y*sat((s-vD+6.)/12.)*smoothstep(1.,clamp(vS.w*2.4,3.,34.),vD); if(k<.004) discard;
  vec3 c=mix(vec3(1.5,.13,.01),vec3(4.3,.95,.07),smoothstep(.05,.5,k)); c=mix(c,vec3(7.4,2.9,.42),smoothstep(.5,1.,k)*(1.-y*.6)); float f=fogAmount(vP),al=sat(k*.62);
  o=vec4(c*k*.5*(1.-f)+uFogCol.rgb*al*f,al);
}`;
/** Most tongues at the same time. A slow graphics card draws half of them. */
const MOST = 640;

/** The little flame of a bottle: its foot, and how large it is beside one in the hand. */
export interface Rag { p: V3; k: number }

export class FireView {
  private g: GameRenderer; private stage: Stage; private tongues: Tongues; private geo: THREE.InstancedBufferGeometry; private mesh: THREE.Mesh; private each: number;
  constructor(g: GameRenderer, stage: Stage) {
    this.g = g; this.stage = stage; const slow = g.q.particles < 0.6; this.each = slow ? 1 : 2; this.tongues = new Tongues(slow ? MOST / 2 : MOST); this.geo = instancedQuads({ aA: this.tongues.a, aB: this.tongues.b });
    const m = g.mats.make(VS, FS, {}, {}); Object.assign(m, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }); this.mesh = rawMesh(this.geo, m); this.mesh.renderOrder = 8; this.mesh.visible = false; g.overlay.add(this.mesh);
  }
  private put(fires: readonly Blaze[], rags: readonly Rag[], veil?: (p: V3) => number): void {
    const { a, b } = this.tongues; let n = fires.length ? this.tongues.write(fires, this.each) : 0; for (const r of rags) n = this.tongues.torch(r.p, 7 * r.k, 1.7 * r.k, n); this.geo.instanceCount = n; this.mesh.visible = n > 0; if (!n) return;
    if (veil) for (let i = 0; i < n; i++) { const o = i * 4; b[o + 2]! *= veil(v3(a[o]!, a[o + 1]!, a[o + 2]! + 24)); }
    for (const k of ['aA', 'aB']) { const x = this.geo.getAttribute(k) as THREE.InstancedBufferAttribute; x.clearUpdateRanges(); x.addUpdateRange(0, n * 4); x.needsUpdate = true; }
  }
  /** Call for every picture. `rags`: what burns on bottles; `veil`: how much light comes from a place to the eye, if there is smoke. */
  update(rags: readonly Rag[], veil?: (p: V3) => number): void { this.put(this.stage.game.air.fires, rags, veil); }
  /** Shows one tongue before the eyes, so that the graphics card knows it before the first bottle breaks. */
  rehearse(cam: V3 & { yaw: number }): void { const { a, b } = this.tongues; a.set([cam.x + Math.cos(cam.yaw * DEG) * 90, cam.y + Math.sin(cam.yaw * DEG) * 90, cam.z - 20, 14]); b.set([40, 0.3, 1, 0.6]); this.geo.instanceCount = 1; this.mesh.visible = true; for (const k of ['aA', 'aB']) this.geo.getAttribute(k).needsUpdate = true; }
  dispose(): void { this.g.overlay.remove(this.mesh); this.geo.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
