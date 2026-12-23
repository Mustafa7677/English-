/** Builds and owns the shader programs of the level and of modelled objects. */
import * as THREE from 'three';
import type { MaterialArrays } from '../Textures/synth.ts';
import { COMMON_GLSL, DEPTH_FS, FACE_FS, FACE_VS, MATERIAL_GLSL, MESH_FS, MESH_VS } from './shaderLib.ts';

export interface ShaderQuality { shadowTaps: number; parallax: boolean }
export type Uniforms = Record<string, THREE.IUniform>;
export type Defines = Record<string, string | number>;

export class MaterialSet {
  readonly shared: Uniforms; readonly arrays: MaterialArrays;
  readonly face: THREE.RawShaderMaterial; readonly trim: THREE.RawShaderMaterial; readonly prop: THREE.RawShaderMaterial;
  readonly faceDepth: THREE.RawShaderMaterial; readonly trimDepth: THREE.RawShaderMaterial; readonly propDepth: THREE.RawShaderMaterial;
  private defs: Defines;
  private lm: Uniforms = { uLm0: { value: null }, uLm1: { value: null }, uLmOn: { value: 0 } };
  private inst: Uniforms = { uInst: { value: null }, uInstW: { value: 32 } };
  private sways = new Map<string, THREE.RawShaderMaterial>();
  private all = new Set<THREE.RawShaderMaterial>();

  constructor(shared: Uniforms, arrays: MaterialArrays, q: ShaderQuality) {
    this.arrays = arrays; const tile = new Float32Array(64).fill(64), rel = new Float32Array(64).fill(1);
    tile.set(arrays.tile); rel.set(arrays.relief);
    this.shared = Object.assign(shared, { uMatA: { value: arrays.a.texture }, uMatB: { value: arrays.b.texture }, uTile: { value: tile }, uReliefs: { value: rel } });
    const d: Defines = { SHADOW_TAPS: q.shadowTaps };
    if (q.parallax) d.PARALLAX = 1;
    for (const [k, n] of [['LEAF_LAYER', 'leaf'], ['EMISSIVE_LAYER', 'emissive'], ['PAINT_LAYER', 'metalpaint'], ['COAT_LAYER', 'guncoat'], ['SIDING_LAYER', 'siding']] as const) if (arrays.layers.includes(n)) d[k] = arrays.layer(n);
    this.defs = d;
    const mesh = COMMON_GLSL + MATERIAL_GLSL + MESH_FS;
    this.face = this.make(FACE_VS, COMMON_GLSL + MATERIAL_GLSL + FACE_FS, {}, this.lm);
    this.trim = this.make(MESH_VS, mesh, { VERTEX_LIGHT: 1, DUSTY: 1 }, this.object());
    this.prop = this.make(MESH_VS, mesh, { INSTANCED: 1, DUSTY: 1 }, { ...this.object(), ...this.inst });
    this.faceDepth = this.make('in vec3 position; uniform mat4 viewMatrix,projectionMatrix; void main(){ gl_Position=projectionMatrix*(viewMatrix*vec4(position,1.)); }', 'precision highp float; void main(){}', {}, {});
    this.trimDepth = this.depth({}, {}); this.propDepth = this.depth({ INSTANCED: 1 }, this.inst);
    // Seen from the sun, back faces close the thin gaps that front faces leave at grazing angles.
    this.faceDepth.side = THREE.DoubleSide; this.faceDepth.colorWrite = false;
  }

  /** Uniforms every modelled object needs. */
  object(): Uniforms {
    return { uSway: { value: new THREE.Vector4() }, uShR: { value: new THREE.Vector4(1, 0, 0, 0) }, uShG: { value: new THREE.Vector4(1, 0, 0, 0) }, uShB: { value: new THREE.Vector4(1, 0, 0, 0) }, uProbe: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uGlow: { value: 6 }, uFlash: { value: new THREE.Vector4() } };
  }
  make(vs: string, fs: string, defines: Defines, uniforms: Uniforms): THREE.RawShaderMaterial {
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: `precision highp float; precision highp int;\n${vs}`, fragmentShader: fs, defines: { ...this.defs, ...defines }, uniforms: { ...this.shared, ...uniforms } });
    this.all.add(m); m.addEventListener('dispose', () => this.all.delete(m));
    return m;
  }
  /** Material for one animated or movable object (character, weapon, dropped item). */
  objectMaterial(defines: Defines = {}, extra: Uniforms = {}, fragment: (s: string) => string = (s) => s): THREE.RawShaderMaterial {
    return this.make(MESH_VS, COMMON_GLSL + MATERIAL_GLSL + fragment(MESH_FS), defines, { ...this.object(), ...extra });
  }
  depth(defines: Defines, u: Uniforms): THREE.RawShaderMaterial {
    const m = this.make(MESH_VS, DEPTH_FS, defines, { ...this.object(), ...u }); m.side = THREE.DoubleSide; m.colorWrite = false; return m;
  }
  sway(k: number, depth = false): THREE.RawShaderMaterial {
    const key = `${k}|${depth}`; let m = this.sways.get(key);
    if (!m) {
      const u = { ...this.object(), ...this.inst, uSway: { value: new THREE.Vector4(k, 1, 0, 0) } };
      m = depth ? this.make(MESH_VS, DEPTH_FS, { INSTANCED: 1 }, u) : this.make(MESH_VS, COMMON_GLSL + MATERIAL_GLSL + MESH_FS, { INSTANCED: 1, DUSTY: 1 }, u);
      m.side = THREE.DoubleSide; m.colorWrite = !depth; this.sways.set(key, m);
    }
    return m;
  }
  setLightmap(a: THREE.Texture | null, b: THREE.Texture | null): void { this.lm.uLm0!.value = a; this.lm.uLm1!.value = b; this.lm.uLmOn!.value = a && b ? 1 : 0; }
  setInstances(t: THREE.Texture, w: number): void { this.inst.uInst!.value = t; this.inst.uInstW!.value = w; }
  dispose(): void { for (const m of [...this.all]) m.dispose(); }
}
