/** Bounding volume hierarchy over triangles, stored in shared memory so that all bake workers read one copy. */

/** Per triangle: v0, edge1, edge2. */
export interface BvhData { nodes: SharedArrayBuffer; tris: SharedArrayBuffer; order: Uint32Array; count: number }

export function buildBvh(src: Float32Array, n: number): BvhData {
  const order = new Uint32Array(n), cx = new Float32Array(n), cy = new Float32Array(n), cz = new Float32Array(n), bb = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    order[i] = i; const o = i * 9;
    for (let a = 0; a < 3; a++) { const p = src[o + a]!, q = src[o + 3 + a]!, r = src[o + 6 + a]!; bb[i * 6 + a] = Math.min(p, q, r); bb[i * 6 + 3 + a] = Math.max(p, q, r); }
    cx[i] = (bb[i * 6]! + bb[i * 6 + 3]!) / 2; cy[i] = (bb[i * 6 + 1]! + bb[i * 6 + 4]!) / 2; cz[i] = (bb[i * 6 + 2]! + bb[i * 6 + 5]!) / 2;
  }
  const nodeBuf = new SharedArrayBuffer(n * 2 * 32 + 64), F = new Float32Array(nodeBuf), I = new Int32Array(nodeBuf), C = [cx, cy, cz];
  let used = 2; // node 1 is left empty so that sibling pairs share a cache line
  const stack: [number, number, number][] = [[0, 0, n]], B = 16, cnt = new Int32Array(B), box = new Float32Array(B * 6), ra = new Float32Array(B), rn = new Int32Array(B);
  while (stack.length) {
    const [node, a, b] = stack.pop()!;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, c0 = [Infinity, Infinity, Infinity], c1 = [-Infinity, -Infinity, -Infinity];
    for (let i = a; i < b; i++) {
      const t = order[i]!, o = t * 6;
      if (bb[o]! < x0) x0 = bb[o]!; if (bb[o + 1]! < y0) y0 = bb[o + 1]!; if (bb[o + 2]! < z0) z0 = bb[o + 2]!;
      if (bb[o + 3]! > x1) x1 = bb[o + 3]!; if (bb[o + 4]! > y1) y1 = bb[o + 4]!; if (bb[o + 5]! > z1) z1 = bb[o + 5]!;
      for (let k = 0; k < 3; k++) { const c = C[k]![t]!; if (c < c0[k]!) c0[k] = c; if (c > c1[k]!) c1[k] = c; }
    }
    const q = node * 8; F[q] = x0; F[q + 1] = y0; F[q + 2] = z0; F[q + 4] = x1; F[q + 5] = y1; F[q + 6] = z1;
    const m = b - a;
    let best = Infinity, axis = -1, cut = 0;
    if (m > 3) for (let k = 0; k < 3; k++) {
      const lo = c0[k]!, ex = c1[k]! - lo;
      if (ex < 1e-5) continue;
      cnt.fill(0); for (let i = 0; i < B; i++) { box[i * 6] = box[i * 6 + 1] = box[i * 6 + 2] = Infinity; box[i * 6 + 3] = box[i * 6 + 4] = box[i * 6 + 5] = -Infinity; }
      const s = (B * 0.9999) / ex, c = C[k]!;
      for (let i = a; i < b; i++) { const t = order[i]!, h = ((c[t]! - lo) * s) | 0, w = h * 6, o = t * 6; cnt[h]!++; for (let j = 0; j < 3; j++) { if (bb[o + j]! < box[w + j]!) box[w + j] = bb[o + j]!; if (bb[o + 3 + j]! > box[w + 3 + j]!) box[w + 3 + j] = bb[o + 3 + j]!; } }
      const acc = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], grow = (i: number): number => { for (let j = 0; j < 3; j++) { acc[j] = Math.min(acc[j]!, box[i * 6 + j]!); acc[j + 3] = Math.max(acc[j + 3]!, box[i * 6 + 3 + j]!); } const dx = acc[3]! - acc[0]!, dy = acc[4]! - acc[1]!, dz = acc[5]! - acc[2]!; return dx < 0 ? 0 : dx * dy + dy * dz + dz * dx; };
      let num = 0;
      for (let i = B - 1; i > 0; i--) { num += cnt[i]!; ra[i] = grow(i); rn[i] = num; }
      acc[0] = acc[1] = acc[2] = Infinity; acc[3] = acc[4] = acc[5] = -Infinity; num = 0;
      for (let i = 0; i < B - 1; i++) { num += cnt[i]!; const A = grow(i), cost = A * num + ra[i + 1]! * rn[i + 1]!; if (num && rn[i + 1] && cost < best) { best = cost; axis = k; cut = lo + (i + 1) / s; } }
    }
    const area = (x1 - x0) * (y1 - y0) + (y1 - y0) * (z1 - z0) + (z1 - z0) * (x1 - x0);
    if (m <= 3 || axis < 0 || (m <= 8 && best + area * 1.2 > area * m)) {
      if (m > 8) { const mid = a + (m >> 1); I[q + 3] = used; I[q + 7] = 0; stack.push([used, a, mid], [used + 1, mid, b]); used += 2; continue; }
      I[q + 3] = a; I[q + 7] = m; continue;
    }
    let i = a, j = b - 1; const c = C[axis]!;
    while (i <= j) { if (c[order[i]!]! < cut) i++; else { const t = order[i]!; order[i] = order[j]!; order[j] = t; j--; } }
    if (i === a || i === b) i = a + (m >> 1);
    I[q + 3] = used; I[q + 7] = 0; stack.push([used, a, i], [used + 1, i, b]); used += 2;
  }
  const triBuf = new SharedArrayBuffer(n * 36), T = new Float32Array(triBuf);
  for (let i = 0; i < n; i++) { const o = order[i]! * 9, d = i * 9; for (let k = 0; k < 3; k++) { T[d + k] = src[o + k]!; T[d + 3 + k] = src[o + 3 + k]! - src[o + k]!; T[d + 6 + k] = src[o + 6 + k]! - src[o + k]!; } }
  return { nodes: nodeBuf, tris: triBuf, order, count: n };
}

/** Ray queries. Results of the last call stay in t, u, v and back. */
export class Tracer {
  t = 0; u = 0; v = 0; back = false;
  private F: Float32Array; private I: Int32Array; private T: Float32Array;
  /** Triangle flags in tree order: 1 foliage that lets part of the light through. */
  private flags: Uint8Array;
  /** Owner id in tree order, for skipping one object. */
  private owner: Int32Array;
  private st = new Int32Array(96); private sd = new Float32Array(96);
  private seed = 1;
  constructor(nodes: SharedArrayBuffer, tris: SharedArrayBuffer, flags: Uint8Array, owner: Int32Array) { this.F = new Float32Array(nodes); this.I = new Int32Array(nodes); this.T = new Float32Array(tris); this.flags = flags; this.owner = owner; }
  random(): number { let s = this.seed; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.seed = s; return (s >>> 0) / 4294967296; }
  reseed(s: number): void { this.seed = (s * 2654435761) | 0 || 1; }

  /** Index of the nearest triangle, or -1. With any = true it stops at the first one. */
  trace(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, tmax: number, any = false, skip = -1): number {
    const F = this.F, I = this.I, T = this.T, st = this.st, sd = this.sd, ix = 1 / (Math.abs(dx) < 1e-9 ? 1e-9 : dx), iy = 1 / (Math.abs(dy) < 1e-9 ? 1e-9 : dy), iz = 1 / (Math.abs(dz) < 1e-9 ? 1e-9 : dz);
    let sp = 0, node = 0, best = -1, t = tmax;
    for (;;) {
      const q = node * 8, n = I[q + 7]!;
      if (n > 0) {
        for (let i = I[q + 3]!, e = i + n; i < e; i++) {
          const o = i * 9, ax = T[o + 3]!, ay = T[o + 4]!, az = T[o + 5]!, bx = T[o + 6]!, by = T[o + 7]!, bz = T[o + 8]!;
          const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz;
          if (det > -1e-9 && det < 1e-9) continue;
          const inv = 1 / det, sx = ox - T[o]!, sy = oy - T[o + 1]!, sz = oz - T[o + 2]!, u = (sx * px + sy * py + sz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const rx = sy * az - sz * ay, ry = sz * ax - sx * az, rz = sx * ay - sy * ax, v = (dx * rx + dy * ry + dz * rz) * inv;
          if (v < 0 || u + v > 1) continue;
          const h = (bx * rx + by * ry + bz * rz) * inv;
          if (h <= 1e-4 || h >= t || this.owner[i] === skip) continue;
          if (this.flags[i]! & 1 && this.random() < 0.5) continue;
          t = h; best = i; this.u = u; this.v = v; this.back = det < 0;
          if (any) { this.t = t; return best; }
        }
      } else {
        const l = I[q + 3]!, a = l * 8, b = a + 8;
        let x0 = (F[a]! - ox) * ix, x1 = (F[a + 4]! - ox) * ix, y0 = (F[a + 1]! - oy) * iy, y1 = (F[a + 5]! - oy) * iy, z0 = (F[a + 2]! - oz) * iz, z1 = (F[a + 6]! - oz) * iz;
        const la = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), lb = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), t);
        x0 = (F[b]! - ox) * ix; x1 = (F[b + 4]! - ox) * ix; y0 = (F[b + 1]! - oy) * iy; y1 = (F[b + 5]! - oy) * iy; z0 = (F[b + 2]! - oz) * iz; z1 = (F[b + 6]! - oz) * iz;
        const ra = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0), rb = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), t);
        const L = la <= lb, R = ra <= rb;
        if (L && R) { if (la <= ra) { st[sp] = l + 1; sd[sp++] = ra; node = l; } else { st[sp] = l; sd[sp++] = la; node = l + 1; } continue; }
        if (L) { node = l; continue; }
        if (R) { node = l + 1; continue; }
      }
      do { if (sp === 0) { this.t = t; return best; } node = st[--sp]!; } while (sd[sp]! >= t);
    }
  }
}
