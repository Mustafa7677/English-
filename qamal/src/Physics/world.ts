import type { Brush } from './brush.ts';
import { MASK } from './surfaces.ts';
import { v3, type V3 } from './vec.ts';
import { PHYS } from '../Config/index.ts';

export interface Trace {
  /** 0..1 along the requested segment; 1 means nothing was hit. */
  fraction: number;
  end: V3;
  normal: V3;
  hit: boolean;
  startSolid: boolean;
  allSolid: boolean;
  brush: Brush | null;
  surface: number;
  contents: number;
}

export const emptyTrace = (): Trace => ({
  fraction: 1, end: v3(), normal: v3(), hit: false, startSolid: false, allSolid: false, brush: null, surface: 0, contents: 0,
});

/** Axis-aligned body that sweeps can also hit (players). */
export interface HullBody { id: number; mins: V3; maxs: V3 }

const EPS = PHYS.surfaceEpsilon;
/** Coming closer to a plane by less than this is a rounding error, not a hit. */
const ALONG = 1e-9;
const LEAF = 4;

/**
 * Static collision world: a flat bounding-volume tree over convex brushes. All queries are exact
 * swept tests, so nothing tunnels at any speed. Dynamic brushes (glass, doors) toggle `enabled`.
 */
export class CollisionWorld {
  readonly brushes: Brush[] = [];
  private order = new Int32Array(0);
  // node layout: 6 bounds; meta: [left|~first, right|count]
  private nodeBounds = new Float64Array(0);
  private nodeMeta = new Int32Array(0);
  private nodeCount = 0;
  private stack = new Int32Array(128);
  mins = v3(); maxs = v3();

  constructor(brushes: Brush[]) {
    for (const b of brushes) { b.id = this.brushes.length; this.brushes.push(b); }
    this.build();
  }

  private build(): void {
    const n = this.brushes.length;
    this.order = new Int32Array(n).map((_, i) => i);
    this.nodeBounds = new Float64Array(Math.max(1, n * 2) * 6);
    this.nodeMeta = new Int32Array(Math.max(1, n * 2) * 2);
    this.nodeCount = 0;
    if (n > 0) this.buildNode(0, n);
    const b = this.nodeBounds;
    this.mins = v3(b[0], b[1], b[2]); this.maxs = v3(b[3], b[4], b[5]);
  }

  private buildNode(first: number, count: number): number {
    const node = this.nodeCount++;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    for (let i = first; i < first + count; i++) {
      const b = this.brushes[this.order[i]!]!;
      x0 = Math.min(x0, b.mins.x); y0 = Math.min(y0, b.mins.y); z0 = Math.min(z0, b.mins.z);
      x1 = Math.max(x1, b.maxs.x); y1 = Math.max(y1, b.maxs.y); z1 = Math.max(z1, b.maxs.z);
      const cx = b.mins.x + b.maxs.x, cy = b.mins.y + b.maxs.y, cz = b.mins.z + b.maxs.z;
      cx0 = Math.min(cx0, cx); cy0 = Math.min(cy0, cy); cz0 = Math.min(cz0, cz);
      cx1 = Math.max(cx1, cx); cy1 = Math.max(cy1, cy); cz1 = Math.max(cz1, cz);
    }
    this.nodeBounds.set([x0, y0, z0, x1, y1, z1], node * 6);
    if (count <= LEAF) {
      this.nodeMeta[node * 2] = ~first; this.nodeMeta[node * 2 + 1] = count;
      return node;
    }
    const dx = cx1 - cx0, dy = cy1 - cy0, dz = cz1 - cz0;
    const key = dx >= dy && dx >= dz ? 'x' : dy >= dz ? 'y' : 'z';
    const slice = Array.from(this.order.subarray(first, first + count));
    slice.sort((a, b) => {
      const A = this.brushes[a]!, B = this.brushes[b]!;
      return (A.mins[key] + A.maxs[key]) - (B.mins[key] + B.maxs[key]) || a - b;
    });
    this.order.set(slice, first);
    const half = count >> 1;
    const left = this.buildNode(first, half);
    const right = this.buildNode(first + half, count - half);
    this.nodeMeta[node * 2] = left; this.nodeMeta[node * 2 + 1] = right;
    return node;
  }

  /**
   * Sweeps a box with half extents (hx, hy, hz) whose centre moves from a to b.
   * Zero extents make it a ray, which ignores bevel planes.
   */
  sweep(a: V3, b: V3, hx: number, hy: number, hz: number, mask: number, out: Trace = emptyTrace()): Trace {
    out.fraction = 1; out.hit = false; out.startSolid = false; out.allSolid = false; out.brush = null; out.contents = 0;
    out.normal.x = 0; out.normal.y = 0; out.normal.z = 0;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const ray = hx === 0 && hy === 0 && hz === 0;
    if (this.nodeCount > 0) {
      const ix = dx !== 0 ? 1 / dx : 0, iy = dy !== 0 ? 1 / dy : 0, iz = dz !== 0 ? 1 / dz : 0;
      const nb = this.nodeBounds, nm = this.nodeMeta, st = this.stack;
      let sp = 0;
      st[sp++] = 0;
      while (sp > 0) {
        const node = st[--sp]!, o = node * 6;
        // slab test against bounds grown by the hull
        let t0 = 0, t1 = out.fraction;
        const x0 = nb[o]! - hx - EPS, x1 = nb[o + 3]! + hx + EPS;
        if (dx !== 0) {
          let n = (x0 - a.x) * ix, f = (x1 - a.x) * ix;
          if (n > f) { const t = n; n = f; f = t; }
          if (n > t0) t0 = n; if (f < t1) t1 = f;
          if (t0 > t1) continue;
        } else if (a.x < x0 || a.x > x1) continue;
        const y0 = nb[o + 1]! - hy - EPS, y1 = nb[o + 4]! + hy + EPS;
        if (dy !== 0) {
          let n = (y0 - a.y) * iy, f = (y1 - a.y) * iy;
          if (n > f) { const t = n; n = f; f = t; }
          if (n > t0) t0 = n; if (f < t1) t1 = f;
          if (t0 > t1) continue;
        } else if (a.y < y0 || a.y > y1) continue;
        const z0 = nb[o + 2]! - hz - EPS, z1 = nb[o + 5]! + hz + EPS;
        if (dz !== 0) {
          let n = (z0 - a.z) * iz, f = (z1 - a.z) * iz;
          if (n > f) { const t = n; n = f; f = t; }
          if (n > t0) t0 = n; if (f < t1) t1 = f;
          if (t0 > t1) continue;
        } else if (a.z < z0 || a.z > z1) continue;
        const m = nm[node * 2]!;
        if (m < 0) {
          const first = ~m, count = nm[node * 2 + 1]!;
          for (let i = first; i < first + count; i++) {
            const br = this.brushes[this.order[i]!]!;
            if (br.enabled && (br.contents & mask) !== 0) this.clip(br, a, dx, dy, dz, hx, hy, hz, ray, out);
          }
          if (out.allSolid) break;
        } else {
          // visit the nearer child first
          const r = nm[node * 2 + 1]!;
          const lo = m * 6, ro = r * 6;
          const dl = (nb[lo]! + nb[lo + 3]!) * dx + (nb[lo + 1]! + nb[lo + 4]!) * dy + (nb[lo + 2]! + nb[lo + 5]!) * dz;
          const dr = (nb[ro]! + nb[ro + 3]!) * dx + (nb[ro + 1]! + nb[ro + 4]!) * dy + (nb[ro + 2]! + nb[ro + 5]!) * dz;
          if (dl < dr) { st[sp++] = r; st[sp++] = m; } else { st[sp++] = m; st[sp++] = r; }
        }
      }
    }
    out.end.x = a.x + dx * out.fraction; out.end.y = a.y + dy * out.fraction; out.end.z = a.z + dz * out.fraction;
    return out;
  }

  private clip(
    br: Brush, a: V3, dx: number, dy: number, dz: number, hx: number, hy: number, hz: number, ray: boolean, out: Trace,
  ): void {
    const p = br.planes, n = ray ? br.faceCount : br.planeCount;
    let enter = -1, leave = 1, enterPlane = -1, startOut = false, getOut = false;
    for (let i = 0; i < n; i++) {
      const o = i * 4, nx = p[o]!, ny = p[o + 1]!, nz = p[o + 2]!;
      const d = p[o + 3]! + Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz;
      const d1 = nx * a.x + ny * a.y + nz * a.z - d;
      const d2 = d1 + nx * dx + ny * dy + nz * dz;
      if (d2 > 0) getOut = true;
      if (d1 > 0) startOut = true;
      if (d1 > 0 && (d2 >= EPS || d2 >= d1 - ALONG)) return; // stays in front of this plane, or slides along it
      if (d1 <= 0 && d2 <= 0) continue;
      if (d1 > d2) {
        const f = Math.max(0, (d1 - EPS) / (d1 - d2));
        if (f > enter) { enter = f; enterPlane = i; }
      } else {
        const f = Math.min(1, (d1 + EPS) / (d1 - d2));
        if (f < leave) leave = f;
      }
    }
    if (!startOut) {
      out.startSolid = true;
      if (!getOut) { out.allSolid = true; out.fraction = 0; out.hit = true; }
      out.brush = br; out.surface = br.surface; out.contents = br.contents;
      return;
    }
    if (enter < leave && enter > -1 && enter < out.fraction) {
      out.fraction = enter;
      out.hit = true;
      const o = enterPlane * 4;
      out.normal.x = p[o]!; out.normal.y = p[o + 1]!; out.normal.z = p[o + 2]!;
      out.brush = br; out.surface = br.surface; out.contents = br.contents;
    }
  }

  ray(a: V3, b: V3, mask: number, out?: Trace): Trace { return this.sweep(a, b, 0, 0, 0, mask, out); }

  /** True when nothing opaque lies between the two points. */
  visible(a: V3, b: V3, mask: number = MASK.SIGHT): boolean {
    return !this.sweep(a, b, 0, 0, 0, mask, SCRATCH).hit && !SCRATCH.startSolid;
  }

  overlaps(c: V3, hx: number, hy: number, hz: number, mask: number): boolean {
    return this.sweep(c, c, hx, hy, hz, mask, SCRATCH).startSolid;
  }

  /** Contents of every enabled brush that contains the point. */
  contentsAt(p: V3): number {
    let c = 0;
    this.query(p, p, (b) => {
      const pl = b.planes;
      for (let i = 0; i < b.faceCount; i++) {
        const o = i * 4;
        if (pl[o]! * p.x + pl[o + 1]! * p.y + pl[o + 2]! * p.z > pl[o + 3]!) return;
      }
      c |= b.contents;
    });
    return c;
  }

  /** Does the whole straight way from a to b lead through solid? Brushes that touch count as one. */
  covered(a: V3, b: V3, mask: number): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, gap = 1e-3 / Math.max(1e-3, Math.hypot(dx, dy, dz)), parts: [number, number][] = [];
    this.query(v3(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z)), v3(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z)), (q) => {
      if (!(q.contents & mask)) return; const pl = q.planes; let t0 = 0, t1 = 1;
      for (let i = 0; i < q.faceCount; i++) {
        const o = i * 4, d = pl[o]! * a.x + pl[o + 1]! * a.y + pl[o + 2]! * a.z - pl[o + 3]!, e = pl[o]! * dx + pl[o + 1]! * dy + pl[o + 2]! * dz;
        if (Math.abs(e) < 1e-9) { if (d > 0) return; } else if (e > 0) t1 = Math.min(t1, -d / e); else t0 = Math.max(t0, -d / e);
        if (t0 > t1) return;
      }
      parts.push([t0, t1]);
    });
    let at = 0; for (const [t0, t1] of parts.sort((p, q) => p[0] - q[0])) { if (t0 > at + gap) return false; at = Math.max(at, t1); } return parts.length > 0 && at >= 1 - gap;
  }

  query(mins: V3, maxs: V3, cb: (b: Brush) => void): void {
    if (this.nodeCount === 0) return;
    const nb = this.nodeBounds, nm = this.nodeMeta, st: number[] = [0];
    while (st.length) {
      const node = st.pop()!, o = node * 6;
      if (nb[o]! > maxs.x || nb[o + 3]! < mins.x || nb[o + 1]! > maxs.y || nb[o + 4]! < mins.y || nb[o + 2]! > maxs.z || nb[o + 5]! < mins.z) continue;
      const m = nm[node * 2]!;
      if (m < 0) {
        const first = ~m, count = nm[node * 2 + 1]!;
        for (let i = first; i < first + count; i++) {
          const b = this.brushes[this.order[i]!]!;
          if (b.enabled && b.mins.x <= maxs.x && b.maxs.x >= mins.x && b.mins.y <= maxs.y && b.maxs.y >= mins.y && b.mins.z <= maxs.z && b.maxs.z >= mins.z) cb(b);
        }
      } else { st.push(m, nm[node * 2 + 1]!); }
    }
  }

  /**
   * Distance the ray travels inside the brush it starts in, for bullet penetration.
   * Returns null when the exit is further than maxDist.
   */
  exitPoint(start: V3, dir: V3, maxDist: number, mask: number): { point: V3; dist: number; normal: V3; surface: number } | null {
    const step = 4;
    for (let d = step; d <= maxDist; d += step) {
      const p = v3(start.x + dir.x * d, start.y + dir.y * d, start.z + dir.z * d);
      if ((this.contentsAt(p) & mask) === 0) {
        // trace back to find the exact exit surface
        const back = this.ray(p, start, mask);
        if (back.hit && !back.startSolid) {
          const dd = Math.hypot(back.end.x - start.x, back.end.y - start.y, back.end.z - start.z);
          return { point: back.end, dist: dd, normal: back.normal, surface: back.surface };
        }
        return { point: p, dist: d, normal: v3(dir.x, dir.y, dir.z), surface: 0 };
      }
    }
    return null;
  }
}

const SCRATCH = emptyTrace();

/** Clips an existing trace against a box body; returns true when the body is the closer hit. */
export function clipToBody(
  body: HullBody, a: V3, b: V3, hx: number, hy: number, hz: number, out: Trace,
): boolean {
  const x0 = body.mins.x - hx, x1 = body.maxs.x + hx;
  const y0 = body.mins.y - hy, y1 = body.maxs.y + hy;
  const z0 = body.mins.z - hz, z1 = body.maxs.z + hz;
  const d = [b.x - a.x, b.y - a.y, b.z - a.z];
  const s = [a.x, a.y, a.z], lo = [x0, y0, z0], hi = [x1, y1, z1];
  let enter = -Infinity, leave = Infinity, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    if (d[i] === 0) { if (s[i]! <= lo[i]! || s[i]! >= hi[i]!) return false; continue; }
    let n = (lo[i]! - s[i]!) / d[i]!, f = (hi[i]! - s[i]!) / d[i]!, sg = -1;
    if (n > f) { const t = n; n = f; f = t; sg = 1; }
    if (n > enter) { enter = n; axis = i; sign = sg; }
    if (f < leave) leave = f;
  }
  if (axis < 0 || enter >= leave || enter < 0 || enter >= out.fraction) return false;
  const l = Math.hypot(d[0]!, d[1]!, d[2]!);
  out.fraction = Math.max(0, enter - EPS / Math.max(l, EPS));
  out.hit = true; out.brush = null; out.contents = 0;
  out.normal.x = axis === 0 ? sign : 0; out.normal.y = axis === 1 ? sign : 0; out.normal.z = axis === 2 ? sign : 0;
  out.end.x = a.x + d[0]! * out.fraction; out.end.y = a.y + d[1]! * out.fraction; out.end.z = a.z + d[2]! * out.fraction;
  return true;
}
