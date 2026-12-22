import { cross, dot, norm, sub, v3, type V3 } from './vec.ts';

/**
 * A convex solid stored as outward planes (n·p <= d inside). Face planes come first, followed by the
 * bevel planes that make axis-aligned hull sweeps against it exact.
 */
export interface Brush {
  id: number;
  planes: Float64Array;
  faceCount: number;
  planeCount: number;
  mins: V3;
  maxs: V3;
  contents: number;
  surface: number;
  /** Index of the map object it belongs to, or of a dynamic entity. */
  owner: number;
  enabled: boolean;
}

const AXES = [v3(1, 0, 0), v3(0, 1, 0), v3(0, 0, 1)];

/** Builds a brush from a convex polyhedron: vertices plus faces listed counter-clockwise from outside. */
export function brushFromPoly(
  verts: V3[], faces: number[][], contents: number, surface: number, owner = -1,
): Brush {
  const mins = v3(Infinity, Infinity, Infinity), maxs = v3(-Infinity, -Infinity, -Infinity);
  let cx = 0, cy = 0, cz = 0;
  for (const v of verts) {
    mins.x = Math.min(mins.x, v.x); mins.y = Math.min(mins.y, v.y); mins.z = Math.min(mins.z, v.z);
    maxs.x = Math.max(maxs.x, v.x); maxs.y = Math.max(maxs.y, v.y); maxs.z = Math.max(maxs.z, v.z);
    cx += v.x; cy += v.y; cz += v.z;
  }
  const centre = v3(cx / verts.length, cy / verts.length, cz / verts.length);
  const planes: { n: V3; d: number }[] = [];
  const push = (n: V3): boolean => {
    let d = -Infinity;
    for (const v of verts) d = Math.max(d, dot(n, v));
    for (const p of planes) if (dot(p.n, n) > 0.99999) return false;
    planes.push({ n, d });
    return true;
  };
  for (const f of faces) {
    // Newell normal: robust for quads that are planar only up to rounding.
    const n = v3();
    for (let i = 0; i < f.length; i++) {
      const a = verts[f[i]!]!, b = verts[f[(i + 1) % f.length]!]!;
      n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y);
    }
    let u = norm(n);
    if (dot(u, sub(verts[f[0]!]!, centre)) < 0) u = v3(-u.x, -u.y, -u.z);
    push(u);
  }
  const faceCount = planes.length;
  for (const a of AXES) { push(a); push(v3(-a.x, -a.y, -a.z)); }
  // Edge x axis planes complete the Minkowski sum with a box.
  const seen = new Set<string>();
  for (const f of faces) {
    for (let i = 0; i < f.length; i++) {
      const ia = f[i]!, ib = f[(i + 1) % f.length]!;
      const key = ia < ib ? `${ia},${ib}` : `${ib},${ia}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const e = sub(verts[ib]!, verts[ia]!);
      for (const ax of AXES) {
        const n = cross(e, ax);
        if (n.x * n.x + n.y * n.y + n.z * n.z < 1e-6) continue;
        for (const s of [1, -1]) {
          const u = norm(v3(n.x * s, n.y * s, n.z * s));
          const d = dot(u, verts[ia]!);
          let supporting = true;
          for (const v of verts) if (dot(u, v) > d + 1e-3) { supporting = false; break; }
          if (supporting) push(u);
        }
      }
    }
  }
  const arr = new Float64Array(planes.length * 4);
  planes.forEach((p, i) => { arr[i * 4] = p.n.x; arr[i * 4 + 1] = p.n.y; arr[i * 4 + 2] = p.n.z; arr[i * 4 + 3] = p.d; });
  return { id: -1, planes: arr, faceCount, planeCount: planes.length, mins, maxs, contents, surface, owner, enabled: true };
}

export const BOX_FACES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];

/** Vertices of a (possibly rotated) box in the order BOX_FACES expects. */
export function boxVerts(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): V3[] {
  return [v3(x0, y0, z0), v3(x1, y0, z0), v3(x1, y1, z0), v3(x0, y1, z0), v3(x0, y0, z1), v3(x1, y0, z1), v3(x1, y1, z1), v3(x0, y1, z1)];
}

export function boxBrush(
  x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
  contents: number, surface: number, owner = -1,
): Brush {
  const planes = new Float64Array([1, 0, 0, x1, -1, 0, 0, -x0, 0, 1, 0, y1, 0, -1, 0, -y0, 0, 0, 1, z1, 0, 0, -1, -z0]);
  return {
    id: -1, planes, faceCount: 6, planeCount: 6, mins: v3(x0, y0, z0), maxs: v3(x1, y1, z1),
    contents, surface, owner, enabled: true,
  };
}
