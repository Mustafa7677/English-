/** Smoke that fills the air between walls, cell by cell: where it comes first, how thick it is, where bullets and blasts have parted it. */
import { LOB } from '../Config/index.ts';
import { C } from '../Physics/surfaces.ts';
import { set, smooth, v3, type V3 } from '../Physics/vec.ts';
import { emptyTrace, type CollisionWorld } from '../Physics/world.ts';
import type { GrenadeDef } from '../Weapons/defs.ts';

const S = LOB.cell, SHUT = C.SOLID | C.DETAIL | C.GLASS, T = emptyTrace(), A = v3(), B = v3();
/** Seconds in which a cell fills once the smoke has come to it; share of the way to the rim after which it gets thinner. */
const RISE = 0.35, THIN = 0.72;
const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
/** The same small unevenness on every page, -1..1. */
const lump = (x: number, y: number, z: number): number => { let h = Math.imul(x + 71, 0x9e3779b1) ^ Math.imul(y + 131, 0x85ebca6b) ^ Math.imul(z + 257, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13; return ((h >>> 0) / 0xffffffff) * 2 - 1; };

export class Cloud {
  readonly pos: V3; readonly def: GrenadeDef; /** Seconds since it burst. */ t = 0; /** Grows whenever the thickness has changed. */ revision = 0;
  /** Number of cells along each axis, the outermost always empty, and the middle of the first one. */ readonly nx: number; readonly ny: number; readonly nz: number; readonly org: V3;
  /** How thick each cell becomes, and when smoke comes there, 0..1 of the growth. */ readonly full: Float32Array; readonly when: Float32Array; /** How thick it is now, 0..1. */ readonly now: Float32Array;
  /** Seconds until a parted cell is whole again. */ private gap: Float32Array; private parted = 0; private stale = true;

  constructor(w: CollisionWorld, p: V3, def: GrenadeDef) {
    this.pos = { ...p }; this.def = def; const reach = def.radius * LOB.reach, R = Math.ceil(reach / S) + 1, H = Math.ceil(reach / LOB.flat / S) + 1, X = 2 * R + 1, Z = 2 * H + 1, all = X * X * Z, most = Math.round((LOB.volume * def.radius ** 3) / S ** 3);
    const from = w.ray(p, set(B, p.x, p.y, p.z - LOB.size + S / 2 - 2), SHUT, T).end, o = v3(from.x, from.y, from.z), cost = new Float32Array(all).fill(Infinity), base = new Int32Array(all).fill(-1), taken: number[] = [], done = new Uint8Array(all), start = H * X * X + R * X + R;
    const at = (i: number, q: V3): V3 => set(q, o.x + ((i % X) - R) * S, o.y + ((Math.floor(i / X) % X) - R) * S, o.z + (Math.floor(i / (X * X)) - H) * S), free = (i: number, j: number): boolean => { const t = w.ray(at(i, A), at(j, B), SHUT, T); return !t.hit && !t.startSolid; };
    const far = (i: number, j: number): number => { at(i, A); at(j, B); return Math.hypot(A.x - B.x, A.y - B.y, (A.z - B.z) * LOB.flat); }, order = (i: number): number => cost[i]! * (1 + 0.09 * lump(i % X, Math.floor(i / X) % X, Math.floor(i / (X * X))));
    // the nearest cells come first; the way to a cell is straight wherever nothing stands between, else it goes round the corner
    const heap = new Heap(); cost[start] = 0; base[start] = start; heap.push(start, 0); let rim = 0, shut = true;
    while (heap.size) {
      const i = heap.pop(); if (done[i]) continue; if (taken.length >= most) { rim = Math.max(rim, order(i)); shut = false; break; } done[i] = 1; taken.push(i); rim = Math.max(rim, order(i)); const x = i % X, y = Math.floor(i / X) % X, z = Math.floor(i / (X * X));
      for (const [a, b, c] of SIDES) {
        if (x + a < 1 || x + a > X - 2 || y + b < 1 || y + b > X - 2 || z + c < 1 || z + c > Z - 2) continue; const j = i + a + b * X + c * X * X; if (done[j] || cost[j]! < Infinity) continue; const k = base[i]!; let d: number, via: number;
        if (free(k, j)) { d = cost[k]! + far(k, j); via = k; } else if (free(i, j)) { d = cost[i]! + far(i, j); via = i; } else continue; if (d > reach) continue; cost[j] = d; base[j] = via; heap.push(j, order(j));
      }
    }
    // only the part of the grid that is used is kept, with an empty cell around it
    let x0 = X, x1 = 0, y0 = X, y1 = 0, z0 = Z, z1 = 0; for (const i of taken) { const x = i % X, y = Math.floor(i / X) % X, z = Math.floor(i / (X * X)); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    x0--; y0--; z0 -= 2; this.nx = x1 - x0 + 2; this.ny = y1 - y0 + 2; this.nz = z1 - z0 + 2; this.org = v3(o.x + (x0 - R) * S, o.y + (y0 - R) * S, o.z + (z0 - H) * S); const n = this.nx * this.ny * this.nz; this.full = new Float32Array(n); this.when = new Float32Array(n); this.now = new Float32Array(n); this.gap = new Float32Array(n);
    for (const i of taken) {
      const k = (i % X) - x0 + ((Math.floor(i / X) % X) - y0) * this.nx + (Math.floor(i / (X * X)) - z0) * this.nx * this.ny, e = rim > 0 ? order(i) / rim : 0; this.full[k] = shut ? 1 : 1 - smooth((e - THIN) / (1 - THIN)); this.when[k] = Math.max(0, e);
      // the ground under it counts as filled, otherwise the smoke would be thin at the feet
      const u = i - X * X; if (u >= 0 && !done[u] && !free(i, u)) { const g = k - this.nx * this.ny; this.full[g] = this.full[k]!; this.when[g] = this.when[k]!; }
    }
  }
  get over(): boolean { return this.t >= this.def.duration + this.def.fade; }

  step(dt: number): void {
    const { def, now, full, when, gap } = this, was = this.t; this.t += dt; if (!this.stale && !this.parted && was > def.grow + RISE && this.t < def.duration) return;
    const gone = 1 - smooth((this.t - def.duration) / def.fade); this.stale = this.parted > 0; this.parted = Math.max(0, this.parted - dt); this.revision++;
    for (let i = 0; i < now.length; i++) { const f = full[i]!; if (!f) continue; const g = gap[i]!; let v = f * smooth((this.t - when[i]! * def.grow) / RISE) * gone; if (g > 0) { v *= 1 - smooth(g / LOB.close); gap[i] = Math.max(0, g - dt); } now[i] = v; }
  }
  /** Runs ahead, for a page that hears of it late. */
  ahead(sec: number): this { this.t = Math.max(0, this.t + sec); this.stale = true; this.step(0); return this; }

  /** Thickness at a place, 0..1. */
  at(x: number, y: number, z: number): number {
    const { nx, ny, nz, now } = this, gx = (x - this.org.x) / S, gy = (y - this.org.y) / S, gz = (z - this.org.z) / S, i = Math.floor(gx), j = Math.floor(gy), k = Math.floor(gz); if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 0;
    const u = gx - i, v = gy - j, w = gz - k, q = i + (j + k * ny) * nx, r = q + nx, s = q + nx * ny, t = s + nx; return ((now[q]! * (1 - u) + now[q + 1]! * u) * (1 - v) + (now[r]! * (1 - u) + now[r + 1]! * u) * v) * (1 - w) + ((now[s]! * (1 - u) + now[s + 1]! * u) * (1 - v) + (now[t]! * (1 - u) + now[t + 1]! * u) * v) * w;
  }
  /** The part of the way from a to b that is within the box of this cloud, or null. */
  private within(a: V3, b: V3): [number, number] | null {
    let t0 = 0, t1 = 1; for (const [k, n] of [['x', this.nx], ['y', this.ny], ['z', this.nz]] as const) { const lo = this.org[k], hi = lo + (n - 1) * S, p = a[k], d = b[k] - p; if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return null; continue; } const m = (lo - p) / d, l = (hi - p) / d; t0 = Math.max(t0, Math.min(m, l)); t1 = Math.min(t1, Math.max(m, l)); if (t0 >= t1) return null; } return [t0, t1];
  }
  /** How much smoke is between two points: 1 leaves a third of the light. */
  murk(a: V3, b: V3): number {
    const w = this.within(a, b); if (!w) return 0; const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * (w[1] - w[0]), n = Math.max(1, Math.ceil(l / 12)); let sum = 0;
    for (let i = 0; i < n; i++) { const t = w[0] + ((w[1] - w[0]) * (i + 0.5)) / n; sum += this.at(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); } return (sum / n) * l * LOB.murk;
  }

  /** A bullet goes through and drags the smoke along. */
  pierce(a: V3, b: V3): void {
    if (!this.within(a, b)) return; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz;
    this.part((x, y, z) => { const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / l2)), d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t) / LOB.bullet; return d < 1 ? (g) => Math.max(g, Math.min(LOB.bulletGap, g + 0.45)) : null; });
  }
  /** A blast of this radius blows it away for some time. */
  blow(p: V3, radius: number): void { const r = radius * LOB.blast; this.part((x, y, z) => { const d = Math.hypot(x - p.x, y - p.y, z - p.z) / r; return d < 1 ? (g) => Math.max(g, LOB.blastGap * (1 - d * d)) : null; }); }
  private part(f: (x: number, y: number, z: number) => ((g: number) => number) | null): void {
    const { nx, ny, nz, org, full, gap } = this; for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let h = 0; h < nx; h++, i++) { if (!full[i]) continue; const g = f(org.x + h * S, org.y + j * S, org.z + k * S); if (g) this.parted = Math.max(this.parted, (gap[i] = g(gap[i]!))); }
  }
}

/** What comes next: numbers with the smallest key first. */
class Heap {
  private id: number[] = []; private key: number[] = [];
  get size(): number { return this.id.length; }
  push(id: number, key: number): void { let i = this.id.length; this.id.push(id); this.key.push(key); while (i > 0) { const p = (i - 1) >> 1; if (this.key[p]! <= key) break; this.id[i] = this.id[p]!; this.key[i] = this.key[p]!; i = p; } this.id[i] = id; this.key[i] = key; }
  pop(): number {
    const top = this.id[0]!, id = this.id.pop()!, key = this.key.pop()!, n = this.id.length; if (!n) return top; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.key[c + 1]! < this.key[c]!) c++; if (this.key[c]! >= key) break; this.id[i] = this.id[c]!; this.key[i] = this.key[c]!; i = c; } this.id[i] = id; this.key[i] = key; return top;
  }
}
