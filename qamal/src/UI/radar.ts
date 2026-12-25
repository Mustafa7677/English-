/** The round map of the town in the corner, turned so that the view of the player is up, or with north at the top. */
import type { RadarImage } from '../Maps/lightData.ts';
import { DEG, type V3 } from '../Physics/vec.ts';
import { el } from './dom.ts';
import { Fitted } from './glass.ts';
import { atRim, headingOf, onRadar } from './hudMath.ts';

/** Distance from the middle to the rim, HU, and how low the player is when the lower floor is shown. */
const REACH = 820, BELOW = -40;
/** Size of a letter or of the bomb, and how far their middle stays from the rim; CSS pixels. */
const SIGN = 7, KEEP = 9, PIN = 5;

/** Something on the map: a target, somebody of the own side, an enemy; the bomb, the sites and what somebody points at (`alarm`: an enemy), which are never out of sight. */
export interface Mark { x: number; y: number; kind: 'target' | 'mate' | 'foe' | 'site' | 'bomb' | 'pin' | 'alarm'; /** Which way somebody looks. */ yaw?: number; /** Their side, whose colour they have. */ team?: number; /** What stands on a site. */ word?: string; /** The bomb ticks there. */ hot?: boolean }
const INK = '#0d1014', LIGHT = '#eef1f4', FOE = '#ff5a52', BOMB = '#ffb52e', HOT = '#d8323f', SIDES = ['#8ff0c4', '#f0b93a', '#3fb8e0'];

/** The picture of the floor in the tones of the display, with a light line where the floor ends. */
export function chart(d: Uint8Array, n: number): Uint8ClampedArray<ArrayBuffer> {
  const o = new Uint8ClampedArray(n * n * 4), ground = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < n && y < n && d[(y * n + x) * 4 + 3]! > 90;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, a = d[i + 3]!; if (!a) continue; const l = (d[i]! * 0.3 + d[i + 1]! * 0.59 + d[i + 2]! * 0.11) / 255, rim = a > 90 && !(ground(x - 2, y) && ground(x + 2, y) && ground(x, y - 2) && ground(x, y + 2)), v = rim ? 1 : 0.34 + 0.34 * l;
    o[i] = 208 * v; o[i + 1] = 222 * v; o[i + 2] = 236 * v; o[i + 3] = rim ? Math.max(a, 200) : a * 0.92;
  }
  return o;
}

export class Radar {
  readonly canvas = el('canvas'); /** The map turns with the view. */ turns = true; private r: RadarImage; private high: HTMLCanvasElement; private low: HTMLCanvasElement | null; private size = 0; private wide = new Fitted(() => this.canvas.clientWidth);
  constructor(r: RadarImage) { this.r = r; const pic = (d: Uint8Array): HTMLCanvasElement => { const c = el('canvas'); c.width = c.height = r.size; c.getContext('2d')!.putImageData(new ImageData(chart(d, r.size), r.size, r.size), 0, 0); return c; }; this.high = pic(r.upper); this.low = r.lower ? pic(r.lower) : null; this.canvas.setAttribute('aria-hidden', 'true'); }
  draw(at: V3, yaw: number, marks: readonly Mark[]): void {
    const d = Math.min(2, devicePixelRatio || 1), n = Math.round(this.wide.now * d); if (!n) return; if (n !== this.size) this.canvas.width = this.canvas.height = this.size = n;
    const c = this.canvas.getContext('2d')!, k = n / 2 / (REACH / this.r.scale), [px, py] = onRadar(this.r, at.x, at.y), way = headingOf(yaw, this.turns), turn = way.map * DEG, half = n / 2 / d; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, n, n); c.translate(n / 2, n / 2); c.rotate(turn); c.scale(k, k); c.translate(-px, -py); c.imageSmoothingQuality = 'high'; c.drawImage(at.z < BELOW && this.low ? this.low : this.high, 0, 0);
    // everything else stands upright and has the same size at any scale
    c.setTransform(d, 0, 0, d, n / 2, n / 2); const place = (o: Mark): [number, number] => { const [mx, my] = onRadar(this.r, o.x, o.y), dx = ((mx - px) * k) / d, dy = ((my - py) * k) / d; return [dx * Math.cos(turn) - dy * Math.sin(turn), dx * Math.sin(turn) + dy * Math.cos(turn)]; };
    const view = c.createLinearGradient(0, 0, 0, -half); view.addColorStop(0, 'rgba(255,255,255,.2)'); view.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = view; c.save(); c.beginPath(); c.arc(0, 0, half, 0, 7); c.clip(); c.rotate(way.own * DEG); c.beginPath(); c.moveTo(0, 0); c.lineTo(-half * 0.72, -half); c.lineTo(half * 0.72, -half); c.closePath(); c.fill(); c.restore();
    const pins = marks.filter((o) => o.kind === 'pin' || o.kind === 'alarm'), fixed = marks.filter((o) => o.kind === 'site' || o.kind === 'bomb'), hot = fixed.some((q) => q.hot);
    for (const o of marks) {
      if (fixed.includes(o) || pins.includes(o)) continue; const [x, y] = place(o); if (Math.hypot(x, y) > half) continue; if (o.kind === 'target') { c.fillStyle = BOMB; c.beginPath(); c.arc(x, y, 2.2, 0, 7); c.fill(); continue; }
      c.save(); c.translate(x, y); if (o.yaw !== undefined) c.rotate((90 - o.yaw + way.map) * DEG); c.beginPath(); c.arc(0, 0, 3.3, 0, 7); if (o.yaw !== undefined) { c.moveTo(-2.6, -2.6); c.lineTo(0, -6.8); c.lineTo(2.6, -2.6); } c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); c.fillStyle = o.kind === 'foe' ? FOE : SIDES[o.team ?? 0] ?? SIDES[0]!; c.fill(); c.restore();
    }
    c.font = "700 12px 'Fira Sans Condensed', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const o of fixed) {
      const [tx, ty] = place(o), [x, y] = atRim(tx, ty, half - KEEP); if (o.kind === 'site') { c.fillStyle = o.hot ? HOT : 'rgba(13,16,20,.82)'; c.beginPath(); c.arc(x, y, SIGN + 0.5, 0, 7); c.fill(); c.fillStyle = LIGHT; c.fillText(o.word ?? '', x, y + 0.8); continue; } if ((x !== tx || y !== ty) && hot) continue; // the site says it already
      for (const [r, colour] of [[SIGN, INK], [SIGN - 2.4, BOMB]] as const) { c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); c.fillStyle = colour; c.fill(); }
    }
    for (const o of pins) { const [x, y] = atRim(...place(o), half - PIN), e = o.kind === 'alarm'; c.beginPath(); c.arc(x, y, PIN, 0, 7); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2; c.strokeStyle = e ? FOE : LIGHT; c.stroke(); c.beginPath(); c.arc(x, y, 1.9, 0, 7); c.fillStyle = e ? FOE : LIGHT; c.fill(); }
    c.rotate(way.own * DEG); c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5.5); c.lineTo(0, 3); c.lineTo(-5, 5.5); c.closePath(); c.fillStyle = LIGHT; c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke(); c.fill();
  }
}
