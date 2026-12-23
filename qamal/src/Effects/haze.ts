/** What the picture needs to know of a cloud: how thick each cell is, and how much sun comes to it. Two bytes a cell. */
import { LOB } from '../Config/index.ts';
import type { Cloud } from '../Game/smoke.ts';
import { v3, type V3 } from '../Physics/vec.ts';

/** Steps towards the sun, each half a cell long, and how much of the light smoke takes on the way. */
const STEPS = 12, TAKES = 0.42;

/** `sun`: the direction to it. `open`: nothing solid stands between a place and the sun. */
export function hazeOf(c: Cloud, sun: V3, open: (p: V3) => boolean): Uint8Array {
  const { nx, ny, nz, full, org } = c, o = new Uint8Array(nx * ny * nz * 2), S = LOB.cell, at = (x: number, y: number, z: number): number => { const i = Math.round(x), j = Math.round(y), k = Math.round(z); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : full[i + (j + k * ny) * nx]!; };
  // cells beside smoke count as well, because the picture goes smoothly from one to the next
  const near = (i: number, j: number, k: number): boolean => { for (let c1 = -1; c1 < 2; c1++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (at(i + a, j + b, k + c1) > 0) return true; return false; };
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
    if (!near(i, j, k) || !open(v3(org.x + i * S, org.y + j * S, org.z + k * S))) continue; let way = 0; for (let s = 1; s <= STEPS; s++) way += at(i + (sun.x * s) / 2, j + (sun.y * s) / 2, k + (sun.z * s) / 2);
    o[n * 2 + 1] = Math.round(255 * Math.exp((-way * S * LOB.murk * TAKES) / 2));
  }
  thicken(c, o); return o;
}
/** Writes how thick the smoke is now. */
export function thicken(c: Cloud, o: Uint8Array): void { const { now } = c; for (let i = 0; i < now.length; i++) o[i * 2] = Math.round(now[i]! * 255); }
