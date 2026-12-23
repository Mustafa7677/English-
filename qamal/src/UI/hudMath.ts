/** Small calculations of the display, apart from the page so that they can be tested. */
import type { RadarImage } from '../Maps/lightData.ts';
import { DEG } from '../Physics/vec.ts';
import { usable, type Carried } from '../Weapons/arms.ts';
import { nameFor } from './text.ts';

/** Pixels between the middle of the picture and the edge of a cone of `cone` degrees. */
export const gapOf = (cone: number, fov: number, height: number): number => (Math.tan(cone * DEG) / Math.tan((fov / 2) * DEG)) * (height / 2);
/** Health as bricks that still stand, of ten. */
export const bricksOf = (hp: number): number => (hp <= 0 ? 0 : Math.max(1, Math.min(10, Math.ceil(hp / 10))));
/** How the rounds of a magazine are laid out. */
export function roundsOf(mag: number): { perRow: number; rows: number } { const rows = Math.max(1, Math.ceil(mag / 40)); return { perRow: Math.ceil(mag / rows), rows }; }
/** What can be taken in hand: the key for it, its name, how many of it there are. */
export const beltOf = (items: readonly Carried[], now: Carried): { key: string; name: string; many: number; now: boolean }[] => items.filter(usable).map((i) => ({ key: String(i.w.slot), name: nameFor(i.w), many: i.w.grenade ? i.mag : 1, now: i === now }));
/** Pixel of the picture of the map for a place in the world. */
export const onRadar = (r: Pick<RadarImage, 'x0' | 'y0' | 'scale'>, x: number, y: number): [number, number] => [(x - r.x0) / r.scale, (r.y0 - y) / r.scale];
/** Keeps something on a square map: what lies beyond `half` stands at the rim, in the same direction. */
export const atRim = (x: number, y: number, half: number): [number, number] => { const k = Math.max(1, Math.abs(x) / half, Math.abs(y) / half); return [x / k, y / k]; };
/** Hits in percent, null before the first shot. */
export const share = (hits: number, shots: number): number | null => (shots > 0 ? Math.round((hits / shots) * 100) : null);
/** Pictures per second. */
export class Rate {
  private n = 0; private t = 0;
  /** Call once per picture with its length in seconds; tells a number every half a second. */
  push(dt: number): number | null { this.n++; this.t += dt; if (this.t < 0.5) return null; const r = Math.round(this.n / this.t); this.n = this.t = 0; return r; }
}
