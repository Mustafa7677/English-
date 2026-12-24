/**
 * A town drawn as a plan: ground under the sky, halls under a roof, houses in between. Every house finds out by itself which
 * of its sides can be seen and how high the street lies there; ledges get a wall, halls get walls, floor and ceiling. A plan
 * that somebody could walk out of, or in which things stand in each other's way, is refused.
 */
import { BOX_FACES, brushFromPoly } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { skin, type MapBuilder, type Opening, type SkinLike } from './builder.ts';
import { building, cupola, facade, surf, vault, type BuildStyle } from './kit.ts';
import type { RGB } from '../Models/meshKit.ts';

export type Dir = '+x' | '-x' | '+y' | '-y';
export type Side = 's' | 'e' | 'n' | 'w';
interface Rect { x0: number; y0: number; x1: number; y1: number }
/** A piece of floor, level or rising from z0 to z1 towards `dir`. */
interface Area extends Rect { z0: number; z1: number; dir: Dir | null; steps: boolean; sk: SkinLike; o: HallOpts; /** Height of the ceiling above the floor; none under the sky. */ h: number | null }
export interface HallOpts {
  wall?: SkinLike; floor?: SkinLike; ceil?: SkinLike; /** The ceiling is an arch across the way through; `rise` is its height above the walls. */ arch?: Opening['arch']; rise?: number; /** Ribs under the arch. */ ribs?: number; /** The way through; otherwise found out from the neighbours. */ along?: 'x' | 'y'; /** Over stairs the ceiling stays level instead of following them: for stairs that are open to a room beside them. */ flat?: boolean;
  /** What surrounds its mouth in the front of the house. */ frame?: string; frameTint?: RGB; /** Thickness of the floor. */ thick?: number;
}
export interface SideOpts { /** No doors here. */ doors?: boolean; /** Neither doors nor windows. */ plain?: boolean; style?: BuildStyle; /** Further openings; `at` is their x or y in the town. */ ops?: Opening[]; /** Stretches without windows, by x or y. */ avoid?: [number, number][] }
interface HouseOpts extends Partial<Record<Side, SideOpts>> { clutter?: boolean; roof?: boolean; /** Lowest point of its walls, if the plan cannot know it. */ base?: number }
interface House extends Rect { top: number; st: BuildStyle; o: HouseOpts }
/** A front as it was built: from a to b, its foot at height g, with what is in it. */
export interface Front { ax: number; ay: number; bx: number; by: number; n: V3; g: number; top: number; ops: Opening[]; st: BuildStyle; /** Height of the street at a distance from a. */ street: (at: number) => number }
interface Line { ax: number; ay: number; bx: number; by: number; L: number; ux: number; uy: number; nx: number; ny: number }
interface Piece { s0: number; s1: number; area: Area | null; house: House | null }
interface Box extends Rect { z0: number; z1: number }

const SIDES: readonly Side[] = ['s', 'e', 'n', 'w'], EPS = 0.5;
/** One side of a rectangle, counter-clockwise, so that the outside is on the right. */
function lineOf(r: Rect, side: Side): Line {
  const [ax, ay, bx, by] = side === 's' ? [r.x0, r.y0, r.x1, r.y0] : side === 'e' ? [r.x1, r.y0, r.x1, r.y1] : side === 'n' ? [r.x1, r.y1, r.x0, r.y1] : [r.x0, r.y1, r.x0, r.y0], L = Math.abs(bx - ax) + Math.abs(by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
  return { ax, ay, bx, by, L, ux, uy, nx: uy, ny: -ux };
}
const holds = (r: Rect, x: number, y: number): boolean => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
const level = (a: Area, x: number, y: number): number => { const t = a.dir === '+x' ? (x - a.x0) / (a.x1 - a.x0) : a.dir === '-x' ? (a.x1 - x) / (a.x1 - a.x0) : a.dir === '+y' ? (y - a.y0) / (a.y1 - a.y0) : a.dir === '-y' ? (a.y1 - y) / (a.y1 - a.y0) : 0; return a.z0 + (a.z1 - a.z0) * Math.min(1, Math.max(0, t)); };
const crosses = (a: Rect, b: Rect): boolean => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > EPS && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > EPS;
/** What is left of a block when hollows are taken out of it. */
function carve(b: Box, holes: readonly Box[]): Box[] {
  return holes.reduce<Box[]>((list, h) => list.flatMap((q) => {
    if (!crosses(q, h) || Math.min(q.z1, h.z1) - Math.max(q.z0, h.z0) < 0.01) return [q]; const out: Box[] = [], z0 = Math.max(q.z0, h.z0), z1 = Math.min(q.z1, h.z1), x0 = Math.max(q.x0, h.x0), x1 = Math.min(q.x1, h.x1);
    if (q.z0 < h.z0) out.push({ ...q, z1: h.z0 }); if (q.z1 > h.z1) out.push({ ...q, z0: h.z1 }); if (q.x0 < h.x0) out.push({ ...q, z0, z1, x1: h.x0 }); if (q.x1 > h.x1) out.push({ ...q, z0, z1, x0: h.x1 });
    if (q.y0 < h.y0) out.push({ x0, x1, z0, z1, y0: q.y0, y1: h.y0 }); if (q.y1 > h.y1) out.push({ x0, x1, z0, z1, y0: h.y1, y1: q.y1 }); return out;
  }), [b]);
}

export class Plan {
  readonly b: MapBuilder; /** What the walls, floors and ceilings of halls are made of unless they say otherwise. */ inside: { wall: SkinLike; floor: SkinLike; ceil: SkinLike }; /** Skin of the walls under ledges. */ ledge: SkinLike = { mat: 'sandstone', tint: [0.95, 0.92, 0.87] }; readonly fronts: Front[] = [];
  private areas: Area[] = []; private houses: House[] = []; private domes: (Rect & { o: Parameters<typeof cupola>[5] })[] = [];
  constructor(b: MapBuilder, inside: { wall: SkinLike; floor: SkinLike; ceil: SkinLike }) { this.b = b; this.inside = inside; }

  // ---------------------------------------------------------------- drawing
  /** Level ground under the sky. */
  ground(x0: number, y0: number, x1: number, y1: number, z: number, sk: SkinLike, thick?: number): this { this.areas.push({ x0, y0, x1, y1, z0: z, z1: z, dir: null, steps: false, sk, o: { thick }, h: null }); return this; }
  /** Sloping ground, uphill towards `dir`. */
  slope(x0: number, y0: number, x1: number, y1: number, low: number, high: number, dir: Dir, sk: SkinLike): this { this.areas.push({ x0, y0, x1, y1, z0: low, z1: high, dir, steps: false, sk, o: {}, h: null }); return this; }
  /** Steps under the sky. */
  steps(x0: number, y0: number, x1: number, y1: number, low: number, high: number, dir: Dir, sk: SkinLike): this { this.areas.push({ x0, y0, x1, y1, z0: low, z1: high, dir, steps: true, sk, o: {}, h: null }); return this; }
  /** A hollow with floor and ceiling: a room, a passage, a doorway, a window that one can climb through. */
  hall(x0: number, y0: number, x1: number, y1: number, z: number, h: number, o: HallOpts = {}): this { this.areas.push({ x0, y0, x1, y1, z0: z, z1: z, dir: null, steps: false, sk: o.floor ?? this.inside.floor, o, h }); return this; }
  /** Stairs within a house. */
  stairway(x0: number, y0: number, x1: number, y1: number, low: number, high: number, dir: Dir, h: number, o: HallOpts = {}): this { this.areas.push({ x0, y0, x1, y1, z0: low, z1: high, dir, steps: true, sk: o.floor ?? this.inside.floor, o, h }); return this; }
  /** A sloping passage within a house. */
  incline(x0: number, y0: number, x1: number, y1: number, low: number, high: number, dir: Dir, h: number, o: HallOpts = {}): this { this.areas.push({ x0, y0, x1, y1, z0: low, z1: high, dir, steps: false, sk: o.floor ?? this.inside.floor, o, h }); return this; }
  /** A house up to the height `top`; its fronts are built where ground borders on it. */
  house(x0: number, y0: number, x1: number, y1: number, top: number, st: BuildStyle, o: HouseOpts = {}): this { this.houses.push({ x0, y0, x1, y1, top, st, o }); return this; }
  /** A dome above a hall: its ceiling and the roof are open there. `half` is half the side of the hole. */
  cupola(x: number, y: number, half: number, o: Parameters<typeof cupola>[5] = {}): this { this.domes.push({ x0: x - half, y0: y - half, x1: x + half, y1: y + half, o }); return this; }
  /** Height of the floor at a place, the highest one if there are several. */
  floorAt(x: number, y: number): number | null { let z: number | null = null; for (const a of this.areas) if (holds(a, x, y)) z = Math.max(z ?? -Infinity, level(a, x, y)); return z; }

  // ---------------------------------------------------------------- what borders on what
  private pieces(r: Rect, side: Side): Piece[] {
    const l = lineOf(r, side), cuts = new Set([0, l.L]), flat = l.uy === 0, at = (q: number): number => (flat ? (q - l.ax) * l.ux : (q - l.ay) * l.uy);
    for (const q of [...this.areas, ...this.houses]) { if (q === r) continue; const across = flat ? l.ay + l.ny : l.ax + l.nx; if (across <= (flat ? q.y0 : q.x0) || across >= (flat ? q.y1 : q.x1)) continue; for (const s of flat ? [at(q.x0), at(q.x1)] : [at(q.y0), at(q.y1)]) if (s > 0.01 && s < l.L - 0.01) cuts.add(Math.round(s * 1000) / 1000); }
    const list = [...cuts].sort((a, b) => a - b), out: Piece[] = [];
    for (let i = 0; i < list.length - 1; i++) { const s0 = list[i]!, s1 = list[i + 1]!, m = (s0 + s1) / 2, x = l.ax + l.ux * m + l.nx, y = l.ay + l.uy * m + l.ny, z = this.areaSide(r); out.push({ s0, s1, area: this.areas.find((a) => a !== r && holds(a, x, y) && (z === null || this.meets(a, z))) ?? null, house: this.houses.find((h) => h !== r && holds(h, x, y)) ?? null }); }
    return out;
  }
  /** Heights between which somebody is in this area; null for a house, which borders on everything. */
  private areaSide(r: Rect): [number, number] | null { const a = r as Partial<Area>; return a.h === undefined ? null : [a.z0!, a.h === null ? Infinity : a.z1! + a.h]; }
  private meets(a: Area, [z0, z1]: [number, number]): boolean { const top = a.h === null ? Infinity : a.z1 + a.h; return Math.min(top, z1) > Math.max(a.z0, z0) || a.h === null && z1 === Infinity; }
  /** The opening that a hall makes in the wall at one of its sides, floor and ceiling. */
  private section(a: Area, side: Side): [number, number] { const l = lineOf(a, side), z = [level(a, l.ax, l.ay), level(a, l.bx, l.by)]; return [Math.min(...z), (a.o.flat ? a.z1 : Math.max(...z)) + a.h!]; }
  /** The same, but no higher than there is room: along its sides a vault comes down to where it springs. */
  private clear(a: Area, side: Side): [number, number] { const [z0, z1] = this.section(a, side), way = this.along(a); return [z0, z1 - (a.o.arch && way !== (side === 's' || side === 'n' ? 'y' : 'x') ? a.o.rise ?? (way === 'y' ? a.x1 - a.x0 : a.y1 - a.y0) * 0.4 : 0)]; }
  private along(a: Area): 'x' | 'y' { if (a.o.along) return a.o.along; const open = (s: Side): boolean => this.pieces(a, s).some((p) => p.area); return open('s') || open('n') ? 'y' : 'x'; }
  /** The part of a wall along `l` that is open because of a hall behind it, at a distance `from` the start of that wall, above the height `foot`. */
  private mouth(a: Area, side: Side, s0: number, s1: number, foot: number, frame: boolean): Opening {
    const [z0, z1] = this.clear(a, side), across = this.along(a) === (side === 's' || side === 'n' ? 'y' : 'x'), arch = across ? a.o.arch : undefined; return { at: (s0 + s1) / 2, w: s1 - s0, h: z1 - z0, sill: z0 - foot, bare: true, ...(arch ? { arch, rise: a.o.rise ?? (s1 - s0) * 0.4 } : {}), ...(frame && a.o.frame ? { frame: a.o.frame, frameTint: a.o.frameTint } : {}) };
  }

  // ---------------------------------------------------------------- building
  build(): this {
    this.check(); for (const a of this.areas) if (a.h === null) this.lay(a); for (const a of this.areas) if (a.h !== null) this.hollow(a); for (const h of this.houses) this.raise(h); return this;
  }
  private check(): void {
    const bad: string[] = [], name = (r: Rect): string => `${r.x0},${r.y0}..${r.x1},${r.y1}`;
    for (const [i, a] of this.areas.entries()) {
      for (const h of this.houses) if (a.h === null && crosses(a, h)) bad.push(`house ${name(h)} and ground ${name(a)} overlap`);
      for (const o of this.areas.slice(i + 1)) if (crosses(a, o) && (a.h === null && o.h === null || this.meets(o, this.areaSide(a)!))) bad.push(`${name(a)} and ${name(o)} overlap`);
      if (a.h === null) for (const s of SIDES) for (const p of this.pieces(a, s)) if (!p.area && !p.house && p.s1 - p.s0 > 1) { const l = lineOf(a, s); bad.push(`ground ${name(a)} is open at ${l.ax + l.ux * p.s0},${l.ay + l.uy * p.s0} to ${l.ax + l.ux * p.s1},${l.ay + l.uy * p.s1}`); }
    }
    for (const [i, h] of this.houses.entries()) for (const o of this.houses.slice(i + 1)) if (crosses(h, o)) bad.push(`houses ${name(h)} and ${name(o)} overlap`);
    if (bad.length) throw new Error(`The plan of ${this.b.meta.id} does not work:\n${bad.join('\n')}`);
  }

  /** Ground under the sky, with a wall where the next piece lies lower. */
  private lay(a: Area): void {
    const b = this.b, falls = SIDES.flatMap((s) => { const l = lineOf(a, s), P = (q: number, z: number): V3 => v3(l.ax + l.ux * q, l.ay + l.uy * q, z), z = (o: Area, q: number, out: number): number => level(o, l.ax + l.ux * q + l.nx * out, l.ay + l.uy * q + l.ny * out); return this.pieces(a, s).filter((p) => p.area?.h === null).map((p) => ({ l, P, ...p, up: [z(a, p.s0, 0), z(a, p.s1, 0)] as const, lo: [z(p.area!, p.s0, 0.001), z(p.area!, p.s1, 0.001)] as const })).filter((p) => p.up[0] - p.lo[0] > 0.6 || p.up[1] - p.lo[1] > 0.6); });
    const under = this.areas.filter((o) => o.h !== null && crosses(a, o) && o.z1 + o.h <= a.z0 + 0.01).map((o) => o.z1 + o.h! + 8), base = Math.max(Math.min(a.z0 - 32, ...falls.flatMap((f) => f.lo).map((z) => z - 16)), ...under), sk = a.sk;
    if (a.steps) { b.stairs(a.x0, a.y0, a.x1, a.y1, a.z0, a.z1, a.dir!, sk, { under: Math.min(a.z0 - 16, base) }); return; }
    if (a.dir) b.ramp(a.x0, a.y0, a.x1, a.y1, a.dir[0] === '+' ? a.z0 : a.z0, a.z1, a.dir, sk, { base }); else b.floor(a.x0, a.y0, a.x1, a.y1, a.z0, sk, a.o.thick ?? a.z0 - base);
    for (const f of falls) {
      const w = f.s1 - f.s0, [u0, u1] = f.up, [l0, l1] = f.lo, plain = Math.abs(u0 - u1) < 0.01 && Math.abs(l0 - l1) < 0.01;
      if (plain) b.quad(f.P(f.s0, l0), v3(f.l.ux, f.l.uy, 0), v3(0, 0, 1), w, u0 - l0, this.ledge, [true, true, false, true], 0);
      else { const pts = [f.P(f.s0, l0), f.P(f.s1, l1), ...(u1 - l1 > 0.6 ? [f.P(f.s1, u1)] : []), ...(u0 - l0 > 0.6 ? [f.P(f.s0, u0)] : [])]; b.poly(pts, this.ledge); }
      // a lip of stone along the edge of anything one could fall from
      if (plain && u0 - l0 > 24) { const k = b.detail((f.l.ax + f.l.bx) / 2, (f.l.ay + f.l.by) / 2), p = f.P(f.s0, u0), q = f.P(f.s1, u0), s = skin(this.ledge); k.with({ mat: s.mat, tint: s.tint, uv: 0.8 }, () => k.box(Math.min(p.x, q.x) - (f.l.nx ? (f.l.nx > 0 ? 9 : 3) : 0), Math.min(p.y, q.y) - (f.l.ny ? (f.l.ny > 0 ? 9 : 3) : 0), u0 - 5, Math.max(p.x, q.x) + (f.l.nx ? (f.l.nx > 0 ? 3 : 9) : 0), Math.max(p.y, q.y) + (f.l.ny ? (f.l.ny > 0 ? 3 : 9) : 0), u0 + 0.9, 0.7)); }
    }
  }

  /** A hall: floor, ceiling and the walls that are left between its openings. */
  private hollow(a: Area): void {
    const b = this.b, h = a.h!, o = a.o, wall = o.wall ?? this.inside.wall, ceil = o.ceil ?? this.inside.ceil, way = o.arch ? this.along(a) : 'x', rise = o.arch ? o.rise ?? (way === 'y' ? a.x1 - a.x0 : a.y1 - a.y0) * 0.4 : 0, thick = o.thick ?? 24;
    b.object('hall', a.x0, a.y0, a.z0, a.x1, a.y1, a.z1 + h, skin(wall).mat, () => {
      if (a.steps) b.stairs(a.x0, a.y0, a.x1, a.y1, a.z0, a.z1, a.dir!, a.sk, { under: a.z0 - 16 }); else if (a.dir) b.ramp(a.x0, a.y0, a.x1, a.y1, a.z0, a.z1, a.dir, a.sk, { base: a.z0 - thick }); else b.floor(a.x0, a.y0, a.x1, a.y1, a.z0, a.sk, thick);
      if (o.arch) vault(b, a.x0, a.y0, a.x1, a.y1, a.z0 + h - rise, rise, way, ceil, { arch: o.arch, ribs: o.ribs, top: a.z0 + h + 12 });
      else if (a.dir && !o.flat) this.pitch(a, ceil);
      else for (const q of this.without(a)) b.box(q.x0, q.y0, a.z1 + h, q.x1, q.y1, a.z1 + h + 12, ceil, { n: null, s: null, e: null, w: null, top: null, bottom: ceil, kind: 'ceiling' });
      for (const s of SIDES) {
        const l = lineOf(a, s), across = s === 's' || s === 'n' ? 'y' : 'x', slanted = a.dir !== null && a.dir[1] !== across, [f0, c0] = slanted ? [a.z0, a.z1 + h] : this.section(a, s), top = o.arch && way !== across ? c0 - rise : c0, opp: Side = s === 's' ? 'n' : s === 'n' ? 's' : s === 'e' ? 'w' : 'e';
        // seen from within the wall runs the other way round
        const ops: Opening[] = [], back = (q: number): number => l.L - q; let shut = true;
        for (const p of this.pieces(a, s)) { const q = p.area; if (!q) continue; if (q.h === null) { const z = Math.min(...[p.s0, p.s1].map((e) => level(q, l.ax + l.ux * e + l.nx * 0.001, l.ay + l.uy * e + l.ny * 0.001))), sill = Math.max(0, z - f0); if (sill < 0.5 && p.s1 - p.s0 > l.L - 0.1) shut = false; else if (sill < top - f0) ops.push({ at: back((p.s0 + p.s1) / 2), w: p.s1 - p.s0, h: top - f0 - sill, sill, bare: true }); continue; } const [z0, z1] = this.clear(q, opp); if (z1 <= f0 || z0 >= top) continue; if (p.s0 < 0.1 && p.s1 > l.L - 0.1 && z0 <= f0 + 0.1 && z1 >= top - 0.1 && !q.o.arch) { shut = false; continue; } const m = this.mouth(q, opp, back(p.s1), back(p.s0), f0, false), sill = Math.max(0, m.sill!); ops.push({ ...m, sill, h: Math.min(top, z1) - f0 - sill, ...(z1 > top + 0.1 ? { arch: undefined, rise: undefined } : {}) }); }
        if (shut) b.wall(l.bx, l.by, l.ax, l.ay, f0, top, { t: 16, out: wall, in: null, top: false, openings: ops, kind: 'inner' });
      }
    });
  }
  /** The slanting ceiling over stairs. */
  private pitch(a: Area, sk: SkinLike): void {
    const h = a.h!, top = Math.max(a.z0, a.z1) + h + 12, at = (x: number, y: number): V3 => v3(x, y, level(a, x, y) + h), lo = [at(a.x0, a.y0), at(a.x1, a.y0), at(a.x1, a.y1), at(a.x0, a.y1)];
    this.b.addBrush(brushFromPoly([...lo, ...lo.map((p) => v3(p.x, p.y, top))], BOX_FACES, C.SOLID, surf(skin(sk).mat))); this.b.poly([lo[3]!, lo[2]!, lo[1]!, lo[0]!], sk);
  }

  /** A house: its mass with the halls taken out, a front wherever it can be seen, a roof. */
  private raise(h: House): void {
    const b = this.b, halls = this.areas.filter((a) => a.h !== null && crosses(a, h)), eyes = this.domes.filter((d) => crosses(d, h)).map((d) => { const q = halls.find((a) => crosses(a, d))!; return { at: d, z: q.z1 + q.h! }; }), sides = SIDES.map((s) => ({ s, l: lineOf(h, s), all: this.pieces(h, s) })), foot = (l: Line, p: Piece): number => Math.min(...[p.s0, p.s1].map((q) => level(p.area!, l.ax + l.ux * q + l.nx * 0.001, l.ay + l.uy * q + l.ny * 0.001))), lows = [...sides.flatMap(({ l, all }) => all.filter((p) => p.area?.h === null).map((p) => foot(l, p))), ...halls.map((a) => a.z0)], base = h.o.base ?? Math.min(...lows, h.top - 60) - 16, over = h.top + h.st.parapet, high = Math.max(...sides.flatMap(({ l, all }) => all.filter((p) => p.area?.h === null).flatMap((p) => [p.s0, p.s1].map((q) => level(p.area!, l.ax + l.ux * q + l.nx * 0.001, l.ay + l.uy * q + l.ny * 0.001)))), -Infinity);
    b.object('building', h.x0, h.y0, base, h.x1, h.y1, over, h.st.wall.mat, () => { for (const q of carve({ x0: h.x0, y0: h.y0, z0: base, x1: h.x1, y1: h.y1, z1: over }, [...halls.map((a) => ({ x0: a.x0, y0: a.y0, x1: a.x1, y1: a.y1, z0: a.z0, z1: a.z1 + a.h! })), ...eyes.map((d) => ({ ...d.at, z0: d.z, z1: over + 1 }))])) b.boxB(q.x0, q.y0, q.z0, q.x1, q.y1, q.z1, h.st.wall.mat); });
    for (const d of eyes) {
      const { x0, y0, x1, y1 } = d.at, sk = this.inside.ceil, w = x1 - x0; for (const [o, u] of [[v3(x1, y0, d.z), v3(-1, 0, 0)], [v3(x1, y1, d.z), v3(0, -1, 0)], [v3(x0, y1, d.z), v3(1, 0, 0)], [v3(x0, y0, d.z), v3(0, 1, 0)]] as const) b.quad(o, u, v3(0, 0, 1), w, h.top - d.z, sk);
      cupola(b, (x0 + x1) / 2, (y0 + y1) / 2, h.top, w / 2, d.at.o);
    }
    if (eyes.length) for (const q of this.without(h)) b.quad(v3(q.x0, q.y0, h.top), v3(1, 0, 0), v3(0, 1, 0), q.x1 - q.x0, q.y1 - q.y0, h.st.roof);
    // nobody gets onto a low roof
    if (over < high + 190) b.clip(h.x0, h.y0, over, h.x1, h.y1, high + 400);
    for (const { s, l, all } of sides) {
      const so = h.o[s] ?? {}, st = so.style ?? h.st, along = (q: number): number => (l.uy === 0 ? (q - l.ax) * l.ux : (q - l.ay) * l.uy);
      for (let i = 0; i < all.length; i++) {
        const p = all[i]!; let j = i;
        if (p.area?.h === null) {
          while (j + 1 < all.length && all[j + 1]!.area?.h === null) j++; const run = all.slice(i, j + 1), s0 = p.s0, s1 = run[run.length - 1]!.s1, g = Math.min(...run.map((q) => foot(l, q))), street = (q: number): number => { const at = Math.min(s1, Math.max(s0, s0 + q)), r = run.find((e) => at <= e.s1) ?? run[run.length - 1]!; return level(r.area!, l.ax + l.ux * at + l.nx * 0.001, l.ay + l.uy * at + l.ny * 0.001); };
          const mouths = halls.filter((a) => { const e = lineOf(a, s); return Math.abs((l.uy === 0 ? e.ay - l.ay : e.ax - l.ax)) < 0.01; }).map((a) => { const e = lineOf(a, s), q = [along(l.uy === 0 ? e.ax : e.ay), along(l.uy === 0 ? e.bx : e.by)].sort((x, y) => x - y) as [number, number]; return { a, s0: Math.max(q[0], s0), s1: Math.min(q[1], s1) }; }).filter((m) => m.s1 - m.s0 > 1).map((m) => this.mouth(m.a, s, m.s0 - s0, m.s1 - s0, g, true));
          const spots = so.avoid?.map(([a, c]) => [along(a) - s0, along(c) - s0].sort((x, y) => x - y) as [number, number]) ?? [], own = so.ops?.map((q) => ({ ...q, at: along(q.at) - s0 })) ?? [], A = [l.ax + l.ux * s0, l.ay + l.uy * s0] as const, B = [l.ax + l.ux * s1, l.ay + l.uy * s1] as const, level0 = run.every((q) => q.area!.dir === null && Math.abs(q.area!.z0 - g) < 0.5);
          const ops = facade(b, A[0], A[1], B[0], B[1], g, h.top, st, { auto: !so.plain, doors: so.doors !== false, ground: g, ops: [...mouths, ...own], avoid: spots, ...(level0 ? {} : { rise: (q: number) => street(q) - g }) }); this.fronts.push({ ax: A[0], ay: A[1], bx: B[0], by: B[1], n: v3(l.nx, l.ny, 0), g, top: h.top, ops, st, street });
        } else if (p.house && p.house.top + p.house.st.parapet < over - 1) {
          while (j + 1 < all.length && all[j + 1]!.house === p.house && all[j + 1]!.area?.h !== null) j++; const s0 = p.s0, s1 = all[j]!.s1; facade(b, l.ax + l.ux * s0, l.ay + l.uy * s0, l.ax + l.ux * s1, l.ay + l.uy * s1, p.house.top, h.top, st, 'plain');
        } else if (!p.area && !p.house) {
          // the back of the town: nobody sees it, but the sun would come in there and shine out at the foot of the walls inside
          while (j + 1 < all.length && !all[j + 1]!.area && !all[j + 1]!.house) j++; b.quad(v3(l.ax + l.ux * p.s0, l.ay + l.uy * p.s0, base), v3(l.ux, l.uy, 0), v3(0, 0, 1), all[j]!.s1 - p.s0, over - base, { ...skin(st.wall), plinth: undefined, lm: 256 });
        }
        i = j;
      }
    }
    building(b, h.x0, h.y0, h.x1, h.y1, base, h.top, h.st, { n: null, s: null, e: null, w: null }, { solid: false, roof: h.o.roof !== false && !eyes.length, clutter: h.o.clutter !== false && !eyes.length });
  }
  /** A rectangle without the holes for domes. */
  private without(r: Rect): Rect[] { return carve({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1, z0: 0, z1: 1 }, this.domes.map((d) => ({ x0: d.x0, y0: d.y0, x1: d.x1, y1: d.y1, z0: 0, z1: 1 }))); }
}
