/** What comes off a surface when something hits it. */
import type { Rng } from '../Engine/random.ts';
import type { Spring } from '../Maps/types.ts';
import type { RGB } from '../Models/meshKit.ts';
import { surfaceName, type SurfaceName } from '../Physics/surfaces.ts';
import { cross, dot, norm, v3, type V3 } from '../Physics/vec.ts';
import { MARK } from './marks.ts';
import { GRAVITY, KIND, type Grain } from './particles.ts';

type Add = (g: Partial<Grain>) => void;
/** Seconds until a wall is dusty again. */
const SETTLED = 1.6;
interface Recipe { /** Colour of the dust and of the pieces. */ dust: RGB; bits: RGB; /** Clouds, pieces, sparks. */ puffs: number; chips: number; sparks: number; size: number; mark: number | null }
const STONE: Recipe = { dust: [0.62, 0.52, 0.38], bits: [0.5, 0.41, 0.29], puffs: 5, chips: 9, sparks: 0, size: 1, mark: MARK.STONE };
const RECIPES: Record<SurfaceName, Recipe> = {
  stone: { ...STONE, sparks: 2 },
  concrete: { ...STONE, dust: [0.5, 0.48, 0.45], bits: [0.38, 0.37, 0.35], sparks: 1 },
  plaster: { ...STONE, dust: [0.72, 0.66, 0.56], bits: [0.66, 0.6, 0.5], puffs: 6, chips: 11 },
  tile: { ...STONE, dust: [0.5, 0.52, 0.5], bits: [0.16, 0.38, 0.42], chips: 12, sparks: 1, mark: MARK.TILE },
  sand: { dust: [0.62, 0.49, 0.32], bits: [0.55, 0.43, 0.28], puffs: 7, chips: 5, sparks: 0, size: 1.25, mark: MARK.SOFT },
  dirt: { dust: [0.34, 0.25, 0.17], bits: [0.2, 0.14, 0.09], puffs: 6, chips: 7, sparks: 0, size: 1.1, mark: MARK.SOFT },
  grass: { dust: [0.32, 0.28, 0.16], bits: [0.13, 0.2, 0.06], puffs: 4, chips: 8, sparks: 0, size: 0.9, mark: MARK.SOFT },
  wood: { dust: [0.4, 0.29, 0.18], bits: [0.42, 0.28, 0.15], puffs: 3, chips: 10, sparks: 0, size: 0.75, mark: MARK.WOOD },
  metal: { dust: [0.3, 0.29, 0.28], bits: [0.2, 0.2, 0.2], puffs: 2, chips: 0, sparks: 11, size: 0.6, mark: MARK.METAL },
  fabric: { dust: [0.66, 0.54, 0.32], bits: [0.85, 0.64, 0.26], puffs: 3, chips: 7, sparks: 0, size: 0.7, mark: MARK.SOFT },
  glass: { dust: [0.6, 0.66, 0.68], bits: [0.7, 0.8, 0.82], puffs: 2, chips: 8, sparks: 0, size: 0.5, mark: null },
  water: { dust: [0.6, 0.7, 0.72], bits: [0.7, 0.8, 0.82], puffs: 4, chips: 9, sparks: 0, size: 0.9, mark: null },
  flesh: { dust: [0.5, 0.42, 0.34], bits: [0.4, 0.3, 0.2], puffs: 3, chips: 0, sparks: 0, size: 0.7, mark: null },
};
export const markOf = (surface: number): number | null => RECIPES[surfaceName(surface)].mark;

const times = (c: RGB, l: RGB, k = 1): RGB => [c[0] * l[0] * k, c[1] * l[1] * k, c[2] * l[2] * k];
/** A random direction within a cone around an axis; `wide` 0 is the axis itself, 1 the half space. */
function around(n: V3, wide: number, r: Rng): V3 { const t = norm(Math.abs(n.z) < 0.9 ? cross(v3(0, 0, 1), n) : v3(1, 0, 0)), b = cross(n, t), a = r.range(0, Math.PI * 2), s = Math.sqrt(r.next()) * wide, z = Math.sqrt(Math.max(0, 1 - s * s)); return v3(n.x * z + (t.x * Math.cos(a) + b.x * Math.sin(a)) * s, n.y * z + (t.y * Math.cos(a) + b.y * Math.sin(a)) * s, n.z * z + (t.z * Math.cos(a) + b.z * Math.sin(a)) * s); }

/** Knows from which places the loose dust is gone already: a hit right after another raises little more. */
export class Loose {
  private hits: { p: V3; t: number }[] = [];
  /** Share of the dust that comes off `p` at the time `t`, seconds. What hits at the same moment counts as one. */
  take(p: V3, t: number): number {
    this.hits = this.hits.filter((h) => t - h.t < SETTLED); let k = 1; for (const h of this.hits) if (t - h.t > 1e-3 && Math.hypot(h.p.x - p.x, h.p.y - p.y, h.p.z - p.z) < 24) k *= 0.25 + 0.75 * ((t - h.t) / SETTLED);
    this.hits.push({ p: { ...p }, t }); return Math.max(0.1, k);
  }
}

/**
 * `light` is the radiance a white surface has here, `much` the share of particles that this machine shows,
 * `floor` the height of the ground below, `loose` the share of dust that is still there. Dust is thin enough to see the hole.
 */
export function hitDust(surface: number, p: V3, n: V3, dir: V3, light: RGB, r: Rng, much: number, add: Add, floor = -Infinity, loose = 1): void {
  const q = RECIPES[surfaceName(surface)], some = (k: number): number => Math.max(k ? 1 : 0, Math.round(k * much)), k = -2 * dot(dir, n), back = norm(v3(dir.x + n.x * k, dir.y + n.y * k, dir.z + n.z * k)), out = norm(v3(n.x * 1.4 + back.x * 0.6, n.y * 1.4 + back.y * 0.6, n.z * 1.4 + back.z * 0.6)), away = (d: V3, s: number): V3 => { const k2 = Math.min(0, dot(d, n)); return v3((d.x - n.x * k2) * s, (d.y - n.y * k2) * s, (d.z - n.z * k2) * s); }, at = v3(p.x + n.x * 0.5, p.y + n.y * 0.5, p.z + n.z * 0.5);
  for (let i = some(q.puffs * loose); i > 0; i--) { const jet = i % 3 === 0; add({ p: at, v: away(around(out, jet ? 0.25 : 0.75, r), r.range(20, 70) * (jet ? 2.4 : 1) * q.size), size: r.range(1.2, 2.6) * q.size, grow: r.range(8, 17) * q.size, life: r.range(0.4, 1.05) * (0.7 + q.size * 0.3), color: times(q.dust, light, r.range(0.85, 1.1)), alpha: jet ? r.range(0.24, 0.42) : r.range(0.13, 0.26), drag: 3.6, gravity: -0.012, spin: r.range(-1, 1), rise: 0.04 }); }
  for (let i = some(q.chips); i > 0; i--) add({ kind: KIND.CHIP, p: at, v: away(around(out, 0.85, r), r.range(50, 210)), size: r.range(0.16, 0.5) * (0.6 + q.size * 0.4), life: r.range(0.7, 1.8), color: times(q.bits, light, r.range(0.7, 1.15)), alpha: 1, gravity: 1, drag: 0.6, spin: r.range(-18, 18), rise: 0, floor });
  for (let i = some(q.sparks); i > 0; i--) add({ kind: KIND.STREAK, p: at, v: away(around(back, 0.7, r), r.range(160, 620)), size: r.range(0.07, 0.15), life: r.range(0.12, 0.4), color: times([1, 0.62, 0.26], [1, 1, 1], r.range(9, 26)), alpha: 0, gravity: 0.8, drag: 2, trail: 0.024, rise: 0 });
  if (q.sparks > 5) add({ kind: KIND.GLOW, p: at, size: 3.2, grow: 10, life: 0.07, color: [9, 5.6, 2.6], alpha: 0, rise: 0 });
}

/** Water that jumps up where something goes in; `power` 1 is a rifle bullet. Every drop is gone when it meets the surface again. */
export function splash(p: V3, light: RGB, r: Rng, much: number, power: number, add: Add): void {
  const UP = v3(0, 0, 1), hard = Math.sqrt(power), fling = (wide: number, lo: number, hi: number): { p: V3; v: V3; gravity: number; life: number } => { const d = around(UP, wide, r), s = r.range(lo, hi) * hard; return { p, v: v3(d.x * s, d.y * s, d.z * s), gravity: 1, life: (2 * d.z * s) / GRAVITY }; }, some = (k: number): number => Math.max(1, Math.round(k * much));
  for (let n = some(15), i = n; i > 0; i--) { const k = (i - r.next()) / n; add({ ...fling(0.08, 40 + 235 * k, 50 + 235 * k), size: r.range(1.6, 2.1) * (1 - 0.55 * k) * hard, grow: r.range(1, 4), color: times([0.86, 0.95, 0.97], light, r.range(0.95, 1.2)), alpha: r.range(0.5, 0.75), rise: 0.02, spin: r.range(-2, 2) }); } // a jet: broad below, thin at the top
  for (let i = some(22); i > 0; i--) add({ kind: KIND.CHIP, ...fling(0.55, 90, 260), size: r.range(0.13, 0.32), color: times([0.82, 0.95, 1], light, r.range(1, 1.5)), alpha: 0.9, rise: 0, spin: r.range(-9, 9) });
  for (let i = some(3); i > 0; i--) { const a = r.range(0, Math.PI * 2); add({ p: v3(p.x, p.y, p.z + 0.5), v: v3(Math.cos(a) * 14, Math.sin(a) * 14, 0), size: 1.6 * hard, grow: 10, drag: 2, life: r.range(0.35, 0.6), color: times([0.86, 0.94, 0.95], light), alpha: 0.28, rise: 0.05 }); }
}

/** Threads of water that run over a rim, one drop at a time; where it lands, a little of it jumps up again. */
export function trickle(s: Spring, light: RGB, r: Rng, add: Add): void {
  const a = ((r.int(0, 10) + r.range(-0.12, 0.12)) / 11) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), out = r.range(9, 15), t = Math.sqrt((2 * (s.p.z - s.low)) / GRAVITY);
  add({ kind: KIND.STREAK, p: v3(s.p.x + c * s.r, s.p.y + d * s.r, s.p.z), v: v3(c * out, d * out, 0), size: r.range(0.22, 0.5), life: t * r.range(1.25, 1.5), color: times([0.8, 0.93, 0.97], light, r.range(0.75, 1.35)), alpha: r.range(0.4, 0.75), gravity: 1, trail: 0.055, rise: 0, floor: s.low });
  if (r.next() < 0.3) add({ p: v3(s.p.x + c * (s.r + out * t), s.p.y + d * (s.r + out * t), s.low + 0.4), v: v3(c * 5, d * 5, 3), size: r.range(0.8, 1.5), grow: 5, life: r.range(0.25, 0.45), color: times([0.86, 0.95, 0.97], light), alpha: 0.22, drag: 2, rise: 0.1 });
}

/** A pane bursts: pieces from all over it, thrown along the shot, and fine dust. */
export function breakPane(c: readonly [V3, V3, V3, V3], dir: V3, p: V3, light: RGB, r: Rng, much: number, floor: number, add: Add): void {
  const on = (): V3 => { const s = r.next(), t = r.next(), m = (k: 'x' | 'y' | 'z'): number => (c[0][k] * (1 - s) + c[1][k] * s) * (1 - t) + (c[3][k] * (1 - s) + c[2][k] * s) * t; return v3(m('x'), m('y'), m('z')); };
  for (let i = Math.round(90 * Math.max(0.4, much)); i > 0; i--) { const q = on(), near = 1 / (1 + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) / 14), s = r.range(20, 60) + 220 * near * r.next(); add({ kind: KIND.CHIP, p: q, v: v3(dir.x * s + r.range(-30, 30), dir.y * s + r.range(-30, 30), dir.z * s + r.range(-20, 40)), size: r.range(0.35, 1.7), life: r.range(1.4, 3), color: times([0.75, 0.9, 0.92], light, r.range(0.35, 1.5)), alpha: 0.62, gravity: 1, drag: 0.4, spin: r.range(-12, 12), rise: 0, floor }); }
  for (let i = 0; i < 6; i++) add({ p: on(), v: v3(dir.x * 40, dir.y * 40, dir.z * 40), size: 5, grow: 16, life: r.range(0.5, 0.9), color: times([0.7, 0.75, 0.76], light), alpha: 0.13, drag: 2, spin: r.range(-1, 1) });
}

/** Fire, dust, stones and sparks of a blast at `p`; `floor` is the ground under it. */
export function explode(p: V3, light: RGB, r: Rng, much: number, floor: number, add: Add): void {
  const UP = v3(0, 0, 1), some = (k: number): number => Math.max(2, Math.round(k * much)), c = v3(p.x, p.y, Math.max(p.z, floor) + 8), on = (d: V3, s: number): V3 => v3(c.x + d.x * s, c.y + d.y * s, Math.max(floor + 1, c.z + d.z * s)), dust: RGB = [0.5, 0.44, 0.36], soot: RGB = [0.16, 0.15, 0.14];
  add({ kind: KIND.GLOW, p: c, size: 84, grow: 260, life: 0.13, color: [15, 8.4, 3.2], alpha: 0, rise: 0 }); add({ kind: KIND.FLASH, p: c, size: 70, grow: 160, life: 0.08, color: [32, 19, 8], alpha: 0, rise: 0 });
  for (let i = some(9); i > 0; i--) { const d = around(UP, 1, r); add({ p: on(d, r.range(4, 16)), v: v3(d.x * r.range(90, 260), d.y * r.range(90, 260), d.z * r.range(60, 230)), size: r.range(16, 28), grow: r.range(60, 120), life: r.range(0.2, 0.46), color: times([1, 0.44, 0.12], [1, 1, 1], r.range(3.5, 9)), alpha: 0, drag: 5, spin: r.range(-3, 3), rise: 0 }); } // the fire
  for (let i = some(14); i > 0; i--) { const d = around(UP, 1, r), s = r.range(60, 230), dark = i % 3 === 0; add({ p: on(d, r.range(6, 26)), v: v3(d.x * s, d.y * s, d.z * s * 0.8 + 26), size: r.range(20, 38), grow: r.range(34, 64), life: r.range(1.4, 3.2), color: times(dark ? soot : dust, light, r.range(0.7, 1)), alpha: r.range(0.45, 0.78), drag: 3.2, gravity: -0.03, spin: r.range(-0.8, 0.8), rise: 0.03 }); } // what hangs in the air afterwards
  for (let i = some(16); i > 0; i--) { const a = r.range(0, Math.PI * 2), s = r.range(220, 520), x = Math.cos(a), y = Math.sin(a); add({ p: v3(c.x + x * 14, c.y + y * 14, floor + 4), v: v3(x * s, y * s, r.range(6, 40)), size: r.range(10, 18), grow: r.range(34, 70), life: r.range(0.6, 1.5), color: times(dust, light, r.range(0.85, 1.1)), alpha: r.range(0.24, 0.44), drag: 4.2, spin: r.range(-1, 1), rise: 0.05 }); } // a ring along the ground
  for (let i = some(26); i > 0; i--) { const d = around(UP, 0.95, r), s = r.range(180, 620); add({ kind: KIND.CHIP, p: on(d, 6), v: v3(d.x * s, d.y * s, d.z * s), size: r.range(0.4, 1.5), life: r.range(1, 2.4), color: times([0.3, 0.26, 0.2], light, r.range(0.6, 1.3)), alpha: 1, gravity: 1, drag: 0.5, spin: r.range(-16, 16), rise: 0, floor }); }
  for (let i = some(24); i > 0; i--) { const d = around(UP, 1, r), s = r.range(420, 1500); add({ kind: KIND.STREAK, p: on(d, 8), v: v3(d.x * s, d.y * s, d.z * s), size: r.range(0.14, 0.34), life: r.range(0.14, 0.42), color: times([1, 0.6, 0.24], [1, 1, 1], r.range(14, 34)), alpha: 0, gravity: 0.6, drag: 2.4, trail: 0.03, rise: 0, floor }); }
}
/** The bomb: the same as a grenade, but larger than a house, and a wall of dust that runs through the streets. */
export function erupt(p: V3, light: RGB, r: Rng, much: number, floor: number, add: Add): void {
  const c = v3(p.x, p.y, Math.max(p.z, floor) + 8), some = (k: number): number => Math.max(2, Math.round(k * much)), dust: RGB = [0.52, 0.45, 0.36];
  explode(p, light, r, much * 1.5, floor, (g) => { const soft = (g.kind ?? KIND.PUFF) === KIND.PUFF, hot = g.kind === KIND.GLOW || g.kind === KIND.FLASH, k = soft || hot ? 2.7 : 1.5, q = g.p!, v = g.v ?? v3(); add({ ...g, p: v3(c.x + (q.x - c.x) * 3, c.y + (q.y - c.y) * 3, Math.max(floor + 1, c.z + (q.z - c.z) * 3)), v: v3(v.x * 1.9, v.y * 1.9, v.z * (soft ? 2.4 : 1.7)), size: g.size! * k, grow: (g.grow ?? 0) * (soft ? 1.9 : 1.4), life: g.life! * (hot ? 2.6 : 1.75) }); });
  for (let i = some(26); i > 0; i--) { const a = ((i + r.next()) / some(26)) * Math.PI * 2, s = r.range(900, 1700), x = Math.cos(a), y = Math.sin(a); add({ p: v3(c.x + x * 40, c.y + y * 40, floor + 10), v: v3(x * s, y * s, r.range(10, 60)), size: r.range(26, 44), grow: r.range(70, 120), life: r.range(1.4, 3), color: times(dust, light, r.range(0.85, 1.1)), alpha: r.range(0.3, 0.5), drag: 2.4, spin: r.range(-0.8, 0.8), rise: 0.05 }); }
  for (let i = some(20); i > 0; i--) { const d = around(v3(0, 0, 1), 0.92, r), s = r.range(90, 520), core = i % 3 === 0, w = r.range(10, 60); add({ p: v3(c.x + d.x * w, c.y + d.y * w, c.z + 16 + d.z * w), v: v3(d.x * s, d.y * s, d.z * s * 0.9 + 130), size: r.range(34, 62), grow: r.range(90, 190), life: r.range(0.5, 1.25) * (core ? 0.75 : 1), color: core ? [9, 3.9, 0.9] : times([4.6, 1.15, 0.16], [1, 1, 1], r.range(0.7, 1.25)), alpha: r.range(0.72, 0.95), drag: 2.6, gravity: -0.05, spin: r.range(-1.6, 1.6), rise: 0.04 }); } // the ball of fire
  for (let i = some(14); i > 0; i--) { const a = r.range(0, Math.PI * 2), w = r.range(0, 40); add({ p: v3(c.x + Math.cos(a) * w, c.y + Math.sin(a) * w, c.z + 20), v: v3(Math.cos(a) * 40, Math.sin(a) * 40, r.range(260, 720)), size: r.range(44, 76), grow: r.range(50, 90), life: r.range(2.4, 5), color: times(i % 2 ? dust : [0.17, 0.16, 0.15], light, r.range(0.75, 1.05)), alpha: r.range(0.5, 0.8), drag: 1.6, gravity: -0.02, spin: r.range(-0.5, 0.5), rise: 0.04 }); } // the pillar over the roofs
}
/** A flash that takes the sight: white light, a few sparks, a wisp of smoke. */
export function glare(p: V3, light: RGB, r: Rng, much: number, floor: number, add: Add): void {
  const UP = v3(0, 0, 1), c = v3(p.x, p.y, Math.max(p.z, floor) + 5), some = (k: number): number => Math.max(2, Math.round(k * much));
  add({ kind: KIND.GLOW, p: c, size: 130, grow: 420, life: 0.16, color: [13, 12.8, 12.2], alpha: 0, rise: 0 }); add({ kind: KIND.FLASH, p: c, size: 120, grow: 100, life: 0.1, color: [44, 43, 40], alpha: 0, rise: 0 });
  for (let i = some(22); i > 0; i--) { const d = around(UP, 1, r), s = r.range(300, 1100); add({ kind: KIND.STREAK, p: c, v: v3(d.x * s, d.y * s, d.z * s), size: r.range(0.12, 0.26), life: r.range(0.12, 0.4), color: times([1, 0.95, 0.85], [1, 1, 1], r.range(16, 40)), alpha: 0, gravity: 0.8, drag: 2.6, trail: 0.026, rise: 0, floor }); }
  for (let i = some(6); i > 0; i--) { const d = around(UP, 1, r), s = r.range(20, 70); add({ p: v3(c.x + d.x * 5, c.y + d.y * 5, c.z + d.z * 5), v: v3(d.x * s, d.y * s, d.z * s + 14), size: r.range(5, 9), grow: r.range(14, 26), life: r.range(0.7, 1.5), color: times([0.72, 0.72, 0.72], light), alpha: r.range(0.14, 0.26), drag: 3, gravity: -0.03, spin: r.range(-1, 1), rise: 0.06 }); }
}

/** A bottle breaks and its fire leaps up: splinters, a flare, burning drops. */
export function smash(p: V3, light: RGB, r: Rng, much: number, floor: number, add: Add): void {
  const UP = v3(0, 0, 1), some = (k: number): number => Math.max(2, Math.round(k * much)), c = v3(p.x, p.y, Math.max(p.z, floor) + 6);
  add({ kind: KIND.GLOW, p: c, size: 46, grow: 190, life: 0.22, color: [12, 5.4, 1.3], alpha: 0, rise: 0 });
  for (let i = some(9); i > 0; i--) { const d = around(UP, 1, r), s = r.range(40, 170); add({ p: v3(c.x + d.x * 8, c.y + d.y * 8, c.z + d.z * 8), v: v3(d.x * s, d.y * s, d.z * s * 0.8 + 50), size: r.range(9, 17), grow: r.range(50, 90), life: r.range(0.22, 0.5), color: times([1, 0.36, 0.06], [1, 1, 1], r.range(4, 9)), alpha: 0, drag: 4, spin: r.range(-3, 3), rise: 0 }); }
  for (let i = some(14); i > 0; i--) { const d = around(UP, 0.97, r), s = r.range(90, 380); add({ kind: KIND.CHIP, p: v3(c.x + d.x * 3, c.y + d.y * 3, c.z + d.z * 3), v: v3(d.x * s, d.y * s, d.z * s), size: r.range(0.25, 0.8), life: r.range(0.7, 1.6), color: times([0.34, 0.66, 0.3], light, r.range(0.6, 1.5)), alpha: 1, gravity: 1, drag: 0.6, spin: r.range(-18, 18), rise: 0, floor }); }
  for (let i = some(16); i > 0; i--) { const d = around(UP, 1, r), s = r.range(120, 420); add({ kind: KIND.STREAK, p: c, v: v3(d.x * s, d.y * s, d.z * s + 60), size: r.range(0.3, 0.7), life: r.range(0.3, 0.7), color: times([1, 0.42, 0.08], [1, 1, 1], r.range(9, 20)), alpha: 0, gravity: 0.9, drag: 1.4, trail: 0.03, rise: 0, floor }); }
}
/** What a fire on the ground sends up from one spot: mostly an ember, now and then thin smoke. */
export function embers(p: V3, light: RGB, r: Rng, much: number, floor: number, add: Add): void {
  const x = p.x + r.range(-12, 12), y = p.y + r.range(-12, 12), z = Math.max(floor, p.z) + 2;
  if (r.next() < 0.74) add({ kind: KIND.STREAK, p: v3(x, y, z + r.range(8, 34)), v: v3(r.range(-26, 26), r.range(-26, 26), r.range(60, 170)), size: r.range(0.14, 0.34), life: r.range(0.5, 1.5) * (0.6 + 0.4 * much), color: times([1, 0.36, 0.05], [1, 1, 1], r.range(8, 20)), alpha: 0, gravity: -0.04, drag: 0.8, trail: 0.022, rise: 0.05 });
  else add({ p: v3(x, y, z + r.range(34, 52)), v: v3(r.range(-14, 14), r.range(-14, 14), r.range(44, 84)), size: r.range(12, 20), grow: r.range(20, 36), life: r.range(1.2, 2.4), color: times([0.13, 0.12, 0.115], light, r.range(0.8, 1.2)), alpha: r.range(0.1, 0.24), drag: 0.7, gravity: -0.02, spin: r.range(-0.8, 0.8), rise: 0.22 });
}
/** The little flame of a burning rag. */
export function wick(p: V3, _light: RGB, r: Rng, _much: number, _floor: number, add: Add): void {
  const k = r.next(); add({ kind: KIND.GLOW, p: v3(p.x + r.range(-0.3, 0.3), p.y + r.range(-0.3, 0.3), p.z + r.range(0, 0.7)), v: v3(r.range(-3, 3), r.range(-3, 3), r.range(14, 26)), size: r.range(0.9, 1.7), life: r.range(0.09, 0.2), color: k > 0.7 ? [9, 5.2, 1.4] : [6.4, 2, 0.3], alpha: 0.2, rise: 0.1 });
}

/** How long a spark keeps one shape, seconds; its bright thread and the glow around it. */
const HOLD = [0.03, 0.05] as const, THREAD: RGB = [15, 21, 33], AURA: RGB = [0.9, 2.4, 8];
/** A spark jumps from one place to another: a jagged thread with a few dead ends, and drops of light where it arrives. It looks for another way whenever this is called. */
export function bolt(a: V3, b: V3, r: Rng, much: number, add: Add): void {
  const d = v3(b.x - a.x, b.y - a.y, b.z - a.z), len = Math.max(1, Math.hypot(d.x, d.y, d.z)), n = Math.max(3, Math.min(14, Math.round(len / 13))), dir = v3(d.x / len, d.y / len, d.z / len), u = norm(Math.abs(dir.z) < 0.9 ? v3(-dir.y, dir.x, 0) : v3(1, 0, 0)), w = cross(dir, u), life = r.range(...HOLD);
  // a line is brighter at its end, so each piece is drawn there and back
  const line = (p: V3, q: V3, k: number): void => { for (const [x, y] of [[p, q], [q, p]] as const) { add({ kind: KIND.STREAK, p: x, to: y, size: 0.3 * k, life, color: THREAD, alpha: 0, rise: 0 }); add({ kind: KIND.STREAK, p: x, to: y, size: 1.7 * k, life, color: AURA, alpha: 0, rise: 0 }); } }, step = (p: V3, x: number, y: number, z: number): V3 => v3(p.x + dir.x * x + u.x * y + w.x * z, p.y + dir.y * x + u.y * y + w.y * z, p.z + dir.z * x + u.z * y + w.z * z);
  const knots = [a]; for (let i = 1; i < n; i++) { const far = Math.sin((i / n) * Math.PI) * Math.min(9, 2 + len * 0.06); knots.push(step(a, (len * i) / n, r.range(-far, far), r.range(-far, far))); } knots.push(b); for (let i = 1; i <= n; i++) line(knots[i - 1]!, knots[i]!, 1);
  for (let i = r.int(1, 3); i > 0; i--) { let p = knots[r.int(1, n - 1)]!; for (let j = r.int(1, 3); j > 0; j--) { const q = step(p, r.range(1, 8), r.range(-7, 7), r.range(-7, 7)); line(p, q, 0.6); p = q; } }
  add({ kind: KIND.GLOW, p: b, size: 9, life, color: [2.4, 5, 12], alpha: 0, rise: 0 }); for (let i = Math.max(2, Math.round(8 * much)); i > 0; i--) { const s = r.range(40, 190), o = around(v3(-dir.x, -dir.y, -dir.z), 1, r); add({ kind: KIND.STREAK, p: b, v: v3(o.x * s, o.y * s, o.z * s), size: r.range(0.1, 0.2), life: r.range(0.12, 0.35), color: [5, 9, 20], alpha: 0, gravity: 0.7, drag: 2, trail: 0.03, rise: 0 }); }
}

/** Flash and smoke of a shot, at the muzzle. */
export function muzzleFire(p: V3, dir: V3, vel: V3, power: number, smoke: number, light: RGB, r: Rng, much: number, add: Add): void {
  if (power > 0) {
    add({ kind: KIND.FLASH, p: v3(p.x + dir.x * 2.5, p.y + dir.y * 2.5, p.z + dir.z * 2.5), v: vel, size: r.range(5.6, 7.6) * power, life: 0.045, color: [26, 15.5, 6.6], alpha: 0, rise: 0, spin: 0 });
    add({ kind: KIND.GLOW, p: v3(p.x + dir.x * 6, p.y + dir.y * 6, p.z + dir.z * 6), v: vel, size: 4.6 * power, grow: 40, life: 0.05, color: [15, 8, 3], alpha: 0, rise: 0 });
    for (let i = Math.round(3 * much * power); i > 0; i--) { const d = around(dir, 0.5, r), s = r.range(300, 900); add({ kind: KIND.STREAK, p, v: v3(d.x * s, d.y * s, d.z * s), size: 0.06, life: r.range(0.04, 0.11), color: [22, 12, 4], alpha: 0, drag: 3, trail: 0.012, rise: 0 }); }
  }
  for (let i = Math.max(1, Math.round(2.4 * smoke * much)); i > 0; i--) { const d = around(dir, 0.3, r), s = r.range(40, 130); add({ p: v3(p.x + dir.x * 3, p.y + dir.y * 3, p.z + dir.z * 3), v: v3(d.x * s + vel.x * 0.6, d.y * s + vel.y * 0.6, d.z * s + 8), size: r.range(1, 2), grow: r.range(7, 13), life: r.range(0.35, 0.95), color: times([0.6, 0.58, 0.55], light), alpha: 0.13 * smoke + 0.05, drag: 4.5, gravity: -0.03, spin: r.range(-1.5, 1.5), rise: 0.12 }); }
}
