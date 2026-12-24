import { Rng, hashString } from '../Engine/random.ts';
import { material } from '../Materials/library.ts';
import { MeshKit, matMul, matRotate, matTranslate, planeAxes, type Mat, type Paint, type RGB } from '../Models/meshKit.ts';
import { BOX_FACES, boxBrush, boxVerts, brushFromPoly, type Brush } from '../Physics/brush.ts';
import { C, surfaceName } from '../Physics/surfaces.ts';
import { cross, dot, norm, sub, v3, type V3 } from '../Physics/vec.ts';
import { archParts, archProfile, type Arch } from './arch.ts';
import { PROPS } from './props.ts';
import { recesses } from './recess.ts';
import type {
  BuyZone, Callout, DecalDef, Face, GlassPane, LightDef, MapData, MapMeta, MapObject, PropPlacement, Recess, ReverbZone, Site, SoundEmitter, Spawn, Spring, TeamId, Text3, WaterDef,
} from './types.ts';

export interface Skin {
  mat: string; tint?: RGB;
  /** Material revealed where the first one has chipped away. */
  mat2?: string;
  /** 0 pristine .. 1 mostly worn away. */
  wear?: number;
  uvRot?: number; uvScale?: number;
  /** HU per lightmap texel. */
  lm?: number;
  plinth?: { h: number; mat: string; tint?: RGB };
}
export type SkinLike = Skin | string;
export const skin = (s: SkinLike): Skin => (typeof s === 'string' ? { mat: s } : s);

export interface Opening {
  /** Distance from the wall's start to the middle of the opening. */
  at: number; w: number; h: number; sill?: number;
  arch?: Arch; rise?: number;
  /** What closes it. Leave out for a real hole. */
  fill?: string; depth?: number;
  frame?: string; frameTint?: RGB; tint?: RGB;
  /** Extra decoration drawn by the kit. */
  extra?: string[]; open?: number;
  /** The mouth of a hall that has walls of its own: the thickness of this wall is not drawn. */
  bare?: boolean;
}

export interface WallOpts {
  t?: number;
  out?: SkinLike | null; in?: SkinLike | null;
  openings?: Opening[];
  /** Draw a cap on an exposed end. */
  endA?: boolean; endB?: boolean; top?: boolean; bottom?: boolean;
  /** The end is an outside corner shared with another wall: worn edge, but no cap. */
  cornerA?: boolean; cornerB?: boolean;
  solid?: boolean; contents?: number;
  jamb?: SkinLike;
  kind?: string;
}

const FAR = 1e4;
const uniq = (a: number[]): number[] => [...new Set(a.map((x) => Math.round(x * 1000) / 1000))].sort((x, y) => x - y);

/** Local frame of a wall: x along it, y into the building, z up. */
export function wallFrame(ax: number, ay: number, bx: number, by: number, z = 0): Mat {
  const l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l;
  return new Float64Array([ux, -uy, 0, ax, uy, ux, 0, ay, 0, 0, 1, z]);
}

export class MapBuilder {
  faces: Face[] = [];
  brushes: Brush[] = [];
  props: PropPlacement[] = [];
  lights: LightDef[] = [];
  glass: GlassPane[] = [];
  waters: WaterDef[] = [];
  springs: Spring[] = [];
  decals: DecalDef[] = [];
  emitters: SoundEmitter[] = [];
  reverbs: ReverbZone[] = [];
  spawns: Spawn[] = [];
  sites: Site[] = [];
  buyZones: BuyZone[] = [];
  callouts: Callout[] = [];
  objects: MapObject[] = [];
  recesses: Recess[] = [];
  private kits = new Map<string, MeshKit>();
  private counters: Record<string, number> = {};
  private cur = -1;
  readonly rng: Rng;
  readonly meta: MapMeta;

  constructor(meta: MapMeta) { this.meta = meta; this.rng = new Rng(hashString(meta.id)); }

  // ---------------------------------------------------------------- bookkeeping

  object<T>(kind: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string, fn: () => T, yaw = 0): T {
    const n = (this.counters[kind] = (this.counters[kind] ?? 0) + 1);
    const prev = this.cur, f0 = this.faces.length, b0 = this.brushes.length;
    this.cur = this.objects.length;
    const rec: MapObject = {
      id: `${this.meta.id}.${kind}.${String(n).padStart(3, '0')}`, kind,
      position: [r2((x0 + x1) / 2), r2((y0 + y1) / 2), r2(z0)], rotation: [0, r2(yaw), 0],
      dimensions: [r2(Math.abs(x1 - x0)), r2(Math.abs(y1 - y0)), r2(z1 - z0)],
      material: mat, surface: surfaceName(material(mat).surface), brushes: 0, faces: 0,
      castShadow: true, receiveShadow: true, static: true, visible: true, lod: 1,
    };
    this.objects.push(rec);
    const out = fn();
    rec.faces = this.faces.length - f0; rec.brushes = this.brushes.length - b0;
    this.cur = prev;
    return out;
  }
  /** Trim geometry belonging to the area around a point. */
  detail(x: number, y: number): MeshKit {
    const key = `${Math.floor(x / 700)},${Math.floor(y / 700)}`;
    let k = this.kits.get(key);
    if (!k) { k = new MeshKit(); this.kits.set(key, k); }
    return k;
  }
  addBrush(b: Brush): Brush { b.owner = this.cur; b.id = this.brushes.length; this.brushes.push(b); return b; }
  boxB(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat = 'sandstone', contents: number = C.SOLID): Brush {
    return this.addBrush(boxBrush(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), contents, material(mat).surface));
  }
  /** Invisible wall for players only. */
  clip(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Brush { return this.boxB(x0, y0, z0, x1, y1, z1, 'sandstone', C.PLAYERCLIP); }
  /** Rotated box brush: centre, size, yaw in degrees. */
  obox(cx: number, cy: number, z0: number, w: number, d: number, z1: number, yaw: number, mat: string, contents: number = C.SOLID): Brush {
    if (yaw % 90 === 0) {
      const sw = yaw % 180 !== 0;
      return this.boxB(cx - (sw ? d : w) / 2, cy - (sw ? w : d) / 2, z0, cx + (sw ? d : w) / 2, cy + (sw ? w : d) / 2, z1, mat, contents);
    }
    const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const vs = boxVerts(-w / 2, -d / 2, z0, w / 2, d / 2, z1).map((p) => v3(cx + p.x * c - p.y * s, cy + p.x * s + p.y * c, p.z));
    return this.addBrush(brushFromPoly(vs, BOX_FACES, contents, material(mat).surface));
  }

  // ---------------------------------------------------------------- faces

  /** Rectangle from an origin and two unit axes. n = u x v. */
  quad(o: V3, u: V3, v: V3, w: number, h: number, sk: SkinLike, edges: [boolean, boolean, boolean, boolean] = [false, false, false, false], contact = FAR): Face | null {
    if (w < 0.01 || h < 0.01) return null;
    const s = skin(sk);
    const at = (a: number, b: number): V3 => v3(o.x + u.x * a + v.x * b, o.y + u.y * a + v.y * b, o.z + u.z * a + v.z * b);
    const p = [at(0, 0), at(w, 0), at(w, h), at(0, h)];
    const uv: [number, number][] = [[0, 0], [w, 0], [w, h], [0, h]];
    const edge: number[] = [], con: number[] = [];
    for (const [a, b] of uv) {
      edge.push(edges[0] ? a : FAR, edges[1] ? w - a : FAR, edges[2] ? b : FAR, edges[3] ? h - b : FAR);
      con.push(contact >= FAR ? FAR : contact + b);
    }
    return this.pushFace(p, cross(u, v), u, v, edge, con, s);
  }
  /** Any convex polygon, counter-clockwise from the front. */
  poly(p: V3[], sk: SkinLike, edge?: number[], contact?: number[]): Face {
    const n = norm(cross(sub(p[1]!, p[0]!), sub(p[p.length - 1]!, p[0]!)));
    const [u, v] = planeAxes(n);
    return this.pushFace(p, n, u, v, edge ?? Array(p.length * 4).fill(FAR), contact ?? Array(p.length).fill(FAR), skin(sk));
  }
  private pushFace(p: V3[], n: V3, u: V3, v: V3, edge: number[], contact: number[], s: Skin): Face {
    let s0 = Infinity, t0 = Infinity, s1 = -Infinity, t1 = -Infinity;
    for (const q of p) { const a = dot(q, u), b = dot(q, v); s0 = Math.min(s0, a); s1 = Math.max(s1, a); t0 = Math.min(t0, b); t1 = Math.max(t1, b); }
    const f: Face = {
      p, n, u, v, edge, contact, mat: s.mat, mat2: s.mat2 ?? s.mat, wear: s.mat2 ? s.wear ?? 0.2 : 0, tint: s.tint ?? [1, 1, 1],
      uvRot: s.uvRot ?? 0, uvScale: s.uvScale ?? 1, s0, t0, w: s1 - s0, h: t1 - t0, lm: null, lmScale: s.lm ?? 16, object: this.cur,
    };
    this.faces.push(f);
    return f;
  }

  // ---------------------------------------------------------------- solids

  /** Axis-aligned solid with a skin per side. Pass null to leave a side out. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, sk: SkinLike,
    o: { top?: SkinLike | null; bottom?: SkinLike | null; n?: SkinLike | null; s?: SkinLike | null; e?: SkinLike | null; w?: SkinLike | null; contents?: number; kind?: string; contact?: number } = {}): this {
    return this.object(o.kind ?? 'block', x0, y0, z0, x1, y1, z1, skin(sk).mat, () => {
      if (o.contents !== 0) this.boxB(x0, y0, z0, x1, y1, z1, skin(sk).mat, o.contents ?? C.SOLID);
      const w = x1 - x0, d = y1 - y0, h = z1 - z0, side: [boolean, boolean, boolean, boolean] = [true, true, false, true], con = o.contact ?? 0;
      const X = v3(1, 0, 0), Y = v3(0, 1, 0), nX = v3(-1, 0, 0), nY = v3(0, -1, 0);
      if (o.s !== null) this.banded(v3(x0, y0, z0), X, w, h, o.s ?? sk, side, con);
      if (o.e !== null) this.banded(v3(x1, y0, z0), Y, d, h, o.e ?? sk, side, con);
      if (o.n !== null) this.banded(v3(x1, y1, z0), nX, w, h, o.n ?? sk, side, con);
      if (o.w !== null) this.banded(v3(x0, y1, z0), nY, d, h, o.w ?? sk, side, con);
      if (o.top !== null) this.quad(v3(x0, y0, z1), X, Y, w, d, o.top ?? sk, [true, true, true, true]);
      if (o.bottom) this.quad(v3(x0, y1, z0), X, nY, w, d, o.bottom, [true, true, true, true]);
      return this;
    });
  }
  private banded(o: V3, u: V3, w: number, h: number, sk: SkinLike, e: [boolean, boolean, boolean, boolean], contact: number): void {
    const s = skin(sk), Z = v3(0, 0, 1), ph = s.plinth && s.plinth.h < h ? s.plinth.h : 0;
    if (ph > 0) {
      this.quad(o, u, Z, w, ph, { ...s, mat: s.plinth!.mat, mat2: undefined, tint: s.plinth!.tint ?? s.tint }, [e[0], e[1], false, true], contact);
      this.quad(v3(o.x, o.y, o.z + ph), u, Z, w, h - ph, s, [e[0], e[1], false, e[3]], contact + ph);
    } else this.quad(o, u, Z, w, h, s, e, contact);
  }

  /** Floor slab: visible top, solid thickness below. */
  floor(x0: number, y0: number, x1: number, y1: number, z: number, sk: SkinLike, thick = 32, o: { ceiling?: SkinLike; sides?: boolean; kind?: string } = {}): this {
    return this.object(o.kind ?? 'floor', x0, y0, z - thick, x1, y1, z, skin(sk).mat, () => {
      this.boxB(x0, y0, z - thick, x1, y1, z, skin(sk).mat);
      const X = v3(1, 0, 0), Y = v3(0, 1, 0), s = skin(sk), e = !!o.sides;
      this.quad(v3(x0, y0, z), X, Y, x1 - x0, y1 - y0, s, [e, e, e, e]);
      if (o.ceiling) this.quad(v3(x0, y1, z - thick), X, v3(0, -1, 0), x1 - x0, y1 - y0, o.ceiling);
      if (o.sides) {
        this.quad(v3(x0, y0, z - thick), X, v3(0, 0, 1), x1 - x0, thick, s, [true, true, true, true]);
        this.quad(v3(x1, y0, z - thick), Y, v3(0, 0, 1), y1 - y0, thick, s, [true, true, true, true]);
        this.quad(v3(x1, y1, z - thick), v3(-1, 0, 0), v3(0, 0, 1), x1 - x0, thick, s, [true, true, true, true]);
        this.quad(v3(x0, y1, z - thick), v3(0, -1, 0), v3(0, 0, 1), y1 - y0, thick, s, [true, true, true, true]);
      }
      return this;
    });
  }

  /** Sloped floor. dir is the uphill direction. */
  ramp(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, dir: '+x' | '-x' | '+y' | '-y', sk: SkinLike, o: { sides?: boolean; base?: number } = {}): this {
    return this.object('ramp', x0, y0, Math.min(z0, z1), x1, y1, Math.max(z0, z1), skin(sk).mat, () => {
      const base = o.base ?? z0 - 32;
      const hz = (x: number, y: number): number => {
        const t = dir === '+x' ? (x - x0) / (x1 - x0) : dir === '-x' ? (x1 - x) / (x1 - x0) : dir === '+y' ? (y - y0) / (y1 - y0) : (y1 - y) / (y1 - y0);
        return z0 + (z1 - z0) * t;
      };
      const vs = [v3(x0, y0, base), v3(x1, y0, base), v3(x1, y1, base), v3(x0, y1, base),
        v3(x0, y0, hz(x0, y0)), v3(x1, y0, hz(x1, y0)), v3(x1, y1, hz(x1, y1)), v3(x0, y1, hz(x0, y1))];
      this.addBrush(brushFromPoly(vs, BOX_FACES, C.SOLID, material(skin(sk).mat).surface));
      this.poly([vs[4]!, vs[5]!, vs[6]!, vs[7]!], sk);
      if (o.sides) for (const f of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) this.poly(f.map((i) => vs[i]!), sk);
      return this;
    });
  }

  /**
   * Flight of real steps filling a rectangle. Bullets and grenades meet the true steps; players walk a
   * smooth clip ramp laid over them, so the camera never judders.
   */
  stairs(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, dir: '+x' | '-x' | '+y' | '-y', sk: SkinLike,
    o: { riser?: number; side?: SkinLike; nosing?: boolean; under?: number | null } = {}): this {
    return this.object('stairs', x0, y0, z0, x1, y1, z1, skin(sk).mat, () => {
      const alongX = dir[1] === 'x', run = alongX ? x1 - x0 : y1 - y0, rise = z1 - z0;
      if (rise <= 0) throw new Error(`stairs need z1 above z0 (${z0} -> ${z1})`);
      const n = Math.max(1, Math.round(rise / (o.riser ?? 8))), d = run / n, h = rise / n;
      const s = skin(sk), side = o.side ?? sk, bottom = o.under === null ? null : o.under ?? z0 - 16;
      const width = alongX ? y1 - y0 : x1 - x0;
      // unit vectors: f = uphill, r = to the right when walking up
      const f = dir === '+x' ? v3(1, 0, 0) : dir === '-x' ? v3(-1, 0, 0) : dir === '+y' ? v3(0, 1, 0) : v3(0, -1, 0);
      const r = v3(f.y, -f.x, 0), Z = v3(0, 0, 1);
      // corner at the bottom-left when walking up
      const c = v3(dir === '+x' ? x0 : dir === '-x' ? x1 : dir === '+y' ? x0 : x1, dir === '+x' ? y1 : dir === '-x' ? y0 : dir === '+y' ? y0 : y1, 0);
      const kit = this.detail((x0 + x1) / 2, (y0 + y1) / 2);
      for (let i = 0; i < n; i++) {
        const zt = z0 + h * (i + 1);
        const p = v3(c.x + f.x * d * i, c.y + f.y * d * i, 0);
        this.quad(v3(p.x, p.y, zt - h), r, Z, width, h, s, [false, false, false, true]);
        this.quad(v3(p.x, p.y, zt), r, f, width, d, s, [false, false, true, false]);
        const q = v3(p.x + f.x * d + r.x * width, p.y + f.y * d + r.y * width, 0);
        const zb = bottom ?? zt - h * 2;
        this.boxB(p.x, p.y, zb, q.x, q.y, zt, s.mat, C.DETAIL);
        for (const sgn of [0, 1]) {
          const e = v3(p.x + r.x * width * sgn, p.y + r.y * width * sgn, 0);
          if (sgn) this.quad(v3(e.x, e.y, zb), f, Z, d, zt - zb, side, [false, false, false, true]);
          else this.quad(v3(e.x + f.x * d, e.y + f.y * d, zb), v3(-f.x, -f.y, 0), Z, d, zt - zb, side, [false, false, false, true]);
        }
        // open stairs are seen from below too
        if (bottom === null) { this.quad(v3(p.x + f.x * d, p.y + f.y * d, zb), r, v3(-f.x, -f.y, 0), width, d, s); this.quad(v3(q.x, q.y, zb), v3(-r.x, -r.y, 0), Z, width, h, s); }
        if (o.nosing !== false) {
          kit.with({ mat: s.mat, tint: s.tint }, () => {
            const a = v3(p.x - f.x * 1.2, p.y - f.y * 1.2, 0), b = v3(p.x + r.x * width + f.x * 1.5, p.y + r.y * width + f.y * 1.5, 0);
            kit.box(a.x, a.y, zt - 2.2, b.x, b.y, zt + 0.15, 0.7);
          });
        }
      }
      // player ramp: starts one step early so the first riser is also smooth
      const lead = d;
      const a0 = v3(c.x - f.x * lead, c.y - f.y * lead, 0), a1 = v3(c.x + f.x * (run - d), c.y + f.y * (run - d), 0), a2 = v3(c.x + f.x * run, c.y + f.y * run, 0);
      const zb = (bottom ?? z0) - 8, w = v3(r.x * width, r.y * width, 0);
      const wedge = (p0: V3, zp: number, p1: V3, zq: number): void => {
        const vs = [v3(p0.x, p0.y, zb), v3(p1.x, p1.y, zb), v3(p1.x + w.x, p1.y + w.y, zb), v3(p0.x + w.x, p0.y + w.y, zb),
          v3(p0.x, p0.y, zp), v3(p1.x, p1.y, zq), v3(p1.x + w.x, p1.y + w.y, zq), v3(p0.x + w.x, p0.y + w.y, zp)];
        this.addBrush(brushFromPoly(vs, BOX_FACES, C.PLAYERCLIP, material(s.mat).surface));
      };
      wedge(a0, z0, a1, z1);
      wedge(a1, z1, a2, z1);
      return this;
    });
  }

  // ---------------------------------------------------------------- walls

  /**
   * Straight wall from a to b with real openings. The outside is on the right-hand side of a→b, so a
   * building outlined counter-clockwise shows its outer skin to the street.
   */
  wall(ax: number, ay: number, bx: number, by: number, z0: number, z1: number, o: WallOpts = {}): this {
    const L = Math.hypot(bx - ax, by - ay);
    const u = v3((bx - ax) / L, (by - ay) / L, 0), n = v3(u.y, -u.x, 0), un = v3(-u.x, -u.y, 0);
    const t = o.t ?? 16, outS = o.out === undefined ? 'sandstone' : o.out, inS = o.in === undefined ? outS : o.in;
    const mainMat = skin(outS ?? inS ?? 'sandstone').mat;
    const ops = (o.openings ?? []).map((q) => ({ ...q, u0: q.at - q.w / 2, u1: q.at + q.w / 2, v0: z0 + (q.sill ?? 0), v1: z0 + (q.sill ?? 0) + q.h }));
    const P = (s: number, d: number, z: number): V3 => v3(ax + u.x * s - n.x * d, ay + u.y * s - n.y * d, z);
    return this.object(o.kind ?? 'wall', Math.min(ax, bx), Math.min(ay, by), z0, Math.max(ax, bx), Math.max(ay, by), z1, mainMat, () => {
      const us = uniq([0, L, ...ops.flatMap((q) => [Math.max(0, q.u0), Math.min(L, q.u1)])]);
      const vs = uniq([z0, z1, ...ops.flatMap((q) => [Math.max(z0, q.v0), Math.min(z1, q.v1)])]);
      const open = (i: number, j: number): boolean => {
        if (i < 0 || j < 0 || i >= us.length - 1 || j >= vs.length - 1) return false;
        const x = (us[i]! + us[i + 1]!) / 2, y = (vs[j]! + vs[j + 1]!) / 2;
        return ops.some((q) => x > q.u0 && x < q.u1 && y > q.v0 && y < q.v1);
      };
      const nu = us.length - 1, nv = vs.length - 1;
      for (let i = 0; i < nu; i++) {
        let j = 0;
        while (j < nv) {
          if (open(i, j)) { j++; continue; }
          // brush: full run of solid cells
          let k = j; while (k + 1 < nv && !open(i, k + 1)) k++;
          if (o.solid !== false) this.prismB(P, us[i]!, us[i + 1]!, vs[j]!, vs[k + 1]!, t, mainMat, o.contents ?? C.SOLID);
          // faces: split where the neighbours change
          let a = j;
          while (a <= k) {
            const eA = !!o.endA || !!o.cornerA, eB = !!o.endB || !!o.cornerB;
            const lo = i === 0 ? eA : open(i - 1, a), hi = i === nu - 1 ? eB : open(i + 1, a);
            let b = a;
            while (b + 1 <= k && (i === 0 ? eA : open(i - 1, b + 1)) === lo && (i === nu - 1 ? eB : open(i + 1, b + 1)) === hi) b++;
            const w = us[i + 1]! - us[i]!, h = vs[b + 1]! - vs[a]!, zb = vs[a]!;
            const bottomOpen = a === j && j > 0, topOpen = b === k && (k < nv - 1 || o.top !== false);
            const con = zb - z0;
            if (outS) this.wallFace(P(us[i]!, 0, zb), u, w, h, outS, [lo, hi, bottomOpen, topOpen], con);
            if (inS) this.wallFace(P(us[i + 1]!, t, zb), un, w, h, inS, [hi, lo, bottomOpen, topOpen && k < nv - 1], con);
            a = b + 1;
          }
          j = k + 1;
        }
      }
      const js = o.jamb ?? outS ?? inS ?? 'sandstone';
      const top = skin(outS ?? inS ?? 'sandstone');
      if (o.top !== false) this.quad(P(0, 0, z1), u, v3(-n.x, -n.y, 0), L, t, top, [true, true, true, true]);
      if (o.bottom) this.quad(P(0, t, z0), u, n, L, t, top, [true, true, true, true]);
      if (o.endA) this.wallFace(P(0, t, z0), n, t, z1 - z0, outS ?? js, [true, true, false, true], 0);
      if (o.endB) this.wallFace(P(L, 0, z0), v3(-n.x, -n.y, 0), t, z1 - z0, outS ?? js, [true, true, false, true], 0);
      for (const q of ops) this.opening(q, P, u, n, t, outS, inS, js, mainMat, o.solid !== false, wallFrame(ax, ay, bx, by, 0), z0);
      return this;
    }, (Math.atan2(u.y, u.x) * 180) / Math.PI);
  }

  private wallFace(o: V3, u: V3, w: number, h: number, sk: SkinLike, e: [boolean, boolean, boolean, boolean], contact: number): void {
    const s = skin(sk), Z = v3(0, 0, 1), ph = (s.plinth?.h ?? 0) - contact;
    if (s.plinth && ph > 0.5) {
      const hh = Math.min(ph, h);
      this.quad(o, u, Z, w, hh, { ...s, mat: s.plinth.mat, mat2: undefined, tint: s.plinth.tint ?? s.tint }, [e[0], e[1], e[2], hh >= h ? e[3] : true], contact);
      if (hh < h) this.quad(v3(o.x, o.y, o.z + hh), u, Z, w, h - hh, s, [e[0], e[1], false, e[3]], contact + hh);
    } else this.quad(o, u, Z, w, h, s, e, contact);
  }

  private prismB(P: (s: number, d: number, z: number) => V3, s0: number, s1: number, z0: number, z1: number, t: number, mat: string, contents: number): Brush {
    const a = P(s0, 0, z0), b = P(s1, 0, z0), c = P(s1, t, z0), d = P(s0, t, z0);
    if (Math.abs(a.x - b.x) < 1e-6 || Math.abs(a.y - b.y) < 1e-6) {
      return this.boxB(Math.min(a.x, c.x), Math.min(a.y, c.y), z0, Math.max(a.x, c.x), Math.max(a.y, c.y), z1, mat, contents);
    }
    const vs = [a, b, c, d, v3(a.x, a.y, z1), v3(b.x, b.y, z1), v3(c.x, c.y, z1), v3(d.x, d.y, z1)];
    return this.addBrush(brushFromPoly(vs, BOX_FACES, contents, material(mat).surface));
  }

  private opening(q: Opening & { u0: number; u1: number; v0: number; v1: number }, P: (s: number, d: number, z: number) => V3, u: V3, n: V3, t: number,
    outS: SkinLike | null, inS: SkinLike | null, js: SkinLike, mat: string, solid: boolean, frame: Mat, z0: number): void {
    const Z = v3(0, 0, 1), un = v3(-u.x, -u.y, 0), nin = v3(-n.x, -n.y, 0), w = q.w;
    const deep = q.fill ? Math.min(t, q.depth ?? Math.min(10, t)) : t, through = !q.fill || q.fill === 'glass', far = through ? t : deep;
    const rise = q.arch ? q.rise ?? (q.arch === 'low' ? w * 0.18 : q.arch === 'pointed' ? w * 0.62 : w * 0.5) : 0;
    const vs = q.v1 - rise;
    const jamb: Skin = { ...skin(js), plinth: undefined };
    // reveals
    if (!q.bare) {
      this.quad(P(q.u0, 0, q.v0), nin, Z, far, vs - q.v0, jamb, [true, through, false, false], q.v0 - z0);
      this.quad(P(q.u1, far, q.v0), n, Z, far, vs - q.v0, jamb, [through, true, false, false], q.v0 - z0);
      if ((q.sill ?? 0) > 0) this.quad(P(q.u0, 0, q.v0), u, nin, w, far, jamb, [false, false, true, through]);
      if (!q.arch) this.quad(P(q.u0, far, q.v1), u, n, w, far, jamb, [false, false, through, true]);
    }
    if (q.arch) {
      const N = archParts(w);
      const pt = (i: number): [number, number] => { const x = -1 + (2 * i) / N; return [q.at + (x * w) / 2, vs + rise * archProfile(q.arch, x)]; };
      for (let i = 0; i < N; i++) {
        const [xa, za] = pt(i), [xb, zb] = pt(i + 1);
        const top = q.v1;
        const e = (d0: number, d1: number, d2: number, d3: number): number[] => [FAR, FAR, d0, FAR, FAR, FAR, d1, FAR, FAR, FAR, d2, FAR, FAR, FAR, d3, FAR];
        const pts = [P(xa, 0, za), P(xb, 0, zb), P(xb, 0, top), P(xa, 0, top)];
        const flat = top - za < 0.02 && top - zb < 0.02;
        if (!flat) {
          const keep = (arr: V3[], ed: number[]): [V3[], number[]] => {
            // drop the zero-length side at the crown
            const v: V3[] = [], ee: number[] = [];
            arr.forEach((p, k) => { const prev = arr[(k + arr.length - 1) % arr.length]!; if (Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z) > 0.02) { v.push(p); ee.push(...ed.slice(k * 4, k * 4 + 4)); } });
            return [v, ee];
          };
          if (outS) { const [v, ed] = keep(pts, e(0, 0, top - zb, top - za)); if (v.length > 2) this.archFace(v, n, u, outS, ed); }
          if (inS && through) { const [v, ed] = keep([P(xb, t, zb), P(xa, t, za), P(xa, t, top), P(xb, t, top)], e(0, 0, top - za, top - zb)); if (v.length > 2) this.archFace(v, nin, un, inS, ed); }
          if (solid && w > 44) {
            const vsb = [P(xa, 0, za), P(xb, 0, zb), P(xb, t, zb), P(xa, t, za), P(xa, 0, top + 0.5), P(xb, 0, top + 0.5), P(xb, t, top + 0.5), P(xa, t, top + 0.5)];
            this.addBrush(brushFromPoly(vsb, BOX_FACES, C.SOLID, material(mat).surface));
          }
        }
        if (q.bare) continue;
        // soffit
        const s0 = P(xa, 0, za), s1 = P(xa, far, za), s2 = P(xb, far, zb), s3 = P(xb, 0, zb);
        const f = this.poly([s0, s1, s2, s3], jamb, [0, FAR, FAR, FAR, far, FAR, FAR, FAR, far, FAR, FAR, FAR, 0, FAR, FAR, FAR]);
        // consistent axes so curved soffits texture without breaks
        f.edge = Array(16).fill(FAR);
      }
      if (solid && w <= 44 && q.fill === undefined) this.prismB(P, q.u0, q.u1, vs + rise * 0.6, q.v1, t, mat, C.DETAIL);
    }
    if (q.fill) this.recesses.push(...recesses(q.fill, !q.open, { o: P(q.u0, 0, q.v0), u, n, w, h: q.v1 - q.v0, depth: deep, arch: q.arch, rise, side: jamb.mat }));
    if (q.fill || q.frame || q.extra) {
      const mid = P(q.at, 0, 0);
      OPENING_DECOR.fn?.(this, this.detail(mid.x, mid.y), frame, q, { v0: q.v0, v1: q.v1, spring: vs, rise, deep, t, z0 });
    }
    if (q.fill && solid) {
      // the closure itself is solid, unless it is glass that can break or bars that bullets pass
      const thin = q.fill === 'glass' ? C.GLASS : q.fill === 'grille' ? C.GRATE : C.SOLID;
      const back = q.fill === 'glass' || q.fill === 'grille' ? Math.min(t, deep + 2) : t;
      const br = this.prismB(P, q.u0, q.u1, q.v0, q.v1, back, q.fill === 'glass' ? 'darkglass' : q.fill.includes('door') || q.fill === 'shutter' ? 'wood' : mat, thin);
      if (q.fill === 'glass') {
        const d = deep;
        this.glass.push({ corners: [P(q.u0, d, q.v0), P(q.u1, d, q.v0), P(q.u1, d, q.v1), P(q.u0, d, q.v1)], n, brush: br.id, tint: [0.86, 0.93, 0.95], breakable: true });
      }
    }
  }
  private archFace(p: V3[], n: V3, u: V3, sk: SkinLike, edge: number[]): void {
    this.pushFace(p, n, u, v3(0, 0, 1), edge, Array(p.length).fill(FAR), { ...skin(sk), plinth: undefined });
  }

  // ---------------------------------------------------------------- entities

  prop(type: string, x: number, y: number, z: number, yaw = 0, o: { scale?: number; tint?: RGB; variant?: number; pitch?: number; roll?: number; solid?: boolean } = {}): this {
    const def = PROPS[type];
    if (!def) throw new Error(`Unknown prop "${type}"`);
    const sc = o.scale ?? 1, variant = o.variant ?? this.rng.int(0, 7);
    const r = def.size ?? [32, 32, 32];
    return this.object(`prop.${type}`, x - r[0] * sc / 2, y - r[1] * sc / 2, z, x + r[0] * sc / 2, y + r[1] * sc / 2, z + r[2] * sc, def.mat, () => {
      this.props.push({ type, pos: v3(x, y, z), yaw, pitch: o.pitch ?? 0, roll: o.roll ?? 0, scale: sc, tint: o.tint ?? [1, 1, 1], variant, object: this.cur });
      this.objects[this.cur]!.lod = 2;
      if (o.solid !== false && !o.pitch && !o.roll) {
        const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
        for (const b of def.solids?.(variant) ?? []) {
          const m = b.mat ?? def.mat, k = b.contents ?? C.SOLID;
          const px = x + (b.x * c - b.y * s) * sc, py = y + (b.x * s + b.y * c) * sc;
          if (b.r !== undefined) this.cylB(px, py, z + b.z0 * sc, z + b.z1 * sc, b.r * sc, m, k);
          else this.obox(px, py, z + b.z0 * sc, b.w! * sc, b.d! * sc, z + b.z1 * sc, yaw + (b.yaw ?? 0), m, k);
        }
      }
      for (const l of def.lights?.(variant) ?? []) {
        const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
        this.lights.push({ ...l, pos: v3(x + (l.pos.x * c - l.pos.y * s) * sc, y + (l.pos.x * s + l.pos.y * c) * sc, z + l.pos.z * sc) });
      }
      if (def.pool) { const q = def.pool, w = q.r * sc; this.water(x - w, y - w, x + w, y + w, z + q.z * sc, q.depth * sc, q.tints?.[variant % q.tints.length] ?? q.tint, [0.05, 0.03], true); for (const [r, up, low] of q.falls) this.springs.push({ p: v3(x, y, z + up * sc), r: r * sc, low: z + low * sc }); }
      return this;
    }, yaw);
  }
  cylB(x: number, y: number, z0: number, z1: number, r: number, mat: string, contents: number = C.SOLID, seg = 10): Brush {
    const lo: V3[] = [], hi: V3[] = [];
    for (let i = 0; i < seg; i++) { const a = ((i + 0.5) / seg) * Math.PI * 2; lo.push(v3(x + r * Math.cos(a), y + r * Math.sin(a), z0)); hi.push(v3(x + r * Math.cos(a), y + r * Math.sin(a), z1)); }
    const faces = [lo.map((_, i) => seg - 1 - i), hi.map((_, i) => seg + i)];
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; faces.push([i, j, seg + j, seg + i]); }
    return this.addBrush(brushFromPoly([...lo, ...hi], faces, contents, material(mat).surface));
  }
  light(x: number, y: number, z: number, color: RGB, power: number, radius = 500, o: { dir?: V3; cone?: number; flicker?: number } = {}): this {
    this.lights.push({ pos: v3(x, y, z), color, power, radius, ...o }); return this;
  }
  water(x0: number, y0: number, x1: number, y1: number, z: number, depth: number, tint: RGB = [0.16, 0.3, 0.3], flow: [number, number] = [0.3, 0.1], round = false): this {
    return this.object('water', x0, y0, z - depth, x1, y1, z, 'marble', () => {
      this.waters.push({ x0, y0, x1, y1, z, depth, flow, tint, ...(round ? { round } : {}) });
      if (round) this.cylB((x0 + x1) / 2, (y0 + y1) / 2, z - depth, z, (x1 - x0) / 2, 'marble', C.WATER, 16); else this.boxB(x0, y0, z - depth, x1, y1, z, 'marble', C.WATER);
      return this;
    });
  }
  decal(kind: string, x: number, y: number, z: number, n: V3, w: number, h: number, o: { tint?: RGB; alpha?: number; up?: V3 } = {}): this {
    this.decals.push({ kind, pos: v3(x, y, z), n, up: o.up ?? (Math.abs(n.z) > 0.9 ? v3(0, 1, 0) : v3(0, 0, 1)), w, h, tint: o.tint ?? [1, 1, 1], alpha: o.alpha ?? 1 });
    return this;
  }
  ladder(x: number, y: number, z0: number, z1: number, facing: '+x' | '-x' | '+y' | '-y'): this {
    return this.object('ladder', x - 12, y - 12, z0, x + 12, y + 12, z1, 'steel', () => {
      const f = facing === '+x' ? [1, 0] : facing === '-x' ? [-1, 0] : facing === '+y' ? [0, 1] : [0, -1];
      const hw = f[0] !== 0 ? 4 : 14, hd = f[0] !== 0 ? 14 : 4;
      this.boxB(x - hw, y - hd, z0, x + hw, y + hd, z1, 'steel', C.LADDER);
      const yaw = f[0] === 1 ? -90 : f[0] === -1 ? 90 : f[1] === 1 ? 0 : 180;
      const k = this.detail(x, y);
      k.push(matMul(matTranslate(x, y, z0), matRotate('z', yaw)), () => k.with({ mat: 'steel', tint: [0.55, 0.52, 0.48] }, () => {
        for (const s of [-1, 1]) k.box(s * 11 - 1.2, -3, 0, s * 11 + 1.2, -0.6, z1 - z0 + 10, 0.4);
        for (let z = 10; z < z1 - z0 + 6; z += 12) k.rot('y', 90, () => k.at(-z, -1.8, 0, () => k.cyl(0.8, -11, 11, 8)));
        for (let z = 24; z < z1 - z0; z += 72) for (const s of [-1, 1]) k.box(s * 11 - 0.8, -10, z, s * 11 + 0.8, -2, z + 1.6);
      }));
      return this;
    });
  }
  spawnGrid(team: TeamId, x: number, y: number, z: number, yaw: number, cols: number, rows: number, gap = 64): this {
    const a = (yaw * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const lx = -r * gap, ly = (i - (cols - 1) / 2) * gap;
      this.spawns.push({ team, pos: v3(x + lx * c - ly * s, y + lx * s + ly * c, z), yaw });
    }
    return this;
  }
  site(id: 'A' | 'B', x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this { this.sites.push({ id, x0, y0, z0, x1, y1, z1 }); return this; }
  buyZone(team: TeamId, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this { this.buyZones.push({ team, x0, y0, z0, x1, y1, z1 }); return this; }
  callout(kk: string, ru: string, en: string, x0: number, y0: number, x1: number, y1: number, z0 = -400, z1 = 900): this {
    this.callouts.push({ name: { kk, ru, en }, x0, y0, z0, x1, y1, z1 }); return this;
  }
  emitter(sound: string, x: number, y: number, z: number, radius: number, gain = 1): this { this.emitters.push({ sound, pos: v3(x, y, z), radius, gain }); return this; }
  reverb(kind: ReverbZone['kind'], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): this { this.reverbs.push({ kind, x0, y0, z0, x1, y1, z1 }); return this; }

  finish(): MapData {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const b of this.brushes) {
      x0 = Math.min(x0, b.mins.x); y0 = Math.min(y0, b.mins.y); z0 = Math.min(z0, b.mins.z);
      x1 = Math.max(x1, b.maxs.x); y1 = Math.max(y1, b.maxs.y); z1 = Math.max(z1, b.maxs.z);
    }
    return {
      meta: this.meta, faces: this.faces, details: [...this.kits].map(([key, kit]) => ({ key, kit })), brushes: this.brushes, props: this.props,
      lights: this.lights, glass: this.glass, waters: this.waters, springs: this.springs, decals: this.decals, emitters: this.emitters, reverbs: this.reverbs,
      spawns: this.spawns, sites: this.sites, buyZones: this.buyZones, callouts: this.callouts, objects: this.objects, recesses: this.recesses, bounds: { x0, y0, z0, x1, y1, z1 },
    };
  }
}

/** Filled in by kit.ts, which draws window frames, doors, shutters and portals. */
export const OPENING_DECOR: {
  fn: ((b: MapBuilder, k: MeshKit, frame: Mat, q: Opening, g: { v0: number; v1: number; spring: number; rise: number; deep: number; t: number; z0: number }) => void) | null;
} = { fn: null };

const r2 = (x: number): number => Math.round(x * 100) / 100;
export type { Paint, RGB };
