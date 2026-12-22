/** Drawings of the weapons for the rack, all at one scale. They are made one by one while nothing else is to be done. */
import { weaponModel } from '../Models/weapons/index.ts';
import { el } from './dom.ts';
import { sideView } from './sideView.ts';

export class Gallery {
  private made = new Map<string, HTMLCanvasElement>(); private queue: string[]; private ids: readonly string[]; /** CSS pixels per unit of length. */ private k = 8;
  constructor(ids: readonly string[]) { this.ids = ids; this.queue = []; }
  /** Sets the scale; drawings of another size are made again. */
  fit(k: number): void { if (Math.abs(k - this.k) < 0.05 && this.made.size) return; this.k = k; this.queue = [...this.ids]; }
  of(id: string): HTMLCanvasElement { let c = this.made.get(id); if (!c) { c = el('canvas'); c.width = c.height = 1; this.made.set(id, c); } return c; }
  /** Makes the next drawing. False when all are there. */
  work(): boolean {
    const id = this.queue.shift(); if (!id) return false; const d = Math.min(2, devicePixelRatio || 1), p = sideView(weaponModel(id), this.k * d), c = this.of(id); c.width = p.w; c.height = p.h; c.style.width = `${p.w / d}px`; c.style.height = `${p.h / d}px`; c.getContext('2d')!.putImageData(new ImageData(p.data, p.w, p.h), 0, 0); return true;
  }
}
