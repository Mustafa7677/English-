/** Container for everything the bake tool precomputes for a map, and its compact file format. */
import type { NavFile } from '../Bots/navmesh.ts';

export interface ProbeGrid { x0: number; y0: number; z0: number; step: number; stepZ: number; nx: number; ny: number; nz: number; /** 12 per probe: r(L0,x,y,z) g(..) b(..). */ sh: Float32Array; valid: Uint8Array }
export interface ViewCells { x0: number; y0: number; z0: number; step: number; stepZ: number; nx: number; ny: number; nz: number; /** Cell index -> row in bits, or -1. */ row: Int32Array; stride: number; bits: Uint8Array }
export interface BakedMap {
  hash: number;
  lmW: number; lmH: number; lmE: Uint32Array; lmD: Uint8Array;
  /** Trim vertex light per chunk, RGBE. */
  detail: Record<string, Uint8Array>;
  /** 12 coefficients per prop. */
  props: Float32Array;
  probes: ProbeGrid;
  /** Reflection capture points, xyz. */
  envs: Float32Array;
  cells: ViewCells | null;
  /** Names of the visibility columns: chunk keys. */
  chunkKeys: string[];
  nav: NavFile;
  radar: { x0: number; y0: number; scale: number; w: number; h: number; pixels: Uint8Array };
}

type Section = { name: string; type: 'u8' | 'i32' | 'u32' | 'f32'; off: number; len: number };
const TYPES = { u8: Uint8Array, i32: Int32Array, u32: Uint32Array, f32: Float32Array } as const;

export function packBaked(b: BakedMap): Uint8Array {
  const secs: Section[] = [], parts: Uint8Array[] = [];
  let off = 0;
  const put = (name: string, a: Uint8Array | Int32Array | Uint32Array | Float32Array): void => {
    const type = a instanceof Uint8Array ? 'u8' : a instanceof Int32Array ? 'i32' : a instanceof Uint32Array ? 'u32' : 'f32';
    const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (bytes.length % 4)) % 4;
    secs.push({ name, type, off, len: a.length }); parts.push(bytes); if (pad) parts.push(new Uint8Array(pad)); off += bytes.length + pad;
  };
  put('lmE', b.lmE); put('lmD', b.lmD); put('props', b.props); put('probeSh', b.probes.sh); put('probeOk', b.probes.valid); put('envs', b.envs); put('radar', b.radar.pixels);
  for (const [k, a] of Object.entries(b.detail)) put(`detail:${k}`, a);
  if (b.cells) { put('cellRow', b.cells.row); put('cellBits', b.cells.bits); }
  const { sh: _s, valid: _v, ...grid } = b.probes, { pixels: _p, ...radar } = b.radar;
  const cells = b.cells ? (({ row: _r, bits: _b, ...c }) => c)(b.cells) : null;
  const head = new TextEncoder().encode(JSON.stringify({ hash: b.hash, lmW: b.lmW, lmH: b.lmH, grid, radar, cells, chunkKeys: b.chunkKeys, nav: b.nav, secs }));
  const hp = head.length + ((4 - (head.length % 4)) % 4), out = new Uint8Array(8 + hp + off);
  new DataView(out.buffer).setUint32(0, 0x51414d31, true); new DataView(out.buffer).setUint32(4, hp, true);
  out.fill(32, 8, 8 + hp); out.set(head, 8);
  let p = 8 + hp; for (const x of parts) { out.set(x, p); p += x.length; }
  return out;
}

export function unpackBaked(data: Uint8Array): BakedMap {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (dv.getUint32(0, true) !== 0x51414d31) throw new Error('Not a baked map file');
  const hp = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(data.subarray(8, 8 + hp))) as { hash: number; lmW: number; lmH: number; grid: Omit<ProbeGrid, 'sh' | 'valid'>; radar: Omit<BakedMap['radar'], 'pixels'>; cells: Omit<ViewCells, 'row' | 'bits'> | null; chunkKeys: string[]; nav: NavFile; secs: Section[] };
  const base = 8 + hp;
  const get = <T>(name: string): T => {
    const s = h.secs.find((q) => q.name === name);
    if (!s) throw new Error(`Baked map lacks "${name}"`);
    const Ctor = TYPES[s.type], bytes = data.slice(base + s.off, base + s.off + s.len * Ctor.BYTES_PER_ELEMENT);
    return new Ctor(bytes.buffer, 0, s.len) as unknown as T;
  };
  const detail: Record<string, Uint8Array> = {};
  for (const s of h.secs) if (s.name.startsWith('detail:')) detail[s.name.slice(7)] = get<Uint8Array>(s.name);
  return {
    hash: h.hash, lmW: h.lmW, lmH: h.lmH, lmE: get('lmE'), lmD: get('lmD'), detail, props: get('props'),
    probes: { ...h.grid, sh: get('probeSh'), valid: get('probeOk') }, envs: get('envs'),
    cells: h.cells ? { ...h.cells, row: get('cellRow'), bits: get('cellBits') } : null, chunkKeys: h.chunkKeys, nav: h.nav,
    radar: { ...h.radar, pixels: get('radar') },
  };
}

/** Irradiance coefficients at a point, blended between the valid probes around it. */
export function sampleProbes(g: ProbeGrid, x: number, y: number, z: number, out: Float32Array): Float32Array {
  const fx = (x - g.x0) / g.step, fy = (y - g.y0) / g.step, fz = (z - g.z0) / g.stepZ;
  const ix = Math.max(0, Math.min(g.nx - 2, Math.floor(fx))), iy = Math.max(0, Math.min(g.ny - 2, Math.floor(fy))), iz = Math.max(0, Math.min(g.nz - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - ix)), ty = Math.max(0, Math.min(1, fy - iy)), tz = Math.max(0, Math.min(1, fz - iz));
  out.fill(0);
  let sum = 0;
  for (let k = 0; k < 8; k++) {
    const a = k & 1, b = (k >> 1) & 1, c = k >> 2, i = (iz + c) * g.nx * g.ny + (iy + b) * g.nx + ix + a;
    if (!g.valid[i]) continue;
    const w = (a ? tx : 1 - tx) * (b ? ty : 1 - ty) * (c ? tz : 1 - tz) + 1e-5;
    for (let q = 0; q < 12; q++) out[q]! += g.sh[i * 12 + q]! * w;
    sum += w;
  }
  if (sum > 0) for (let q = 0; q < 12; q++) out[q]! /= sum;
  else { out[0] = 0.9; out[4] = 0.85; out[8] = 0.78; }
  return out;
}
