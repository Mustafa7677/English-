/**
 * Light on people is taken a little gentler than on walls: its colour counts for less, and it is never quite dark. So one can tell at once
 * which side somebody is on, also in the red shade of a brick passage. `sh` is the light at a place: four numbers each for red, green and blue.
 */
/** What is left of the colour of the light; below which strength it is lifted, and how far towards that. */
const KEEP = 0.5, DIM = 0.7, LIFT = 0.55;
export function kinder(sh: Float32Array): Float32Array {
  const lum = (i: number): number => sh[i]! * 0.2126 + sh[i + 4]! * 0.7152 + sh[i + 8]! * 0.0722, all = Math.max(0.02, lum(0)), up = all < DIM ? 1 + ((DIM - all) * LIFT) / all : 1;
  for (let i = 0; i < 4; i++) { const l = lum(i); for (const k of [i, i + 4, i + 8]) sh[k] = (l + (sh[k]! - l) * KEEP) * up; } return sh;
}
