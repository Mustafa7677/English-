/** Short-lived bits of dust, smoke, fire and debris. Plain numbers here; Rendering/effectsView.ts draws them. */
import type { RGB } from '../Models/meshKit.ts';
import { v3, type V3 } from '../Physics/vec.ts';

/** Soft cloud, glowing line, burst of a muzzle, round glow, solid splinter. */
export const KIND = { PUFF: 0, STREAK: 1, FLASH: 2, GLOW: 3, CHIP: 4 } as const;
/** HU/s². */
export const GRAVITY = 800;

export interface Grain {
  kind: number; p: V3; v: V3; /** Radius (width of a streak), HU, and its growth per second. */ size: number; grow: number; life: number;
  /** Radiance, and how much of what is behind is hidden: 0 adds light only. */ color: RGB; alpha: number; /** Share of the life spent fading in. */ rise: number;
  /** Share of gravity. */ gravity: number; /** Speed lost per second. */ drag: number; spin: number; /** Height at which it stays lying. */ floor: number; /** Length of a streak, seconds of flight. */ trail: number; /** Where a streak ends that does not fly but stays between two places. */ to: V3 | null;
}
interface Live extends Grain { age: number; turn: number; seed: number; n: number }
const PLAIN: Grain = { kind: KIND.PUFF, p: v3(), v: v3(), size: 1, grow: 0, life: 1, color: [1, 1, 1], alpha: 1, rise: 0.05, gravity: 0, drag: 0, spin: 0, floor: -Infinity, trail: 0.02, to: null };

export class Particles {
  readonly max: number; /** Per grain: place and size | far end and kind, or turn, seed and kind | colour times alpha and alpha. */ readonly a: Float32Array; readonly b: Float32Array; readonly c: Float32Array;
  private live: Live[] = []; private spare: Live[] = []; private n = 0;
  constructor(max: number) { this.max = max; this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 4); this.c = new Float32Array(max * 4); }
  readonly add = (g: Partial<Grain>): void => {
    let x: Live; if (this.live.length >= this.max) { let old = 0; for (let i = 1; i < this.live.length; i++) if (this.live[i]!.n < this.live[old]!.n) old = i; x = this.live[old]!; } else { x = this.spare.pop() ?? ({} as Live); this.live.push(x); }
    Object.assign(x, PLAIN, g); x.p = { ...x.p }; x.v = { ...x.v }; x.age = 0; x.n = this.n++; const r = Math.sin(x.n * 91.345) * 4758.545; x.seed = r - Math.floor(r); x.turn = x.seed * 6.283;
  };
  step(dt: number): void {
    const l = this.live; for (let i = l.length - 1; i >= 0; i--) {
      const g = l[i]!; g.age += dt; if (g.age >= g.life) { l[i] = l[l.length - 1]!; l.pop(); this.spare.push(g); continue; }
      const k = g.drag ? Math.exp(-g.drag * dt) : 1, m = g.drag ? (1 - k) / g.drag : dt; g.v.z -= g.gravity * GRAVITY * dt; g.p.x += g.v.x * m; g.p.y += g.v.y * m; g.p.z += g.v.z * m; g.v.x *= k; g.v.y *= k; g.v.z *= k; g.size += g.grow * dt; g.turn += g.spin * dt;
      if (g.p.z < g.floor + 0.2 && g.v.z < 0) { g.p.z = g.floor + 0.2; if (g.v.z < -60) { g.v.z *= -0.28; g.v.x *= 0.5; g.v.y *= 0.5; g.spin *= 0.5; } else { g.v.x = g.v.y = g.v.z = g.spin = 0; } }
    }
  }
  /** Fills the buffers for the GPU and returns the number of grains. `veil` tells how much light comes from a place to the eye, if smoke hangs about. */
  write(veil?: (p: V3) => number): number {
    const { a, b, c, live } = this; for (let i = 0; i < live.length; i++) {
      const g = live[i]!, o = i * 4, t = g.age / g.life, up = g.rise > 0 ? Math.min(1, t / g.rise) : 1, down = g.kind === KIND.CHIP ? Math.min(1, (1 - t) * 6) : (1 - t) ** 1.4, k = up * down;
      if (g.to) { a[o] = g.p.x; a[o + 1] = g.p.y; a[o + 2] = g.p.z; b[o] = g.to.x; b[o + 1] = g.to.y; b[o + 2] = g.to.z; } else if (g.kind === KIND.STREAK) { const s = Math.min(g.trail, g.age); a[o] = g.p.x - g.v.x * s; a[o + 1] = g.p.y - g.v.y * s; a[o + 2] = g.p.z - g.v.z * s; b[o] = g.p.x; b[o + 1] = g.p.y; b[o + 2] = g.p.z; } else { a[o] = g.p.x; a[o + 1] = g.p.y; a[o + 2] = g.p.z; b[o] = g.turn; b[o + 1] = g.seed; b[o + 2] = t; }
      a[o + 3] = g.size; b[o + 3] = g.kind; const w = veil ? veil(g.p) : 1, m = (g.alpha > 0 ? g.alpha * k : k) * w; c[o] = g.color[0] * m; c[o + 1] = g.color[1] * m; c[o + 2] = g.color[2] * m; c[o + 3] = g.alpha * k * w;
    }
    return live.length;
  }
  clear(): void { this.spare.push(...this.live); this.live.length = 0; }
}
