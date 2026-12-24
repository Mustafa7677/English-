/** The stall as a page over the game: five columns of things, bought with a tap, a click or two digits. */
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Ware } from '../Game/shop.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';
import { button, el, press, put } from './dom.ts';
import { shape, sign } from './signs.ts';
import { Digits, stallOf, tap, type Stall as View, type Tile } from './stallMath.ts';
import { nameFor, say, type TextKey } from './text.ts';

const PLANS: Readonly<Record<NonNullable<View['plan']>, TextKey>> = { pistol: 'pistol', eco: 'eco', force: 'force', full: 'fullBuy', last: 'last' };
/** Seconds between two looks at what has changed, and when the time that is left turns red. */
const EVERY = 0.1, SHORT = 8;
/** What something from the stall is called. */
export const wareName = (id: Ware): string => (isWeapon(id) ? nameFor(weapon(id)) : say(id as 'vest' | 'helmet' | 'tools'));
export const cash = (n: number): string => `$${n}`;
export interface StallDeeds { buy(id: Ware): boolean; sell(id: Ware): boolean; /** The player needs no more time. */ ready(): void; close(): void; signal(kind: 'press'): void }
interface Shown { root: HTMLElement; main: HTMLButtonElement; undo: HTMLButtonElement; price: HTMLElement; many: HTMLElement }

export class Stall {
  readonly root = el('section', 'stall'); private deeds: StallDeeds; private touch: boolean; private digits = new Digits(); private view: View | null = null; /** What the page has been built for. */ private built = ''; private next = 0;
  private money = el('b', 'cash'); private plan = el('span', 'plan'); private left = el('b', 'left'); private word = el('span'); private cost = el('b', 'cash'); private kit = el('button', 'kit', this.word, this.cost); private go = el('button', 'ready'); private shut = el('button', 'shut', sign('back')); private shelves = el('div', 'shelves'); private tiles = new Map<Ware, Shown>(); private heads: HTMLElement[] = [];
  constructor(deeds: StallDeeds, touch: boolean) {
    this.deeds = deeds; this.touch = touch; this.root.hidden = true; this.root.setAttribute('role', 'dialog'); for (const [b, act] of [[this.kit, () => this.take()], [this.go, () => deeds.ready()], [this.shut, () => deeds.close()]] as const) { b.type = 'button'; press(b, () => { deeds.signal('press'); act(); }); }
    this.root.append(el('header', '', this.shut, el('div', 'purse', this.money, this.plan), this.left, this.kit, this.go), this.shelves);
  }
  get open(): boolean { return !this.root.hidden; }
  show(m: Match, f: Fighter): void { this.digits.back(); this.root.hidden = false; this.frame(m, f, 0); }
  hide(): void { this.root.hidden = true; this.view = null; this.next = 0; }
  /** Another language was chosen. */
  relabel(): void { this.built = ''; }

  /** Call for every picture while it is open; `t` is any clock in seconds. */
  frame(m: Match, f: Fighter, t: number): void {
    if (!this.open || (t && t < this.next)) return; this.next = t + EVERY; const v = (this.view = stallOf(m, f)); if (!v) return; const key = v.columns.map((c) => c.tiles.map((x) => x.id).join()).join(); if (key !== this.built) { this.built = key; this.build(v); }
    put(this.money, cash(v.money)); put(this.plan, v.plan ? say(PLANS[v.plan]) : ''); put(this.left, v.left === null ? '' : say('stallLeft', Math.ceil(v.left))); this.left.classList.toggle('short', v.left !== null && v.left < SHORT); this.kit.hidden = !v.kit.list.length; put(this.cost, cash(v.kit.cost)); this.go.hidden = !['ready', 'warm'].includes(m.siege!.stage) || f.ready;
    for (const c of v.columns) for (const x of c.tiles) this.paint(this.tiles.get(x.id)!, x); this.heads.forEach((h, i) => h.classList.toggle('on', this.digits.column === i + 1));
  }
  private build(v: View): void {
    this.tiles.clear(); this.heads = []; this.root.setAttribute('aria-label', say('stall')); this.shut.setAttribute('aria-label', say('stallClose')); put(this.word, say('stallKit')); put(this.go, say('stallReady'));
    this.shelves.replaceChildren(...v.columns.map((c, i) => { const h = el('h3', '', this.touch ? null : el('kbd', '', String(i + 1)), say(c.id)); this.heads.push(h); return el('section', 'shelf', h, ...c.tiles.map((x) => this.tile(x))); }));
  }
  private tile(x: Tile): HTMLElement {
    const price = el('span', 'cash'), many = el('i', 'many'), name = wareName(x.id), main = el('button', 'main', shape(x.id), el('b', '', name), price), undo = button('undo', () => {}, sign('undo')), root = el('div', 'ware', main, many, undo, this.touch ? null : el('kbd', '', String(x.key))); main.type = 'button'; main.dataset.id = x.id; undo.setAttribute('aria-label', `${say('giveBack')}: ${name}`);
    press(main, () => this.tap(x.id)); press(undo, () => this.back(x.id)); main.addEventListener('contextmenu', (e) => { e.preventDefault(); this.back(x.id); }); this.tiles.set(x.id, { root, main, undo, price, many }); return root;
  }
  private paint(o: Shown, x: Tile): void {
    const has = x.why === 'have'; o.root.className = `ware${x.many ? ' has' : ''}${x.why === 'money' ? ' dear' : ''}${x.why === 'full' ? ' none' : ''}`; if (!has) put(o.price, cash(x.price)); else if (!o.price.firstElementChild) o.price.replaceChildren(sign('check')); if (has) o.main.setAttribute('aria-description', say('whyHave')); else o.main.removeAttribute('aria-description'); put(o.many, x.many > 1 ? `×${x.many}` : ''); o.undo.hidden = !x.back; o.main.setAttribute('aria-disabled', String(!tap(x))); o.main.title = x.why === 'money' ? say('whyMoney') : x.why === 'full' ? say('whyFull') : '';
  }
  private of(id: Ware): Tile | undefined { return this.view?.columns.flatMap((c) => c.tiles).find((t) => t.id === id); }
  /** What is not possible: the thing that was meant shakes its head. */
  private no(id: Ware): void { this.tiles.get(id)?.root.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], 160); }
  private tap(id: Ware): void { const t = this.of(id), what = t && tap(t); if (!what || !(what === 'buy' ? this.deeds.buy(id) : this.deeds.sell(id))) this.no(id); this.next = 0; }
  private back(id: Ware): void { if (!this.of(id)?.back || !this.deeds.sell(id)) this.no(id); this.next = 0; }
  /** Everything at once that suits the plan. */
  private take(): void { for (const id of this.view?.kit.list ?? []) this.deeds.buy(id); this.next = 0; }

  /** Keys while it is open; true when it has used one. Those with which one walks go on to the game. */
  key(code: string): boolean {
    if (!this.open) return false; this.next = 0; if (code === 'KeyB') { this.deeds.close(); return true; } if (code === 'Escape' || code === 'Backspace') { if (!this.digits.back()) this.deeds.close(); return true; }
    if (code === 'Enter' || code === 'NumpadEnter') { if (this.go.hidden) this.deeds.close(); else this.deeds.ready(); return true; } if (!/^(Digit|Numpad)\d$/.test(code) || !this.view) return false;
    const id = this.digits.press(code, this.view); this.deeds.signal('press'); if (id) this.tap(id); return true;
  }
}
