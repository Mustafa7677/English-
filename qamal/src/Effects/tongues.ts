/** The flames of fires as plain numbers: where each tongue stands, how high and wide it is. Rendering/fireView.ts draws them. */
import { LOB } from '../Config/index.ts';
import type { Blaze } from '../Game/flames.ts';
import { v3, type V3 } from '../Physics/vec.ts';

/** The same small unevenness for the same tongue in every picture, 0..1. */
const odd = (i: number, k: number): number => { let h = Math.imul(i + 17, 0x9e3779b1) ^ Math.imul(k + 5, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 0xffffffff; };
/** Height of a tongue in the middle of the fire and at its rim, HU; its width as a share of that of its spot. */
const HIGH = [66, 36] as const, WIDE = [0.95, 1.6] as const;

export class Tongues {
  readonly max: number; /** Per tongue: foot and half its width | height, seed, strength 0..1, turn of the noise. */ readonly a: Float32Array; readonly b: Float32Array;
  constructor(max: number) { this.max = max; this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); }
  /** Fills the buffers for the graphics card with so many tongues for every burning spot, and returns their number. */
  write(fires: readonly Blaze[], each: number): number {
    const { a, b, max } = this, S = LOB.flame; let n = 0;
    for (const f of fires) for (let i = 0; i < f.cells.length; i++) {
      const c = f.cells[i]!, k = f.tall(c); if (k < 0.04) continue;
      for (let j = 0; j < each && n < max; j++) { const q = i * 8 + j * 3, o = n++ * 4, r = odd(q, 4); a[o] = c.p.x + (odd(q, 1) - 0.5) * S * 1.1; a[o + 1] = c.p.y + (odd(q, 2) - 0.5) * S * 1.1; a[o + 2] = c.p.z - 1; a[o + 3] = (S / 2) * (WIDE[0] + (WIDE[1] - WIDE[0]) * odd(q, 3)) * (0.55 + 0.45 * k); b[o] = Math.max(5, (HIGH[0] + (HIGH[1] - HIGH[0]) * c.when) * (0.6 + 0.65 * r) * k); b[o + 1] = odd(q, 5); b[o + 2] = k; b[o + 3] = odd(q, 6); }
    }
    return n;
  }
  /** One more tongue, with its foot at `p`, behind the first `n`: a burning rag. Returns how many there are then. */
  torch(p: V3, high: number, wide: number, n: number): number { if (n >= this.max) return n; this.a.set([p.x, p.y, p.z, wide], n * 4); this.b.set([high, odd(n, 5), 1, odd(n, 6)], n * 4); return n + 1; }
}

/** The light of a fire at a time (s): where it is, how strong, how far it reaches; null when nothing burns any more. */
export function glowOf(f: Blaze, t: number): { p: V3; power: number; far: number } | null {
  const k = f.heat; if (k < 0.01) return null; const s = f.pos.x * 0.31 + f.pos.y * 0.17, wave = 1 + 0.1 * Math.sin(t * 11.3 + s) + 0.07 * Math.sin(t * 23.9 + s * 2.1) + 0.05 * Math.sin(t * 37.1);
  return { p: v3(f.pos.x, f.pos.y, f.pos.z + 34), power: 1.5 * k * wave, far: 460 };
}
