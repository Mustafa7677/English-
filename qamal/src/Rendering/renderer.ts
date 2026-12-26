/**
 * Frame composition. Order: moving-object shadows, lit opaque world and first-person weapon (multisampled),
 * occlusion and light shafts, transparent things, then bloom, exposure, grading and edge smoothing.
 */
import * as THREE from 'three';
import type { BakedMap } from '../Maps/lightData.ts';
import { sampleProbes } from '../Maps/lightData.ts';
import type { MapData } from '../Maps/types.ts';
import { NOISE_GLSL } from '../Textures/noise.glsl.ts';
import type { MaterialArrays } from '../Textures/synth.ts';
import { kinder } from './kinder.ts';
import { MaterialSet, type Uniforms } from './materials.ts';
import { Pass, PostChain } from './post.ts';
import { ENV_STEPS, Reflections } from './reflections.ts';
import { COMMON_GLSL } from './shaderLib.ts';
import { SunShadow } from './shadows.ts';
import { Sky, SkyPaint } from './sky.ts';
import { WorldView } from './worldView.ts';

export interface VideoQuality {
  msaa: number; shadow: number; shadowTaps: number; dynShadow: number;
  ao: boolean; shafts: boolean; bloom: boolean; fxaa: boolean; parallax: boolean; texture: number; lod: number; env: number; particles: number; /** Points along one side of the sky. */ sky: number;
  /** At most so many recordings of the same sound: they are no picture, but take memory like one. */ takes: number;
}
export type QualityName = 'low' | 'medium' | 'high' | 'ultra';
/** Everything that can be drawn: what the player may choose, and two that are for a device on which the game has died before. */
export type PictureName = QualityName | 'light' | 'lightest';
export const QUALITY: Record<PictureName, VideoQuality> = {
  lightest: { msaa: 0, shadow: 512, shadowTaps: 4, dynShadow: 0, ao: false, shafts: false, bloom: false, fxaa: false, parallax: false, texture: 64, lod: 0.4, env: 16, particles: 0.2, sky: 256, takes: 1 },
  light: { msaa: 0, shadow: 1024, shadowTaps: 4, dynShadow: 0, ao: false, shafts: false, bloom: false, fxaa: true, parallax: false, texture: 128, lod: 0.5, env: 32, particles: 0.3, sky: 512, takes: 1 },
  low: { msaa: 0, shadow: 2048, shadowTaps: 4, dynShadow: 0, ao: false, shafts: false, bloom: true, fxaa: true, parallax: false, texture: 256, lod: 0.6, env: 64, particles: 0.4, sky: 1024, takes: 9 },
  medium: { msaa: 2, shadow: 4096, shadowTaps: 6, dynShadow: 1024, ao: true, shafts: false, bloom: true, fxaa: true, parallax: false, texture: 512, lod: 0.8, env: 64, particles: 0.7, sky: 1024, takes: 9 },
  high: { msaa: 4, shadow: 4096, shadowTaps: 12, dynShadow: 2048, ao: true, shafts: true, bloom: true, fxaa: true, parallax: true, texture: 512, lod: 1, env: 128, particles: 1, sky: 1024, takes: 9 },
  ultra: { msaa: 4, shadow: 4096, shadowTaps: 16, dynShadow: 2048, ao: true, shafts: true, bloom: true, fxaa: true, parallax: true, texture: 1024, lod: 1.4, env: 128, particles: 1, sky: 1024, takes: 9 },
};

/** The programs of a sky may take so long, in ms. Microsoft's compiler, which browsers on Windows use, needs 0.6 seconds for Sarai and 1.7 for Almaty on a desktop processor. */
const PATIENCE = 12_000;

export interface CameraState { x: number; y: number; z: number; /** Degrees; pitch grows downward. */ yaw: number; pitch: number; roll: number; /** Vertical, degrees. */ fov: number; viewFov: number }
export interface PointLight { x: number; y: number; z: number; radius: number; r: number; g: number; b: number }

/** Places a camera in the Z-up world. */
export function poseCamera(c: THREE.PerspectiveCamera, s: CameraState): void {
  const D = Math.PI / 180, cy = Math.cos(s.yaw * D), sy = Math.sin(s.yaw * D), cp = Math.cos(s.pitch * D), sp = Math.sin(s.pitch * D), cr = Math.cos(s.roll * D), sr = Math.sin(s.roll * D);
  const f = [cp * cy, cp * sy, -sp] as const, r0 = [sy, -cy, 0] as const, u0 = [sp * cy, sp * sy, cp] as const;
  const r = r0.map((v, i) => v * cr + u0[i]! * sr) as [number, number, number], u = u0.map((v, i) => v * cr - r0[i]! * sr) as [number, number, number];
  c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false;
  c.matrixWorld.set(r[0], u[0], -f[0], s.x, r[1], u[1], -f[1], s.y, r[2], u[2], -f[2], s.z, 0, 0, 0, 1);
  c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.position.set(s.x, s.y, s.z);
}

export class GameRenderer {
  readonly r: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(73.74, 16 / 9, 4, 14000);
  readonly viewCamera = new THREE.PerspectiveCamera(54, 16 / 9, 0.5, 200);
  /** Opaque level and everything standing in it. */
  readonly scene = new THREE.Scene();
  /** Movable things that cast real-time shadows. */
  readonly dynamic = new THREE.Group();
  readonly viewScene = new THREE.Scene();
  /** Transparent things. They test depth themselves against the resolved scene depth. */
  readonly overlay = new THREE.Scene();
  readonly shared: Uniforms;
  readonly q: VideoQuality;
  readonly info = { calls: 0, triangles: 0 };
  post!: PostChain;
  mats!: MaterialSet;
  world: WorldView | null = null; sky: Sky | null = null; reflections: Reflections | null = null;
  width = 1; height = 1; /** How far the screen stretches the picture; what is stretched gets sharpened more. */ stretch = 1;
  private main!: THREE.WebGLRenderTarget;
  private noise: THREE.WebGLRenderTarget;
  private sun: SunShadow; private dyn: SunShadow | null;
  private frustum = new THREE.Frustum(); private vp = new THREE.Matrix4();
  private baked: BakedMap | null = null; /** For the sky of the town that comes next. */ private paint: SkyPaint | null = null;
  private sh = new Float32Array(12);
  private brightness = 1;
  /** Holds what is on its way to the graphics card. */
  private parcel = new THREE.Scene();

  constructor(canvas: HTMLCanvasElement, q: VideoQuality) {
    this.q = q;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.autoClear = false; this.r.sortObjects = true; this.r.info.autoReset = false; this.r.shadowMap.enabled = false;
    this.noise = this.makeNoise();
    this.sun = new SunShadow(Math.min(q.shadow, this.r.capabilities.maxTextureSize)); this.dyn = q.dynShadow ? new SunShadow(q.dynShadow) : null;
    // a depth texture exists on the GPU only after its target has been used once
    for (const s of [this.sun, this.dyn]) if (s) { this.r.setRenderTarget(s.target); this.r.clear(true, true, false); }
    this.r.setRenderTarget(null);
    this.shared = {
      uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 0, 1) }, uSunCol: { value: new THREE.Vector3() }, uInvVP: { value: new THREE.Matrix4() },
      uShadowMap: { value: this.sun.target.depthTexture }, uShadowMat: { value: this.sun.matrix }, uShadowP: { value: new THREE.Vector4(1 / this.sun.size, 1, 1.5, 0) },
      uDynMap: { value: (this.dyn ?? this.sun).target.depthTexture }, uDynMat: { value: this.dyn?.matrix ?? this.sun.matrix }, uDynP: { value: new THREE.Vector4(1 / (this.dyn?.size ?? 1), 1, 1.6, 0) },
      uEnvTex: { value: null }, uEnvP: { value: new THREE.Vector4(ENV_STEPS, 0, 1, q.env) }, uEnvAvg: { value: new Float32Array(24).fill(1) }, uNoise: { value: this.noise.texture },
      uFogCol: { value: new THREE.Vector4() }, uFogP: { value: new THREE.Vector4() }, uDustCol: { value: new THREE.Vector4() },
      uLightPos: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uLightCol: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uLightN: { value: 0 },
      uDepthTex: { value: null }, uDepthP: { value: new THREE.Vector4() }, uSunVis: { value: 1 },
    };
    this.scene.matrixWorldAutoUpdate = true; this.scene.add(this.dynamic); this.parcel.overrideMaterial = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position; void main(){ gl_Position=vec4(position,1.); }', fragmentShader: 'precision mediump float; out vec4 o; void main(){ o=vec4(0.); }', depthTest: false, depthWrite: false });
    this.setSize(canvas.clientWidth || 1280, canvas.clientHeight || 720);
  }

  /** Tileable noise reused by weathering, fog and effects. */
  private makeNoise(): THREE.WebGLRenderTarget {
    const t = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    t.texture.colorSpace = THREE.NoColorSpace; t.texture.anisotropy = 4;
    const p = new Pass(`${NOISE_GLSL}\nvoid main(){ float a=fbm(vUv,6,6,1), b=fbm(vUv,9,5,7), c=fbm(vUv,24,4,13), d=fbm2(vUv,ivec2(22,3),5,19); o=clamp(vec4(a,b,c,d)*.95+.5,0.,1.); }`);
    p.render(this.r, t); p.dispose(); this.r.setRenderTarget(null);
    return t;
  }

  /** Width of the picture over its height. */
  get aspect(): number { return this.width / this.height; }
  setSize(w: number, h: number): void {
    this.width = Math.max(1, Math.round(w)); this.height = Math.max(1, Math.round(h));
    this.r.setSize(this.width, this.height, false);
    const rw = Math.max(16, this.width), rh = Math.max(16, this.height); if (this.post && this.post.w === rw && this.post.h === rh) return;
    this.main?.depthTexture?.dispose(); this.main?.dispose();
    const d = new THREE.DepthTexture(rw, rh, THREE.UnsignedIntType); d.minFilter = d.magFilter = THREE.NearestFilter;
    this.main = new THREE.WebGLRenderTarget(rw, rh, { samples: this.q.msaa, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthTexture: d, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.main.texture.colorSpace = THREE.NoColorSpace;
    if (this.post) this.post.resize(rw, rh); else this.post = new PostChain(rw, rh, { ao: this.q.ao, shafts: this.q.shafts, bloom: this.q.bloom, fxaa: this.q.fxaa }, this.shared, this.noise.texture);
    this.shared.uDepthTex!.value = d;
  }
  setBrightness(b: number): void { this.brightness = b; this.post.grade.brightness = b; }

  /** Has the graphics card make the programs for the sky of a town while the page goes on. Without this `setLevel` waits for them, however long they take. */
  async prepare(map: MapData): Promise<void> { this.paint?.dispose(); const p = (this.paint = new SkyPaint(map.meta.env)); await p.ready(this.r, PATIENCE); }
  /** Switches to a level: geometry, sky, static shadow map and reflection captures. */
  setLevel(map: MapData, baked: BakedMap | null, arrays: MaterialArrays): void {
    this.clearLevel();
    // the programs of the graphics card are the same in every town, and making them takes a phone seconds
    if (this.mats?.arrays !== arrays) { this.mats?.dispose(); this.mats = new MaterialSet(this.shared, arrays, { shadowTaps: this.q.shadowTaps, parallax: this.q.parallax }); }
    const pts: THREE.Vector3[] = [];
    if (baked) for (let i = 0; i < baked.envs.length; i += 3) pts.push(new THREE.Vector3(baked.envs[i], baked.envs[i + 1], baked.envs[i + 2]));
    if (!pts.length) pts.push(new THREE.Vector3((map.bounds.x0 + map.bounds.x1) / 2, (map.bounds.y0 + map.bounds.y1) / 2, 160));
    const refl = (this.reflections = new Reflections(this.q.env, pts));
    this.world = new WorldView(map, baked, this.mats, arrays.layer, (m) => this.send(m)); this.r.setRenderTarget(null);
    this.baked = this.world.baked;
    this.scene.add(this.world.group);
    const paint = this.paint?.env === map.meta.env ? this.paint : new SkyPaint(map.meta.env); this.paint = null;
    this.sky = new Sky(this.r, paint, this.q.sky, this.shared, COMMON_GLSL.replace('#define PI', '#define SHADOW_TAPS 1\n#define PI'));
    this.scene.add(this.sky.mesh);
    this.applyEnv(map);
    // ---- static shadows
    const sun = this.shared.uSunDir!.value as THREE.Vector3;
    this.sun.fit(sun, this.world.bounds); this.world.showAll(0);
    this.drawDepth(this.world.group, this.sun); (this.shared.uShadowP!.value as THREE.Vector4).set(1 / this.sun.size, this.sun.texel, 1.5, 1);
    // ---- reflections
    // only the town itself, not what still stands about from the last one
    this.world.showAll(1); const others = this.scene.children.filter((o) => o.visible && o !== this.world!.group && o !== this.sky!.mesh); for (const o of others) o.visible = false;
    refl.capture(this.r, this.shared, (cam) => this.r.render(this.scene, cam));
    for (const o of others) o.visible = true;
    const avg = this.shared.uEnvAvg!.value as Float32Array;
    pts.slice(0, 24).forEach((p, i) => { avg[i] = this.baked ? Math.max(0.02, (this.irradiance(p.x, p.y, p.z)[0]! * 0.2126 + this.sh[4]! * 0.7152 + this.sh[8]! * 0.0722) / Math.PI) : 1; });
    this.shared.uEnvTex!.value = refl.target.texture; (this.shared.uEnvP!.value as THREE.Vector4).set(ENV_STEPS, 1, this.baked ? 1 : 0.5, this.q.env);
    this.post.cut();
  }
  /** Hands a mesh to the graphics card without drawing it. */
  private send(m: THREE.Mesh): void { const { drawRange } = m.geometry, n = drawRange.count, s = this.parcel; drawRange.count = 0; s.add(m); this.r.setRenderTarget(this.sun.target); this.r.render(s, this.camera); s.remove(m); drawRange.count = n; }
  private applyEnv(map: MapData): void {
    const e = map.meta.env, u = this.shared;
    if (this.sky) (u.uSunDir!.value as THREE.Vector3).copy(this.sky.sun);
    (u.uSunCol!.value as THREE.Vector3).set(e.sunColor[0], e.sunColor[1], e.sunColor[2]).multiplyScalar(e.sunPower);
    (u.uFogCol!.value as THREE.Vector4).set(e.fogColor[0], e.fogColor[1], e.fogColor[2], 1); (u.uFogP!.value as THREE.Vector4).set(e.fogDensity, e.fogHeight, map.bounds.z0, 0.55);
    (u.uDustCol!.value as THREE.Vector4).set(e.ground[0] * 1.12, e.ground[1] * 1.1, e.ground[2] * 1.06, Math.min(1, e.dust));
    Object.assign(this.post.grade, { exposure: e.exposure, saturation: e.saturation, warmth: e.warmth, contrast: e.contrast, brightness: this.brightness });
    this.post.setAir(0.00008 * (0.4 + e.dust), 420, 0, 1700, new THREE.Vector3(e.fogColor[0], e.fogColor[1], e.fogColor[2]));
  }
  private drawDepth(root: THREE.Object3D, s: SunShadow): void {
    const old: [THREE.Mesh, THREE.Material | THREE.Material[], boolean][] = [];
    root.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; old.push([o, o.material, o.visible]); if (o.userData.cast && o.userData.depth) o.material = o.userData.depth as THREE.Material; else o.visible = false; });
    const parent = root.parent; DEPTH_SCENE.add(root);
    this.r.setRenderTarget(s.target); this.r.clear(true, true, false); this.r.render(DEPTH_SCENE, s.camera); this.r.setRenderTarget(null);
    if (parent) parent.add(root); else DEPTH_SCENE.remove(root);
    for (const [m, mat, v] of old) { m.material = mat; m.visible = v; }
  }

  /** Ambient light at a point: r(L0,x,y,z) g(..) b(..). The array is reused by the next call. */
  irradiance(x: number, y: number, z: number): Float32Array { return this.baked ? sampleProbes(this.baked.probes, x, y, z, this.sh) : (this.sh.set([1.5, 0, 0, 0.45, 1.42, 0, 0, 0.44, 1.28, 0, 0, 0.4]), this.sh); }
  /** Writes the ambient light and reflection probe of one object into its material. `person`: somebody who has to be told apart from others. */
  lightObject(m: THREE.RawShaderMaterial, x: number, y: number, z: number, person = false): void {
    const s = this.irradiance(x, y, z), u = m.uniforms; if (person) kinder(s);
    (u.uShR!.value as THREE.Vector4).set(s[0]!, s[1]!, s[2]!, s[3]!); (u.uShG!.value as THREE.Vector4).set(s[4]!, s[5]!, s[6]!, s[7]!); (u.uShB!.value as THREE.Vector4).set(s[8]!, s[9]!, s[10]!, s[11]!);
    u.uProbe!.value = this.reflections?.nearest(x, y, z) ?? 0;
  }
  setLights(list: readonly PointLight[]): void {
    const p = this.shared.uLightPos!.value as THREE.Vector4[], c = this.shared.uLightCol!.value as THREE.Vector4[], n = Math.min(4, list.length);
    for (let i = 0; i < n; i++) { const l = list[i]!; p[i]!.set(l.x, l.y, l.z, l.radius); c[i]!.set(l.r, l.g, l.b, 1); }
    this.shared.uLightN!.value = n;
  }

  /** `mid`: where the lens looks straight ahead, -1 at the left edge of the screen to 1 at the right one, for a picture of which one side is covered. */
  render(cam: CameraState, dt: number, showWeapon = true, mid = 0): void {
    const r = this.r, c = this.camera, u = this.shared, asp = this.width / this.height;
    r.info.reset();
    c.fov = cam.fov; c.aspect = asp; c.updateProjectionMatrix(); if (mid) { c.projectionMatrix.elements[8] = -mid; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); } poseCamera(c, cam);
    this.viewCamera.fov = cam.viewFov; this.viewCamera.aspect = asp; this.viewCamera.updateProjectionMatrix(); poseCamera(this.viewCamera, cam);
    u.uTime!.value += dt; (u.uCam!.value as THREE.Vector3).set(cam.x, cam.y, cam.z);
    this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); (u.uInvVP!.value as THREE.Matrix4).copy(this.vp).invert(); this.frustum.setFromProjectionMatrix(this.vp);
    (u.uDepthP!.value as THREE.Vector4).set((c.far * c.near) / (c.far - c.near), c.far / (c.far - c.near), 1 / this.post.w, 1 / this.post.h);
    this.world?.update(c.position, this.frustum, this.q.lod);
    if (this.dyn && this.dynamic.children.length) {
      const f = -c.matrixWorld.elements[8]!, g = -c.matrixWorld.elements[9]!;
      this.dyn.follow(u.uSunDir!.value as THREE.Vector3, new THREE.Vector3(cam.x + f * 420, cam.y + g * 420, cam.z), 760);
      this.dynamic.updateMatrixWorld(true); this.drawDepth(this.dynamic, this.dyn);
      (u.uDynP!.value as THREE.Vector4).set(1 / this.dyn.size, this.dyn.texel, 1.6, 1);
    } else (u.uDynP!.value as THREE.Vector4).w = 0;
    r.setRenderTarget(this.main); r.setClearColor(0x000000, 0); r.clear(true, true, false);
    if (showWeapon) r.render(this.viewScene, this.viewCamera);
    r.render(this.scene, c);
    const out = this.post.compose(r, this.main.texture, this.main.depthTexture!, c);
    r.setRenderTarget(out); r.render(this.overlay, c);
    this.post.sharpen = 0.14 + 0.3 * Math.min(1, Math.max(0, this.stretch - 1)); this.post.finish(r, dt, null);
    this.info.calls = r.info.render.calls; this.info.triangles = r.info.render.triangles;
  }

  clearLevel(): void {
    if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); this.world = null; }
    if (this.sky) { this.scene.remove(this.sky.mesh); this.sky.dispose(); this.sky = null; }
    this.reflections?.dispose(); this.reflections = null; this.shared.uEnvTex!.value = null; (this.shared.uEnvP!.value as THREE.Vector4).y = 0;
    (this.shared.uShadowP!.value as THREE.Vector4).w = 0;
  }
  dispose(): void { this.parcel.overrideMaterial?.dispose(); this.clearLevel(); this.mats?.dispose(); this.post.dispose(); this.main.depthTexture?.dispose(); this.main.dispose(); this.noise.dispose(); this.sun.dispose(); this.dyn?.dispose(); this.r.dispose(); }
}
const DEPTH_SCENE = new THREE.Scene();
