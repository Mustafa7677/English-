/** Captures the lit level from several points and prefilters each capture for a range of roughness values. */
import * as THREE from 'three';
import { Pass } from './post.ts';
import type { Uniforms } from './materials.ts';

/** right, up, forward of every cube face, in the order WebGL stores them. */
export const CUBE_FACES: readonly (readonly [number, number, number, number, number, number, number, number, number])[] = [
  [0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1],
];
export const ENV_STEPS = 6;

const FILTER_FS = /* glsl */ `
uniform samplerCube uCube; uniform float uRough,uSize,uCubeSize;
vec3 octDec(vec2 f){ f=f*2.-1.; vec3 n=vec3(f,1.-abs(f.x)-abs(f.y)); float t=max(-n.z,0.); n.x+=n.x>=0.?-t:t; n.y+=n.y>=0.?-t:t; return normalize(n); }
void main(){
  vec2 u=(vUv*uSize-1.)/(uSize-2.); vec2 a=abs(u-.5);
  // the one-texel border repeats what lies across the fold of the octahedron
  if(u.x<0.) u=vec2(-u.x,1.-u.y); else if(u.x>1.) u=vec2(2.-u.x,1.-u.y); if(u.y<0.) u=vec2(1.-u.x,-u.y); else if(u.y>1.) u=vec2(1.-u.x,2.-u.y);
  vec3 N=octDec(u); if(uRough<.01){ o=vec4(min(textureLod(uCube,N,0.).rgb,vec3(60.)),1.); return; }
  vec3 up=abs(N.z)<.99?vec3(0,0,1):vec3(1,0,0),T=normalize(cross(up,N)),B=cross(N,T); float al=uRough*uRough; vec3 s=vec3(0.); float w=0.; const int C=64;
  for(int i=0;i<C;i++){ float x=(float(i)+.5)/float(C); float ph=float(i)*2.3999632; float ct=sqrt((1.-x)/(1.+(al*al-1.)*x)),st=sqrt(max(0.,1.-ct*ct)); vec3 H=T*(st*cos(ph))+B*(st*sin(ph))+N*ct; vec3 L=reflect(-N,H); float nl=dot(N,L); if(nl<=0.) continue;
    float d=(ct*ct*(al*al-1.)+1.); float pdf=al*al/(3.14159*d*d)*.25; float lod=max(0.,.5*log2(1./(float(C)*pdf)/(12.566/(6.*uCubeSize*uCubeSize)))+.5); s+=min(textureLod(uCube,L,lod).rgb,vec3(40.))*nl; w+=nl; }
  o=vec4(s/max(w,1e-4),1.);
}`;

export class Reflections {
  readonly target: THREE.WebGLArrayRenderTarget;
  readonly size: number;
  readonly points: THREE.Vector3[];
  constructor(size: number, points: THREE.Vector3[]) {
    this.size = size; this.points = points.slice(0, 24);
    this.target = new THREE.WebGLArrayRenderTarget(size, size, Math.max(1, this.points.length) * ENV_STEPS, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.target.texture.colorSpace = THREE.NoColorSpace;
  }
  /** Index of the closest capture point. */
  nearest(x: number, y: number, z: number): number {
    let b = 0, bd = Infinity;
    this.points.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2 + ((p.z - z) * 2.2) ** 2; if (d < bd) { bd = d; b = i; } });
    return b;
  }
  capture(r: THREE.WebGLRenderer, shared: Uniforms, draw: (cam: THREE.PerspectiveCamera) => void): void {
    const cube = new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
    const cam = new THREE.PerspectiveCamera(90, 1, 4, 12000); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false; cam.updateProjectionMatrix();
    const f = new Pass(FILTER_FS, { uCube: { value: cube.texture }, uRough: { value: 0 }, uSize: { value: this.size }, uCubeSize: { value: this.size } });
    const uCam = shared.uCam!.value as THREE.Vector3, inv = shared.uInvVP!.value as THREE.Matrix4, env = shared.uEnvP!.value as THREE.Vector4, old = env.y;
    env.y = 0;
    this.points.forEach((p, n) => {
      uCam.copy(p);
      for (let i = 0; i < 6; i++) {
        const [rx, ry, rz, ux, uy, uz, fx, fy, fz] = CUBE_FACES[i]!;
        cam.matrixWorld.set(rx, ux, -fx, p.x, ry, uy, -fy, p.y, rz, uz, -fz, p.z, 0, 0, 0, 1); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        inv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
        // mips are only needed once all faces are in place
        cube.texture.generateMipmaps = i === 5;
        r.setRenderTarget(cube, i); r.clear(); draw(cam);
      }
      r.setRenderTarget(null);
      for (let k = 0; k < ENV_STEPS; k++) f.set('uRough', k / (ENV_STEPS - 1)).render(r, this.target as unknown as THREE.WebGLRenderTarget, n * ENV_STEPS + k);
    });
    env.y = old; f.dispose(); cube.dispose(); r.setRenderTarget(null);
  }
  dispose(): void { this.target.dispose(); }
}
