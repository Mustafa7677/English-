/** Holes and scratches on walls. When all places are taken, the oldest mark is replaced. */
import type { V3 } from '../Physics/vec.ts';

/** Broken stone or plaster, splintered wood, dented metal, a dent in something loose, a burst tile, a cut of the blade, soot of a blast. */
export const MARK = { STONE: 0, WOOD: 1, METAL: 2, SOFT: 3, TILE: 4, CUT: 5, SOOT: 6 } as const;

export class Marks {
  readonly max: number; /** Per mark: place and radius | normal and turn | kind, seed. */ readonly place: Float32Array; readonly normal: Float32Array; readonly look: Float32Array;
  count = 0; /** Set by every change; the renderer takes it back. */ changed = false; private next = 0;
  constructor(max: number) { this.max = max; this.place = new Float32Array(max * 4); this.normal = new Float32Array(max * 4); this.look = new Float32Array(max * 4); }
  add(p: V3, n: V3, kind: number, size: number, turn: number): void {
    const o = this.next * 4; this.next = (this.next + 1) % this.max; this.count = Math.min(this.max, this.count + 1); this.changed = true;
    this.place.set([p.x, p.y, p.z, size], o); this.normal.set([n.x, n.y, n.z, turn], o); this.look.set([kind, Math.abs(Math.sin(p.x * 12.9 + p.y * 78.2 + p.z * 37.7) * 43758.5) % 1, 0, 0], o);
  }
  clear(): void { this.count = this.next = 0; this.changed = true; }
}
