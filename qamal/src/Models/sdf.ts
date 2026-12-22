/** Organic shapes: distance fields and their extraction into smooth triangle meshes (surface nets). */
import type { N3 } from '../Animation/xf.ts';

export type Field = (x: number, y: number, z: number) => number;

export const smin = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);
/** Capsule whose radius changes from r0 at a to r1 at b. */
export function cone(px: number, py: number, pz: number, a: N3, b: N3, r0: number, r1: number): number {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = px - a[0], y = py - a[1], z = pz - a[2], h = Math.max(0, Math.min(1, (x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(x - bx * h, y - by * h, z - bz * h) - (r0 + (r1 - r0) * h);
}
/** Capsule with an elliptical section; `up` is the direction of the second radius. */
export function flatCone(px: number, py: number, pz: number, a: N3, b: N3, r0: number, r1: number, up: N3, squash: number): number {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], x = px - a[0], y = py - a[1], z = pz - a[2], h = Math.max(0, Math.min(1, (x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)));
  let ex = x - bx * h, ey = y - by * h, ez = z - bz * h; const u = (ex * up[0] + ey * up[1] + ez * up[2]) * (1 / squash - 1); ex += up[0] * u; ey += up[1] * u; ez += up[2] * u;
  return (Math.hypot(ex, ey, ez) - (r0 + (r1 - r0) * h)) * Math.min(1, squash);
}
export function ellipsoid(x: number, y: number, z: number, c: N3, r: N3): number { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]); return k1 < 1e-9 ? -Math.min(r[0], r[1], r[2]) : (k0 * (k0 - 1)) / k1; }
export function roundBox(x: number, y: number, z: number, c: N3, h: N3, r: number): number { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r; }
/** Cheap smooth noise for cloth folds. */
export function wobble(x: number, y: number, z: number): number { return (Math.sin(x * 1.7 + Math.sin(y * 1.3 + z * 0.7) * 1.4) + Math.sin(y * 2.1 + Math.sin(z * 1.1 + x * 0.6) * 1.7) + Math.sin(z * 1.9 + Math.sin(x * 0.9 + y * 1.2) * 1.5)) / 3; }

export interface SdfMesh { pos: number[]; nor: number[]; idx: number[] }

/** One vertex per surface cell, pulled onto the surface; quads join neighbouring cells. */
export function surfaceNets(f: Field, min: N3, max: N3, step: number): SdfMesh {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1, ny = Math.ceil((max[1] - min[1]) / step) + 1, nz = Math.ceil((max[2] - min[2]) / step) + 1, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i: number, j: number, k: number): number => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], C = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const, e = step * 0.35;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k); let m = 0; for (let c = 0; c < 8; c++) if (v[o + C[c]!]! < 0) m |= 1 << c;
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) { if (((m >> a) & 1) === ((m >> b) & 1)) continue; const p = v[o + C[a]!]!, q = v[o + C[b]!]!, t = p / (p - q); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    let X = min[0] + (i + x / n) * step, Y = min[1] + (j + y / n) * step, Z = min[2] + (k + z / n) * step, gx = 0, gy = 0, gz = 0;
    for (let r = 0; r < 2; r++) {
      gx = f(X + e, Y, Z) - f(X - e, Y, Z); gy = f(X, Y + e, Z) - f(X, Y - e, Z); gz = f(X, Y, Z + e) - f(X, Y, Z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      const d = Math.max(-step * 0.5, Math.min(step * 0.5, f(X, Y, Z))) * 0.9; X -= gx * d; Y -= gy * d; Z -= gz * d;
    }
    id[o] = pos.length / 3; pos.push(X, Y, Z); nor.push(gx, gy, gz);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), s = v[o]! < 0;
    for (const [d, a, b] of [[1, nx, nx * ny], [nx, nx * ny, 1], [nx * ny, 1, nx]] as const) {
      const t = v[o + d]! < 0; if (s === t) continue;
      const p = id[o]!, q = id[o - a]!, r = id[o - a - b]!, w = id[o - b]!; if (p < 0 || q < 0 || r < 0 || w < 0) continue;
      if (s) idx.push(p, q, r, p, r, w); else idx.push(p, r, q, p, w, r);
    }
  }
  return { pos, nor, idx };
}

/**
 * Collapses short edges in flat areas until the mesh has about `target` triangles.
 * `keep(i)` returns extra cost for vertices that must not move (borders, seams between materials).
 */
export function decimate(m: SdfMesh, target: number, keep: (i: number) => number = () => 0): SdfMesh {
  const n = m.pos.length / 3, P = Float64Array.from(m.pos), N = Float64Array.from(m.nor), remap = new Int32Array(n).map((_, i) => i), root = (i: number): number => { while (remap[i] !== i) { remap[i] = remap[remap[i]!]!; i = remap[i]!; } return i; };
  let tris = m.idx.slice(); const K = Float64Array.from({ length: n }, (_, i) => keep(i));
  for (let pass = 0; pass < 40 && tris.length / 3 > target * 1.02; pass++) {
    const edges: [number, number, number][] = [];
    for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const a = tris[t + e]!, b = tris[t + ((e + 1) % 3)]!; if (a > b) continue; const dx = P[a * 3]! - P[b * 3]!, dy = P[a * 3 + 1]! - P[b * 3 + 1]!, dz = P[a * 3 + 2]! - P[b * 3 + 2]!, l2 = dx * dx + dy * dy + dz * dz, dn = 1 - (N[a * 3]! * N[b * 3]! + N[a * 3 + 1]! * N[b * 3 + 1]! + N[a * 3 + 2]! * N[b * 3 + 2]!); edges.push([l2 * (0.03 + dn * 6) + (K[a]! + K[b]!) * l2, a, b]); }
    edges.sort((x, y) => x[0] - y[0]);
    const used = new Uint8Array(n), want = Math.max(1, Math.min(edges.length * 0.12, (tris.length / 3 - target) / 2 + 1)); let done = 0;
    // fans around each vertex, to refuse collapses that would fold the surface over
    const fan = new Map<number, number[]>(); for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const a = tris[t + e]!; const l = fan.get(a); if (l) l.push(t); else fan.set(a, [t]); }
    for (const [, a, b] of edges) {
      if (done >= want) break; if (used[a] || used[b]) continue;
      const w = K[a]! > K[b]! ? 0 : K[b]! > K[a]! ? 1 : 0.5, x = P[a * 3]! * (1 - w) + P[b * 3]! * w, y = P[a * 3 + 1]! * (1 - w) + P[b * 3 + 1]! * w, z = P[a * 3 + 2]! * (1 - w) + P[b * 3 + 2]! * w; let ok = true;
      for (const v of [a, b]) for (const t of fan.get(v) ?? []) {
        const i = tris[t]!, j = tris[t + 1]!, k = tris[t + 2]!; if ((i === a || j === a || k === a) && (i === b || j === b || k === b)) continue;
        const q = [i, j, k].map((s) => (s === a || s === b ? [x, y, z] : [P[s * 3]!, P[s * 3 + 1]!, P[s * 3 + 2]!])) as [number[], number[], number[]], ux = q[1][0]! - q[0][0]!, uy = q[1][1]! - q[0][1]!, uz = q[1][2]! - q[0][2]!, vx = q[2][0]! - q[0][0]!, vy = q[2][1]! - q[0][1]!, vz = q[2][2]! - q[0][2]!, cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, l = Math.hypot(cx, cy, cz);
        if (l < 1e-9 || (cx * N[i * 3]! + cy * N[i * 3 + 1]! + cz * N[i * 3 + 2]!) / l < 0.25) { ok = false; break; }
      }
      if (!ok) continue;
      P[a * 3] = x; P[a * 3 + 1] = y; P[a * 3 + 2] = z; let nx = N[a * 3]! + N[b * 3]!, ny = N[a * 3 + 1]! + N[b * 3 + 1]!, nz = N[a * 3 + 2]! + N[b * 3 + 2]!; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; N[a * 3] = nx; N[a * 3 + 1] = ny; N[a * 3 + 2] = nz; K[a] = Math.max(K[a]!, K[b]!);
      remap[b] = a; used[a] = used[b] = 1; for (const v of [a, b]) for (const t of fan.get(v) ?? []) { used[tris[t]!] = 1; used[tris[t + 1]!] = 1; used[tris[t + 2]!] = 1; } done++;
    }
    if (!done) break;
    const next: number[] = []; for (let t = 0; t < tris.length; t += 3) { const a = root(tris[t]!), b = root(tris[t + 1]!), c = root(tris[t + 2]!); if (a !== b && b !== c && a !== c) next.push(a, b, c); } tris = next;
  }
  const map = new Int32Array(n).fill(-1), pos: number[] = [], nor: number[] = []; const idx = tris.map((i) => { if (map[i]! < 0) { map[i] = pos.length / 3; pos.push(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!); nor.push(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!); } return map[i]!; });
  return { pos, nor, idx };
}
