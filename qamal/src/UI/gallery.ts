/** Drawings of the weapons for the rack. They are made one by one while nothing else is to be done. */
import { weaponModel } from '../Models/weapons/index.ts';
import { el } from './dom.ts';
import { lengthOf, scaleIn, sideView } from './sideView.ts';

export class Gallery {
  private made = new Map<string, HTMLCanvasElement>(); private queue: string[]; private ids: readonly string[]; /** Width of a tile, CSS pixels. */ private tile = 0;
  constructor(ids: readonly string[]) { this.ids = ids; this.queue = []; }
  /** Tells how wide a tile is; drawings that are too small for it, or far too large, are made again. */
  fit(tile: number): void { if (tile < this.tile + 2 && tile > this.tile * 0.55) return; this.tile = tile; this.queue = [...this.ids]; }
  of(id: string): HTMLCanvasElement { let c = this.made.get(id); if (!c) { c = el('canvas'); c.width = c.height = 1; this.made.set(id, c); } return c; }
  /** Makes the next drawing. False when all are there. */
  work(): boolean {
    const id = this.queue.shift(); if (!id) return false; const d = Math.min(2, devicePixelRatio || 1), m = weaponModel(id), p = sideView(m, scaleIn(this.tile, lengthOf(m)) * d), c = this.of(id); c.width = p.w; c.height = p.h; c.style.width = `${p.w / d}px`; c.style.height = `${p.h / d}px`; c.getContext('2d')!.putImageData(new ImageData(p.data, p.w, p.h), 0, 0); return true;
  }
}
