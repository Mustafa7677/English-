/** The map of the town in the corner, turned so that the view of the player is up. */
import type { RadarImage } from '../Maps/lightData.ts';
import { DEG, type V3 } from '../Physics/vec.ts';
import { el } from './dom.ts';
import { onRadar } from './hudMath.ts';

/** Distance from the middle to the rim, HU, and how low the player is when the lower floor is shown. */
const REACH = 820, BELOW = -40;

/** Something on the map: a target, somebody of the own side, an enemy. */
export interface Mark { x: number; y: number; kind: 'target' | 'mate' | 'foe' }
const COLOUR = { target: '#f5b731', mate: '#5fe0d4', foe: '#ff5a52' };

export class Radar {
  readonly canvas = el('canvas'); private r: RadarImage; private high: HTMLCanvasElement; private low: HTMLCanvasElement | null; private size = 0;
  constructor(r: RadarImage) { this.r = r; const pic = (d: Uint8Array): HTMLCanvasElement => { const c = el('canvas'); c.width = c.height = r.size; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d), r.size, r.size), 0, 0); return c; }; this.high = pic(r.upper); this.low = r.lower ? pic(r.lower) : null; this.canvas.setAttribute('aria-hidden', 'true'); }
  draw(at: V3, yaw: number, marks: readonly Mark[]): void {
    const d = Math.min(2, devicePixelRatio || 1), n = Math.round(this.canvas.clientWidth * d); if (!n) return; if (n !== this.size) this.canvas.width = this.canvas.height = this.size = n;
    const c = this.canvas.getContext('2d')!, k = n / 2 / (REACH / this.r.scale), [px, py] = onRadar(this.r, at.x, at.y); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, n, n); c.translate(n / 2, n / 2); c.rotate((yaw - 90) * DEG); c.scale(k, k); c.translate(-px, -py); c.imageSmoothingQuality = 'high'; c.drawImage(at.z < BELOW && this.low ? this.low : this.high, 0, 0);
    for (const o of marks) { const b = (o.kind === 'target' ? 1.9 : 2.6) * d, [x, y] = onRadar(this.r, o.x, o.y); c.fillStyle = '#15265c'; c.fillRect(x - (b + d) / k, y - (b + d) / k, (2 * (b + d)) / k, (2 * (b + d)) / k); c.fillStyle = COLOUR[o.kind]; c.fillRect(x - b / k, y - b / k, (2 * b) / k, (2 * b) / k); }
    c.setTransform(d, 0, 0, d, n / 2, n / 2); c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5.5); c.lineTo(0, 3); c.lineTo(-5, 5.5); c.closePath(); c.fillStyle = '#f6eddd'; c.strokeStyle = '#15265c'; c.lineWidth = 1.5; c.fill(); c.stroke();
  }
}
