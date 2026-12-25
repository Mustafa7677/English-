/** Shared GLSL: packing, noise lookups, BRDF, shadows, reflections, fog. */
export const COMMON_GLSL = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2DShadow; precision highp sampler3D;
#define PI 3.14159265
uniform float uTime; uniform vec3 uCam; uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform sampler2DShadow uShadowMap; uniform mat4 uShadowMat; uniform vec4 uShadowP; // texel uv, texel HU, softness, on
uniform sampler2DShadow uDynMap; uniform mat4 uDynMat; uniform vec4 uDynP;
uniform sampler2DArray uEnvTex; uniform vec4 uEnvP; // roughness steps, on, intensity, size
uniform float uEnvAvg[24];
uniform sampler2D uNoise;
uniform vec4 uFogCol; uniform vec4 uFogP; // density, height, base, sun scatter
uniform vec4 uLightPos[4]; uniform vec4 uLightCol[4]; uniform int uLightN;
float sat(float x){ return clamp(x,0.,1.); }
vec3 sat3(vec3 x){ return clamp(x,vec3(0.),vec3(1.)); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 octEnc(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); return n.xy*.5+.5; }
vec3 octDec(vec2 f){ f=f*2.-1.; vec3 n=vec3(f,1.-abs(f.x)-abs(f.y)); float t=max(-n.z,0.); n.x+=n.x>=0.?-t:t; n.y+=n.y>=0.?-t:t; return normalize(n); }
const vec2 PD[16]=vec2[16](vec2(-.94,-.40),vec2(.95,-.77),vec2(-.09,-.93),vec2(.34,.29),vec2(-.92,.46),vec2(-.82,-.88),vec2(-.38,.28),vec2(.97,.76),vec2(.44,-.97),vec2(.54,-.47),vec2(-.26,-.42),vec2(.79,.19),vec2(-.24,.99),vec2(-.81,.91),vec2(.20,.79),vec2(.14,-.14));
float shadowAt(vec3 p,vec3 ng,float dither){
  float nl=dot(ng,uSunDir); if(nl<=0.) return 0.;
  float s=1.;
  if(uShadowP.w>.5){
    vec3 q=(uShadowMat*vec4(p+ng*uShadowP.y*(1.+1.6*(1.-nl)),1.)).xyz;
    if(all(greaterThan(q.xy,vec2(0.)))&&all(lessThan(q.xy,vec2(1.)))){
      float a=dither*6.2831853, c=cos(a), n=sin(a); mat2 r=mat2(c,n,-n,c)*(uShadowP.x*uShadowP.z); float t=0.; float z=q.z-.00012;
      for(int i=0;i<SHADOW_TAPS;i++) t+=texture(uShadowMap,vec3(q.xy+r*PD[i],z));
      s=t/float(SHADOW_TAPS);
    }
  }
  if(uDynP.w>.5&&s>0.){
    vec3 q=(uDynMat*vec4(p+ng*uDynP.y*1.4,1.)).xyz;
    if(all(greaterThan(q,vec3(.002)))&&all(lessThan(q,vec3(.998)))){
      float a=dither*6.2831853, c=cos(a), n=sin(a); mat2 r=mat2(c,n,-n,c)*(uDynP.x*uDynP.z); float t=0.;
      for(int i=0;i<8;i++) t+=texture(uDynMap,vec3(q.xy+r*PD[i*2],q.z-.0008));
      vec2 e=abs(q.xy*2.-1.); s*=mix(t/8.,1.,smoothstep(.85,.99,max(e.x,e.y)));
    }
  }
  return s;
}
vec2 envBRDF(float r,float nv){ const vec4 c0=vec4(-1.,-.0275,-.572,.022), c1=vec4(1.,.0425,1.04,-.04); vec4 k=r*c0+c1; float a=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y; return vec2(-1.04,1.04)*a+k.zw; }
float dGGX(float nh,float a){ float a2=a*a, d=(nh*a2-nh)*nh+1.; return a2/(PI*d*d); }
float vSmith(float nv,float nl,float a){ return .5/max(mix(2.*nl*nv,nl+nv,a),1e-4); }
vec3 fSch(vec3 f0,float vh){ float k=pow(1.-vh,5.); return f0+(1.-f0)*k*sat(50.*f0.g); }
struct Surf { vec3 alb; vec3 n; vec3 ng; float r; float m; float ao; vec3 E; float probe; float trans; vec3 emit; float sun; };
vec3 envAt(vec3 R,float rough,float probe){ if(uEnvP.y<.5) return mix(uFogCol.rgb*.6,uFogCol.rgb,.5+.5*R.z); vec2 u=octEnc(R); float s=uEnvP.w; u=(u*(s-2.)+1.)/s; float f=rough*(uEnvP.x-1.),a=floor(f); return mix(textureLod(uEnvTex,vec3(u,probe*uEnvP.x+a),0.).rgb,textureLod(uEnvTex,vec3(u,probe*uEnvP.x+min(a+1.,uEnvP.x-1.)),0.).rgb,f-a); }
/** Full lighting. Alpha is the share of ambient light, which the screen-space occlusion pass is allowed to darken. */
vec4 shade(Surf s,vec3 p,float dither){
  vec3 V=normalize(uCam-p), N=s.n; float nv=abs(dot(N,V))+1e-4; vec3 f0=mix(vec3(.04),s.alb,s.m), dif=s.alb*(1.-s.m); float a=max(s.r*s.r,.003);
  vec3 dirL=vec3(0.);
  float nl=dot(N,uSunDir); float sh=0.;
  if(s.sun>0.&&(nl>0.||s.trans>0.)){
    #ifdef VIEWMODEL
    sh=s.sun*shadowAt(mix(uCam,p,.3),uSunDir,dither); // looked up close to the eye, where there is never a wall
    #else
    sh=shadowAt(p,s.trans>0.?(dot(s.ng,uSunDir)<0.?-s.ng:s.ng):s.ng,dither)*s.sun;
    #endif
    if(nl>0.){ vec3 H=normalize(V+uSunDir); float nh=sat(dot(N,H)),vh=sat(dot(V,H)); vec3 F=s.trans>0.?f0*.6:fSch(f0,vh); /* leaves share the normal of their whole clump: a mirror at a flat angle would turn it white */ dirL+=(dif/PI*(1.-F)+min(dGGX(nh,a)*vSmith(nv,nl,a),24.)*F)*uSunCol*(nl*sh); }
    if(s.trans>0.) dirL+=dif/PI*s.trans*uSunCol*sh*(max(0.,-nl)*.8+pow(sat(dot(-V,uSunDir)),4.)*.9)*vec3(1.05,1.1,.5);
  }
  for(int i=0;i<uLightN;i++){ vec3 L=uLightPos[i].xyz-p; float d2=dot(L,L), R=uLightPos[i].w; if(d2>R*R) continue; float d=sqrt(d2); L/=d; float w=1.-d2/(R*R); float at=w*w/(d2*.0016+1.); float q=dot(N,L); if(q<=0.) continue; vec3 H=normalize(V+L); float nh=sat(dot(N,H)); vec3 F=fSch(f0,sat(dot(V,H))); dirL+=(dif/PI*(1.-F)+min(dGGX(nh,max(a,.02))*vSmith(nv,q,a),8.)*F)*uLightCol[i].rgb*(q*at); }
  vec3 amb=dif*s.E/PI*s.ao;
  vec2 eb=envBRDF(s.r,nv); vec3 R=reflect(-V,N); R=normalize(mix(R,N,a*.6)); float so=sat(pow(nv+s.ao,exp2(-16.*s.r-1.))-1.+s.ao);
  float hz=sat(1.+dot(R,s.ng)*1.3); float nrm=uEnvP.y>.5?clamp(lum(s.E)/PI/max(uEnvAvg[int(s.probe+.5)],.02),0.,2.2):1.;
  vec3 spec=envAt(R,s.r,s.probe)*nrm*(f0*eb.x+eb.y)*so*hz*hz*uEnvP.z;
  vec3 c=dirL+amb+spec+s.emit; float t=lum(c); return vec4(c,t>1e-5?sat(lum(amb+spec*.5)/t):1.);
}
vec3 fogColor(vec3 d){ float m=pow(sat(dot(d,uSunDir)),8.); return uFogCol.rgb*(1.+uFogP.w*m*1.6); }
float fogAmount(vec3 p){ vec3 d=p-uCam; float L=length(d); float hz=uFogP.y, a=uCam.z-uFogP.z, b=p.z-uFogP.z; float k=abs(d.z)>1.?(exp(-max(a,-200.)/hz)-exp(-max(b,-200.)/hz))*hz/d.z:exp(-max(a,-200.)/hz); return 1.-exp(-L*uFogP.x*clamp(k,0.,3.)); }
vec3 applyFog(vec3 c,vec3 p){ return mix(c,fogColor(normalize(p-uCam)),fogAmount(p)); }
// light that comes from everywhere, kept as its mean and a direction: brighter towards the light, yet never black away from it
float around(vec4 c,vec3 n){ float l=length(c.yzw),r=min(l/(2.*max(c.x,1e-4)),1.),q=.5+.5*dot(c.yzw,n)/max(l,1e-5),p=1.+2.*r,a=(1.-r)/(1.+r); return c.x*(a+(1.-a)*(p+1.)*pow(max(q,1e-4),p)); }
`;

export const MATERIAL_GLSL = /* glsl */ `
uniform sampler2DArray uMatA,uMatB; uniform float uTile[64]; uniform float uReliefs[64]; uniform vec4 uDustCol; // rgb, outdoor dust amount
struct Tex { vec3 c; float h; vec3 n; float r; float ao; float m; };
Tex fetchTex(vec2 uv,float l,vec2 dx,vec2 dy){ vec4 A=textureGrad(uMatA,vec3(uv,l),dx,dy),B=textureGrad(uMatB,vec3(uv,l),dx,dy); Tex t; t.c=A.rgb*A.rgb; t.h=A.a; t.n.xy=B.xy*2.-1.; t.n.z=sqrt(max(.04,1.-dot(t.n.xy,t.n.xy))); t.r=B.z; t.m=step(.5,B.w); t.ao=t.m>.5?B.w*2.-1.:B.w*2.04; return t; }
vec3 blendN(vec3 a,vec3 b){ return normalize(vec3(a.xy+b.xy,a.z)); }
`;

/** Architecture faces: lightmap, chipped layers, worn edges, dust and streaks. */
export const FACE_VS = /* glsl */ `
in vec3 position; in vec4 aN; in vec4 aT; in vec2 aUv; in vec2 aLm; in vec4 aEdge; in vec4 aInfo; in vec4 aTint; in float aContact;
uniform mat4 viewMatrix,projectionMatrix;
out vec3 vP; out vec3 vN; out vec3 vT; out vec2 vUv; out vec2 vLm; out vec4 vEdge; flat out vec4 vInfo; out vec3 vTint; out float vContact; flat out float vProbe;
void main(){ vP=position; vN=aN.xyz; vT=aT.xyz; vProbe=aN.w*127.; vUv=aUv; vLm=aLm; vEdge=aEdge; vInfo=aInfo; vTint=aTint.rgb*2.5; vContact=aContact; gl_Position=projectionMatrix*(viewMatrix*vec4(position,1.)); }`;

export const FACE_FS = /* glsl */ `
in vec3 vP; in vec3 vN; in vec3 vT; in vec2 vUv; in vec2 vLm; in vec4 vEdge; flat in vec4 vInfo; in vec3 vTint; in float vContact; flat in float vProbe;
uniform sampler2D uLm0,uLm1; uniform float uLmOn; layout(location=0) out vec4 o;
void main(){
  vec3 N=normalize(vN), T=normalize(vT), Bt=cross(N,T); vec3 Vw=uCam-vP; float dist=length(Vw); vec3 V=Vw/dist; float l=floor(vInfo.x*255.+.5), l2=floor(vInfo.y*255.+.5), wear=vInfo.z;
  float tile=uTile[int(l)]; vec2 uv=vUv/tile, dx=dFdx(uv), dy=dFdy(uv); float dit=ign(gl_FragCoord.xy);
  vec2 off=vec2(0.); vec3 vt=vec3(dot(V,T),dot(V,Bt),dot(V,N));
  #ifdef PARALLAX
  { float rel=uReliefs[int(l)]; float fade=1.-smoothstep(180.,420.,dist); if(rel>.55&&fade>0.){ int n=int(mix(16.,7.,vt.z)); vec2 st=-vt.xy/max(vt.z,.32)*(rel/tile)*1.3*fade/float(n); float z=1.,dz=1./float(n); vec2 q=uv; float h=textureGrad(uMatA,vec3(q,l),dx,dy).a,ph=h,pz=z; for(int i=0;i<16;i++){ if(i>=n||h>=z) break; ph=h; pz=z; z-=dz; q+=st; h=textureGrad(uMatA,vec3(q,l),dx,dy).a; } float a=h-z,b=pz-ph; q-=st*(a/max(a+b,1e-4)); off=(q-uv); uv=q; } }
  #endif
  vec2 world=vUv+off*tile; vec4 n1=texture(uNoise,world/410.), n2=texture(uNoise,world/97.+.37), n3=texture(uNoise,world/1370.+.11);
  Tex t=fetchTex(uv,l,dx,dy);
  vec3 tint=vTint; vec3 nt=t.n; float relief=0.;
  #ifdef SIDING_LAYER
  // where paint has come off the boards, the wood keeps its own colour
  if(l==float(SIDING_LAYER)) tint=mix(tint,vec3(1.),smoothstep(.055,.095,t.c.r-t.c.b));
  #endif
  // second layer where the first has fallen off
  float cut=0.;
  if(wear>0.&&l2!=l){
    float eb=0.; { vec4 e=vEdge; float m=min(min(e.x,e.y),min(e.z,e.w)); eb=exp(-max(m,0.)/9.)*.16; } float cb=exp(-vContact/34.)*.13;
    float f=n1.r*.62+n2.g*.27+n2.b*.11+eb+cb; float thr=1.-wear*.52-.16; float k=(f-thr)*26.; cut=sat(k);
    if(cut>0.){ float t2=uTile[int(l2)]; vec2 u2=(world)/t2; Tex b=fetchTex(u2,l2,dFdx(vUv)/t2,dFdy(vUv)/t2); float hb=smoothstep(.1,.9,cut+(b.h-.6)*.3); 
      vec2 gr=vec2(texture(uNoise,(world+vec2(2.2,0))/410.).r*.62+texture(uNoise,(world+vec2(2.2,0))/97.+.37).g*.27-n1.r*.62-n2.g*.27,texture(uNoise,(world+vec2(0,2.2))/410.).r*.62+texture(uNoise,(world+vec2(0,2.2))/97.+.37).g*.27-n1.r*.62-n2.g*.27);
      float rim=cut*(1.-cut)*4.; nt=normalize(mix(t.n,b.n,hb)+vec3(gr*rim*9.,0.)); float under=smoothstep(1.,.35,cut)*hb; t.c=mix(t.c*tint*(1.+.22*smoothstep(.0,.4,k)*(1.-hb)),b.c*(1.-.42*under),hb); tint=vec3(1.); t.r=mix(t.r,b.r,hb); t.ao=mix(t.ao,b.ao*(1.-.45*under),hb); t.m=mix(t.m,b.m,step(.5,hb)); }
  }
  vec3 alb=t.c*tint;
  // broad tone variation so large walls never look tiled
  alb*=.86+.28*n3.r+.14*(n1.g-.5); alb=mix(alb,alb*vec3(1.05,.98,.9),n3.g*.5);
  // rounded, rubbed edges
  float er=.7+1.5*n2.r; vec4 ed=1.-smoothstep(vec4(0.),vec4(er*1.35),max(vEdge,0.)); vec2 bend=vec2(ed.y-ed.x,ed.w-ed.z); nt=normalize(nt+vec3(bend*.85,0.)); float rub=max(max(ed.x,ed.y),max(ed.z,ed.w)); alb*=1.+.24*rub*(1.-t.m);
  // dust settling at the foot, rain streaks under the top
  float up=N.z; float dn=n1.b*.6+n2.r*.4; float dust=uDustCol.a*exp(-max(vContact-1.5*dn*6.,0.)/(5.+11.*dn))*sat(1.-abs(up))*.85; dust=max(dust,uDustCol.a*.34*sat(up)*smoothstep(.42,.72,n1.r+.25*(1.-t.h))*step(.5,up)*(1.-t.m*.5)); alb=mix(alb,uDustCol.rgb*(.8+.4*n2.g),dust*.82); t.r=mix(t.r,.96,dust); t.m*=1.-dust;
  float st=texture(uNoise,vec2(world.x/61.,world.y/900.)).a; alb*=1.-.26*exp(-max(vEdge.w,0.)/46.)*smoothstep(.45,.8,st)*step(vEdge.w,900.)*(1.-abs(up)); alb*=1.-.16*exp(-vContact/9.)*(1.-dust)*(1.-abs(up));
  vec3 n=normalize(T*nt.x+Bt*nt.y+N*nt.z);
  Surf s; s.alb=alb; s.n=n; s.ng=N; s.r=clamp(t.r,.05,1.); s.m=t.m; s.probe=vProbe; s.trans=0.; s.emit=vec3(0.); s.sun=1.;
  #ifdef EMISSIVE_LAYER
  if(l==float(EMISSIVE_LAYER)) s.emit=alb*3.;
  #endif
  if(uLmOn>.5){ vec3 E=texture(uLm0,vLm).rgb; vec4 d=texture(uLm1,vLm); vec2 g=(d.xy*255.-127.5)/127.5*1.6; float open=smoothstep(.15,.95,d.z); s.E=E*clamp(nt.z+dot(g,nt.xy),.12,3.); s.ao=t.ao; s.alb*=.72+.28*open; s.alb=mix(s.alb,s.alb*vec3(.82,.76,.68),(1.-open)*.6*n2.g*2.*(1.-dust)); }
  else { s.E=mix(uFogCol.rgb*.5,uFogCol.rgb*1.6,.5+.5*n.z); s.ao=t.ao; }
  vec4 c=shade(s,vP,dit); c.rgb=applyFog(c.rgb,vP); o=c;
}`;

/** Modelled geometry: trim, props, characters, weapons. */
export const MESH_VS = /* glsl */ `
in vec3 position; in vec4 aNw; in vec2 aUv; in vec4 aTm;
#ifdef VERTEX_LIGHT
in vec4 aLight; in float aEnv;
#endif
#ifdef INSTANCED
in float iId; uniform highp sampler2D uInst; uniform int uInstW;
#endif
#ifdef SKINNED
in vec4 aBone; in vec4 aWeight; uniform highp sampler2D uBones; uniform float uBoneRow;
#endif
uniform mat4 modelMatrix,viewMatrix,projectionMatrix; uniform float uTime; uniform vec4 uSway;
out vec3 vP; out vec3 vN; out vec2 vUv; out vec3 vTint; flat out float vMat; out float vWear; out vec3 vLp; out vec3 vLn; flat out float vProbe;
#ifdef VERTEX_LIGHT
out vec3 vE;
#else
flat out vec4 vR; flat out vec4 vG; flat out vec4 vB;
#endif
#ifndef INSTANCED
uniform vec4 uShR,uShG,uShB; uniform float uProbe; uniform vec3 uTint;
#endif
vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void main(){
  vec3 p=position,n=aNw.xyz; vLp=p; vLn=n; vWear=aNw.w; vMat=floor(aTm.w*255.+.5); vTint=aTm.rgb*2.5; vUv=aUv;
  #ifdef SKINNED
  { mat4 m=mat4(0.); ivec4 b=ivec4(aBone*255.+.5); int r=int(uBoneRow); for(int i=0;i<4;i++){ if(aWeight[i]<=0.) continue; vec4 a=texelFetch(uBones,ivec2(b[i]*3,r),0),c=texelFetch(uBones,ivec2(b[i]*3+1,r),0),d=texelFetch(uBones,ivec2(b[i]*3+2,r),0); m+=aWeight[i]*transpose(mat4(a,c,d,vec4(0,0,0,1))); } p=(m*vec4(p,1.)).xyz; n=mat3(m)*n; }
  #endif
  #ifdef INSTANCED
  int id=int(iId+.5); ivec2 c=ivec2((id%uInstW)*7,id/uInstW); vec4 a=texelFetch(uInst,c,0),q=texelFetch(uInst,c+ivec2(1,0),0),t=texelFetch(uInst,c+ivec2(2,0),0); vR=texelFetch(uInst,c+ivec2(3,0),0); vG=texelFetch(uInst,c+ivec2(4,0),0); vB=texelFetch(uInst,c+ivec2(5,0),0); vProbe=t.w; vTint*=t.rgb;
  float hh=p.z*a.w; p=qrot(q,p*a.w)+a.xyz; n=qrot(q,n);
  if(uSway.x>0.){ float k=uSway.x*smoothstep(4.,90.,hh); float ph=dot(a.xy,vec2(.013,.017)); p.xy+=k*(vec2(sin(uTime*1.1+ph),cos(uTime*.9+ph*1.3))*2.2*uSway.y+vec2(sin(uTime*3.7+p.x*.09+p.z*.05),cos(uTime*3.1+p.y*.08))*.9*uSway.y); }
  #else
  p=(modelMatrix*vec4(p,1.)).xyz; n=mat3(modelMatrix)*n; vProbe=uProbe; vTint*=uTint;
  #ifndef VERTEX_LIGHT
  vR=uShR; vG=uShG; vB=uShB;
  #endif
  #endif
  #ifdef VERTEX_LIGHT
  vE=aLight.rgb*exp2(aLight.a*255.-128.)*255./256.; vProbe=aEnv;
  #endif
  vP=p; vN=n; gl_Position=projectionMatrix*(viewMatrix*vec4(p,1.));
  #ifdef VIEWMODEL
  gl_Position.z=gl_Position.z*.04-gl_Position.w*.96; // the first-person weapon owns the nearest slice of depth
  #endif
}`;

export const MESH_FS = /* glsl */ `
in vec3 vP; in vec3 vN; in vec2 vUv; in vec3 vTint; flat in float vMat; in float vWear; in vec3 vLp; in vec3 vLn; flat in float vProbe;
#ifdef VERTEX_LIGHT
in vec3 vE;
#else
flat in vec4 vR; flat in vec4 vG; flat in vec4 vB;
#endif
uniform float uGlow; uniform vec4 uFlash;
#ifdef VIEWMODEL
uniform float uSunVis;
#endif
layout(location=0) out vec4 o;
#ifdef SKIN_PATTERN
SKIN_PATTERN
#endif
void main(){
  vec3 Ng=normalize(vN); float l=vMat; vec3 alb; float r,m,ao; vec3 n; float dit=ign(gl_FragCoord.xy); Surf s; s.trans=0.; s.emit=vec3(0.); s.sun=1.; float alpha=1.;
  #ifdef LEAF_LAYER
  bool leaf=l==float(LEAF_LAYER);
  #else
  bool leaf=false;
  #endif
  if(leaf){ vec4 A=texture(uMatA,vec3(vUv,l)); float a=(A.a-.42)/max(fwidth(A.a),1e-3)+.5; if(a<.35) discard; alb=A.rgb*A.rgb*vTint; n=Ng; if(!gl_FrontFacing) n=normalize(n*vec3(1.)+vec3(0,0,.15)); r=.62; m=0.; ao=1.; s.trans=.55; }
  else {
    float tile=uTile[int(l)]; vec2 uv=vUv/tile; vec2 dx=dFdx(uv),dy=dFdy(uv); Tex t=fetchTex(uv,l,dx,dy);
    vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec3 p2=cross(dp2,Ng),p1=cross(Ng,dp1); vec3 T=p2*dx.x+p1*dy.x,B=p2*dx.y+p1*dy.y; float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); n=normalize(T*im*t.n.x+B*im*t.n.y+Ng*t.n.z);
    alb=t.c*vTint; r=t.r; m=t.m; ao=t.ao; vec4 nz=texture(uNoise,vUv/53.+vLp.zx*.003);
    float w=smoothstep(.35,.95,vWear+.55*(nz.r-.5)+.3*(nz.b-.5));
    #ifdef PAINT_LAYER
    if(l==float(PAINT_LAYER)){ float ch=max(w,smoothstep(.735,.775,nz.r*.7+nz.g*.3+.05*nz.b)); alb=mix(alb,mix(vec3(.30,.285,.27),vec3(.22,.12,.065),smoothstep(.35,.65,nz.a)),ch); m=mix(m,.65,ch); r=mix(r,.5+.25*nz.a,ch); } else
    #endif
    #ifdef COAT_LAYER
    if(l==float(COAT_LAYER)){ float ch=smoothstep(.62,.9,w)*.75; alb=mix(alb,vec3(.40,.39,.375),ch); m=mix(m,1.,ch); r=mix(r,.34,ch); } else
    #endif
    { alb*=1.+w*.32*(1.-m); r=mix(r,r*.86,w*m); }
    #ifdef SKIN_PATTERN
    applySkin(alb,r,m,n,Ng,l,w,nz);
    #endif
    #ifdef DUSTY
    float up=smoothstep(.35,.95,Ng.z); float du=uDustCol.a*(up*.5*smoothstep(.3,.7,nz.g)); alb=mix(alb,uDustCol.rgb*.9,du); r=mix(r,.95,du); m*=1.-du;
    #endif
    #ifdef EMISSIVE_LAYER
    if(l==float(EMISSIVE_LAYER)) { s.emit=vTint*vTint*uGlow; alb*=.2; }
    #endif
  }
  s.alb=alb; s.n=n; s.ng=leaf?(gl_FrontFacing?Ng:-Ng):Ng; s.r=clamp(r,.05,1.); s.m=m; s.ao=ao; s.probe=vProbe;
  #ifdef VERTEX_LIGHT
  s.E=vE*clamp(1.+.45*(n.z-Ng.z),.4,1.6);
  #else
  s.E=vec3(around(vR,n),around(vG,n),around(vB,n));
  #endif
  s.E+=uFlash.rgb;
  #ifdef VIEWMODEL
  s.sun=uSunVis;
  #endif
  vec4 c=shade(s,vP,dit);
  #ifndef NO_FOG
  c.rgb=applyFog(c.rgb,vP);
  #endif
  o=c;
}`;

export const DEPTH_FS = /* glsl */ `precision highp float; precision highp sampler2DArray; in vec2 vUv; flat in float vMat; uniform sampler2DArray uMatA; void main(){
  #ifdef LEAF_LAYER
  if(vMat==float(LEAF_LAYER)&&texture(uMatA,vec3(vUv,vMat)).a<.45) discard;
  #endif
}`;
