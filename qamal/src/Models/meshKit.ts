/**
 * Hard-surface modelling kit. Everything solid in the game that is not an organic sculpt — weapons,
 * props, architectural trim — is built from these primitives, with real bevels so edges catch light.
 * Pure data, no renderer types, so the light baker and tests can use it from Node.
 */
import { drop } from '../Engine/memory.ts';
import { cross, dot, norm, sub, v3, type V3 } from '../Physics/vec.ts';

export type RGB = readonly [number, number, number];
export interface Paint { mat: string; tint?: RGB; /** Texture scale multiplier. */ uv?: number }
export type P2 = readonly [number, number];

/** Row-major 3x4 affine transform. */
export type Mat = Float64Array;
export const matIdentity = (): Mat => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);
export function matMul(a: Mat, b: Mat): Mat {
  const o = new Float64Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    o[r * 4 + c] = a[r * 4]! * b[c]! + a[r * 4 + 1]! * b[4 + c]! + a[r * 4 + 2]! * b[8 + c]! + (c === 3 ? a[r * 4 + 3]! : 0);
  }
  return o;
}
export const matTranslate = (x: number, y: number, z: number): Mat => new Float64Array([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
export const matScale = (x: number, y = x, z = x): Mat => new Float64Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]);
export function matRotate(axis: 'x' | 'y' | 'z', deg: number): Mat {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  if (axis === 'x') return new Float64Array([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]);
  if (axis === 'y') return new Float64Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]);
  return new Float64Array([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]);
}
export const matPoint = (m: Mat, p: V3): V3 => v3(
  m[0]! * p.x + m[1]! * p.y + m[2]! * p.z + m[3]!, m[4]! * p.x + m[5]! * p.y + m[6]! * p.z + m[7]!, m[8]! * p.x + m[9]! * p.y + m[10]! * p.z + m[11]!,
);
const matDir = (m: Mat, p: V3): V3 => {
  // Inverse-transpose is unnecessary for the rotations and mild scales used here; renormalise instead.
  const sx = Math.hypot(m[0]!, m[4]!, m[8]!) || 1, sy = Math.hypot(m[1]!, m[5]!, m[9]!) || 1, sz = Math.hypot(m[2]!, m[6]!, m[10]!) || 1;
  const x = p.x / (sx * sx), y = p.y / (sy * sy), z = p.z / (sz * sz);
  return norm(v3(m[0]! * x + m[1]! * y + m[2]! * z, m[4]! * x + m[5]! * y + m[6]! * z, m[8]! * x + m[9]! * y + m[10]! * z));
};

/** Numbers in the first block of a row, and in the largest. */
const LEAST = 96, BLOCK = 16384;
/** Numbers one after another, four bytes each. A plain list takes eight: a town has 800 000 corners, and a phone closes a page that wants too much. They stand in blocks, so nothing is thrown away while the row grows. */
class Row<A extends Float32Array | Uint32Array> {
  private make: (n: number) => A; private full: A[] = []; /** The first of them was shown to somebody. */ private shown = false; /** Numbers in the full blocks. */ private before = 0; private open: A; private k = 0;
  constructor(make: (n: number) => A) { this.make = make; this.open = make(0); }
  get n(): number { return this.before + this.k; }
  /** All of them until now in one piece, which is not touched any more when others are added. */
  get all(): A {
    if (this.shown && this.full.length === 1 && !this.k) return this.full[0]!; const o = this.make(this.n); let at = 0; for (const b of [...this.full, this.open.subarray(0, this.k)]) { o.set(b as never, at); at += b.length; }
    const l = [...this.full, this.open]; this.before = o.length; this.full = [o]; this.open = this.make(0); this.k = 0; if (this.shown) l.shift(); for (const b of l) drop(b); this.shown = true; return o;
  }
  free(): void { for (const b of [...this.full, this.open]) drop(b); this.full = []; this.before = 0; this.open = this.make(0); this.k = 0; this.shown = false; }
  at(i: number): number { if (i >= this.before) return this.open[i - this.before]!; let b = this.full.length - 1, from = this.before - this.full[b]!.length; while (i < from) from -= this.full[--b]!.length; return this.full[b]![i - from]!; }
  add(x: number): void { if (this.k === this.open.length) this.next(); this.open[this.k++] = x; }
  add2(x: number, y: number): void { this.add(x); this.add(y); }
  add3(x: number, y: number, z: number): void { this.add(x); this.add(y); this.add(z); }
  private next(): void { const l = this.open.length; if (l) { this.full.push(this.open); this.before += l; } this.open = this.make(Math.min(BLOCK, Math.max(LEAST, l * 2))); this.k = 0; }
}
const real = (): Row<Float32Array> => new Row((n) => new Float32Array(n)), whole = (): Row<Uint32Array> => new Row((n) => new Uint32Array(n));
/** What a corner is painted with. */
export interface Coat { readonly mat: string; readonly tint: RGB }

export class MeshKit {
  private p = real(); private q = real(); private t = real(); private w = real(); private c = whole(); private i = whole();
  /** All different coats; `which` says for every corner the one that it has. */
  readonly coats: Coat[] = []; private known = new Map<string, number>(); /** Number of the coat that corners get now, -1 = not looked for yet. */ private coat = -1; private brush: Paint = { mat: 'metalpaint' };
  private stack: Mat[] = [matIdentity()];
  private flip = false;
  /** Texture axes forced by box() so timber grain follows the length of the board. */
  private axes: { u: V3; v: V3; du: number; dv: number } | null = null;

  get pos(): Float32Array { return this.p.all; }
  get nor(): Float32Array { return this.q.all; }
  /** Texture coordinates in HU; divided by the material's tile size when uploaded. */
  get uv(): Float32Array { return this.t.all; }
  /** Edge wear 0..1: 1 on bevels, where paint rubs off first. */
  get wear(): Float32Array { return this.w.all; }
  get which(): Uint32Array { return this.c.all; }
  /** Throws all of it away at once. Nobody may look at its arrays any more. */
  free(): void { for (const r of [this.p, this.q, this.t, this.w, this.c, this.i]) r.free(); }
  get idx(): Uint32Array { return this.i.all; }
  get vertexCount(): number { return this.w.n; }
  get m(): Mat { return this.stack[this.stack.length - 1]!; }
  get paint(): Paint { return this.brush; }
  set paint(p: Paint) { this.brush = p; this.coat = -1; }
  private coatOf(mat: string, r: number, g: number, b: number): number { const k = `${mat} ${r} ${g} ${b}`; let i = this.known.get(k); if (i === undefined) { i = this.coats.push({ mat, tint: [r, g, b] }) - 1; this.known.set(k, i); } return i; }
  /** One corner as it is, in the coat of now. */
  private put(p: V3, n: V3, u: number, v: number, wear: number): number {
    if (this.coat < 0) { const { mat, tint: [r, g, b] = [1, 1, 1] } = this.brush; this.coat = this.coatOf(mat, r, g, b); }
    this.p.add3(p.x, p.y, p.z); this.q.add3(n.x, n.y, n.z); this.t.add2(u, v); this.c.add(this.coat); this.w.add(wear); return this.w.n - 1;
  }

  with(p: Paint, fn: () => void): this { const old = this.paint; this.paint = p; fn(); this.paint = old; return this; }
  push(m: Mat, fn: () => void): this {
    const oldFlip = this.flip;
    this.stack.push(matMul(this.m, m));
    const t = this.m;
    const det = t[0]! * (t[5]! * t[10]! - t[6]! * t[9]!) - t[1]! * (t[4]! * t[10]! - t[6]! * t[8]!) + t[2]! * (t[4]! * t[9]! - t[5]! * t[8]!);
    this.flip = det < 0;
    fn();
    this.stack.pop(); this.flip = oldFlip;
    return this;
  }
  at(x: number, y: number, z: number, fn: () => void): this { return this.push(matTranslate(x, y, z), fn); }
  rot(axis: 'x' | 'y' | 'z', deg: number, fn: () => void): this { return this.push(matRotate(axis, deg), fn); }
  mirrorX(fn: () => void): this { fn(); return this.push(matScale(-1, 1, 1), fn); }
  mirrorY(fn: () => void): this { fn(); return this.push(matScale(1, -1, 1), fn); }

  vert(p: V3, n: V3, u: number, v: number, wear = 0): number {
    const s = this.brush.uv ?? 1; return this.put(matPoint(this.m, p), matDir(this.m, n), u * s, v * s, wear);
  }
  tri(a: number, b: number, c: number): void { if (this.flip) this.i.add3(a, c, b); else this.i.add3(a, b, c); }
  quadIdx(a: number, b: number, c: number, d: number): void { this.tri(a, b, c); this.tri(a, c, d); }

  private grain(n: V3): { u: V3; v: V3; du: number; dv: number } | null {
    const a = this.axes;
    if (!a || Math.abs(dot(a.v, n)) > 0.8) return null;
    return { u: cross(a.v, n), v: a.v, du: a.du, dv: a.dv };
  }

  /** Flat convex polygon, counter-clockwise from the front. UVs are planar in HU. */
  poly(pts: V3[], n?: V3, wear = 0): void {
    const nn = n ?? norm(cross(sub(pts[1]!, pts[0]!), sub(pts[pts.length - 1]!, pts[0]!)));
    const [ua, va] = planeAxes(nn), g = this.grain(nn);
    const ids = pts.map((p) => (g ? this.vert(p, nn, dot(p, g.u) + g.du, dot(p, g.v) + g.dv, wear) : this.vert(p, nn, dot(p, ua), dot(p, va), wear)));
    for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0]!, ids[i]!, ids[i + 1]!);
  }

  /** Quad with a separate normal per corner, for bevel strips. */
  smoothQuad(p: [V3, V3, V3, V3], n: [V3, V3, V3, V3], wear = 0): void {
    const nn = norm(v3(n[0].x + n[1].x + n[2].x + n[3].x, n[0].y + n[1].y + n[2].y + n[3].y, n[0].z + n[1].z + n[2].z + n[3].z));
    const [ua, va] = planeAxes(nn), g = this.grain(nn);
    const i = p.map((q, k) => (g ? this.vert(q, n[k]!, dot(q, g.u) + g.du, dot(q, g.v) + g.dv, wear) : this.vert(q, n[k]!, dot(q, ua), dot(q, va), wear)));
    this.quadIdx(i[0]!, i[1]!, i[2]!, i[3]!);
  }

  /** Box with chamfered, smooth-shaded edges. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, bevel = 0): this {
    if (this.paint.mat !== 'wood' && this.paint.mat !== 'beam') return this.solidBox(x0, y0, z0, x1, y1, z1, bevel);
    const w = Math.abs(x1 - x0), d = Math.abs(y1 - y0), h = Math.abs(z1 - z0), r = (k: number): number => { const q = Math.sin(x0 * 12.99 + y0 * 78.23 + z0 * 37.72 + k) * 43758.55; return (q - Math.floor(q)) * 64; };
    this.axes = { u: v3(1, 0, 0), v: h >= w && h >= d ? v3(0, 0, 1) : w >= d ? v3(1, 0, 0) : v3(0, 1, 0), du: r(1), dv: r(2) };
    this.solidBox(x0, y0, z0, x1, y1, z1, bevel);
    this.axes = null;
    return this;
  }
  private solidBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, bevel: number): this {
    if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0]; if (z1 < z0) [z0, z1] = [z1, z0];
    const b = Math.min(bevel, (x1 - x0) * 0.49, (y1 - y0) * 0.49, (z1 - z0) * 0.49);
    const X = [x0, x1], Y = [y0, y1], Z = [z0, z1];
    const sx = [-1, 1], N = { x: (s: number) => v3(s, 0, 0), y: (s: number) => v3(0, s, 0), z: (s: number) => v3(0, 0, s) };
    // corner helper: which axis face the point belongs to decides which coordinate stays un-inset
    const c = (i: number, j: number, k: number, face: 'x' | 'y' | 'z'): V3 => v3(
      X[i]! - (face === 'x' ? 0 : sx[i]! * b), Y[j]! - (face === 'y' ? 0 : sx[j]! * b), Z[k]! - (face === 'z' ? 0 : sx[k]! * b));
    this.poly([c(0, 0, 1, 'z'), c(1, 0, 1, 'z'), c(1, 1, 1, 'z'), c(0, 1, 1, 'z')], N.z(1));
    this.poly([c(0, 1, 0, 'z'), c(1, 1, 0, 'z'), c(1, 0, 0, 'z'), c(0, 0, 0, 'z')], N.z(-1));
    this.poly([c(1, 0, 0, 'x'), c(1, 1, 0, 'x'), c(1, 1, 1, 'x'), c(1, 0, 1, 'x')], N.x(1));
    this.poly([c(0, 1, 0, 'x'), c(0, 0, 0, 'x'), c(0, 0, 1, 'x'), c(0, 1, 1, 'x')], N.x(-1));
    this.poly([c(1, 1, 0, 'y'), c(0, 1, 0, 'y'), c(0, 1, 1, 'y'), c(1, 1, 1, 'y')], N.y(1));
    this.poly([c(0, 0, 0, 'y'), c(1, 0, 0, 'y'), c(1, 0, 1, 'y'), c(0, 0, 1, 'y')], N.y(-1));
    if (b <= 0) return this;
    const strip = (p: [V3, V3, V3, V3], n: [V3, V3, V3, V3]): void => {
      const g = cross(sub(p[1], p[0]), sub(p[3], p[0]));
      const out = v3(n[0].x + n[2].x, n[0].y + n[2].y, n[0].z + n[2].z);
      if (dot(g, out) < 0) this.smoothQuad([p[0], p[3], p[2], p[1]], [n[0], n[3], n[2], n[1]], 1);
      else this.smoothQuad(p, n, 1);
    };
    for (const i of [0, 1]) for (const j of [0, 1]) {
      const nx = N.x(sx[i]!), ny = N.y(sx[j]!), nz = N.z(sx[j]!), nyi = N.y(sx[i]!);
      strip([c(i, j, 0, 'x'), c(i, j, 0, 'y'), c(i, j, 1, 'y'), c(i, j, 1, 'x')], [nx, ny, ny, nx]);
      strip([c(i, 0, j, 'x'), c(i, 0, j, 'z'), c(i, 1, j, 'z'), c(i, 1, j, 'x')], [nx, nz, nz, nx]);
      strip([c(0, i, j, 'y'), c(0, i, j, 'z'), c(1, i, j, 'z'), c(1, i, j, 'y')], [nyi, nz, nz, nyi]);
      for (const k of [0, 1]) {
        const a = c(i, j, k, 'x'), bb = c(i, j, k, 'y'), cc = c(i, j, k, 'z');
        const na = N.x(sx[i]!), nb = N.y(sx[j]!), nc = N.z(sx[k]!);
        const ia = this.vert(a, na, a.y, a.z, 1), ib = this.vert(bb, nb, bb.x, bb.z, 1), ic = this.vert(cc, nc, cc.x, cc.y, 1);
        if (dot(cross(sub(bb, a), sub(cc, a)), v3(sx[i]!, sx[j]!, sx[k]!)) > 0) this.tri(ia, ib, ic); else this.tri(ia, ic, ib);
      }
    }
    return this;
  }
  /** Box by centre and size. */
  cbox(cx: number, cy: number, cz: number, w: number, d: number, h: number, bevel = 0): this {
    return this.box(cx - w / 2, cy - d / 2, cz - h / 2, cx + w / 2, cy + d / 2, cz + h / 2, bevel);
  }

  /** Surface of revolution around Z. Profile points are [radius, z] from bottom to top. */
  lathe(profile: P2[], segments = 16, opts: { crease?: number; arc?: number; start?: number } = {}): this {
    const crease = Math.cos(((opts.crease ?? 35) * Math.PI) / 180);
    const arc = ((opts.arc ?? 360) * Math.PI) / 180, start = ((opts.start ?? 0) * Math.PI) / 180;
    const nSeg = profile.length - 1;
    const segN: P2[] = [];
    for (let i = 0; i < nSeg; i++) {
      const dr = profile[i + 1]![0] - profile[i]![0], dz = profile[i + 1]![1] - profile[i]![1];
      const l = Math.hypot(dr, dz) || 1;
      segN.push([dz / l, -dr / l]);
    }
    let run = 0;
    for (let i = 0; i < nSeg; i++) {
      const [r0, z0] = profile[i]!, [r1, z1] = profile[i + 1]!;
      const n = segN[i]!, prev = segN[i - 1], next = segN[i + 1];
      const nA = prev && prev[0] * n[0] + prev[1] * n[1] > crease ? nrm2(prev[0] + n[0], prev[1] + n[1]) : n;
      const nB = next && next[0] * n[0] + next[1] * n[1] > crease ? nrm2(next[0] + n[0], next[1] + n[1]) : n;
      const l = Math.hypot(r1 - r0, z1 - z0);
      const rows: number[][] = [[], []];
      const avgR = Math.max(r0, r1);
      const isBevel = l < avgR * 0.2 && l > 0 && Math.abs(n[0]) > 0.2 && Math.abs(n[1]) > 0.2 ? 1 : 0;
      for (let s = 0; s <= segments; s++) {
        const a = start + (arc * s) / segments, ca = Math.cos(a), sa = Math.sin(a), u = avgR * (a - start);
        rows[0]!.push(this.vert(v3(r0 * ca, r0 * sa, z0), v3(nA[0] * ca, nA[0] * sa, nA[1]), u, run, isBevel));
        rows[1]!.push(this.vert(v3(r1 * ca, r1 * sa, z1), v3(nB[0] * ca, nB[0] * sa, nB[1]), u, run + l, isBevel));
      }
      for (let s = 0; s < segments; s++) {
        const a = rows[0]![s]!, b = rows[0]![s + 1]!, c = rows[1]![s + 1]!, d = rows[1]![s]!;
        if (r0 > 1e-6) this.tri(a, b, c);
        if (r1 > 1e-6) this.tri(a, c, d);
      }
      run += l;
    }
    return this;
  }
  /** Cylinder along Z with bevelled caps. */
  cyl(r: number, z0: number, z1: number, segments = 16, bevel = 0): this {
    const b = Math.min(bevel, r * 0.5, (z1 - z0) * 0.49);
    return this.lathe(b > 0
      ? [[0, z0], [r - b, z0], [r, z0 + b], [r, z1 - b], [r - b, z1], [0, z1]]
      : [[0, z0], [r, z0], [r, z1], [0, z1]], segments);
  }
  /** Tube with wall thickness along Z (barrels, pipes). */
  tube(rOut: number, rIn: number, z0: number, z1: number, segments = 16, bevel = 0): this {
    const b = Math.max(bevel, 1e-4);
    return this.lathe([[rIn, z1], [rIn, z0], [rOut - b, z0], [rOut, z0 + b], [rOut, z1 - b], [rOut - b, z1], [rIn, z1]], segments);
  }

  /** Round section swept along a path: cables, pipes, rails. */
  sweep(path: V3[], r: number | ((t: number) => number), segments = 8, closed = false): this {
    const n = path.length;
    let ref = Math.abs(sub(path[1]!, path[0]!).z) > 0.9 * Math.hypot(path[1]!.x - path[0]!.x, path[1]!.y - path[0]!.y, path[1]!.z - path[0]!.z) ? v3(1, 0, 0) : v3(0, 0, 1);
    const rows: number[][] = [];
    let run = 0;
    for (let i = 0; i < n; i++) {
      const prev = path[Math.max(0, i - 1)]!, next = path[Math.min(n - 1, i + 1)]!;
      const t = norm(sub(next, prev));
      const side = norm(cross(ref, t)); const up = cross(t, side); ref = up;
      const rad = typeof r === 'number' ? r : r(i / (n - 1));
      if (i > 0) run += Math.hypot(path[i]!.x - prev.x, path[i]!.y - prev.y, path[i]!.z - prev.z);
      const row: number[] = [];
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a);
        const nn = v3(side.x * c + up.x * q, side.y * c + up.y * q, side.z * c + up.z * q);
        row.push(this.vert(v3(path[i]!.x + nn.x * rad, path[i]!.y + nn.y * rad, path[i]!.z + nn.z * rad), nn, rad * a, run));
      }
      rows.push(row);
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < segments; s++) this.quadIdx(rows[i]![s]!, rows[i]![s + 1]!, rows[i + 1]![s + 1]!, rows[i + 1]![s]!);
    if (!closed) {
      for (const [i, dir] of [[0, -1], [n - 1, 1]] as const) {
        const t = norm(sub(path[Math.min(n - 1, i + 1)]!, path[Math.max(0, i - 1)]!));
        const nn = v3(t.x * dir, t.y * dir, t.z * dir);
        const c = this.vert(path[i]!, nn, 0, 0);
        const ring = rows[i]!.map((id) => { const o = id * 3; return this.rawVert(o, nn); });
        for (let s = 0; s < segments; s++) if (dir > 0) this.tri(c, ring[s]!, ring[s + 1]!); else this.tri(c, ring[s + 1]!, ring[s]!);
      }
    }
    return this;
  }
  private rawVert(o: number, n: V3): number {
    const x = this.p.at(o), y = this.p.at(o + 1); return this.put(v3(x, y, this.p.at(o + 2)), matDir(this.m, n), x, y, 0);
  }

  /**
   * Extrudes a 2D outline (counter-clockwise, in XZ) along Y from y0 to y1, with bevelled rims and optional holes.
   * This is the workhorse for side-profile shapes such as receivers, stocks and brackets.
   */
  extrude(outline: P2[], y0: number, y1: number, opts: { bevel?: number; holes?: P2[][]; smooth?: number } = {}): this {
    const b = Math.min(opts.bevel ?? 0, Math.abs(y1 - y0) * 0.45);
    const crease = Math.cos(((opts.smooth ?? 30) * Math.PI) / 180);
    const ccw = area2(outline) > 0 ? outline : [...outline].reverse();
    const holes = (opts.holes ?? []).map((h) => (area2(h) < 0 ? h : [...h].reverse()));
    const loops = [ccw, ...holes];
    const inner = b > 0 ? loops.map((l) => inset(l, b)) : loops;
    // caps
    const flat = inner.flat();
    // The un-inset outline decides the topology: insetting tightly rounded corners may fold tiny edges over,
    // which would defeat ear clipping but is invisible on a flat cap.
    const tris = triangulate(loops[0]!, loops.slice(1));
    for (const [y, s] of [[y0, -1], [y1, 1]] as const) {
      const n = v3(0, s, 0);
      const ids = flat.map(([x, z]) => this.vert(v3(x, y, z), n, x, z));
      for (const [i, j, k] of tris) if (s < 0) this.tri(ids[i]!, ids[j]!, ids[k]!); else this.tri(ids[i]!, ids[k]!, ids[j]!);
    }
    loops.forEach((loop, li) => {
      const m = loop.length, inn = inner[li]!;
      const en: P2[] = loop.map((p, i) => { const q = loop[(i + 1) % m]!; return nrm2(q[1] - p[1], -(q[0] - p[0])); });
      let run = 0;
      for (let i = 0; i < m; i++) {
        const p = loop[i]!, q = loop[(i + 1) % m]!, pi = inn[i]!, qi = inn[(i + 1) % m]!;
        const n = en[i]!, np = en[(i + m - 1) % m]!, nq = en[(i + 1) % m]!;
        const a = np[0] * n[0] + np[1] * n[1] > crease ? nrm2(np[0] + n[0], np[1] + n[1]) : n;
        const c = nq[0] * n[0] + nq[1] * n[1] > crease ? nrm2(nq[0] + n[0], nq[1] + n[1]) : n;
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const NA = v3(a[0], 0, a[1]), NC = v3(c[0], 0, c[1]);
        const w = (x: P2, y: number, nn: V3, u: number, wear: number): number => this.vert(v3(x[0], y, x[1]), nn, u, y, wear);
        const s0 = w(p, y0 + b, NA, run, 0), s1 = w(q, y0 + b, NC, run + l, 0), s2 = w(q, y1 - b, NC, run + l, 0), s3 = w(p, y1 - b, NA, run, 0);
        this.quadIdx(s3, s2, s1, s0);
        if (b > 0) {
          const dn = v3(0, -1, 0), un = v3(0, 1, 0);
          this.quadIdx(w(p, y0 + b, NA, run, 1), w(q, y0 + b, NC, run + l, 1), w(qi, y0, dn, run + l, 1), w(pi, y0, dn, run, 1));
          this.quadIdx(w(pi, y1, un, run, 1), w(qi, y1, un, run + l, 1), w(q, y1 - b, NC, run + l, 1), w(p, y1 - b, NA, run, 1));
        }
        run += l;
      }
    });
    return this;
  }

  /**
   * Smooth skin over a chain of closed cross-sections with equal point counts (counter-clockwise seen from the end
   * of the chain). Normals come from the surface itself; edges sharper than `crease` degrees around a section stay hard.
   */
  loft(rings: V3[][], opts: { crease?: number; caps?: boolean } = {}): this {
    const R = rings.length, m = rings[0]!.length, crease = Math.cos(((opts.crease ?? 50) * Math.PI) / 180);
    const at = (r: number, i: number): V3 => rings[r]![((i % m) + m) % m]!;
    const fn = (r: number, i: number): V3 => norm(cross(sub(at(r, i + 1), at(r, i)), sub(at(r + 1, i), at(r, i)))); // face normal of the strip i in the span r
    const F = Array.from({ length: R - 1 }, (_, r) => Array.from({ length: m }, (_, i) => fn(r, i)));
    const nAt = (r: number, i: number, face: number): V3 => {
      const s = v3(0, 0, 0), other = face === i ? ((i - 1 + m) % m) : i;
      for (const q of [r - 1, r]) { const row = F[q]; if (!row) continue; const a = row[face]!, b = row[other]!; s.x += a.x; s.y += a.y; s.z += a.z; if (dot(a, b) > crease) { s.x += b.x; s.y += b.y; s.z += b.z; } }
      return norm(s);
    };
    const len = [0]; for (let r = 1; r < R; r++) { const a = at(r - 1, 0), b = at(r, 0); len.push(len[r - 1]! + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)); }
    const per = [0]; for (let i = 0; i < m; i++) { const a = at(0, i), b = at(0, i + 1), c = at(R - 1, i), d = at(R - 1, i + 1); per.push(per[i]! + (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) + Math.hypot(d.x - c.x, d.y - c.y, d.z - c.z)) / 2); }
    for (let r = 0; r < R - 1; r++) for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, a = this.vert(at(r, i), nAt(r, i, i), len[r]!, per[i]!), b = this.vert(at(r, j), nAt(r, j, i), len[r]!, per[i + 1]!), c = this.vert(at(r + 1, j), nAt(r + 1, j, i), len[r + 1]!, per[i + 1]!), d = this.vert(at(r + 1, i), nAt(r + 1, i, i), len[r + 1]!, per[i]!);
      this.quadIdx(a, b, c, d);
    }
    if (opts.caps ?? true) for (const [r, dir] of [[0, -1], [R - 1, 1]] as const) {
      const c = v3(0, 0, 0); for (const p of rings[r]!) { c.x += p.x / m; c.y += p.y / m; c.z += p.z / m; }
      const n = norm(cross(sub(at(r, 0), c), sub(at(r, Math.floor(m / 4)), c))), N = v3(n.x * dir, n.y * dir, n.z * dir), [ua, va] = planeAxes(N), o = this.vert(c, N, dot(c, ua), dot(c, va)), ids = rings[r]!.map((p) => this.vert(p, N, dot(p, ua), dot(p, va), 0.6));
      for (let i = 0; i < m; i++) if (dir > 0) this.tri(o, ids[i]!, ids[(i + 1) % m]!); else this.tri(o, ids[(i + 1) % m]!, ids[i]!);
    }
    return this;
  }

  /** Low-poly sphere or ellipsoid. */
  ball(cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx, seg = 12, rings = 8): this {
    return this.at(cx, cy, cz, () => {
      const rows: number[][] = [];
      for (let i = 0; i <= rings; i++) {
        const t = (i / rings) * Math.PI - Math.PI / 2, ct = Math.cos(t), st = Math.sin(t), row: number[] = [];
        for (let s = 0; s <= seg; s++) {
          const a = (s / seg) * Math.PI * 2, x = ct * Math.cos(a), y = ct * Math.sin(a);
          row.push(this.vert(v3(x * rx, y * ry, st * rz), norm(v3(x / rx, y / ry, st / rz)), a * rx, t * rz));
        }
        rows.push(row);
      }
      for (let i = 0; i < rings; i++) for (let s = 0; s < seg; s++) {
        const a = rows[i]![s]!, b = rows[i]![s + 1]!, c = rows[i + 1]![s + 1]!, d = rows[i + 1]![s]!;
        if (i > 0) this.tri(a, b, c);
        if (i < rings - 1) this.tri(a, c, d);
      }
    });
  }

  /** Double-sided flat card for leaves and cloth, with explicit 0..1 UVs. */
  card(a: V3, b: V3, c: V3, d: V3, u0 = 0, v0 = 0, u1 = 1, v1 = 1, n?: V3): this {
    const nn = n ?? norm(cross(sub(b, a), sub(d, a)));
    const i = [this.vert(a, nn, u0, v0), this.vert(b, nn, u1, v0), this.vert(c, nn, u1, v1), this.vert(d, nn, u0, v1)];
    this.quadIdx(i[0]!, i[1]!, i[2]!, i[3]!);
    return this;
  }

  append(o: MeshKit, m: Mat = matIdentity(), tint?: RGB): this {
    const base = this.vertexCount, M = matMul(this.m, m);
    const flip = (M[0]! * (M[5]! * M[10]! - M[6]! * M[9]!) - M[1]! * (M[4]! * M[10]! - M[6]! * M[8]!) + M[2]! * (M[4]! * M[9]! - M[5]! * M[8]!)) < 0;
    const { pos, nor, uv, wear, which, idx } = o, [r, g, b] = tint ?? [1, 1, 1], coats = o.coats.map((c) => this.coatOf(c.mat, c.tint[0] * r, c.tint[1] * g, c.tint[2] * b));
    for (let i = 0; i < wear.length; i++) { this.coat = coats[which[i]!]!; this.put(matPoint(M, v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])), matDir(M, v3(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2])), uv[i * 2]!, uv[i * 2 + 1]!, wear[i]!); }
    for (let i = 0; i < idx.length; i += 3) this.i.add3(base + idx[i]!, base + idx[i + (flip ? 2 : 1)]!, base + idx[i + (flip ? 1 : 2)]!);
    this.coat = -1; return this;
  }
}

const nrm2 = (x: number, y: number): P2 => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
export const area2 = (p: P2[]): number => {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]!; a += p[i]![0] * q[1] - q[0] * p[i]![1]; }
  return a / 2;
};

/** Texture axes for a plane: u stays horizontal and v points up on walls. */
export function planeAxes(n: V3): [V3, V3] {
  if (Math.abs(n.z) > 0.9) return n.z > 0 ? [v3(1, 0, 0), v3(0, 1, 0)] : [v3(1, 0, 0), v3(0, -1, 0)];
  const u = norm(v3(-n.y, n.x, 0));
  return [u, cross(n, u)];
}

/** Moves every edge of a loop inward by d (outward for clockwise holes), with mitred corners. */
export function inset(loop: P2[], d: number): P2[] {
  const m = loop.length;
  return loop.map((p, i) => {
    const a = loop[(i + m - 1) % m]!, c = loop[(i + 1) % m]!;
    const n0 = nrm2(-(p[1] - a[1]), p[0] - a[0]), n1 = nrm2(-(c[1] - p[1]), c[0] - p[0]);
    const k = Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [p[0] + ((n0[0] + n1[0]) * d) / k, p[1] + ((n0[1] + n1[1]) * d) / k] as const;
  });
}

/** Ear clipping with hole bridging. Indices refer to the concatenation of the outline and the holes. */
export function triangulate(outline: P2[], holes: P2[][] = []): [number, number, number][] {
  const pts: P2[] = [...outline];
  let ring: number[] = outline.map((_, i) => i);
  const offs: number[] = [];
  for (const h of holes) { offs.push(pts.length); pts.push(...h); }
  // join holes, right-most first
  const order = holes.map((h, i) => ({ i, x: Math.max(...h.map((p) => p[0])) })).sort((a, b) => b.x - a.x);
  for (const { i } of order) {
    const h = holes[i]!, off = offs[i]!;
    let hi = 0; for (let k = 1; k < h.length; k++) if (h[k]![0] > h[hi]![0]) hi = k;
    const hp = h[hi]!;
    let best = -1, bestD = Infinity;
    for (let k = 0; k < ring.length; k++) {
      const p = pts[ring[k]!]!, dd = (p[0] - hp[0]) ** 2 + (p[1] - hp[1]) ** 2;
      if (dd >= bestD) continue;
      let clear = true;
      for (let e = 0; e < ring.length && clear; e++) {
        const a = pts[ring[e]!]!, b = pts[ring[(e + 1) % ring.length]!]!;
        if (a === p || b === p) continue;
        if (segCross(hp, p, a, b)) clear = false;
      }
      if (clear) { best = k; bestD = dd; }
    }
    if (best < 0) best = 0;
    const loop = [...Array(h.length + 1)].map((_, k) => off + ((hi + k) % h.length));
    ring = [...ring.slice(0, best + 1), ...loop, ...ring.slice(best)];
  }
  const out: [number, number, number][] = [];
  const cr = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = ring.length * ring.length + 10;
  while (ring.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < ring.length; i++) {
      const ia = ring[(i + ring.length - 1) % ring.length]!, ib = ring[i]!, ic = ring[(i + 1) % ring.length]!;
      const a = pts[ia]!, b = pts[ib]!, c = pts[ic]!;
      if (cr(a, b, c) <= 1e-9) continue;
      let ear = true;
      for (const j of ring) {
        if (j === ia || j === ib || j === ic) continue;
        const p = pts[j]!;
        if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue;
        if (cr(a, b, p) >= -1e-9 && cr(b, c, p) >= -1e-9 && cr(c, a, p) >= -1e-9) { ear = false; break; }
      }
      if (!ear) continue;
      out.push([ia, ib, ic]);
      ring.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) { ring.splice(0, 1); }
  }
  if (ring.length === 3) out.push([ring[0]!, ring[1]!, ring[2]!]);
  return out;
}
const segCross = (a: P2, b: P2, c: P2, d: P2): boolean => {
  const o = (p: P2, q: P2, r: P2): number => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};

// ---- outline helpers

/** Rounded polygon: each corner may carry a radius as a third component. */
export function rounded(pts: readonly (readonly [number, number, number?])[], seg = 4): P2[] {
  const out: P2[] = [], m = pts.length;
  for (let i = 0; i < m; i++) {
    const p = pts[i]!, r = p[2] ?? 0;
    if (r <= 0) { out.push([p[0], p[1]]); continue; }
    const a = pts[(i + m - 1) % m]!, c = pts[(i + 1) % m]!;
    const da = nrm2(a[0] - p[0], a[1] - p[1]), dc = nrm2(c[0] - p[0], c[1] - p[1]);
    const cosT = da[0] * dc[0] + da[1] * dc[1], half = Math.acos(Math.max(-1, Math.min(1, cosT))) / 2;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lc = Math.hypot(c[0] - p[0], c[1] - p[1]);
    const t = Math.min(r / Math.max(1e-6, Math.tan(half)), la * 0.49, lc * 0.49);
    const s: P2 = [p[0] + da[0] * t, p[1] + da[1] * t], e: P2 = [p[0] + dc[0] * t, p[1] + dc[1] * t];
    for (let k = 0; k <= seg; k++) {
      const u = k / seg, v = 1 - u;
      out.push([v * v * s[0] + 2 * v * u * p[0] + u * u * e[0], v * v * s[1] + 2 * v * u * p[1] + u * u * e[1]]);
    }
  }
  return out;
}
export const circle2 = (cx: number, cy: number, r: number, seg = 16): P2[] =>
  Array.from({ length: seg }, (_, i) => [cx + r * Math.cos((i / seg) * Math.PI * 2), cy + r * Math.sin((i / seg) * Math.PI * 2)] as const);
export const rect2 = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** Sagging curve between two points, for wires and garlands. */
export function catenary(a: V3, b: V3, sag: number, seg = 12): V3[] {
  return Array.from({ length: seg + 1 }, (_, i) => {
    const t = i / seg;
    return v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t - sag * 4 * t * (1 - t));
  });
}
