/** Stick and buttons for fingers: the left thumb walks from wherever it touches, the right one looks and fires. The player may put everything elsewhere. */
import { B } from '../Input/buttons.ts';
import type { Controls } from '../Input/controls.ts';
import { Grip, Latch } from '../Input/latch.ts';
import { border, inside, mend, PARTS, shapeOf, toPixels, type Box, type Layout, type Part } from '../Input/layout.ts';
import { KIND } from '../Weapons/arms.ts';
import { SLOT } from '../Weapons/defs.ts';
import { area, button, el, finger, press, put } from './dom.ts';
import { glass } from './glass.ts';
import { shape, sign, type SignName } from './signs.ts';
import type { Choice } from '../Client/watch.ts';
import type { Ask } from './siegeMath.ts';
import { language, say, type TextKey } from './text.ts';

/** Mouse counts per CSS pixel of a finger. */
const REACH = 4;
const ICON: Partial<Record<Part, string>> = {
  fire: 'M12 1l3 5.8 6.2-2-2 6.2L25 14l-5.8 3 2 6.2-6.2-2L12 27l-3-5.8-6.2 2 2-6.2L-1 14l5.8-3-2-6.2L9 6.8z', aim: 'M11 1h2v5h-2zM11 18h2v5h-2zM1 11h5v2H1zM18 11h5v2h-5zM12 7.5a4.5 4.5 0 100 9 4.5 4.5 0 000-9zm0 2a2.5 2.5 0 110 5 2.5 2.5 0 010-5z', jump: 'M12 3l8 9h-5v9H9v-9H4z', duck: 'M12 21l-8-9h5V3h6v9h5z',
  reload: 'M12 4V0l7 6-7 6V8a5 5 0 105 5h4a9 9 0 11-9-9z', swap: 'M7 2v5h14v4H7v5L0 9zM17 24v-5H3v-4h14v-5l7 7z', nade: 'M9 2h7l4 3-1.3 1.6L15.5 5H15v2.2a7.5 7.5 0 11-6 0zM5.6 13h12.8v2H5.6zM11 8h2v13.6h-2z', rack: 'M2 5h20v3H2zM2 11h20v3H2zM2 17h20v3H2z', pause: 'M5 3h5v18H5zM14 3h5v18h-5z',
};
const SIGNS: Partial<Record<Part | 'put', SignName>> = { use: 'bomb', put: 'bomb', inspect: 'look', talk: 'mark' };

/** What the buttons have to know about a match. */
export interface Task {
  /** What could be done here and now: with the bomb, or with something that lies there. */ may: 'plant' | 'defuse' | 'take' | null; /** Number of what lies there. */ thing: string | null; /** What could be laid down: the bomb on the player's back, or the gun in their hands while there is time to buy. */ lays: 'bomb' | 'gun' | null;
  /** The player has fallen; and what they may ask for while they watch the others. */ out: boolean; choice: Choice | null; /** The stall is open for the player. */ sells: boolean; /** Weapons are bought, not taken from the rack. */ siege: boolean;
  /** What the player is asked. */ ask: Ask | null; /** There is somebody to whom they can speak. */ talks: boolean;
}
/** Nothing of it. */
export const IDLE: Readonly<Task> = { may: null, thing: null, lays: null, out: false, choice: null, sells: false, siege: false, ask: null, talks: false };

export interface Talking { /** It lies over the buttons. */ readonly wheel: HTMLElement; tap(): void; show(laid: boolean): void; push(dx: number, dy: number): void; drop(): void; shut(): void }

export class TouchPad {
  readonly root = el('div', 'pad'); private c: Controls; /** Lets go of each finger that still counts. */ private ends: (() => void)[] = []; private nade: HTMLButtonElement; private use: HTMLButtonElement; private put: HTMLButtonElement; private rack: HTMLButtonElement; private ready: HTMLButtonElement; /** Beside whoever is watched: the one before, the next one, the other place for the eye. */ private prev: HTMLButtonElement; private next: HTMLButtonElement; private view: HTMLButtonElement; private issued: () => boolean; private work = new Latch(); private task: () => Task; private was = ''; private went = false; private grip = new Grip(); private talk: HTMLButtonElement; private speech: Talking;
  private stick = el('div', 'stick'); /** What belongs to each part that can be moved. */ private parts = Object.fromEntries(PARTS.map((p) => [p, []])) as unknown as Record<Part, HTMLElement[]>; private layout: Layout = mend(null); /** The window for which everything was laid; empty when it has to be done anew. */ private laid = ''; /** Size of the stick. */ private grow = 1;
  constructor(c: Controls, deeds: { /** Somebody else is to be watched, the next one or the one before. */ next(step: number): void; /** Through their eyes or from behind. */ turn(): void; /** Yes to what the player is asked. */ agree(): void; task(): Task | null; pause(): void; /** The rack, or the stall in rounds with the bomb. */ rack(): void; /** There is nothing to choose from the rack. */ issued(): boolean; /** The score is touched: shows the table as long as the finger stays. */ table(on: boolean): void; /** Parts of the display that can be touched. */ near: HTMLElement; /** Points at something; opens the wheel of phrases, turns it, lets go of it. */ talk: Talking }) {
    this.c = c; this.task = () => deeds.task() ?? IDLE; this.issued = () => deeds.issued(); const walk = el('div', 'zone walk'), look = el('div', 'zone look'), knob = el('i'), { stick } = this; stick.append(knob); this.parts.stick.push(stick); let from = { x: 0, y: 0 }; const rest = (): void => { stick.classList.remove('on'); stick.style.left = stick.style.top = knob.style.transform = ''; };
    this.finger(walk, (e) => { from = { x: e.clientX, y: e.clientY }; stick.style.left = `${from.x}px`; stick.style.top = `${from.y}px`; knob.style.transform = ''; stick.classList.add('on'); }, (e) => { const r = Math.min(innerWidth, innerHeight) * 0.13 * this.grow, x = (e.clientX - from.x) / r, y = (e.clientY - from.y) / r, l = Math.max(1, Math.hypot(x, y)); knob.style.transform = `translate(${(x / l) * r}px, ${(y / l) * r}px)`; c.stick(x / l, -y / l); }, () => { rest(); c.stick(0, 0); });
    const table = button('b-table', () => {}); table.setAttribute('aria-label', say('keyTable')); table.addEventListener('pointerdown', () => deeds.table(true)); for (const t of ['pointerup', 'pointercancel'] as const) table.addEventListener(t, () => deeds.table(false));
    this.turning(look); this.root.append(walk, look, stick, table, deeds.near); // a button may be put over the score, and lies above it then
    const add = (part: Part | 'put', name: TextKey, right: string, bottom?: string): HTMLButtonElement => { const b = button(`b-${part}`, () => {}), pic = SIGNS[part]; this.parts[part === 'put' ? 'use' : part].push(b); if (pic) b.append(sign(pic)); else b.innerHTML = `<svg viewBox="${part === 'fire' ? '-1 1 26 26' : '0 0 24 24'}"><path d="${ICON[part as Part]}"/></svg>`; b.setAttribute('aria-label', say(name)); b.style.setProperty('--x', right); if (bottom) b.style.setProperty('--y', bottom); this.root.append(b); return b; };
    const hold = (b: HTMLElement, bit: number, turns = false): void => { if (turns) this.turning(b); b.addEventListener('pointerdown', () => { b.classList.add('on'); this.work.other(); c.hold(bit, true); }); for (const t of ['pointerup', 'pointercancel'] as const) b.addEventListener(t, () => { b.classList.remove('on'); c.hold(bit, false); }); };
    hold(add('fire', 'keyFire', '10vmin', '22vmin'), B.FIRE, true); hold(add('jump', 'keyJump', '34vmin', '12vmin'), B.JUMP); hold(add('aim', 'keyAim', '34vmin', '36vmin'), B.ALT, true); hold(add('reload', 'keyReload', '50vmin', '12vmin'), B.RELOAD); hold(add('inspect', 'keyInspect', '15vmin', '47vmin'), B.INSPECT);
    const duck = add('duck', 'keyDuck', '50vmin', '28vmin'); let low = false; duck.addEventListener('pointerdown', () => { low = !low; duck.classList.toggle('on', low); c.hold(B.DUCK, low); }); add('swap', 'keyWeapon', '66vmin', '12vmin').addEventListener('pointerdown', () => { this.work.other(); c.next(); }); this.nade = add('nade', 'keyGrenade', '66vmin', '28vmin'); this.nade.addEventListener('pointerdown', () => { this.work.other(); c.select(SLOT.UTILITY); });
    // the time at which the glass was touched counts, not the one at which a slow picture gets round to it
    this.use = add('use', 'plant', '50vmin', '44vmin'); this.use.append(el('span')); this.finger(this.use, (e) => this.work.down(e.timeStamp / 1000), () => {}, (e) => this.work.up(e ? e.timeStamp / 1000 : Infinity)); this.put = add('put', 'putDown', '66vmin', '44vmin'); hold(this.put, B.DROP); this.use.hidden = this.put.hidden = true;
    this.speech = deeds.talk; this.talk = add('talk', 'keyTalk', '42vmin', '67vmin'); let last = { x: 0, y: 0 }, first = last; this.finger(this.talk, (e) => { last = first = { x: e.clientX, y: e.clientY }; this.talk.classList.add('on'); this.grip.down(e.timeStamp / 1000); }, (e) => { this.grip.slide(e.clientX - first.x, e.clientY - first.y); this.gripped(e.timeStamp / 1000); if (this.grip.open) this.speech.push(e.clientX - last.x, e.clientY - last.y); last = { x: e.clientX, y: e.clientY }; }, (e) => { this.talk.classList.remove('on'); const what = e ? this.grip.up(e.timeStamp / 1000) : null; if (what === 'tap') this.speech.tap(); else if (what === 'wheel') this.speech.drop(); else if (what === 'late') this.speech.show(true); else { this.grip.clear(); this.speech.shut(); } });
    press(add('pause', 'keyPause', '3vmin'), () => deeds.pause()); press((this.rack = add('rack', 'rack', '19vmin')), () => deeds.rack()); press((this.ready = button('b-ready', () => {})), () => deeds.agree()); this.root.append(this.ready);
    const see = (name: string, s: SignName, act: () => void): HTMLButtonElement => { const b = button(`b-${name}`, () => {}, sign(s)); press(b, act); this.root.append(b); return b; }; this.prev = see('prev', 'back', () => deeds.next(-1)); this.next = see('next', 'next', () => deeds.next(1)); this.view = see('view', 'look', () => deeds.turn());
    this.root.append(this.speech.wheel); this.root.addEventListener('pointerdown', (p) => p.preventDefault()); // otherwise the browser plays a mouse as well
    this.reset = () => { for (const end of this.ends) end(); this.work.clear(); low = false; duck.classList.remove('on'); rest(); this.root.querySelectorAll('button.on').forEach((b) => b.classList.remove('on')); };
    this.reset();
  }
  /** Call for every picture: some buttons are there only when they are of use. */
  frame(): void {
    const { slots, slot, going } = this.c, some = slots.some((s) => s >= KIND), t = this.task(), rack = t.siege ? t.sells : !this.issued(), now = `${language()} ${t.may} ${t.thing} ${t.lays} ${t.out} ${some} ${rack} ${t.siege} ${t.talks} ${t.ask && Object.values(t.ask).join()} ${t.choice && Object.values(t.choice).join()}`; this.nade.classList.toggle('on', slot >= KIND);
    if (going && !this.went && t.may !== 'take') this.work.other(); this.went = going; if (!t.may) this.work.clear(); const on = this.work.on; this.c.hold(B.USE, on); this.use.classList.toggle('on', on); if (on && t.may === 'take') this.work.clear(); // one tap takes one thing
    this.gripped(performance.now() / 1000); if (now !== this.was) { this.was = now; this.laid = ''; this.talk.hidden = !t.talks; this.nade.hidden = !some; this.rack.hidden = !rack; this.ready.hidden = !t.ask; if (t.ask) this.question(t.ask); this.face(this.rack, t.siege ? 'cart' : null, t.siege ? 'stall' : 'rack'); this.root.classList.toggle('out', t.out); this.follow(t.choice); this.use.hidden = !t.may; this.put.hidden = !t.lays || !!t.may; /* both would lie on each other */ this.put.classList.toggle('gun', t.lays === 'gun'); if (t.lays) this.face(this.put, t.lays === 'bomb' ? 'bomb' : 'lay', t.lays === 'bomb' ? 'putDown' : 'layGun'); if (t.may) this.name(t.may, t.thing); } if (this.laid !== `${glass.w} ${glass.h}`) this.lay();
  }
  /** A finger that stays on the button for talking opens the wheel. */
  private gripped(t: number): void { if (this.grip.frame(t)) this.speech.show(false); }
  /** Gives a button another picture; null for the one it was made with. */
  private face(b: HTMLButtonElement, s: SignName | null, name: TextKey): void { const now = b.firstElementChild!, path = `<path d="${ICON.rack}"/>`; if (s) { if (!now.classList.contains(`s-${s}`)) now.replaceWith(sign(s)); } else if (now.classList.contains('sign')) { const v = sign('next'); v.setAttribute('class', ''); v.innerHTML = path; now.replaceWith(v); } b.setAttribute('aria-label', say(name)); }
  /** Below the plate, or beside the table while that is open. */
  private question(a: Ask): void { const rest = a.what === 'rest'; this.ready.className = `b-ready${a.aside ? ' aside' : ''}${a.done ? ' on' : ''}`; this.ready.replaceChildren(...(a.note ? [el('small', '', say(a.note, a.who || say('friend')))] : []), el('span', '', sign(rest ? 'clock' : 'check'), say(rest ? 'agreeRest' : 'stallReady'))); }
  private follow(c: Choice | null): void { this.prev.hidden = !c?.prev; this.next.hidden = !c?.next; this.view.hidden = !c?.to; this.face(this.prev, 'back', 'prevOne'); this.face(this.next, 'next', 'nextOne'); if (c?.to) this.face(this.view, c.to === 'eyes' ? 'look' : 'people', c.to === 'eyes' ? 'fromEyes' : 'fromBehind'); }
  private name(may: NonNullable<Task['may']>, thing: string | null): void { const word = say(may); this.use.firstElementChild!.replaceWith(may === 'take' ? shape(thing ?? 'tools') : sign(may === 'plant' ? 'bomb' : 'pliers')); this.use.classList.toggle('takes', may === 'take'); put(this.use.lastElementChild as HTMLElement, word); this.use.setAttribute('aria-label', word); }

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
  edit(on: boolean): void { this.root.classList.toggle('edit', on); this.was = ''; if (on) this.name('defuse', null); else this.mark(null, new Set()); }
  /** Which one is being moved, and which lie on each other. */
  mark(chosen: Part | null, crossed: ReadonlySet<Part>): void { for (const p of PARTS) for (const b of this.parts[p]) { b.classList.toggle('chosen', p === chosen); b.classList.toggle('crossed', crossed.has(p)); } }
  /** Forgets what is pressed, when the game pauses. */
  readonly reset: () => void;
  private finger(...[e, down, move, up]: Parameters<typeof finger>): void { this.ends.push(finger(e, down, move, up)); }
  private turning(e: HTMLElement): void { let x = 0, y = 0; this.finger(e, (p) => { x = p.clientX; y = p.clientY; }, (p) => { this.c.look((p.clientX - x) * REACH, (p.clientY - y) * REACH); x = p.clientX; y = p.clientY; }, () => {}); }
}
