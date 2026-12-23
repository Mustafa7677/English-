/** Stick and buttons for fingers: the left thumb walks from wherever it touches, the right one looks and fires. */
import { B } from '../Input/buttons.ts';
import type { Controls } from '../Input/controls.ts';
import { Latch } from '../Input/latch.ts';
import { KIND } from '../Weapons/arms.ts';
import { SLOT } from '../Weapons/defs.ts';
import { button, el } from './dom.ts';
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
  constructor(c: Controls, deeds: { /** Somebody else is to be watched. */ next(): void; task(): Task | null; pause(): void; rack(): void; /** There is nothing to choose from the rack. */ issued(): boolean; /** The score is touched: shows the table as long as the finger stays. */ table(on: boolean): void }) {
    this.c = c; this.task = () => deeds.task() ?? NONE; this.issued = () => deeds.issued(); const walk = el('div', 'zone walk'), look = el('div', 'zone look'), knob = el('i'), stick = el('div', 'stick', knob); let from = { x: 0, y: 0 }; const rest = (): void => { stick.classList.remove('on'); stick.style.left = 'calc(21vmin + var(--edge-l))'; stick.style.top = 'calc(100% - 23vmin - var(--edge-b))'; knob.style.transform = ''; };
    this.finger(walk, (e) => { from = { x: e.clientX, y: e.clientY }; stick.style.left = `${from.x}px`; stick.style.top = `${from.y}px`; knob.style.transform = ''; stick.classList.add('on'); }, (e) => { const r = Math.min(innerWidth, innerHeight) * 0.13, x = (e.clientX - from.x) / r, y = (e.clientY - from.y) / r, l = Math.max(1, Math.hypot(x, y)); knob.style.transform = `translate(${(x / l) * r}px, ${(y / l) * r}px)`; c.stick(x / l, -y / l); }, () => { rest(); c.stick(0, 0); });
    this.turning(look); this.root.append(walk, look, stick);
    const put = (icon: keyof typeof ICON, name: TextKey, right: string, bottom?: string): HTMLButtonElement => { const b = button(`b-${icon}`, () => {}); b.innerHTML = `<svg viewBox="${icon === 'fire' ? '-1 1 26 26' : '0 0 24 24'}"><path d="${ICON[icon]}"/></svg>`; b.setAttribute('aria-label', say(name)); b.style.right = `calc(${right} + var(--edge-r))`; if (bottom) b.style.bottom = `calc(${bottom} + var(--edge-b))`; this.root.append(b); return b; };
    const hold = (b: HTMLElement, bit: number, turns = false): void => { if (turns) this.turning(b); b.addEventListener('pointerdown', () => { b.classList.add('on'); this.work.other(); c.hold(bit, true); }); for (const t of ['pointerup', 'pointercancel'] as const) b.addEventListener(t, () => { b.classList.remove('on'); c.hold(bit, false); }); };
    hold(put('fire', 'keyFire', '10vmin', '22vmin'), B.FIRE, true); hold(put('jump', 'keyJump', '34vmin', '12vmin'), B.JUMP); hold(put('aim', 'keyAim', '34vmin', '36vmin'), B.ALT, true); hold(put('reload', 'keyReload', '50vmin', '12vmin'), B.RELOAD);
    const duck = put('duck', 'keyDuck', '50vmin', '28vmin'); let low = false; duck.addEventListener('pointerdown', () => { low = !low; duck.classList.toggle('on', low); c.hold(B.DUCK, low); }); put('swap', 'keyWeapon', '66vmin', '12vmin').addEventListener('pointerdown', () => { this.work.other(); if (this.task().out) deeds.next(); else c.next(); }); this.nade = put('nade', 'keyGrenade', '66vmin', '28vmin'); this.nade.addEventListener('pointerdown', () => { this.work.other(); c.select(SLOT.UTILITY); });
    // the time at which the glass was touched counts, not the one at which a slow picture gets round to it
    this.use = put('use', 'plant', '50vmin', '44vmin'); this.use.append(el('span')); this.finger(this.use, (e) => this.work.down(e.timeStamp / 1000), () => {}, (e) => this.work.up(e ? e.timeStamp / 1000 : Infinity)); this.put = put('put', 'putDown', '66vmin', '44vmin'); hold(this.put, B.DROP); this.use.hidden = this.put.hidden = true;
    // while another finger lies on the glass, browsers make no click of a tap
    const press = (b: HTMLElement, act: () => void): void => { b.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); const t = e.changedTouches[0]; if (t && b.contains(document.elementFromPoint(t.clientX, t.clientY))) act(); }, { passive: false }); b.addEventListener('click', act); };
    press(put('pause', 'keyPause', '3vmin'), () => deeds.pause()); press((this.rack = put('rack', 'rack', '19vmin')), () => deeds.rack());
    const table = button('b-table', () => {}); table.setAttribute('aria-label', say('keyTable')); table.addEventListener('pointerdown', () => deeds.table(true)); for (const t of ['pointerup', 'pointercancel'] as const) table.addEventListener(t, () => deeds.table(false)); this.root.append(table);
    this.root.addEventListener('pointerdown', (p) => p.preventDefault()); // otherwise the browser plays a mouse as well
    this.reset = () => { for (const end of this.ends) end(); this.work.clear(); low = false; duck.classList.remove('on'); rest(); this.root.querySelectorAll('.on').forEach((b) => b.classList.remove('on')); };
    this.reset();
  }
  /** Call for every picture: the buttons for grenades and for the bomb are there only when they are of use. */
  frame(): void {
    const { slots, slot, going } = this.c, some = slots.some((s) => s >= KIND), t = this.task(), now = `${t.may} ${t.carries} ${t.out}`; if (this.nade.hidden === some) this.nade.hidden = !some; const set = this.issued(); if (this.rack.hidden !== set) this.rack.hidden = set; this.nade.classList.toggle('on', slot >= KIND);
    if (going && !this.went) this.work.other(); this.went = going; if (!t.may) this.work.clear(); this.c.hold(B.USE, this.work.on); this.use.classList.toggle('on', this.work.on); if (now === this.was) return; this.was = now;
    this.root.classList.toggle('out', t.out); this.use.hidden = !t.may; this.put.hidden = !t.carries || !!t.may; if (t.may) { this.use.querySelector('path')!.setAttribute('d', ICON[t.may === 'plant' ? 'use' : 'tool']); this.use.lastElementChild!.textContent = say(t.may); this.use.setAttribute('aria-label', say(t.may)); }
  }
  /** Forgets what is pressed, when the game pauses. */
  readonly reset: () => void;
  /** `up` gets no event when all is let go at once. */
  private finger(e: HTMLElement, down: (e: PointerEvent) => void, move: (e: PointerEvent) => void, up: (e?: PointerEvent) => void): void {
    let id = -1; const end = (p?: PointerEvent): void => { if (id < 0) return; id = -1; up(p); }; this.ends.push(end); e.addEventListener('pointerdown', (p) => { if (id >= 0) return; id = p.pointerId; try { e.setPointerCapture(id); } catch { /* the finger is gone already; the end follows */ } down(p); });
    e.addEventListener('pointermove', (p) => { if (p.pointerId === id) move(p); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) e.addEventListener(t, (p) => { if (p.pointerId === id) end(p); });
  }
  private turning(e: HTMLElement): void { let x = 0, y = 0; this.finger(e, (p) => { x = p.clientX; y = p.clientY; }, (p) => { this.c.look((p.clientX - x) * REACH, (p.clientY - y) * REACH); x = p.clientX; y = p.clientY; }, () => {}); }
}
