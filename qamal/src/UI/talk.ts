/** Talking to each other: what others say, marks of places in the picture, a line to write in, and the wheel of phrases. The wheel is the crown of a yurt: every phrase stands at the end of one of its poles. */
import type { Client } from '../Client/client.ts';
import type { Reason } from '../Game/economy.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Call, GameEvent } from '../Game/session.ts';
import type { SiteId } from '../Game/siege.ts';
import { lineOf, radioOf } from './boardMath.ts';
import { button, calm, el, press, put } from './dom.ts';
import { paidOf } from './hudMath.ts';
import { Lines, nameOf, sideOf } from './lines.ts';
import type { Mark } from './radar.ts';
import { shape, sign, type SignName } from './signs.ts';
import { glass } from './glass.ts';
import { metres } from './siegeMath.ts';
import { faint, flagsOf, Lean, phrasesOf, pinned, pinsOf, rimOf, seatOf, turned, type Flag, type Phrase } from './talkMath.ts';
import { say } from './text.ts';
import { LETTERS } from '../Game/words.ts';

/** Seconds for which a line stays, what somebody has written so many times as long; seconds for which the wheel waits for a tap. */
const LINE = 6, WRITTEN = 2, EARNED = 1.4, WAIT = 5;
export interface TalkDeeds { call(what: Call, site: SiteId | null): void; /** The player begins to write, or has done so. */ writes(on: boolean): void }
const ICON: Readonly<Record<Flag['kind'], SignName>> = { place: 'mark', foe: 'alarm', bomb: 'bomb', gun: 'lay' };
/** The crown: two rings with crossed bars in them, a pole to every phrase and short ones between. */
function crown(n: number): string {
  const line = (a: number, r0: number, r1: number, cls: string): string => { const x = Math.sin((a * Math.PI) / 180), y = -Math.cos((a * Math.PI) / 180), at = (r: number): string => `${(x * r).toFixed(1)} ${(y * r).toFixed(1)}`; return `<path class="${cls}" d="M${at(r0)}L${at(r1)}"/>`; }, few = 5 * n;
  // three bars each way, close together: spread over the ring they would be a globe
  const bars = [-8, 0, 8].flatMap((k) => { const w = Math.sqrt(35 * 35 - k * k).toFixed(1); return [`M-${w} ${k}H${w}`, `M${k} -${w}V${w}`]; }).join('');
  return `<svg class="crown" viewBox="-100 -100 200 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round">${Array.from({ length: few }, (_, i) => (i % 5 ? line((i * 360) / few, 49, 62, 'short') : '')).join('')}<circle r="42" stroke-width="5"/><circle r="35.500" stroke-width="1.600"/><path stroke-width="2.600" d="${bars}"/>${Array.from({ length: n }, (_, i) => line((i * 360) / n, 49, 93, 'pole')).join('')}</g></svg>`;
}

export class Talk {
  readonly radio: Lines; /** For fingers it lies over their buttons. */ readonly wheel = el('div', 'wheel'); private c: Client; private root: HTMLElement; private fingers: boolean; private deeds: TalkDeeds; private t = 0; private pins = el('div', 'pins'); private shown = new Map<number, { e: HTMLElement; far: HTMLElement; key: string }>();
  /** Under a hand that has not decided yet, or lying there for a tap. */ private state: 'shut' | 'held' | 'laid' = 'shut'; private lean = new Lean(); private list: Phrase[] = []; private at = -1; private until = 0;
  /** A line to write in, and who will read it. */ private form = el('form', 'writes'); private field = el('input'); private whom = button('whom', () => {}); private send = button('send', () => {}); private all = true; /** The match in which it was opened. */ private where: Match | null = null;
  constructor(c: Client, root: HTMLElement, fingers: boolean, deeds: TalkDeeds) {
    this.c = c; this.root = root; this.fingers = fingers; this.deeds = deeds; this.radio = new Lines('radio', fingers ? 3 : 5, LINE); this.pins.setAttribute('aria-hidden', 'true'); this.wheel.hidden = true; this.wheel.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); if (e.target === this.wheel) this.shut(false); }); root.append(this.pins, this.radio.root, this.form); if (!fingers) root.append(this.wheel);
    const { form, field, whom, send } = this; form.hidden = true; field.type = 'text'; field.maxLength = LETTERS; field.autocomplete = 'off'; field.spellcheck = false; field.enterKeyHint = 'send'; send.type = 'submit'; form.append(whom, field, send); form.addEventListener('submit', (e) => { e.preventDefault(); this.post(); });
    // while somebody writes, no key belongs to the game; a finger on a button takes nothing away from the line
    field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); if (e.key === 'Tab') this.turn(); else this.quit(); } }); form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget as Node | null)) this.quit(); }); for (const b of [whom, send]) for (const t of ['pointerdown', 'mousedown']) b.addEventListener(t, (e) => e.preventDefault()); press(whom, () => this.turn()); if (fingers) press(send, () => this.post());
  }
  /** Another session begins, or another language. */
  clear(): void { this.radio.clear(); this.pins.replaceChildren(); this.shown.clear(); this.shut(false); this.quit(); }

  on(e: Extract<GameEvent, { type: 'radio' | 'chat' }>): void { const m = this.c.match; if (e.type === 'chat') this.radio.keep(this.t, WRITTEN, 'chat', e.all && m?.me.team ? sign('globe') : null, e.who.dead > 0 ? sign('skull') : null, el('b', sideOf(e.who.team), nameOf(e.who)), e.text); else if (m && m.me.team && e.who.team === m.me.team) this.hear(e.who, lineOf(e, m.map)); }
  /** What the player has got or lost, and what for. It stands among what the others say, and as there the newest is the lowest. */
  paid(sum: number, why: Reason): void { const l = paidOf(sum, why); this.radio.keep(this.t, EARNED, l.kind, el('b', '', l.sum), say(l.words)); }
  hear(f: Fighter, words: string): void { this.radio.add(this.t, '', el('b', sideOf(f.team), nameOf(f)), words); }

  // ---------------------------------------------------------------- writing
  get writing(): boolean { return !this.form.hidden; }
  /** Opens the line, for everybody or for the own side; false when nobody would read it. */
  write(all: boolean): boolean {
    const m = this.c.match, { form, field } = this; if (!m?.chats) return false; this.shut(false); this.whom.hidden = !m.me.team; this.all = !all; this.turn(); field.placeholder = say('chatHere'); field.setAttribute('aria-label', say('chatHere')); this.send.replaceChildren(this.fingers ? say('chatSend') : el('kbd', '', 'Enter')); field.value = ''; form.hidden = false; this.where = m; this.deeds.writes(true); field.focus({ preventScroll: true }); return true;
  }
  private turn(): void { this.all = !this.all; this.whom.replaceChildren(this.all ? sign('globe') : '', say(this.all ? 'chatAll' : 'chatOwn'), ...(this.fingers ? [] : [el('kbd', '', 'Tab')])); this.whom.className = `whom ${this.all ? '' : sideOf(this.c.match?.me.team ?? 0)}`; }
  /** An empty line only closes; one that comes too soon after the last, or that nobody would hear just now, shakes and stays. A tap on the button also submits the form: that counts once. */
  private post(): void { if (!this.writing) return; const v = this.field.value; if (!v.trim() || this.c.match?.write(v, this.all)) this.quit(); else this.form.animate(calm() ? [{ opacity: 0.4 }, { opacity: 1 }] : [{ translate: '-6px' }, { translate: '5px' }, { translate: '-3px' }, { translate: '0' }], { duration: 240 }); }
  quit(): void { if (this.form.hidden) return; this.form.hidden = true; this.field.blur(); this.deeds.writes(false); }

  // ---------------------------------------------------------------- the wheel
  get open(): boolean { return this.state !== 'shut'; }
  /** Opens it under the hand; false when there is nobody to speak to. `laid`: it waits for a tap at once. */
  show(laid = false): boolean {
    const m = this.c.match, l = m ? phrasesOf(m) : []; if (!m || !l.length) return false; if (this.open) return true; this.state = laid ? 'laid' : 'held'; this.until = this.t + WAIT; this.lean.clear(); this.list = l; this.at = -1; this.wheel.innerHTML = crown(l.length); this.wheel.className = `wheel ${sideOf(m.me.team)}${laid ? ' laid' : ''}`;
    l.forEach((p, i) => { const { x, y, side } = seatOf(i, l.length), b = button(`say ${side < 0 ? 'l' : side > 0 ? 'r' : 'm'}`, () => {}, this.fingers ? null : el('kbd', '', String(i + 1)), el('span', '', say(radioOf(p.what), p.site ?? ''))); b.style.setProperty('--x', x.toFixed(3)); b.style.setProperty('--y', y.toFixed(3)); press(b, () => { if (this.state === 'laid') this.choose(i); }); this.wheel.append(b); });
    if (this.fingers && m.chats) { const b = button('write', () => {}, sign('speech')); b.setAttribute('aria-label', say('chatWrite')); press(b, () => { if (this.state === 'laid') this.write(true); }); this.wheel.append(b); }
    this.wheel.hidden = false; this.root.classList.add('talks'); if (!this.fingers) this.c.controls.turns = (dx, dy) => this.push(dx, dy); if (!calm()) this.wheel.animate([{ opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1 }], { duration: 110, easing: 'ease-out' }); return true;
  }
  /** The hand goes on by so much. */
  push(dx: number, dy: number): void { if (this.state !== 'held') return; this.lean.push(dx, dy); this.light(this.lean.at(this.list.length)); }
  private light(i: number): void { if (i === this.at) return; this.at = i; const poles = this.wheel.querySelectorAll('.pole'), says = this.wheel.querySelectorAll('.say'); poles.forEach((p, k) => p.classList.toggle('on', k === i)); says.forEach((p, k) => p.classList.toggle('on', k === i)); }
  /** The hand lets go: what it means is said. A finger that has chosen nothing may still tap on something. */
  drop(): void { if (this.state !== 'held') return; if (this.at >= 0) this.choose(this.at); else if (this.fingers) { this.state = 'laid'; this.until = this.t + WAIT; this.wheel.classList.add('laid'); } else this.shut(false); }
  /** Keys while it is open. */
  key(code: string): boolean { if (!this.open) return false; const n = +(/^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1] ?? 0); if (!n) return false; if (this.list[n - 1]) this.choose(n - 1); return true; }
  private choose(i: number): void { const p = this.list[i]!; this.shut(false); this.deeds.call(p.what, p.site); }
  /** Closes it; `say`: with what the hand means. */
  shut(say: boolean): void { if (say) { this.drop(); return; } if (this.state === 'shut') return; this.state = 'shut'; this.wheel.hidden = true; this.wheel.replaceChildren(); this.root.classList.remove('talks'); this.c.controls.turns = null; }

  // ---------------------------------------------------------------- marks
  frame(dt: number, m: Match | null): void {
    this.t += dt; this.radio.frame(this.t); if (this.open && (!m || !m.speaks(m.me) || (this.state === 'laid' && this.t > this.until))) this.shut(false); if (this.writing && m !== this.where) this.quit(); /* friends may be silent for a moment: what is written stays */ const l = m && m.phase !== 'end' ? flagsOf(m) : []; if (!l.length && !this.shown.size) return;
    for (const [id, o] of this.shown) if (!l.some((f) => f.id === id)) { o.e.remove(); this.shown.delete(id); } const { cam } = this.c.first, a = this.c.g.aspect;
    for (const f of l) {
      const key = `${f.kind} ${f.w} ${f.p.x} ${f.p.y} ${f.p.z}`; let o = this.shown.get(f.id); if (o?.key !== key) { o?.e.remove(); this.shown.set(f.id, (o = this.pin(f, key))); } const s = pinned(cam, a, f.p, this.fingers ? rimOf(a) : undefined), { style } = o.e; o.e.classList.toggle('out', s.out !== null); o.e.classList.toggle('turned', s.out === null && turned(s.x, glass.w)); /* whoever has pointed at something knows where it is */ o.e.hidden = f.me && s.out !== null; if (s.out !== null) { style.setProperty('--way', `${s.out.toFixed(0)}deg`); o.e.classList.toggle('low', Math.abs(s.out) > 110); }
      put(o.far, say('metres', metres(s.d))); style.opacity = (Math.min(1, f.left * 2) * (s.out === null ? faint(s.x, s.y, a) : 1)).toFixed(2); style.transform = `translate(${(s.x * glass.w).toFixed(1)}px, ${(s.y * glass.h).toFixed(1)}px)`;
    }
  }
  private pin(f: Flag, key: string): { e: HTMLElement; far: HTMLElement; key: string } { const far = el('span'), b = el('b', '', sign(ICON[f.kind])), e = el('div', `pin ${f.kind}`, el('i'), b, el('small', '', f.w ? shape(f.w) : f.me ? null : el('em', '', f.name || say('friend')), far)); this.pins.append(e); if (!calm()) b.animate([{ scale: 1.9, opacity: 0 }, { scale: 0.92, opacity: 1, offset: 0.7 }, { scale: 1 }], { duration: 240, easing: 'ease-out' }); return { e, far, key }; }
  marks(m: Match): Mark[] { return m.phase === 'end' ? [] : pinsOf(flagsOf(m)); }
}
