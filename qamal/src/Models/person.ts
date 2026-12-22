/**
 * Two people, sculpted: the raider of the steppe in a red coat, a hat with a fur brim and a belt with silver plaques, and
 * the guard of the town in lamellar armour and a pointed helmet. Same space as Animation/figure.ts: X ahead, Y left, Z up,
 * standing upright with the arms hanging off the body. The forearms and hands come from hand.ts, in the space of the hand.
 */
import { ARM_L, ARM_R, BONE, HANG, LEG, REST } from '../Animation/figure.ts';
import { UPPER_ARM } from '../Animation/arms.ts';
import { smooth01, type N3 } from '../Animation/xf.ts';
import { armWeights, sculptArm, type SculptPiece } from './hand.ts';
import type { RGB } from './meshKit.ts';
import { cone, decimate, ellipsoid, flatCone, roundBox, smax, smin, surfaceNets, wobble, type Field } from './sdf.ts';

export type Look = 'att' | 'def';
type Weights = (x: number, y: number, z: number) => [number, number][];
type Skin = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => [number, number];
export interface PersonPiece extends SculptPiece { bones: Weights; skin: Skin }

const S = smooth01, KNEE = REST.hip[2] - LEG.thigh, rigid = (bone: number): Weights => () => [[bone, 1]];
/** Cloth of the trunk bends along the spine. */
const trunk: Weights = (_x, _y, z) => { const p = 1 - S((z - 40.5) / 5), c = S((z - 46.5) / 5.5), n = S((z - 59.6) / 2.6); return [[BONE.pelvis, p], [BONE.spine, Math.max(0, 1 - p - c)], [BONE.chest, c * (1 - n)], [BONE.neck, c * n]]; };
const legOf = (s: 0 | 1): Weights => (_x, _y, z) => { const t = S((41 - z) / 5.4), k = S((KNEE + 2.3 - z) / 4.6), a = S((5.8 - z) / 2.8); return [[BONE.pelvis, 1 - t], [s ? BONE.thighL : BONE.thighR, t * (1 - k)], [s ? BONE.shinL : BONE.shinR, t * k * (1 - a)], [s ? BONE.footL : BONE.footR, t * k * a]]; };
/** The skirt of the coat goes with both legs. */
const skirt: Weights = (_x, y, z) => { const t = S((41.6 - z) / 7) * 0.96, l = S((y + 3) / 6); return [[BONE.pelvis, 1 - t], [BONE.thighR, t * (1 - l)], [BONE.thighL, t * l]]; };
const armOf = (s: 0 | 1): Weights => (x, y, z) => { const d = (x - REST.shoulder[0]) * HANG[0] + (Math.abs(y) + REST.shoulder[1]) * -HANG[1] + (z - REST.shoulder[2]) * HANG[2], u = S((d + 1.6) / 4.4); return [[BONE.chest, 1 - u], [s ? BONE.upperL : BONE.upperR, u]]; };
/** Textures wrap around an upright axis; both halves are alike, so there is no seam. */
const round = (cx: number, cy: number, r: number, k = 1): Skin => (x, y, z) => [Math.abs(Math.atan2(y - cy, x - cx)) * r * k, z * k];

/** `share`: part of the triangles, for people far away. */
export function sculptPerson(look: Look, share = 1): PersonPiece[] {
  const out: PersonPiece[] = [], A = look === 'att';
  const add = (f: Field, min: N3, max: N3, step: number, target: number, mat: string, tint: RGB, bones: Weights, skin: Skin, wear = 0): void => { if (share < 1 && target < 90) return; const m = surfaceNets(f, min, max, step); if (m.idx.length) out.push({ mesh: decimate(m, Math.max(24, target * share)), mat, tint, uv: 1, wear, bones, skin }); };
  const sides = (f: (s: 0 | 1, k: 1 | -1) => void): void => { f(0, -1); f(1, 1); };

  // ---------------------------------------------------------------- the body under the clothes
  const chest: Field = (x, y, z) => { let d = flatCone(x, y, z, [0, 0, 42.4], [0.1, 0, 48.6], 5.5, 6.1, [1, 0, 0], 0.8); d = smin(d, flatCone(x, y, z, [0.2, 0, 50.4], [-0.3, 0, 55.4], 6.5, 6.7, [1, 0, 0], 0.76), 2.4); d = smin(d, cone(x, Math.abs(y), z, [-0.6, 0, 58.2], [-0.6, 6.4, 57.4], 2.9, 2.7), 2.2); return smin(d, cone(x, y, z, [-0.6, 0, 57.6], [-0.2, 0, 62.4], 3.1, 2.4), 2); };
  const hips: Field = (x, y, z) => ellipsoid(x, y, z, [-0.4, 0, 39.4], [5.3, 6.7, 5.4]);
  const folds = (k: number): Field => (x, y, z) => wobble(x * 0.55, y * 0.55, z * 0.42) * k + Math.sin(z * 1.1 + Math.sin(Math.atan2(y, x) * 2) * 1.6) * k * 0.4;
  const legField = (k: 1 | -1, loose: number): Field => (x, y, z) => { let d = cone(x, y * k, z, [0, 3.7, 37.2], [0.3, 3.9, KNEE], 4.15 + loose, 3.05 + loose); d = smin(d, cone(x, y * k, z, [0.3, 3.9, KNEE], [-0.3, 3.9, 6], 2.95 + loose, 2.3 + loose * 0.6), 1); return smin(d, hips(x, y, z), 1.6); };
  const skull: Field = (x, y, z) => { let d = ellipsoid(x, y, z, [0.4, 0, 68.6], [3.95, 3.15, 4.4]); d = smin(d, ellipsoid(x, y, z, [1.5, 0, 65.4], [2.7, 2.35, 2.7]), 1.3); d = smin(d, cone(x, y, z, [3.9, 0, 67.6], [4.75, 0, 66.2], 0.36, 0.5), 0.6); d = smin(d, cone(x, Math.abs(y), z, [3.55, 0.3, 69], [3.05, 1.9, 68.9], 0.5, 0.42), 0.5); d = smin(d, ellipsoid(x, Math.abs(y), z, [0.1, 3.2, 67.2], [0.8, 0.42, 1.15]), 0.3); return smax(d, -ellipsoid(x, Math.abs(y), z, [4.05, 1.35, 68], [0.75, 0.8, 0.5]), 0.35); };
  const coat = chest, shell = (f: Field, t: number, region: Field, r = 0.12): Field => (x, y, z) => smax(smax(f(x, y, z) - t, -(f(x, y, z) + 0.35), 0.05), region(x, y, z), r);

  // ---------------------------------------------------------------- legs and boots
  const cloth: RGB = A ? [0.78, 0.62, 0.42] : [0.27, 0.33, 0.36], boot: RGB = A ? [0.42, 0.27, 0.17] : [0.2, 0.21, 0.22];
  sides((s, k) => {
    const leg = legField(k, 0.35), f = folds(A ? 0.32 : 0.2), y0 = s ? -1 : -9.5; add((x, y, z) => smax(leg(x, y, z) + f(x, y, z), Math.max(9 - z, -y * k - 0.05, z - 43), 0.2), [-7, y0, 8], [7, y0 + 10.5, 44], 0.55, 430, 'camo', cloth, legOf(s), round(0, 3.8 * k, 3.6));
    const top = A ? 15.4 : 12.6; add((x, y, z) => { let d = cone(x, y * k, z, [-0.25, 3.9, top], [-0.35, 3.9, 4.4], A ? 3.15 : 2.95, 2.5); d = smin(d, flatCone(x, y * k, z, [-1.6, 3.9, 1.7], [4.9, 4.05, 1.25], 2.05, 1.95, [0, 1, 0], 0.92), 1.5); if (A) d = smin(d, cone(x, y * k, z, [5.6, 4.05, 1.5], [7.1, 4.05, 2.7], 1.3, 0.55), 0.8); return smax(d + Math.sin(z * 1.5 + x) * 0.05, Math.max(-z, z - top), 0.12); }, [-5, y0, -0.4], [8.6, y0 + 10.5, top + 1], 0.42, 330, A ? 'leather' : 'nylon', boot, legOf(s), round(0, 3.9 * k, 3), 0.35);
    // sole
    add((x, y, z) => { const px = Math.max(-2.5, Math.min(5.2, x)); return Math.max(Math.hypot((x - px) * 0.9, y * k - 4) - (1.95 + 0.2 * Math.sin((px + 2) * 0.5)), Math.abs(z - 0.35) - 0.4); }, [-5.5, y0, -0.5], [8.4, y0 + 10.5, 1.3], 0.4, 110, 'polymer', [0.32, 0.29, 0.27], rigid(s ? BONE.footL : BONE.footR), (x, y) => [x, y], 0.3);
    if (A) { // straps wound around the shaft
      for (const z0 of [12.9, 8.3]) add((x, y, z) => Math.hypot(Math.max(0, Math.abs(z - z0 - x * 0.12) - 0.45), Math.max(0, Math.hypot(x + 0.28, y * k - 3.9) - (2.62 + (z0 - 4.4) * 0.056))) - 0.24, [-4.4, y0, z0 - 1.6], [4.4, y0 + 10.5, z0 + 1.6], 0.36, 120, 'leather', [0.25, 0.16, 0.1], legOf(s), round(0, 3.9 * k, 3), 0.6);
    } else { // plates over knee and shin
      add(shell(legField(k, 0.35), 0.75, (x, y, z) => Math.max(Math.hypot((y * k - 3.9) * 0.95, z - KNEE - 0.6) - 2.9, 0.4 - x)), [-1, y0, KNEE - 4], [6, y0 + 10.5, KNEE + 5], 0.36, 150, 'polymer', [0.95, 1.2, 1.26], legOf(s), (_x, y, z) => [y, z], 0.6);
      add((x, y, z) => smax(Math.hypot(x + 0.28, y * k - 3.9) - 3.8, Math.max(Math.abs(y * k - 3.9) * 0.6 + Math.abs(z - 10.8) * 0.36 - 2.35, 0.3 - x), 0.12), [-1, y0, 4], [5, y0 + 10.5, 18], 0.36, 150, 'polymer', [0.86, 1.1, 1.16], legOf(s), (_x, y, z) => [y, z], 0.6);
    }
  });

  // ---------------------------------------------------------------- trunk and upper arms
  const sleeve: RGB = A ? [0.98, 0.8, 0.56] : [0.26, 0.42, 0.46], coatTint: RGB = A ? [0.5, 0.085, 0.07] : [0.26, 0.4, 0.44];
  sides((s, k) => { const a = REST.shoulder, e: N3 = [a[0], -a[1] - HANG[1] * (UPPER_ARM + 1.4), a[2] + HANG[2] * (UPPER_ARM + 1.4)]; add((x, y, z) => cone(x, y * k, z, [a[0], -a[1], a[2]], e, 3.05, 2.3) + wobble(x * 0.8, y * 0.7, z * 0.7) * 0.2, [-5, s ? 3 : -20, 44], [5, s ? 20 : -3, 63], 0.5, 210, 'camo', sleeve, armOf(s), round(a[0], k * 12, 2.6)); });
  if (A) {
    // sleeveless coat, open in front, with a seam of braid
    const body: Field = (x, y, z) => smin(coat(x, y, z), hips(x, y, z), 2.6) - 0.55 + folds(0.14)(x, y, z);
    add((x, y, z) => smax(smax(body(x, y, z), Math.max(41 - z, z - 61.4 + Math.max(0, x) * 0.7), 0.3), -(cone(x, Math.abs(y), z, [-0.6, 8.9, 60], [-0.6, 12.4, 54], 2.6, 3.2)), 0.4), [-7.5, -10, 40], [7.5, 10, 62.4], 0.52, 760, 'fabric', coatTint, trunk, round(0, 0, 6, 1.7));
    const hem: Field = (x, y, z) => { const t = (43 - z) / 17; return flatCone(x, y, Math.max(26.5, Math.min(43, z)), [-0.3, 0, 43], [-0.5, 0, 26.5], 6.5, 9.1, [1, 0, 0], 0.84) + Math.sin(Math.atan2(y, x) * 7) * 0.32 * t + wobble(x * 0.4, y * 0.4, z * 0.3) * 0.25 * t; };
    add((x, y, z) => smax(smax(smax(hem(x, y, z), -(hem(x, y, z) + 0.9), 0.2), Math.max(z - 43.4, 26.4 + Math.abs(y) * 0.12 - z), 0.25), -(Math.max(Math.abs(y) - 0.35 - Math.max(0, 40 - z) * 0.2, -x)), 0.25), [-9, -10.5, 25.4], [9, 10.5, 44.2], 0.55, 760, 'fabric', coatTint, skirt, round(0, 0, 7, 1.7));
    // braid along the edges, silver on leather around the waist
    add((x, y, z) => smax(smax(body(x, y, z) - 0.16, -(body(x, y, z) + 0.25), 0.05), Math.max(Math.abs(y) - 0.85, 0.5 - x, 44.5 - z), 0.1), [0, -1.6, 43], [8, 1.6, 61.4], 0.32, 170, 'fabric', [1.5, 1.05, 0.42], trunk, (_x, y, z) => [y, z]);
    const waist: Field = (x, y, z) => flatCone(x, y, z, [0, 0, 41], [0, 0, 46], 6.5, 6.5, [1, 0, 0], 0.86);
    add((x, y, z) => smax(waist(x, y, z) - 0.82, Math.abs(z - 43.7) - 1.05, 0.15), [-8, -8.8, 41.8], [8, 8.8, 45.6], 0.36, 330, 'leather', [0.3, 0.17, 0.1], trunk, round(0, 0, 6.4), 0.5);
    for (const a of [0, 32, 64, 116, -32, -64, -116, 180]) { const c = Math.cos((a * Math.PI) / 180), n = Math.sin((a * Math.PI) / 180), r = 1 / Math.hypot(c / (6.98 * 0.86), n / 6.98), at: N3 = [c * (r + 0.35), n * (r + 0.35), 43.7]; add((x, y, z) => ellipsoid(x, y, z, at, [0.5 + 0.55 * Math.abs(n), 0.5 + 0.55 * Math.abs(c), a ? 0.82 : 1.15]), [at[0] - 1.6, at[1] - 1.6, 42.2], [at[0] + 1.6, at[1] + 1.6, 45.2], 0.3, a ? 60 : 96, 'bright', [0.95, 0.93, 0.86], rigid(BONE.spine), (_x, y, z) => [y, z], 0.4); }
    // rig with pouches on two straps, a purse at the belt
    for (const y0 of [-3.5, 0, 3.5]) add((x, y, z) => roundBox(x, y, z, [5.75 - Math.abs(y0) * 0.2, y0, 49.4], [1.15, 1.55, 2.2], 0.4), [3.4, y0 - 2.2, 46.6], [7.8, y0 + 2.2, 52.2], 0.4, 110, 'leather', [0.5, 0.33, 0.21], trunk, (_x, y, z) => [y, z], 0.4);
    for (const k of [1, -1]) add((x, y, z) => smax(smax(body(x, y, z) - 0.36, -(body(x, y, z) + 0.2), 0.05), Math.max(Math.abs(y * k - 4.1 + (z - 50) * 0.05) - 0.75, 47 - z), 0.1), [-8, k > 0 ? 2 : -6, 46.6], [8, k > 0 ? 6 : -2, 62], 0.36, 190, 'leather', [0.36, 0.23, 0.14], trunk, (x, _y, z) => [x, z], 0.4);
    add((x, y, z) => roundBox(x, y, z, [-1.4, -7.3, 40.4], [1.9, 0.95, 2.1], 0.6), [-4, -8.8, 37.6], [1.2, -5.6, 43], 0.42, 110, 'leather', [0.44, 0.28, 0.17], skirt, (x, _y, z) => [x, z], 0.5);
  } else {
    const body: Field = (x, y, z) => smin(coat(x, y, z), hips(x, y, z), 2.6) - 0.3 + folds(0.12)(x, y, z);
    add((x, y, z) => smax(body(x, y, z), Math.max(38.5 - z, z - 61.6), 0.3), [-7.5, -10, 38], [7.5, 10, 62.4], 0.55, 560, 'camo', coatTint, trunk, round(0, 0, 6));
    // plates in rows, each a little over the next
    const rows = 5; for (let i = 0; i < rows; i++) { const z0 = 41.6 + i * 3.15; add((x, y, z) => smax(body(x, y, z) - 0.92 + (z - z0) * 0.13 + 0.13 * Math.max(0, Math.cos(Math.atan2(y, x) * 13)) ** 6, Math.max(Math.abs(z - z0) - 1.75, Math.abs(y) - 7.4 + Math.max(0, z - 50) * 0.32), 0.12), [-8.5, -8.8, z0 - 2.4], [8.5, 8.8, z0 + 2.4], 0.4, 330, 'polymer', i % 2 ? [1.02, 1.36, 1.42] : [0.9, 1.2, 1.28], trunk, round(0, 0, 6.4), 0.55); }
    sides((s, k) => { add((x, y, z) => { const d = ellipsoid(x, y * k, z, [-0.6, 9.2, 56.9], [4.1, 3.9, 4.6]); return smax(d + 0.12 * Math.max(0, Math.sin(z * 2.4)) ** 3, 54.2 - z, 0.15); }, [-5.4, s ? 4.4 : -13.8, 53.4], [4.4, s ? 13.8 : -4.4, 62.4], 0.42, 230, 'polymer', [1, 1.34, 1.4], armOf(s), round(-0.6, 9 * k, 4), 0.6); });
    add((x, y, z) => smax(flatCone(x, y, z, [0, 0, 39], [0, 0, 43], 7.05, 7.05, [1, 0, 0], 0.87) - 0.42, Math.abs(z - 40.6) - 0.95, 0.15), [-8.6, -9, 38.8], [8.6, 9, 42.4], 0.4, 240, 'nylon', [0.2, 0.22, 0.24], trunk, round(0, 0, 6.8), 0.3);
    for (const [px, py, w] of [[4.6, -5.6, 1.5], [4.6, 5.6, 1.5], [-1.2, 7.8, 1.9], [-5.2, -4, 1.9], [-5.2, 4, 1.9]] as const) add((x, y, z) => roundBox(x, y, z, [px, py, 39.6], [Math.abs(py) > 7 ? w : 1.2, Math.abs(py) > 7 ? 1.1 : w, 2.3], 0.45), [px - 3, py - 3, 36.6], [px + 3, py + 3, 42.6], 0.42, 96, 'nylon', [0.3, 0.36, 0.38], skirt, (x, y, z) => [x + y, z], 0.3);
  }

  // ---------------------------------------------------------------- head
  const head = rigid(BONE.head), face = round(0.4, 0, 3.6);
  add((x, y, z) => smax(skull(x, y, z), A ? 63.2 - z : Math.max(66 - z, z - 70), 0.1), [-4.4, -4.4, 62.6], [6, 4.4, 73.6], 0.34, A ? 420 : 200, 'skin', [1.12, 1.02, 0.95], head, face);
  if (A) add((x, y, z) => smax(skull(x, y, z) - 0.3 + Math.sin(Math.atan2(y, x) * 26) * 0.05, Math.max(x - 0.4 + Math.abs(y) * 0.12, 64.4 - z), 0.25), [-5, -4.4, 63.6], [1.6, 4.4, 73.4], 0.36, 170, 'knit', [0.2, 0.14, 0.1], head, face);
  for (const k of [1, -1]) add((x, y, z) => ellipsoid(x, y, z, [3.55, 1.35 * k, 68.02], [0.42, 0.62, 0.36]), [2.9, 1.35 * k - 0.9, 67.4], [4.3, 1.35 * k + 0.9, 68.7], 0.2, 60, 'darkglass', [0.5, 0.42, 0.36], head, (_x, y, z) => [y, z]);
  if (A) {
    add((x, y, z) => { const a = Math.atan2(y, x), r = Math.hypot(x * 0.94, y * 1.08), f = Math.sin(a * 17 + z * 3) * 0.12 + wobble(x * 3, y * 3, z * 3) * 0.24; return Math.hypot(r - 4.25, (z - 71 - x * 0.05) * 0.78) - 1.45 + f; }, [-7, -7, 68.2], [7, 7, 73.6], 0.42, 520, 'knit', [0.42, 0.25, 0.14], head, round(0, 0, 4.6));
    add((x, y, z) => { const a = Math.atan2(y, x), t = Math.max(0, z - 71) / 6; return smax((Math.hypot(x, y) - 4.35 * (1 - t ** 1.9) - 0.12 * Math.abs(Math.cos(a * 2)) * (1 - t)) * 0.8, 70.6 - z, 0.1); }, [-5.2, -5.2, 70], [5.2, 5.2, 77.6], 0.4, 260, 'fabric', [0.5, 0.085, 0.075], head, round(0, 0, 4)); add((x, y, z) => Math.hypot(x, y, z - 77) - 0.62, [-1, -1, 76], [1, 1, 78], 0.3, 40, 'bright', [1.3, 0.94, 0.42], head, (_x, y, z) => [y, z]);
    // scarf over mouth and neck
    add((x, y, z) => { const n = Math.hypot((x - 0.5) * 0.86, y * 0.94) - 3.55 - Math.sin(z * 2.3 + Math.atan2(y, x) * 1.5) * 0.24, f = skull(x, y, z) - 0.42; return smax(smin(smax(n, Math.max(60 - z, z - 64.4), 0.7), smax(f, Math.max(62.5 - z, z - 66.6 - Math.max(0, -x) * 0.4), 0.3), 0.7), -(Math.hypot(x, y) - 1.5), 0.2); }, [-6, -5.6, 59], [7, 5.6, 68], 0.42, 430, 'knit', [1.4, 0.92, 0.3], (_x, _y, z) => { const t = S((z - 61.5) / 3.4); return [[BONE.neck, 1 - t], [BONE.head, t]]; }, round(0.5, 0, 3.8, 0.9));
  } else {
    add((x, y, z) => smax(smin(skull(x, y, z) - 0.22, cone(x, y, z, [-0.4, 0, 59.6], [0.3, 0, 65], 3.2, 3.1), 0.8), Math.max(59.4 - z, z - 67 + Math.max(0, -x) * -0.6), 0.12), [-4.8, -4.6, 59], [6, 4.6, 69.6], 0.42, 300, 'knit', [0.24, 0.27, 0.29], (_x, _y, z) => { const t = S((z - 61.5) / 3.4); return [[BONE.neck, 1 - t], [BONE.head, t]]; }, face);
    const dome: Field = (x, y, z) => { const t = Math.max(0, z - 69.4), r = Math.hypot(x * 0.93, y * 1.04), k = Math.min(1, t / 5.2); return (r - 4.62 * Math.sqrt(Math.max(0, 1 - k ** 2.1)) + 0.1 * Math.max(0, Math.cos(Math.atan2(y, x) * 8)) ** 8) * 0.75; };
    add((x, y, z) => smin(smax(smax(dome(x, y, z), 68.9 - z - Math.max(0, -x) * 0.16, 0.1), z - 74.7, 0.3), cone(x, y, z, [0, 0, 74], [0, 0, 77.6], 0.95, 0.16), 0.5), [-6, -5.6, 67], [6, 5.6, 78], 0.4, 460, 'polymer', [1.2, 1.5, 1.55], head, round(0, 0, 4.4), 0.7);
    add((x, y, z) => Math.hypot(Math.hypot(x * 0.93, y * 1.04) - 4.72, (z - 69.3 + Math.max(0, -x) * 0.12) * 0.72) - 0.42, [-6.4, -6, 67.6], [6.4, 6, 70.6], 0.36, 240, 'bright', [1.2, 0.9, 0.44], head, round(0, 0, 4.7), 0.5);
    // mail that hangs from the rim over ears and neck
    add((x, y, z) => { const t = (69 - z) / 8, r = Math.hypot(x * 0.93, y * 1.02) - 4.5 - t * 0.9 + Math.sin(Math.atan2(y, x) * 9) * 0.16 * t; return smax(smax(r - 0.26, Math.max(z - 69.2, 61.6 - z), 0.12), x - 1.3 - t * 0.6, 0.2); }, [-6.6, -6.4, 61], [3, 6.4, 69.8], 0.4, 330, 'nylon', [0.55, 0.62, 0.66], (_x, _y, z) => { const t = 0.55 + 0.45 * S((z - 62) / 5); return [[BONE.neck, 1 - t], [BONE.head, t]]; }, round(0, 0, 4.8, 1.3), 0.4);
    add((x, y, z) => cone(x, y, z, [4.6, 0, 69.4], [4.95, 0, 66.2], 0.42, 0.3), [3.8, -1, 65.4], [5.8, 1, 70.2], 0.28, 60, 'bright', [1.2, 0.9, 0.44], head, (_x, y, z) => [y, z], 0.5);
  }

  // ---------------------------------------------------------------- forearms and hands
  for (const side of ['r', 'l'] as const) for (const p of sculptArm(look, side, 1, 0.085 * share)) {
    const o = side === 'l' ? ARM_L : ARM_R, k = side === 'l' ? -1 : 1, m = p.mesh; if (side === 'l') { for (let i = 1; i < m.pos.length; i += 3) { m.pos[i]! *= -1; m.nor[i]! *= -1; } for (let i = 0; i < m.idx.length; i += 3) { const t = m.idx[i + 1]!; m.idx[i + 1] = m.idx[i + 2]!; m.idx[i + 2] = t; } }
    out.push({ ...p, bones: (x, y, z) => armWeights(x, y * k, z).map(([b, w]) => [b + o, w]), skin: (x, y, z, _nx, ny, nz) => (x < 0.2 ? [x * p.uv, Math.atan2(y * k, z) * 1.6 * p.uv] : Math.abs(nz) > 0.55 ? [x * p.uv, y * p.uv] : [x * p.uv, (z + (ny * k > 0 ? 3 : -3)) * p.uv]) });
  }
  return out;
}
