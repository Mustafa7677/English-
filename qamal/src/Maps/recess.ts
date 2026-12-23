/**
 * Doors, windows and shutters stand back in the wall or hang a little before it, while the solid of a wall is flat: nobody should get
 * caught on a door frame. Here is where they are drawn, so that a bullet hole is on the door and not in the air before it.
 */
import { material } from '../Materials/library.ts';
import { dot, ma, scale, v3, type V3 } from '../Physics/vec.ts';
import { archParts, archProfile } from './arch.ts';
import type { Recess } from './types.ts';

/** How far what closes a recess stands out from its bottom, as the kit draws it, and what it is made of. */
const CLOSED: Record<string, { out: number; mat: string }> = {
  door: { out: 4.6, mat: 'wood' }, gate: { out: 4.6, mat: 'wood' }, metaldoor: { out: 3.6, mat: 'metalpaint' }, lattice: { out: 4.6, mat: 'wood' }, window: { out: 0.3, mat: 'darkglass' }, shutter: { out: 0.3, mat: 'darkglass' }, blind: { out: 0.2, mat: 'plaster' }, tiles: { out: 0.2, mat: 'ceramic' }, cloth: { out: 2.6, mat: 'fabric' },
  // a shot flies on into the dark behind the bars
  grille: { out: -1, mat: 'steel' },
};
/** Closed shutters hang before the wall, HU. */
const LEAVES = 2.3;
/** The recesses that an opening makes in a wall, if something closes it. */
export function recesses(fill: string, shut: boolean, r: Omit<Recess, 'stop' | 'mat'>): Recess[] {
  const c = CLOSED[fill]; if (!c) return []; const all: Recess = { ...r, stop: r.depth - c.out, mat: c.mat }; if (fill !== 'shutter' || !shut) return [all];
  const top = r.arch ? r.h - r.rise * 0.8 : r.h; return [{ ...r, h: top, arch: undefined, rise: 0, stop: -LEAVES, mat: 'wood' }, ...(r.arch ? [{ ...all, o: v3(r.o.x, r.o.y, r.o.z + top), h: r.h - top }] : [])];
}

/** Along the wall, into it, and up, from the lower corner of a recess. */
const within = (r: Recess, p: V3): [number, number, number] => { const x = p.x - r.o.x, y = p.y - r.o.y; return [x * r.u.x + y * r.u.y, -(x * r.n.x + y * r.n.y), p.z - r.o.z]; };
/** The straight parts of its arch as they are drawn: where each begins, how high, and how steep it is. */
const parts = (r: Recess): [s: number, z: number, slope: number][] => { const n = archParts(r.w), at = (i: number): number => r.h - r.rise + r.rise * archProfile(r.arch, (2 * i) / n - 1); return Array.from({ length: n }, (_, i) => [(i * r.w) / n, at(i), ((at(i + 1) - at(i)) * n) / r.w]); };
/** Height of an opening at a distance from its end; under an arch it is lower at the sides. */
const tall = (r: Recess, s: number): number => (r.arch ? Math.min(...parts(r).map(([a, z, k]) => z + k * (s - a))) : r.h);
/** Whether a point lies in the hollow of a recess. */
function hollow(r: Recess, p: V3): boolean { const [s, d, z] = within(r, p); return d > 0 && d < r.depth && s > 0 && s < r.w && z > 0 && z < tall(r, s); }
/** Whether a line passes through the hollow of a recess. */
function pierces(r: Recess, a: V3, b: V3): boolean {
  const p = within(r, a), q = within(r, b); let t0 = 0, t1 = 1;
  /** Keeps the part of the line that is on the inner side of a plane; `f` and `g` tell how far in its ends are. */
  const cut = (f: number, g: number): boolean => { f -= 0.01; g -= 0.01; if (f < 0 && g < 0) return false; if (f < 0) t0 = Math.max(t0, f / (f - g)); else if (g < 0) t1 = Math.min(t1, f / (f - g)); return t0 <= t1; };
  return cut(p[1], q[1]) && cut(r.depth - p[1], r.depth - q[1]) && cut(p[0], q[0]) && cut(r.w - p[0], r.w - q[0]) && cut(p[2], q[2]) && cut(r.h - p[2], r.h - q[2]) && (!r.arch || parts(r).every(([s, z, k]) => cut(z + k * (p[0] - s) - p[2], z + k * (q[0] - s) - q[2])));
}

/** Asks many recesses at once whether a line, or a point if both ends are the same, passes through the hollow of any of them. */
export function hollows(list: readonly Recess[]): (a: V3, b: V3) => boolean {
  const box = new Float64Array(list.length * 6); list.forEach((r, i) => { const xs = [0, r.w].flatMap((s) => [0, r.depth].map((d) => r.o.x + r.u.x * s - r.n.x * d)), ys = [0, r.w].flatMap((s) => [0, r.depth].map((d) => r.o.y + r.u.y * s - r.n.y * d)); box.set([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), r.o.z, r.o.z + r.h], i * 6); });
  return (a, b) => {
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), z0 = Math.min(a.z, b.z), z1 = Math.max(a.z, b.z);
    for (let i = 0, o = 0; i < list.length; i++, o += 6) if (x1 > box[o]! && x0 < box[o + 1]! && y1 > box[o + 2]! && y0 < box[o + 3]! && z1 > box[o + 4]! && z0 < box[o + 5]! && (a === b ? hollow(list[i]!, a) : pierces(list[i]!, a, b))) return true;
    return false;
  };
}

export interface Spot { p: V3; n: V3; surface: number }
/** Where a shot that met the flat front of a wall is seen to end: on the door that stands back there, or in the side of its recess. `dir` leads into the wall. */
export function seat(list: readonly Recess[], at: Spot, dir: V3): Spot {
  const { p, n } = at, r = list.find((q) => { if (dot(n, q.n) < 0.99) return false; const [s, d, z] = within(q, p); return Math.abs(d) < 0.5 && s > 0 && s < q.w && z > 0 && z < tall(q, s); }); if (!r) return at;
  const [s, , z] = within(r, p), ds = dot(dir, r.u), dd = Math.max(0.05, -dot(dir, r.n)), back = r.stop / dd, surface = material(r.mat).surface; if (back <= 0) return { p: ma(p, dir, back), n, surface };
  const side = Math.abs(ds) < 1e-6 ? Infinity : ((ds > 0 ? r.w : 0) - s) / ds, level = Math.abs(dir.z) < 1e-6 ? Infinity : ((dir.z > 0 ? r.h : 0) - z) / dir.z, t = Math.min(back, side, level), q = ma(p, dir, t);
  return t === back ? { p: q, n, surface } : { p: q, n: t === side ? scale(r.u, ds > 0 ? -1 : 1) : v3(0, 0, dir.z > 0 ? -1 : 1), surface: material(r.side).surface };
}
