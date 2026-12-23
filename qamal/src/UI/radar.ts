/** The map of the town in the corner, turned so that the view of the player is up. */
import type { RadarImage } from '../Maps/lightData.ts';
import { DEG, type V3 } from '../Physics/vec.ts';
import { el } from './dom.ts';
import { atRim, onRadar } from './hudMath.ts';

/** Distance from the middle to the rim, HU, and how low the player is when the lower floor is shown. */
const REACH = 820, BELOW = -40;

/** Something on the map: a target, somebody of the own side, an enemy; the bomb and the sites, which are never out of sight. */
export interface Mark { x: number; y: number; kind: 'target' | 'mate' | 'foe' | 'site' | 'bomb'; /** What stands on a site. */ word?: string; /** The bomb ticks there. */ hot?: boolean }
const COLOUR = { target: '#f5b731', mate: '#5fe0d4', foe: '#ff5a52', site: '#f6eddd', bomb: '#f5b731' }, HOT = '#a81f2b';

export class Radar {
  readonly canvas = el('canvas'); private r: RadarImage; private high: HTMLCanvasElement; private low: HTMLCanvasElement | null; private size = 0;
  constructor(r: RadarImage) { this.r = r; const pic = (d: Uint8Array): HTMLCanvasElement => { const c = el('canvas'); c.width = c.height = r.size; c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(d), r.size, r.size), 0, 0); return c; }; this.high = pic(r.upper); this.low = r.lower ? pic(r.lower) : null; this.canvas.setAttribute('aria-hidden', 'true'); }
  draw(at: V3, yaw: number, marks: readonly Mark[]): void {
    const d = Math.min(2, devicePixelRatio || 1), n = Math.round(this.canvas.clientWidth * d); if (!n) return; if (n !== this.size) this.canvas.width = this.canvas.height = this.size = n;
    const c = this.canvas.getContext('2d')!, k = n / 2 / (REACH / this.r.scale), [px, py] = onRadar(this.r, at.x, at.y); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, n, n); c.translate(n / 2, n / 2); c.rotate((yaw - 90) * DEG); c.scale(k, k); c.translate(-px, -py); c.imageSmoothingQuality = 'high'; c.drawImage(at.z < BELOW && this.low ? this.low : this.high, 0, 0);
    const fixed = marks.filter((o) => o.kind === 'site' || o.kind === 'bomb'); for (const o of marks) { if (fixed.includes(o)) continue; const b = (o.kind === 'target' ? 1.9 : 2.6) * d, [x, y] = onRadar(this.r, o.x, o.y); c.fillStyle = '#15265c'; c.fillRect(x - (b + d) / k, y - (b + d) / k, (2 * (b + d)) / k, (2 * (b + d)) / k); c.fillStyle = COLOUR[o.kind]; c.fillRect(x - b / k, y - b / k, (2 * b) / k, (2 * b) / k); }
    // the sites and the bomb stand upright, and at the rim when they are farther away than the map reaches
    c.setTransform(d, 0, 0, d, n / 2, n / 2); const a = (yaw - 90) * DEG, half = n / 2 / d - 7.5; c.font = '700 11px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const o of fixed) {
      const [mx, my] = onRadar(this.r, o.x, o.y), dx = ((mx - px) * k) / d, dy = ((my - py) * k) / d, tx = dx * Math.cos(a) - dy * Math.sin(a), ty = dx * Math.sin(a) + dy * Math.cos(a), [x, y] = atRim(tx, ty, half); c.fillStyle = o.hot ? HOT : '#15265c'; if (o.kind === 'site') { c.fillRect(x - 7.5, y - 7.5, 15, 15); c.fillStyle = COLOUR.site; c.fillText(o.word ?? '', x, y + 0.7); continue; } if ((x !== tx || y !== ty) && fixed.some((q) => q.hot)) continue; // the site says it already
      c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.closePath(); c.fill(); c.beginPath(); c.moveTo(x, y - 4.6); c.lineTo(x + 4.6, y); c.lineTo(x, y + 4.6); c.lineTo(x - 4.6, y); c.closePath(); c.fillStyle = COLOUR.bomb; c.fill();
    }
    c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5.5); c.lineTo(0, 3); c.lineTo(-5, 5.5); c.closePath(); c.fillStyle = '#f6eddd'; c.strokeStyle = '#15265c'; c.lineWidth = 1.5; c.fill(); c.stroke();
  }
}
