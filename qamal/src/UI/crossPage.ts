/** The page on which the player makes the crosshair: it stands before the town that was chosen last, and a tap fires a burst, so that one sees how it opens. */
import { CAM } from '../Config/index.ts';
import { weapon } from '../Weapons/defs.ts';
import { CrossView } from './cross.ts';
import { COLOURS, CROSS_RANGE, CROSSES, mendCross, trial, type Colour, type Cross } from './crossMath.ts';
import { button, el } from './dom.ts';
import { line, slider } from './fields.ts';
import { glass } from './glass.ts';
import { gapOf } from './hudMath.ts';
import { number, say } from './text.ts';

/** Seconds until the crosshair rests again after a burst, and the rifle with which it is fired. */
const LONG = 2.4, RIFLE = weapon('qasqyr');
const FLAGS = [['dot', 'crossDot'], ['rim', 'crossRim'], ['moves', 'crossMoves']] as const;

export class CrossPage {
  private now: () => Cross; private change: (c: Cross) => void; private view: CrossView; private shot = 0; /** Shows on the controls what is chosen. */ private look: () => void = () => {};
  constructor(now: () => Cross, change: (c: Cross) => void) { this.now = now; this.change = change; this.view = new CrossView(now()); }

  open(town: HTMLElement): Node[] {
    this.stop(); const { view } = this, box = el('div', 'settings'), ready = el('div', 'choice crosses'), paints = el('div', 'choice paints'), flags = el('div', 'choice flags'), sliders = [] as (() => void)[]; view.wear(this.now()); this.rest();
    ready.setAttribute('role', 'group'); ready.setAttribute('aria-label', say('crossReady')); ready.append(...CROSSES.map((c, i) => { const v = new CrossView(c), b = button('', () => this.take(c), v.root); v.show(c.moves ? 2 : 0); b.setAttribute('aria-label', say('crossNo', i + 1)); return b; }));
    paints.setAttribute('role', 'group'); paints.append(...(Object.keys(COLOURS) as Colour[]).map((colour) => { const b = button('', () => this.take({ colour })); b.style.setProperty('--paint', COLOURS[colour]); b.dataset.value = colour; b.setAttribute('aria-label', say(colour)); return b; })); line(box, 'crossColour', paints);
    for (const [k, key, step, show] of [['size', 'crossSize', 0.1, (v: number) => number(v, 1)], ['thick', 'crossThick', 1, String], ['gap', 'crossGap', 1, String]] as const) { const s = slider(CROSS_RANGE[k], step, this.now()[k], show, (v) => this.take({ [k]: v })); sliders.push(() => s.set(this.now()[k])); line(box, key, s.root, s.input); }
    flags.setAttribute('role', 'group'); flags.append(...FLAGS.map(([k, key]) => { const b = button('', () => this.take({ [k]: !this.now()[k] }), say(key)); b.dataset.flag = k; return b; })); box.append(flags);
    this.look = () => { const c = this.now(); for (const s of sliders) s(); paints.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === c.colour))); flags.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(c[b.dataset.flag as 'dot']))); ready.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(JSON.stringify(mendCross(CROSSES[i])) === JSON.stringify(c)))); }; this.look();
    const sight = button('sight', () => this.fire(), town, view.root, el('span', '', say('crossTry'))); return [el('div', 'trial', sight, ready), el('section', 'panel', box)];
  }
  /** The page is left. */
  stop(): void { cancelAnimationFrame(this.shot); this.shot = 0; }

  private take(n: Partial<Cross>): void { const c = mendCross({ ...this.now(), ...n }); this.change(c); this.view.wear(c); if (!this.shot) this.rest(); this.look(); }
  /** The crosshair as it is `t` seconds after the first shot of a burst. */
  private at(t: number): void { this.view.show(gapOf(trial(RIFLE, t), CAM.fovVertical, glass.h)); }
  private rest(): void { this.at(0); }
  private fire(): void { this.stop(); const from = performance.now(), go = (): void => { const t = (performance.now() - from) / 1000; if (t > LONG) { this.shot = 0; this.rest(); return; } this.at(t); this.shot = requestAnimationFrame(go); }; this.shot = requestAnimationFrame(go); }
}
