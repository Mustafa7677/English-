/** Draws particles, bullet marks and spent cases. */
import * as THREE from 'three';
import type { Case, Cases, CaseKind } from '../Effects/cases.ts';
import { CASE_SIZE } from '../Effects/cases.ts';
import type { Marks } from '../Effects/marks.ts';
import type { Particles } from '../Effects/particles.ts';
import { MeshKit } from '../Models/meshKit.ts';
import type { V3 } from '../Physics/vec.ts';
import { kitGeometry, type LayerOf } from './meshBuffers.ts';
import { rawMesh, setXf } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { COMMON_GLSL } from './shaderLib.ts';

const CORNERS = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
/** One quad per instance with its own numbers. */
export function instancedQuads(attrs: Record<string, Float32Array>): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(CORNERS, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [n, a] of Object.entries(attrs)) { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); } g.instanceCount = 0; return g;
}
/** Reads the depth of the finished picture: distance along the view axis; the first-person weapon counts as `gun`. */
export const DEPTH_GLSL = /* glsl */ `
uniform sampler2D uDepthTex; uniform vec4 uDepthP; bool gun=false;
float sceneDist(){ float d=texelFetch(uDepthTex,ivec2(gl_FragCoord.xy),0).r; gun=d<.045; return uDepthP.x/max(uDepthP.y-d,1e-7); }`;

const SPRITE_VS = /* glsl */ `
in vec3 position; in vec4 aA,aB,aC; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uCam;
out vec2 vQ; out vec4 vC; flat out float vK; flat out vec2 vS; out float vD; out vec3 vP; flat out float vR;
void main(){
  vQ=position.xy; vC=aC; vK=aB.w; vS=aB.yz; vR=aA.w; vec3 rt=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  if(vK>.5&&vK<1.5){ vec3 d=aB.xyz-aA.xyz,m=mix(aA.xyz,aB.xyz,position.y*.5+.5); float w=max(aA.w,distance(m,uCam)*.0011); vec3 s=cross(d,m-uCam); s=dot(s,s)>1e-8?normalize(s):rt; vP=m+s*position.x*w; }
  else { float c=cos(aB.x),s=sin(aB.x); vec2 q=mat2(c,s,-s,c)*position.xy; vP=aA.xyz+(rt*q.x+up*q.y)*aA.w; }
  vec4 v=viewMatrix*vec4(vP,1.); vD=-v.z; gl_Position=projectionMatrix*v;
}`;
const SPRITE_FS = `${COMMON_GLSL}${DEPTH_GLSL}` + /* glsl */ `
in vec2 vQ; in vec4 vC; flat in float vK; flat in vec2 vS; in float vD; in vec3 vP; flat in float vR; layout(location=0) out vec4 o;
void main(){
  float s=sceneDist(),r=length(vQ),a=0.; vec4 c=vC;
  if(vK<.5){ vec4 n=texture(uNoise,vQ*.13+vS.x*7.3); a=smoothstep(1.,.15,r+(n.r-.5)*1.1+(n.g-.5)*.5); a*=sat((s-vD)/(vR*.6+1.))*smoothstep(4.,26.,vD); if(gun) a=0.; c.rgb*=.82+.4*n.b; float f=fogAmount(vP); c.rgb=mix(c.rgb,uFogCol.rgb*c.a,f); }
  else if(vK<1.5){ float w=1.-vQ.x*vQ.x; a=w*w*smoothstep(-1.,.7,vQ.y)*(s>vD?1.:0.); if(gun) a=0.; }
  else if(vK<2.5){ float an=atan(vQ.y,vQ.x),k=vS.x*6.28; float l=pow(abs(sin(an*2.5+k)),9.)*.9+pow(abs(sin(an*1.5+k*2.3)),14.)*.7; a=exp(-r*r*11.)*1.25+l*exp(-r*4.4)*smoothstep(1.,.5,r); a*=.8+.5*texture(uNoise,vQ*.3+vS.x).r; }
  else if(vK<3.5){ a=(exp(-r*r*4.5)-.011)*sat((s-vD)/3.+.6); }
  else { vec2 q=vQ*vec2(1.,1.35+vS.x*.7); float e=max(abs(q.x)+q.y*.42*sign(vS.x-.5),abs(q.y)*1.12-q.x*.3); a=smoothstep(.95,.7,e)*(s>vD-.4?1.:0.); if(gun) a=0.; }
  if(a<=.002) discard; o=c*a;
}`;

const MARK_VS = /* glsl */ `
in vec3 position; in vec4 aP,aN,aK; uniform mat4 viewMatrix,projectionMatrix; out vec2 vQ; flat out vec4 vK; out vec3 vP;
void main(){ vec3 n=aN.xyz,t=normalize(abs(n.z)<.9?cross(vec3(0.,0.,1.),n):vec3(1.,0.,0.)),b=cross(n,t); float c=cos(aN.w),s=sin(aN.w); vec2 q=mat2(c,s,-s,c)*position.xy; vQ=position.xy; vK=aK; vP=aP.xyz+n*.1+(t*q.x+b*q.y)*aP.w; vec4 v=viewMatrix*vec4(vP,1.); v.xyz*=.9985; gl_Position=projectionMatrix*v; }`;
/** The result is multiplied with the lit wall, so marks take its light and never glow in the dark. */
const MARK_FS = COMMON_GLSL + /* glsl */ `
in vec2 vQ; flat in vec4 vK; in vec3 vP; layout(location=0) out vec4 o;
void main(){
  float k=vK.x; vec4 n=texture(uNoise,vQ*.11+vK.y*5.),m=texture(uNoise,vQ*.37+vK.y*3.); float r=length(vQ),an=atan(vQ.y,vQ.x); vec3 c=vec3(1.); float w=r+(n.r-.5)*.55+(m.g-.5)*.18;
  if(k<.5){ float crater=smoothstep(.62,.5,w),pit=smoothstep(.26,.1,r+(m.r-.5)*.12); c=mix(c,vec3(1.42,1.36,1.26)*(.8+.5*m.b),crater); c*=mix(1.,.62,smoothstep(.62,.54,w)*smoothstep(.4,.54,w)); c=mix(c,vec3(.13,.12,.11),pit); c*=1.-.2*smoothstep(1.,.35,r); }
  else if(k<1.5){ float g=length(vQ*vec2(2.1,.8))+(m.r-.5)*.45; float sp=smoothstep(.62,.4,g); c=mix(c,vec3(1.7,1.55,1.3)*(.7+.6*m.g),sp); c=mix(c,vec3(.1,.08,.06),smoothstep(.2,.1,r+(m.r-.5)*.07)); }
  else if(k<2.5){ float ring=smoothstep(.36,.27,r)*smoothstep(.13,.2,r); c=mix(c,vec3(.5),smoothstep(.55,.25,w)*.6); c=mix(c,vec3(2.3,2.2,2.05),ring*(.6+.5*m.r)); c=mix(c,vec3(.06),smoothstep(.17,.11,r)); }
  else if(k<3.5){ float d=smoothstep(.7,.1,w); c=mix(c,vec3(.55,.52,.5),d); c*=1.+.22*smoothstep(.55,.7,w)*smoothstep(.95,.75,w); }
  else if(k<4.5){ float cr=smoothstep(.07,.0,abs(sin(an*2.5+vK.y*20.+(n.g-.5)*2.))*r)*smoothstep(.95,.3,r); float pit=smoothstep(.34,.22,w); c=mix(c,vec3(.45),cr*.8); c=mix(c,vec3(1.5,1.35,1.2),pit); c=mix(c,vec3(.12),smoothstep(.17,.08,r)); }
  else if(k<5.5){ float y=vQ.y*9.+(n.r-.5)*2.; float l=smoothstep(1.,.2,abs(y))*smoothstep(1.,.75,abs(vQ.x)+(m.r-.5)*.2); c=mix(c,vec3(.32,.3,.28),l); c=mix(c,vec3(1.5),smoothstep(.5,0.,abs(y-1.2))*l*.7); }
  else { float ray=pow(abs(sin(an*5.5+vK.y*9.+(n.b-.5)*4.)),3.)*.22+pow(abs(sin(an*3.5-vK.y*5.)),6.)*.16,d=smoothstep(.98,.1,r+(n.r-.5)*.5+(m.g-.5)*.14-ray); c=vec3(1.)-vec3(.86,.875,.89)*d; }
  c=mix(c,vec3(1.),max(smoothstep(.86,1.,r),fogAmount(vP))); o=vec4(c,1.);
}`;

export class EffectsView {
  private g: GameRenderer; private parts: Particles; private marks: Marks; private cases: Cases; private sprite: THREE.InstancedBufferGeometry; private mark: THREE.InstancedBufferGeometry; private group = new THREE.Group(); private brass: THREE.RawShaderMaterial; private shapes = new Map<CaseKind, THREE.BufferGeometry>(); private pool = new Map<Case, THREE.Mesh>(); private meshes: THREE.Mesh[] = []; private layer: LayerOf;
  constructor(g: GameRenderer, layer: LayerOf, parts: Particles, marks: Marks, cases: Cases) {
    this.g = g; this.parts = parts; this.marks = marks; this.cases = cases; this.layer = layer; this.group.matrixAutoUpdate = false; g.scene.add(this.group);
    this.sprite = instancedQuads({ aA: parts.a, aB: parts.b, aC: parts.c }); const sm = g.mats.make(SPRITE_VS, SPRITE_FS, {}, {}); Object.assign(sm, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }); const s = rawMesh(this.sprite, sm); s.renderOrder = 10; g.overlay.add(s);
    this.mark = instancedQuads({ aP: marks.place, aN: marks.normal, aK: marks.look }); const mm = g.mats.make(MARK_VS, MARK_FS, {}, {}); Object.assign(mm, { transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide }); const m = rawMesh(this.mark, mm); m.renderOrder = 5; g.scene.add(m);
    this.meshes = [s, m]; this.brass = g.mats.objectMaterial();
  }
  private shape(k: CaseKind): THREE.BufferGeometry {
    let q = this.shapes.get(k); if (q) return q; const [r, l] = CASE_SIZE[k], h = l / 2, kit = new MeshKit(), brass = [1.5, 1.08, 0.46] as const;
    if (k === 'shell') { kit.with({ mat: 'plastic', tint: [1.9, 0.22, 0.14] }, () => kit.lathe([[r * 0.97, -h + 0.5], [r * 0.97, h], [r * 0.8, h], [r * 0.8, -h + 0.6]], 12)); kit.with({ mat: 'bright', tint: brass }, () => kit.lathe([[0, -h], [r * 1.1, -h], [r * 1.1, -h + 0.1], [r, -h + 0.12], [r, -h + 0.55]], 12)); }
    else { const neck = k === 'rifle' || k === 'long'; kit.with({ mat: 'bright', tint: brass }, () => kit.lathe([[0, -h], [r, -h], [r, -h + 0.06], [r * 0.86, -h + 0.09], [r, -h + 0.14], ...(neck ? ([[r * 0.96, h * 0.42], [r * 0.66, h * 0.62], [r * 0.66, h]] as const) : ([[r, h]] as const)), [r * 0.5, h], [r * 0.5, h - 0.2]], 12)); }
    q = kitGeometry(kit, this.layer); this.shapes.set(k, q); return q;
  }
  /** `veil`: how much light comes from a place to the eye, if there is smoke. */
  update(cam: { x: number; y: number; z: number }, veil?: (p: V3) => number): void {
    const n0 = (this.sprite.instanceCount = this.parts.write(veil)); if (n0) for (const n of ['aA', 'aB', 'aC']) { const a = this.sprite.getAttribute(n) as THREE.InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, n0 * 4); a.needsUpdate = true; }
    if (this.marks.changed) { this.marks.changed = false; this.mark.instanceCount = this.marks.count; for (const n of ['aP', 'aN', 'aK']) this.mark.getAttribute(n).needsUpdate = true; }
    let any = false; for (const c of this.cases.list) { let m = this.pool.get(c); if (!m) { m = rawMesh(this.shape(c.kind), this.brass); this.pool.set(c, m); this.group.add(m); } m.visible = c.live; if (!c.live) continue; any = true; m.geometry = this.shape(c.kind); setXf(m, c.xf); } if (any) this.g.lightObject(this.brass, cam.x, cam.y, cam.z - 30);
  }
  dispose(): void { this.g.overlay.remove(this.meshes[0]!); this.g.scene.remove(this.meshes[1]!, this.group); this.sprite.dispose(); this.mark.dispose(); for (const x of this.shapes.values()) x.dispose(); this.brass.dispose(); for (const m of this.meshes) (m.material as THREE.Material).dispose(); }
}
