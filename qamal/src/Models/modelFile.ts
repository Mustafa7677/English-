/** Compact container for sculpted models: a JSON head followed by raw arrays. Files are gzipped on disk. */
const MAGIC = 0x4d51414d; // "MAQM"
type Arr = Float32Array | Int16Array | Uint16Array | Uint8Array | Int8Array | Uint32Array;
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array } as const;
type TypeName = keyof typeof TYPES;
export interface ModelFile { meta: Record<string, unknown>; arrays: Record<string, Arr> }

export function packModel(m: ModelFile): Uint8Array {
  const list: { name: string; type: TypeName; off: number; len: number }[] = [], parts: Uint8Array[] = []; let off = 0;
  for (const [name, a] of Object.entries(m.arrays)) {
    const type = (Object.keys(TYPES) as TypeName[]).find((t) => a instanceof TYPES[t])!, bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    list.push({ name, type, off, len: a.length }); parts.push(bytes, new Uint8Array(pad)); off += bytes.length + pad;
  }
  const head = new TextEncoder().encode(JSON.stringify({ meta: m.meta, list })), hp = head.length + ((4 - (head.length % 4)) % 4), out = new Uint8Array(8 + hp + off), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, hp, true); out.fill(32, 8, 8 + hp); out.set(head, 8); let p = 8 + hp; for (const x of parts) { out.set(x, p); p += x.length; }
  return out;
}
/** Every array is a copy of its own, also of what Node reads, whose slices are only views. */
export function unpackModel(data: Uint8Array): ModelFile {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength); if (data.length < 8 || dv.getUint32(0, true) !== MAGIC) throw new Error('Not a model file');
  const hp = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + hp))) as { meta: Record<string, unknown>; list: { name: string; type: TypeName; off: number; len: number }[] }, arrays: Record<string, Arr> = {};
  for (const s of h.list) { const C = TYPES[s.type], b = new Uint8Array(data.subarray(8 + hp + s.off, 8 + hp + s.off + s.len * C.BYTES_PER_ELEMENT)); arrays[s.name] = new C(b.buffer, 0, s.len) as Arr; }
  return { meta: h.meta, arrays };
}

/** Skinned vertex streams as they go to the GPU. Material layers are stored as names and resolved on load. */
export interface SkinMeshData { pos: Float32Array; nor: Int8Array; uv: Float32Array; tm: Uint8Array; bone: Uint8Array; weight: Uint8Array; idx: Uint16Array | Uint32Array; mats: string[] }
export class SkinBuilder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; tm: number[] = []; bone: number[] = []; weight: number[] = []; idx: number[] = []; mats: string[] = [];
  /** Adds one sculpted piece. `uvOf` maps a rest position and normal to texture space in HU. */
  add(m: { pos: number[]; nor: number[]; idx: number[] }, mat: string, tint: readonly [number, number, number] | ((x: number, y: number, z: number) => readonly [number, number, number]), wear: number | ((x: number, y: number, z: number, nx: number, ny: number, nz: number) => number), weights: (x: number, y: number, z: number) => [number, number][], uvOf: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number]): void {
    const base = this.pos.length / 3; let mi = this.mats.indexOf(mat); if (mi < 0) mi = this.mats.push(mat) - 1; const q = (x: number): number => Math.max(-127, Math.min(127, Math.round(x * 127))), u8 = (x: number): number => Math.max(0, Math.min(255, Math.round(x)));
    for (let i = 0; i < m.pos.length; i += 3) {
      const x = m.pos[i]!, y = m.pos[i + 1]!, z = m.pos[i + 2]!, nx = m.nor[i]!, ny = m.nor[i + 1]!, nz = m.nor[i + 2]!, t = typeof tint === 'function' ? tint(x, y, z) : tint;
      this.pos.push(x, y, z); this.nor.push(q(nx), q(ny), q(nz), q(typeof wear === 'function' ? wear(x, y, z, nx, ny, nz) : wear)); this.uv.push(...uvOf(x, y, z, nx, ny, nz)); this.tm.push(u8(t[0] * 102), u8(t[1] * 102), u8(t[2] * 102), mi);
      const w = weights(x, y, z).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0) || 1; let left = 255;
      for (let k = 0; k < 4; k++) { const v = w[k]; if (!v) { this.bone.push(0); this.weight.push(0); continue; } const b = k === w.length - 1 ? left : Math.min(left, Math.round((v[1] / s) * 255)); left -= b; this.bone.push(v[0]); this.weight.push(b); }
    }
    for (const i of m.idx) this.idx.push(base + i);
  }
  data(): SkinMeshData { return { pos: new Float32Array(this.pos), nor: Int8Array.from(this.nor), uv: new Float32Array(this.uv), tm: Uint8Array.from(this.tm), bone: Uint8Array.from(this.bone), weight: Uint8Array.from(this.weight), idx: this.pos.length / 3 > 65535 ? Uint32Array.from(this.idx) : Uint16Array.from(this.idx), mats: this.mats }; }
}
/** Positions are stored as 16-bit steps of the bounding box. */
export function skinToFile(d: SkinMeshData, prefix = ''): { meta: Record<string, unknown>; arrays: Record<string, Arr> } {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; d.pos.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3]!, v); hi[i % 3] = Math.max(hi[i % 3]!, v); });
  const p = new Uint16Array(d.pos.length), uv = new Int16Array(d.uv.length); d.pos.forEach((v, i) => { p[i] = Math.round(((v - lo[i % 3]!) / Math.max(1e-6, hi[i % 3]! - lo[i % 3]!)) * 65535); }); d.uv.forEach((v, i) => { uv[i] = Math.max(-32768, Math.min(32767, Math.round(v * 256))); });
  return { meta: { lo, hi, mats: d.mats }, arrays: { [`${prefix}pos`]: p, [`${prefix}nor`]: d.nor, [`${prefix}uv`]: uv, [`${prefix}tm`]: d.tm, [`${prefix}bone`]: d.bone, [`${prefix}weight`]: d.weight, [`${prefix}idx`]: d.idx } };
}
export function skinFromFile(meta: { lo: number[]; hi: number[]; mats: string[] }, a: Record<string, Arr>, prefix = ''): SkinMeshData {
  const p = a[`${prefix}pos`] as Uint16Array, q = a[`${prefix}uv`] as Int16Array, pos = new Float32Array(p.length), uv = new Float32Array(q.length); for (let i = 0; i < p.length; i++) pos[i] = meta.lo[i % 3]! + (p[i]! / 65535) * (meta.hi[i % 3]! - meta.lo[i % 3]!); for (let i = 0; i < q.length; i++) uv[i] = q[i]! / 256;
  return { pos, uv, nor: a[`${prefix}nor`] as Int8Array, tm: a[`${prefix}tm`] as Uint8Array, bone: a[`${prefix}bone`] as Uint8Array, weight: a[`${prefix}weight`] as Uint8Array, idx: a[`${prefix}idx`] as Uint16Array, mats: meta.mats };
}
