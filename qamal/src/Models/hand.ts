/**
 * Hand and forearm: joint layout, posing, and the sculpted glove meshes.
 * Hand space of the RIGHT hand: origin at the wrist, +X toward the fingers, +Z out of the back of the hand,
 * +Y toward the thumb. The left hand is its mirror image across Y. Lengths in HU (one HU is one inch).
 */
import { axisAngle, basis, qmul, smooth01, unit, Xf, type N3, type N4 } from '../Animation/xf.ts';
import { cone, ellipsoid, flatCone, roundBox, smax, smin, surfaceNets, decimate, wobble, type Field, type SdfMesh } from './sdf.ts';
import type { RGB } from './meshKit.ts';

export interface Finger { base: N3; dir: N3; dorsal: N3; len: N3; r: readonly [number, number, number, number]; bindSpread: number }
const D = Math.PI / 180, dirZ = (deg: number, z = 0): N3 => [Math.cos(deg * D), Math.sin(deg * D), z];
/** Thumb, index, middle, ring, little. */
export const FINGERS: readonly Finger[] = [
  { base: [0.95, 0.95, -0.28], dir: unit([0.7, 0.6, -0.38]), dorsal: [-0.12, 0.62, 0.76], len: [1.72, 1.28, 1.0], r: [0.6, 0.5, 0.42, 0.35], bindSpread: 0 },
  { base: [3.72, 1.18, 0.1], dir: dirZ(2), dorsal: [0, 0, 1], len: [1.68, 1.0, 0.8], r: [0.43, 0.385, 0.35, 0.3], bindSpread: 9 },
  { base: [3.88, 0.4, 0.18], dir: dirZ(0), dorsal: [0, 0, 1], len: [1.84, 1.12, 0.84], r: [0.44, 0.39, 0.355, 0.305], bindSpread: 2 },
  { base: [3.7, -0.38, 0.14], dir: dirZ(-2), dorsal: [0, 0, 1], len: [1.72, 1.04, 0.82], r: [0.42, 0.37, 0.34, 0.295], bindSpread: -5 },
  { base: [3.3, -1.12, 0], dir: dirZ(-4), dorsal: [0, 0, 1], len: [1.32, 0.78, 0.72], r: [0.375, 0.33, 0.3, 0.265], bindSpread: -13 },
];
export const FOREARM = 10.6;
/** How far behind the wrist the sleeve is sculpted, and how far it goes on in the picture: an arm stretched far out must not show where it was cut. */
export const SLEEVE_CUT = 12.4, SLEEVE = 24;
/** Draws the end of a sculpted sleeve out to its full length; the cloth keeps the scale of its pattern. */
export function longSleeve(d: { pos: Float32Array; uv: Float32Array }): void {
  const from = 1.4 - SLEEVE_CUT, k = (SLEEVE + from) / 1.4;
  for (let i = 0; i < d.pos.length; i += 3) { const x = d.pos[i]!; if (x > from) continue; const to = from + (x - from) * k; d.pos[i] = to; d.uv[(i / 3) * 2]! *= to / x; }
}
/** 0 forearm at the elbow, 1 forearm at the wrist, 2 hand, 3.. three bones per finger. */
export const ARM_BONES = 18;

/** Finger joints in degrees: curl of the three joints of each finger, sideways spread of each finger. */
export interface HandPose { c: number[]; s: number[] }
export const OPEN: HandPose = { c: [0, 5, 5, 8, 10, 6, 8, 10, 6, 10, 12, 8, 12, 14, 8], s: [0, 3, 0, -3, -6] };
export const FIST: HandPose = { c: [18, 38, 45, 82, 95, 62, 84, 98, 62, 86, 98, 60, 88, 96, 58], s: [-12, 0, 0, 0, 0] };
export const RELAX: HandPose = { c: [6, 14, 14, 24, 30, 18, 28, 34, 20, 32, 36, 20, 34, 36, 20], s: [0, 2, 0, -1, -2] };
export const POINT: HandPose = { c: [16, 30, 30, 4, 6, 4, 80, 92, 58, 84, 94, 58, 86, 92, 56], s: [-8, 0, 0, 0, 0] };
export const PINCH: HandPose = { c: [22, 18, 22, 48, 44, 22, 52, 48, 26, 50, 52, 30, 46, 50, 30], s: [-14, 2, 0, -2, -4] };
export function blendPose(a: HandPose, b: HandPose, t: number, out: HandPose): HandPose { for (let i = 0; i < 15; i++) out.c[i] = a.c[i]! + (b.c[i]! - a.c[i]!) * t; for (let i = 0; i < 5; i++) out.s[i] = a.s[i]! + (b.s[i]! - a.s[i]!) * t; return out; }
export const newPose = (p: HandPose = RELAX): HandPose => ({ c: p.c.slice(), s: p.s.slice() });

const BASES: Xf[] = FINGERS.map((f) => new Xf(f.base[0], f.base[1], f.base[2]).rot(basis(f.dir, f.dorsal)));
const J = new Xf(), K = new Xf(), Y0: N3 = [0, 1, 0];
const bend = (deg: number): N4 => axisAngle(Y0[0], Y0[1], Y0[2], deg);
/** Finger joints of a right hand in hand space, three per finger. */
export function fingerJoints(pose: HandPose, out: Xf[], extra = 0): Xf[] {
  for (let f = 0; f < 5; f++) {
    const F = FINGERS[f]!; J.copy(BASES[f]!); K.pos(0, 0, 0).rot(qmul(axisAngle(0, 0, 1, pose.s[f]! + extra * F.bindSpread), bend(pose.c[f * 3]!))); J.mul(J, K); out[f * 3]!.copy(J);
    for (let j = 1; j < 3; j++) { K.pos(F.len[j - 1]!, 0, 0).rot(bend(pose.c[f * 3 + j]!)); J.mul(J, K); out[f * 3 + j]!.copy(J); }
  }
  return out;
}
/** Mirror image across the XZ plane, used for the left hand. */
export function mirror(a: Xf): Xf { a.y = -a.y; a.qx = -a.qx; a.qz = -a.qz; return a; }

const ZERO: HandPose = { c: new Array<number>(15).fill(0), s: [0, 0, 0, 0, 0] };
/** Joint frames the mesh was sculpted in. */
export const BIND: Xf[] = (() => { const o = [new Xf(-FOREARM, 0, 0), new Xf(-FOREARM, 0, 0), new Xf(), ...fingerJoints(ZERO, Array.from({ length: 15 }, () => new Xf()), 1)]; return o; })();

// ------------------------------------------------------------------------------------------------ sculpting
/** Finger axis points in the sculpting pose. */
const AXES = FINGERS.map((_, f) => { const p: N3[] = []; for (let j = 0; j < 3; j++) { const b = BIND[3 + f * 3 + j]!; p.push([b.x, b.y, b.z]); } const e = BIND[3 + f * 3 + 2]!.point(FINGERS[f]!.len[2]!, 0, 0); p.push([e[0]!, e[1]!, e[2]!]); return p; });
const palm: Field = (x, y, z) => {
  let d = 9; const m: [N3, N3, number, number][] = [[[0.35, 0.5, 0], [3.6, 1.12, 0.08], 0.58, 0.5], [[0.35, 0.15, 0.05], [3.75, 0.4, 0.16], 0.6, 0.52], [[0.35, -0.2, 0.02], [3.55, -0.36, 0.12], 0.58, 0.5], [[0.35, -0.5, -0.05], [3.15, -1.06, -0.02], 0.54, 0.45]];
  for (const [a, b, r, s] of m) d = smin(d, cone(x, y, z, a, b, r, s), 0.42);
  d = smin(d, ellipsoid(x, y, z, [1.35, 0.95, -0.42], [1.15, 0.72, 0.5]), 0.45); d = smin(d, ellipsoid(x, y, z, [1.4, -0.72, -0.34], [1.25, 0.58, 0.46]), 0.4);
  return smin(d, flatCone(x, y, z, [-1.3, 0, 0], [0.5, 0, 0], 1.1, 1.12, [0, 0, 1], 0.76), 0.55);
};
const finger = (f: number, grow = 0): Field => { const p = AXES[f]!, r = FINGERS[f]!.r; return (x, y, z) => { let d = cone(x, y, z, p[0]!, p[1]!, r[0]! + grow, r[1]! + grow); d = smin(d, cone(x, y, z, p[1]!, p[2]!, r[1]! + 0.012 + grow, r[2]! + grow), 0.06); return smin(d, cone(x, y, z, p[2]!, p[3]!, r[2]! + 0.012 + grow, r[3]! + grow), 0.06); }; };
const FF = [0, 1, 2, 3, 4].map((f) => finger(f));
/** Bare glove volume. */
export const gloveField: Field = (x, y, z) => { let d = palm(x, y, z); if (x > 0.2) { d = smin(d, FF[0]!(x, y, z), 0.42); let g = 9; for (let f = 1; f < 5; f++) g = Math.min(g, FF[f]!(x, y, z)); d = smin(d, g, x > 4.4 ? 0.03 : 0.2); } return d; };
const sleeveR = (x: number): number => { const t = Math.max(0, Math.min(1, (-x - 1) / 9.6)); return 1.3 + 0.62 * Math.sin(Math.min(1, t * 1.25) * 1.45); };

export interface SculptPiece { mesh: SdfMesh; mat: string; tint: RGB; uv: number; wear: number }
type Region = Field;
/** Raised panel following a surface: thickness t above the field, limited to a region. */
const panel = (f: Field, t: number, region: Region, round = 0.06): Field => (x, y, z) => smax(smax(f(x, y, z) - t, -(f(x, y, z) + 0.12), 0.03), region(x, y, z), round);

/** All pieces of one right arm. The left arm uses the same pieces mirrored. `share` below 1 is for arms seen from afar: that part of the triangles, and nothing small. */
export function sculptArm(team: 'att' | 'def', side: 'r' | 'l', fine: number, share = 1): SculptPiece[] {
  const out: SculptPiece[] = [], add = (f: Field, min: N3, max: N3, step: number, target: number, mat: string, tint: RGB, uv = 1, wear = 0): void => { if (share < 1 && target < 650) return; const m = surfaceNets(f, min, max, (step * (share < 1 && target > 3000 ? 1.7 : 1)) / fine); out.push({ mesh: decimate(m, target * fine * share), mat, tint, uv, wear }); };
  const A = team === 'att', glove: RGB = A ? [0.55, 0.47, 0.4] : [0.3, 0.33, 0.36], pad: RGB = A ? [0.42, 0.3, 0.22] : [0.17, 0.18, 0.19], sleeve: RGB = A ? [0.98, 0.8, 0.56] : [0.26, 0.42, 0.46];
  // glove with fine creases at the joints
  const crease: Field = (x, y, z) => { let c = 0; for (let f = 0; f < 5; f++) for (let j = 1; j < 3; j++) { const p = AXES[f]![j]!, q = AXES[f]![j + 1]!, dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz), s = ((x - p[0]) * dx + (y - p[1]) * dy + (z - p[2]) * dz) / l, r = Math.hypot(x - p[0], y - p[1], z - p[2]); if (r < 0.7) c += Math.cos(s * 22) * Math.exp(-s * s * 22) * 0.02; } return c; };
  add((x, y, z) => gloveField(x, y, z) + crease(x, y, z) + (x < 3.2 ? wobble(x * 1.6, y * 1.6, z * 1.6) * 0.018 : 0), [-1.5, -2.2, -2.5], [8.2, 4.0, 1.3], 0.1, 7800, A ? 'leather' : 'nylon', glove, A ? 2.4 : 1.7);
  // reinforced palm and finger insides
  add(panel(gloveField, 0.035, (x, y, z) => Math.max(z + 0.42 + (x > 3.4 ? 0.12 : 0), 0.35 - x, x - 3.5, Math.abs(y + 0.1) - 1.5)), [0, -2, -1.4], [3.8, 2.4, 0.2], 0.1, 900, 'leather', pad, 2.6, 0.2);
  for (let f = 1; f < 5; f++) { const p = AXES[f]!, dy = p[1]![1] - p[0]![1], dx = p[1]![0] - p[0]![0]; for (const [j, a, b] of [[0, 0.5, 0.92], [1, 0.16, 0.86]] as const) { const q = p[j]!, e = p[j + 1]!, l = Math.hypot(e[0] - q[0], e[1] - q[1]); add(panel(FF[f]!, 0.045, (x, y, z) => { const s = ((x - q[0]) * (e[0] - q[0]) + (y - q[1]) * (e[1] - q[1])) / l, t = Math.abs((x - q[0]) * -(e[1] - q[1]) + (y - q[1]) * (e[0] - q[0])) / l; return Math.max(a * l - s, s - b * l, q[2] + 0.12 - z, t - 0.3); }), [Math.min(q[0], e[0]) - 0.5, Math.min(q[1], e[1]) - 0.6, -0.2], [Math.max(q[0], e[0]) + 0.5, Math.max(q[1], e[1]) + 0.6, 0.9], 0.075, 150, A ? 'leather' : 'polymer', pad, A ? 2.4 : 1.4, 0.35); } void dx; void dy; }
  if (A) {
    add(panel(gloveField, 0.06, (x, y, z) => Math.max(0.2 - z, 2.55 - x, x - 4.35 + Math.abs(y) * 0.28, Math.abs(y - 0.02) - 1.5), 0.08), [2.3, -1.8, 0], [4.7, 1.9, 1.1], 0.085, 700, 'leather', [0.3, 0.2, 0.15], 2.2, 0.5);
    // leather bracer with rolled rims and lacing
    const br: Field = (x, y, z) => Math.hypot(y, z * 1.12) - sleeveR(x) - 0.03;
    add(panel(br, 0.13, (x) => Math.max(-7.6 - x, x + 1.75), 0.1), [-8, -2.6, -2.5], [-1.3, 2.6, 2.5], 0.15, 1500, 'leather', [0.5, 0.3, 0.18], 1.9, 0.4);
    for (const x0 of [-7.5, -1.85]) add((x, y, z) => Math.hypot(x - x0, Math.hypot(y, z * 1.12) - sleeveR(x0) - 0.13) - 0.11, [x0 - 0.3, -2.6, -2.5], [x0 + 0.3, 2.6, 2.5], 0.1, 520, 'leather', [0.36, 0.22, 0.13], 1.9, 0.7);
    for (let i = 0; i < 4; i++) { const x0 = -6.7 + i * 1.35; add((x, y, z) => Math.max(Math.hypot(x - x0, Math.hypot(y, z * 1.12) - sleeveR(x0) - 0.17) - 0.07, z + 0.2), [x0 - 0.3, -2.5, -2.5], [x0 + 0.3, 2.5, 0], 0.085, 160, 'leather', [0.2, 0.13, 0.09], 1, 0.3); }
  } else {
    // moulded knuckle guard
    const kg: Field = (x, y, z) => { let d = 9; for (let f = 1; f < 5; f++) { const b = AXES[f]![0]!; d = smin(d, ellipsoid(x, y, z, [b[0] + 0.02, b[1], b[2] + 0.36], [0.5, 0.36, 0.25]), 0.16); } return d; };
    add(kg, [2.8, -1.8, 0], [4.7, 1.8, 0.95], 0.08, 700, 'polymer', [0.9, 0.95, 1], 1, 0.6);
    add(panel(gloveField, 0.05, (x, y, z) => Math.max(0.25 - z, 1.0 - x, x - 2.75, Math.abs(y + 0.05 - x * 0.05) - 0.85), 0.07), [0.7, -1.4, 0], [3, 1.5, 1], 0.085, 380, 'polymer', [0.95, 1, 1.05], 1, 0.45);
    // forearm plate and its straps
    const sl: Field = (x, y, z) => Math.hypot(y, z * 1.1) - sleeveR(x) - 0.1;
    add((x, y, z) => smax(smax(sl(x, y, z) - 0.34, 0.1 - sl(x, y, z), 0.05), Math.max(-8.1 - x + Math.abs(y) * 0.5, x + 2.5 + Math.abs(y) * 0.35, Math.abs(y) - 1.35, 0.4 - z), 0.12), [-8.5, -1.9, 0], [-2.2, 1.9, 3], 0.11, 900, 'polymer', [0.75, 0.95, 1], 1.4, 0.5);
    add((x, y, z) => smax(smax(sl(x, y, z) - 0.44, 0.2 - sl(x, y, z), 0.05), Math.max(-6.9 - x, x + 3.6, Math.abs(y) - 0.42, 0.4 - z), 0.08), [-7.2, -0.7, 0.5], [-3.3, 0.7, 3], 0.1, 300, 'polymer', [1.1, 1.5, 1.55], 1.4, 0.6);
    for (const x0 of [-7, -3.5]) add((x, y, z) => roundBox(x, Math.hypot(y, z * 1.08), 0, [x0, sleeveR(x0) + 0.09, 0], [0.42, 0.09, 1], 0.06), [x0 - 0.6, -2.6, -2.5], [x0 + 0.6, 2.6, 2.5], 0.1, 420, 'nylon', [0.24, 0.26, 0.28], 1, 0.1);
    if (side === 'l') { // wrist computer worn on the inside of the arm where it can be read while holding a rifle
      add((x, y, z) => roundBox(x, y, z, [-1.75, 0.1, 1.36], [0.72, 0.86, 0.26], 0.14), [-2.7, -1, 0.9], [-0.9, 1.2, 1.8], 0.07, 420, 'polymer', [0.6, 0.62, 0.65], 1, 0.6);
      add((x, y, z) => roundBox(x, y, z, [-1.75, 0.1, 1.61], [0.52, 0.66, 0.03], 0.02), [-2.4, -0.7, 1.5], [-1.1, 0.9, 1.75], 0.06, 160, 'darkglass', [1, 1.4, 1.6], 1, 0);
    }
  }
  // glove cuff with a pull tab
  add((x, y, z) => roundBox(x, Math.hypot(y, z * 1.28), 0, [-0.95, 1.28, 0], [0.62, 0.12, 1], 0.09) + wobble(x * 2, y * 2, z * 2) * 0.012, [-1.8, -1.7, -1.4], [-0.1, 1.7, 1.4], 0.085, 700, A ? 'leather' : 'nylon', A ? [0.4, 0.27, 0.18] : [0.28, 0.3, 0.32], 1, 0.3);
  add((x, y, z) => roundBox(x, y, z, [-0.95, -0.35, 1.04], [0.42, 0.8, 0.1], 0.07), [-1.6, -1.4, 0.7], [-0.3, 0.7, 1.35], 0.07, 200, 'nylon', A ? [0.5, 0.38, 0.26] : [0.4, 0.55, 0.6], 1, 0.2);
  // sleeve with folds that bunch up toward the elbow
  add((x, y, z) => { const r = Math.hypot(y, z * 1.1), a = Math.atan2(z, y), t = Math.max(0, Math.min(1, (-x - 1.3) / 10)), fold = Math.sin(x * 2.3 + Math.sin(a * 2 + x * 0.6) * 1.5) * (0.04 + 0.11 * t) + wobble(x * 0.9, y * 0.8, z * 0.8) * 0.09; return smax((r - sleeveR(x) - fold) * 0.8, Math.max(-SLEEVE_CUT - x, x + 1.25), 0.12); }, [-12.6, -2.9, -2.8], [-1, 2.9, 2.8], 0.17, 3400, 'camo', sleeve, 1, 0);
  return out;
}

/** Bone weights of a sculpted point (right-hand space): up to four [bone, weight] pairs. */
export function armWeights(x: number, y: number, z: number): [number, number][] {
  if (x < 0.4) { const w = smooth01((x + 1.0) / 1.3), t = smooth01((x + 9.5) / 7.5); return norm4([[2, w], [1, (1 - w) * t], [0, (1 - w) * (1 - t)]]); }
  const d = FF.map((f) => f(x, y, z)), near = Math.min(...d), out: [number, number][] = []; let hand = 0;
  for (let f = 0; f < 5; f++) {
    const own = Math.exp(-(d[f]! - near) / 0.11); if (own < 0.01) continue;
    const F = FINGERS[f]!, B = BIND[3 + f * 3]!, ax = B.dir(1, 0, 0), s = (x - B.x) * ax[0]! + (y - B.y) * ax[1]! + (z - B.z) * ax[2]!, l1 = F.len[0], l2 = l1 + F.len[1], fade = smooth01((0.62 - d[f]!) / 0.55);
    const w = fade * (f === 0 ? smooth01((s + 0.2) / 1.5) : smooth01((s + 0.42) / 0.84)), a = smooth01((s - l1 + 0.27) / 0.54), b = smooth01((s - l2 + 0.24) / 0.48), o = 3 + f * 3;
    hand += own * (1 - w); out.push([o, own * w * (1 - a)], [o + 1, own * w * a * (1 - b)], [o + 2, own * w * a * b]);
  }
  out.push([2, hand]); const top = norm4(out).sort((p, q) => q[1] - p[1]).slice(0, 4); return norm4(top);
}
const norm4 = (w: [number, number][]): [number, number][] => { const l = w.filter((q) => q[1] > 0.004), s = l.reduce((a, q) => a + q[1], 0) || 1; return l.map((q) => [q[0], q[1] / s]); };
