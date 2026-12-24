/** Window panes and pools: transparent surfaces of the level. */
import * as THREE from 'three';
import { Ripples } from '../Effects/ripples.ts';
import type { MapData } from '../Maps/types.ts';
import { DEPTH_GLSL } from './effectsView.ts';
import { rawMesh } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { COMMON_GLSL } from './shaderLib.ts';

const VS = 'in vec3 position; uniform mat4 viewMatrix,projectionMatrix; out vec3 vP; out float vD; void main(){ vP=position; vec4 v=viewMatrix*vec4(position,1.); vD=-v.z; gl_Position=projectionMatrix*v; }';
const GLASS_FS = `${COMMON_GLSL}${DEPTH_GLSL}` + /* glsl */ `
in vec3 vP; in float vD; uniform vec3 uN,uTint,uE; uniform float uProbe; layout(location=0) out vec4 o;
void main(){
  float s=sceneDist(); if(gun||s<vD-.3) discard; vec3 V=normalize(uCam-vP),N=dot(V,uN)<0.?-uN:uN; vec2 q=vec2(dot(vP.xy,vec2(-uN.y,uN.x)),vP.z); vec4 a=texture(uNoise,q/71.),b=texture(uNoise,q/19.+.4);
  vec3 T=vec3(-uN.y,uN.x,0.); N=normalize(N+(T*(a.r-.5)+vec3(0.,0.,a.g-.5))*.035); float nv=sat(dot(N,V)),f=.045+.955*pow(1.-nv,5.); vec3 R=reflect(-V,N); vec3 c=envAt(R,.04,uProbe)*f*1.15;
  float g=sat(dot(R,uSunDir)); c+=uSunCol*f*pow(g,900.)*14.; float dirt=.07+.2*smoothstep(.45,.85,a.b)+.12*smoothstep(.5,.8,b.a); c+=uTint*uE/PI*dirt*.34; float cover=clamp(f+dirt*.45+.1,0.,1.); o=vec4(applyFog(c,vP)*1.,cover);
}`;
/** Rings on the water that can be seen at once. */
export const RINGS = 8;
const WATER_FS = `${COMMON_GLSL}${DEPTH_GLSL}` + /* glsl */ `
in vec3 vP; in float vD; uniform vec3 uTint,uE; uniform vec2 uFlow; uniform float uProbe; uniform vec4 uRings[${RINGS}]; layout(location=0) out vec4 o;
// water that hardly flows lies almost still
vec2 wave(vec2 p){ vec2 t=uTime*uFlow*.05; vec4 a=texture(uNoise,p/118.+t),b=texture(uNoise,p/47.-t*1.7+.3),c=texture(uNoise,p/21.+t.yx*2.3+.7); return ((a.rg-.5)*.6+(b.gb-.5)*.42+(c.br-.5)*.24)*mix(.16,1.,smoothstep(0.,.05,length(uFlow))); }
// slope of the rings: a few waves around a front that runs outwards
vec2 rings(vec2 p){ vec2 s=vec2(0.); for(int i=0;i<${RINGS};i++){ vec4 r=uRings[i]; if(r.w<=0.) continue; vec2 d=p-r.xy; float l=length(d)+.01,f=4.+r.z*42.,w=l-f; s+=d/l*sin(w*.7)*r.w*exp(-r.z*1.5)*smoothstep(${Ripples.LIFE.toFixed(2)},1.4,r.z)*exp(-w*w/(16.+r.z*80.))/(1.+f*.02); } return s; }
void main(){
  float s=sceneDist(); if(gun||s<vD-.2) discard; vec3 D=vP-uCam; float L=length(D); vec3 V=-D/L; float thick=(s-vD)*L/max(vD,1.); vec2 w=wave(vP.xy)*mix(.34,.1,smoothstep(100.,900.,L))+rings(vP.xy)*.55; vec3 N=normalize(vec3(-w,1.));
  float nv=sat(dot(N,V)),f=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-V,N); R.z=abs(R.z); float sh=shadowAt(vP,vec3(0.,0.,1.),ign(gl_FragCoord.xy)); vec3 spec=envAt(R,.03,uProbe)*f; vec3 H=normalize(V+uSunDir); spec+=uSunCol*sh*pow(sat(dot(N,H)),700.)*18.*(.2+f);
  float k=1.-exp(-thick*.034); vec3 body=uTint*(uE/PI*1.5+uSunCol*sh*.13)*(1.+.5*(w.x+w.y)); float edge=smoothstep(3.4,.4,thick+(texture(uNoise,vP.xy/23.+uTime*.01).r-.5)*3.); vec3 foam=vec3(.8)*(uE/PI+uSunCol*sh*.2)*edge*.3; float a=clamp(k*.88+edge*.12,0.,.94);
  o=vec4(applyFog(body*a*(1.-f)+foam+spec,vP),max(a,f));
}`;

export class GlassView {
  readonly panes: THREE.Mesh[] = []; private pools: THREE.Mesh[] = []; private g: GameRenderer;
  /** `rings` holds x, y, age and strength of every ring, see Effects/ripples.ts. */
  constructor(g: GameRenderer, map: MapData, rings: Float32Array) {
    this.g = g; const look = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };
    const quad = (c: readonly number[]): THREE.BufferGeometry => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c), 3)); q.setIndex(Array.from({ length: c.length / 3 - 2 }, (_, i) => [0, i + 1, i + 2]).flat()); q.computeBoundingSphere(); return q; }, e = (x: number, y: number, z: number): THREE.Vector3 => { const s = g.irradiance(x, y, z); return new THREE.Vector3(s[0], s[4], s[8]); };
    for (const p of map.glass) { const c = p.corners, x = (c[0].x + c[2].x) / 2, y = (c[0].y + c[2].y) / 2, z = (c[0].z + c[2].z) / 2, m = g.mats.make(VS, GLASS_FS, {}, { uN: { value: new THREE.Vector3(p.n.x, p.n.y, p.n.z) }, uTint: { value: new THREE.Vector3(...p.tint) }, uE: { value: e(x + p.n.x * 20, y + p.n.y * 20, z) }, uProbe: { value: g.reflections?.nearest(x + p.n.x * 30, y + p.n.y * 30, z) ?? 0 } }); Object.assign(m, look); this.panes.push(this.show(quad(c.flatMap((q) => [q.x, q.y, q.z])), m, 2)); }
    for (const w of map.waters) { const x = (w.x0 + w.x1) / 2, y = (w.y0 + w.y1) / 2, m = g.mats.make(VS, WATER_FS, {}, { uTint: { value: new THREE.Vector3(...w.tint) }, uFlow: { value: new THREE.Vector2(...w.flow) }, uRings: { value: rings }, uE: { value: e(x, y, w.z + 30) }, uProbe: { value: g.reflections?.nearest(x, y, w.z + 40) ?? 0 } }); Object.assign(m, look); this.pools.push(this.show(quad(w.round ? Array.from({ length: 40 }, (_, i) => { const a = (i * Math.PI) / 20, r = (w.x1 - w.x0) / 2; return [x + r * Math.cos(a), y + r * Math.sin(a), w.z]; }).flat() : [w.x0, w.y0, w.z, w.x1, w.y0, w.z, w.x1, w.y1, w.z, w.x0, w.y1, w.z]), m, 1)); }
  }
  private show(geo: THREE.BufferGeometry, m: THREE.RawShaderMaterial, order: number): THREE.Mesh { const o = rawMesh(geo, m); o.frustumCulled = true; o.renderOrder = order; this.g.overlay.add(o); return o; }
  /** All panes are whole again. */
  close(): void { for (const p of this.panes) p.visible = true; }
  /** A pane is gone. */
  open(i: number): void { const p = this.panes[i]; if (p) p.visible = false; }
  dispose(): void { for (const m of [...this.panes, ...this.pools]) { this.g.overlay.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
