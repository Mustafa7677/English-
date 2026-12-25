/** The page on which the player moves the buttons for fingers and changes their size. The buttons themselves are the page; a small panel lies among them and says how large they are. */
import { ALL, clash, clearest, inside, mend, ONE, PARTS, pick, shapeOf, toSpot, type Layout, type Part } from '../Input/layout.ts';
import { area, el, finger, press } from './dom.ts';
import { percent, say, type TextKey } from './text.ts';
import type { TouchPad } from './touch.ts';

const NAMES: Record<Part, TextKey> = { stick: 'keyMove', fire: 'keyFire', aim: 'keyAim', jump: 'keyJump', duck: 'keyDuck', reload: 'keyReload', swap: 'keyWeapon', nade: 'keyGrenade', use: 'keyUse', inspect: 'keyInspect', pause: 'keyPause', rack: 'rack', talk: 'keyTalk' };
/** Pixels by which a finger trembles without wanting to move anything. */
const STILL = 5;

export class Arranger {
  readonly root = el('div', 'desk'); private pad: TouchPad; private l: Layout; private save: (l: Layout) => void; /** The one whose size is told; null for all of them. */ private at: Part | null = null; /** What there was before everything was put back. */ private old: Layout | null = null;
  private slab = el('section', 'slab'); private every = el('button', '', say('allButtons')); private one = el('button'); private size = el('input'); private share = el('output'); private hint = el('p'); private back = el('button', 'back');

  constructor(pad: TouchPad, l: Layout, deeds: { save(l: Layout): void; done(): void; signal(kind: 'press'): void }) {
    this.pad = pad; this.l = mend(l); this.save = (n) => deeds.save(n); const glass = el('div', 'glass'), { slab, size } = this; let from = { x: 0, y: 0 }, grip = { x: 0, y: 0 }, moved = false;
    finger(glass, (e) => { e.preventDefault(); const bs = pad.boxes(), i = pick(e.clientX, e.clientY, bs), b = bs[i]; this.choose(b ? PARTS[i]! : null); if (!b) return false; from = { x: e.clientX, y: e.clientY }; grip = { x: b.x - e.clientX, y: b.y - e.clientY }; moved = false; return true; },
      (e) => { if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < STILL) return; moved = true; this.root.classList.add('busy'); this.put(this.at!, e.clientX + grip.x, e.clientY + grip.y, this.scale); this.write(); },
      () => { this.root.classList.remove('busy'); if (moved) { this.keep(); this.clear(); } });
    // the slab goes where it is not in the way; the player can move it as well
    let hold = { x: 0, y: 0 }; finger(slab, (e) => { if ((e.target as Element).closest('button, input')) return false; e.preventDefault(); const r = slab.getBoundingClientRect(); hold = { x: r.x - e.clientX, y: r.y - e.clientY }; return true; }, (e) => this.shift(e.clientX + hold.x, e.clientY + hold.y), () => {});
    size.type = 'range'; size.step = '0.05'; size.setAttribute('aria-label', say('buttonsNote')); size.addEventListener('input', () => { const v = +size.value, { at } = this; if (at) { const b = pad.boxes()[PARTS.indexOf(at)]!; this.put(at, b.x, b.y, v); } else { this.l.size = v; pad.lay(this.l); } this.write(); }); size.addEventListener('change', () => { this.keep(); deeds.signal('press'); });
    const done = el('button', 'go', say('done')); for (const [b, act] of [[this.every, () => this.choose(null)], [this.one, () => {}], [this.back, () => this.reset()], [done, () => deeds.done()]] as const) { b.type = 'button'; press(b, () => { if (b.disabled) return; deeds.signal('press'); act(); }); } this.hint.setAttribute('role', 'status');
    slab.append(el('div', 'choice', this.every, this.one), el('div', 'slide', size, this.share), this.hint, el('div', 'foot', this.back, done)); this.root.append(glass, slab);
  }
  /** Call when it is on the page, and when the window has another shape. */
  fit(): void { this.pad.lay(this.l); this.write(); const { offsetWidth: w, offsetHeight: h } = this.slab; this.shift(...clearest(w, h, area(), this.pad.boxes())); }

  private get scale(): number { return this.at ? this.l[shapeOf(area())][this.at]?.[2] ?? 1 : this.l.size; }
  private choose(p: Part | null): void { this.at = p; this.write(); }
  /** Puts the middle of a button there; the pad keeps it on the screen, and what one sees is what counts. */
  private put(p: Part, x: number, y: number, size: number): void {
    const a = area(), side = this.l[shapeOf(a)], here = (x: number, y: number): void => { side[p] = toSpot(x, y, size, a, this.l.size); }; here(x, y); this.pad.lay(this.l); const b = this.pad.boxes()[PARTS.indexOf(p)]!; here(b.x, b.y);
  }
  private keep(): void { this.old = null; this.save(mend(this.l)); this.write(); }
  /** Everything as at first, or once more as it was before that. */
  private reset(): void { const { old } = this; this.old = old ? null : this.l; this.l = old ?? mend(null); this.at = null; this.save(mend(this.l)); this.fit(); }
  private shift(x: number, y: number): void { const { offsetWidth: w, offsetHeight: h } = this.slab, [mx, my] = inside(x + w / 2, y + h / 2, w / 2, h / 2, area()); this.slab.style.left = `${mx - w / 2}px`; this.slab.style.top = `${my - h / 2}px`; }
  /** Makes way if the slab hides the button that was put down. */
  private clear(): void { const r = this.slab.getBoundingClientRect(), bs = this.pad.boxes(), b = bs[PARTS.indexOf(this.at!)]; if (b && b.x > r.left && b.x < r.right && b.y > r.top && b.y < r.bottom) this.shift(...clearest(r.width, r.height, area(), bs)); }
  /** Says what there is now. */
  private write(): void {
    const { at, l, size } = this, [low, high] = at ? ONE : ALL, v = this.scale, bs = this.pad.boxes(), crossed = new Set<Part>(); PARTS.forEach((p, i) => PARTS.slice(0, i).forEach((q, j) => { if (clash(bs[i]!, bs[j]!)) crossed.add(p).add(q); })); this.pad.mark(at, crossed);
    this.every.setAttribute('aria-pressed', String(!at)); this.one.setAttribute('aria-pressed', String(!!at)); this.one.hidden = !at; if (at) this.one.textContent = say(NAMES[at]);
    size.min = String(low); size.max = String(high); size.value = String(v); size.style.setProperty('--share', `${((v - low) / (high - low)) * 100}%`); this.share.textContent = percent(v * 100);
    this.hint.textContent = say(crossed.size ? 'buttonsCross' : 'buttonsHint'); this.hint.classList.toggle('warn', crossed.size > 0); this.back.textContent = say(this.old ? 'bringBack' : 'asAtFirst'); this.back.disabled = !this.old && l.size === 1 && !Object.keys(l.wide).length && !Object.keys(l.tall).length;
  }
}
