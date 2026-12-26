/**
 * Everything static in a level: architecture chunks, trim and instanced props.
 * Chunks are culled by the view frustum and by precomputed visibility cells; props also by distance and LOD.
 */
import * as THREE from 'three';
import { drop } from '../Engine/memory.ts';
import { PROPS } from '../Maps/props.ts';
import { chunkKey, layoutLightmap } from '../Maps/lightmap.ts';
import { mapHash, type BakedMap } from '../Maps/lightData.ts';
import type { Face, MapData } from '../Maps/types.ts';
import { MeshKit } from '../Models/meshKit.ts';
import { faceGeometry, kitGeometry, wallsOf, type LayerOf } from './meshBuffers.ts';
import type { MaterialSet } from './materials.ts';

const TEXELS = 7;
interface Chunk { key: string; column: number; meshes: THREE.Mesh[]; sphere: THREE.Sphere }
interface PropGroup { ids: number[]; radius: number[]; cull: number; lodAt: number; meshes: [THREE.Mesh, THREE.Mesh]; attrs: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute] }

/** Throws the light away that the graphics card has got. */
const given = (t: THREE.Texture): void => { const i = (t as THREE.DataTexture).image, a = i.data!; i.data = null as never; drop(a); };

/** Takes the walls, the trim and their light out of the map: they are large, and nobody needs them once they are drawn. */
export class WorldView {
  readonly group = new THREE.Group();
  readonly bounds = new THREE.Box3();
  readonly map: MapData;
  readonly baked: BakedMap | null;
  readonly stats = { chunks: 0, props: 0 };
  private chunks: Chunk[] = [];
  private props: PropGroup[] = [];
  private instTex: THREE.DataTexture;
  private propColumn: Int32Array;
  private lightmaps: THREE.DataTexture[] = [];
  private send: ((m: THREE.Mesh) => void) | undefined;

  /** `send` hands a mesh to the graphics card before the next one is made, so that the page never holds more than one. */
  constructor(map: MapData, baked: BakedMap | null, mats: MaterialSet, layer: LayerOf, send?: (m: THREE.Mesh) => void) {
    this.map = map; this.send = send;
    const layout = layoutLightmap(map.faces);
    this.baked = baked && baked.hash === mapHash(map) ? baked : null;
    if (baked && !this.baked) console.info(`Light data of "${map.meta.id}" is older than the map and must be baked again`);
    const b = this.baked;
    this.bounds.set(new THREE.Vector3(map.bounds.x0, map.bounds.y0, map.bounds.z0), new THREE.Vector3(map.bounds.x1, map.bounds.y1, map.bounds.z1));
    if (b) {
      this.lightmaps = [new THREE.DataTexture(b.lmE, b.lmW, b.lmH, THREE.RGBFormat, THREE.UnsignedInt5999Type), new THREE.DataTexture(b.lmD, b.lmW, b.lmH, THREE.RGBAFormat, THREE.UnsignedByteType)];
      for (const t of this.lightmaps) { t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; t.onUpdate = given; }
    }
    mats.setLightmap(this.lightmaps[0] ?? null, this.lightmaps[1] ?? null);

    // ---- architecture and trim, one pair of meshes per chunk
    const by = new Map<string, Face[]>(), index = new Map(map.faces.map((f, i) => [f, i])), envOf = (f: Face): number => b?.faceEnv[index.get(f)!] ?? 0, walls = wallsOf(map);
    for (const f of map.faces) {
      let x = 0, y = 0;
      for (const p of f.p) { x += p.x; y += p.y; }
      const k = chunkKey(x / f.p.length, y / f.p.length), l = by.get(k);
      if (l) l.push(f); else by.set(k, [f]);
    }
    const column = (k: string): number => (b ? b.chunkKeys.indexOf(k) : -1);
    const chunks = new Map<string, Chunk>();
    const chunk = (k: string): Chunk => {
      let c = chunks.get(k);
      if (!c) { c = { key: k, column: column(k), meshes: [], sphere: new THREE.Sphere() }; chunks.set(k, c); this.chunks.push(c); }
      return c;
    };
    for (const [k, faces] of by) this.add(new THREE.Mesh(faceGeometry(faces, layer, layout.w, b ? layout.h : 0, envOf, walls), mats.face), mats.faceDepth, chunk(k));
    map.faces = []; let at = 0;
    for (let d = map.details.shift(); d; d = map.details.shift()) {
      const n = d.kit.vertexCount;
      this.add(new THREE.Mesh(kitGeometry(d.kit, layer, b ? { light: b.vertE.subarray(at * 4, (at + n) * 4), env: b.vertEnv.subarray(at, at + n) } : null), mats.trim), mats.trimDepth, chunk(d.key));
      at += n; if (send) d.kit.free();
    }
    if (b) { const l = [b.vertE, b.vertEnv]; b.lmE = new Uint32Array(0); b.lmD = new Uint8Array(0); b.vertE = new Uint8Array(0); b.vertEnv = new Uint8Array(0); if (send) for (const a of l) drop(a); }
    for (const c of this.chunks) { c.sphere.copy(c.meshes[0]!.geometry.boundingSphere!); for (const m of c.meshes.slice(1)) c.sphere.union(m.geometry.boundingSphere!); }

    // ---- props: one instanced mesh per model, variant and level of detail
    const N = map.props.length, W = 32, H = Math.max(1, Math.ceil(N / W)), data = new Float32Array(W * TEXELS * H * 4), e = new THREE.Euler(), q = new THREE.Quaternion();
    this.propColumn = new Int32Array(N);
    const groups = new Map<string, number[]>();
    map.props.forEach((p, i) => {
      const o = (Math.floor(i / W) * W * TEXELS + (i % W) * TEXELS) * 4, r = Math.PI / 180;
      e.set(p.roll * r, p.pitch * r, p.yaw * r, 'ZYX'); q.setFromEuler(e);
      data.set([p.pos.x, p.pos.y, p.pos.z, p.scale, q.x, q.y, q.z, q.w, p.tint[0], p.tint[1], p.tint[2], b?.propEnv[i] ?? 0], o);
      data.set(b ? b.props.subarray(i * 12, i * 12 + 12) : [1.6, 0, 0, 0.5, 1.5, 0, 0, 0.48, 1.35, 0, 0, 0.42], o + 12);
      this.propColumn[i] = column(chunkKey(p.pos.x, p.pos.y));
      const k = `${p.type}|${p.variant % 5}`, l = groups.get(k);
      if (l) l.push(i); else groups.set(k, [i]);
    });
    this.instTex = new THREE.DataTexture(data, W * TEXELS, H, THREE.RGBAFormat, THREE.FloatType); this.instTex.needsUpdate = true;
    mats.setInstances(this.instTex, W);
    for (const [k, ids] of groups) {
      const [type, v] = k.split('|') as [string, string], def = PROPS[type]!, size = def.size ?? [48, 48, 48], rad = Math.hypot(size[0], size[1], size[2]) * 0.62;
      const attrs: THREE.InstancedBufferAttribute[] = [];
      const meshes = ([0, 1] as const).map((lod) => {
        const kit = new MeshKit();
        def.build(kit, lod, Number(v));
        const g = kitGeometry(kit, layer), ig = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(ids.length), 1);
        ig.index = g.index; ig.boundingSphere = g.boundingSphere;
        for (const a of ['position', 'aNw', 'aUv', 'aTm']) ig.setAttribute(a, g.getAttribute(a));
        at.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('iId', at); attrs.push(at); ig.instanceCount = 0;
        const m = new THREE.Mesh(ig, def.sway ? mats.sway(def.sway) : mats.prop);
        m.userData.depth = def.sway ? mats.sway(def.sway, true) : mats.propDepth; m.userData.cast = def.castShadow !== false;
        m.frustumCulled = false; m.matrixAutoUpdate = false; if (send) { send(m); kit.free(); } this.group.add(m);
        return m;
      }) as unknown as [THREE.Mesh, THREE.Mesh];
      this.props.push({ ids, radius: ids.map((i) => rad * map.props[i]!.scale), cull: def.cull ?? 7000, lodAt: Math.max(420, rad * 13), meshes, attrs: attrs as PropGroup['attrs'] });
    }
  }
  private add(m: THREE.Mesh, depth: THREE.Material, c: Chunk): void {
    m.userData.depth = depth; m.userData.cast = true; m.matrixAutoUpdate = false; m.frustumCulled = false; this.send?.(m); this.group.add(m); c.meshes.push(m);
  }

  /** Visibility bits for a camera position, or null when everything must be assumed visible. */
  private cellRow(p: THREE.Vector3): Uint8Array | null {
    const c = this.baked?.cells;
    if (!c) return null;
    const i = Math.floor((p.x - c.x0) / c.step), j = Math.floor((p.y - c.y0) / c.step), k = Math.floor((p.z - c.z0) / c.stepZ);
    if (i < 0 || j < 0 || k < 0 || i >= c.nx || j >= c.ny || k >= c.nz) return null;
    const r = c.row[(k * c.ny + j) * c.nx + i]!;
    return r < 0 ? null : c.bits.subarray(r * c.stride, (r + 1) * c.stride);
  }

  /** Chooses what to draw this frame. */
  update(cam: THREE.Vector3, frustum: THREE.Frustum, lodBias = 1): void {
    const row = this.cellRow(cam), see = (col: number): boolean => !row || col < 0 || (row[col >> 3]! & (1 << (col & 7))) !== 0;
    this.stats.chunks = this.stats.props = 0;
    for (const c of this.chunks) {
      const v = see(c.column) && frustum.intersectsSphere(c.sphere);
      for (const m of c.meshes) m.visible = v;
      if (v) this.stats.chunks++;
    }
    const s = SPHERE;
    for (const g of this.props) {
      let a = 0, b = 0;
      const A = g.attrs[0].array as Float32Array, B = g.attrs[1].array as Float32Array;
      for (let n = 0; n < g.ids.length; n++) {
        const i = g.ids[n]!, p = this.map.props[i]!.pos, r = g.radius[n]!, d = Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z);
        if (d > g.cull * lodBias || !see(this.propColumn[i]!)) continue;
        s.center.set(p.x, p.y, p.z + r * 0.6); s.radius = r * 1.25;
        if (!frustum.intersectsSphere(s)) continue;
        if (d < g.lodAt * lodBias) A[a++] = i; else B[b++] = i;
      }
      this.fill(g, a, b); this.stats.props += a + b;
    }
  }
  private fill(g: PropGroup, a: number, b: number): void {
    for (let k = 0; k < 2; k++) {
      const n = k ? b : a, m = g.meshes[k]!, at = g.attrs[k]!;
      (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n; m.visible = n > 0;
      if (n) { at.clearUpdateRanges(); at.addUpdateRange(0, n); at.needsUpdate = true; }
    }
  }
  /** Everything at once, for the static shadow map and reflection captures. */
  showAll(lod: 0 | 1 = 0): void {
    for (const c of this.chunks) for (const m of c.meshes) m.visible = true;
    for (const g of this.props) { (g.attrs[lod].array as Float32Array).set(g.ids); this.fill(g, lod ? 0 : g.ids.length, lod ? g.ids.length : 0); }
  }
  dispose(): void {
    for (const c of this.chunks) for (const m of c.meshes) m.geometry.dispose();
    for (const g of this.props) for (const m of g.meshes) m.geometry.dispose();
    this.instTex.dispose(); for (const t of this.lightmaps) t.dispose();
  }
}
const SPHERE = new THREE.Sphere();
