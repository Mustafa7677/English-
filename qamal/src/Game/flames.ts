/** Fire on the floor: it spreads from where a bottle has burst, round corners, up a step and down from a ledge, and dies where smoke lies on it. */
import { LOB } from '../Config/index.ts';
import { C } from '../Physics/surfaces.ts';
import { clamp, set, smooth, v3, type V3 } from '../Physics/vec.ts';
import { emptyTrace, type CollisionWorld } from '../Physics/world.ts';
import type { GrenadeDef, WeaponDef } from '../Weapons/defs.ts';
import type { Fighter } from './fighter.ts';

const S = LOB.flame, SHUT = C.SOLID | C.DETAIL | C.GLASS, T = emptyTrace(), A = v3(), B = v3(), SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** So high over the floor it creeps along; it climbs a step of this height, and falls down from this one. */
const LOW = 20, STEP = 20, FALL = 200;
/** Seconds in which a flame has grown up once the fire has come to it. */
const RISE = 0.3;
/** The same small unevenness on every page, 0..1. */
const lump = (x: number, y: number): number => { let h = Math.imul(x + 71, 0x9e3779b1) ^ Math.imul(y + 131, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 0xffffffff; };

/** One tongue of it: where, and when the fire comes there, 0..1 of the growth. */
export interface Flame { p: V3; when: number; /** Smoke has put it out. */ out: boolean }

export class Blaze {
  readonly pos: V3; readonly def: GrenadeDef; readonly cells: Flame[] = []; /** Seconds since it has broken out. */ t = 0; /** Who has thrown it, and what. */ by: Fighter | null = null; w: WeaponDef | null = null; private wet = false;

  constructor(w: CollisionWorld, p: V3, def: GrenadeDef) {
    this.pos = { ...p }; this.def = def; const most = Math.round((Math.PI * def.radius ** 2) / S ** 2), reach = def.radius * 1.5, floor = (x: number, y: number, z: number, down: number): V3 | null => { const t = w.ray(set(A, x, y, z + LOW), set(B, x, y, z - down), SHUT | C.WATER, T); if (!t.hit || t.startSolid || t.normal.z < 0.6) return null; if (t.contents & C.WATER) { this.wet = true; return null; } return v3(t.end.x, t.end.y, t.end.z); };
    const first = floor(p.x, p.y, p.z, 30); if (!first) return; const seen = new Set<string>(['0 0']), rim: { i: number; j: number; p: V3; d: number }[] = [{ i: 0, j: 0, p: first, d: 0 }];
    while (rim.length && this.cells.length < most) {
      let k = 0; for (let i = 1; i < rim.length; i++) if (rim[i]!.d < rim[k]!.d) k = i; const c = rim.splice(k, 1)[0]!; this.cells.push({ p: c.p, when: c.d, out: false });
      for (const [a, b] of SIDES) { const i = c.i + a, j = c.j + b, key = `${i} ${j}`; if (seen.has(key)) continue; const x = p.x + i * S, y = p.y + j * S, line = Math.hypot(i, j) * S; if (line > reach) continue; const t = w.ray(set(A, c.p.x, c.p.y, c.p.z + LOW), set(B, x, y, c.p.z + LOW), SHUT, T); if (t.hit || t.startSolid) continue; const q = floor(x, y, c.p.z, FALL); if (!q || q.z - c.p.z > STEP) continue; seen.add(key); rim.push({ i, j, p: q, d: Math.max(c.d + S * 0.72, line) * (0.88 + 0.24 * lump(i, j)) + Math.max(0, c.p.z - q.z) * 0.4 }); }
    }
    const far = Math.max(1, ...this.cells.map((c) => c.when)); for (const c of this.cells) c.when /= far;
  }
  get over(): boolean { return this.wet || !this.cells.length || this.t >= this.def.duration + this.def.fade || this.cells.every((c) => c.out); }
  /** `smoke`: how thick it is at a place. Once it lies on the heart of the fire, all of it dies. */
  step(dt: number, smoke?: (p: V3) => number): void { this.t += dt; if (smoke) for (const c of this.cells) if (!c.out && smoke(set(A, c.p.x, c.p.y, c.p.z + 30)) > LOB.douse) c.out = true; if (this.cells[0]?.out) for (const c of this.cells) c.out = true; }
  /** Runs ahead, for a page that hears of it late. */
  ahead(sec: number): this { this.t = Math.max(0, this.t + sec); return this; }
  /** How high a flame stands now, 0..1. */
  tall(c: Flame): number { return c.out ? 0 : smooth((this.t - c.when * this.def.grow) / RISE) * (1 - smooth((this.t - this.def.duration) / this.def.fade)); }
  /** How much of it burns now, 0..1. */
  get heat(): number { let n = 0; for (const c of this.cells) n += this.tall(c); return this.cells.length ? n / this.cells.length : 0; }
  /** How strongly it burns whoever has their feet there, 0..1. */
  at(feet: V3, wide = LOB.lick): number { let k = 0; for (const c of this.cells) { if (c.out || Math.abs(c.p.x - feet.x) > wide || Math.abs(c.p.y - feet.y) > wide || feet.z < c.p.z - 24 || feet.z > c.p.z + 50) continue; k = Math.max(k, this.tall(c)); } return k; }
  /** Is somebody who goes there on a way through it, or will be soon? */
  near(p: V3, wide: number): boolean { return !this.over && this.t < this.def.duration && Math.hypot(p.x - this.pos.x, p.y - this.pos.y) < this.def.radius * 1.6 + wide && this.cells.some((c) => !c.out && Math.hypot(c.p.x - p.x, c.p.y - p.y) < wide + S / 2 && Math.abs(c.p.z - p.z) < 60); }
}
/** Health that somebody loses in one beat of the fire. */
export const singe = (w: WeaponDef, k: number): number => Math.round(w.damage * LOB.beat * clamp(k * 1.4, 0, 1));
