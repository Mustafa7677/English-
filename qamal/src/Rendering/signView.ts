/** Painted signs, letters and arrows on the walls. Drawn on a canvas, lit like the wall behind them. */
import * as THREE from 'three';
import type { DecalDef, MapData } from '../Maps/types.ts';
import { cross } from '../Physics/vec.ts';
import { rawMesh } from './partMeshes.ts';
import type { GameRenderer } from './renderer.ts';
import { COMMON_GLSL } from './shaderLib.ts';

const VS = 'in vec3 position; in vec2 uv; uniform mat4 viewMatrix,projectionMatrix; out vec3 vP; out vec2 vUv; void main(){ vP=position; vUv=uv; vec4 v=viewMatrix*vec4(position,1.); v.xyz*=.9992; gl_Position=projectionMatrix*v; }';
const FS = COMMON_GLSL + /* glsl */ `
in vec3 vP; in vec2 vUv; uniform sampler2D uMap; uniform vec3 uN; uniform vec4 uShR,uShG,uShB; uniform float uProbe,uAlpha; layout(location=0) out vec4 o;
void main(){ vec4 t=texture(uMap,vUv); vec2 q=vec2(dot(vP.xy,vec2(-uN.y,uN.x)),vP.z); vec4 a=texture(uNoise,q/61.),b=texture(uNoise,q/17.+.3); float worn=smoothstep(.34,.5,a.r*.6+b.g*.4+.15); t.a*=mix(.12,1.,worn)*uAlpha; if(t.a<.01) discard;
  Surf s; s.alb=t.rgb*t.rgb*(.82+.3*b.r); s.n=uN; s.ng=uN; s.r=.78; s.m=0.; s.ao=1.; s.E=max(vec3(around(uShR,uN),around(uShG,uN),around(uShB,uN)),vec3(.02)); s.probe=uProbe; s.trans=0.; s.emit=vec3(0.); s.sun=1.; vec4 c=shade(s,vP,ign(gl_FragCoord.xy)); o=vec4(applyFog(c.rgb,vP),t.a); }`;
const css = (c: readonly number[], k = 1): string => `rgb(${c.map((v) => Math.round(Math.min(1, v * k) * 255)).join(',')})`;

function paint(d: DecalDef): HTMLCanvasElement {
  const [kind, text = ''] = d.kind.split(':') as [string, string?], c = document.createElement('canvas'), k = Math.min(8, 1024 / Math.max(d.w, d.h)), w = (c.width = Math.round(d.w * k)), h = (c.height = Math.round(d.h * k)), x = c.getContext('2d')!, ink = css(d.tint); x.textAlign = 'center'; x.textBaseline = 'middle';
  if (kind === 'sign') {
    x.fillStyle = 'rgb(28,84,92)'; x.fillRect(0, 0, w, h); x.strokeStyle = ink; x.lineWidth = h * 0.035; x.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h - h * 0.18);
    // ram's horns, the oldest ornament of the steppe
    const horn = (px: number, dir: number): void => { x.lineWidth = h * 0.055; x.lineCap = 'round'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(px - dir * h * 0.1, h / 2); x.bezierCurveTo(px + dir * h * 0.12, h / 2, px + dir * h * 0.22, h / 2 + s * h * 0.06, px + dir * h * 0.2, h / 2 + s * h * 0.18); x.bezierCurveTo(px + dir * h * 0.17, h / 2 + s * h * 0.29, px, h / 2 + s * h * 0.26, px + dir * h * 0.03, h / 2 + s * h * 0.16); x.stroke(); } }; horn(h * 0.42, 1); horn(w - h * 0.42, -1);
    x.fillStyle = ink; let size = h * 0.66; do { x.font = `700 ${size}px Georgia, 'PT Serif', 'Times New Roman', serif`; size *= 0.96; } while (x.measureText(text).width > w - h * 1.7); x.fillText(text, w / 2, h * 0.53);
  } else {
    x.fillStyle = x.strokeStyle = ink; const s = Math.min(w, h);
    if (kind === 'letter') { x.lineWidth = s * 0.07; x.beginPath(); x.arc(w / 2, h / 2, s * 0.43, 0, 7); x.stroke(); x.font = `800 ${s * 0.6}px 'Arial Narrow', Arial, sans-serif`; x.fillText(text, w / 2, h * 0.535); }
    else {
      // arrow:B points to the right, arrow:<B to the left
      const left = text.startsWith('<'), at = (u: number): number => w * (left ? 1 - u : u); x.font = `800 ${h * 0.82}px 'Arial Narrow', Arial, sans-serif`; x.fillText(left ? text.slice(1) : text, at(0.22), h * 0.54); x.lineWidth = h * 0.15; x.lineCap = 'square'; x.beginPath(); x.moveTo(at(0.47), h / 2); x.lineTo(at(0.84), h / 2); x.moveTo(at(0.7), h * 0.24); x.lineTo(at(0.88), h / 2); x.lineTo(at(0.7), h * 0.76); x.stroke();
    }
  }
  return c;
}

export class SignView {
  private meshes: THREE.Mesh[] = []; private g: GameRenderer;
  constructor(g: GameRenderer, map: MapData) {
    this.g = g; for (const d of map.decals) {
      const r = cross(d.up, d.n), a = d.w / 2, b = d.h / 2, at = (s: number, t: number): number[] => [d.pos.x + r.x * a * s + d.up.x * b * t + d.n.x * 0.15, d.pos.y + r.y * a * s + d.up.y * b * t + d.n.y * 0.15, d.pos.z + r.z * a * s + d.up.z * b * t + d.n.z * 0.15];
      const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...at(-1, -1), ...at(1, -1), ...at(1, 1), ...at(-1, 1)]), 3)); q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); q.setIndex([0, 1, 2, 0, 2, 3]); q.computeBoundingSphere();
      const t = new THREE.CanvasTexture(paint(d)); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; const m = g.mats.make(VS, FS, {}, { ...g.mats.object(), uMap: { value: t }, uN: { value: new THREE.Vector3(d.n.x, d.n.y, d.n.z) }, uAlpha: { value: d.alpha } }); g.lightObject(m, d.pos.x + d.n.x * 14, d.pos.y + d.n.y * 14, d.pos.z);
      Object.assign(m, { transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); const o = rawMesh(q, m); o.frustumCulled = true; o.renderOrder = 4; g.scene.add(o); this.meshes.push(o);
    }
  }
  dispose(): void { for (const m of this.meshes) { this.g.scene.remove(m); m.geometry.dispose(); const x = m.material as THREE.RawShaderMaterial; (x.uniforms.uMap!.value as THREE.Texture).dispose(); x.dispose(); } }
}
