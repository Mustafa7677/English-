/** Screen-space passes: ambient occlusion, light shafts, bloom, exposure, colour grading, edge smoothing. */
import * as THREE from 'three';
import type { Uniforms } from './materials.ts';

export const FULLSCREEN_VS = 'precision highp float; out vec2 vUv; void main(){ vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(vUv*2.-1.,0.,1.); }';
const HEAD = 'precision highp float; precision highp int; precision highp sampler2DShadow; in vec2 vUv; layout(location=0) out vec4 o;\n';

/** One full-screen draw. */
export class Pass {
  readonly mat: THREE.RawShaderMaterial;
  private static scene = new THREE.Scene();
  private static cam = new THREE.Camera();
  private static mesh: THREE.Mesh | null = null;
  constructor(fs: string, uniforms: Uniforms = {}, opts: Partial<THREE.ShaderMaterialParameters> = {}, defines: Record<string, string | number> = {}) {
    this.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VS, fragmentShader: HEAD + fs, uniforms, depthTest: false, depthWrite: false, defines, ...opts });
  }
  set(name: string, v: unknown): this { this.mat.uniforms[name]!.value = v; return this; }
  render(r: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null, layer = 0): void {
    if (!Pass.mesh) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      Pass.mesh = new THREE.Mesh(g); Pass.mesh.frustumCulled = false; Pass.scene.add(Pass.mesh);
    }
    Pass.mesh.material = this.mat; r.setRenderTarget(target, layer); r.render(Pass.scene, Pass.cam);
  }
  dispose(): void { this.mat.dispose(); }
}
const V2 = (): THREE.IUniform<THREE.Vector2> => ({ value: new THREE.Vector2() });
const T = (): THREE.IUniform<THREE.Texture | null> => ({ value: null });
const F = (v = 0): THREE.IUniform<number> => ({ value: v });

const AO_FS = /* glsl */ `
uniform sampler2D uDepth; uniform vec2 uPx; uniform vec4 uProjP; uniform float uRadius,uMid;
float lin(float d){ return uProjP.z/(uProjP.w-d); } // distance along the view axis
vec3 pos(vec2 uv){ float z=lin(textureLod(uDepth,uv,0.).r); return vec3((uv*2.-1.-vec2(uMid,0.))*uProjP.xy*z,z); }
void main(){
  float d=textureLod(uDepth,vUv,0.).r; if(d>=.99999||d<.045){ o=vec4(1.,d,0,1); return; }
  vec3 P=pos(vUv); vec3 r=pos(vUv+vec2(uPx.x,0.))-P,l=P-pos(vUv-vec2(uPx.x,0.)),u=pos(vUv+vec2(0.,uPx.y))-P,b=P-pos(vUv-vec2(0.,uPx.y));
  vec3 dx=abs(r.z)<abs(l.z)?r:l, dy=abs(u.z)<abs(b.z)?u:b; vec3 N=normalize(cross(dy,dx)); vec3 V=-normalize(P);
  if(dot(N,V)<0.) N=-N;
  vec2 ip=gl_FragCoord.xy; float n1=fract(52.9829189*fract(dot(ip,vec2(.06711056,.00583715)))), n2=fract(n1*7.31+dot(ip,vec2(.271,.619)));
  float rad=min(uRadius/(P.z*uProjP.y*2.),.22); float vis=0.;
  for(int s=0;s<2;s++){
    float a=(float(s)+n1)*1.5707963; vec2 dir=vec2(cos(a),sin(a)); vec2 st=dir*rad*vec2(uPx.x/uPx.y,1.);
    vec3 dv=vec3(dir,0.); vec3 ax=normalize(cross(dv,V)); vec3 pn=N-ax*dot(N,ax); float pl=length(pn)+1e-5; vec3 tg=cross(V,ax); float g=sign(dot(pn,tg))*acos(clamp(dot(pn,V)/pl,-1.,1.));
    vec2 h=vec2(-1.);
    for(int k=0;k<4;k++){ float t=(float(k)+n2+.08)/4.; t*=t; for(int q=0;q<2;q++){ vec2 uv=vUv+st*t*(q==0?1.:-1.); vec3 w=pos(uv)-P; float L=length(w); float c=dot(w,V)/max(L,1e-4); float f=clamp(1.-L/(uRadius*1.05),0.,1.); h[q]=max(h[q],mix(-1.,c,f)); } }
    vec2 ah=acos(clamp(h,-1.,1.)); float h0=g+clamp(-ah.y-g,-1.5707963,1.5707963), h1=g+clamp(ah.x-g,-1.5707963,1.5707963);
    vis+=pl*.25*((-cos(2.*h0-g)+cos(g)+2.*h0*sin(g))+(-cos(2.*h1-g)+cos(g)+2.*h1*sin(g)));
  }
  o=vec4(clamp(vis/2.,0.,1.),P.z,0.,1.);
}`;
const AO_BLUR_FS = /* glsl */ `
uniform sampler2D uTex; uniform vec2 uPx; uniform vec2 uDir;
void main(){ vec2 c=textureLod(uTex,vUv,0.).rg; float s=0.,w=0.; for(int i=-3;i<=3;i++){ vec2 t=textureLod(uTex,vUv+uDir*uPx*float(i),0.).rg; float k=exp(-float(i*i)*.16)*max(0.,1.-abs(t.g-c.g)*12./max(c.g,1.)); s+=t.r*k; w+=k; } o=vec4(w>0.?s/w:c.r,c.g,0.,1.); }`;

const SHAFT_FS = /* glsl */ `
uniform sampler2D uDepth; uniform sampler2DShadow uShadowMap; uniform mat4 uShadowMat; uniform mat4 uInvVP; uniform vec3 uCam,uSunDir,uSunCol,uAmb; uniform vec4 uShaft; // density, height, base, max distance
uniform float uTime; uniform sampler2D uNoise;
void main(){
  float d=textureLod(uDepth,vUv,0.).r; vec4 a=uInvVP*vec4(vUv*2.-1.,d*2.-1.,1.); vec3 P=a.xyz/a.w; vec3 D=P-uCam; float L=length(D); D/=L; if(d<.045) L=0.;
  float M=min(L,uShaft.w); float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); const int N=18; float dt=M/float(N); vec3 s=vec3(0.); float tr=1.;
  float mu=dot(D,uSunDir); float g=.55; float ph=(1.-g*g)/(12.566*pow(1.+g*g-2.*g*mu,1.5))+.035;
  for(int i=0;i<N;i++){ vec3 q=uCam+D*(float(i)+n)*dt; vec3 c=(uShadowMat*vec4(q,1.)).xyz; float v=(c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.)?texture(uShadowMap,vec3(c.xy,c.z-.0004)):1.;
    float de=uShaft.x*exp(-max(q.z-uShaft.z,0.)/uShaft.y)*(.55+.9*texture(uNoise,(q.xy+vec2(q.z*.7,uTime*9.))/520.).r); s+=tr*de*dt*(uSunCol*v*ph+uAmb*.02); tr*=exp(-de*dt); }
  o=vec4(s,L);
}`;
const SHAFT_BLUR_FS = /* glsl */ `
uniform sampler2D uTex; uniform vec2 uPx; void main(){ vec4 c=textureLod(uTex,vUv,0.); vec3 s=vec3(0.); float w=0.; for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ vec4 t=textureLod(uTex,vUv+vec2(x,y)*uPx,0.); float k=max(.001,1.-abs(t.a-c.a)*4./max(c.a,30.)); s+=t.rgb*k; w+=k; } o=vec4(s/w,c.a); }`;

const COMPOSE_FS = /* glsl */ `
uniform sampler2D uColor,uAo,uShaftTex,uDepth; uniform vec4 uProjP; uniform vec2 uAoPx; uniform vec2 uOn;
void main(){ vec4 c=textureLod(uColor,vUv,0.); float d=textureLod(uDepth,vUv,0.).r;
  if(uOn.x>.5&&d>.045&&d<.99999){ float z=uProjP.z/(uProjP.w-d); vec2 f=fract(vUv/uAoPx-.5), b=(floor(vUv/uAoPx-.5)+.5)*uAoPx; float s=0.,w=0.; for(int i=0;i<4;i++){ vec2 q=vec2(i&1,i>>1); vec2 t=textureLod(uAo,b+q*uAoPx,0.).rg; vec2 m=mix(1.-f,f,q); float k=m.x*m.y*max(.0005,1.-abs(t.g-z)*20./z); s+=t.r*k; w+=k; } float ao=s/w; ao=mix(1.,ao,.92); vec3 al=ao*(1.+.35*(1.-ao)*vec3(1.,.55,.2)); c.rgb*=mix(vec3(1.),al,c.a); }
  if(uOn.y>.5) c.rgb+=textureLod(uShaftTex,vUv,0.).rgb;
  o=vec4(min(c.rgb,vec3(500.)),1.); }`;

const DOWN_FS = /* glsl */ `
uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
vec3 t(vec2 k){ vec3 c=textureLod(uTex,vUv+k*uPx,0.).rgb; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=1./(1.+l*.06); float b=max(0.,l-1.1); c*=b/(max(l,1e-4))*.9+.02; } return c; }
void main(){ vec3 a=t(vec2(-2,2)),b=t(vec2(0,2)),c=t(vec2(2,2)),d=t(vec2(-2,0)),e=t(vec2(0)),f=t(vec2(2,0)),g=t(vec2(-2,-2)),h=t(vec2(0,-2)),i=t(vec2(2,-2)),j=t(vec2(-1,1)),k=t(vec2(1,1)),l=t(vec2(-1,-1)),m=t(vec2(1,-1)); o=vec4(e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125,1.); }`;
const UP_FS = /* glsl */ `
uniform sampler2D uTex,uPrev; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 s=textureLod(uTex,vUv,0.).rgb*4.; s+=(textureLod(uTex,vUv+vec2(uPx.x,0),0.).rgb+textureLod(uTex,vUv-vec2(uPx.x,0),0.).rgb+textureLod(uTex,vUv+vec2(0,uPx.y),0.).rgb+textureLod(uTex,vUv-vec2(0,uPx.y),0.).rgb)*2.; s+=textureLod(uTex,vUv+uPx,0.).rgb+textureLod(uTex,vUv-uPx,0.).rgb+textureLod(uTex,vUv+vec2(uPx.x,-uPx.y),0.).rgb+textureLod(uTex,vUv+vec2(-uPx.x,uPx.y),0.).rgb; o=vec4(textureLod(uPrev,vUv,0.).rgb+s/16.*uMix,1.); }`;

/** Average scene brightness, eased over time so that walking into a dark hall lets the eyes adapt. */
const EXPOSE_FS = /* glsl */ `
uniform sampler2D uTex,uOld; uniform float uK; uniform float uReset;
void main(){ float s=0.,w=0.; for(int y=0;y<9;y++)for(int x=0;x<16;x++){ vec2 u=(vec2(x,y)+.5)/vec2(16.,9.); vec2 c=u-.5; float k=exp(-dot(c,c)*3.2); vec3 q=textureLod(uTex,u,0.).rgb; s+=log2(max(dot(q,vec3(.2126,.7152,.0722)),.004))*k; w+=k; } float l=exp2(s/w); float old=texelFetch(uOld,ivec2(0),0).r; o=vec4(uReset>.5||!(old>0.)?l:mix(old,l,uK)); }`;

const FINAL_FS = /* glsl */ `
uniform sampler2D uColor,uBloom,uExpo; uniform float uExposure,uBloomK,uTime,uAuto; uniform vec4 uGrade; // saturation, warmth, contrast, brightness
uniform float uFlash,uHurt,uVig,uGrain,uDesat;
vec3 agx(vec3 v){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=A*v; v=clamp(log2(max(v,vec3(1e-10))),-12.47393,4.026069); v=(v+12.47393)/(4.026069+12.47393); vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
vec3 agxEnd(vec3 v){ const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); v=B*v; return pow(max(v,vec3(0.)),vec3(2.2)); }
vec3 oetf(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),c)); }
void main(){
  vec3 c=textureLod(uColor,vUv,0.).rgb; vec3 bl=textureLod(uBloom,vUv,0.).rgb;
  c+=bl*uBloomK;
  float l=texelFetch(uExpo,ivec2(0),0).r; float e=uExposure*mix(1.,clamp(pow(.62/max(l,.01),.55),.62,2.3),uAuto); c*=e;
  c*=vec3(1.+uGrade.y*.09,1.+uGrade.y*.015,1.-uGrade.y*.09);
  c=agx(c); float g=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,vec3(0.)),vec3(uGrade.z*1.24)); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,uGrade.x*1.1*(1.-uDesat)); c=agxEnd(c);
  vec2 q=vUv-.5; c*=1.-uVig*dot(q,q)*1.5; c*=uGrade.w;
  float hr=smoothstep(.12,.62,dot(q*vec2(1.05,1.),q)*1.9); c=mix(c,vec3(.32,.012,.008)*(.25+c),uHurt*hr);
  c=mix(c,vec3(1.),uFlash);
  c=oetf(clamp(c,0.,1.)); float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.7,vec2(12.9898,78.233)))*43758.5453)-.5; c+=n*(uGrain+1.)/255.;
  o=vec4(c,dot(c,vec3(.299,.587,.114)));
}`;
const FXAA_FS = /* glsl */ `
uniform sampler2D uTex; uniform vec2 uPx; uniform float uSharp;
float L(vec2 p){ return textureLod(uTex,p,0.).a; }
void main(){
  vec4 m=textureLod(uTex,vUv,0.); float n=L(vUv+vec2(0,uPx.y)),s=L(vUv-vec2(0,uPx.y)),e=L(vUv+vec2(uPx.x,0)),w=L(vUv-vec2(uPx.x,0)); float mx=max(m.a,max(max(n,s),max(e,w))),mn=min(m.a,min(min(n,s),min(e,w))),R=mx-mn;
  if(R<max(.04,mx*.11)){ vec3 b=(textureLod(uTex,vUv+vec2(0,uPx.y),0.).rgb+textureLod(uTex,vUv-vec2(0,uPx.y),0.).rgb+textureLod(uTex,vUv+vec2(uPx.x,0),0.).rgb+textureLod(uTex,vUv-vec2(uPx.x,0),0.).rgb)*.25; o=vec4(clamp(m.rgb+(m.rgb-b)*uSharp,0.,1.),1.); return; }
  float nw=L(vUv+uPx*vec2(-1,1)),ne=L(vUv+uPx),sw=L(vUv-uPx),se=L(vUv+uPx*vec2(1,-1)); float sub=clamp(abs((2.*(n+s+e+w)+nw+ne+sw+se)/12.-m.a)/R,0.,1.); sub=smoothstep(0.,1.,sub); sub=sub*sub*.7;
  float eh=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m.a)+abs(ne+se-2.*e), ev=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m.a)+abs(sw+se-2.*s); bool hz=eh>=ev; float a=hz?s:w,b=hz?n:e; float ga=abs(a-m.a),gb=abs(b-m.a); float st=hz?uPx.y:uPx.x; float av; if(ga>=gb){ st=-st; av=.5*(a+m.a); } else av=.5*(b+m.a); float gr=.25*max(ga,gb);
  vec2 uv=vUv; if(hz) uv.y+=st*.5; else uv.x+=st*.5; vec2 of=hz?vec2(uPx.x,0.):vec2(0.,uPx.y); vec2 u1=uv-of,u2=uv+of; float l1=L(u1)-av,l2=L(u2)-av; bool d1=abs(l1)>=gr,d2=abs(l2)>=gr;
  for(int i=0;i<8;i++){ float k=i<3?1.:i<6?2.:4.; if(!d1){ u1-=of*k; l1=L(u1)-av; d1=abs(l1)>=gr; } if(!d2){ u2+=of*k; l2=L(u2)-av; d2=abs(l2)>=gr; } if(d1&&d2) break; }
  float D1=hz?vUv.x-u1.x:vUv.y-u1.y,D2=hz?u2.x-vUv.x:u2.y-vUv.y; bool fw=D1<D2; float of2=-min(D1,D2)/(D1+D2)+.5; bool ok=((m.a-av)<0.)!=((fw?l1:l2)<0.); float fo=max(ok?of2:0.,sub); vec2 f=vUv; if(hz) f.y+=fo*st; else f.x+=fo*st; o=vec4(textureLod(uTex,f,0.).rgb,1.);
}`;
const COPY_FS = 'uniform sampler2D uTex; void main(){ o=vec4(textureLod(uTex,vUv,0.).rgb,1.); }';

export interface PostSettings { ao: boolean; shafts: boolean; bloom: boolean; fxaa: boolean }
export interface Grade { exposure: number; saturation: number; warmth: number; contrast: number; brightness: number }

const rt = (w: number, h: number, type: THREE.TextureDataType, format: THREE.PixelFormat = THREE.RGBAFormat, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter): THREE.WebGLRenderTarget => {
  const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type, format, depthBuffer: false, generateMipmaps: false, minFilter: filter, magFilter: filter });
  t.texture.colorSpace = THREE.NoColorSpace; return t;
};

export class PostChain {
  hdr!: THREE.WebGLRenderTarget; w = 0; h = 0; /** How much the last pass sharpens. */ sharpen = 0.14;
  private ldr!: THREE.WebGLRenderTarget; private ao: THREE.WebGLRenderTarget[] = []; private shaft: THREE.WebGLRenderTarget[] = []; private bloom: THREE.WebGLRenderTarget[] = []; private up: THREE.WebGLRenderTarget[] = []; private expo: THREE.WebGLRenderTarget[];
  private p: Record<'ao' | 'aoBlur' | 'shaft' | 'shaftBlur' | 'compose' | 'down' | 'upsample' | 'expose' | 'final' | 'fxaa' | 'copy', Pass>;
  private frame = 0; private reset = true;
  /** Screen effects driven by the game, 0..1. */
  readonly fx = { flash: 0, hurt: 0, desat: 0, vignette: 0.55, grain: 0.6 };
  readonly grade: Grade = { exposure: 1, saturation: 1, warmth: 0, contrast: 1, brightness: 1 };
  set: PostSettings;
  constructor(w: number, h: number, set: PostSettings, shared: Uniforms, noise: THREE.Texture) {
    this.set = set; this.resize(w, h); this.expo = [0, 1].map(() => rt(1, 1, THREE.HalfFloatType, THREE.RGBAFormat, THREE.NearestFilter));
    this.p = {
      ao: new Pass(AO_FS, { uDepth: T(), uPx: V2(), uProjP: { value: new THREE.Vector4() }, uRadius: F(46), uMid: F() }),
      aoBlur: new Pass(AO_BLUR_FS, { uTex: T(), uPx: V2(), uDir: V2() }),
      shaft: new Pass(SHAFT_FS, { uDepth: T(), uShadowMap: shared.uShadowMap!, uShadowMat: shared.uShadowMat!, uInvVP: shared.uInvVP!, uCam: shared.uCam!, uSunDir: shared.uSunDir!, uSunCol: shared.uSunCol!, uAmb: { value: new THREE.Vector3() }, uShaft: { value: new THREE.Vector4() }, uTime: shared.uTime!, uNoise: { value: noise } }),
      shaftBlur: new Pass(SHAFT_BLUR_FS, { uTex: T(), uPx: V2() }),
      compose: new Pass(COMPOSE_FS, { uColor: T(), uAo: T(), uShaftTex: T(), uDepth: T(), uProjP: { value: new THREE.Vector4() }, uAoPx: V2(), uOn: V2() }),
      down: new Pass(DOWN_FS, { uTex: T(), uPx: V2(), uFirst: F() }), upsample: new Pass(UP_FS, { uTex: T(), uPrev: T(), uPx: V2(), uMix: F(1) }),
      expose: new Pass(EXPOSE_FS, { uTex: T(), uOld: T(), uK: F(), uReset: F() }),
      final: new Pass(FINAL_FS, { uColor: T(), uBloom: T(), uExpo: T(), uExposure: F(1), uBloomK: F(0.14), uTime: shared.uTime!, uAuto: F(1), uGrade: { value: new THREE.Vector4() }, uFlash: F(), uHurt: F(), uVig: F(), uGrain: F(), uDesat: F() }),
      fxaa: new Pass(FXAA_FS, { uTex: T(), uPx: V2(), uSharp: F(0.12) }), copy: new Pass(COPY_FS, { uTex: T() }),
    };
  }
  /** Pictures of another size. Programs, exposure and effects stay, so that it can be done while somebody plays. */
  resize(w: number, h: number): void {
    this.release(); this.w = w; this.h = h; const { set } = this, H = THREE.HalfFloatType, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), qw = Math.ceil(w / 4), qh = Math.ceil(h / 4);
    this.hdr = rt(w, h, H); this.ldr = rt(w, h, THREE.UnsignedByteType);
    this.ao = set.ao ? [rt(hw, hh, H, THREE.RGFormat, THREE.NearestFilter), rt(hw, hh, H, THREE.RGFormat, THREE.NearestFilter)] : [];
    this.shaft = set.shafts ? [rt(qw, qh, H), rt(qw, qh, H)] : []; this.bloom = []; this.up = [];
    for (let i = 0, a = hw, b = hh; i < 6 && Math.min(a, b) >= 4; i++, a = Math.ceil(a / 2), b = Math.ceil(b / 2)) { this.bloom.push(rt(a, b, H)); this.up.push(rt(a, b, H)); }
  }
  private release(): void { if (this.w) for (const t of [this.hdr, this.ldr, ...this.ao, ...this.shaft, ...this.bloom, ...this.up]) t.dispose(); }
  setAir(density: number, height: number, base: number, distance: number, ambient: THREE.Vector3): void { (this.p.shaft.mat.uniforms.uShaft!.value as THREE.Vector4).set(density, height, base, distance); (this.p.shaft.mat.uniforms.uAmb!.value as THREE.Vector3).copy(ambient); }

  /** Lighting-aware occlusion and shafts; the result is the scene that transparent things are drawn onto. */
  compose(r: THREE.WebGLRenderer, color: THREE.Texture, depth: THREE.Texture, cam: THREE.PerspectiveCamera): THREE.WebGLRenderTarget {
    const th = Math.tan((cam.fov * Math.PI) / 360), n = cam.near, f = cam.far, P = this.p;
    // distance = far*near/(far-near) / (far/(far-near) - depth)
    const proj = new THREE.Vector4(th * cam.aspect, th, (f * n) / (f - n), f / (f - n));
    if (this.set.ao && this.ao.length) {
      const [a, b] = this.ao as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget], px = new THREE.Vector2(1 / a.width, 1 / a.height);
      P.ao.set('uDepth', depth).set('uPx', px).set('uProjP', proj).set('uMid', -cam.projectionMatrix.elements[8]!).render(r, a);
      P.aoBlur.set('uTex', a.texture).set('uPx', px).set('uDir', new THREE.Vector2(1, 0)).render(r, b);
      P.aoBlur.set('uTex', b.texture).set('uDir', new THREE.Vector2(0, 1)).render(r, a);
    }
    if (this.set.shafts && this.shaft.length) {
      const [a, b] = this.shaft as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
      P.shaft.set('uDepth', depth).render(r, a);
      P.shaftBlur.set('uTex', a.texture).set('uPx', new THREE.Vector2(1 / a.width, 1 / a.height)).render(r, b);
    }
    P.compose.set('uColor', color).set('uDepth', depth).set('uProjP', proj).set('uAo', this.ao[0]?.texture ?? null).set('uAoPx', new THREE.Vector2(1 / Math.ceil(this.w / 2), 1 / Math.ceil(this.h / 2))).set('uShaftTex', this.shaft[1]?.texture ?? null).set('uOn', new THREE.Vector2(+(this.set.ao && this.ao.length > 0), +(this.set.shafts && this.shaft.length > 0))).render(r, this.hdr);
    return this.hdr;
  }

  finish(r: THREE.WebGLRenderer, dt: number, out: THREE.WebGLRenderTarget | null): void {
    const P = this.p, B = this.bloom, U = this.up, g = this.grade;
    if (this.set.bloom) {
      B.forEach((t, i) => { const s = i ? B[i - 1]! : this.hdr; P.down.set('uTex', s.texture).set('uPx', new THREE.Vector2(1 / s.width, 1 / s.height)).set('uFirst', i ? 0 : 1).render(r, t); });
      for (let i = B.length - 2; i >= 0; i--) { const s = i === B.length - 2 ? B[i + 1]! : U[i + 1]!; P.upsample.set('uTex', s.texture).set('uPrev', B[i]!.texture).set('uPx', new THREE.Vector2(1 / s.width, 1 / s.height)).set('uMix', 0.85).render(r, U[i]!); }
    }
    const a = this.expo[this.frame & 1]!, b = this.expo[(this.frame + 1) & 1]!;
    P.expose.set('uTex', this.hdr.texture).set('uOld', a.texture).set('uK', 1 - Math.exp(-dt * 2.6)).set('uReset', this.reset ? 1 : 0).render(r, b); this.reset = false; this.frame++;
    const u = P.final.mat.uniforms;
    P.final.set('uColor', this.hdr.texture).set('uBloom', U[0]!.texture).set('uExpo', b.texture).set('uExposure', g.exposure).set('uBloomK', this.set.bloom ? 0.16 : 0).set('uVig', this.fx.vignette).set('uGrain', this.fx.grain).set('uDesat', this.fx.desat).set('uFlash', this.fx.flash).set('uHurt', this.fx.hurt);
    (u.uGrade!.value as THREE.Vector4).set(g.saturation, g.warmth, g.contrast, g.brightness);
    P.final.render(r, this.ldr);
    if (this.set.fxaa) P.fxaa.set('uTex', this.ldr.texture).set('uPx', new THREE.Vector2(1 / this.w, 1 / this.h)).set('uSharp', this.sharpen).render(r, out);
    else P.copy.set('uTex', this.ldr.texture).render(r, out);
  }
  cut(): void { this.reset = true; }
  dispose(): void { this.release(); for (const t of this.expo) t.dispose(); for (const p of Object.values(this.p)) p.dispose(); }
}
