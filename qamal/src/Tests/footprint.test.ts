import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { make, STARTERS, variants, type Made } from '../Audio/bank.ts';
import { RATE, ROOMS } from '../Audio/synth.ts';
import { drop } from '../Engine/memory.ts';
import { mapHash, unpackBaked, type BakedMap } from '../Maps/lightData.ts';
import { freshMap, MAP_IDS } from '../Maps/registry.ts';
import type { MapData } from '../Maps/types.ts';
import { MeshKit } from '../Models/meshKit.ts';
import { WEAPON_MODELS, weaponModel } from '../Models/weapons/index.ts';
import { faceGeometry, kitGeometry, wallsOf } from '../Rendering/meshBuffers.ts';
import type { MaterialSet } from '../Rendering/materials.ts';
import { depthTarget } from '../Rendering/shadows.ts';
import { WorldView } from '../Rendering/worldView.ts';
import { WEAPONS } from '../Weapons/defs.ts';

/** Safari closes a page that takes too much of a phone's memory, and says nothing about it. */
setFlagsFromString('--expose-gc'); const gc = runInNewContext('gc') as () => void;
const used = (): number => { gc(); gc(); const m = process.memoryUsage(); return m.heapUsed + m.arrayBuffers; }, MB = 1048576;
/** What a graphics card would do with it. */
const upload = (g: THREE.BufferGeometry): THREE.BufferAttribute[] => { const l = [...Object.values(g.attributes), g.index!] as THREE.BufferAttribute[]; for (const a of l) a.onUploadCallback(); return l; };
const packed = (id: string): Uint8Array => new Uint8Array(gunzipSync(readFileSync(`public/maps/${id}.qmap`)));
const bytes = (l: readonly THREE.BufferAttribute[]): number => l.reduce((n, a) => n + a.array.byteLength, 0);
interface Seen { mats: MaterialSet; lightmaps: (THREE.DataTexture | null)[] }
const painter = (): Seen => { const m = new THREE.MeshBasicMaterial(), s: Seen = { lightmaps: [], mats: { face: m, faceDepth: m, trim: m, trimDepth: m, prop: m, propDepth: m, sway: () => m, setLightmap: (...l: (THREE.DataTexture | null)[]) => { s.lightmaps = l; }, setInstances: () => {} } as unknown as MaterialSet }; return s; };

describe('the memory of a phone', () => {
  it('holds a mesh in less than 64 bytes for each corner', () => {
    const was = used(), k = new MeshKit(); k.with({ mat: 'plaster', tint: [0.9, 0.8, 0.7] }, () => { for (let i = 0; i < 4000; i++) k.box(i, 0, 0, i + 0.8, 1, 1, 0.1); });
    const n = k.vertexCount; expect(n).toBeGreaterThan(200_000); expect((used() - was) / n).toBeLessThan(64); expect(k.pos[0]).toBeCloseTo(0.1, 6);
  });
  it('throws next to nothing away while a mesh grows: Safari gives such memory back late', () => {
    const real = Float32Array; let made = 0, k!: MeshKit; class Counted extends real { constructor(n: number) { super(n); made += this.byteLength; } }
    globalThis.Float32Array = Counted as unknown as Float32ArrayConstructor; try { k = new MeshKit(); for (let i = 0; i < 1000; i++) k.box(i, 0, 0, i + 0.8, 1, 1, 0.1); } finally { globalThis.Float32Array = real; }
    const need = k.vertexCount * 36; expect(need).toBeGreaterThan(1_500_000); expect(made).toBeGreaterThan(need * 0.9); expect(made).toBeLessThan(need * 1.3 + 300_000);
  });
  it('reads the same while it still grows', () => {
    const k = new MeshKit(), seen: number[][] = []; for (let i = 0; i < 300; i++) { k.box(i, 0, 0, i + 0.8, 1, 1, 0); if (i % 50 === 0) seen.push([k.pos.length, k.pos[k.pos.length - 3]!, k.idx[k.idx.length - 1]!, k.which.length, k.nor.length, k.uv.length, k.wear.length]); }
    const one = k.vertexCount / 300; expect(seen.map((s) => s[0])).toEqual([0, 50, 100, 150, 200, 250].map((i) => (i + 1) * one * 3)); expect(seen.map((s) => Math.floor(s[1]! + 0.3))).toEqual([0, 50, 100, 150, 200, 250].map((i) => i + (seen[0]![1]! > 0.5 ? 1 : 0))); expect(k.pos).toBe(k.pos);
    const last = new MeshKit(); last.box(299, 0, 0, 299.8, 1, 1, 0); expect([...k.pos.slice(-one * 3)]).toEqual([...last.pos]); expect([...k.idx.slice(-last.idx.length)]).toEqual([...last.idx].map((i) => i + 299 * one));
  });
  it.each(MAP_IDS)('holds %s before it has been drawn', (id) => { const was = used(), m = freshMap(id), n = (used() - was) / MB; expect(m.details.length).toBeGreaterThan(3); expect(n).toBeLessThan(75); });

  it('does not hold what the graphics card has got already', () => {
    const m = freshMap('tortbaq'), layer = (): number => 0, all = [kitGeometry(m.details[0]!.kit, layer), kitGeometry(m.details[1]!.kit, layer, null), faceGeometry(m.faces, layer, 1, 0, () => 0, wallsOf(m))];
    for (const g of all) { const n = g.index!.count, k = g.getAttribute('position').count, l = [...Object.values(g.attributes), g.index!] as THREE.BufferAttribute[]; expect(bytes(l)).toBeGreaterThan(10_000); expect(bytes(upload(g))).toBe(0); expect([g.index!.count, g.getAttribute('position').count]).toEqual([n, k]); expect(g.boundingSphere!.radius).toBeGreaterThan(10); }
  });
  it('holds neither the walls nor the trim nor the light of a town that has been drawn', () => {
    const id = 'tortbaq', m = freshMap(id), b = unpackBaked(packed(id)), p = painter(), hash = mapHash(m); expect(b.hash).toBe(hash); expect(b.lmE.length).toBeGreaterThan(100_000);
    const w = new WorldView(m, b, p.mats, () => 0); expect(w.baked).toBe(b); expect([m.faces.length, m.details.length]).toEqual([0, 0]); let corners = 0, unsized = 0; w.group.traverse((o) => { if (o instanceof THREE.Mesh) { corners += o.geometry.getAttribute('position').count; upload(o.geometry); /* three.js sorts by it, and could not find it out any more */ if (!((o.geometry.boundingSphere?.radius ?? 0) > 0)) unsized++; } }); expect(corners).toBeGreaterThan(100_000); expect(unsized).toBe(0);
    for (const t of p.lightmaps) { const { width, height } = t!.image; expect(width * height).toBeGreaterThan(100_000); (t!.onUpdate as unknown as (t: unknown) => void)(t); expect(t!.image).toEqual({ data: null, width, height }); }
    expect([b.lmE, b.lmD, b.vertE, b.vertEnv].map((a) => a.length)).toEqual([0, 0, 0, 0]);
  });
  it('gives memory back at once, but never what somebody else still looks at', () => {
    const a = new Float32Array(5000).fill(1), b = new Uint8Array(6000).fill(2), part = b.subarray(10, 20); drop(a); drop(part); expect(a.length).toBe(0); expect([part.length, b.length, b[5999]]).toEqual([10, 6000, 2]); drop(b); expect([part.length, b.length]).toEqual([0, 0]); drop(b);
    const g = kitGeometry(freshMap('tortbaq').details[0]!.kit, () => 0), was = Object.values(g.attributes).map((x) => x.array); expect(was.every((x) => x.length > 0)).toBe(true); upload(g); expect(was.map((x) => x.length)).toEqual(was.map(() => 0));
  });
  it('needs the file of a town only while it is unpacked', () => {
    const file = packed('tortbaq'), copy = file.slice(), a = unpackBaked(file), b = unpackBaked(copy); drop(file); expect(file.length).toBe(0); expect(a.vertE.length).toBeGreaterThan(100_000); const flat = (m: BakedMap): unknown[] => [m.lmE, m.lmD, m.vertE, m.vertEnv, m.faceEnv, m.propEnv, m.props, m.envs, m.probes.sh, m.probes.valid, m.cells?.row, m.cells?.bits, m.radar.upper, m.radar.lower]; expect(flat(a)).toEqual(flat(b)); expect(flat(a).filter((x) => (x as Uint8Array | null)?.length === 0)).toEqual([]);
  });
  it('makes the next part of a town only when the graphics card has the last one', () => {
    const m = freshMap('tortbaq'), kits = m.details.map((d) => d.kit), b = unpackBaked(packed('tortbaq')), left: number[] = []; let faces = 0; expect(kits.length).toBeGreaterThan(5);
    new WorldView(m, b, painter().mats, () => 0, (mesh) => { const n = kits.filter((k) => k.vertexCount).length; if (n === kits.length && mesh.geometry.hasAttribute('aLm')) faces++; left.push(n); expect(bytes(upload(mesh.geometry))).toBeLessThan(1000 * 4); });
    expect(faces).toBeGreaterThan(3); expect(left.slice(faces, faces + kits.length)).toEqual(kits.map((_, i) => kits.length - i)); expect(left.length).toBeGreaterThan(faces + kits.length + 10); expect(kits.map((k) => k.vertexCount + k.pos.length + k.nor.length + k.idx.length)).toEqual(kits.map(() => 0)); expect(b.vertE.length).toBe(0);
  });
  it('does not keep the models of all weapons', () => { const ids = Object.keys(WEAPON_MODELS), first = weaponModel(ids[0]!); expect(weaponModel(ids[0]!)).toBe(first); const was = used(); for (const lod of [0, 1]) for (const id of ids) expect(weaponModel(id, lod).parts.size).toBeGreaterThan(0); expect((used() - was) / MB).toBeLessThan(5); const last = ids.at(-1)!; expect(weaponModel(last, 1)).toBe(weaponModel(last, 1)); });
  it('ends every recording where nobody can hear it any more, without a click', () => {
    const long: string[] = [], hard: string[] = []; let all = 0; const look = (k: string, m: Made): void => { const w = Array.isArray(m) ? m : [m]; let top = 0, last = 0; for (const c of w) for (const x of c) top = Math.max(top, Math.abs(x)); for (const c of w) { all += c.length * 4; c.forEach((x, i) => { if (Math.abs(x) > top / 1000) last = Math.max(last, i); }); if (Math.abs(c.at(-1)!) > top / 500) hard.push(k); } expect(new Set(w.map((c) => c.length)).size).toBe(1); if (w[0]!.length - last > 0.012 * RATE) long.push(`${k} ${((w[0]!.length - last) / RATE).toFixed(3)} s`); };
    for (const k of new Set([...STARTERS(WEAPONS.map((w) => w.id)).filter((k) => !k.startsWith('air:')), ...ROOMS.map((r) => `room:${r}`)])) for (let i = 0; i < variants(k); i++) look(k, make(k, i)); expect(long).toEqual([]); expect(hard).toEqual([]); expect(all / MB).toBeLessThan(45);
  });
  it('gives the shadows no colours, which nobody sees', () => { expect(depthTarget(64).texture.format).toBe(THREE.RedFormat); });
  it('gives the next picture a whole town again', () => { const whole = (m: MapData): number[] => [m.faces.length, m.details.length, mapHash(m)], a = freshMap('tortbaq'), was = whole(a); new WorldView(a, null, painter().mats, () => 0); expect(whole(a)).not.toEqual(was); expect(whole(freshMap('tortbaq'))).toEqual(was); });
});
