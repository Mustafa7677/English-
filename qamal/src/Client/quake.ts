/** The picture trembles after a blast near by and comes to rest. Only the place and the tilt of the eyes move, never where one aims. */
import { clamp } from '../Physics/vec.ts';

/** Length of the trembling: it is down to a third after so many seconds, longer only after something large. Beyond so many radii of the blast nothing is felt. */
const DIES = 0.17, FELT = 2.6;
/** Strength 0..1 at a distance from a blast of this radius, HU. */
export const shockOf = (d: number, radius: number): number => clamp(1 - d / (radius * FELT), 0, 1) ** 1.4;

export class Quake {
  x = 0; y = 0; z = 0; /** Degrees. */ roll = 0; private k = 0; private t = 0; private dies = DIES;
  hit(k: number, long = 1): void { if (k <= 0) return; if (this.k < 0.05) { this.t = 0; this.dies = DIES * long; } else this.dies = Math.max(this.dies, DIES * long); this.k = Math.min(1, Math.max(this.k, k) + Math.min(this.k, k) * 0.2); }
  step(dt: number): void { this.t += dt; const { t } = this, k = (this.k *= Math.exp(-dt / this.dies)); this.x = k * 2.2 * Math.sin(t * 61 + 1.3); this.y = k * 2.2 * Math.sin(t * 53 + 0.4); this.z = k * 2.8 * Math.sin(t * 71 + 0.9); this.roll = k * 2.6 * Math.sin(t * 47 + 0.7); }
  rest(): void { this.x = this.y = this.z = this.roll = this.k = 0; this.dies = DIES; }
}
