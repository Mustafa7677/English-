/** Stick and buttons for fingers: the left thumb walks from wherever it touches, the right one looks and fires. The player may put everything elsewhere. */
import { B } from '../Input/buttons.ts';
import type { Controls } from '../Input/controls.ts';
import { Latch } from '../Input/latch.ts';
import { border, inside, mend, PARTS, shapeOf, toPixels, type Box, type Layout, type Part } from '../Input/layout.ts';
import { KIND } from '../Weapons/arms.ts';
import { SLOT } from '../Weapons/defs.ts';
import { area, button, el, finger, press } from './dom.ts';
import { BOMB_ICON } from './siegeHud.ts';
import { say, type TextKey } from './text.ts';

/** Mouse counts per CSS pixel of a finger. */
const REACH = 4;
const ICON = {
  fire: 'M12 1l3 5.8 6.2-2-2 6.2L25 14l-5.8 3 2 6.2-6.2-2L12 27l-3-5.8-6.2 2 2-6.2L-1 14l5.8-3-2-6.2L9 6.8z', aim: 'M11 1h2v5h-2zM11 18h2v5h-2zM1 11h5v2H1zM18 11h5v2h-5zM12 7.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zm0 2a2.5 2.5 0 110 5 2.5 2.5 0 010-5z', jump: 'M12 3l8 9h-5v9H9v-9H4z', duck: 'M12 21l-8-9h5V3h6v9h5z',
  reload: 'M12 4V0l7 6-7 6V8a5 5 0 105 5h4a9 9 0 11-9-9z', swap: 'M7 2v5h14v4H7v5L0 9zM17 24v-5H3v-4h14v-5l7 7z', nade: 'M9 2h7l4 3-1.3 1.6L15.5 5H15v2.2a7.5 7.5 0 11-6 0zM5.6 13h12.8v2H5.6zM11 8h2v13.6h-2z', rack: 'M2 5h20v3H2zM2 11h20v3H2zM2 17h20v3H2z', use: BOMB_ICON, put: BOMB_ICON, tool: 'M21.6 6.2a5.6 5.6 0 01-7.5 5.6l-7.4 7.4a2.4 2.4 0 01-3.4-3.4l7.4-7.4a5.6 5.6 0 017.1-7.2l-3.3 3.3.9 2.9 2.9.9z', pause: 'M5 3h5v18H5zM14 3h5v18h-5z',
} as const;

/** What the buttons have to know about a round with the bomb. */
export interface Task { /** What could be done with the bomb here and now. */ may: 'plant' | 'defuse' | null; /** The bomb is on the player's back. */ carries: boolean; /** Others are watched until the next round. */ out: boolean }
const NONE: Task = { may: null, carries: false, out: false };

export class TouchPad {
  readonly root = el('div', 'pad'); private c: Controls; /** Lets go of each finger that still counts. */ private ends: (() => void)[] = []; private nade: HTMLButtonElement; private use: HTMLButtonElement; private put: HTMLButtonElement; private rack: HTMLButtonElement; private issued: () => boolean; private work = new Latch(); private task: () => Task; private was = ''; private went = false;
  private stick = el('div', 'stick'); /** What belongs to each part that can be moved. */ private parts = Object.fromEntries(PARTS.map((p) => [p, []])) as unknown as Record<Part, HTMLElement[]>; private layout: Layout = mend(null); /** The window for which everything was laid; empty when it has to be done anew. */ private laid = ''; /** Size of the stick. */ private grow = 1;
  constructor(c: Controls, deeds: { /** Somebody else is to be watched. */ next(): void; task(): Task | null; pause(): void; rack(): void; /** There is nothing to choose from the rack. */ issued(): boolean; /** The score is touched: shows the table as long as the finger stays. */ table(on: boolean): void }) {
    this.c = c; this.task = () => deeds.task() ?? NONE; this.issued = () => deeds.issued(); const walk = el('div', 'zone walk'), look = el('div', 'zone look'), knob = el('i'), { stick } = this; stick.append(knob); this.parts.stick.push(stick); let from = { x: 0, y: 0 }; const rest = (): void => { stick.classList.remove('on'); stick.style.left = stick.style.top = knob.style.transform = ''; };
    this.finger(walk, (e) => { from = { x: e.clientX, y: e.clientY }; stick.style.left = `${from.x}px`; stick.style.top = `${from.y}px`; knob.style.transform = ''; stick.classList.add('on'); }, (e) => { const r = Math.min(innerWidth, innerHeight) * 0.13 * this.grow, x = (e.clientX - from.x) / r, y = (e.clientY - from.y) / r, l = Math.max(1, Math.hypot(x, y)); knob.style.transform = `translate(${(x / l) * r}px, ${(y / l) * r}px)`; c.stick(x / l, -y / l); }, () => { rest(); c.stick(0, 0); });
    const table = button('b-table', () => {}); table.setAttribute('aria-label', say('keyTable')); table.addEventListener('pointerdown', () => deeds.table(true)); for (const t of ['pointerup', 'pointercancel'] as const) table.addEventListener(t, () => deeds.table(false));
    this.turning(look); this.root.append(walk, look, stick, table); // a button may be put over the score, and lies above it then
    const put = (icon: Part | 'put', name: TextKey, right: string, bottom?: string): HTMLButtonElement => { const b = button(`b-${icon}`, () => {}); this.parts[icon === 'put' ? 'use' : icon].push(b); b.innerHTML = `<svg viewBox="${icon === 'fire' ? '-1 1 26 26' : '0 0 24 24'}"><path d="${ICON[icon as keyof typeof ICON]}"/></svg>`; b.setAttribute('aria-label', say(name)); b.style.setProperty('--x', right); if (bottom) b.style.setProperty('--y', bottom); this.root.append(b); return b; };
    const hold = (b: HTMLElement, bit: number, turns = false): void => { if (turns) this.turning(b); b.addEventListener('pointerdown', () => { b.classList.add('on'); this.work.other(); c.hold(bit, true); }); for (const t of ['pointerup', 'pointercancel'] as const) b.addEventListener(t, () => { b.classList.remove('on'); c.hold(bit, false); }); };
    hold(put('fire', 'keyFire', '10vmin', '22vmin'), B.FIRE, true); hold(put('jump', 'keyJump', '34vmin', '12vmin'), B.JUMP); hold(put('aim', 'keyAim', '34vmin', '36vmin'), B.ALT, true); hold(put('reload', 'keyReload', '50vmin', '12vmin'), B.RELOAD);
    const duck = put('duck', 'keyDuck', '50vmin', '28vmin'); let low = false; duck.addEventListener('pointerdown', () => { low = !low; duck.classList.toggle('on', low); c.hold(B.DUCK, low); }); put('swap', 'keyWeapon', '66vmin', '12vmin').addEventListener('pointerdown', () => { this.work.other(); if (this.task().out) deeds.next(); else c.next(); }); this.nade = put('nade', 'keyGrenade', '66vmin', '28vmin'); this.nade.addEventListener('pointerdown', () => { this.work.other(); c.select(SLOT.UTILITY); });
    // the time at which the glass was touched counts, not the one at which a slow picture gets round to it
    this.use = put('use', 'plant', '50vmin', '44vmin'); this.use.append(el('span')); this.finger(this.use, (e) => this.work.down(e.timeStamp / 1000), () => {}, (e) => this.work.up(e ? e.timeStamp / 1000 : Infinity)); this.put = put('put', 'putDown', '66vmin', '44vmin'); hold(this.put, B.DROP); this.use.hidden = this.put.hidden = true;
    press(put('pause', 'keyPause', '3vmin'), () => deeds.pause()); press((this.rack = put('rack', 'rack', '19vmin')), () => deeds.rack());
    this.root.addEventListener('pointerdown', (p) => p.preventDefault()); // otherwise the browser plays a mouse as well
    this.reset = () => { for (const end of this.ends) end(); this.work.clear(); low = false; duck.classList.remove('on'); rest(); this.root.querySelectorAll('.on').forEach((b) => b.classList.remove('on')); };
    this.reset();
  }
  /** Call for every picture: the buttons for grenades and for the bomb are there only when they are of use. */
  frame(): void {
    const { slots, slot, going } = this.c, some = slots.some((s) => s >= KIND), t = this.task(), set = this.issued(), now = `${t.may} ${t.carries} ${t.out} ${some} ${set}`; this.nade.classList.toggle('on', slot >= KIND);
    if (going && !this.went) this.work.other(); this.went = going; if (!t.may) this.work.clear(); this.c.hold(B.USE, this.work.on); this.use.classList.toggle('on', this.work.on);
    if (now !== this.was) { this.was = now; this.laid = ''; this.nade.hidden = !some; this.rack.hidden = set; this.root.classList.toggle('out', t.out); this.use.hidden = !t.may; this.put.hidden = !t.carries || !!t.may; if (t.may) this.name(t.may); } if (this.laid !== `${innerWidth} ${innerHeight}`) this.lay();
  }
  private name(may: 'plant' | 'defuse'): void { this.use.querySelector('path')!.setAttribute('d', ICON[may === 'plant' ? 'use' : 'tool']); this.use.lastElementChild!.textContent = say(may); this.use.setAttribute('aria-label', say(may)); }

  // ---------------------------------------------------------------- where everything is
  /** Takes over what the player wants; it is laid with the next picture. */
  arrange(l: Layout): void { this.layout = l; this.laid = ''; }
  /** Lays everything for the window as it is now. Sizes are read from the page, so the buttons have to be seen. */
  lay(l = this.layout): void {
    const a = area(), side = l[shapeOf(a)], all = PARTS.flatMap((p) => this.parts[p].map((b) => [b, side[p]] as const)), stick = side.stick; this.layout = l; this.laid = `${a.w} ${a.h}`; document.documentElement.style.setProperty('--k', String(l.size)); for (const [b, s] of all) { b.classList.toggle('moved', !!s); b.style.setProperty('--one', String(s?.[2] ?? 1)); }
    for (const [b, s] of all) if (s) { const [x, y] = inside(...toPixels(s, a, l.size), b.offsetWidth / 2, b.offsetHeight / 2, a); b.style.setProperty('--at-x', `${x}px`); b.style.setProperty('--at-y', `${y}px`); }
    this.grow = l.size * (stick?.[2] ?? 1); const { left, width } = border(stick ? parseFloat(this.stick.style.getPropertyValue('--at-x')) : a.l + Math.min(a.w, a.h) * 0.21 * l.size, this.stick.offsetWidth / 2, a.w); this.root.classList.toggle('mirrored', !left); this.root.style.setProperty('--walk', `${width}px`);
  }
  /** Where everything lies on the glass, in the order of `PARTS`. */
  boxes(): Box[] { return PARTS.map((p) => { const r = this.parts[p][0]!.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, hw: r.width / 2, hh: r.height / 2, round: p === 'stick' || p === 'fire' }; }); }
  /** While the player moves them all are there, also those that are only of use at times; the one for the bomb with its longest word. */
  edit(on: boolean): void { this.root.classList.toggle('edit', on); this.was = ''; if (on) this.name('defuse'); else this.mark(null, new Set()); }
  /** Which one is being moved, and which lie on each other. */
  mark(chosen: Part | null, crossed: ReadonlySet<Part>): void { for (const p of PARTS) for (const b of this.parts[p]) { b.classList.toggle('chosen', p === chosen); b.classList.toggle('crossed', crossed.has(p)); } }
  /** Forgets what is pressed, when the game pauses. */
  readonly reset: () => void;
  private finger(...[e, down, move, up]: Parameters<typeof finger>): void { this.ends.push(finger(e, down, move, up)); }
  private turning(e: HTMLElement): void { let x = 0, y = 0; this.finger(e, (p) => { x = p.clientX; y = p.clientY; }, (p) => { this.c.look((p.clientX - x) * REACH, (p.clientY - y) * REACH); x = p.clientX; y = p.clientY; }, () => {}); }
}
