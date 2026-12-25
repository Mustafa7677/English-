/**
 * Runs the material programs on the GPU once and keeps the results in two texture arrays:
 *  A: base colour (linear, stored with a square-root curve) + height (or leaf opacity)
 *  B: normal.xy, roughness, cavity (0..0.5 dielectric, 0.5..1 metal)
 */
import * as THREE from 'three';
import { material } from '../Materials/library.ts';
import { inTurn } from '../Rendering/programs.ts';
import { LEAF_GLSL, MATERIALS_GLSL } from './materials.glsl.ts';
import { NOISE_GLSL } from './noise.glsl.ts';

export interface MaterialArrays { size: number; layers: string[]; layer: (name: string) => number; a: THREE.WebGLArrayRenderTarget; b: THREE.WebGLArrayRenderTarget; tile: Float32Array; relief: Float32Array; dispose: () => void }

/**
 * Materials whose programs the card makes while an earlier one is painted, and how long, in ms, it may take for the two of one. Browsers on Windows hand them to Microsoft's compiler,
 * which needs 18 seconds for all of them one after another on a desktop processor, and 8 when it can work on several at once.
 */
const AHEAD = 4, PATIENCE = 6_000;
const VS = `out vec2 vUv; void main(){ vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(vUv*2.-1.,0.,1.); }`;

function target(size: number, layers: number, renderer: THREE.WebGLRenderer): THREE.WebGLArrayRenderTarget {
  const t = new THREE.WebGLArrayRenderTarget(size, size, layers, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: false });
  const x = t.texture;
  x.wrapS = x.wrapT = THREE.RepeatWrapping; x.minFilter = THREE.LinearFilter; x.magFilter = THREE.LinearFilter;
  x.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); x.colorSpace = THREE.NoColorSpace; x.generateMipmaps = false;
  return t;
}

export async function synthesize(renderer: THREE.WebGLRenderer, names: string[], size: number, progress: (done: number, total: number) => void = () => {}): Promise<MaterialArrays> {
  const layers = [...new Set(names)], n = layers.length;
  const A = target(size, n, renderer), B = target(size, n, renderer);
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); geo.drawRange.count = 3;
  const mesh = new THREE.Mesh(geo); mesh.frustumCulled = false; scene.add(mesh);
  const prev = renderer.getRenderTarget(), auto = renderer.autoClear;
  renderer.autoClear = false;
  const tile = new Float32Array(n), relief = new Float32Array(n);
  let last = performance.now();
  const programs = (i: number): THREE.RawShaderMaterial[] => {
    const name = layers[i]!, m = material(name), leaf = name === 'leaf';
    tile[i] = m.tile; relief[i] = m.relief;
    const body = leaf ? LEAF_GLSL : MATERIALS_GLSL[name];
    if (!body) throw new Error(`No texture program for "${name}"`);
    const common = `precision highp float; precision highp int; precision highp sampler2DArray;\n${NOISE_GLSL}\nin vec2 vUv; uniform float uT,uRelief; ${body}`;
    const mk = (fs: string, u: Record<string, THREE.IUniform>): THREE.RawShaderMaterial => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: common + fs, uniforms: { uT: { value: m.tile }, uRelief: { value: Math.max(0.01, m.relief) }, ...u }, depthTest: false, depthWrite: false });
    // leaves are supersampled because their edges are hard
    const first = mk(leaf
      ? `layout(location=0) out vec4 o; void main(){ vec4 s=vec4(0); vec2 px=vec2(dFdx(vUv.x),dFdy(vUv.y)); vec3 bg=vec3(0); for(int y=0;y<3;y++)for(int x=0;x<3;x++){ vec2 uv=vUv+(vec2(x,y)-1.)/3.*px; ivec2 c=ivec2(floor(uv*4.)); int row=3-c.y; vec2 p=fract(uv*4.); int cell; if(row==0){ if(c.x<2){ cell=0; p=vec2(uv.x*2.,fract(uv.y*4.)); } else cell=c.x-1; } else if(row==1) cell=c.x==0?3:c.x==1?4:c.x==2?5:6; else if(row==2) cell=c.x==0?7:c.x==1?8:c.x==2?9:10; else cell=c.x==0?11:c.x==1?12:13; L l=leafCell(cell,p); s+=vec4(l.c*l.a,l.a); bg+=l.c; } vec3 c=s.a>0.?s.rgb/s.a:vec3(.10,.14,.045); o=vec4(sqrt(c),s.a/9.); }`
      : `layout(location=0) out vec4 o; void main(){ S s=mat(vUv); o=vec4(sqrt(clamp(s.c,0.,1.)),clamp(1.+s.h/uRelief*.62-.12,0.,1.)); }`, {});
    const second = mk(leaf
      ? `layout(location=0) out vec4 o; void main(){ o=vec4(.5,.5,.6,.45); }`
      : `uniform highp sampler2DArray uA; uniform int uL; layout(location=0) out vec4 o;
        float H(ivec2 p){ int n=textureSize(uA,0).x; return texelFetch(uA,ivec3((p+n)%n,uL),0).a; }
        void main(){ ivec2 p=ivec2(gl_FragCoord.xy); int N=textureSize(uA,0).x; float k=uRelief/.62/(uT/float(N)); float h=H(p);
          float dx=(H(p+ivec2(1,0))-H(p-ivec2(1,0)))*.5*.7+(H(p+ivec2(2,0))-H(p-ivec2(2,0)))*.25*.3, dy=(H(p+ivec2(0,1))-H(p-ivec2(0,1)))*.5*.7+(H(p+ivec2(0,2))-H(p-ivec2(0,2)))*.25*.3;
          vec3 nn=normalize(vec3(-dx*k,-dy*k,1.));
          float oc=0.; int st=max(1,N/256); for(int a=0;a<8;a++){ float an=float(a)*.785398; vec2 d=vec2(cos(an),sin(an)); float mx=0.; for(int r=1;r<=4;r++){ float hh=H(p+ivec2(d*float(r*st*2)))-h; mx=max(mx,hh*uRelief/.62/(float(r*st*2)*uT/float(N))); } oc+=mx/sqrt(1.+mx*mx); } float ao=clamp(1.-oc/8.*1.15,0.,1.);
          S s=mat(vUv); o=vec4(nn.xy*.5+.5,clamp(s.r,.04,1.),s.m>.3?.5+.5*ao:.5*ao*.98); }`, leaf ? {} : { uA: { value: A.texture }, uL: { value: i } });
    return [first, second];
  };
  await inTurn(renderer, n, programs, async (two, i) => {
    two.forEach((m, k) => { mesh.material = m; renderer.setRenderTarget(k ? B : A, i); renderer.render(scene, cam); m.dispose(); }); progress(i + 1, n);
    if (performance.now() - last > 30) { await new Promise((r) => setTimeout(r)); last = performance.now(); }
  }, AHEAD, PATIENCE);
  // mip chains
  const gl = renderer.getContext() as WebGL2RenderingContext, props = renderer.properties;
  for (const t of [A, B]) {
    const h = (props.get(t.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    // the arrays stay mip-less while they are being drawn, otherwise reading layer A back would be incomplete
    if (h) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, h); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  }
  renderer.resetState();
  renderer.setRenderTarget(prev); renderer.autoClear = auto;
  geo.dispose();
  const index = new Map(layers.map((x, i) => [x, i]));
  return {
    size, layers, a: A, b: B, tile, relief,
    layer: (name) => { const i = index.get(name); if (i === undefined) throw new Error(`Material "${name}" is not loaded`); return i; },
    dispose: () => { A.dispose(); B.dispose(); },
  };
}
