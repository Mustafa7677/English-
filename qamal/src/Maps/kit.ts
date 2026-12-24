/**
 * Architecture kit: everything that turns plain walls into buildings — portals, carved doors, lattice
 * windows, shutters, balconies, cornices, domes, arcades and roofs. All original designs.
 */
import { Rng } from '../Engine/random.ts';
import { material } from '../Materials/library.ts';
import { catenary, matMul, matTranslate, rounded, type Mat, type MeshKit, type P2, type RGB } from '../Models/meshKit.ts';
import { BOX_FACES, brushFromPoly } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { archParts, archProfile } from './arch.ts';
import { MapBuilder, OPENING_DECOR, skin, wallFrame, type Opening, type Skin, type SkinLike } from './builder.ts';
import { stoneColumn, woodColumn } from './props.ts';

// ---------------------------------------------------------------- openings

/** Outline of an opening from the bottom-left corner, over the top, to the bottom-right corner. */
function outline(q: Opening, g: { v0: number; v1: number; spring: number; rise: number }, seg = 12): P2[] {
  const x0 = q.at - q.w / 2, x1 = q.at + q.w / 2;
  if (!q.arch) return [[x0, g.v0], [x0, g.v1], [x1, g.v1], [x1, g.v0]];
  const pts: P2[] = [[x0, g.v0]];
  for (let i = 0; i <= seg; i++) { const t = -1 + (2 * i) / seg; pts.push([q.at + (t * q.w) / 2, g.spring + g.rise * archProfile(q.arch, t)]); }
  pts.push([x1, g.v0]);
  return pts;
}

/** Bevelled moulding following an open outline, protruding from y1 to y0 (more negative is further out). */
export function band(k: MeshKit, path: readonly P2[], w: number, y0: number, y1: number, bev = 0.6, inner = 0): void {
  const n = path.length;
  const mit = path.map((p, i) => {
    const a = path[i - 1], c = path[i + 1];
    const d0 = a ? unit(p[0] - a[0], p[1] - a[1]) : null, d1 = c ? unit(c[0] - p[0], c[1] - p[1]) : null;
    const n0 = d0 ? [-d0[1], d0[0]] : null, n1 = d1 ? [-d1[1], d1[0]] : null;
    if (!n0) return n1!; if (!n1) return n0;
    const m = [n0[0]! + n1[0]!, n0[1]! + n1[1]!], s = Math.max(0.3, 1 + n0[0]! * n1[0]! + n0[1]! * n1[1]!);
    return [m[0]! / s, m[1]! / s];
  });
  const at = (i: number, o: number, y: number): V3 => v3(path[i]![0] + mit[i]![0]! * o, y, path[i]![1] + mit[i]![1]! * o);
  const F = v3(0, -1, 0);
  for (let i = 0; i < n - 1; i++) {
    const a = mit[i]!, b = mit[i + 1]!, la = Math.hypot(a[0]!, a[1]!), lb = Math.hypot(b[0]!, b[1]!);
    const Oa = v3(a[0]! / la, 0, a[1]! / la), Ob = v3(b[0]! / lb, 0, b[1]! / lb), Ia = v3(-Oa.x, 0, -Oa.z), Ib = v3(-Ob.x, 0, -Ob.z);
    k.smoothQuad([at(i, w - bev, y0), at(i, inner + bev, y0), at(i + 1, inner + bev, y0), at(i + 1, w - bev, y0)], [F, F, F, F]);
    k.smoothQuad([at(i, inner + bev, y0), at(i, inner, y0 + bev), at(i + 1, inner, y0 + bev), at(i + 1, inner + bev, y0)], [F, Ia, Ib, F], 1);
    k.smoothQuad([at(i, w, y0 + bev), at(i, w - bev, y0), at(i + 1, w - bev, y0), at(i + 1, w, y0 + bev)], [Oa, F, F, Ob], 1);
    k.smoothQuad([at(i, inner, y0 + bev), at(i, inner, y1), at(i + 1, inner, y1), at(i + 1, inner, y0 + bev)], [Ia, Ia, Ib, Ib]);
    k.smoothQuad([at(i, w, y1), at(i, w, y0 + bev), at(i + 1, w, y0 + bev), at(i + 1, w, y1)], [Oa, Oa, Ob, Ob]);
  }
}
const unit = (x: number, y: number): [number, number] => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

/** Fills an arched or square region with a flat panel at depth y. */
function panel(k: MeshKit, q: Opening, g: { v0: number; v1: number; spring: number; rise: number }, y: number, inset = 0): void {
  const seg = q.arch ? archParts(q.w) : 1, x0 = q.at - q.w / 2 + inset, x1 = q.at + q.w / 2 - inset, w = x1 - x0;
  const top = (t: number): number => (q.arch ? g.spring + g.rise * archProfile(q.arch, -1 + 2 * t) : g.v1) - inset;
  for (let i = 0; i < seg; i++) {
    const a = i / seg, b = (i + 1) / seg;
    k.poly([v3(x0 + w * a, y, g.v0 + inset), v3(x0 + w * b, y, g.v0 + inset), v3(x0 + w * b, y, Math.max(g.v0 + inset + 0.05, top(b))), v3(x0 + w * a, y, Math.max(g.v0 + inset + 0.05, top(a)))], v3(0, -1, 0));
  }
}

/** Diagonal wooden lattice clipped to the opening. */
function lattice(k: MeshKit, q: Opening, g: { v0: number; v1: number; spring: number; rise: number }, y: number, gap: number, tint: RGB): void {
  const x0 = q.at - q.w / 2, x1 = q.at + q.w / 2;
  const inside = (x: number, z: number): boolean => {
    if (x < x0 || x > x1 || z < g.v0) return false;
    if (!q.arch || z <= g.spring) return z <= (q.arch ? g.spring : g.v1);
    return z <= g.spring + g.rise * archProfile(q.arch, ((x - q.at) * 2) / q.w);
  };
  const h = g.v1 - g.v0, t = 0.9;
  k.with({ mat: 'beam', tint }, () => {
    for (const s of [1, -1]) {
      for (let c = -h; c < q.w + h; c += gap * Math.SQRT2) {
        // line x = x0 + c + s*(z - v0) (or mirrored)
        let za = NaN, zb = NaN;
        for (let z = g.v0; z <= g.v1; z += 1) {
          const x = s > 0 ? x0 + c - h + (z - g.v0) + h * 0 : x0 + c - (z - g.v0);
          if (inside(x, z)) { if (Number.isNaN(za)) za = z; zb = z; }
        }
        if (Number.isNaN(za) || zb - za < 2) continue;
        const X = (z: number): number => (s > 0 ? x0 + c - h + (z - g.v0) : x0 + c - (z - g.v0));
        const a = v3(X(za), y + (s > 0 ? 0 : 0.35), za), b = v3(X(zb), y + (s > 0 ? 0 : 0.35), zb);
        const d = Math.SQRT1_2 * t, nx = s > 0 ? -d : d, nz = d;
        const p = [v3(a.x + nx, a.y, a.z + nz), v3(a.x - nx, a.y, a.z - nz), v3(b.x - nx, b.y, b.z - nz), v3(b.x + nx, b.y, b.z + nz)];
        const front = s > 0 ? [p[0]!, p[1]!, p[2]!, p[3]!] : [p[1]!, p[0]!, p[3]!, p[2]!];
        k.poly(front, v3(0, -1, 0));
        for (const [i, j] of [[1, 2], [3, 0]] as const) {
          const e0 = p[i]!, e1 = p[j]!, m = s > 0 ? 1 : -1;
          const q4 = [v3(e0.x, e0.y, e0.z), v3(e0.x, e0.y + 1.6, e0.z), v3(e1.x, e1.y + 1.6, e1.z), v3(e1.x, e1.y, e1.z)];
          k.poly(m > 0 ? q4 : [q4[3]!, q4[2]!, q4[1]!, q4[0]!]);
        }
      }
    }
  });
}

function doorLeaf(k: MeshKit, x0: number, x1: number, z0: number, z1: number, y: number, tint: RGB, side: 1 | -1, ornate: boolean): void {
  const w = x1 - x0, n = Math.max(2, Math.round(w / 9));
  k.with({ mat: 'wood', tint, uv: 0.9 }, () => { for (let i = 0; i < n; i++) k.box(x0 + (w * i) / n + 0.12, y, z0, x0 + (w * (i + 1)) / n - 0.12, y + 2.2, z1, 0.35); });
  k.with({ mat: 'beam', tint: [tint[0] * 0.9, tint[1] * 0.9, tint[2] * 0.9] }, () => {
    k.box(x0, y - 1.1, z0, x0 + 4, y, z1, 0.4); k.box(x1 - 4, y - 1.1, z0, x1, y, z1, 0.4);
    for (const t of ornate ? [0, 0.36, 0.7, 1] : [0, 0.5, 1]) { const z = z0 + (z1 - z0 - 5) * t; k.box(x0 + 4, y - 1.1, z, x1 - 4, y, z + 5, 0.4); }
    if (ornate) for (const [a, b] of [[0.06, 0.33], [0.42, 0.67], [0.76, 0.96]] as const) {
      const za = z0 + (z1 - z0) * a, zb = z0 + (z1 - z0) * b, cx = (x0 + x1) / 2, r = Math.min(w / 2 - 7, (zb - za) / 2 - 1);
      if (r > 3) k.at(cx, y - 0.2, (za + zb) / 2, () => k.rot('x', 90, () => { k.tube(r, r - 1.4, 0, 0.9, 8, 0.2); k.rot('z', 22.5, () => k.tube(r * 0.62, r * 0.62 - 1.1, 0, 1.1, 8, 0.2)); k.cyl(r * 0.24, 0, 1.4, 8, 0.3); }));
    }
  });
  k.with({ mat: 'steel', tint: [0.42, 0.36, 0.3] }, () => {
    for (const t of [0.16, 0.82]) { const z = z0 + (z1 - z0) * t; k.box(side > 0 ? x0 : x1, y - 1.6, z, side > 0 ? x0 + w * 0.72 : x1 - w * 0.72, y - 1.05, z + 3, 0.2); for (let i = 1; i < 5; i++) { const x = side > 0 ? x0 + w * 0.16 * i : x1 - w * 0.16 * i; k.ball(x, y - 1.6, z + 1.5, 0.8, 0.8, 0.8, 6, 4); } }
    const hx = side > 0 ? x1 - 5.5 : x0 + 5.5, hz = z0 + (z1 - z0) * 0.46;
    k.at(hx, y - 1.4, hz, () => k.rot('x', 90, () => { k.cyl(2.2, 0, 0.8, 10); k.at(0, -2.6, 1, () => k.tube(2.8, 2.1, 0, 0.7, 12)); }));
  });
}

function shutters(k: MeshKit, q: Opening, z0: number, z1: number, tint: RGB, open: number): void {
  const w = q.w / 2;
  for (const s of [-1, 1]) {
    k.at(q.at + s * (q.w / 2), -0.6, 0, () => k.rot('z', s * open, () => {
      const a = s > 0 ? -w + 0.3 : 0, b = s > 0 ? 0 : w - 0.3;
      k.with({ mat: 'wood', tint, uv: 0.8 }, () => {
        k.box(a, -1.6, z0, a + 2.6, 0, z1, 0.35); k.box(b - 2.6, -1.6, z0, b, 0, z1, 0.35);
        for (const z of [z0, (z0 + z1) / 2 - 1.3, z1 - 2.6]) k.box(a + 2.6, -1.6, z, b - 2.6, 0, z + 2.6, 0.35);
        const n = Math.floor((z1 - z0) / 3.4);
        for (let i = 1; i < n; i++) { const z = z0 + i * 3.4; k.poly([v3(a + 2.4, -1.3, z - 1.4), v3(b - 2.4, -1.3, z - 1.4), v3(b - 2.4, -0.3, z + 1.7), v3(a + 2.4, -0.3, z + 1.7)]); k.poly([v3(b - 2.4, -0.1, z - 1.4), v3(a + 2.4, -0.1, z - 1.4), v3(a + 2.4, -0.2, z + 1.7), v3(b - 2.4, -0.2, z + 1.7)]); }
      });
    }));
  }
}

OPENING_DECOR.fn = (_b, k, frame, q, g) => {
  const tint = q.tint ?? [1, 1, 1], ft = q.frameTint ?? (q.frame === 'carved' ? [1.32, 1.3, 1.22] : [1, 1, 1]), w = q.w, x0 = q.at - w / 2, x1 = q.at + w / 2, y = g.deep;
  const sash = (t: RGB) => k.with({ mat: 'beam', tint: t }, () => {
    band(k, outline(q, g).map(([a, b]) => [a, b] as P2), 0, y - 3.4, y - 0.1, 0.4, -3);
    k.box(x0, y - 3.4, g.v0, x1, y - 0.2, g.v0 + 3, 0.4);
    k.box(q.at - 1.1, y - 2.6, g.v0 + 2, q.at + 1.1, y - 0.3, (q.arch ? g.v1 : g.v1) - 2, 0.3);
    const rows = Math.max(1, Math.round((g.spring - g.v0) / 26));
    for (let i = 1; i <= rows; i++) { const z = g.v0 + ((g.spring - g.v0) * i) / (q.arch ? rows : rows + 1); k.box(x0 + 2, y - 2.6, z - 0.9, x1 - 2, y - 0.3, z + 0.9, 0.3); }
  });
  k.push(frame, () => {
    switch (q.fill) {
      case 'window': case 'glass': {
        if (q.fill === 'window') k.with({ mat: 'darkglass' }, () => panel(k, q, g, y - 0.2));
        sash(tint); break;
      }
      case 'lattice':
        k.with({ mat: 'darkglass' }, () => panel(k, q, g, y - 0.2));
        lattice(k, q, g, y - 3.4, 6.5, tint);
        k.with({ mat: 'beam', tint }, () => { band(k, outline(q, g), 0, y - 4.6, y - 0.1, 0.4, -2.6); k.box(x0, y - 4.6, g.v0, x1, y - 0.2, g.v0 + 2.6, 0.4); });
        break;
      case 'shutter':
        k.with({ mat: 'darkglass' }, () => panel(k, q, g, y - 0.2));
        if (q.extra?.includes('sash')) sash([2.2, 2.3, 2.3]); else k.with({ mat: 'beam', tint }, () => band(k, outline(q, g), 0, y - 3, y - 0.1, 0.4, -2.4));
        shutters(k, q, g.v0 + 0.6, q.arch ? g.spring + g.rise * 0.2 : g.v1 - 0.6, tint, q.open ?? 0);
        break;
      case 'door': case 'gate': {
        const top = q.arch ? g.spring : g.v1 - 3, orn = q.fill === 'door';
        // dark wood behind the leaves, or daylight would shine through between the planks
        k.with({ mat: 'beam', tint: [0.16, 0.13, 0.1] }, () => panel(k, { ...q, arch: undefined }, { ...g, v1: q.arch ? g.spring : g.v1 }, y - 0.2));
        if (q.arch) { k.with({ mat: 'darkglass' }, () => panel(k, { ...q }, { ...g, v0: g.spring }, y - 0.4)); lattice(k, q, { ...g, v0: g.spring }, y - 2.4, 6, tint); k.with({ mat: 'beam', tint }, () => k.box(x0, y - 4, g.spring - 3, x1, y - 0.2, g.spring + 3, 0.5)); }
        k.with({ mat: 'beam', tint }, () => band(k, outline(q, g), 0, y - 4.4, y - 0.1, 0.5, -3.4));
        if (w > 44) { doorLeaf(k, x0 + 3.2, q.at - 0.2, g.v0 + 0.6, top - 2, y - 3, tint, 1, orn); doorLeaf(k, q.at + 0.2, x1 - 3.2, g.v0 + 0.6, top - 2, y - 3, tint, -1, orn); } else doorLeaf(k, x0 + 3.2, x1 - 3.2, g.v0 + 0.6, top - 2, y - 3, tint, 1, orn);
        break;
      }
      case 'metaldoor':
        k.with({ mat: 'metalpaint', tint }, () => {
          k.box(x0, y - 2, g.v0, x1, y - 0.2, g.v1, 0.5);
          const n = w > 60 ? 2 : 1;
          for (let i = 0; i < n; i++) { const a = x0 + (w * i) / n + 3, b = x0 + (w * (i + 1)) / n - 3; for (const [c, d] of [[0.06, 0.46], [0.52, 0.94]] as const) { const za = g.v0 + (g.v1 - g.v0) * c, zb = g.v0 + (g.v1 - g.v0) * d; k.box(a, y - 3, za, b, y - 2, zb, 0.7); k.box(a + 3, y - 2.6, za + 3, b - 3, y - 3.4, zb - 3, 0.5); } }
        });
        k.with({ mat: 'steel' }, () => { const hx = w > 60 ? q.at - 7 : x1 - 8; k.box(hx - 1.4, y - 4.6, g.v0 + 40, hx + 1.4, y - 2, g.v0 + 47, 0.4); k.at(hx, y - 5, g.v0 + 43.6, () => k.rot('y', 90, () => k.cyl(0.8, -4.6, 1, 8))); });
        break;
      case 'grille':
        // an unlit room behind the bars
        if (q.extra?.includes('dark')) k.with({ mat: 'plaster', tint: [0.05, 0.044, 0.038] }, () => panel(k, q, g, y - 0.2));
        k.with({ mat: 'steel', tint: [0.3, 0.27, 0.25] }, () => { const n = Math.round(w / 6.5); for (let i = 1; i < n; i++) k.at(x0 + (w * i) / n, y - 2, 0, () => k.cyl(0.62, g.v0, q.arch ? g.spring + g.rise * archProfile(q.arch, -1 + (2 * i) / n) : g.v1, 6)); for (let z = g.v0 + 12; z < g.v1 - 4; z += 20) k.box(x0, y - 2.6, z, x1, y - 1.4, z + 1.2); });
        break;
      case 'blind':
        k.with({ mat: 'plaster', tint }, () => panel(k, q, g, y - 0.1));
        break;
      case 'tiles':
        k.with({ mat: 'ceramic', tint, uv: 1 }, () => panel(k, q, g, y - 0.1));
        break;
      case 'cloth':
        k.with({ mat: 'plaster', tint: [0.05, 0.044, 0.038] }, () => panel(k, q, g, y - 0.1));
        k.with({ mat: 'fabric', tint }, () => { const n = 9; for (let i = 0; i < n; i++) { const a = x0 + (w * i) / n, b = x0 + (w * (i + 1)) / n, ya = y - 2 - Math.sin(i * 1.7) * 1.4, yb = y - 2 - Math.sin((i + 1) * 1.7) * 1.4; k.poly([v3(a, ya, g.v0 + 1), v3(b, yb, g.v0 + 1), v3(b, y - 1, g.v1), v3(a, y - 1, g.v1)]); } });
        break;
      default: break;
    }
    // the street ends at the wall, so every door stands on a step of stone
    if (q.fill && !((q.sill ?? 0) > 0)) k.with({ mat: 'sandstone', tint: [0.86, 0.8, 0.72], uv: 0.8 }, () => k.box(x0 - 0.5, -1.8, g.v0 - 3, x1 + 0.5, y, g.v0 + 1.3, 0.4));
    switch (q.frame) {
      case 'wood': k.with({ mat: 'beam', tint: ft }, () => { band(k, outline(q, g), 5, -1.7, 1, 0.5); if ((q.sill ?? 0) > 0) k.box(x0 - 7, -3.4, g.v0 - 3.2, x1 + 7, 1, g.v0, 0.6); }); break;
      case 'stone': k.with({ mat: 'sandstone', tint: ft, uv: 0.8 }, () => { band(k, outline(q, g), 7.5, -2.4, 1, 0.9); if ((q.sill ?? 0) > 0) k.box(x0 - 10, -4.6, g.v0 - 5, x1 + 10, 1, g.v0, 0.9); if (q.arch) k.at(q.at, 0, g.v1, () => k.extrude([[-4.6, -1], [4.6, -1], [6.4, 11], [-6.4, 11]], -4, 1, { bevel: 0.8 })); }); break;
      case 'voussoir': {
        const pts = outline(q, g, 16).slice(1, -1), n = Math.max(7, Math.round((pts.length * w) / 130) | 1);
        for (let i = 0; i < n; i++) {
          const f = (t: number): P2 => { const x = t * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(x)), u = x - a; return [pts[a]![0] * (1 - u) + pts[a + 1]![0] * u, pts[a]![1] * (1 - u) + pts[a + 1]![1] * u]; };
          const p = [0, 0.5, 1].map((u) => f((i + 0.025 + 0.95 * u) / n)), o = (i * 2 + 1 === n ? 15 : 11) + (i % 2) * 1.5;
          k.with({ mat: 'sandstone', tint: ft.map((c) => c * (0.9 + ((i * 37) % 11) * 0.02)) as unknown as RGB, uv: 0.7 }, () => band(k, p, o, -2.2 - (i % 2) * 0.5, 1, 0.7));
        }
        k.with({ mat: 'sandstone', tint: ft }, () => { for (const x of [x0, x1]) k.box(x - (x === x0 ? 12 : -1), -3, g.spring - 6, x + (x === x0 ? 1 : 12), 1, g.spring, 0.8); });
        break;
      }
      case 'portal': {
        // Tall rectangular portal with a glazed-tile border: the signature of the caravan city.
        const s = Math.max(16, w * 0.17), top = Math.max(26, w * 0.26), px0 = x0 - s, px1 = x1 + s, pz = g.v1 + top;
        const rim: P2[] = [[px0 + 5, g.v0], [px0 + 5, pz - 5], [px1 - 5, pz - 5], [px1 - 5, g.v0]];
        k.with({ mat: 'sandstone', tint: ft, uv: 0.8 }, () => { band(k, rim, 9, -7, 1, 1); band(k, outline(q, g, 16), 4, -4, 1, 0.8); k.box(px0 - 7, -9, pz + 3.4, px1 + 7, 1, pz + 9, 1); k.box(px0 - 4.5, -8, pz + 9, px1 + 4.5, 1, pz + 12, 0.8); });
        k.with({ mat: 'ceramic', uv: 1 }, () => {
          // spandrel panel around the arch
          const seg = 14, e = 4;
          const X0 = px0 + 5, X1 = px1 - 5, Z1 = pz - 5, yy = -2.4;
          const f = v3(0, -1, 0);
          k.poly([v3(X0, yy, g.v0 + 40), v3(x0 - e, yy, g.v0 + 40), v3(x0 - e, yy, g.spring), v3(X0, yy, g.spring)], f);
          k.poly([v3(x1 + e, yy, g.v0 + 40), v3(X1, yy, g.v0 + 40), v3(X1, yy, g.spring), v3(x1 + e, yy, g.spring)], f);
          k.poly([v3(X0, yy, g.spring), v3(x0 - e, yy, g.spring), v3(x0 - e, yy, Z1), v3(X0, yy, Z1)], f);
          k.poly([v3(x1 + e, yy, g.spring), v3(X1, yy, g.spring), v3(X1, yy, Z1), v3(x1 + e, yy, Z1)], f);
          const W = w + 2 * e;
          for (let i = 0; i < seg; i++) { const a = -1 + (2 * i) / seg, b = -1 + (2 * (i + 1)) / seg, za = g.spring + (g.rise + e) * archProfile(q.arch, a), zb = g.spring + (g.rise + e) * archProfile(q.arch, b); k.poly([v3(q.at + (a * W) / 2, yy, za), v3(q.at + (b * W) / 2, yy, zb), v3(q.at + (b * W) / 2, yy, Z1), v3(q.at + (a * W) / 2, yy, Z1)], f); }
        });
        k.with({ mat: 'sandstone', tint: ft }, () => { k.box(px0 + 5, -4, g.v0, x0 - 4, 0, g.v0 + 40, 0.8); k.box(x1 + 4, -4, g.v0, px1 - 5, 0, g.v0 + 40, 0.8); });
        break;
      }
      case 'metal': k.with({ mat: 'metalpaint', tint: ft }, () => band(k, outline(q, g), 3, -1.2, 1, 0.4)); break;
      case 'carved': k.with({ mat: 'metalpaint', tint: ft, uv: 0.8 }, () => {
        // sawn boards around the windows of timber towns: a head like a low roof with a row of teeth, below the sill an apron of scallops
        band(k, outline(q, g), 6.5, -2, 1, 0.5); const a = x0 - 10, c = x1 + 10, z = g.v1 + 5.5, m = q.at;
        k.box(a - 2, -4.4, z, c + 2, 1, z + 3, 0.5); k.extrude([[a, z + 3], [c, z + 3], [c - 2, z + 7], [m + w * 0.2, z + 10], [m + 5, z + 17], [m - 5, z + 17], [m - w * 0.2, z + 10], [a + 2, z + 7]], -3, 1, { bevel: 0.5 }); k.at(m, -3, z + 9.6, () => k.rot('x', 90, () => k.cyl(2.8, 0, 1.4, 8, 0.3)));
        const n = Math.max(4, Math.round((w + 16) / 6.5)); for (let i = 0; i < n; i++) { const x = a + 2 + ((c - a - 4) * (i + 0.5)) / n; k.box(x - 1.5, -3.6, z - 3, x + 1.5, 1, z, 0); }
        if ((q.sill ?? 0) > 0) { k.box(a - 1, -4.6, g.v0 - 6, c + 1, 1, g.v0 - 2.6, 0.6); const e = Math.max(3, Math.round((w + 12) / 11)), s = (c - a - 6) / e; k.box(a + 3, -2, g.v0 - 9.4, c - 3, 1, g.v0 - 6, 0); for (let i = 0; i < e; i++) { const x = a + 3 + s * i; k.poly([v3(x, -1.8, g.v0 - 9.4), v3(x + s * 0.28, -1.8, g.v0 - 12.6), v3(x + s * 0.5, -1.8, g.v0 - 13.8), v3(x + s * 0.72, -1.8, g.v0 - 12.6), v3(x + s, -1.8, g.v0 - 9.4)], v3(0, -1, 0)); } }
      }); break;
      default: break;
    }
  });
};

// ---------------------------------------------------------------- building styles

export interface BuildStyle {
  wall: Skin; roof: SkinLike; trim: { mat: string; tint: RGB };
  parapet: number; cornice: 'step' | 'dentil' | 'beams' | 'tile' | 'none' | 'metal' | 'merlon' | 'lace';
  window: { w: number; h: number; sill: number; arch?: Opening['arch']; fills: string[]; frame?: string; frameTint?: RGB; tints: RGB[] };
  door: { w: number; h: number; arch?: Opening['arch']; fill: string; frame?: string; frameTint?: RGB; tints: RGB[] };
  floorH: number; spacing: number; /** Windows of full size look at the street already from the ground floor, as in a dwelling that hides nothing. */ homely?: boolean; quoins?: boolean; /** What the corners of a wooden house show: boards, or the ends of its logs. */ corner?: 'boards' | 'logs'; clutter?: 'desert' | 'village' | 'none';
}
export type SideSpec = null | 'plain' | 'auto' | {
  ops?: Opening[]; auto?: boolean; ground?: number; avoid?: [number, number][]; doors?: boolean; skin?: Skin; low?: boolean;
  /** How far the street lies above `ground` at a distance from the start of the wall. */
  rise?: (at: number) => number;
};

/** Solid building mass with a dressed facade on each visible side. */
export function building(b: MapBuilder, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, st: BuildStyle,
  sides: { n?: SideSpec; s?: SideSpec; e?: SideSpec; w?: SideSpec } = {}, o: { roof?: boolean; clutter?: boolean; solid?: boolean } = {}): void {
  const top = z1 + st.parapet;
  if (o.solid !== false) b.object('building', x0, y0, z0, x1, y1, top, st.wall.mat, () => b.boxB(x0, y0, z0, x1, y1, top, st.wall.mat));
  const run: [SideSpec | undefined, number, number, number, number][] = [
    [sides.s, x0, y0, x1, y0], [sides.e, x1, y0, x1, y1], [sides.n, x1, y1, x0, y1], [sides.w, x0, y1, x0, y0],
  ];
  for (const [spec, ax, ay, bx, by] of run) {
    if (spec !== null) { facade(b, ax, ay, bx, by, z0, z1, st, spec); continue; }
    // a side that nobody sees is closed within the mass: the sun would come in there and shine out at the foot of the other walls
    if (o.solid !== false && (ay === by ? y1 - y0 : x1 - x0) > 40) { const f = wallFrame(ax, ay, bx, by), P = (q: number): V3 => v3(f[0]! * q + f[1]! * 14 + f[3]!, f[4]! * q + f[5]! * 14 + f[7]!, z0); b.quad(P(1), v3(f[0]!, f[4]!, 0), v3(0, 0, 1), Math.hypot(bx - ax, by - ay) - 2, z1 - z0, { ...st.wall, plinth: undefined, lm: 256 }); }
  }
  if (o.roof !== false) b.quad(v3(x0, y0, z1), v3(1, 0, 0), v3(0, 1, 0), x1 - x0, y1 - y0, st.roof);
  if (o.clutter !== false && st.clutter && st.clutter !== 'none') roofClutter(b, x0, y0, x1, y1, z1, st.clutter);
}

/** One dressed street front: openings, cornice and parapet. Solid only when asked, since a mass usually stands behind. Tells which openings it has. */
export function facade(b: MapBuilder, ax: number, ay: number, bx: number, by: number, z0: number, z1: number, st: BuildStyle, spec: SideSpec = 'auto', solid = false, t = 12): Opening[] {
  const s = typeof spec === 'object' && spec ? spec : {}, top = z1 + st.parapet;
  const g = s.ground ?? z0, L = Math.hypot(bx - ax, by - ay);
  const ops = [...(s.ops ?? [])];
  if (spec === 'auto' || s.auto) ops.push(...autoFacade(b.rng, L, g, z1, st, s.avoid ?? [], ops, s.doors !== false, !!s.low, s.rise));
  b.wall(ax, ay, bx, by, g, top, { t, out: s.skin ?? st.wall, in: null, openings: ops, cornerA: true, cornerB: true, top: false, solid, kind: 'facade' });
  trimSide(b, ax, ay, bx, by, z1, top, st, g);
  if (st.parapet > 0) {
    const f = wallFrame(ax, ay, bx, by), w = 9;
    const P = (q: number, d: number, z: number): V3 => v3(f[0]! * q + f[1]! * d + f[3]!, f[4]! * q + f[5]! * d + f[7]!, z);
    b.quad(P(L - w, w, z1), v3(-f[0]!, -f[4]!, 0), v3(0, 0, 1), L - 2 * w, st.parapet, { ...st.wall, plinth: undefined }, [false, false, false, true], 0);
    b.detail((ax + bx) / 2, (ay + by) / 2).push(f, () => b.detail((ax + bx) / 2, (ay + by) / 2).with({ mat: st.trim.mat, tint: st.trim.tint, uv: 0.8 }, () => b.detail((ax + bx) / 2, (ay + by) / 2).box(-2, -2.4, top - 0.4, L + 2, w + 1.6, top + 3.4, 0.9)));
  }
  return ops;
}

function roofClutter(b: MapBuilder, x0: number, y0: number, x1: number, y1: number, z: number, kind: string): void {
  const r = b.rng, area = (x1 - x0) * (y1 - y0), n = Math.min(5, Math.floor(area / 50000) + (r.chance(0.5) ? 1 : 0));
  const list = kind === 'desert' ? ['water_tank', 'dish', 'vent', 'ac_unit', 'water_tank', 'rug_stack'] : ['vent', 'dish', 'vent'];
  for (let i = 0; i < n; i++) b.prop(r.pick(list), r.range(x0 + 40, x1 - 40), r.range(y0 + 40, y1 - 40), z, r.int(0, 3) * 90 + r.range(-12, 12), { solid: false });
}

function autoFacade(r: Rng, L: number, g: number, z1: number, st: BuildStyle, avoid: [number, number][], have: Opening[], doors: boolean, low: boolean, rise?: (at: number) => number): Opening[] {
  const out: Opening[] = [], floors = Math.max(1, Math.floor((z1 - g + 30) / st.floorH)), paint = st.window.frameTint ? { frameTint: st.window.frameTint } : {};
  const busy = (a: number, b: number, za: number, zb: number): boolean =>
    avoid.some(([p, q]) => b > p && a < q) || [...have, ...out].some((o) => { const m = 16; const oz = g + (o.sill ?? 0); return b > o.at - o.w / 2 - m && a < o.at + o.w / 2 + m && zb > oz - 14 && za < oz + o.h + 26; });
  /** The street in front of an opening, as far as it lies above the foot of the wall. */
  const foot = (at: number, w: number): [number, number] => (rise ? [rise(at - w / 2), rise(at + w / 2)] : [0, 0]);
  const n = Math.max(0, Math.floor((L - 56) / st.spacing));
  if (n === 0 && L < 90) return out;
  const cols = Math.max(1, n), step = L / cols;
  for (let f = low ? 0 : 0; f < floors; f++) {
    const fill = r.pick(st.window.fills), tint = r.pick(st.window.tints);
    for (let i = 0; i < cols; i++) {
      const at = step * (i + 0.5);
      if (f === 0) {
        if (doors && r.chance(0.3)) {
          const d = st.door, [p, q] = foot(at, d.w + 20), up = Math.max(p, q);
          if (Math.abs(p - q) < 2 && g + up + d.h < z1 - 20 && !busy(at - d.w / 2, at + d.w / 2, g + up, g + up + d.h)) { out.push({ at, w: d.w, h: d.h, ...(up > 0.5 ? { sill: up } : {}), arch: d.arch, fill: d.fill, frame: d.frame, ...(d.frameTint ? { frameTint: d.frameTint } : {}), tint: r.pick(d.tints), depth: 9 }); continue; }
        }
        if (st.homely) {
          const w = st.window.w, h = st.window.h, sill = Math.max(st.window.sill, Math.ceil(Math.max(...foot(at, w))) + 38), kind = r.pick(st.window.fills); if (r.chance(0.07) || g + sill + h > z1 - 16 || busy(at - w / 2, at + w / 2, g + sill, g + sill + h)) continue;
          out.push({ at, w, h, sill, arch: st.window.arch, fill: kind, frame: st.window.frame, ...paint, tint, depth: 9, ...(kind === 'shutter' ? { open: r.range(105, 165), extra: ['sash'] } : {}) }); continue;
        }
        if (r.chance(0.4) || st.window.sill < 40) continue;
        const w = st.window.w * 0.86, h = st.window.h * 0.72, sill = st.floorH * 0.5;
        if (g + sill + h > z1 - 8 || busy(at - w / 2, at + w / 2, g + sill, g + sill + h) || sill < Math.max(...foot(at, w)) + 30) continue;
        out.push({ at, w, h, sill, arch: st.window.arch, fill: 'grille', frame: st.window.frame, ...paint, tint, depth: 7, extra: ['dark'] });
        continue;
      }
      if (r.chance(0.12)) continue;
      const w = st.window.w, h = st.window.h, sill = f * st.floorH + st.window.sill;
      if (g + sill + h > z1 - 10 || busy(at - w / 2, at + w / 2, g + sill, g + sill + h) || sill < Math.max(...foot(at, w)) + 30) continue;
      const kind = r.chance(0.8) ? fill : r.pick(st.window.fills);
      out.push({ at, w, h, sill, arch: st.window.arch, fill: kind, frame: st.window.frame, ...paint, tint, depth: 9, open: r.chance(0.35) ? r.range(20, 150) : 0, ...(kind === 'grille' ? { extra: ['dark'] } : {}) });
    }
  }
  return out;
}

function trimSide(b: MapBuilder, ax: number, ay: number, bx: number, by: number, z1: number, top: number, st: BuildStyle, foot: number): void {
  const L = Math.hypot(bx - ax, by - ay), k = b.detail((ax + bx) / 2, (ay + by) / 2);
  k.push(wallFrame(ax, ay, bx, by), () => k.with({ mat: st.trim.mat, tint: st.trim.tint, uv: 0.8 }, () => {
    const o = 0.02;
    if (st.cornice === 'step') { k.box(-3, -3, z1 - 6, L + 3, 1, z1 - 2, 0.8); k.box(-5, -5, z1 - 2, L + 5, 1, z1 + 2.4, 0.9); }
    if (st.cornice === 'dentil') { k.box(-4, -4, z1 - 2, L + 4, 1, z1 + 2, 0.8); const n = Math.floor(L / 11); for (let i = 0; i < n; i++) { const x = ((i + 0.5) * L) / n; k.box(x - 2.6, -3.6, z1 - 8, x + 2.6, 1, z1 - 2, 0.6); } }
    if (st.cornice === 'tile') { k.box(-3.4, -3.4, z1 - 3, L + 3.4, 1, z1, 0.7); k.with({ mat: 'ceramic' }, () => k.poly([v3(0, -0.6, z1 - 21), v3(L, -0.6, z1 - 21), v3(L, -0.6, z1 - 5), v3(0, -0.6, z1 - 5)], v3(0, -1, 0))); k.box(-2.6, -2.4, z1 - 24, L + 2.6, 1, z1 - 21, 0.6); k.box(-2.6, -2.4, z1 - 5, L + 2.6, 1, z1 - 3, 0.5); }
    // battlements of a city wall
    if (st.cornice === 'merlon') { k.box(-2.4, -2.4, z1 - 6, L + 2.4, 1, z1 - 1, 0.8); const n = Math.max(1, Math.floor((L + 16) / 44)), step = (L + 16) / n; for (let i = 0; i < n; i++) k.box(i * step, -1.6, top + 3.2, (i + 1) * step - 16, 10.4, top + 25, 1.4); }
    if (st.cornice === 'metal') { k.with({ mat: 'metalpaint', tint: st.trim.tint }, () => k.box(-2, -2.6, z1 - 5, L + 2, 1, z1 + 2, 0.5)); }
    // a sawn board under the eaves, with a fringe of drops
    if (st.cornice === 'lace') { k.box(-1, -2.2, z1 - 16, L + 1, 1, z1 - 5, 0.4); const n = Math.max(2, Math.round(L / 11)), w = L / n; for (let i = 0; i < n; i++) { const x = i * w; k.poly([v3(x, -1.7, z1 - 16), v3(x + w * 0.14, -1.7, z1 - 20), v3(x + w * 0.5, -1.7, z1 - 25), v3(x + w * 0.86, -1.7, z1 - 20), v3(x + w, -1.7, z1 - 16)], v3(0, -1, 0)); } }
    void o;
  }));
  if (st.cornice === 'beams') {
    k.push(wallFrame(ax, ay, bx, by), () => k.with({ mat: 'beam', tint: [1.1, 1, 0.9] }, () => {
      const n = Math.max(2, Math.floor(L / 34));
      for (let i = 0; i < n; i++) { const x = ((i + 0.5) * L) / n + Math.sin(i * 7.3) * 2; k.at(x, 0, z1 - 12, () => k.rot('x', 90 + Math.sin(i * 3.1) * 2, () => k.cyl(3.1 + Math.sin(i * 5) * 0.4, -2, 13 + Math.sin(i * 11) * 2.4, 8, 0.5))); }
    }));
  }
  if (st.corner === 'boards') k.push(wallFrame(ax, ay, bx, by), () => k.with({ mat: st.trim.mat, tint: st.trim.tint, uv: 0.8 }, () => { for (const x of [-1.2, L - 7]) k.box(x, -1.5, foot, x + 8.2, 0.6, z1 - 5, 0.4); }));
  // courses of logs, twelve HU each: those of the other wall end here, by turns
  if (st.corner === 'logs') k.push(wallFrame(ax, ay, bx, by), () => k.with({ mat: 'beam', tint: [1.35, 1.24, 1.1] }, () => { const turn = Math.abs(bx - ax) > Math.abs(by - ay) ? 0 : 1; for (let i = Math.ceil((foot + 34) / 12); i * 12 + 8 < z1; i++) if ((i & 1) === turn) for (const x of [6.5, L - 6.5]) k.at(x, 0, i * 12 + 6, () => k.rot('x', 90, () => k.cyl(5.7, -1, 7.5, 9, 0.5))); }));
  if (st.quoins) {
    k.push(wallFrame(ax, ay, bx, by), () => k.with({ mat: 'sandstone', tint: st.trim.tint, uv: 0.8 }, () => {
      const zs = z1 - Math.floor((z1 - 60) / 16) * 16;
      for (let z = zs, i = 0; z < z1 - 14; z += 16, i++) for (const e of [0, 1]) { const w = i % 2 ? 17 : 11; if (e) k.box(L - w, -1.4, z + 0.5, L + 1.4, 1, z + 15.5, 0.7); else k.box(-1.4, -1.4, z + 0.5, w, 1, z + 15.5, 0.7); }
    }));
  }
  void top;
}

// ---------------------------------------------------------------- larger elements

/**
 * A pitched roof of sheet iron over a house whose walls end at z: two slopes that reach over the walls, boards at both ends,
 * a ridge. Nobody gets up there, so its solid only stops shots and whatever is thrown.
 */
export function gable(b: MapBuilder, x0: number, y0: number, x1: number, y1: number, z: number, o: { /** Direction of the ridge. */ along?: 'x' | 'y'; rise?: number; /** How far it reaches over the walls. */ out?: number; sk: SkinLike; end: SkinLike; trim?: BuildStyle['trim']; chimneys?: number }): void {
  const along = o.along ?? (x1 - x0 >= y1 - y0 ? 'x' : 'y'), half = (along === 'x' ? y1 - y0 : x1 - x0) / 2, L = along === 'x' ? x1 - x0 : y1 - y0, rise = o.rise ?? half * 0.55, out = o.out ?? 12, over = 9, low = z - (out * rise) / half, top = z + rise, trim = o.trim ?? { mat: 'beam', tint: [1.6, 1.55, 1.45] };
  const eaves = along === 'x' ? [[x0, y0, x1, y0], [x1, y1, x0, y1]] as const : [[x1, y0, x1, y1], [x0, y1, x0, y0]] as const, ends = along === 'x' ? [[x0, y1, x0, y0], [x1, y0, x1, y1]] as const : [[x0, y0, x1, y0], [x1, y1, x0, y1]] as const;
  b.object('roof', x0 - out, y0 - out, low, x1 + out, y1 + out, top, skin(o.sk).mat, () => {
    const at = (l: readonly [number, number, number, number]) => { const f = wallFrame(...l); return { f, P: (q: number, d: number, h: number): V3 => v3(f[0]! * q + f[1]! * d + f[3]!, f[4]! * q + f[5]! * d + f[7]!, h), k: b.detail((l[0] + l[2]) / 2, (l[1] + l[3]) / 2) }; }, under: Skin = { mat: 'wood', tint: [0.86, 0.8, 0.72], lm: 64 };
    const [s, n] = eaves.map((l) => at(l)) as [ReturnType<typeof at>, ReturnType<typeof at>], v = [s.P(0, 0, z), s.P(L, 0, z), s.P(L, half, top), s.P(0, half, top), n.P(L, 0, z), n.P(0, 0, z)]; b.addBrush(brushFromPoly(v, [[0, 1, 2, 3], [5, 4, 3, 2], [0, 3, 4], [1, 5, 2], [0, 4, 5, 1]], C.DETAIL, surf(skin(o.sk).mat)));
    for (const { f, P, k } of [s, n]) {
      const q = [P(-over, -out, low + 0.8), P(L + over, -out, low + 0.8), P(L + over, half, top + 0.8), P(-over, half, top + 0.8)], u = q.map((p) => v3(p.x, p.y, p.z - 2)); b.poly(q, { lm: 40, ...skin(o.sk) }); b.poly([...u].reverse(), under); b.addBrush(brushFromPoly([...u, ...q], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], C.DETAIL, surf(skin(o.sk).mat)));
      k.push(f, () => { k.with(trim, () => k.box(-over, -out - 1.4, low - 4.4, L + over, -out + 0.4, low + 1.6, 0.4)); k.with({ mat: skin(o.sk).mat, tint: skin(o.sk).tint ?? [1, 1, 1] }, () => { if (f === s.f) k.box(-over - 1, half - 5, top - 1.6, L + over + 1, half + 5, top + 2.6, 0.8); }); });
    }
    for (const l of ends) {
      const { f, P, k } = at(l); b.poly([P(0, 0, z), P(half * 2, 0, z), P(half, 0, top)], { lm: 24, ...skin(o.end) });
      // boards along the edge of the roof, a small window under it
      k.push(f, () => { k.with(trim, () => { for (const m of [-1, 1]) { const x = (d: number): number => half + m * (half - d); k.extrude([[x(-out), low - 5], [x(-out), low + 1.6], [half, top + 1.6], [half, top - 5.4]], -over - 1.6, -over + 0.4, { bevel: 0.3 }); } k.box(half - 2, -1.6, z, half + 2, 0.6, top - 5, 0.4); k.box(0, -1.6, z - 3, half * 2, 0.6, z + 1, 0.4); }); if (rise > 56) { k.with({ mat: 'darkglass' }, () => k.at(half, -1.8, z + rise * 0.42, () => k.rot('x', 90, () => k.cyl(rise * 0.13, 0, 1, 14)))); k.with(trim, () => k.at(half, -1.6, z + rise * 0.42, () => k.rot('x', 90, () => k.tube(rise * 0.13 + 3, rise * 0.13 - 0.6, 0, 2.4, 14, 0.4)))); } });
    }
    for (let i = 0; i < (o.chimneys ?? 0); i++) { const q = L * (i ? 0.76 : 0.27), d = half * (i % 2 ? 1.28 : 0.72), p = s.P(q, d, 0), h = z + rise * (1 - Math.abs(d - half) / half), k = s.k; k.with({ mat: 'brick', tint: [1.7, 1.2, 0.95] }, () => k.box(p.x - 11, p.y - 11, h - 14, p.x + 11, p.y + 11, h + 46, 0.6)); k.with({ mat: 'sandstone', tint: [1.05, 1, 0.94] }, () => k.box(p.x - 13.5, p.y - 13.5, h + 40, p.x + 13.5, p.y + 13.5, h + 45, 0.8)); k.with({ mat: 'plaster', tint: [0.05, 0.045, 0.04] }, () => k.box(p.x - 7, p.y - 7, h + 45, p.x + 7, p.y + 7, h + 46.4, 0)); b.boxB(p.x - 11, p.y - 11, h - 14, p.x + 11, p.y + 11, h + 46, 'brick', C.DETAIL); }
  });
}

/** Horizontal moulding along a wall line, interrupted at the given intervals. */
export function moulding(b: MapBuilder, ax: number, ay: number, bx: number, by: number, z: number, h: number, out: number, mat: string, tint: RGB, gaps: [number, number][] = [], bev = 0.8): void {
  const L = Math.hypot(bx - ax, by - ay), k = b.detail((ax + bx) / 2, (ay + by) / 2);
  const cuts = [...gaps].sort((p, q) => p[0] - q[0]);
  k.push(wallFrame(ax, ay, bx, by), () => k.with({ mat, tint, uv: 0.8 }, () => {
    let x = 0;
    for (const [p, q] of [...cuts, [L, L] as [number, number]]) { if (p - x > 2) k.box(x, -out, z, p, 1, z + h, bev); x = Math.max(x, q); }
  }));
}

/** Projecting balcony with brackets, boarded floor and turned railing. Optionally roofed. */
export function balcony(b: MapBuilder, ax: number, ay: number, bx: number, by: number, s0: number, s1: number, z: number, depth: number, o: { roof?: boolean; tint?: RGB; solid?: boolean; rail?: 'wood' | 'iron'; /** Where the railing in front is open, so that one can jump down. */ gap?: [number, number] } = {}): void {
  const f = wallFrame(ax, ay, bx, by), k = b.detail((ax + bx) / 2, (ay + by) / 2), t = o.tint ?? [1, 0.95, 0.88], w = s1 - s0, H = 36, front: [number, number][] = o.gap ? [[s0, o.gap[0]], [o.gap[1], s1]] : [[s0, s1]];
  const P = (s: number, d: number, zz: number): V3 => v3(f[0]! * s + f[1]! * d + f[3]!, f[4]! * s + f[5]! * d + f[7]!, zz);
  b.object('balcony', Math.min(P(s0, 0, z).x, P(s1, -depth, z).x), Math.min(P(s0, 0, z).y, P(s1, -depth, z).y), z - 6, Math.max(P(s0, 0, z).x, P(s1, -depth, z).x), Math.max(P(s0, 0, z).y, P(s1, -depth, z).y), z + H, 'wood', () => {
    k.push(f, () => {
      k.with({ mat: 'beam', tint: t }, () => {
        const n = Math.max(2, Math.round(w / 44));
        for (let i = 0; i <= n; i++) { const x = s0 + 4 + ((w - 8) * i) / n; k.box(x - 2.4, -depth - 3, z - 7, x + 2.4, 2, z - 2.4, 0.6); k.at(x, 0, 0, () => k.rot('z', 90, () => k.extrude([[-depth * 0.7, z - 7], [0, z - 7], [0, z - 30], [-4, z - 28], [-10, z - 15]], -1.8, 1.8, { bevel: 0.5 }))); }
        k.box(s0, -depth, z - 3, s1, -depth + 3, z, 0.5);
      });
      k.with({ mat: 'wood', tint: t }, () => { const n = Math.round(depth / 8); for (let i = 0; i < n; i++) k.box(s0, -((i + 1) * depth) / n + 0.2, z - 2.4, s1, (-i * depth) / n - 0.2, z, 0.3); });
      const rail = (x0: number, y0: number, x1: number, y1: number): void => {
        const l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(l / (o.rail === 'iron' ? 5 : 7)));
        k.push(new Float64Array([(x1 - x0) / l, -(y1 - y0) / l, 0, x0, (y1 - y0) / l, (x1 - x0) / l, 0, y0, 0, 0, 1, z]), () => {
          if (o.rail === 'iron') k.with({ mat: 'steel', tint: [0.2, 0.2, 0.22] }, () => { k.box(0, -0.9, H - 2, l, 0.9, H, 0.3); k.box(0, -0.6, 4, l, 0.6, 5.2, 0.2); for (let i = 0; i <= n; i++) k.at((l * i) / n, 0, 0, () => k.cyl(0.5, 0, H - 2, 5)); });
          else k.with({ mat: 'beam', tint: t }, () => { k.box(0, -1.8, H - 3, l, 1.8, H, 0.7); k.box(0, -1.2, 3, l, 1.2, 5.4, 0.4); for (let i = 0; i < n; i++) k.at((l * (i + 0.5)) / n, 0, 5, () => k.lathe([[0.9, 0], [1.5, 4], [0.8, 8], [1.7, 14], [1.7, 17], [0.8, 23], [1.1, H - 8]], 6, { crease: 60 })); });
        });
      };
      for (const [e0, e1] of front) rail(e0 + 1.8, -depth + 1.8, e1 - 1.8, -depth + 1.8); rail(s0 + 1.8, 0, s0 + 1.8, -depth + 1.8); rail(s1 - 1.8, -depth + 1.8, s1 - 1.8, 0);
      if (o.roof) {
        const zr = z + 104;
        for (const x of [s0 + 3, s1 - 3]) k.at(x, -depth + 3, z, () => { k.push(new Float64Array([0.62, 0, 0, 0, 0, 0.62, 0, 0, 0, 0, 1, 0]), () => woodColumn(k, 104, t)); });
        k.with({ mat: 'wood', tint: t }, () => { k.poly([v3(s0 - 6, -depth - 8, zr), v3(s1 + 6, -depth - 8, zr), v3(s1 + 6, 0, zr + 16), v3(s0 - 6, 0, zr + 16)]); k.poly([v3(s1 + 6, -depth - 8, zr - 2), v3(s0 - 6, -depth - 8, zr - 2), v3(s0 - 6, 0, zr + 14), v3(s1 + 6, 0, zr + 14)]); });
        k.with({ mat: 'beam', tint: t }, () => k.box(s0 - 6, -depth - 9, zr - 4, s1 + 6, -depth - 7, zr + 1, 0.4));
      }
    });
    if (o.solid !== false) {
      const bb = (s: number, e: number, d0: number, d1: number, za: number, zb: number, c: number = C.SOLID): void => { const p = P(s, d0, 0), q = P(e, d1, 0); b.boxB(p.x, p.y, za, q.x, q.y, zb, 'wood', c); };
      bb(s0, s1, -depth, 0, z - 3, z);
      for (const [e0, e1] of front) bb(e0, e1, -depth, -depth + 3, z, z + H, C.GRATE); bb(s0, s0 + 3, -depth, 0, z, z + H, C.GRATE); bb(s1 - 3, s1, -depth, 0, z, z + H, C.GRATE);
    }
  });
}

/** Row of arches on columns along a line: the riwaq around a courtyard. */
export function arcade(b: MapBuilder, ax: number, ay: number, bx: number, by: number, z0: number, z1: number, bays: number, o: { sk: SkinLike; t?: number; arch?: Opening['arch']; spring?: number; col?: 'pier' | 'stone' | 'wood'; tint?: RGB; frame?: string }): void {
  const L = Math.hypot(bx - ax, by - ay), bay = L / bays, t = o.t ?? 24, pier = o.col === 'pier' ? 30 : 20;
  const w = bay - pier, spring = o.spring ?? 88, H = z1 - z0, colH = spring;
  const rise = Math.min(H - spring - 14, w * (o.arch === 'pointed' ? 0.62 : 0.5));
  if (o.col === 'pier') {
    b.wall(ax, ay, bx, by, z0, z1, { t, out: o.sk, in: o.sk, endA: true, endB: true, openings: Array.from({ length: bays }, (_, i) => ({ at: bay * (i + 0.5), w, h: spring + rise, arch: o.arch ?? 'pointed', rise, frame: o.frame })) });
    return;
  }
  // spandrel wall floats on columns
  const zc = z0 + colH;
  b.wall(ax, ay, bx, by, zc, z1, { t, out: o.sk, in: o.sk, endA: true, endB: true, bottom: false, kind: 'arcade', openings: Array.from({ length: bays }, (_, i) => ({ at: bay * (i + 0.5), w, h: rise, arch: o.arch ?? 'pointed', rise, frame: o.frame })) });
  const f = wallFrame(ax, ay, bx, by);
  for (let i = 0; i <= bays; i++) {
    const s = Math.min(L - pier / 2, Math.max(pier / 2, bay * i)), x = f[0]! * s + f[1]! * (t / 2) + f[3]!, y = f[4]! * s + f[5]! * (t / 2) + f[7]!;
    column(b, x, y, z0, zc, o.col ?? 'stone', { r: 8.5, tint: o.tint, yaw: (Math.atan2(f[4]!, f[0]!) * 180) / Math.PI });
    b.quad(v3(x - f[0]! * pier / 2 - f[1]! * t / 2, y - f[4]! * pier / 2 - f[5]! * t / 2 + 0, zc), v3(f[1]!, f[5]!, 0), v3(f[0]!, f[4]!, 0), t, pier, o.sk);
  }
}

export function column(b: MapBuilder, x: number, y: number, z0: number, z1: number, kind: 'stone' | 'wood', o: { r?: number; tint?: RGB; mat?: string; yaw?: number } = {}): void {
  const r = o.r ?? 10;
  b.object('column', x - r, y - r, z0, x + r, y + r, z1, o.mat ?? (kind === 'wood' ? 'beam' : 'marble'), () => {
    const k = b.detail(x, y);
    k.push(matMul(matTranslate(x, y, z0), rotZ(o.yaw ?? 0)), () => { if (kind === 'wood') woodColumn(k, z1 - z0, o.tint ?? [1, 0.9, 0.8]); else stoneColumn(k, z1 - z0, r, o.mat ?? 'marble', o.tint ?? [1, 0.93, 0.82]); });
    b.cylB(x, y, z0, z1, kind === 'wood' ? 6 : r * 1.05, o.mat ?? (kind === 'wood' ? 'beam' : 'marble'), C.SOLID, 8);
  });
}
const rotZ = (d: number): Mat => { const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return new Float64Array([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); };

/** Ribbed glazed dome on a drum, or (`cone`) a fluted tent of brick as over the tombs of Taraz. */
export function dome(b: MapBuilder, x: number, y: number, z: number, r: number, o: { h?: number; drum?: number; mat?: string; tint?: RGB; ribs?: number; open?: number; solid?: boolean; inner?: SkinLike; cone?: boolean; /** Skins of the drum and of the band around it. */ base?: SkinLike; band?: SkinLike } = {}): void {
  const drum = o.drum ?? r * 0.4, h = o.h ?? r * 1.15, ribs = o.ribs ?? 24, seg = ribs * 2, k = b.detail(x, y), mat = o.mat ?? 'ceramic';
  b.object('dome', x - r, y - r, z, x + r, y + r, z + drum + h, mat, () => {
    const prof = (t: number): P2 => { if (o.cone) return [Math.max(0.6, r * (1 - t)), drum + h * t]; const a = t * Math.PI / 2; return [r * Math.cos(a) * (1 + 0.05 * Math.sin(a * 2)), drum + h * Math.pow(Math.sin(a), 0.92)]; };
    k.at(x, y, z, () => {
      const base = skin(o.base ?? 'sandstone'), band = skin(o.band ?? 'ceramic'), flute = o.cone ? 0.1 : 0.045;
      k.with({ mat: base.mat, tint: base.tint ?? [1, 1, 1], uv: 0.8 }, () => { k.lathe([[r * 1.04, 0], [r * 1.04, drum - 8], [r * 1.09, drum - 6], [r * 1.09, drum - 1], [r * 0.99, drum]], seg, { crease: 30 }); });
      k.with({ mat: band.mat, tint: band.tint ?? [1, 1, 1] }, () => k.lathe([[r * 1.045, drum * 0.45], [r * 1.045, drum * 0.8]], seg));
      const n = 12, stop = o.open ? 1 - Math.asin(Math.min(1, o.open / r)) / (Math.PI / 2) * 1.0 : 1;
      const rows: number[][] = [];
      k.with({ mat, tint: o.tint ?? [1, 1, 1], uv: 0.9 }, () => {
        for (let i = 0; i <= n; i++) {
          const [rr, zz] = prof((i / n) * Math.min(1, stop)), row: number[] = [];
          const [r2, z2] = prof(Math.min(1, ((i + 0.5) / n) * Math.min(1, stop))), [r0, z0] = prof(Math.max(0, ((i - 0.5) / n) * Math.min(1, stop)));
          const nr = z2 - z0, nz = r0 - r2, nl = Math.hypot(nr, nz) || 1;
          for (let s = 0; s <= seg; s++) {
            const a = (s / seg) * Math.PI * 2, bump = s % 2 ? 1 : 1 - flute, tilt = s % 2 ? 0 : 0;
            const c = Math.cos(a), q = Math.sin(a);
            row.push(k.vert(v3(c * rr * bump, q * rr * bump, zz), v3((c * nr) / nl + tilt, (q * nr) / nl, nz / nl), a * r, zz));
          }
          rows.push(row);
        }
        for (let i = 0; i < n; i++) for (let s = 0; s < seg; s++) k.quadIdx(rows[i]![s]!, rows[i]![s + 1]!, rows[i + 1]![s + 1]!, rows[i + 1]![s]!);
      });
      if (o.inner) k.with({ mat: skin(o.inner).mat, tint: skin(o.inner).tint }, () => {
        const pr: P2[] = []; for (let i = n; i >= 0; i--) { const [rr, zz] = prof((i / n) * Math.min(1, stop)); pr.push([Math.max(0.01, rr - 8), zz - 6]); }
        pr.push([r - 8, 0]);
        k.lathe(pr, seg, { crease: 70 });
      });
      if (!o.open) k.with({ mat: 'steel', tint: [1.6, 1.15, 0.45] }, () => k.at(0, 0, drum + h, () => k.lathe([[0, -3], [3.4, 0], [1.4, 4], [4.4, 9], [4.4, 11], [1, 16], [2, 19], [0.6, 26], [0, 34]], 10, { crease: 60 })));
      else k.with({ mat: 'sandstone' }, () => { const [rr, zz] = prof(Math.min(1, stop)); k.at(0, 0, zz, () => k.lathe([[rr - 8, -7], [rr - 8, 5], [rr + 5, 5], [rr + 7, 0], [rr + 4, -5]], seg, { crease: 30 })); });
    });
    const steps = o.cone ? 9 : 4; if (o.solid !== false) for (let i = 0; i < steps; i++) { const [r0, z0] = prof((i + (o.cone ? 0.5 : 0)) / steps), [, z1] = prof((i + 1) / steps); b.cylB(x, y, z + (i === 0 ? 0 : o.cone ? drum + (h * i) / steps : z0), z + z1, r0, 'ceramic', C.SOLID, 12); }
  });
}

/** Dome over a square hole in a roof, seen from below as well: corners between square and circle, a base, an eye that lets light in. `half` is half the side of the hole. */
export function cupola(b: MapBuilder, x: number, y: number, z: number, half: number, o: { drum?: number; h?: number; eye?: number; tint?: RGB; mat?: string; ribs?: number; inner?: SkinLike; base?: SkinLike } = {}): void {
  const N = 32, up = 20, r = half, inner = o.inner ?? { mat: 'plaster', tint: [1.08, 1, 0.86] }, base = o.base ?? { mat: 'sandstone' }, drum = o.drum ?? 14, h = o.h ?? r * 0.9, W = half + 22;
  const sq = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), m = half / Math.max(Math.abs(c), Math.abs(s)); return [x + c * m, y + s * m]; };
  b.object('cupola', x - W, y - W, z, x + W, y + W, z + up + drum + h, skin(inner).mat, () => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / 4, c = ((i + 1) / N) * Math.PI * 2 + Math.PI / 4, [ax, ay] = sq(a), [ex, ey] = sq(c), A = v3(x + Math.cos(a) * r, y + Math.sin(a) * r, z + up), E = v3(x + Math.cos(c) * r, y + Math.sin(c) * r, z + up), lo = [v3(ax, ay, z), v3(ex, ey, z), E, A];
      b.poly([A, E, v3(ex, ey, z), v3(ax, ay, z)], inner); b.addBrush(brushFromPoly([...lo, ...lo.map((p) => v3(p.x, p.y, z + up + 30))], BOX_FACES, C.SOLID, surf(skin(inner).mat)));
    }
    for (const [x0, y0, x1, y1] of [[-W, -W, W, -half], [-W, half, W, W], [-W, -half, -half, half], [half, -half, W, half]] as const) b.box(x + x0, y + y0, z, x + x1, y + y1, z + up + 4, base, { kind: 'base' });
    // what flies up in here does not get out
    b.boxB(x - W, y - W, z + up + drum + h + 8, x + W, y + W, z + up + drum + h + 16); for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; b.obox(x + Math.cos(a) * (r + 6), y + Math.sin(a) * (r + 6), z + up, 12, r * 0.6, z + up + drum + h + 8, (a * 180) / Math.PI, 'plaster'); }
  });
  dome(b, x, y, z + up, r + 8, { drum, h, ribs: o.ribs ?? 16, tint: o.tint, mat: o.mat, open: o.eye, inner, solid: false });
}

/** Leaf of a gate that stands open, hinged at (x, y) and reaching out along `yaw`; both sides are dressed. */
export function leaf(b: MapBuilder, x: number, y: number, z: number, w: number, h: number, yaw: number, tint: RGB): void {
  const a = (yaw * Math.PI) / 180, k = b.detail(x, y); b.object('gate', x - w, y - w, z, x + w, y + w, z + h, 'wood', () => {
    k.at(x, y, 0, () => k.rot('z', yaw, () => { doorLeaf(k, 0, w, z + 1, z + h, -2.2, tint, 1, true); k.at(w, 0, 0, () => k.rot('z', 180, () => doorLeaf(k, 0, w, z + 1, z + h, -2.2, tint, -1, true))); }));
    b.obox(x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * w) / 2, z, w, 6, z + h, yaw, 'wood');
  });
}

/**
 * A gate across a lane, from the wall at (ax, ay) to the one at (bx, by), along x or y. One leaf, `shut` wide, is closed and hangs
 * on the first wall; the other one stands open along the second wall, on the side that `turn` says. Two of them one behind the
 * other, closed on different sides, let people through and no look.
 */
export function gateway(b: MapBuilder, ax: number, ay: number, bx: number, by: number, z: number, h: number, shut: number, turn: 1 | -1, tint: RGB): void {
  const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, yaw = (Math.atan2(uy, ux) * 180) / Math.PI, sk: SkinLike = { mat: 'beam', tint: [1.1, 0.96, 0.8] };
  const bar = (s0: number, s1: number, half: number, z0: number, z1: number, bottom: null | undefined): void => { const x = [ax + ux * s0, ax + ux * s1], y = [ay + uy * s0, ay + uy * s1], hx = Math.abs(uy) * half, hy = Math.abs(ux) * half; b.box(Math.min(...x) - hx, Math.min(...y) - hy, z0, Math.max(...x) + hx, Math.max(...y) + hy, z1, sk, { ...(bottom === null ? { bottom } : {}), kind: 'gate' }); };
  bar(0, 6, 6, z, z + h + 4, null); bar(shut, shut + 8, 6, z, z + h + 4, null); bar(L - 4, L, 6, z, z + h + 4, null); bar(0, L, 7, z + h + 4, z + h + 15, undefined);
  leaf(b, ax + ux * 6, ay + uy * 6, z, shut - 6, h, yaw, tint); leaf(b, bx - ux * 8, by - uy * 8, z, L - shut - 14, h, yaw + 90 * turn, tint);
}

/** A wall that stands alone, with a blind arch of tiles on both of its long sides: whoever comes out behind it is not seen from afar. `h` is its height above the ground at z. */
export function screen(b: MapBuilder, x0: number, y0: number, x1: number, y1: number, z: number, h: number, st: BuildStyle, niche: Partial<Opening> = {}): void {
  const wide = x1 - x0 > y1 - y0, L = wide ? x1 - x0 : y1 - y0, w = Math.min(96, L - 48), long: SideSpec = { doors: false, ops: [{ at: L / 2, w, h: h - 44, sill: 24, arch: 'pointed', rise: w * 0.42, fill: 'tiles', frame: 'stone', depth: 8, ...niche }] };
  building(b, x0, y0, x1, y1, z, z + h, { ...st, parapet: 0, cornice: st.cornice === 'beams' || st.cornice === 'merlon' ? 'step' : st.cornice, corner: undefined }, wide ? { s: long, n: long, e: 'plain', w: 'plain' } : { e: long, w: long, s: 'plain', n: 'plain' }, { clutter: false });
}

/** Cloth stretched between two walls for shade. */
export function shade(b: MapBuilder, p: [V3, V3, V3, V3], tint: RGB, sag = 14): void {
  const k = b.detail((p[0].x + p[2].x) / 2, (p[0].y + p[2].y) / 2), n = 8;
  k.with({ mat: 'fabric', tint }, () => {
    const at = (u: number, v: number): V3 => {
      const a = (1 - u) * (1 - v), c = u * (1 - v), d = u * v, e = (1 - u) * v;
      return v3(p[0].x * a + p[1].x * c + p[2].x * d + p[3].x * e, p[0].y * a + p[1].y * c + p[2].y * d + p[3].y * e, p[0].z * a + p[1].z * c + p[2].z * d + p[3].z * e - sag * Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(v * Math.PI)));
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const q = [at(i / n, j / 4), at((i + 1) / n, j / 4), at((i + 1) / n, (j + 1) / 4), at(i / n, (j + 1) / 4)];
      k.poly(q); k.poly([q[3]!, q[2]!, q[1]!, q[0]!].map((v) => v3(v.x, v.y, v.z - 0.4)));
    }
  });
}

export function wire(b: MapBuilder, a: V3, c: V3, sag: number, r = 0.55, tint: RGB = [0.08, 0.08, 0.08], seg = 14): void {
  const k = b.detail((a.x + c.x) / 2, (a.y + c.y) / 2);
  k.with({ mat: 'plastic', tint }, () => k.sweep(catenary(a, c, sag, seg), r, 4));
}

/** String of small pennants or bulbs between two points. */
export function garland(b: MapBuilder, a: V3, c: V3, sag: number, tints: RGB[], bulbs = false): void {
  const pts = catenary(a, c, sag, 26), k = b.detail((a.x + c.x) / 2, (a.y + c.y) / 2);
  wire(b, a, c, sag, 0.35, [0.3, 0.25, 0.2], 26);
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!, q = pts[i + 1]!, t = tints[i % tints.length]!;
    if (bulbs) { k.with({ mat: 'emissive', tint: t }, () => k.ball(p.x, p.y, p.z - 2.4, 1.3, 1.3, 1.7, 6, 4)); continue; }
    const m = v3((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2 - 11);
    k.with({ mat: 'fabric', tint: t }, () => { k.poly([p, m, q]); k.poly([q, v3(m.x, m.y, m.z - 0.1), p]); });
  }
}

/** Barrel-vaulted passage lining: visual ribs and curved ceiling between two walls. */
export function vault(b: MapBuilder, x0: number, y0: number, x1: number, y1: number, z: number, rise: number, along: 'x' | 'y', sk: SkinLike, o: { ribs?: number; arch?: Opening['arch']; top?: number } = {}): void {
  const W = along === 'x' ? y1 - y0 : x1 - x0, L = along === 'x' ? x1 - x0 : y1 - y0, N = 12, kind = o.arch ?? 'round';
  b.object('vault', x0, y0, z, x1, y1, z + rise, skin(sk).mat, () => {
    const at = (t: number, l: number): V3 => { const h = z + rise * archProfile(kind, -1 + 2 * t); return along === 'x' ? v3(x0 + l, y1 - W * t, h) : v3(x0 + W * t, y0 + l, h); };
    for (let i = 0; i < N; i++) {
      const a = i / N, c = (i + 1) / N;
      b.poly([at(a, L), at(c, L), at(c, 0), at(a, 0)], sk);
      const lo = [at(a, 0), at(c, 0), at(c, L), at(a, L)], top = o.top ?? z + rise + 24;
      b.addBrush(brushFromPoly([...lo, ...lo.map((p) => v3(p.x, p.y, top))], BOX_FACES, C.SOLID, surf(skin(sk).mat)));
    }
    const ribs = o.ribs ?? 0, k = b.detail((x0 + x1) / 2, (y0 + y1) / 2);
    for (let r = 0; r < ribs; r++) {
      const l = (L * (r + 0.5)) / ribs;
      const path: P2[] = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [W * t, rise * archProfile(kind, -1 + 2 * t)] as const; });
      const m: Mat = along === 'x' ? new Float64Array([0, 1, 0, x0 + l, -1, 0, 0, y1, 0, 0, 1, z]) : new Float64Array([1, 0, 0, x0, 0, 1, 0, y0 + l, 0, 0, 1, z]);
      k.push(m, () => k.with({ mat: 'sandstone', uv: 0.8 }, () => { band(k, path, 1, -6, 6, 1, -5); k.rot('z', 180, () => k.at(-W, 0, 0, () => band(k, path, 1, -6, 6, 1, -5))); }));
    }
  });
}

/** Slender tower with a balcony and glazed bands; the landmark that orients players. */
export function minaret(b: MapBuilder, x: number, y: number, z: number, h: number, r: number, o: { solid?: boolean; tint?: RGB } = {}): void {
  b.object('minaret', x - r, y - r, z, x + r, y + r, z + h, 'sandstone', () => {
    const k = b.detail(x, y), s = 28, at = (t: number): number => r * (1 - 0.34 * t), sh = h * 0.8;
    k.at(x, y, z, () => {
      k.with({ mat: 'sandstone', tint: o.tint ?? [1, 0.96, 0.9] }, () => {
        k.lathe([[r * 1.18, 0], [r * 1.18, 30], [r * 1.08, 38]], s, { crease: 30 });
        for (let i = 0; i < 6; i++) { const a = i / 6, c = (i + 0.78) / 6; k.lathe([[at(a), 36 + (sh - 36) * a], [at(c), 36 + (sh - 36) * c]], s); k.lathe([[at(c), 36 + (sh - 36) * c - 1], [at(c) + 1.6, 36 + (sh - 36) * c], [at(c) + 1.6, 36 + (sh - 36) * c + 3], [at(c), 36 + (sh - 36) * c + 4]], s, { crease: 30 }); }
        const q = at(1);
        k.lathe([[q, sh - 12], [q * 1.25, sh - 3], [q * 1.7, sh + 6], [q * 1.75, sh + 9], [q * 1.75, sh + 12], [0, sh + 12]], s, { crease: 30 });
        for (let i = 0; i < 8; i++) k.rot('z', i * 45, () => k.at(q * 0.98, 0, sh + 12, () => k.cyl(2.8, 0, h * 0.12, 8, 0.5)));
        k.lathe([[q * 1.35, sh + 12 + h * 0.12], [q * 1.42, sh + 16 + h * 0.12], [q * 1.2, sh + 20 + h * 0.12]], s, { crease: 30 });
      });
      k.with({ mat: 'ceramic' }, () => {
        for (let i = 0; i < 6; i++) { const a = (i + 0.8) / 6, c = (i + 1) / 6; k.lathe([[at(a) + 0.7, 38 + (sh - 36) * a], [at(c) + 0.7, 34 + (sh - 36) * c]], s); }
        const q = at(1), z1 = sh + 19 + h * 0.12;
        k.lathe([[q * 1.24, z1], [q * 1.32, z1 + 10], [q * 1.05, z1 + 26], [q * 0.4, z1 + 40], [0.01, z1 + 46]], s, { crease: 70 });
      });
      k.with({ mat: 'beam' }, () => { const q = at(1) * 1.68; k.lathe([[q, sh + 40], [q + 1.4, sh + 40], [q + 1.4, sh + 43], [q, sh + 43], [q, sh + 40]], s, { crease: 30 }); for (let i = 0; i < 24; i++) k.rot('z', i * 15, () => k.box(q, -0.7, sh + 12, q + 1.3, 0.7, sh + 41)); });
      k.with({ mat: 'steel', tint: [1.6, 1.15, 0.45] }, () => k.at(0, 0, sh + 64 + h * 0.12, () => k.lathe([[0, -2], [2.4, 0], [1, 4], [3, 8], [0.8, 13], [0, 22]], 10, { crease: 60 })));
    });
    if (o.solid !== false) b.cylB(x, y, z, z + h, r * 1.1, 'sandstone');
  });
}

/** Surface class helper for custom brushes. */
export const surf = (m: string): number => material(m).surface;
export { rounded };
