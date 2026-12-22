/**
 * The wall behind the menus. Builders along the Silk Road wrote names on their walls with glazed bricks laid between
 * the baked ones; here the wall says ҚАМАЛ, "fortress", and grows while the game loads. Pure geometry, drawn elsewhere.
 */

/** Cells are half a brick wide and one course high; x grows to the right, y upward from the ground. */
export interface Brick { x: number; y: number; w: number; glaze: boolean; /** 0..1, small differences of the firing. */ tone: number }

/** The name, one sign per cell, top course first. */
export const WORD: readonly string[] = [
  '##....###......##......##......##......##............####',
  '##...###......####.....###....###.....####..........#####',
  '##..###......######....####..####....######........###.##',
  '##.###......###..###...##########...###..###......###..##',
  '#####.......##....##...##.####.##...##....##......##...##',
  '#####.......##....##...##..##..##...##....##......##...##',
  '##.###......########...##......##...########......##...##',
  '##..###.....########...##......##...########......##...##',
  '##...###....##....##...##......##...##....##....####...##',
  '##....###...##....##...##......##...##....##....###....##',
  '.......##................................................',
  '.......##................................................',
];

const hash = (x: number, y: number): number => { let h = Math.imul(x + 1, 0x9e3779b1) ^ Math.imul(y + 1, 0x85ebca77); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** All bricks of a wall in the order they are laid. The name stands with its lower left cell at (`left`, `base`). */
export function wall(cols: number, rows: number, left: number, base: number): Brick[] {
  const out: Brick[] = [], high = WORD.length, glazed = (x: number, y: number): boolean => WORD[high - 1 - (y - base)]?.[x - left] === '#';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols;) {
    const glaze = glazed(x, y), w = (x + y) % 2 === 0 && x + 1 < cols && glazed(x + 1, y) === glaze ? 2 : 1; out.push({ x, y, w, glaze, tone: hash(x, y) }); x += w;
  }
  return out;
}

/** How many cells the standing part of the wall reaches past its width in this course: teeth for the next bricks, and a wider foot. */
export const rim = (y: number, rows: number): number => 2 * Math.floor(((rows - 1 - y) / rows) * 5) + (y % 2);
