/** Rings that run over water where something went in. */
export class Ripples {
  /** Seconds after which a ring is gone. */
  static readonly LIFE = 2.6;
  /** Per ring: place x, y, age in seconds and strength; strength 0 is no ring. */
  readonly data: Float32Array;
  constructor(n: number) { this.data = new Float32Array(n * 4); }
  add(x: number, y: number, power: number): void { const d = this.data; let o = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] === 0) { o = i; break; } if (d[i + 2]! > d[o + 2]!) o = i; } d.set([x, y, 0, power], o); }
  step(dt: number): void { const d = this.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 0) { d[i + 2]! += dt; if (d[i + 2]! > Ripples.LIFE) d[i + 3] = 0; } }
  clear(): void { this.data.fill(0); }
}
