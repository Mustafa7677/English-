/**
 * Sun shadows. Static geometry goes into one large map drawn once per level; moving things go into a small
 * map around the camera redrawn every frame.
 */
import * as THREE from 'three';

export function depthTarget(size: number): THREE.WebGLRenderTarget {
  const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  d.compareFunction = THREE.LessEqualCompare; d.minFilter = THREE.LinearFilter; d.magFilter = THREE.LinearFilter;
  // three.js always adds colours; nobody looks at these, so they take as little as they can
  const t = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, depthTexture: d, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  return t;
}
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class SunShadow {
  readonly target: THREE.WebGLRenderTarget;
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly matrix = new THREE.Matrix4();
  texel = 1;
  readonly size: number;
  constructor(size: number) { this.size = size; this.target = depthTarget(size); }

  /** Fits the light camera to a box of world space. */
  fit(sun: THREE.Vector3, box: THREE.Box3): void {
    const up = Math.abs(sun.z) > 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const f = sun.clone().negate(), r = new THREE.Vector3().crossVectors(f, up).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
      const a = p.dot(r), b = p.dot(u), c = p.dot(f);
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, c);
    }
    const c = this.camera; c.left = x0; c.right = x1; c.bottom = y0; c.top = y1; c.near = 0; c.far = z1 - z0 + 20;
    this.place(r, u, f, z0 - 10); this.texel = Math.max(x1 - x0, y1 - y0) / this.size;
  }
  /** Square region around a point, snapped to whole texels so shadows do not crawl. */
  follow(sun: THREE.Vector3, centre: THREE.Vector3, radius: number): void {
    const up = Math.abs(sun.z) > 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const f = sun.clone().negate(), r = new THREE.Vector3().crossVectors(f, up).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    this.texel = (radius * 2) / this.size;
    const a = Math.round(centre.dot(r) / this.texel) * this.texel, b = Math.round(centre.dot(u) / this.texel) * this.texel, z = centre.dot(f), c = this.camera;
    c.left = a - radius; c.right = a + radius; c.bottom = b - radius; c.top = b + radius; c.near = 0; c.far = radius * 4;
    this.place(r, u, f, z - radius * 2.4);
  }
  private place(r: THREE.Vector3, u: THREE.Vector3, f: THREE.Vector3, z: number): void {
    const c = this.camera;
    c.matrixAutoUpdate = false; c.matrix.set(r.x, u.x, -f.x, f.x * z, r.y, u.y, -f.y, f.y * z, r.z, u.z, -f.z, f.z * z, 0, 0, 0, 1);
    c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert(); c.updateProjectionMatrix();
    this.matrix.multiplyMatrices(BIAS, c.projectionMatrix).multiply(c.matrixWorldInverse);
  }
  dispose(): void { this.target.depthTexture?.dispose(); this.target.dispose(); }
}
