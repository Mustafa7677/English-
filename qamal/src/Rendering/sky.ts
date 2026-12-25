/** Sky dome with clouds and a distant skyline, rendered once into a cube map and then only sampled. */
import * as THREE from 'three';
import type { EnvDef } from '../Maps/types.ts';
import { NOISE_GLSL } from '../Textures/noise.glsl.ts';
import type { Uniforms } from './materials.ts';
import { made } from './programs.ts';
import { CUBE_FACES } from './reflections.ts';
import { SKY_GLSL, sunDirection } from './skyModel.ts';

/** What may stand at the horizon. The number of each is its place in this list. */
export const SKYLINES = ['dunes', 'mountains', 'forest', 'industrial', 'river', 'alps'] as const satisfies readonly EnvDef['skyline'][];
const ROWS = [0, 1, 2, 3] as const;

/** Paints the air with its clouds and the sun, or (ROW) one of the four rows of what stands before it, from the farthest to the nearest. PLAIN: the air without clouds. */
export const SKY_FS = /* glsl */ `
${NOISE_GLSL}
in vec2 vUv; uniform mat3 uFace; uniform vec3 uSunDir,uSkyTint,uFogC; uniform int uRow; layout(location=0) out vec4 o;
${SKY_GLSL}
float nf(vec2 p,int s){ float a=.5,v=0.; for(int i=0;i<6;i++){ v+=a*gn(p,ivec2(4096),s+i); p=p*2.03+17.3; a*=.5; } return v; }
float rdg(float x,float f,int s){ return gn(vec2(x*f+100.,float(s)*3.7+9.),ivec2(4096),s); }
float rib(vec2 p,int s){ float x=p.x*74., y=p.y*7.; float a=abs(nf(vec2(x+y*1.3,y*.5),s)), b=abs(nf(vec2(x-y*1.3,y*.5+5.),s+3)); return 1.-2.4*min(a,b)-.8*abs(nf(vec2(x*2.7,y*2.1),s+7)); }
float ridgeH(float az,float f,int s){ return rdg(az,f,s)*.6+rdg(az,f*2.7,s+1)*.25+rdg(az,f*7.1,s+2)*.1+rdg(az,f*19.,s+3)*.04; }
void main(){
  vec3 d=normalize(uFace*vec3(vUv*2.-1.,1.)), c;
  #ifdef ROW
  int i=ROW, sd=int(uSkyP.w); float q=float(i), az=atan(d.y,d.x)/6.2831853+.5, h, haze=.88-.17*q, shade=.8; vec3 col=uSkyTint;
  #if SKYLINE==0
  h=.052-.011*q+ridgeH(az,14.+q*9.,sd+i*11)*(.032-.004*q); float h2=.052-.011*q+ridgeH(az+.0025,14.+q*9.,sd+i*11)*(.032-.004*q); shade=.72+sat((h-h2)*60.*sign(uSunDir.y+.001))*.5;
  #elif SKYLINE==1
  float r=ridgeH(az,11.+q*7.,sd+i*11); h=.13-.03*q+(1.-abs(r)*2.2)*(.085-.016*q); shade=.62+.35*nf(vec2(az*160.,d.z*70.),sd+40+i); if(i==0) col=mix(col,vec3(.95,.97,1.),smoothstep(.13,.19,d.z+.02*r));
  #elif SKYLINE==2
  h=.055-.009*q+ridgeH(az,16.+q*8.,sd+i*11)*.03+abs(gn(vec2(az*(420.+q*160.),q),ivec2(4096),sd+60+i))*(.013-.002*q); shade=.55+.5*gn(vec2(az*900.,d.z*300.),ivec2(4096),sd+70+i);
  #elif SKYLINE==3
  float k=floor(az*(70.+q*40.)); vec3 r=h3(ivec2(int(k),i),sd+80); float fx=fract(az*(70.+q*40.)); h=.016+.03*r.x*step(.25,r.y)-.002*q; if(r.z>.86&&abs(fx-.5)<.09) h=.10+.05*r.x; if(r.z<.1){ float t=abs(fx-.5)*2.; h=.05+.03*t*t; } shade=.7+.2*step(.5,fract(d.z*240.));
  #elif SKYLINE==4
  h=.03-.006*q+ridgeH(az,15.+q*8.,sd+i*11)*.012; float k=floor(az*(120.+q*60.)); vec3 r=h3(ivec2(int(k),i),sd+90); float fx=fract(az*(120.+q*60.))-.5; float th=.03+.022*r.x; if(r.y>.45){ if(abs(fx)<.03) h=max(h,h+th); float cr=length(vec2(fx*.9,(d.z-h*0.-.03-th-.0)*42.*.55)); if(cr<.42*(.7+.3*abs(sin(atan((d.z-.03-th)*30.,fx)*4.)))) h=max(h,d.z+.001); } shade=.75;
  #else
  // a wall of snow in the south, spruce woods and foothills before it, open steppe in the north
  float so=.5+.5*cos((az-.25)*TAU); so=smoothstep(.1,.95,so); haze=.52-.1*q;
  #if ROW==0
  float r=ridgeH(az,15.,sd), r2=ridgeH(az,41.,sd+5); h=.03+.165*so+(1.-abs(r)*2.6)*(.012+.085*so)+(.5-abs(r2))*.03*so;
  // ribs that run down from the crest to both sides; the side turned to the sun is bright, the other blue
  float side=-dot(uSunDir.xy,vec2(-d.y,d.x)), e=.0011, drop=h-d.z; vec2 p=vec2(az,drop); float rp=rib(p,sd+50), k=rp-rib(p-vec2(e,0.),sd+50), lit=sat(.5+k*side*3.4), crag=nf(vec2(az*420.,d.z*120.+drop*60.),sd+57);
  float snow=smoothstep(.07,.15,d.z+.05*rp+.03*crag)*(1.-.6*smoothstep(.12,.34,crag+.2*(.5-lit)));
  col=mix(uSkyTint*vec3(.62,.7,.84),mix(vec3(.62,.74,.98),vec3(1.,.98,.95),lit),snow); shade=mix(.7,1.28,lit);
  #elif ROW==1
  h=.022+.085*so+ridgeH(az,24.,sd+13)*(.012+.05*so); float w=nf(vec2(az*210.,d.z*80.),sd+61); col=mix(uSkyTint*vec3(.42,.62,.5),uSkyTint*vec3(.62,.72,.44),smoothstep(-.05,.3,nf(vec2(az*60.,d.z*30.),sd+63))); shade=.72+.5*w;
  #elif ROW==2
  h=.018+.036*so+ridgeH(az,31.,sd+26)*.026; col=vec3(.36,.43,.2); shade=.8+.45*nf(vec2(az*260.,d.z*150.),sd+71);
  #else
  h=.012+.012*so+abs(gn(vec2(az*520.,1.),ivec2(4096),sd+81))*.014+ridgeH(az,40.,sd+39)*.008; col=vec3(.2,.29,.12); shade=.7+.6*gn(vec2(az*1100.,d.z*420.),ivec2(4096),sd+83);
  #endif
  #endif
  if(!(d.z<h)) discard;
  c=mix(col*uSkyP.x*shade*(.55+.35*max(0.,uSunDir.z)),uFogC,haze*exp(-max(0.,d.z)*3.));
  #else
  c=skyBase(d,uSunDir); float mu=dot(d,uSunDir);
  #ifndef PLAIN
  if(d.z>.004){
    vec2 p=d.xy/(d.z+.09)*1.25; float cov=uSkyP.y; vec2 w=vec2(nf(p*.35,3),nf(p*.35+9.,5))*1.1;
    float a=nf(p*.8+w,11), b=nf(vec2(p.x*.45+p.y*.2,p.y*1.6)+w*.7,23); float cum=smoothstep(.34-cov*.75,.62-cov*.55,a+.18*b), cir=smoothstep(.05,.75,b+.35*cov)*.42*(.35+cov);
    float sh=nf((p+uSunDir.xy*.16)*.8+w,11); float lit=sat(.62+(a-sh)*2.2); vec3 cc=uCloudCol*(.55+.75*lit)*uSkyP.x+uSkySun*uSkyP.x*(pow(max(0.,mu),10.)*1.3+.12*lit); float f=smoothstep(.01,.22,d.z); c=mix(c,cc,cum*f*.94); c=mix(c,uCloudCol*uSkyP.x*1.02+uSkySun*pow(max(0.,mu),8.)*.8,cir*f*(1.-cum));
  }
  #endif
  float disc=smoothstep(.99988,.99996,mu); c+=uSkySun*disc*60.; c+=uSkySun*pow(max(0.,mu),900.)*4.;
  #endif
  if(d.z<0.) c=mix(c,uFogC*.92,exp(d.z*9.));
  o=vec4(min(c,vec3(400.)),1.);
}`;

type Defines = Record<string, string | number>;
/**
 * The programs that paint a sky one over the other, and which rows each of them paints; `null` is the air.
 * One program for everything would spare the graphics card some work. But browsers on Windows hand it to Microsoft's compiler, which writes out every loop and
 * every call: with all skylines in one it needed almost five minutes, and until then loading stood still. So a program knows only its own skyline, and where the rows have
 * nothing in common only its own row.
 */
export function stepsOf(k: EnvDef['skyline']): { defines: Defines; rows: readonly (number | null)[] }[] {
  const SKYLINE = SKYLINES.indexOf(k), rows = k === 'alps' ? ROWS.map((n) => ({ defines: { SKYLINE, ROW: n }, rows: [n] })) : [{ defines: { SKYLINE, ROW: 'uRow' }, rows: ROWS }]; return [{ defines: {}, rows: [null] }, ...rows];
}

/** The paint for one sky. */
export class SkyPaint {
  readonly env: EnvDef; readonly sun: THREE.Vector3; steps: { m: THREE.RawShaderMaterial; rows: readonly (number | null)[] }[]; private readonly u: Uniforms;
  constructor(env: EnvDef) {
    const s = sunDirection(env), V = (c: readonly number[]): THREE.Vector3 => new THREE.Vector3(c[0], c[1], c[2]); this.env = env; this.sun = new THREE.Vector3(s.x, s.y, s.z);
    this.u = {
      uFace: { value: new THREE.Matrix3() }, uRow: { value: 0 }, uSunDir: { value: this.sun }, uZenith: { value: V(env.zenith) }, uHorizon: { value: V(env.horizon) }, uGround: { value: V(env.ground) }, uCloudCol: { value: V(env.cloudColor) }, uSkySun: { value: V(env.sunColor) },
      uSkyP: { value: new THREE.Vector4(env.skyPower, env.cloud, 0, 7) }, uSkyTint: { value: V(env.skylineTint) }, uFogC: { value: V(env.fogColor) },
    };
    this.steps = stepsOf(env.skyline).map(({ defines, rows }) => ({ m: this.make(defines), rows }));
  }
  private make(defines: Defines): THREE.RawShaderMaterial { return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, defines, vertexShader: `out vec2 vUv; void main(){ vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(vUv*2.-1.,0.,1.); }`, fragmentShader: SKY_FS, uniforms: this.u }); }
  /** Waits for the programs, but not longer than `limit` ms: better a horizon that lacks a row of hills than a game that never begins. True when nothing is missing. */
  async ready(r: Pick<THREE.WebGLRenderer, 'compileAsync'>, limit: number): Promise<boolean> {
    const ok = await made(r, this.steps.map((s) => s.m), limit), late = this.steps.filter((s) => !ok.has(s.m)); if (!late.length) return true;
    // to give a program back before it is ready would mean to wait for it
    for (const { m } of late) void made(r, [m], 1e9).then(() => m.dispose());
    this.steps = this.steps.filter((s) => ok.has(s.m)); if (late.some((s) => s.rows.includes(null))) this.steps.unshift({ m: this.make({ PLAIN: 1 }), rows: [null] }); return false;
  }
  /** Paints the six sides of a cube. `quad` is anything that calls the program for three corners. */
  over(r: THREE.WebGLRenderer, cube: THREE.WebGLCubeRenderTarget, quad: THREE.Mesh): void {
    const sc = new THREE.Scene(), cam = new THREE.Camera(), face = this.u.uFace!.value as THREE.Matrix3; sc.add(quad);
    for (let i = 0; i < 6; i++) { face.set(...CUBE_FACES[i]!).transpose(); r.setRenderTarget(cube, i); for (const s of this.steps) for (const row of s.rows) { this.u.uRow!.value = row ?? 0; quad.material = s.m; r.render(sc, cam); } }
  }
  dispose(): void { for (const s of this.steps) s.m.dispose(); }
}

export class Sky {
  readonly cube: THREE.WebGLCubeRenderTarget;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  readonly sun: THREE.Vector3;

  constructor(renderer: THREE.WebGLRenderer, paint: SkyPaint, size: number, shared: Uniforms, common: string) {
    this.sun = paint.sun; this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const g = new THREE.BufferGeometry(), quad = new THREE.Mesh(g), old = renderer.getRenderTarget(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); quad.frustumCulled = false;
    paint.over(renderer, this.cube, quad); renderer.setRenderTarget(old); paint.dispose();
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { ...shared, uSky: { value: this.cube.texture } },
      vertexShader: `uniform mat4 uInvVP; out vec3 vD; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 a=uInvVP*vec4(p,1.,1.); vec4 b=uInvVP*vec4(p,-1.,1.); vD=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(p,1.,1.); }`,
      fragmentShader: `${common}\nin vec3 vD; uniform samplerCube uSky; layout(location=0) out vec4 o; void main(){ vec3 d=normalize(vD); vec3 c=texture(uSky,d).rgb; c=mix(c,fogColor(d),.55*exp(-max(d.z,0.)*22.)*uFogP.w); o=vec4(c,0.); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 100;
  }
  dispose(): void { this.cube.dispose(); this.mesh.material.dispose(); this.mesh.geometry.dispose(); }
}
