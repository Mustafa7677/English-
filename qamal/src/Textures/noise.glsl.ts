/** Tileable procedural building blocks. Distances and heights are in HU so every material keeps true scale. */
export const NOISE_GLSL = /* glsl */ `
precision highp float; precision highp int;
#define PI 3.14159265
#define TAU 6.2831853
uvec3 pcg3d(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec2 p,int s){ return vec3(pcg3d(uvec3(p.x+65536,p.y+65536,s)))*(1.0/4294967296.0); }
ivec2 wrap(ivec2 p,ivec2 n){ return ((p%n)+n)%n; }
int iwrap(int p,int n){ return ((p%n)+n)%n; }
vec2 grd(ivec2 p,int s){ float a=h3(p,s).x*TAU; return vec2(cos(a),sin(a)); }
float gn(vec2 p,ivec2 per,int s){
  ivec2 i=ivec2(floor(p)); vec2 f=p-vec2(i), u=f*f*f*(f*(f*6.-15.)+10.);
  float a=dot(grd(wrap(i,per),s),f), b=dot(grd(wrap(i+ivec2(1,0),per),s),f-vec2(1,0));
  float c=dot(grd(wrap(i+ivec2(0,1),per),s),f-vec2(0,1)), d=dot(grd(wrap(i+ivec2(1,1),per),s),f-vec2(1,1));
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y)*1.5;
}
float vn(vec2 p,ivec2 per,int s){
  ivec2 i=ivec2(floor(p)); vec2 f=p-vec2(i), u=f*f*(3.-2.*f);
  return mix(mix(h3(wrap(i,per),s).x,h3(wrap(i+ivec2(1,0),per),s).x,u.x),mix(h3(wrap(i+ivec2(0,1),per),s).x,h3(wrap(i+ivec2(1,1),per),s).x,u.x),u.y);
}
float fbm(vec2 uv,int per,int oct,int s){ float a=.5,v=0.; vec2 p=uv*float(per); ivec2 n=ivec2(per); for(int i=0;i<oct;i++){ v+=a*gn(p,n,s+i*17); p*=2.; n*=2; a*=.5; } return v; }
float fbm2(vec2 uv,ivec2 per,int oct,int s){ float a=.5,v=0.; vec2 p=uv*vec2(per); ivec2 n=per; for(int i=0;i<oct;i++){ v+=a*gn(p,n,s+i*17); p*=2.; n*=2; a*=.5; } return v; }
float ridge(vec2 uv,int per,int oct,int s){ float a=.5,v=0.; vec2 p=uv*float(per); ivec2 n=ivec2(per); for(int i=0;i<oct;i++){ v+=a*(1.-abs(gn(p,n,s+i*17))*1.6); p*=2.; n*=2; a*=.5; } return v; }
struct Cell { float d; float e; vec3 id; vec2 r; };
/** Voronoi cell: distance to its point, distance to its border, random id, offset from its point. Units: cells. */
Cell voro(vec2 p,ivec2 per,float jit,int s){
  ivec2 i=ivec2(floor(p)); vec2 f=p-vec2(i); float best=9.; ivec2 mg=ivec2(0); vec2 mr=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 g=ivec2(x,y); vec3 h=h3(wrap(i+g,per),s); vec2 r=vec2(g)+.5+(h.xy-.5)*jit-f; float d=dot(r,r); if(d<best){best=d;mg=g;mr=r;} }
  float e=9.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ ivec2 g=mg+ivec2(x,y); vec3 h=h3(wrap(i+g,per),s); vec2 r=vec2(g)+.5+(h.xy-.5)*jit-f, q=r-mr; if(dot(q,q)>1e-5) e=min(e,dot(.5*(mr+r),normalize(q))); }
  Cell c; c.d=sqrt(best); c.e=e; c.id=h3(wrap(i+mg,per),s+91); c.r=-mr; return c;
}
struct Blk { vec2 l; vec2 sz; vec3 id; float e; };
/** Coursed masonry with irregular block lengths. l: 0..1 inside the block, sz and e in tile units. */
Blk blocks(vec2 uv,int rows,int cols,float jit,float shift,int s){
  float y=uv.y*float(rows); int r=int(floor(y)); float fy=y-float(r); int rr=iwrap(r,rows);
  float x=uv.x*float(cols)+shift*float(rr)+h3(ivec2(rr,3),s).x*jit; int c=int(floor(x)); float fx=x-float(c);
  #define JT(k) ((h3(ivec2(iwrap(k,cols),rr),s+5).x-.5)*jit)
  if(fx<JT(c)){ c-=1; fx+=1.; } else if(fx>1.+JT(c+1)){ c+=1; fx-=1.; }
  float a=JT(c), b=1.+JT(c+1); Blk o; o.l=vec2((fx-a)/(b-a),fy); o.sz=vec2((b-a)/float(cols),1./float(rows)); o.id=h3(ivec2(iwrap(c,cols),rr),s+9);
  o.e=min(min(o.l.x,1.-o.l.x)*o.sz.x,min(fy,1.-fy)*o.sz.y); return o;
}
float sat(float x){ return clamp(x,0.,1.); }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*sat(dot(q,d)/dot(d,d))); }
float arc(vec2 p,vec2 c,float r,float a0,float a1){ vec2 q=p-c; float a=atan(q.y,q.x); float m=(a0+a1)*.5,w=(a1-a0)*.5; a=mod(a-m+PI,TAU)-PI; if(abs(a)<w) return abs(length(q)-r); return min(length(q-r*vec2(cos(a0),sin(a0))),length(q-r*vec2(cos(a1),sin(a1)))); }
/** Ram's-horn curl of the steppe ornament, own drawing. p in -1..1, positive inside. */
float horn(vec2 p){ p.x=abs(p.x); float d=seg(p,vec2(0,-.86),vec2(0,-.1))-.1; d=min(d,arc(p,vec2(.42,-.1),.42,.35,PI)-.095); d=min(d,arc(p,vec2(.6,.03),.22,-1.9,.6)-.08); d=min(d,length(p-vec2(.5,.02))-.1); d=min(d,seg(p,vec2(0,-.1),vec2(0,.62))-.06); d=min(d,length(vec2(p.x,p.y-.66))-.13); return -d; }
/** Two overlapping squares. */
float star8(vec2 p,float r){ vec2 q=abs(p); float a=max(q.x,q.y)-r; vec2 k=abs(vec2(p.x+p.y,p.x-p.y))*.70710678; return min(a,max(k.x,k.y)-r); }
struct S { vec3 c; float h; float r; float m; };
`;
