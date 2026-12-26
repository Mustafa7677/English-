/**
 * Everything the bake tool precomputes for a level, and its compact file format.
 * Light is stored as 12-bit log brightness plus two chroma bytes; every plane is predicted from its
 * neighbours before compression, which is what keeps a level at a few megabytes.
 */
import type { NavFile } from '../Bots/navmesh.ts';
import { drop } from '../Engine/memory.ts';
import type { MapData } from './types.ts';

export interface ProbeGrid { x0: number; y0: number; z0: number; step: number; stepZ: number; nx: number; ny: number; nz: number; /** 12 per probe: r(L0,x,y,z) g(..) b(..). */ sh: Float32Array; valid: Uint8Array }
export interface ViewCells { x0: number; y0: number; z0: number; step: number; stepZ: number; nx: number; ny: number; nz: number; /** Cell index -> row in bits, or -1. */ row: Int32Array; stride: number; bits: Uint8Array }
export interface RadarImage { x0: number; y0: number; /** HU per pixel. */ scale: number; size: number; /** RGBA, alpha 0 where nobody can stand. */ upper: Uint8Array; lower: Uint8Array | null }
interface BakedCommon {
  hash: number; lmW: number; lmH: number;
  /** Reflection capture used by each face, trim vertex and prop. */
  faceEnv: Uint8Array; vertEnv: Uint8Array; propEnv: Uint8Array;
  props: Float32Array; probes: ProbeGrid; envs: Float32Array; cells: ViewCells | null; chunkKeys: string[]; nav: NavFile; radar: RadarImage;
}
/** As produced by the tool: linear floats. */
export interface RawBake extends BakedCommon { lm: Float32Array; grad: Float32Array; ao: Float32Array; vert: Float32Array }
/** As used by the game: GPU-ready. */
export interface BakedMap extends BakedCommon { /** RGB9E5. */ lmE: Uint32Array; /** Light gradient xy, openness. */ lmD: Uint8Array; /** RGBE per trim vertex, in map.details order. */ vertE: Uint8Array }

/** Changes whenever geometry that light depends on changes. */
export function mapHash(m: MapData): number {
  let h = 2166136261; const f = new Float32Array(1), u = new Uint32Array(f.buffer), add = (x: number): void => { f[0] = x; h = Math.imul(h ^ u[0]!, 16777619); };
  for (const q of m.faces) for (const p of q.p) { add(p.x); add(p.y); add(p.z); }
  for (const p of m.props) { add(p.pos.x); add(p.pos.y); add(p.pos.z); add(p.yaw); }
  for (const d of m.details) add(d.kit.vertexCount * 3);
  add(m.meta.env.sunAz); add(m.meta.env.sunEl); add(m.meta.env.sunPower);
  return h >>> 0;
}

const med = (a: number, b: number, c: number): number => (c >= Math.max(a, b) ? Math.min(a, b) : c <= Math.min(a, b) ? Math.max(a, b) : a + b - c);
/** Residuals against the left, upper and upper-left neighbours; w = row length, 0 = one long row. */
function predict(v: ArrayLike<number>, w: number, mask: number): Uint16Array {
  const n = v.length, o = new Uint16Array(n), W = w || n + 1;
  for (let i = 0; i < n; i++) { const a = i % W ? v[i - 1]! : i >= W ? v[i - W]! : 0, b = i >= W ? v[i - W]! : a, c = i >= W && i % W ? v[i - W - 1]! : b; o[i] = (v[i]! - med(a, b, c)) & mask; }
  return o;
}
function restore(r: ArrayLike<number>, w: number, mask: number): Uint16Array {
  const n = r.length, o = new Uint16Array(n), W = w || n + 1;
  for (let i = 0; i < n; i++) { const a = i % W ? o[i - 1]! : i >= W ? o[i - W]! : 0, b = i >= W ? o[i - W]! : a, c = i >= W && i % W ? o[i - W - 1]! : b; o[i] = (r[i]! + med(a, b, c)) & mask; }
  return o;
}
const LOG0 = -12, LOGN = 20;
export function encodeColor(rgb: Float32Array, w: number): Uint8Array {
  const n = rgb.length / 3, Y = new Uint16Array(n), R = new Uint8Array(n), B = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const r = rgb[i * 3]!, g = rgb[i * 3 + 1]!, b = rgb[i * 3 + 2]!, s = r + g + b; Y[i] = s > 0 ? Math.max(0, Math.min(4095, Math.round(((Math.log2(s) - LOG0) / LOGN) * 4095))) : 0; R[i] = s > 0 ? Math.round((r / s) * 255) : 85; B[i] = s > 0 ? Math.round((b / s) * 255) : 85; }
  const y = predict(Y, w, 4095), r = predict(R, w, 255), b = predict(B, w, 255), o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const s = y[i]! > 2047 ? (4096 - y[i]!) * 2 - 1 : y[i]! * 2; o[i] = s & 255; o[n + i] = s >> 8; o[n * 2 + i] = r[i]!; o[n * 3 + i] = b[i]!; }
  return o;
}
/** Calls put(i, r, g, b) for every value. */
export function decodeColor(d: Uint8Array, w: number, put: (i: number, r: number, g: number, b: number) => void): void {
  const n = d.length / 4, y = new Uint16Array(n);
  for (let i = 0; i < n; i++) { const s = d[i]! | (d[n + i]! << 8); y[i] = s & 1 ? 4096 - ((s + 1) >> 1) : s >> 1; }
  const Y = restore(y, w, 4095), R = restore(d.subarray(n * 2, n * 3), w, 255), B = restore(d.subarray(n * 3), w, 255), lut = new Float32Array(4096);
  for (let i = 1; i < 4096; i++) lut[i] = Math.pow(2, (i / 4095) * LOGN + LOG0);
  for (let i = 0; i < n; i++) { const s = lut[Y[i]!]!, r = R[i]! / 255, b = B[i]! / 255; put(i, r * s, Math.max(0, 1 - r - b) * s, b * s); }
  for (const a of [y, Y, R, B]) drop(a);
}
const plane8 = (v: ArrayLike<number>, w: number): Uint8Array => Uint8Array.from(predict(v, w, 255)), unplane8 = (d: Uint8Array, w: number): Uint8Array => { const r = restore(d, w, 255), o = new Uint8Array(r); drop(r); return o; };
const GRAD = 1.6;
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** Packs three floats into the shared-exponent texture format. */
export function rgb9e5(r: number, g: number, b: number): number {
  const m = Math.max(r, g, b, 1e-9); f32[0] = Math.min(65000, m); let e = Math.max(-16, ((u32[0]! >> 23) & 255) - 127) + 16; let s = Math.pow(2, e - 24);
  if (Math.round(m / s) > 511) { e++; s *= 2; }
  return ((e << 27) | (Math.min(511, Math.round(b / s)) << 18) | (Math.min(511, Math.round(g / s)) << 9) | Math.min(511, Math.round(r / s))) >>> 0;
}
export function rgbe(r: number, g: number, b: number, out: Uint8Array, o: number): void {
  const m = Math.max(r, g, b);
  if (m < 1e-9) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; return; }
  const e = Math.max(-127, Math.ceil(Math.log2(m) + 1e-9)), s = 256 / Math.pow(2, e);
  out[o] = Math.min(255, r * s); out[o + 1] = Math.min(255, g * s); out[o + 2] = Math.min(255, b * s); out[o + 3] = e + 128;
}

type Section = { name: string; type: 'u8' | 'i32' | 'f32'; off: number; len: number };
const TYPES = { u8: Uint8Array, i32: Int32Array, f32: Float32Array } as const;
interface Head { hash: number; lmW: number; lmH: number; grid: Omit<ProbeGrid, 'sh' | 'valid'>; radar: Omit<RadarImage, 'upper' | 'lower'>; cells: Omit<ViewCells, 'row' | 'bits'> | null; chunkKeys: string[]; nav: NavFile; secs: Section[] }
const MAGIC = 0x51414d32;

export function packBaked(b: RawBake): Uint8Array {
  const secs: Section[] = [], parts: Uint8Array[] = []; let off = 0;
  const put = (name: string, a: Uint8Array | Int32Array | Float32Array): void => {
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    secs.push({ name, type: a instanceof Uint8Array ? 'u8' : a instanceof Int32Array ? 'i32' : 'f32', off, len: a.length }); parts.push(bytes); if (pad) parts.push(new Uint8Array(pad)); off += bytes.length + pad;
  };
  const W = b.lmW, n = W * b.lmH, g8 = (k: number): Uint8Array => Uint8Array.from({ length: n }, (_, i) => Math.max(0, Math.min(255, Math.round((b.grad[i * 2 + k]! / GRAD) * 127.5 + 127.5))));
  put('lm', encodeColor(b.lm, W)); put('gx', plane8(g8(0), W)); put('gy', plane8(g8(1), W)); put('ao', plane8(Uint8Array.from(b.ao, (x) => Math.round(Math.max(0, Math.min(1, x)) * 255)), W));
  put('vert', encodeColor(b.vert, 0)); put('vertEnv', b.vertEnv); put('faceEnv', b.faceEnv); put('propEnv', b.propEnv); put('props', b.props); put('envs', b.envs);
  const P = b.probes.sh.length / 12, base = new Float32Array(P * 3), dir = new Uint8Array(P * 9);
  for (let i = 0; i < P; i++) for (let c = 0; c < 3; c++) { const l = (base[i * 3 + c] = b.probes.sh[i * 12 + c * 4]!); for (let a = 0; a < 3; a++) dir[P * (c * 3 + a) + i] = Math.max(0, Math.min(255, Math.round((b.probes.sh[i * 12 + c * 4 + 1 + a]! / Math.max(l, 1e-6)) * 63.75 + 127.5))); }
  put('probe', encodeColor(base, 0)); put('probeDir', plane8(dir, 0)); put('probeOk', b.probes.valid);
  const S = b.radar.size, rad = (im: Uint8Array): Uint8Array => { const o = new Uint8Array(S * S * 4); for (let c = 0; c < 4; c++) o.set(plane8(Uint8Array.from({ length: S * S }, (_, i) => im[i * 4 + c]!), S), c * S * S); return o; };
  put('radar', rad(b.radar.upper)); if (b.radar.lower) put('radarLow', rad(b.radar.lower));
  if (b.cells) { put('cellRow', b.cells.row); put('cellBits', b.cells.bits); }
  const { sh: _s, valid: _v, ...grid } = b.probes, { upper: _u, lower: _l, ...radar } = b.radar, cells = b.cells ? (({ row: _r, bits: _b, ...c }) => c)(b.cells) : null;
  const head = new TextEncoder().encode(JSON.stringify({ hash: b.hash, lmW: b.lmW, lmH: b.lmH, grid, radar, cells, chunkKeys: b.chunkKeys, nav: b.nav, secs } satisfies Head)), hp = head.length + ((4 - (head.length % 4)) % 4), out = new Uint8Array(8 + hp + off), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, hp, true); out.fill(32, 8, 8 + hp); out.set(head, 8);
  let p = 8 + hp; for (const x of parts) { out.set(x, p); p += x.length; }
  return out;
}

/** The same file with other ways in it. */
export function withNav(data: Uint8Array, change: (head: { hash: number; nav: NavFile }) => NavFile): Uint8Array {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength); if (data.length < 8 || dv.getUint32(0, true) !== MAGIC) throw new Error('Not a baked map file'); const hp = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + hp))) as Head, head = new TextEncoder().encode(JSON.stringify({ ...h, nav: change(h) })), n = head.length + ((4 - (head.length % 4)) % 4), rest = data.subarray(8 + hp), out = new Uint8Array(8 + n + rest.length), o = new DataView(out.buffer);
  o.setUint32(0, MAGIC, true); o.setUint32(4, n, true); out.fill(32, 8, 8 + n); out.set(head, 8); out.set(rest, 8 + n); return out;
}

export function unpackBaked(data: Uint8Array): BakedMap {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 8 || dv.getUint32(0, true) !== MAGIC) throw new Error('Not a baked map file');
  const hp = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + hp))) as Head, base = 8 + hp;
  const has = (name: string): boolean => h.secs.some((q) => q.name === name);
  const get = <T extends Uint8Array | Int32Array | Float32Array>(name: string): T => {
    const s = h.secs.find((q) => q.name === name); if (!s) throw new Error(`Baked map lacks "${name}"`);
    const C = TYPES[s.type], bytes = data.slice(base + s.off, base + s.off + s.len * C.BYTES_PER_ELEMENT); return new C(bytes.buffer, 0, s.len) as unknown as T;
  };
  /** What is only read here, in its place in the file. */
  const look = (name: string): Uint8Array => { const s = h.secs.find((q) => q.name === name); if (!s) throw new Error(`Baked map lacks "${name}"`); return data.subarray(base + s.off, base + s.off + s.len); };
  const W = h.lmW, n = W * h.lmH, lmE = new Uint32Array(n), lmD = new Uint8Array(n * 4);
  decodeColor(look('lm'), W, (i, r, g, b) => { lmE[i] = rgb9e5(r, g, b); });
  (['gx', 'gy', 'ao'] as const).forEach((k, c) => { const p = unplane8(look(k), W); for (let i = 0; i < n; i++) lmD[i * 4 + c] = p[i]!; drop(p); });
  const vb = look('vert'), vertE = new Uint8Array(vb.length); decodeColor(vb, 0, (i, r, g, b) => rgbe(r, g, b, vertE, i * 4));
  const pb = look('probe'), P = pb.length / 4, sh = new Float32Array(P * 12), dir = unplane8(look('probeDir'), 0);
  decodeColor(pb, 0, (i, r, g, b) => { [r, g, b].forEach((l, c) => { sh[i * 12 + c * 4] = l; for (let a = 0; a < 3; a++) sh[i * 12 + c * 4 + 1 + a] = ((dir[P * (c * 3 + a) + i]! - 127.5) / 63.75) * l; }); });
  const S = h.radar.size, rad = (name: string): Uint8Array => { const d = look(name), o = new Uint8Array(S * S * 4); for (let c = 0; c < 4; c++) { const p = unplane8(d.subarray(c * S * S, (c + 1) * S * S), S); for (let i = 0; i < S * S; i++) o[i * 4 + c] = p[i]!; } return o; };
  return {
    hash: h.hash, lmW: W, lmH: h.lmH, lmE, lmD, vertE, vertEnv: get('vertEnv'), faceEnv: get('faceEnv'), propEnv: get('propEnv'), props: get('props'), envs: get('envs'),
    probes: { ...h.grid, sh, valid: get('probeOk') }, cells: h.cells ? { ...h.cells, row: get('cellRow'), bits: get('cellBits') } : null, chunkKeys: h.chunkKeys, nav: h.nav,
    radar: { ...h.radar, upper: rad('radar'), lower: has('radarLow') ? rad('radarLow') : null },
  };
}
/** Decodes the gradient planes the way the shader does; used by tests. */
export const gradFromByte = (b: number): number => ((b - 127.5) / 127.5) * GRAD;

/** Irradiance coefficients at a point, blended between the valid probes around it that `sees` accepts. */
export function sampleProbes(g: ProbeGrid, x: number, y: number, z: number, out: Float32Array, sees?: (x: number, y: number, z: number) => boolean): Float32Array {
  const fx = (x - g.x0) / g.step, fy = (y - g.y0) / g.step, fz = (z - g.z0) / g.stepZ;
  const ix = Math.max(0, Math.min(g.nx - 2, Math.floor(fx))), iy = Math.max(0, Math.min(g.ny - 2, Math.floor(fy))), iz = Math.max(0, Math.min(g.nz - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - ix)), ty = Math.max(0, Math.min(1, fy - iy)), tz = Math.max(0, Math.min(1, fz - iz));
  for (let pass = 0; pass < 2; pass++) {
    out.fill(0); let sum = 0;
    for (let k = 0; k < 8; k++) {
      const a = k & 1, b = (k >> 1) & 1, c = k >> 2, i = (iz + c) * g.nx * g.ny + (iy + b) * g.nx + ix + a;
      if (!g.valid[i] || (pass === 0 && sees && !sees(g.x0 + (ix + a) * g.step, g.y0 + (iy + b) * g.step, g.z0 + (iz + c) * g.stepZ))) continue;
      const w = (a ? tx : 1 - tx) * (b ? ty : 1 - ty) * (c ? tz : 1 - tz) + 1e-4;
      for (let q = 0; q < 12; q++) out[q]! += g.sh[i * 12 + q]! * w;
      sum += w;
    }
    if (sum > 0) { for (let q = 0; q < 12; q++) out[q]! /= sum; return out; }
  }
  out[0] = 0.9; out[4] = 0.85; out[8] = 0.78;
  return out;
}
