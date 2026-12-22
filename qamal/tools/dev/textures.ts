import * as THREE from 'three';
import { synthesize } from '../../src/Textures/synth.ts';
import { MATERIAL_NAMES } from '../../src/Materials/library.ts';
const q = new URLSearchParams(location.search), size = Number(q.get('size') ?? 512), only = q.get('only')?.split(',');
const names = only ?? MATERIAL_NAMES.slice();
const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); r.setSize(innerWidth, innerHeight); document.body.append(r.domElement);
const t0 = performance.now();
const m = await synthesize(r, names, size, (d, n) => console.log(`${names[d - 1]} ${d}/${n} ${(performance.now() - t0).toFixed(0)}ms`));
const cols = Number(q.get('cols') ?? Math.ceil(Math.sqrt(names.length * innerWidth / innerHeight))), rows = Math.ceil(names.length / cols);
const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, uniforms: { a: { value: m.a.texture }, b: { value: m.b.texture }, grid: { value: new THREE.Vector2(cols, rows) }, n: { value: names.length }, asp: { value: innerWidth / innerHeight }, dbg: { value: Number(q.get('dbg') ?? 0) } },
  vertexShader: 'out vec2 u; void main(){ u=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(u*2.-1.,0.,1.); }',
  fragmentShader: `precision highp float; precision highp sampler2DArray; in vec2 u; uniform sampler2DArray a,b; uniform vec2 grid; uniform int n; uniform float asp; uniform int dbg; out vec4 o; void main(){ vec2 g=vec2(u.x,1.-u.y)*grid; vec2 c=floor(g); int i=int(c.x+c.y*grid.x); if(i>=n){o=vec4(.1);return;} vec2 f=fract(g); f.y=1.-f.y; f.y*=grid.x/(grid.y*asp)*1.0/1.0; vec4 A=texture(a,vec3(f,i)),B=texture(b,vec3(f,i)); vec3 al=A.rgb*A.rgb; vec3 nn=vec3(B.xy*2.-1.,0.); nn.z=sqrt(max(0.,1.-dot(nn.xy,nn.xy))); vec3 l=normalize(vec3(-.55,.6,.62)), h=normalize(l+vec3(0,0,1)); float me=step(.5,B.w), ao=fract(B.w*2.)*1.02; float r=B.z; float nl=max(0.,dot(nn,l)), nh=max(0.,dot(nn,h)); float a2=r*r*r*r; float d=a2/(3.14*pow(nh*nh*(a2-1.)+1.,2.)); vec3 F=mix(vec3(.04),al,me); vec3 col=al*(1.-me)*(nl*3.0+.34*ao)+F*d*nl*.9+F*.35*me; col*=.55; col=col/(1.+col*.35); o=vec4(pow(col,vec3(1./2.2)),1.); if(dbg==1) o=vec4(B.xyz,1.); if(dbg==2) o=vec4(A.aaa,1.); if(dbg==3) o=vec4(vec3(ao),1.); }` });
const s = new THREE.Scene(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
const me = new THREE.Mesh(g, mat); me.frustumCulled = false; s.add(me); r.setRenderTarget(null); r.render(s, new THREE.Camera());
(window as unknown as { __ready: boolean }).__ready = true;
