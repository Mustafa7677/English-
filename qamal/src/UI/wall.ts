/** Draws the wall of the menus: it is laid while the game loads, its right side then falls away and shows the town. */
import { clamp } from '../Physics/vec.ts';
import { rim, wall, WORD, type Brick } from './bricks.ts';
import { calm, el } from './dom.ts';

/** Cells: margin of the name at the left and top, and width of the part that stays, on a screen without a notch. */
const LEFT = 5, TOP = 5, KEEP = LEFT + WORD[0]!.length + 5;
/** On a low, wide screen a second sheet of words has room beside the name: cells it adds, and what counts as low. */
const MORE = 62, LOW = 430;
/** Seconds until a brick starts to fall, at most, and until the last one is gone. */
const SPREAD = 0.55, FALL = 1.15;
const mix = (a: readonly number[], b: readonly number[], t: number): string => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(',')})`;
const BAKED: readonly (readonly [number, number, number])[] = [[182, 134, 90], [208, 164, 116]], GLAZE: readonly (readonly [number, number, number])[] = [[23, 40, 104], [38, 66, 146]], SHINE = 'rgba(150,190,232,.55)', MORTAR = '#a27a52', PLASTER = '#d6b387';

/** Width of a strip at the edge of the screen that a notch or the bar of an app covers. */
const edge = (side: 'l' | 't' | 'r'): number => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--edge-${side}`)) || 0;

export class WallView {
  readonly canvas = el('canvas', 'wall'); /** Size of a cell in CSS pixels; the whole interface is measured in it. */ cell = 8; onResize: () => void = () => {};
  private bricks: Brick[] = []; private cols = 1; private rows = 1; /** Whole cells that everything moves aside for the covered strips. */ private aside = 0; private down = 0; private raised = 0; /** 0 the wall covers everything, 1 only the left part stands. */ private open = 0; private run = 0; /** The screen has room for a second sheet. */ private broad = false; /** The page needs it. */ private two = false; /** The page needs the room of the name as well. */ private bare = false; private c = this.canvas.getContext('2d')!;
  constructor() { this.fit(); addEventListener('resize', () => { this.fit(); this.onResize(); }); }

  private fit(): void {
    const w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1), l = edge('l'), style = document.documentElement.style; this.cell = Math.max(4, Math.floor(Math.max(Math.min(w / 160, h / 90), Math.min(5, (w - l - edge('r')) / (KEEP + 6)))));
    this.broad = h < LOW && w > (KEEP + MORE + 12) * this.cell + l; document.documentElement.classList.toggle('broad', this.broad); this.aside = Math.ceil(l / this.cell); this.down = Math.ceil(edge('t') / this.cell); for (const [k, v] of [['--u', 1], ['--aside', this.aside], ['--down', this.down]] as const) style.setProperty(k, `${v * this.cell}px`);
    this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d); this.cols = Math.ceil(w / this.cell) + 1; this.rows = Math.ceil(h / this.cell) + 1; this.lay();
  }
  /** On a low screen the name gives way to a page that has much to say under it. */
  private get plain(): boolean { return this.bare && innerHeight < LOW; }
  private lay(): void { document.documentElement.classList.toggle('bare', this.plain); this.bricks = wall(this.cols, this.rows, LEFT + this.aside, this.plain ? this.rows : this.base); this.draw(); }
  /** Course on which the name stands. */
  private get base(): number { return this.rows - 1 - TOP - this.down - WORD.length; }

  /** Where the name stands on the screen, in CSS pixels. */
  get name(): DOMRect { return new DOMRect((LEFT + this.aside) * this.cell, innerHeight - (this.base + WORD.length + 1) * this.cell, WORD[0]!.length * this.cell, WORD.length * this.cell); }

  /** How far loading is, 0..1: the courses of the name are laid one after another. */
  raise(share: number): void { this.raised = clamp(share, 0, 1); this.draw(); }
  /** Pages with much to say take the second sheet where there is one, or the room of the name. */
  sheets(two: boolean, bare = false): void { const { plain } = this, other = two !== this.two; this.two = two; this.bare = bare; if (this.plain !== plain) this.lay(); else if (other && this.broad) this.draw(); }
  /** Middle of what can be seen of the town beside the wall, -1 at the left edge of the screen to 1 at the right one. */
  get opening(): number { return Math.min(0.9, ((this.keep + this.aside + rim(this.rows >> 1, this.rows)) * this.cell) / innerWidth); }
  private get keep(): number { return KEEP + (this.broad && this.two ? MORE : 0); }
  /** Lets the right part fall, or puts it back; `now` without a show. */
  uncover(yes: boolean, now = false): Promise<void> {
    cancelAnimationFrame(this.run); const goal = yes ? 1 : 0; if (this.open === goal || now || calm()) { this.open = goal; this.draw(); return Promise.resolve(); }
    return new Promise((done) => { let last = performance.now(); const step = (t: number): void => { const dt = Math.min(0.05, (t - last) / 1000) / FALL; last = t; this.open = clamp(this.open + (yes ? dt : -dt * 3), 0, 1); this.draw(); if (this.open === goal) done(); else this.run = requestAnimationFrame(step); }; this.run = requestAnimationFrame(step); });
  }

  private draw(): void {
    const c = this.c, u = this.cell, d = this.canvas.width / innerWidth, H = this.rows, gap = Math.max(1, Math.round(u / 9)), base = this.base, fresh = this.bricks.filter((b) => b.y >= base).length, first = this.bricks.length - fresh, laid = first + Math.round(fresh * this.raised);
    c.setTransform(d, 0, 0, d, 0, innerHeight - H * u); c.clearRect(0, -9999, 99999, 99999); const T = this.open * FALL;
    for (let i = 0; i < laid; i++) {
      const b = this.bricks[i]!, stays = b.x < this.keep + this.aside + rim(b.y, H); let y = (H - 1 - b.y) * u; const x = b.x * u;
      if (!stays && T > 0) { const wait = (0.25 + 0.75 * b.tone) * SPREAD * (0.35 + (0.65 * b.y) / H), t = T - wait; if (t > 0) { y += 0.5 * 5200 * (u / 8) * t * t; if (y > H * u) continue; } }
      c.fillStyle = MORTAR; c.fillRect(x, y, b.w * u, u); const g = b.glaze ? GLAZE : BAKED; c.fillStyle = mix(g[0]!, g[1]!, b.tone); c.fillRect(x + gap / 2, y + gap / 2, b.w * u - gap, u - gap); if (b.glaze) { c.fillStyle = SHINE; c.fillRect(x + gap / 2, y + gap / 2, b.w * u - gap, Math.max(1, u * 0.1)); }
    }
    this.plaster(H, u);
  }
  /** Smooth clay under the words; at its rim the bricks show. */
  private plaster(H: number, u: number): void {
    const c = this.c, from = this.plain ? 2 + this.down : TOP + this.down + WORD.length + 2, side = this.aside; c.fillStyle = PLASTER; c.beginPath();
    for (let r = from; r < H - 3; r++) { const y = H - 1 - r, a = 2 + ((r * 7) % 5 < 2 ? 1 : 0), b = KEEP - 3 + rim(y, H) - (y % 2) - ((r * 5) % 7 < 3 ? 1 : 0); c.rect((side + a) * u, r * u, (b - a) * u, u); }
    if (this.broad && this.two) for (let r = 2 + this.down; r < H - 3; r++) { const y = H - 1 - r, a = KEEP - (r < from ? 2 : 4) + ((r * 3) % 5 < 2 ? 1 : 0), b = KEEP + MORE - 3 + rim(y, H) - (y % 2) - ((r * 5) % 7 < 3 ? 1 : 0); c.rect((side + a) * u, r * u, (b - a) * u, u); }
    c.fill();
  }
}
