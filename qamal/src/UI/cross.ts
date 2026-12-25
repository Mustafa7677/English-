/** Draws a crosshair: in the middle of the picture while one plays, and wherever the player tries one. */
import { COLOURS, linesFrom, type Cross } from './crossMath.ts';
import { el } from './dom.ts';

export class CrossView {
  readonly root = el('div', 'cross'); private lines = [el('i'), el('i'), el('i'), el('i')] as const; private dot = el('b'); private c: Cross; private was = '';
  constructor(c: Cross) { this.root.setAttribute('aria-hidden', 'true'); this.root.append(...this.lines, this.dot); this.c = c; this.wear(c); }
  /** Another look. */
  wear(c: Cross): void { this.c = c; const { style, classList } = this.root; style.setProperty('--cross', COLOURS[c.colour]); style.setProperty('--long', String(c.size)); style.setProperty('--thick', `${c.thick}px`); style.setProperty('--half', `${-Math.floor(c.thick / 2)}px`); classList.toggle('bare', !c.rim); this.was = ''; }
  /** `spread`: pixels by which shots may stray; null for what does not shoot, which has only the dot. */
  show(spread: number | null, on = true): void {
    const { c, lines, dot } = this, from = !on || spread === null || !c.size ? 0 : linesFrom(c, spread), now = !on ? 'none' : spread === null || !c.size ? 'dot' : String(from); if (now === this.was) return; this.was = now; this.root.hidden = !on; const only = now === 'dot'; for (const l of lines) l.hidden = only; dot.hidden = !only && !c.dot;
    // the middle of an odd number of pixels lies half a pixel to the right and below
    const far = from + (c.thick % 2), [left, right, up, down] = lines; left.style.transform = `translateX(${-from}px)`; right.style.transform = `translateX(${far}px)`; up.style.transform = `translateY(${-from}px)`; down.style.transform = `translateY(${far}px)`;
  }
}
