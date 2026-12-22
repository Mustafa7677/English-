/**
 * The practice dummy ("қарақшы", a scarecrow): straw-filled sacks on a post, dressed in a sleeveless coat and a skullcap,
 * with a tin target on the chest and on the back. Same space as Game/dummies.ts: X is where it faces, Z up, origin at the foot.
 */
import { Rng } from '../Engine/random.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { MeshKit, type RGB } from './meshKit.ts';

interface Look { coat: RGB; trim: RGB; cap: RGB; sack: RGB }
const LOOKS: readonly Look[] = [
  { coat: [1.05, 0.16, 0.1], trim: [1.5, 1.05, 0.3], cap: [0.95, 0.14, 0.1], sack: [0.98, 0.82, 0.56] },
  { coat: [0.1, 0.42, 0.62], trim: [1.5, 1.3, 0.95], cap: [0.08, 0.3, 0.5], sack: [0.9, 0.76, 0.54] },
  { coat: [1.25, 0.72, 0.12], trim: [0.42, 0.1, 0.07], cap: [0.4, 0.1, 0.08], sack: [1.02, 0.88, 0.64] },
  { coat: [0.12, 0.42, 0.2], trim: [1.4, 1.1, 0.5], cap: [0.14, 0.36, 0.18], sack: [0.94, 0.8, 0.56] },
];
export const DUMMY_LOOKS = LOOKS.length;
const ROPE: RGB = [1.15, 0.92, 0.58], STRAW: RGB = [1.55, 1.18, 0.48], THREAD: RGB = [0.1, 0.07, 0.06];

/** Lumpy oval cross-section, counter-clockwise from above. */
const oval = (z: number, rx: number, ry: number, lump = 0.035, x = 0, n = 20): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, k = 1 + lump * (Math.sin(a * 3 + z * 0.7) + 0.6 * Math.sin(a * 5 - z * 0.45)); return v3(x + Math.cos(a) * rx * k, Math.sin(a) * ry * k, z); });
/** Rope wound around an oval. */
const rope = (k: MeshKit, z: number, rx: number, ry: number, turns: number, r = 0.42): void => { k.with({ mat: 'knit', tint: ROPE, uv: 1.6 }, () => { const n = 16 * turns; k.sweep(Array.from({ length: n + 1 }, (_, i) => { const a = (i / 16) * Math.PI * 2 + 0.4; return v3(Math.cos(a) * rx, Math.sin(a) * ry, z + (i / n - 0.5) * turns * r * 1.8); }), r, 5); }); };
/** A tuft of straw growing along an axis. */
function straw(k: MeshKit, r: Rng, o: V3, d: V3, count: number, len: number, spread: number, wide: number): void {
  k.with({ mat: 'fabric', tint: STRAW, uv: 0.5 }, () => { for (let i = 0; i < count; i++) { const p = v3(o.x + r.range(-wide, wide), o.y + r.range(-wide, wide), o.z + r.range(-wide, wide) * 0.6), l = len * r.range(0.6, 1), q = v3(p.x + (d.x + r.range(-spread, spread)) * l, p.y + (d.y + r.range(-spread, spread)) * l, p.z + (d.z + r.range(-spread, spread)) * l), m = v3((p.x + q.x) / 2 + r.range(-0.3, 0.3), (p.y + q.y) / 2 + r.range(-0.3, 0.3), (p.z + q.z) / 2 + 0.25); k.sweep([p, m, q], (t) => 0.21 - t * 0.12, 3); } });
}
/** Round tin plate with painted rings, facing +X. */
function plate(k: MeshKit, x: number, z: number): void {
  k.at(x, 0, z, () => k.rot('y', 90, () => {
    const ring = (r0: number, r1: number, tint: RGB): void => { k.with({ mat: 'metalpaint', tint, uv: 2.2 }, () => k.lathe([[r1, 0.62], [r0, 0.62]], 24)); };
    ring(0, 1.35, [1.35, 0.13, 0.08]); ring(1.35, 2.75, [1.62, 1.56, 1.42]); ring(2.75, 4.05, [1.35, 0.13, 0.08]); ring(4.05, 5.05, [1.62, 1.56, 1.42]);
    k.with({ mat: 'metalpaint', tint: [1.35, 0.13, 0.08], uv: 2.2 }, () => k.lathe([[0, 0], [5.15, 0], [5.4, 0.2], [5.4, 0.5], [5.05, 0.62]], 24));
  }));
}

function body(l: Look, seed: number): MeshKit {
  const k = new MeshKit(), r = new Rng(900 + seed);
  k.with({ mat: 'beam', tint: [1.35, 1.2, 1.05] }, () => k.lathe([[0, 0.4], [1.9, 0.4], [2.25, 1.2], [2.2, 14], [2.35, 22], [2.1, 31]], 10));
  // the belly: a sack tied at the waist, straw showing at its mouth
  k.with({ mat: 'fabric', tint: l.sack, uv: 0.8 }, () => k.loft([oval(28.8, 2.4, 4.2), oval(29.7, 4.7, 7.6), oval(31.6, 6.4, 9.5), oval(34.4, 7.3, 10.2), oval(37.4, 7.3, 10.3), oval(40.2, 6.4, 9.4), oval(42.2, 5.2, 8.3), oval(44, 4.7, 7.7)]));
  straw(k, r, v3(0, 0, 30.2), v3(0, 0, -1), 22, 3.4, 0.5, 3.4);
  // the coat over a second sack
  k.with({ mat: 'fabric', tint: l.coat, uv: 0.7 }, () => k.loft([oval(40.6, 6.1, 9.6, 0.05), oval(42.1, 5.5, 8.9, 0.05), oval(43.2, 5.1, 8.3), oval(44.3, 5.5, 9), oval(46.4, 6.9, 10.7), oval(49.5, 7.6, 11.3), oval(52.6, 7.2, 11), oval(55, 5.7, 9.4), oval(56.6, 3.9, 6.6), oval(57.6, 2.5, 3.2)], { crease: 70 }));
  rope(k, 43.2, 5.35, 8.6, 2);
  // sewn trim down the front of the coat
  k.with({ mat: 'fabric', tint: l.trim, uv: 1.4 }, () => { for (const s of [-1, 1]) k.sweep([[7.15, 8.9, 46.6], [7.45, 7.1, 49.5], [6.9, 6.6, 52.6], [5.35, 5.2, 55.1], [3.5, 3.2, 56.7]].map(([x, y, z]) => v3(x! * (1 - (y! / 11.6) ** 2 * 0.42) + 0.18, y! * s, z!)), 0.5, 5); });
  plate(k, 7.35, 49.6); k.rot('z', 180, () => plate(k, 7.35, 49.6));
  // a pole for the arms, sleeves and straw hands
  k.with({ mat: 'beam', tint: [1.35, 1.2, 1.05] }, () => k.sweep([v3(0, -23.4, 51.9), v3(0, 0, 53.4), v3(0, 23.4, 51.9)], 1.05, 7));
  k.mirrorY(() => {
    k.with({ mat: 'fabric', tint: l.coat, uv: 0.7 }, () => k.sweep([v3(0, 8.4, 53), v3(0, 11, 52.9), v3(0, 14.4, 52.7), v3(0, 17.6, 52.4), v3(0, 20.6, 52.2), v3(0, 21.6, 52.1)], (t) => 3.05 + 0.22 * Math.sin(t * 17) - (t > 0.98 ? 0.5 : 0), 10));
    k.with({ mat: 'fabric', tint: l.trim, uv: 1.4 }, () => k.sweep([v3(0, 19.7, 52.25), v3(0, 20.9, 52.15)], 3.28, 10));
    straw(k, r, v3(0, 21.4, 52.1), v3(0, 1, 0), 16, 4, 0.34, 1.7);
  });
  // the head: a small sack tied at the neck, with a stitched face
  k.with({ mat: 'fabric', tint: l.sack.map((c) => c * 1.12) as unknown as RGB, uv: 1.1 }, () => k.loft([oval(57.2, 2.6, 2.7), oval(58.6, 2.7, 2.8), oval(60.2, 4.1, 4.2, 0.03, 0.2), oval(62.4, 4.9, 4.95, 0.02, 0.4), oval(65, 5.05, 5.05, 0.015, 0.4), oval(67.6, 4.7, 4.7, 0.015, 0.4), oval(69.4, 3.5, 3.5, 0.01, 0.4), oval(70.3, 1.5, 1.5, 0, 0.4)]));
  rope(k, 58.3, 2.95, 3.05, 2, 0.38); straw(k, r, v3(0, 0, 57.8), v3(0, 0, -0.6), 12, 2.6, 1, 2.4);
  k.with({ mat: 'knit', tint: THREAD, uv: 2 }, () => {
    const face = (y: number, z: number): V3 => v3(0.4 + 5.1 * Math.sqrt(Math.max(0, 1 - (y / 5.1) ** 2 - ((z - 65) / 6.6) ** 2)) + 0.05, y, z), stitch = (a: readonly [number, number], b: readonly [number, number]): void => { k.sweep([face(...a), face((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), face(...b)], 0.17, 5); };
    for (const s of [-1, 1]) { stitch([s * 1.15, 64.5], [s * 2.55, 66]); stitch([s * 1.15, 66], [s * 2.55, 64.5]); } for (let i = -2; i <= 2; i++) stitch([i * 0.72, 61.5 - (2 - Math.abs(i)) * 0.16], [i * 0.72, 62.5 - (2 - Math.abs(i)) * 0.16]); stitch([-1.8, 62.2], [0, 61.85]); stitch([0, 61.85], [1.8, 62.2]);
  });
  // skullcap (тақия) with an embroidered band
  k.at(0.4, 0, 0, () => { k.with({ mat: 'fabric', tint: l.cap, uv: 1.2 }, () => k.lathe([[4.95, 67.1], [5.25, 67.1], [5.1, 69.2], [4.5, 70.5], [2.9, 71.2], [0, 71.5]], 20, { crease: 60 })); k.with({ mat: 'fabric', tint: l.trim, uv: 2 }, () => k.lathe([[5.2, 67], [5.42, 67.1], [5.36, 68.4], [5.12, 68.5]], 20)); });
  return k;
}

function base(slides: boolean): MeshKit {
  const k = new MeshKit();
  k.with({ mat: 'wood', tint: [0.9, 0.82, 0.74] }, () => { if (slides) { k.box(-7.4, -10, 1.3, 7.4, 10, 2.8, 0.3); } else { k.box(-12, -2.6, 0, 12, 2.6, 1.7, 0.35); k.box(-2.6, -12, 0.01, 2.6, 12, 1.71, 0.35); } });
  const z = slides ? 2.8 : 1.7; k.with({ mat: 'steel', tint: [0.62, 0.58, 0.55] }, () => { k.lathe([[3.1, z], [3.5, z], [3.4, z + 1.6], [3.1, z + 1.8], [2.6, z + 1.8], [2.6, z]], 14); for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * Math.PI * 2; k.at(Math.cos(a) * 2.1 * 1.05, Math.sin(a) * 2.1 * 1.05, z, () => k.cyl(0.42, 0, 0.35, 6)); } });
  if (slides) k.with({ mat: 'steel', tint: [0.7, 0.66, 0.62] }, () => { for (const x of [-5.2, 5.2]) for (const y of [-4.6, 4.6]) k.at(x, y, 1.45, () => k.rot('x', 90, () => k.cyl(1.05, -0.55, 0.55, 12, 0.15))); });
  return k;
}
/** `base` stays on the ground, `body` leans; a sliding dummy stands on a small trolley. */
export const dummyModel = (variant: number, slides = false): { body: MeshKit; base: MeshKit } => ({ body: body(LOOKS[((variant % DUMMY_LOOKS) + DUMMY_LOOKS) % DUMMY_LOOKS]!, variant), base: base(slides) });

/** Two steel strips on sleepers, along +X from the origin. */
export function railModel(length: number): MeshKit {
  const k = new MeshKit(), x0 = -11, x1 = length + 11;
  k.with({ mat: 'steel', tint: [0.78, 0.74, 0.7] }, () => { for (const y of [-4.6, 4.6]) k.box(x0, y - 0.5, 0.05, x1, y + 0.5, 0.62, 0.12); });
  k.with({ mat: 'beam', tint: [1.1, 1, 0.9] }, () => { const n = Math.max(2, Math.round((x1 - x0) / 34)); for (let i = 0; i <= n; i++) { const x = x0 + 2 + ((x1 - x0 - 4) * i) / n; k.box(x - 1.5, -7.4, -0.3, x + 1.5, 7.4, 0.24, 0.1); } for (const x of [x0 - 1, x1 + 1]) k.box(x - 1.2, -6.4, -0.3, x + 1.2, 6.4, 2.6, 0.3); });
  return k;
}
