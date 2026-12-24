/**
 * Building blocks shared by all weapon models. Weapon space: +X toward the muzzle, +Y left, +Z up,
 * origin where the web of the shooting hand sits. Lengths in HU (one HU is one inch).
 */
import { matRotate, MeshKit, rounded, circle2, type P2, type Paint, type RGB } from '../meshKit.ts';
import { v3, type V3 } from '../../Physics/vec.ts';

/** A weapon is a set of named parts; everything except `body` can move on its own. */
export class PartKit {
  readonly parts = new Map<string, { kit: MeshKit; pivot: [number, number, number] }>();
  readonly lod: number;
  /** Round-section segments: fine up close, coarse in other players' hands. */
  readonly seg: number;
  constructor(lod = 0) { this.lod = lod; this.seg = lod ? 8 : 20; }
  part(name: string, fn: (k: MeshKit) => void, pivot: [number, number, number] = [0, 0, 0]): this {
    let p = this.parts.get(name);
    if (!p) { p = { kit: new MeshKit(), pivot }; this.parts.set(name, p); }
    fn(p.kit); return this;
  }
}

export const P = {
  gun: (t = 1): Paint => ({ mat: 'gunmetal', tint: [t, t, t * 1.02] }),
  steel: (t = 1): Paint => ({ mat: 'bright', tint: [t, t, t] }),
  brass: { mat: 'bright', tint: [1.3, 0.94, 0.42] } as Paint,
  copper: { mat: 'bright', tint: [1.1, 0.6, 0.36] } as Paint,
  poly: (tint: RGB = [1, 1, 1]): Paint => ({ mat: 'polymer', tint }),
  /** A bright part, given by its own colour: a tint of the dark polymer never gets there. */
  paint: ([r, g, b]: RGB): Paint => ({ mat: 'plastic', tint: [r / 0.41, g / 0.41, b / 0.41] }),
  /** The coat that weapon finishes replace. */
  coat: (tint: RGB): Paint => ({ mat: 'guncoat', tint }),
  wood: (tint: RGB = [1, 1, 1]): Paint => ({ mat: 'gunwood', tint }),
  leather: (tint: RGB = [0.7, 0.5, 0.36]): Paint => ({ mat: 'leather', tint }),
  nylon: (tint: RGB = [0.4, 0.4, 0.4]): Paint => ({ mat: 'nylon', tint }),
  glow: (tint: RGB): Paint => ({ mat: 'emissive', tint }),
  glass: { mat: 'darkglass', tint: [1.2, 1.5, 1.7] } as Paint,
};

/** Runs fn with local +Z along world +X, for turned parts on the bore line. */
export const alongX = (k: MeshKit, x: number, y: number, z: number, fn: () => void): void => { k.at(x, y, z, () => k.push(matRotate('y', 90), fn)); };
export const alongY = (k: MeshKit, x: number, y: number, z: number, fn: () => void): void => { k.at(x, y, z, () => k.push(matRotate('x', -90), fn)); };
/** Local +Z points to the right side of the weapon: for handles that stick out there. */
export const alongMinusY = (k: MeshKit, x: number, y: number, z: number, fn: () => void): void => { k.at(x, y, z, () => k.push(matRotate('x', 90), fn)); };
/** Turned profile along the bore: points are [x, radius]. */
export function turned(k: MeshKit, y: number, z: number, pts: readonly P2[], seg: number, crease = 35): void {
  alongX(k, 0, y, z, () => k.lathe([[0, pts[0]![0]], ...pts.map(([x, r]) => [r, x] as P2), [0, pts[pts.length - 1]![0]]], seg, { crease }));
}
/** Cross-section outline (y, z) pulled along the bore from x0 to x1. */
export function pull(k: MeshKit, outline: P2[], x0: number, x1: number, bevel = 0.05, holes: P2[][] = [], smooth = 34): void {
  k.push(matRotate('z', -90), () => k.extrude(outline.map(([y, z]) => [-y, z] as P2), x0, x1, { bevel, holes: holes.map((h) => h.map(([y, z]) => [-y, z] as P2)), smooth }));
}
/** Side outline (x, z) with a symmetric width. */
export function side(k: MeshKit, outline: P2[], width: number, bevel = 0.06, holes: P2[][] = [], y = 0, smooth = 34): void { k.extrude(outline, y - width / 2, y + width / 2, { bevel, holes, smooth }); }

/** Toothed accessory rail whose top is at z. dir 0 up, 90 right side, 180 down, 270 left side. */
export function rail(k: MeshKit, x0: number, x1: number, y: number, z: number, dir = 0, lod = 0): void {
  k.at(0, y, z, () => k.push(matRotate('x', dir), () => {
    const w = 0.415; pull(k, [[-w, 0], [-w, -0.12], [-0.26, -0.26], [-0.26, -0.36], [0.26, -0.36], [0.26, -0.26], [w, -0.12], [w, 0]], x0, x1, 0.015);
    if (lod) return;
    const n = Math.floor((x1 - x0 - 0.1) / 0.394); for (let i = 0; i < n; i++) k.cbox(x0 + 0.2 + i * 0.394 + (x1 - x0 - 0.4 - (n - 1) * 0.394) / 2, 0, 0.05, 0.2, w * 1.96, 0.13, 0.025);
  }));
}
/** Slotted screw head on a side face. s = +1 left, -1 right. */
export function screw(k: MeshKit, x: number, y: number, z: number, r: number, s: 1 | -1, ang = 30): void {
  alongY(k, x, y, z, () => k.push(matRotate('z', ang), () => { k.cyl(r, s > 0 ? -0.02 : -0.05, s > 0 ? 0.05 : 0.02, 10, 0.015); k.with({ mat: 'gunmetal', tint: [0.25, 0.25, 0.25] }, () => k.cbox(0, 0, s * 0.051, r * 1.5, r * 0.28, 0.006)); }));
}
export const pin = (k: MeshKit, x: number, z: number, r: number, half: number): void => alongY(k, x, 0, z, () => k.cyl(r, -half, half, 12, 0.02));

/** Rounded cross-section in local axes: half sizes a (first axis) and b (second), corner exponent e (2 ellipse, 5 almost square). */
export function ovalRing(c: V3, U: V3, V: V3, a: number, b: number, e: number, n: number): V3[] {
  return Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), x = Math.sign(ct) * Math.abs(ct) ** (2 / e) * a, y = Math.sign(st) * Math.abs(st) ** (2 / e) * b; return v3(c.x + U.x * x + V.x * y, c.y + U.y * x + V.y * y, c.z + U.z * x + V.z * y); });
}
/** Skin over upright sections: rows are [x front, x back, z, half width, corner exponent]; for grips, stocks and butts. */
export function skinDown(k: MeshKit, rows: readonly (readonly [number, number, number, number, number?])[], seg = 20, crease = 50): void {
  const rings = rows.map(([xf, xb, z, w, e]) => ovalRing(v3((xf + xb) / 2, 0, z), v3(1, 0, 0), v3(0, 1, 0), Math.abs(xf - xb) / 2, w, e ?? 2.8, seg));
  if (rows[0]![2] > rows[rows.length - 1]![2]) rings.reverse();
  k.loft(rings, { crease });
}
/** Skin over sections along the bore: rows are [x, z top, z bottom, half width, corner exponent]. */
export function skinAlong(k: MeshKit, rows: readonly (readonly [number, number, number, number, number?])[], seg = 20, crease = 50, y = 0): void {
  const rings = rows.map(([x, zt, zb, w, e]) => ovalRing(v3(x, y, (zt + zb) / 2), v3(0, 1, 0), v3(0, 0, 1), w, (zt - zb) / 2, e ?? 2.8, seg));
  if (rows[0]![0] > rows[rows.length - 1]![0]) rings.reverse();
  k.loft(rings, { crease });
}
/** Pistol grip: slanted, rounded, with finger swell. x is the centre at the top, z1 top, z0 bottom, lean how far back the bottom lies. */
export function grip(k: MeshKit, o: { x: number; z1: number; z0: number; lean: number; depth: number; width: number; swell?: number; flare?: number; e?: number; fingers?: number }, lod = 0): void {
  const h = o.z1 - o.z0, s = o.swell ?? 0.08, f = o.flare ?? 0.1, N = lod ? 5 : 16, rows: [number, number, number, number, number][] = [];
  const at = (t: number, k0 = 1): void => { const c = o.x - o.lean * t, fr = o.depth / 2 + (o.fingers ? Math.sin(t * Math.PI * 6.2 - 0.6) * o.fingers * Math.sin(Math.PI * Math.min(1, t * 1.1)) : Math.sin(t * Math.PI * 2.6 - 0.5) * s) + f * t * t, bk = o.depth / 2 + Math.sin(t * Math.PI) * s * 1.6 + f * t * t * 0.7; rows.push([c + fr * k0, c - bk * k0, o.z1 - h * t, (o.width / 2) * (1 - 0.06 * Math.cos(t * Math.PI * 2)) * k0, o.e ?? 2.7]); };
  for (let i = 0; i <= N; i++) at(i / N);
  const l = rows[N]!; rows[N] = [l[0], l[1], l[2] + 0.1, l[3], l[4]]; at(1, 0.9);
  skinDown(k, rows, lod ? 10 : 22);
}
/** Guard bow in front of a trigger. */
export function guard(k: MeshKit, x0: number, x1: number, zTop: number, zLow: number, w = 0.42, t = 0.12, square = false): void {
  const r = square ? 0.25 : 0.62, out = rounded([[x0, zTop], [x0, zLow, r], [x1, zLow, r + (square ? 0 : 0.3)], [x1, zTop]], 6), inn = rounded([[x0 + t, zTop + 0.02], [x0 + t, zLow + t, r - t * 0.6], [x1 - t, zLow + t, r + (square ? 0 : 0.3) - t * 0.6], [x1 - t, zTop + 0.02]], 6);
  side(k, [...out, ...inn.reverse()], w, 0.035);
}
export function trigger(k: MeshKit, x: number, zTop: number, h = 0.95, w = 0.28): void {
  const o: P2[] = [], i: P2[] = []; for (let n = 0; n <= 8; n++) { const t = n / 8, b = Math.sin(t * Math.PI * 0.62) * 0.2 - t * 0.14; o.push([x - b + 0.09 * (1 - t * 0.5) + 0.03, zTop - h * t]); i.push([x - b - 0.1 * (1 - t * 0.4), zTop - h * t]); }
  side(k, [...o, ...i.reverse()], w, 0.04);
}
/**
 * Box magazine bent along an arc. Starts at (x, z) under the well and curves forward by `bend` degrees over its length.
 * Returns the outline end so that a floor plate can be added.
 */
export function magazine(k: MeshKit, o: { x: number; z: number; depth: number; width: number; len: number; bend: number; tilt?: number; ribs?: number; plate?: number }, lod = 0): void {
  const N = 12, front: P2[] = [], back: P2[] = []; let x = o.x, z = o.z, a = -Math.PI / 2 + ((o.tilt ?? 0) * Math.PI) / 180; const da = (o.bend * Math.PI) / 180 / N, ds = o.len / N, at: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) { const nx = -Math.sin(a), nz = Math.cos(a); front.push([x + (nx * o.depth) / 2, z + (nz * o.depth) / 2]); back.push([x - (nx * o.depth) / 2, z - (nz * o.depth) / 2]); at.push([x, z, a]); x += Math.cos(a) * ds; z += Math.sin(a) * ds; a += da; }
  side(k, [...front, ...back.slice().reverse()], o.width, 0.11, [], 0, 40);
  const n = o.ribs ?? 0;
  if (!lod) for (let r = 0; r < n; r++) { const off = (r / (n - 1 || 1) - 0.5) * o.depth * 0.62, strip: P2[] = [], b2: P2[] = []; for (let i = 1; i < N; i++) { const [cx, cz, ca] = at[i]!, nx = -Math.sin(ca), nz = Math.cos(ca); strip.push([cx + nx * (off + 0.07), cz + nz * (off + 0.07)]); b2.push([cx + nx * (off - 0.07), cz + nz * (off - 0.07)]); } for (const s of [-1, 1]) k.extrude([...strip, ...b2.slice().reverse()], (s * o.width) / 2 - 0.05, (s * o.width) / 2 + 0.05, { bevel: 0.04, smooth: 40 }); }
  if (o.plate) { const [cx, cz, ca] = at[N]!; k.at(cx, 0, cz, () => k.push(matRotate('y', (-ca * 180) / Math.PI - 90), () => k.cbox(0, 0, -0.02, o.depth + o.plate!, o.width + o.plate!, 0.22, 0.07))); }
}
/** A cartridge lying along +X. */
export function round(k: MeshKit, x: number, y: number, z: number, r: number, len: number, tip = 0.42, seg = 10): void {
  const c = len * (1 - tip); k.with(P.brass, () => turned(k, y, z, [[x, r * 0.92], [x + r * 0.3, r * 0.92], [x + r * 0.34, r * 0.72], [x + r * 0.6, r], [x + c * 0.82, r * 0.96], [x + c, r * 0.72]], seg)); k.with(P.copper, () => turned(k, y, z, [[x + c * 0.98, r * 0.68], [x + c + len * tip * 0.45, r * 0.6], [x + c + len * tip * 0.85, r * 0.28], [x + len, r * 0.05]], seg));
}
/** Ring of flutes for knobs and turrets. */
export function knob(k: MeshKit, r: number, z0: number, z1: number, teeth: number, lod = 0): void {
  if (lod) { k.cyl(r, z0, z1, 10, 0.03); return; }
  const o: P2[] = []; for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * Math.PI * 2, q = i % 2 ? r : r * 0.93; o.push([Math.cos(a) * q, Math.sin(a) * q]); }
  k.push(matRotate('x', -90), () => k.extrude(o, -z1, -z0, { bevel: 0.025, smooth: 10 }));
}
/** Telescopic sight along +X at height z; the eyepiece is at x0. */
export function scope(k: MeshKit, x0: number, x1: number, z: number, o: { r: number; bell: number; eye: number; lod: number; coat: Paint }): void {
  const s = o.lod ? 12 : 28, L = x1 - x0;
  k.with(o.coat, () => turned(k, 0, z, [[x0, o.eye * 0.9], [x0 + 0.08, o.eye], [x0 + L * 0.17, o.eye], [x0 + L * 0.24, o.r], [x0 + L * 0.66, o.r], [x0 + L * 0.78, o.bell], [x1 - 0.08, o.bell], [x1, o.bell * 0.93]], s));
  k.with(P.glass, () => { alongX(k, x1, 0, z, () => k.cyl(o.bell * 0.86, -0.02, 0.012, s)); alongX(k, x0, 0, z, () => k.cyl(o.eye * 0.82, -0.012, 0.02, s)); });
  k.with(P.gun(0.7), () => { k.at(x0 + L * 0.46, 0, z + o.r, () => { k.cyl(o.r * 0.72, -0.1, 0.14, 16, 0.03); knob(k, o.r * 0.66, 0.14, 0.55, 14, o.lod); }); alongY(k, x0 + L * 0.46, -o.r, z, () => { k.cyl(o.r * 0.7, -0.14, 0.1, 16, 0.03); knob(k, o.r * 0.62, -0.5, -0.14, 14, o.lod); }); alongX(k, x0 + L * 0.2, 0, z, () => knob(k, o.eye * 1.02, -0.16, 0.16, 22, o.lod)); });
}
export const oct = (w: number, h: number, c: number, z: number): P2[] => [[-w + c, z - h], [w - c, z - h], [w, z - h + c], [w, z + h - c], [w - c, z + h], [-w + c, z + h], [-w, z + h - c], [-w, z - h + c]];
export const knobby = (k: MeshKit, lod: number): void => { k.cyl(0.26, 0, 0.18, lod ? 8 : 14, 0.03); };
/** Rounded rubber butt pad between two heights. */
export const buttPad = (k: MeshKit, x0: number, x1: number, z1: number, z0: number, w: number): void => { side(k, rounded([[x0, z1, 0.05], [x1, z1 - 0.05, 0.35], [x1 - 0.12, (z0 + z1) / 2, 3], [x1, z0 + 0.05, 0.35], [x0, z0, 0.05]], 5), w * 2, 0.16); };
/** Catmull-Rom resampling of a control path. */
export function smoothPath(p: V3[], n: number): V3[] {
  if (n <= 1) return p; const o: V3[] = [];
  for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!; for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, f = (A: number, B: number, C: number, D: number): number => 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t2 + (3 * B - A - 3 * C + D) * t3); o.push(v3(f(a.x, b.x, c.x, d.x), f(a.y, b.y, c.y, d.y), f(a.z, b.z, c.z, d.z))); } }
  o.push(p[p.length - 1]!); return o;
}
export { MeshKit, matRotate, rounded, circle2, v3 };
export type { P2, V3, Paint, RGB };
