/**
 * Prop library. Each prop is modelled in code at true scale (1 HU = 1 inch) with bevels, material
 * breakup and a separate, simpler collision shape. `lod` 1 is the distant version.
 */
import { Rng } from '../Engine/random.ts';
import { catenary, circle2, rounded, type MeshKit, type P2, type RGB } from '../Models/meshKit.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import type { LightDef } from './types.ts';

export interface PropSolid { x: number; y: number; z0: number; z1: number; w?: number; d?: number; r?: number; yaw?: number; mat?: string; contents?: number }
export interface PropDef {
  mat: string;
  size?: [number, number, number];
  build: (k: MeshKit, lod: 0 | 1, variant: number) => void;
  solids?: (variant: number) => PropSolid[];
  lights?: (variant: number) => LightDef[];
  /** A round pool, and the rims that water runs over: their radius, their height, and the height that it falls to. */
  pool?: { r: number; z: number; depth: number; tint: RGB; /** Of each kind another colour. */ tints?: RGB[]; falls: [r: number, z: number, low: number][] };
  /** Foliage sway amount. */
  sway?: number;
  /** Distance after which it is not drawn at all. */
  cull?: number;
  castShadow?: boolean;
}

const box = (w: number, d: number, z0: number, z1: number, x = 0, y = 0, mat?: string): PropSolid => ({ x, y, w, d, z0, z1, mat });
const cyl = (r: number, z0: number, z1: number, x = 0, y = 0, mat?: string): PropSolid => ({ x, y, r, z0, z1, mat });
const WOODS: RGB[] = [[1.25, 1.1, 0.95], [1.0, 0.92, 0.82], [0.8, 0.72, 0.66], [1.45, 1.3, 1.1]];
const wood = (v: number): RGB => WOODS[v % WOODS.length]!;
const CLOTH: RGB[] = [[0.62, 0.13, 0.1], [0.12, 0.36, 0.42], [0.72, 0.5, 0.16], [0.22, 0.3, 0.16], [0.75, 0.7, 0.6], [0.3, 0.14, 0.26], [0.15, 0.22, 0.42], [0.66, 0.32, 0.14]];

function crate(k: MeshKit, s: number, h: number, lod: number, v: number, d = s): void {
  const w = wood(v), t = s > 40 ? 5 : 3.2, x = s / 2, y = d / 2;
  k.with({ mat: 'wood', tint: w }, () => {
    if (lod) { k.box(-x, -y, 0, x, y, h, 0.6); return; }
    k.box(-x + 1.6, -y + 1.6, 1.4, x - 1.6, y - 1.6, h - 1.4, 0);
  });
  if (lod) return;
  k.with({ mat: 'beam', tint: [w[0] * 1.15, w[1] * 1.1, w[2] * 1.05] }, () => {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.box(sx * x, sy * y, 0, sx * (x - t), sy * (y - t), h, 0.5);
    for (const z of [0, h - t]) for (const sg of [-1, 1]) {
      k.box(-x + t, sg * y, z, x - t, sg * (y - 1.9), z + t, 0.5);
      k.box(sg * x, -y + t, z, sg * (x - 1.9), y - t, z + t, 0.5);
    }
    const dia = Math.hypot(s - 2 * t, h - 2 * t), ang = (Math.atan2(h - 2 * t, s - 2 * t) * 180) / Math.PI;
    for (const r of [0, 180]) k.rot('z', r, () => k.at(0, -y + 0.8, h / 2, () => k.rot('y', v % 2 ? ang : -ang, () => k.box(-dia / 2, -0.4, -t / 2, dia / 2, 0.8, t / 2, 0.35))));
    const dia2 = Math.hypot(d - 2 * t, h - 2 * t), ang2 = (Math.atan2(h - 2 * t, d - 2 * t) * 180) / Math.PI;
    for (const r of [90, 270]) k.rot('z', r, () => k.at(0, -x + 0.8, h / 2, () => k.rot('y', ang2, () => k.box(-dia2 / 2, -0.4, -t / 2, dia2 / 2, 0.8, t / 2, 0.35))));
  });
  k.with({ mat: 'steel', tint: [0.5, 0.47, 0.43] }, () => {
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const z of [0, h - t]) {
      k.box(sx * (x + 0.25), sy * (y + 0.25), z - 0.1, sx * (x - t * 1.5), sy * (y - 0.3), z + t + 0.1);
      k.box(sx * (x + 0.25), sy * (y + 0.25), z - 0.1, sx * (x - 0.3), sy * (y - t * 1.5), z + t + 0.1);
    }
  });
}

const JARS: P2[][] = [
  [[0, 0], [5, 0], [9, 5], [11.5, 13], [10.5, 20], [6, 25], [5, 28], [6.6, 30], [6.6, 31], [5, 31], [4, 28]],
  [[0, 0], [7, 0], [12, 7], [13, 14], [11, 20], [9.5, 22], [11, 24], [11, 25.5], [9, 25.5], [8.4, 22]],
  [[0, 0], [4, 0], [6.5, 8], [7, 18], [5, 27], [3, 31], [3, 36], [4.4, 38], [4.4, 39], [3, 39], [2.4, 35]],
];

function frond(k: MeshKit, yaw: number, len: number, droop: number, lift: number, w: number, seg: number): void {
  k.rot('z', yaw, () => {
    let px = 0, pz = 0, a = lift;
    const step = len / seg;
    for (let i = 0; i < seg; i++) {
      const nx = px + Math.cos(a) * step, nz = pz + Math.sin(a) * step;
      const t0 = i / seg, t1 = (i + 1) / seg, n = v3(-Math.sin(a), 0, Math.cos(a));
      for (const s of [1, -1]) {
        const fold = 0.35;
        k.card(v3(px, 0, pz), v3(nx, 0, nz), v3(nx, s * w, nz - w * fold), v3(px, s * w, pz - w * fold), 0.25 * 0 + t0 * 0.5, 0.75, t1 * 0.5, 1.0, v3(n.x, s * 0.25, n.z));
      }
      px = nx; pz = nz; a -= droop / seg;
    }
  });
}
/** Leaf atlas cells (4x4): used by foliage cards. */
export const LEAF = { frond: [0, 0.75, 0.5, 1], poplar: [0.5, 0.75, 0.75, 1], bush: [0.75, 0.75, 1, 1], grass: [0, 0.5, 0.25, 0.75], ivy: [0.25, 0.5, 0.5, 0.75], flower: [0.5, 0.5, 0.75, 0.75], fern: [0.75, 0.5, 1, 0.75], reed: [0, 0.25, 0.25, 0.5], jungle: [0.25, 0.25, 0.5, 0.5], pine: [0.5, 0.25, 0.75, 0.5], blossom: [0.75, 0.25, 1, 0.5], spruce: [0, 0, 0.25, 0.25], apple: [0.25, 0, 0.5, 0.25] } as const;

function puff(k: MeshKit, cell: keyof typeof LEAF, x: number, y: number, z: number, r: number, n: number, rng: Rng, squash = 1): void {
  const [u0, v0, u1, v1] = LEAF[cell];
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, Math.PI * 2), e = Math.asin(rng.range(-0.6, 1)), rr = r * Math.cbrt(rng.range(0.15, 1));
    const c = v3(x + Math.cos(a) * Math.cos(e) * rr, y + Math.sin(a) * Math.cos(e) * rr, z + Math.sin(e) * rr * squash);
    const s = r * rng.range(0.42, 0.68), b = rng.range(0, Math.PI * 2), tilt = rng.range(-0.7, 0.7);
    const rx = Math.cos(b) * s, ry = Math.sin(b) * s, uz = Math.cos(tilt) * s, ux = -Math.sin(b) * Math.sin(tilt) * s, uy = Math.cos(b) * Math.sin(tilt) * s;
    // normals point out of the crown, so the whole canopy shades as one soft volume
    const l = Math.hypot(c.x - x, c.y - y, c.z - z + r * 0.5) || 1, nn = v3((c.x - x) / l, (c.y - y) / l, (c.z - z + r * 0.5) / l);
    k.card(v3(c.x - rx - ux, c.y - ry - uy, c.z - uz), v3(c.x + rx - ux, c.y + ry - uy, c.z - uz), v3(c.x + rx + ux, c.y + ry + uy, c.z + uz), v3(c.x - rx + ux, c.y - ry + uy, c.z + uz), u0, v0, u1, v1, nn);
  }
}
function tuft(k: MeshKit, cell: keyof typeof LEAF, x: number, y: number, h: number, w: number, n: number, rng: Rng, z = 0): void {
  const [u0, v0, u1, v1] = LEAF[cell];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI + rng.range(-0.3, 0.3), c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, hh = h * rng.range(0.8, 1.15);
    const ox = x + rng.range(-w, w) * 0.15, oy = y + rng.range(-w, w) * 0.15, lx = rng.range(-0.2, 0.2) * hh, ly = rng.range(-0.2, 0.2) * hh;
    k.card(v3(ox - c, oy - s, z), v3(ox + c, oy + s, z), v3(ox + c + lx, oy + s + ly, z + hh), v3(ox - c + lx, oy - s + ly, z + hh), u0, v0, u1, v1, v3(-Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.9));
  }
}

function awning(k: MeshKit, x0: number, x1: number, yHigh: number, yLow: number, zHigh: number, zLow: number, tint: RGB, stripes = true): void {
  const n = 10, w = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const c: RGB = stripes && i % 2 ? [0.8, 0.76, 0.66] : tint;
    k.with({ mat: 'fabric', tint: c }, () => {
      const a = x0 + i * w, b = a + w, sag = (t: number): number => -Math.sin(t * Math.PI) * 4;
      const m = 4;
      for (let j = 0; j < m; j++) {
        const t0 = j / m, t1 = (j + 1) / m;
        const y0 = yHigh + (yLow - yHigh) * t0, y1 = yHigh + (yLow - yHigh) * t1;
        const z0 = zHigh + (zLow - zHigh) * t0 + sag(t0), z1 = zHigh + (zLow - zHigh) * t1 + sag(t1);
        k.poly([v3(a, y0, z0), v3(a, y1, z1), v3(b, y1, z1), v3(b, y0, z0)]);
        k.poly([v3(b, y0, z0 - 0.3), v3(b, y1, z1 - 0.3), v3(a, y1, z1 - 0.3), v3(a, y0, z0 - 0.3)]);
      }
      // scalloped valance
      k.poly([v3(a, yLow, zLow), v3(a + w / 2, yLow - 0.6, zLow - 9), v3(b, yLow, zLow)]);
      k.poly([v3(b, yLow - 0.1, zLow), v3(a + w / 2, yLow - 0.7, zLow - 9), v3(a, yLow - 0.1, zLow)]);
    });
  }
}

export const PROPS: Record<string, PropDef> = {
  // ------------------------------------------------------------ cover
  crate: { mat: 'wood', size: [64, 64, 64], build: (k, l, v) => crate(k, 64, 64, l, v), solids: () => [box(64, 64, 0, 64)] },
  crate_small: { mat: 'wood', size: [32, 32, 32], build: (k, l, v) => crate(k, 32, 32, l, v), solids: () => [box(32, 32, 0, 32)] },
  crate_long: { mat: 'wood', size: [96, 40, 40], build: (k, l, v) => crate(k, 96, 40, l, v, 40), solids: () => [box(96, 40, 0, 40)] },
  apples: {
    mat: 'wood', size: [40, 28, 20],
    build: (k, l, v) => {
      const r = new Rng(v + 61);
      k.with({ mat: 'wood', tint: wood(v) }, () => { for (const y of [-14, 12.6]) for (const z of [1, 8]) k.box(-20, y, z, 20, y + 1.4, z + 5.6, 0.3); for (const x of [-20, 18.6]) for (const z of [1, 8]) k.box(x, -12.6, z, x + 1.4, 12.6, z + 5.6, 0.3); k.box(-19, -13, 0, 19, 13, 1.4, 0.2); });
      const red: RGB = v % 3 === 1 ? [1.0, 0.62, 0.14] : [1.12, 0.13, 0.08];
      if (l) { k.with({ mat: 'plastic', tint: red }, () => k.box(-18, -12, 1.4, 18, 12, 15, 2)); return; }
      k.with({ mat: 'plastic', tint: red }, () => { k.box(-18, -12, 1.4, 18, 12, 11.4, 0); for (let i = 0; i < 28; i++) k.ball(-15.6 + (i % 7) * 5.2 + r.range(-0.8, 0.8), -9.6 + Math.floor(i / 7) * 6.4 + r.range(-0.8, 0.8), 12.4 + r.range(0, 1.6), 3.1, 3.1, 2.9, 7, 5); });
    },
    solids: () => [box(40, 28, 0, 15)],
  },
  picket: {
    mat: 'metalpaint', size: [96, 6, 48],
    build: (k, l, v) => {
      const t = ([[1.3, 1.28, 1.2], [0.42, 0.86, 0.8], [0.5, 0.74, 0.4], [0.5, 0.7, 1.0]] as RGB[])[v % 4]!, n = l ? 8 : 13;
      k.with({ mat: 'metalpaint', tint: t }, () => { for (const z of [11, 32]) k.box(-48, 0.4, z, 48, 2.2, z + 4, 0.2); for (let i = 0; i < n; i++) { const x = -48 + ((i + 0.5) * 96) / n, w = l ? 4.4 : 2.7; k.extrude([[x - w, 2], [x + w, 2], [x + w, 42], [x, 47], [x - w, 42]], -1, 0.4); } for (const x of [-46, 46]) k.box(x - 2, -1.4, 0, x + 2, 2.6, 50, 0.4); });
    },
    solids: () => [box(96, 4, 0, 45)],
  },
  barrel: {
    mat: 'wood', size: [30, 30, 40],
    build: (k, l, v) => {
      const s = l ? 10 : 20;
      k.with({ mat: 'wood', tint: wood(v), uv: 1.4 }, () => k.lathe([[0, 1.5], [11.5, 1.5], [11.5, 0], [12.5, 0], [14.2, 10], [15, 20], [14.2, 30], [12.5, 40], [11.5, 40], [11.5, 38.5], [0, 38.5]], s));
      k.with({ mat: 'steel', tint: [0.42, 0.38, 0.34] }, () => { for (const [z, r] of [[3, 13.2], [12, 14.7], [27, 14.7], [36, 13.2]] as const) k.tube(r + 0.35, r - 0.6, z, z + 2, s); });
    },
    solids: () => [cyl(14.5, 0, 40)],
  },
  drum: {
    mat: 'metalpaint', size: [24, 24, 35],
    build: (k, l, v) => {
      const s = l ? 10 : 24, c = ([[0.12, 0.3, 0.42], [0.45, 0.16, 0.1], [0.5, 0.42, 0.14], [0.2, 0.32, 0.2]] as RGB[])[v % 4]!;
      k.with({ mat: 'metalpaint', tint: c }, () => k.lathe([[0, 1], [11, 1], [11, 0], [11.7, 0], [11.7, 11], [12.3, 11.7], [11.7, 12.4], [11.7, 22.6], [12.3, 23.3], [11.7, 24], [11.7, 35], [11, 35], [11, 34], [0, 34]], s, { crease: 20 }));
      if (!l) k.with({ mat: 'steel' }, () => { k.at(6, 0, 34, () => k.cyl(1.6, 0, 0.8, 8)); k.at(-6, 2, 34, () => k.cyl(1, 0, 0.6, 8)); });
    },
    solids: () => [cyl(12, 0, 35)],
  },
  sandbags: {
    mat: 'fabric', size: [96, 28, 40],
    build: (k, l, v) => {
      const r = new Rng(v + 11);
      for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
        const x = -36 + i * 24 + (row % 2 ? 6 : -2), c = r.range(0.75, 1.05);
        k.with({ mat: 'fabric', tint: [0.62 * c, 0.52 * c, 0.36 * c] }, () => k.at(x, r.range(-1, 1), 5 + row * 9, () => k.rot('z', r.range(-5, 5), () => k.ball(0, 0, 0, 13.5, 12 - row * 0.8, 5.6, l ? 6 : 12, l ? 4 : 8))));
      }
    },
    solids: () => [box(98, 25, 0, 39, 0, 0, 'sand')],
  },
  barrier: {
    mat: 'concrete', size: [96, 24, 36],
    build: (k, _l, v) => k.with({ mat: 'concrete', tint: v % 2 ? [1.1, 1.08, 1.02] : [0.9, 0.9, 0.9] }, () => k.rot('z', 90, () => k.extrude([[-12, 0], [12, 0], [12, 4], [6, 12], [4, 36], [-4, 36], [-6, 12], [-12, 4]], -48, 48, { bevel: 1 }))),
    solids: () => [box(96, 22, 0, 8), box(96, 11, 8, 36)],
  },
  pallet: {
    mat: 'wood', size: [48, 40, 6],
    build: (k, l, v) => k.with({ mat: 'wood', tint: wood(v) }, () => {
      if (l) { k.box(-24, -20, 0, 24, 20, 5.5); return; }
      for (let i = 0; i < 6; i++) k.box(-24, -20 + i * 7, 4.6, 24, -15 + i * 7, 5.5, 0.2);
      for (const x of [-22, 0, 22]) { for (const y of [-17, 0, 17]) k.cbox(x, y, 2.7, 4, 5, 3.6, 0.2); k.box(x - 2, -20, 0, x + 2, 20, 0.9, 0.2); }
    }),
    solids: () => [box(48, 40, 0, 5.5)],
  },

  // ------------------------------------------------------------ bazaar goods
  jar: {
    mat: 'adobe', size: [26, 26, 34],
    build: (k, l, v) => k.with({ mat: 'adobe', tint: ([[1.5, 1.0, 0.72], [1.15, 0.85, 0.7], [1.8, 1.55, 1.25], [0.35, 0.75, 0.95]] as RGB[])[v % 4]!, uv: 0.7 }, () => k.lathe(JARS[v % 3]!, l ? 8 : 18, { crease: 60 })),
    solids: (v) => [cyl([11, 12.5, 6.5][v % 3]!, 0, [30, 25, 38][v % 3]!, 0, 0, 'plaster')],
  },
  sacks: {
    mat: 'fabric', size: [44, 36, 26],
    build: (k, l, v) => {
      const r = new Rng(v * 7 + 3), goods: RGB[] = [[0.75, 0.32, 0.08], [0.82, 0.62, 0.12], [0.45, 0.12, 0.08], [0.55, 0.5, 0.3]];
      [[-11, -7], [11, -5], [0, 10]].forEach(([x, y], i) => {
        k.with({ mat: 'fabric', tint: [0.66, 0.56, 0.4] }, () => k.at(x!, y!, 0, () => k.lathe([[0, 0], [8, 0], [10.5, 5], [10, 13], [9, 18], [10.2, 21], [9.6, 21.6], [8, 19.4]], l ? 8 : 14, { crease: 70 })));
        k.with({ mat: 'sand', tint: goods[(v + i) % 4]!, uv: 3 }, () => k.at(x!, y!, 17.5, () => k.lathe([[9, 0], [6, 2.4], [0, 4 + r.range(0, 1.5)]], l ? 8 : 14, { crease: 80 })));
      });
    },
    solids: () => [box(40, 32, 0, 21, 0, 1, 'fabric')],
  },
  rug_stack: {
    mat: 'carpet', size: [56, 36, 22],
    build: (k, _l, v) => { const r = new Rng(v + 5); for (let i = 0; i < 9; i++) k.with({ mat: 'carpet', tint: ([[1, 1, 1], [0.5, 0.9, 1.2], [1.3, 1.1, 0.5], [0.8, 0.5, 0.9]] as RGB[])[(i + v) % 4]! }, () => k.at(r.range(-1, 1), r.range(-1, 1), i * 2.4, () => k.rot('z', r.range(-3, 3), () => k.box(-27, -17, 0, 27, 17, 2.3, 0.9)))); },
    solids: () => [box(54, 34, 0, 21.6)],
  },
  rug_roll: {
    mat: 'carpet', size: [20, 20, 64],
    build: (k, l, v) => [[-5, 0, 3], [5, -2, -4], [0, 6, 2]].forEach(([x, y, a], i) => k.with({ mat: 'carpet', tint: ([[1, 1, 1], [0.45, 0.8, 1.1], [1.2, 1.0, 0.5]] as RGB[])[(i + v) % 3]! }, () => k.at(x!, y!, 0, () => k.rot('x', a!, () => k.rot('y', a! * 0.7, () => k.cyl(4.6, 0, 58 + i * 3, l ? 7 : 14, 0.6)))))),
    solids: () => [cyl(9, 0, 60)],
  },
  rug_hang: {
    mat: 'carpet', size: [56, 4, 84],
    build: (k, l, v) => {
      const t = ([[1, 1, 1], [0.4, 0.85, 1.2], [1.3, 1.0, 0.45], [0.9, 0.55, 0.8], [0.6, 1.0, 0.6]] as RGB[])[v % 5]!;
      const n = l ? 2 : 8;
      k.with({ mat: 'carpet', tint: t }, () => {
        for (let i = 0; i < n; i++) {
          const f = (q: number): number => Math.sin(q * 9 + v) * 0.9 * q, z0 = -84 + (84 * i) / n, z1 = -84 + (84 * (i + 1)) / n, a = f(1 - i / n), b = f(1 - (i + 1) / n);
          k.poly([v3(-28, a, z0), v3(28, a, z0), v3(28, b, z1), v3(-28, b, z1)]);
          k.poly([v3(28, a + 0.5, z0), v3(-28, a + 0.5, z0), v3(-28, b + 0.5, z1), v3(28, b + 0.5, z1)]);
        }
      });
      k.with({ mat: 'fabric', tint: [0.8, 0.74, 0.6] }, () => { if (!l) for (let i = 0; i < 28; i++) k.box(-27.5 + i * 2, 0, -89, -26.8 + i * 2, 0.4, -84); });
      k.with({ mat: 'beam' }, () => k.at(0, 0.3, 0.6, () => k.rot('y', 90, () => k.cyl(1.1, -31, 31, 8))));
    },
  },
  stall: {
    mat: 'wood', size: [104, 60, 100],
    build: (k, l, v) => {
      const r = new Rng(v * 13 + 1), w = wood(v);
      k.with({ mat: 'wood', tint: w }, () => {
        k.box(-48, -22, 30, 48, 14, 32.5, 0.5);
        k.box(-46, -20, 4, 46, -18.5, 30, 0.3); k.box(-46, -20, 4, -44.5, 12, 30, 0.3); k.box(44.5, -20, 4, 46, 12, 30, 0.3);
      });
      k.with({ mat: 'beam', tint: w }, () => {
        for (const x of [-48, 48]) { k.box(x - 1.8, -23, 0, x + 1.8, -19.4, 84, 0.4); k.box(x - 1.8, 24, 0, x + 1.8, 27.6, 98, 0.4); }
        k.box(-50, -22.6, 82, 50, -19.8, 85, 0.3); k.box(-50, 24.4, 96, 50, 27.2, 99, 0.3);
      });
      awning(k, -52, 52, 28, -38, 100, 80, CLOTH[v % CLOTH.length]!);
      if (l) return;
      const goods: RGB[] = [[0.75, 0.2, 0.06], [0.85, 0.5, 0.06], [0.35, 0.5, 0.1], [0.6, 0.1, 0.12], [0.8, 0.72, 0.3]];
      for (let i = 0; i < 5; i++) {
        const x = -38 + i * 19;
        k.with({ mat: 'wood', tint: [1.3, 1.1, 0.85] }, () => { k.box(x - 8, -18, 32.5, x + 8, 6, 34); for (const s of [-1, 1]) { k.box(x + s * 8, -18, 34, x + s * 7.2, 6, 38, 0.2); } k.box(x - 8, -18, 34, x + 8, -17.2, 38, 0.2); k.box(x - 8, 5.2, 34, x + 8, 6, 38, 0.2); });
        const c = goods[(i + v) % 5]!;
        for (let a = 0; a < 4; a++) for (let b = 0; b < 6; b++) { const q = r.range(0.8, 1.2); k.with({ mat: 'plastic', tint: [c[0] * q * 1.6, c[1] * q * 1.6, c[2] * q * 1.6] }, () => k.ball(x - 5.4 + a * 3.6 + r.range(-0.4, 0.4), -15.4 + b * 3.7, 36.8 + r.range(0, 1.6), 1.9, 1.9, 1.8, 7, 5)); }
      }
    },
    solids: () => [box(98, 37, 0, 33, 0, -4), box(4, 4, 33, 84, -48, -21), box(4, 4, 33, 84, 48, -21), box(4, 4, 0, 98, -48, 26), box(4, 4, 0, 98, 48, 26)],
  },
  table: {
    mat: 'wood', size: [64, 36, 32],
    build: (k, _l, v) => { k.with({ mat: 'wood', tint: wood(v) }, () => k.box(-32, -18, 29, 32, 18, 31.5, 0.5)); k.with({ mat: 'beam', tint: wood(v) }, () => { for (const x of [-28, 28]) for (const y of [-14, 14]) k.cbox(x, y, 14.5, 3.4, 3.4, 29, 0.4); k.box(-28, -15, 22, 28, -13, 26, 0.3); k.box(-28, 13, 22, 28, 15, 26, 0.3); }); },
    solids: () => [box(64, 36, 27, 31.5), box(58, 30, 0, 27, 0, 0, 'wood')].slice(0, 1).concat([box(4, 4, 0, 28, -28, -14), box(4, 4, 0, 28, 28, -14), box(4, 4, 0, 28, -28, 14), box(4, 4, 0, 28, 28, 14)]),
  },
  bench: {
    mat: 'wood', size: [60, 14, 18],
    build: (k, _l, v) => { k.with({ mat: 'wood', tint: wood(v) }, () => k.box(-30, -7, 15.6, 30, 7, 18, 0.5)); k.with({ mat: 'beam', tint: wood(v) }, () => { for (const x of [-24, 24]) k.box(x - 1.5, -6, 0, x + 1.5, 6, 15.6, 0.4); k.box(-24, -1, 6, 24, 1, 9, 0.3); }); },
    solids: () => [box(60, 14, 0, 18)],
  },
  shelf: {
    mat: 'wood', size: [72, 18, 80],
    build: (k, l, v) => {
      const r = new Rng(v + 31);
      k.with({ mat: 'wood', tint: wood(v) }, () => { for (const x of [-36, 34]) k.box(x, -9, 0, x + 2, 9, 80, 0.4); for (const z of [6, 28, 50, 72]) k.box(-34, -9, z, 34, 9, z + 1.6, 0.3); k.box(-34, 8, 0, 34, 9, 80); });
      if (l) return;
      for (const z of [7.6, 29.6, 51.6]) for (let x = -28; x < 30; x += r.range(9, 15)) k.with({ mat: 'adobe', tint: r.pick([[1.6, 1.05, 0.75], [0.35, 0.8, 1.0], [1.9, 1.7, 1.4], [1.0, 0.7, 0.5]] as RGB[]) }, () => k.at(x, r.range(-2, 2), z, () => k.push(new Float64Array([0.42, 0, 0, 0, 0, 0.42, 0, 0, 0, 0, 0.5, 0]), () => k.lathe(JARS[r.int(0, 2)]!, 10, { crease: 60 }))));
    },
    solids: () => [box(72, 18, 0, 80)],
  },
  cart: {
    mat: 'wood', size: [120, 72, 58],
    build: (k, l, v) => {
      const w = wood(v), wheel = (): void => {
        k.with({ mat: 'beam', tint: w }, () => {
          k.tube(28, 24.5, -1.8, 1.8, l ? 14 : 28, 0.4);
          for (let i = 0; i < (l ? 4 : 10); i++) k.rot('z', i * (l ? 90 : 36), () => k.box(3, -1.1, -1, 25, 1.1, 1, 0.3));
          k.cyl(4.6, -4, 4, 12, 0.6);
        });
        k.with({ mat: 'steel', tint: [0.4, 0.36, 0.32] }, () => k.tube(28.7, 27.8, -1.6, 1.6, l ? 14 : 28));
      };
      for (const y of [-30, 30]) k.at(0, y, 28.6, () => k.rot('x', 90, wheel));
      k.with({ mat: 'beam', tint: w }, () => { k.at(0, 0, 28.6, () => k.rot('x', 90, () => k.cyl(2, -34, 34, 10))); for (const y of [-18, 18]) k.box(-44, y - 1.8, 31, 78, y + 1.8, 35, 0.4); });
      k.with({ mat: 'wood', tint: w }, () => {
        k.box(-44, -22, 35, 44, 22, 37, 0.3);
        for (const y of [-22, 20.4]) k.box(-44, y, 37, 44, y + 1.6, 52, 0.3); k.box(-44, -22, 37, -42.4, 22, 52, 0.3);
      });
      if (!l) { const r = new Rng(v + 3); for (let i = 0; i < 5; i++) k.with({ mat: 'fabric', tint: [0.62, 0.52, 0.37] }, () => k.at(-30 + i * 14, r.range(-8, 8), 42, () => k.rot('z', r.range(-30, 30), () => k.ball(0, 0, 0, 12, 9, 6, 10, 7)))); }
    },
    solids: () => [box(88, 44, 31, 53), box(56, 5, 0, 57, 0, -30), box(56, 5, 0, 57, 0, 30), box(40, 4, 31, 35, 60, -18), box(40, 4, 31, 35, 60, 18)],
  },
  cushion: { mat: 'fabric', size: [26, 26, 8], build: (k, l, v) => k.with({ mat: 'carpet', tint: ([[1.2, 1, 1], [0.5, 1, 1.3], [1.4, 1.1, 0.5]] as RGB[])[v % 3]! }, () => k.box(-13, -13, 0, 13, 13, l ? 6 : 7, 2.6)) },
  samovar: {
    mat: 'steel', size: [16, 16, 28],
    build: (k, l) => k.with({ mat: 'steel', tint: [1.5, 1.05, 0.5] }, () => { k.lathe([[0, 0], [6, 0], [6, 1.5], [3, 3], [3, 5], [6.5, 9], [7.6, 15], [6.6, 20], [3.5, 22], [3.5, 25], [4.6, 25.6], [4.6, 26.6], [0, 27]], l ? 8 : 20, { crease: 50 }); k.at(0, -7, 9, () => k.rot('x', 90, () => k.cyl(0.9, 0, 5, 8))); for (const s of [-1, 1]) k.at(s * 8.4, 0, 15, () => k.rot('x', 90, () => k.tube(2.4, 1.6, -0.6, 0.6, 10))); }),
  },

  // ------------------------------------------------------------ street furniture
  lamp_post: {
    mat: 'steel', size: [20, 20, 150],
    build: (k, l) => {
      k.with({ mat: 'metalpaint', tint: [0.12, 0.13, 0.14] }, () => {
        k.lathe([[0, 0], [7, 0], [7, 4], [4, 8], [3.2, 26], [2.2, 30], [2, 124], [3, 126], [2, 128], [0, 129]], l ? 6 : 14, { crease: 40 });
        k.at(0, 0, 128, () => { k.lathe([[2, 0], [6.6, 3], [6.6, 4], [5.8, 4]], 8); k.lathe([[7.6, 19], [8.6, 20], [0.8, 27], [0.8, 30], [0, 30.6]], 8); for (let i = 0; i < 4; i++) k.rot('z', 45 + i * 90, () => k.box(6, -0.5, 4, 7, 0.5, 19)); });
      });
      k.with({ mat: 'emissive', tint: [1, 0.72, 0.4] }, () => k.at(0, 0, 132, () => k.cyl(4.6, 0, 14, 8, 1)));
    },
    solids: () => [cyl(4, 0, 128, 0, 0, 'steel')],
    lights: () => [{ pos: v3(0, 0, 139), color: [1, 0.66, 0.34], power: 26, radius: 420 }],
  },
  lantern: {
    mat: 'steel', size: [12, 16, 22],
    build: (k, l) => {
      k.with({ mat: 'metalpaint', tint: [0.14, 0.1, 0.07] }, () => { k.box(-1, -14, 9, 1, 0, 10.6, 0.3); k.box(-2.5, -0.8, 2, 2.5, 0, 14, 0.3); k.at(0, -12, 0, () => { k.lathe([[0, -9], [3.6, -8], [4.4, -7.4]], 6); k.lathe([[5, 3], [5.4, 3.6], [1, 8], [0.6, 9.4], [0, 9.6]], 6); if (!l) for (let i = 0; i < 6; i++) k.rot('z', i * 60, () => k.box(3.7, -0.35, -7.4, 4.4, 0.35, 3)); }); });
      k.with({ mat: 'emissive', tint: [1, 0.66, 0.32] }, () => k.at(0, -12, 0, () => k.cyl(3.1, -7, 2.8, 6)));
    },
    lights: () => [{ pos: v3(0, -13, -2), color: [1, 0.6, 0.28], power: 16, radius: 320 }],
  },
  lamp_hang: {
    mat: 'steel', size: [18, 18, 80],
    build: (k, l, v) => {
      const c: RGB = v > 7 ? [1, 0.86, 0.68] : ([[1, 0.62, 0.28], [1, 0.72, 0.42], [0.55, 0.85, 1]] as RGB[])[v % 3]!;
      k.with({ mat: 'metalpaint', tint: [0.2, 0.15, 0.08] }, () => { k.cyl(0.35, -48, 0, 5); k.at(0, 0, -48, () => k.lathe([[0, -21], [2, -20], [3, -18]], l ? 6 : 12)); k.at(0, 0, -48, () => k.lathe([[6.4, -3], [6.8, -2], [2, 1.6], [0, 2]], l ? 6 : 12)); });
      k.with({ mat: 'emissive', tint: c }, () => k.at(0, 0, -48, () => k.lathe([[3, -18], [7, -13], [7.8, -8.5], [6.4, -3]], l ? 6 : 12, { crease: 60 })));
    },
    // from 8 on: a globe of milk glass with an electric bulb in it, not a flame
    lights: (v) => [{ pos: v3(0, 0, -60), color: v % 3 === 2 ? [0.5, 0.8, 1] : v > 7 ? [1, 0.84, 0.62] : [1, 0.62, 0.3], power: v > 7 ? 24 : 30, radius: 480 }],
  },
  bulb: { mat: 'plastic', size: [6, 6, 30], build: (k) => { k.with({ mat: 'plastic', tint: [0.1, 0.1, 0.1] }, () => { k.cyl(0.25, -22, 0, 4); k.cyl(1.2, -24.5, -21.5, 8); }); k.with({ mat: 'emissive', tint: [1, 0.78, 0.5] }, () => k.ball(0, 0, -26.6, 1.9, 1.9, 2.3, 8, 6)); }, lights: () => [{ pos: v3(0, 0, -29), color: [1, 0.72, 0.42], power: 22, radius: 420 }] },
  tube_light: { mat: 'metalpaint', size: [50, 6, 4], build: (k) => { k.with({ mat: 'metalpaint', tint: [0.9, 0.92, 0.92] }, () => k.box(-25, -3, -2, 25, 3, 0, 0.5)); k.with({ mat: 'emissive', tint: [0.8, 0.93, 1] }, () => k.at(0, 0, -2.6, () => k.rot('y', 90, () => k.cyl(1, -23, 23, 8)))); }, lights: () => [{ pos: v3(0, 0, -8), color: [0.78, 0.92, 1], power: 40, radius: 560 }] },
  ac_unit: {
    mat: 'metalpaint', size: [34, 14, 24],
    build: (k, l) => {
      k.with({ mat: 'metalpaint', tint: [1.25, 1.22, 1.1] }, () => k.box(-17, -15, 0, 17, -3, 23, 0.8));
      if (l) return;
      k.with({ mat: 'metalpaint', tint: [0.12, 0.12, 0.12] }, () => k.at(-4.5, -15, 11.5, () => k.rot('x', 90, () => k.cyl(9, 0, 0.3, 20))));
      k.with({ mat: 'metalpaint', tint: [0.75, 0.74, 0.7] }, () => { k.at(-4.5, -15.4, 11.5, () => k.rot('x', 90, () => { for (const r of [9.4, 7, 4.6, 2.2]) k.tube(r, r - 0.4, 0, 0.5, 20); })); for (let i = 0; i < 9; i++) k.box(7, -15.5, 3 + i * 2, 15.5, -15, 3.7 + i * 2); });
      k.with({ mat: 'steel', tint: [0.6, 0.58, 0.55] }, () => { for (const x of [-13, 13]) { k.box(x - 0.8, -15, -1.2, x + 0.8, 0, 0, 0.2); k.push(new Float64Array([1, 0, 0, x, 0, 0.7, -0.7, -10, 0, 0.7, 0.7, -6.5]), () => k.box(-0.6, -6, -0.4, 0.6, 7, 0.4)); } });
      k.with({ mat: 'plastic', tint: [0.9, 0.88, 0.8] }, () => k.sweep([v3(16, -4, 6), v3(19, -4, 5), v3(20, -2, 0), v3(20, -1, -20)], 0.9, 6));
    },
    solids: () => [box(34, 13, 0, 23, 0, -8)],
  },
  dish: {
    mat: 'metalpaint', size: [34, 30, 38],
    build: (k, l) => { k.with({ mat: 'metalpaint', tint: [1.3, 1.28, 1.2] }, () => k.at(0, -4, 24, () => k.rot('x', 52, () => { k.lathe([[0, 0], [6, 0.8], [11, 2.7], [16, 5.8], [16, 6.3], [11, 3.2], [6, 1.3], [0, 0.5]], l ? 10 : 24, { crease: 60 }); k.sweep([v3(0, -15, 5.5), v3(0, -4, 14), v3(0, 0, 15)], 0.5, 5); k.at(0, 0, 14, () => k.cyl(1.6, 0, 3, 8)); }))); k.with({ mat: 'steel', tint: [0.6, 0.58, 0.55] }, () => { k.cyl(1.1, 0, 22, 8); k.box(-7, -7, 0, 7, 7, 1); }); },
  },
  water_tank: {
    mat: 'plastic', size: [44, 44, 60],
    build: (k, l, v) => { k.with({ mat: 'plastic', tint: ([[0.14, 0.18, 0.26], [1.2, 1.18, 1.1], [0.12, 0.12, 0.12]] as RGB[])[v % 3]! }, () => k.at(0, 0, 14, () => k.lathe([[0, 0], [20, 0], [21, 1], [21, 12], [20, 13], [21, 14], [21, 26], [20, 27], [21, 28], [21, 38], [16, 43], [6, 45], [6, 48], [0, 48]], l ? 12 : 26, { crease: 40 }))); k.with({ mat: 'beam' }, () => { for (const x of [-16, 16]) for (const y of [-16, 16]) k.cbox(x, y, 6.5, 4, 4, 13, 0.3); k.box(-20, -20, 11, 20, 20, 14, 0.4); }); },
    solids: () => [cyl(21, 14, 58), box(40, 40, 0, 14)],
  },
  vent: { mat: 'metalpaint', size: [24, 24, 30], build: (k, l) => k.with({ mat: 'metalpaint', tint: [0.85, 0.85, 0.83] }, () => { k.cyl(5, 0, 18, 10); k.lathe([[10, 16], [10, 18], [4, 25], [0, 26]], l ? 6 : 14); }), solids: () => [cyl(6, 0, 22)] },
  gas: { mat: 'metalpaint', size: [12, 12, 40], build: (k, l, v) => { k.with({ mat: 'metalpaint', tint: v % 2 ? [0.62, 0.12, 0.08] : [0.1, 0.28, 0.5] }, () => k.lathe([[0, 0], [5, 0], [5.8, 1], [5.8, 30], [4.6, 34], [2, 36], [0, 36]], l ? 8 : 16, { crease: 50 })); k.with({ mat: 'steel', tint: [1.1, 0.85, 0.45] }, () => { k.at(0, 0, 36, () => k.cyl(1.2, 0, 4, 8)); k.at(0, 0, 38.5, () => k.rot('x', 90, () => k.cyl(1.8, -1, 1, 10))); }); }, solids: () => [cyl(6, 0, 38, 0, 0, 'steel')] },
  tire: { mat: 'plastic', size: [28, 28, 9], build: (k, l, v) => k.with({ mat: 'plastic', tint: [0.12, 0.12, 0.12] }, () => { for (let i = 0; i <= v % 3; i++) k.at((i % 2) * 2, 0, i * 8.4, () => k.lathe([[8, 1.6], [9, 0.3], [12, 0], [13.6, 1.4], [14, 4.2], [13.6, 7], [12, 8.4], [9, 8.1], [8, 6.8], [8, 1.6]], l ? 12 : 24, { crease: 50 })); }), solids: (v) => [cyl(14, 0, 8.4 * (1 + (v % 3)))] },
  jerrycan: { mat: 'metalpaint', size: [14, 7, 19], build: (k) => { k.with({ mat: 'metalpaint', tint: [0.22, 0.27, 0.14] }, () => { k.extrude(rounded([[-7, 0, 1.6], [7, 0, 1.6], [7, 15, 2], [4, 18, 1], [-7, 18, 2]]), -3.2, 3.2, { bevel: 0.9 }); k.box(-5, -0.8, 18, 2, 0.8, 19.6, 0.3); }); k.with({ mat: 'steel' }, () => k.at(5.4, 0, 16.6, () => k.rot('y', 40, () => k.cyl(1.4, 0, 2.6, 8)))); }, solids: () => [box(14, 7, 0, 18)] },
  spool: { mat: 'wood', size: [48, 48, 30], build: (k, l, v) => { k.with({ mat: 'wood', tint: wood(v) }, () => { k.cyl(24, 0, 2.4, l ? 12 : 28, 0.4); k.cyl(24, 27, 29.4, l ? 12 : 28, 0.4); }); k.with({ mat: 'plastic', tint: [0.12, 0.12, 0.13] }, () => { for (let i = 0; i < 7; i++) k.at(0, 0, 4.4 + i * 3.4, () => k.lathe([[15, -1.7], [16.6, 0], [15, 1.7]], l ? 10 : 22, { crease: 70 })); }); }, solids: () => [cyl(24, 0, 29.4)] },
  meter: { mat: 'metalpaint', size: [18, 8, 26], build: (k) => { k.with({ mat: 'metalpaint', tint: [0.62, 0.64, 0.6] }, () => { k.box(-9, -6, 0, 9, 0, 26, 0.6); k.box(-7.6, -6.6, 2, 7.6, -6, 24, 0.3); }); k.with({ mat: 'darkglass' }, () => k.box(-4, -6.9, 14, 4, -6.6, 21)); k.with({ mat: 'plastic', tint: [0.1, 0.1, 0.1] }, () => { for (const x of [-5, 0, 5]) k.sweep([v3(x, -3, 26), v3(x, -2, 40), v3(x + 2, -1, 60)], 0.6, 5); }); }, solids: () => [box(18, 7, 0, 26, 0, -3)] },

  // ------------------------------------------------------------ plants
  palm: {
    mat: 'beam', size: [40, 40, 330], sway: 1,
    build: (k, l, v) => {
      const r = new Rng(v * 17 + 5), h = 250 + (v % 4) * 26, bend = r.range(-20, 20), bend2 = r.range(-16, 16), n = l ? 6 : 16;
      const path = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return v3(bend * t * t, bend2 * t * t, h * t); });
      k.with({ mat: 'beam', tint: [1.3, 1.15, 0.95], uv: 1.6 }, () => {
        k.sweep(path, (t) => 9.5 - 4 * t + (t < 0.05 ? 3 : 0), l ? 6 : 12);
        if (!l) for (let i = 1; i < 26; i++) { const t = i / 26, p = v3(bend * t * t, bend2 * t * t, h * t); k.at(p.x, p.y, p.z, () => k.rot('z', i * 47, () => k.lathe([[9.8 - 4 * t, -1.6], [10.6 - 4 * t, 1.6], [9.2 - 4 * t, 1.8]], 7))); }
      });
      k.at(bend, bend2, h, () => {
        k.with({ mat: 'leaf', tint: [1.1, 1.0, 0.7] }, () => {
          const m = l ? 9 : 20;
          for (let i = 0; i < m; i++) frond(k, (i * 137.5) % 360, r.range(92, 124), r.range(1.4, 2.3), r.range(0.1, 1.15), 17, l ? 3 : 6);
        });
        k.with({ mat: 'leaf', tint: [1.4, 0.95, 0.45] }, () => { if (!l) for (let i = 0; i < 7; i++) frond(k, i * 51, r.range(60, 80), 1.2, -0.6, 13, 4); });
        k.with({ mat: 'beam', tint: [1.5, 0.8, 0.3] }, () => { if (!l) for (let i = 0; i < 5; i++) { const a = i * 72; k.rot('z', a, () => { for (let j = 0; j < 9; j++) k.ball(8 + r.range(-2.5, 2.5), r.range(-2.5, 2.5), -6 - j * 1.6, 1.3, 1.3, 1.8, 5, 4); }); } });
      });
    },
    solids: () => [cyl(9, 0, 240, 0, 0, 'beam')],
  },
  poplar: {
    mat: 'beam', size: [70, 70, 340], sway: 0.6,
    build: (k, l, v) => {
      const r = new Rng(v * 5 + 2), h = 290 + (v % 3) * 34;
      k.with({ mat: 'beam', tint: [2.2, 2.1, 1.9] }, () => k.sweep([v3(0, 0, 0), v3(1, 1, h * 0.3), v3(-1, 2, h * 0.6), v3(0, 0, h * 0.92)], (t) => 6.4 * (1 - t * 0.85) + (t < 0.05 ? 2 : 0), l ? 5 : 9));
      k.with({ mat: 'leaf', tint: [1.05, 1.1, 0.8] }, () => { const n = l ? 6 : 13; for (let i = 0; i < n; i++) { const t = i / (n - 1); puff(k, 'poplar', r.range(-4, 4), r.range(-4, 4), h * (0.2 + 0.78 * t), 28 * Math.sin(Math.PI * (0.2 + 0.72 * (1 - t))) + 8, l ? 5 : 10, r, 1.5); } });
    },
    solids: () => [cyl(6.5, 0, 280, 0, 0, 'beam')],
  },
  tree: {
    mat: 'beam', size: [150, 150, 230], sway: 0.7,
    build: (k, l, v) => {
      const r = new Rng(v * 9 + 4), h = 120 + (v % 3) * 18;
      k.with({ mat: 'beam', tint: [1.3, 1.2, 1.05] }, () => {
        k.sweep([v3(0, 0, 0), v3(3, 1, h * 0.4), v3(-2, 3, h * 0.8), v3(1, 2, h * 1.15)], (t) => 9 * (1 - t * 0.55) + (t < 0.05 ? 4 : 0), l ? 6 : 10);
        for (let i = 0; i < (l ? 3 : 6); i++) { const a = i * 1.1 + v, s = h * r.range(0.6, 0.95); k.sweep([v3(0, 2, s), v3(Math.cos(a) * 24, Math.sin(a) * 24, s + 26), v3(Math.cos(a) * 46, Math.sin(a) * 46, s + 42)], (t) => 4 * (1 - t * 0.7), 6); }
      });
      k.with({ mat: 'leaf', tint: v % 2 ? [0.95, 1.05, 0.75] : [1.15, 1.05, 0.7] }, () => { for (let i = 0; i < (l ? 5 : 11); i++) { const a = i * 2.4, q = i < 2 ? 0 : 44; puff(k, 'bush', Math.cos(a) * q, Math.sin(a) * q, h * 1.25 + r.range(-10, 36), r.range(34, 46), l ? 8 : 16, r, 0.8); } });
    },
    solids: () => [cyl(9, 0, 120, 0, 0, 'beam')],
  },
  apple_tree: {
    mat: 'beam', size: [150, 150, 176], sway: 0.6,
    build: (k, l, v) => {
      const r = new Rng(v * 7 + 3), h = 62 + (v % 3) * 8;
      k.with({ mat: 'beam', tint: [1.05, 1.0, 0.95] }, () => {
        k.sweep([v3(0, 0, 0), v3(3, -2, h * 0.5), v3(-1, 2, h)], (t) => 7.5 * (1 - t * 0.3) + (t < 0.06 ? 3.4 : 0), l ? 6 : 10);
        for (let i = 0; i < (l ? 3 : 6); i++) { const a = i * 1.05 + v, e = r.range(0.8, 1.15); k.sweep([v3(-1, 2, h - 6), v3(Math.cos(a) * 20 * e, Math.sin(a) * 20 * e, h + 20), v3(Math.cos(a) * 44 * e, Math.sin(a) * 44 * e, h + 44)], (t) => 4.4 * (1 - t * 0.7), l ? 5 : 7); }
      });
      k.with({ mat: 'leaf', tint: v % 2 ? [1.0, 1.08, 0.75] : [1.12, 1.08, 0.72] }, () => { for (let i = 0; i < (l ? 5 : 11); i++) { const a = i * 2.4 + v, q = i < 2 ? 0 : 42; puff(k, i % 3 ? 'apple' : 'bush', Math.cos(a) * q, Math.sin(a) * q, h + 46 + (i < 2 ? 26 : r.range(-14, 14)), r.range(29, 37), l ? 8 : 15, r, 0.74); } });
      // some have fallen
      if (!l) k.with({ mat: 'plastic', tint: [1.1, 0.12, 0.08] }, () => { for (let i = 0; i < 7; i++) { const a = r.range(0, 6.28), q = r.range(16, 62); k.ball(Math.cos(a) * q, Math.sin(a) * q, 1.7, 1.8, 1.8, 1.7, 6, 4); } });
    },
    solids: () => [cyl(7.5, 0, 70, 0, 0, 'beam')],
  },
  spruce: {
    mat: 'beam', size: [136, 136, 380], sway: 0.35,
    build: (k, l, v) => {
      const r = new Rng(v * 11 + 5), h = 350 + (v % 3) * 40, low = 76, n = l ? 9 : 17;
      k.with({ mat: 'beam', tint: [1.0, 0.92, 0.86] }, () => k.sweep([v3(0, 0, 0), v3(1, -1, h * 0.5), v3(0, 0, h * 0.97)], (t) => 9 * (1 - t * 0.9) + (t < 0.04 ? 3 : 0), l ? 5 : 9));
      k.with({ mat: 'leaf', tint: v % 2 ? [0.86, 1.0, 0.96] : [0.95, 1.06, 0.9] }, () => {
        const [u0, v0, u1, v1] = LEAF.spruce;
        for (let i = 0; i < n; i++) { const t = i / (n - 1), z = low + (h - low - 8) * Math.pow(t, 0.9), L = 66 * (1 - t) + 9, m = Math.max(4, Math.round((l ? 5 : 9) * (1 - t * 0.5))); for (let j = 0; j < m; j++) k.rot('z', (j * 360) / m + i * 47 + r.range(-10, 10), () => { const e = L * r.range(0.86, 1.12), w = e * 0.42 + 5, d = e * r.range(0.34, 0.5), q = v3(0.55, 0, 0.83); k.card(v3(0, -w, z), v3(e, -w, z - d), v3(e, w, z - d), v3(0, w, z), u0, v0, u1, v1, q); }); }
        for (const a of [0, 90]) k.rot('z', a, () => k.card(v3(0, -8, h - 26), v3(0, -3, h + 10), v3(0, 3, h + 10), v3(0, 8, h - 26), u0, v0, u1, v1, v3(1, 0, 0.4)));
      });
    },
    solids: () => [cyl(8, 0, 320, 0, 0, 'beam')],
  },
  shrub: { mat: 'leaf', size: [44, 44, 34], sway: 0.6, cull: 2600, build: (k, l, v) => { const r = new Rng(v + 41); k.with({ mat: 'leaf', tint: [1.1, 1.0, 0.72] }, () => { puff(k, 'bush', 0, 0, 12, 18, l ? 8 : 20, r, 0.8); puff(k, 'bush', 10, 6, 9, 12, l ? 4 : 10, r, 0.8); }); } },
  grass: { mat: 'leaf', size: [26, 26, 16], sway: 1, cull: 1500, castShadow: false, build: (k, l, v) => { const r = new Rng(v + 9); k.with({ mat: 'leaf', tint: v % 2 ? [1.6, 1.3, 0.7] : [1.1, 1.1, 0.7] }, () => tuft(k, 'grass', 0, 0, 15, 24, l ? 2 : 5, r)); } },
  reeds: { mat: 'leaf', size: [34, 34, 60], sway: 1, cull: 2200, build: (k, l, v) => { const r = new Rng(v + 19); k.with({ mat: 'leaf', tint: [1.1, 1.1, 0.75] }, () => { tuft(k, 'reed', 0, 0, 58, 40, l ? 2 : 5, r); tuft(k, 'reed', 10, 8, 44, 30, l ? 1 : 3, r); }); } },
  fern: { mat: 'leaf', size: [50, 50, 26], sway: 0.8, cull: 2200, build: (k, l, v) => { const r = new Rng(v + 29); k.with({ mat: 'leaf', tint: [0.9, 1.05, 0.7] }, () => { const [u0, v0, u1, v1] = LEAF.fern; const n = l ? 5 : 11; for (let i = 0; i < n; i++) k.rot('z', (i * 360) / n + r.range(-12, 12), () => { const L = r.range(22, 32), e = r.range(0.5, 1), x1 = L * 0.55, z1 = L * 0.55 * e, x2 = L, z2 = z1 * r.range(0.6, 1.05); k.card(v3(0, -6, 0), v3(x1, -6, z1), v3(x1, 6, z1), v3(0, 6, 0), u0, v0, u0 + (u1 - u0) * 0.5, v1, v3(-0.3, 0, 0.95)); k.card(v3(x1, -6, z1), v3(x2, -5, z2), v3(x2, 5, z2), v3(x1, 6, z1), u0 + (u1 - u0) * 0.5, v0, u1, v1, v3(0.2, 0, 0.97)); }); }); } },
  pot_plant: { mat: 'adobe', size: [22, 22, 40], sway: 0.4, build: (k, l, v) => { const r = new Rng(v + 3); k.with({ mat: 'adobe', tint: v % 2 ? [1.6, 1.0, 0.7] : [0.4, 0.8, 1.0] }, () => k.lathe([[0, 0], [6, 0], [9, 13], [10.4, 13.6], [10.4, 16], [8.6, 16], [8.2, 14], [0, 14]], l ? 8 : 16, { crease: 35 })); k.with({ mat: 'leaf', tint: [1, 1.05, 0.8] }, () => puff(k, v % 3 === 0 ? 'flower' : 'bush', 0, 0, 25, 13, l ? 7 : 16, r)); }, solids: () => [cyl(9.5, 0, 16, 0, 0, 'plaster')] },
  ivy: { mat: 'leaf', size: [70, 10, 96], sway: 0.25, cull: 3000, castShadow: false, build: (k, l, v) => { const r = new Rng(v + 71), [u0, v0, u1, v1] = LEAF.ivy; k.with({ mat: 'leaf', tint: [0.95, 1.0, 0.7] }, () => { for (let i = 0; i < (l ? 10 : 26); i++) { const t = r.next(), x = r.range(-34, 34) * (0.5 + 0.5 * t), z = -r.range(0, 92) * (1 - Math.abs(x) / 60), s = r.range(9, 15), y = -r.range(0.6, 3), a = r.range(-0.4, 0.4); k.card(v3(x - s, y - a * 3, z - s), v3(x + s, y + a * 3, z - s), v3(x + s, y + a * 3 - 1, z + s), v3(x - s, y - a * 3 - 1, z + s), u0, v0, u1, v1, v3(r.range(-0.3, 0.3), -0.9, 0.3)); } }); } },
  flower_box: { mat: 'wood', size: [44, 12, 20], sway: 0.3, build: (k, l, v) => { const r = new Rng(v + 13); k.with({ mat: 'wood', tint: wood(v) }, () => k.box(-22, -11, 0, 22, -1, 8, 0.5)); k.with({ mat: 'leaf', tint: v % 2 ? [1.3, 0.95, 0.9] : [1, 1, 1] }, () => { for (let i = 0; i < 4; i++) puff(k, 'flower', -15 + i * 10, -6, 11, 8, l ? 3 : 8, r, 0.8); }); } },

  // ------------------------------------------------------------ landmarks
  yurt: {
    mat: 'fabric', size: [220, 220, 130],
    build: (k, l) => {
      const s = l ? 16 : 36, felt: RGB = [1.5, 1.44, 1.3];
      const g = 26; // door half-angle in degrees
      k.with({ mat: 'fabric', tint: felt, uv: 0.7 }, () => {
        k.lathe([[104, 0], [104, 66]], s, { arc: 360 - g, start: -90 + g / 2 });
        k.lathe([[106, 65], [92, 84], [66, 104], [34, 120], [18, 126]], s, { crease: 60 });
      });
      k.with({ mat: 'carpet', tint: [1.15, 1, 1], uv: 0.8 }, () => { k.lathe([[104.6, 52], [104.6, 64]], s, { arc: 360 - g, start: -90 + g / 2 }); k.lathe([[104.6, 4], [104.6, 12]], s, { arc: 360 - g, start: -90 + g / 2 }); });
      k.with({ mat: 'beam', tint: [2.2, 0.7, 0.45] }, () => {
        k.at(0, 0, 124, () => k.lathe([[17, 0], [19, 1.5], [17, 3.4], [15.4, 1.5], [17, 0]], s, { crease: 60 }));
        for (const a of [-20, 0, 20]) { k.at(0, 0, 126, () => k.rot('z', 45, () => k.at(a * 0.5, 0, 0, () => k.sweep([v3(0, -17, 0), v3(0, 0, 5), v3(0, 17, 0)], 0.9, 6)))); k.at(0, 0, 126, () => k.rot('z', -45, () => k.at(a * 0.5, 0, 0, () => k.sweep([v3(0, -17, 0), v3(0, 0, 5), v3(0, 17, 0)], 0.9, 6)))); }
        for (const x of [-24, 20]) k.box(x, -106, 0, x + 4, -100, 64, 0.6); k.box(-26, -107, 62, 26, -100, 68, 0.8);
        k.box(-20, -103, 0, 20, -101, 62, 0.4);
      });
      k.with({ mat: 'ceramic', tint: [1.4, 1.1, 0.9] }, () => { k.box(-17, -103.4, 6, -1.5, -103, 56); k.box(1.5, -103.4, 6, 17, -103, 56); });
      k.with({ mat: 'fabric', tint: [0.5, 0.36, 0.2] }, () => { if (!l) for (let i = 0; i < 12; i++) k.rot('z', i * 30 + 15, () => k.sweep([v3(20, 0, 126.6), v3(66, 0, 105), v3(92, 0, 85), v3(106.4, 0, 66), v3(105, 0, 0)], 0.7, 4)); for (const z of [22, 40]) k.lathe([[104.9, z], [105.3, z + 1], [104.9, z + 2]], s, { arc: 360 - g, start: -90 + g / 2 }); });
    },
    solids: () => [cyl(105, 0, 70), cyl(78, 70, 100), cyl(40, 100, 122)],
  },
  well: {
    mat: 'sandstone', size: [84, 84, 100],
    build: (k, l, v) => {
      const s = l ? 12 : 24;
      k.with({ mat: 'sandstone' }, () => { k.lathe([[42, 0], [42, 6], [38, 7], [38, 26], [41, 27], [41, 32], [27, 32], [27, -10]], s, { crease: 30 }); });
      k.with({ mat: 'darkglass' }, () => k.at(0, 0, -6, () => k.cyl(27, -1, 0, s)));
      k.with({ mat: 'beam', tint: wood(v) }, () => { for (const x of [-34, 34]) k.box(x - 2.6, -3, 26, x + 2.6, 3, 94, 0.5); k.box(-42, -3, 88, 42, 3, 94, 0.5); k.at(0, 0, 74, () => k.rot('y', 90, () => { k.cyl(4, -31, 31, 10); k.at(0, 0, 38, () => { k.box(-1, -1, 0, 11, 1, 2, 0.3); k.at(11, 0, 0, () => k.cyl(1, 0, 9, 6)); }); })); });
      k.with({ mat: 'fabric', tint: [0.7, 0.55, 0.32] }, () => { k.at(0, 0, 74, () => k.rot('y', 90, () => { for (let i = 0; i < 8; i++) k.at(0, 0, -8 + i * 2, () => k.tube(5, 3.8, 0, 1.8, 10)); })); k.cyl(0.5, 40, 74, 5); });
      k.with({ mat: 'wood', tint: wood(v) }, () => k.at(0, 0, 32, () => k.lathe([[0, 0], [5, 0], [6.2, 10], [5.4, 10], [4.6, 1], [0, 1]], 12)));
    },
    solids: () => [cyl(40, 0, 32), box(5, 6, 32, 94, -34, 0, 'beam'), box(5, 6, 32, 94, 34, 0, 'beam'), box(84, 6, 88, 94, 0, 0, 'beam')],
  },
  fountain: {
    mat: 'marble', size: [168, 168, 90],
    build: (k, l) => {
      const s = l ? 16 : 40;
      k.with({ mat: 'marble', tint: [1.0, 0.94, 0.84] }, () => {
        k.lathe([[84, 0], [84, 5], [78, 6], [76, 20], [82, 23], [82, 27], [70, 27], [69, 10], [0, 10]], s, { crease: 30 });
        k.lathe([[0, 8], [14, 8], [14, 14], [8, 18], [7, 40], [11, 44], [30, 52], [33, 56], [31, 57], [12, 50], [0, 50]], s, { crease: 40 });
        k.lathe([[0, 50], [5, 50], [4, 66], [6, 70], [15, 74], [16, 77], [15, 77.6], [6, 73], [0, 73]], s, { crease: 40 });
        k.at(0, 0, 73, () => k.lathe([[0, 0], [3, 0], [2, 8], [4, 11], [2.6, 15], [0, 17]], 14, { crease: 60 }));
      });
    },
    // a basin one can look into and throw something into
    solids: () => [cyl(82, 0, 10), ...Array.from({ length: 12 }, (_, i): PropSolid => { const a = (i * Math.PI) / 6; return { ...box(12, 43.9, 10, 27, Math.cos(a) * 76, Math.sin(a) * 76), yaw: i * 30 }; }), cyl(14, 10, 50), cyl(32, 48, 57), cyl(6, 57, 90)],
    pool: { r: 69.6, z: 22.5, depth: 12.5, tint: [0.1, 0.4, 0.44], falls: [[16.2, 77.4, 56], [33.2, 56.2, 22.5]] },
  },

  // ------------------------------------------------------------ the caravan, the tanners, the weavers, the smiths
  camel: {
    // a two-humped camel that has lain down with its load
    mat: 'fabric', size: [180, 70, 84],
    build: (k, l, v) => k.at(-24, 0, 0, () => {
      const n = l ? 8 : 16, hair: RGB = ([[0.92, 0.63, 0.37], [0.78, 0.5, 0.28], [1.12, 0.86, 0.6]] as RGB[])[v % 3]!, dark: RGB = [hair[0] * 0.52, hair[1] * 0.48, hair[2] * 0.46];
      const ring = (x: number, w: number, z0: number, z1: number): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return v3(x, w * Math.cos(a), (z0 + z1) / 2 + ((z1 - z0) / 2) * Math.sin(a)); });
      k.with({ mat: 'fabric', tint: hair, uv: 1.3 }, () => {
        k.loft([ring(-60, 5, 14, 27), ring(-54, 14, 8, 36), ring(-40, 19, 4, 41), ring(-14, 22, 3, 42), ring(12, 22, 3, 42), ring(32, 19, 4, 41), ring(46, 14, 8, 37), ring(54, 7, 14, 30)], { caps: true });
        for (const x of [-22, 16]) k.loft([0, 1, 2, 3].map((i) => { const z = [36, 47, 56, 61][i]!, r = [15, 12, 8, 2.5][i]!; return Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2; return v3(x + i * 0.9 + r * Math.cos(a), r * 0.8 * Math.sin(a), z); }); }), { caps: true });
        k.sweep([v3(44, 0, 26), v3(60, 0, 21), v3(74, 0, 29), v3(81, 0, 46), v3(85, 0, 62), v3(89, 0, 74)], (t) => 11.5 - t * 5.4, l ? 7 : 12);
        k.loft([ring(82, 3, 72, 79), ring(86, 6, 68, 82), ring(94, 6, 67, 81), ring(103, 4.6, 66, 77), ring(110, 4, 66, 75), ring(113, 2.2, 68, 73)], { caps: true });
        for (const s of [-1, 1]) {
          k.ball(-40, s * 17, 17, 18, 8, 15, l ? 7 : 12, l ? 5 : 8); k.sweep([v3(-26, s * 21, 9), v3(-44, s * 22, 5), v3(-58, s * 20, 4)], (t) => 5 - t * 1.6, 6);
          k.sweep([v3(38, s * 13, 20), v3(54, s * 14, 7), v3(34, s * 17, 4.4)], (t) => 6.2 - t * 2, 6); k.ball(31, s * 17, 3.4, 6, 4.6, 3.2, 8, 5);
          if (!l) k.at(86, s * 5, 81, () => k.rot('x', s * -24, () => k.lathe([[0, 0], [1.8, 1], [1.5, 3.6], [0, 5.6]], 6)));
        }
      });
      k.with({ mat: 'fabric', tint: dark, uv: 1.3 }, () => {
        for (const x of [-22, 16]) k.ball(x + 2.6, 0, 59, 6, 5, 4.6, l ? 6 : 10, l ? 4 : 6); k.ball(88, 0, 82, 5, 5, 3.4, 8, 5);
        k.sweep([v3(56, 0, 11), v3(70, 0, 17), v3(77, 0, 33), v3(82, 0, 54)], (t) => 4.6 - t * 1.6, 6); k.sweep([v3(-60, 0, 24), v3(-66, 0, 15), v3(-65, 0, 6)], (t) => 1.6 + t * 1.6, 6);
        if (!l) for (const s of [-1, 1]) { k.ball(97, s * 5.2, 77, 1.5, 0.8, 1.5, 6, 4); k.ball(111, s * 2.2, 72.4, 1, 0.7, 0.8, 6, 4); }
      });
      // a cloth over the back, a saddle between the humps, and the load
      const cloth: RGB = ([[1.2, 1, 1], [0.45, 0.9, 1.15], [1.4, 1.05, 0.5]] as RGB[])[(v >> 1) % 3]!, m = l ? 6 : 12, arc = (x: number, i: number): V3 => { const a = ((-14 + (208 * i) / m) * Math.PI) / 180; return v3(x, 23.4 * Math.cos(a), 22.5 + 20.6 * Math.sin(a)); };
      k.with({ mat: 'carpet', tint: cloth, uv: 1.2 }, () => { for (let i = 0; i < m; i++) k.poly([arc(-12, i), arc(8, i), arc(8, i + 1), arc(-12, i + 1)]); k.ball(-2, 0, 45, 11, 12, 6, l ? 7 : 12, l ? 4 : 7); });
      if (v % 4 !== 3) {
        k.with({ mat: 'fabric', tint: [0.62, 0.52, 0.37] }, () => { for (const s of [-1, 1]) { k.ball(-16, s * 27, 24, 15, 7.4, 13, l ? 7 : 12, l ? 5 : 8); k.ball(13, s * 27, 23, 14, 7, 12, l ? 7 : 12, l ? 5 : 8); } });
        if (!l) k.with({ mat: 'fabric', tint: [0.36, 0.27, 0.16] }, () => { for (const x of [-16, 13]) k.sweep([v3(x, -34.8, 24), v3(x, -28, 37), v3(x, -12, 45), v3(x, 12, 45), v3(x, 28, 37), v3(x, 34.8, 24)], 0.8, 5); });
      }
      // halter with a red tassel
      if (!l) k.with({ mat: 'fabric', tint: [0.7, 0.12, 0.09] }, () => { k.sweep([v3(100, -5.6, 72), v3(101, 0, 80.4), v3(100, 5.6, 72), v3(99, 0, 65.4)], 0.6, 5, true); k.sweep([v3(99, 0, 65), v3(92, 0, 56), v3(76, 0, 13)], 0.45, 5); k.ball(98, 0, 63, 1.8, 1.8, 3, 6, 5); });
    }),
    solids: () => [box(104, 42, 0, 41, -27), cyl(11, 41, 58, -44), cyl(11, 41, 58, -6), box(26, 15, 8, 40, 42), box(14, 13, 34, 72, 59), box(28, 11, 66, 82, 75)],
  },
  vat: {
    // a tanner's vat of clay and stone with something coloured in it
    mat: 'adobe', size: [68, 68, 34],
    build: (k, l, v) => {
      const s = l ? 12 : 26; k.with({ mat: 'adobe', tint: [1.34, 1.16, 0.96] }, () => k.lathe([[34, 0], [34, 28], [32.6, 33], [30, 34], [28, 33], [27, 30], [27, 8], [0, 8]], s, { crease: 40 }));
      // what is dyed in it has dyed the vat as well
      k.with({ mat: 'plaster', tint: ([[0.62, 0.1, 0.06], [0.05, 0.13, 0.5], [0.92, 0.5, 0.05], [0.24, 0.13, 0.07]] as RGB[])[v % 4]! }, () => k.lathe([[26.9, 30.5], [26.6, 8.4], [0, 8.3]], s, { crease: 40 }));
      k.with({ mat: 'adobe', tint: ([[0.9, 0.42, 0.3], [0.5, 0.56, 0.66], [1.1, 0.78, 0.36], [0.62, 0.5, 0.4]] as RGB[])[v % 4]! }, () => { for (const [a, w] of [[0.4, 0.5], [2.1, 0.8], [4.4, 0.6]] as const) for (let i = 0; i < 4; i++) { const p = a + (i / 4) * w, q = a + ((i + 1) / 4) * w, r = 34.3; k.poly([v3(Math.cos(p) * r, Math.sin(p) * r, 28 - (i % 2 ? 9 : 14)), v3(Math.cos(q) * r, Math.sin(q) * r, 28 - (i % 2 ? 14 : 9)), v3(Math.cos(q) * 33, Math.sin(q) * 33, 32.8), v3(Math.cos(p) * 33, Math.sin(p) * 33, 32.8)]); } });
    },
    solids: () => [cyl(33, 0, 8), ...Array.from({ length: 10 }, (_, i): PropSolid => { const a = (i * Math.PI) / 5; return { ...box(7, 21.4, 8, 34, Math.cos(a) * 30.4, Math.sin(a) * 30.4), yaw: i * 36 }; })],
    pool: { r: 27, z: 27, depth: 19, tint: [0.42, 0.13, 0.08], tints: [[0.42, 0.13, 0.08], [0.06, 0.13, 0.34], [0.5, 0.3, 0.06], [0.16, 0.11, 0.07]], falls: [] },
  },
  hide_rack: {
    mat: 'beam', size: [84, 12, 92],
    build: (k, l, v) => {
      const w = wood(v), skinTint: RGB = ([[0.92, 0.6, 0.36], [0.6, 0.36, 0.22], [1.24, 1.02, 0.76], [0.74, 0.28, 0.16]] as RGB[])[v % 4]!;
      k.with({ mat: 'beam', tint: w }, () => { for (const x of [-38, 38]) { k.box(x - 2, -2, 0, x + 2, 2, 92, 0.5); k.box(x - 2, -6, 0, x + 2, 6, 3, 0.5); } for (const z of [9, 84]) k.box(-42, -1.8, z, 42, 1.8, z + 3.6, 0.4); });
      const half: [number, number][] = [[0, 81], [6, 76], [15, 75], [25, 81], [31, 78], [27, 66], [23, 52], [25, 36], [31, 21], [25, 15], [15, 23], [6, 18], [0, 15]], hide: P2[] = [...half.map(([x, z]): P2 => [x, z]), ...half.slice(1, -1).reverse().map(([x, z]): P2 => [-x, z])].reverse();
      k.with({ mat: 'fabric', tint: skinTint, uv: 0.7 }, () => k.extrude(hide, -0.5, 0.5));
      if (!l) k.with({ mat: 'fabric', tint: [0.42, 0.32, 0.2] }, () => { for (const [x, z, a, c] of [[31, 78, 37, 84], [31, 21, 37, 12], [25, 81, 26, 85], [25, 15, 26, 11], [23, 52, 37, 52], [26, 66, 37, 68], [26, 36, 37, 36]] as const) for (const s of [-1, 1]) k.sweep([v3(s * x, 0, z), v3(s * a, 0, c)], 0.35, 4); });
    },
    // a hide hides somebody, but it stops nothing
    solids: () => [box(4, 5, 0, 92, -38, 0, 'beam'), box(4, 5, 0, 92, 38, 0, 'beam'), box(72, 2, 10, 86, 0, 0, 'fabric')],
  },
  loom: {
    mat: 'beam', size: [92, 44, 88],
    build: (k, l, v) => {
      const w = wood(v), rug: RGB = ([[1, 1, 1], [0.45, 0.85, 1.15], [1.25, 1, 0.5]] as RGB[])[v % 3]!, done = 34 + (v % 3) * 9;
      k.with({ mat: 'beam', tint: w }, () => { for (const x of [-43, 43]) { k.box(x - 2.4, 6, 0, x + 2.4, 12, 88, 0.6); k.box(x - 2.4, -6, 0, x + 2.4, 20, 4, 0.6); } for (const z of [8, 78]) k.at(0, 9, z, () => k.rot('y', 90, () => k.cyl(3.6, -46, 46, l ? 7 : 12, 0.5))); k.box(-41, 3, done + 13, 41, 5, done + 15, 0.3); });
      k.with({ mat: 'wood', tint: w }, () => { k.box(-38, -21, 15, 38, -10, 17.4, 0.4); for (const x of [-34, 34]) k.box(x - 1.6, -20, 0, x + 1.6, -11, 15, 0.3); });
      k.with({ mat: 'carpet', tint: rug, uv: 1.1 }, () => k.box(-36, 4.6, 8, 36, 5.8, done, 0));
      k.with({ mat: 'fabric', tint: [1.24, 1.16, 1] }, () => { const n = l ? 9 : 30; for (let i = 0; i <= n; i++) { const x = -35.5 + (71 * i) / n; k.box(x - (l ? 0.7 : 0.25), 5, done, x + (l ? 0.7 : 0.25), 5.5, 78); } });
      if (!l) for (let i = 0; i < 7; i++) k.with({ mat: 'fabric', tint: CLOTH[(i + v) % CLOTH.length]! }, () => k.ball(-32 + i * 10.6, 4.4, 82 - (i % 2) * 5, 2.7, 2.7, 3.1, 8, 6));
    },
    solids: () => [box(92, 7, 0, 88, 0, 9, 'carpet'), box(76, 11, 0, 17, 0, -15, 'wood')],
  },
  forge: {
    mat: 'brick', size: [104, 66, 118],
    build: (k, l, v) => k.at(-10, 0, 0, () => {
      k.with({ mat: 'brick', tint: [1.24, 0.9, 0.66] }, () => { k.box(-40, -26, 0, 40, 28, 30, 1); k.box(-40, -26, 30, 40, -20, 35, 0.6); for (const x of [-40, 34]) k.box(x, -20, 30, x + 6, 28, 35, 0.6); k.box(-40, 22, 30, 40, 30, 74, 0.8); });
      k.with({ mat: 'adobe', tint: [0.72, 0.6, 0.5] }, () => k.loft([[v3(-40, 0, 74), v3(40, 0, 74), v3(40, 30, 74), v3(-40, 30, 74)], [v3(-14, 14, 104), v3(14, 14, 104), v3(14, 30, 104), v3(-14, 30, 104)], [v3(-12, 16, 118), v3(12, 16, 118), v3(12, 30, 118), v3(-12, 30, 118)]], { caps: true, crease: 20 }));
      const r = new Rng(v + 5); k.with({ mat: 'dirt', tint: [0.2, 0.18, 0.17] }, () => { for (let i = 0; i < (l ? 6 : 22); i++) k.ball(r.range(-30, 30), r.range(-16, 18), 31 + r.range(0, 2), r.range(4, 8), r.range(4, 7), r.range(2, 4), 6, 4); });
      k.with({ mat: 'emissive', tint: [1, 0.34, 0.07] }, () => { for (let i = 0; i < (l ? 3 : 11); i++) k.ball(r.range(-13, 13), r.range(-9, 11), 32.6 + r.range(0, 2), r.range(2, 4.4), r.range(2, 4), r.range(1.4, 2.4), 6, 4); });
      if (!l) { k.with({ mat: 'steel', tint: [0.4, 0.36, 0.33] }, () => { k.box(8, -34, 35.4, 9.6, 6, 36.6, 0.2); k.box(-20, -31, 35.4, -18.4, 2, 36.6, 0.2); }); k.with({ mat: 'fabric', tint: [0.42, 0.27, 0.17] }, () => k.loft([[v3(41, -8, 16), v3(41, 12, 16), v3(41, 12, 20), v3(41, -8, 20)], [v3(60, -12, 10), v3(60, 16, 10), v3(60, 16, 28), v3(60, -12, 28)]], { caps: true, crease: 20 })); }
    }),
    solids: () => [box(80, 54, 0, 33, -10, 1), box(80, 9, 33, 74, -10, 26), box(52, 22, 74, 118, -10, 19)],
    lights: () => [{ pos: v3(-10, -8, 48), color: [1, 0.42, 0.14], power: 22, radius: 320, flicker: 0.35 }],
  },
  anvil: {
    mat: 'beam', size: [38, 24, 36],
    build: (k, l) => { k.with({ mat: 'beam', tint: [1, 0.9, 0.78] }, () => k.lathe([[0, 0], [11.4, 0], [10.6, 3], [10.4, 19], [9.6, 20], [0, 20]], l ? 8 : 16, { crease: 40 })); k.with({ mat: 'steel', tint: [0.46, 0.44, 0.43] }, () => { k.box(-6, -4.4, 20, 6, 4.4, 22.4, 0.5); k.box(-4, -2.8, 22.4, 4, 2.8, 27, 0.5); k.box(-9, -4, 27, 8, 4, 32, 0.6); k.at(8, 0, 29.8, () => k.rot('y', 90, () => k.lathe([[2.6, 0], [1.9, 5], [0.4, 10], [0, 10.4]], l ? 6 : 12))); }); if (!l) { k.with({ mat: 'wood', tint: wood(1) }, () => k.at(-3, -1, 33.4, () => k.rot('z', 34, () => k.box(-13, -0.9, 0, 4, 0.9, 1.7, 0.4)))); k.with({ mat: 'steel', tint: [0.5, 0.48, 0.46] }, () => k.at(-3, -1, 32, () => k.rot('z', 34, () => k.box(3, -4, 0, 7, 4, 4, 0.5)))); } },
    solids: () => [cyl(11, 0, 20), box(18, 8, 20, 32, 0, 0, 'steel')],
  },
  banner: {
    // the standard of a khan: a cloth with two tails and a tuft of horsehair
    mat: 'beam', size: [130, 22, 260],
    build: (k, l, v) => {
      k.with({ mat: 'beam', tint: [1.5, 0.62, 0.4] }, () => { k.cyl(2.2, 0, 236, l ? 6 : 10); k.lathe([[0, 0], [9, 0], [9, 5], [5, 9], [2.4, 18]], l ? 6 : 12, { crease: 40 }); });
      k.with({ mat: 'steel', tint: [1.6, 1.15, 0.45] }, () => { k.at(0, 0, 234, () => k.lathe([[2, 0], [4.4, 1.6], [4.4, 3], [2, 5], [3.6, 8], [3, 11], [1, 13], [2, 15], [0, 25]], l ? 6 : 12, { crease: 50 })); k.at(0, 0, 214, () => k.tube(3.4, 2, 0, 3, l ? 6 : 12)); });
      k.with({ mat: 'fabric', tint: [0.13, 0.1, 0.09] }, () => k.lathe([[2.6, 232], [6.4, 228], [7.6, 216], [6.2, 200], [3.4, 190], [2.3, 192]], l ? 7 : 14, { crease: 60 }));
      const n = l ? 4 : 14, at = (u: number, z: number): V3 => v3(2 + u * 62, Math.sin(u * 7 + v) * 4.6 * u, z - u * 9 + Math.sin(u * 5 + z * 0.03) * 1.6), c: RGB = ([[0.12, 0.62, 0.68], [0.74, 0.16, 0.11]] as RGB[])[v % 2]!;
      const strip = (z0: (u: number) => number, z1: (u: number) => number, tint: RGB): void => { k.with({ mat: 'fabric', tint }, () => { for (let i = 0; i < n; i++) { const u = i / n, w = (i + 1) / n, q = [at(u, z0(u)), at(w, z0(w)), at(w, z1(w)), at(u, z1(u))]; k.poly(q); k.poly([...q].reverse()); } }); }, gap = (u: number): number => Math.max(0, u - 0.62) * 34;
      strip((u) => 166 + gap(u), (u) => 184, c); strip(() => 146, (u) => 163 - gap(u) * 0.9, c); strip((u) => 163 - gap(u) * 0.9, (u) => 166 + gap(u) * (u > 0.62 ? 0 : 1), [1.1, 0.82, 0.3]);
    },
    solids: () => [cyl(4, 0, 230)],
  },
};

/** Wooden veranda column with carved capital, generated for a given height. */
export function woodColumn(k: MeshKit, h: number, tint: RGB, lod = 0): void {
  k.with({ mat: 'sandstone' }, () => k.lathe([[0, 0], [8, 0], [8, 3], [6, 5], [6.6, 8], [4.4, 10]], lod ? 8 : 16, { crease: 40 }));
  k.with({ mat: 'beam', tint, uv: 0.8 }, () => {
    k.lathe([[4, 9], [5.4, 13], [3.6, 17], [4.2, 22], [3.4, h * 0.7], [3, h - 26], [4.2, h - 22], [3.4, h - 18], [5, h - 13], [7.4, h - 7], [7.4, h - 5]], lod ? 8 : 16, { crease: 50 });
    k.box(-8, -8, h - 5, 8, 8, h - 2.4, 0.5);
    k.extrude(rounded([[-22, h - 2.4, 3], [-12, h - 4, 2], [12, h - 4, 2], [22, h - 2.4, 3], [24, h + 3], [-24, h + 3]]), -3.4, 3.4, { bevel: 0.6 });
  });
}
/** Stone column with base and capital. */
export function stoneColumn(k: MeshKit, h: number, r: number, mat: string, tint: RGB, lod = 0): void {
  const s = lod ? 10 : 22;
  k.with({ mat, tint }, () => {
    k.box(-r * 1.45, -r * 1.45, 0, r * 1.45, r * 1.45, r * 0.45, 0.8);
    k.lathe([[r * 1.35, r * 0.45], [r * 1.35, r * 0.7], [r * 1.1, r * 0.9], [r * 1.18, r * 1.1], [r, r * 1.3], [r * 0.94, h * 0.5], [r * 0.88, h - r * 1.7], [r * 1.02, h - r * 1.55], [r * 0.9, h - r * 1.35], [r * 1.35, h - r * 0.55], [r * 1.42, h - r * 0.45]], s, { crease: 38 });
    k.box(-r * 1.55, -r * 1.55, h - r * 0.45, r * 1.55, r * 1.55, h, 0.8);
  });
}
export { catenary, circle2, awning, puff, tuft, CLOTH, WOODS };
