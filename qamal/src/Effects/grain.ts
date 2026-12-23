/** A small block of unevenness for smoke that fits to itself on every side. Two bytes a place: how much is eaten away there, and how much sun its bulges catch. */
import type { V3 } from '../Physics/vec.ts';

const lattice = (x: number, y: number, z: number, n: number, seed: number): number => { let h = Math.imul((x % n) + 1 + seed * 131, 0x9e3779b1) ^ Math.imul((y % n) + 7, 0x85ebca6b) ^ Math.imul((z % n) + 13, 0xc2b2ae35); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 0xffffffff; };
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10), mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Soft noise with `n` knots along each side of the block; x, y, z 0..1. */
function soft(x: number, y: number, z: number, n: number, seed: number): number {
  const a = x * n, b = y * n, c = z * n, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c), u = ease(a - i), v = ease(b - j), w = ease(c - k), at = (p: number, q: number, r: number): number => lattice(i + p, j + q, k + r, n, seed);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
/** `n` places along each side; `sun`: the direction to it. */
export function grain3D(n: number, sun: V3): Uint8Array {
  const a = new Float32Array(n ** 3); let lo = Infinity, hi = -Infinity; for (let k = 0, i = 0; k < n; k++) for (let j = 0; j < n; j++) for (let h = 0; h < n; h++, i++) { const x = h / n, y = j / n, z = k / n, v = 0.55 * soft(x, y, z, 4, 1) + 0.29 * soft(x, y, z, 8, 2) + 0.16 * soft(x, y, z, 16, 3); a[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const o = new Uint8Array(a.length * 2), wrap = (v: number): number => ((v % n) + n) % n, at = (x: number, y: number, z: number): number => a[wrap(Math.round(x)) + (wrap(Math.round(y)) + wrap(Math.round(z)) * n) * n]!, D = n / 12;
  for (let k = 0, i = 0; k < n; k++) for (let j = 0; j < n; j++) for (let h = 0; h < n; h++, i++) { const v = (a[i]! - lo) / (hi - lo), s = (at(h + sun.x * D, j + sun.y * D, k + sun.z * D) - lo) / (hi - lo); o[i * 2] = Math.round(v * 255); o[i * 2 + 1] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + (s - v) * 1.4))); }
  return o;
}
