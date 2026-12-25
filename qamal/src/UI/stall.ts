/** The stall as a page over the game: five columns of things, bought with a tap, a click or two digits, for oneself or for somebody of the own side. */
import { HU_MM } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Loadout, Ware } from '../Game/shop.ts';
import type { Action } from '../Input/keys.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';
import { button, el, press, put } from './dom.ts';
import { doing, keyOf } from './keyNames.ts';
import { nameOf } from './lines.ts';
import { shape, sign } from './signs.ts';
import { Digits, mainOf, matesOf, needy, stallOf, tap, wordsOf, type Stall as View, type Tile } from './stallMath.ts';
import { nameFor, number, say, type TextKey } from './text.ts';

const PLANS: Readonly<Record<NonNullable<View['plan']>, TextKey>> = { pistol: 'pistol', eco: 'eco', force: 'force', full: 'fullBuy', last: 'last' }, WHY: Partial<Record<NonNullable<Tile['why']>, TextKey>> = { money: 'whyMoney', full: 'whyFull', own: 'whyOwn', have: 'whyHave' };
/** Seconds between two looks at what has changed, and when the time that is left turns red. */
const EVERY = 0.1, SHORT = 8;
/** Milliseconds for which a thing says why it cannot be had. */
const REFUSES = 1500;
/** What something from the stall is called. */
export const wareName = (id: Ware): string => (isWeapon(id) ? nameFor(weapon(id)) : say(id as 'vest' | 'helmet' | 'tools'));
export const cash = (n: number): string => `$${n}`;
export interface StallDeeds { buy(id: Ware): boolean; sell(id: Ware): boolean; /** Buys a gun for somebody of the own side. */ gift(o: Fighter, id: Ware): boolean; /** What the player wants to have in the stall. */ loadout(): Loadout; /** The player needs no more time. */ ready(): void; close(): void; signal(kind: 'press'): void }
interface Shown { root: HTMLElement; main: HTMLButtonElement; undo: HTMLButtonElement; price: HTMLElement; many: HTMLElement; /** Why it cannot be had. */ why: HTMLElement }
interface Chip { root: HTMLButtonElement; name: HTMLElement; money: HTMLElement; gun: HTMLElement }
/** Things that are taken all at once. */
type Lot = 'kit' | 'again';

export class Stall {
  readonly root = el('section', 'stall'); private deeds: StallDeeds; private touch: boolean; private digits = new Digits(); private view: View | null = null; /** What the page has been built for. */ private built = ''; private next = 0; private m: Match | null = null; /** Who is to have what is bought; null for the player. */ private mate: Fighter | null = null; /** Signs of keys, and what these do. */ private caps: [HTMLElement, Action][] = [];
  private money = el('b', 'cash'); private plan = el('span', 'plan'); private least = el('span', 'least'); private left = el('b', 'left'); private lots: Record<Lot, { root: HTMLButtonElement; word: HTMLElement; cost: HTMLElement }>; private forWord = el('span'); private give: HTMLButtonElement; private mates = el('div', 'mates'); private chips = new Map<Fighter, Chip>(); private go = el('button', 'ready'); private shut = el('button', 'shut', sign('back')); private shelves = el('div', 'shelves'); private tiles = new Map<Ware, Shown>(); private heads: HTMLElement[] = [];
  constructor(deeds: StallDeeds, touch: boolean) {
    this.deeds = deeds; this.touch = touch; this.root.hidden = true; this.root.setAttribute('role', 'dialog'); const key = (a: Action): HTMLElement | null => { if (touch) return null; const e = el('kbd'); this.caps.push([e, a]); return e; };
    const lot = (w: Lot): Stall['lots'][Lot] => { const word = el('span'), cost = el('b', 'cash'); return { root: el('button', w, key(w), w === 'again' ? sign('again') : null, word, cost), word, cost }; }; this.lots = { kit: lot('kit'), again: lot('again') }; this.give = el('button', 'give', key('drop'), sign('people'), this.forWord);
    for (const [b, act] of [[this.lots.kit.root, () => this.take('kit')], [this.lots.again.root, () => this.take('again')], [this.give, () => this.turnTo(this.mate ? null : this.first())], [this.go, () => deeds.ready()], [this.shut, () => deeds.close()]] as const) { b.type = 'button'; press(b, () => { deeds.signal('press'); act(); }); }
    this.root.append(el('header', '', this.shut, el('div', 'purse', this.money, this.plan, this.least), this.left, this.give, this.mates, this.lots.again.root, this.lots.kit.root, this.go), this.shelves);
  }
  get open(): boolean { return !this.root.hidden; }
  show(m: Match, f: Fighter): void { this.digits.back(); this.mate = null; this.root.hidden = false; this.frame(m, f, 0); }
  hide(): void { this.root.hidden = true; this.view = this.m = this.mate = null; this.next = 0; }
  /** Another language was chosen, or other keys. */
  relabel(): void { this.built = ''; this.chips.clear(); for (const [e, a] of this.caps) put(e, keyOf(a)); }

  /** Call for every picture while it is open; `t` is any clock in seconds. */
  frame(m: Match, f: Fighter, t: number): void {
    if (!this.open || (t && t < this.next)) return; this.next = t + EVERY; this.m = m; const all = m.warm ? [] : matesOf(m, f); if (this.mate && !all.includes(this.mate)) this.mate = null; const v = (this.view = stallOf(m, f, this.deeds.loadout(), this.mate)); if (!v) return; const key = v.columns.map((c) => c.tiles.map((x) => x.id).join()).join(); if (key !== this.built) { this.built = key; this.build(v); }
    put(this.money, cash(v.money)); put(this.plan, v.plan ? say(PLANS[v.plan]) : ''); put(this.least, v.next === null ? '' : say('stallNext', cash(v.next))); put(this.left, v.left === null ? '' : say('stallLeft', Math.ceil(v.left))); this.left.classList.toggle('short', v.left !== null && v.left < SHORT);
    for (const w of ['kit', 'again'] as const) { const o = this.lots[w], b = v[w]; o.root.hidden = !!this.mate || !b.list.length || (w === 'again' && b.list.join() === v.kit.list.join()); put(o.cost, cash(b.cost)); } this.go.hidden = !!this.mate || !['ready', 'warm'].includes(m.siege!.stage) || f.ready;
    this.give.hidden = !all.length; this.give.setAttribute('aria-pressed', String(!!this.mate)); this.mates.hidden = !this.mate; if (this.mate) this.crowd(m, all);
    for (const c of v.columns) for (const x of c.tiles) this.paint(this.tiles.get(x.id)!, x); this.heads.forEach((h, i) => h.classList.toggle('on', this.digits.column === i + 1));
  }
  private build(v: View): void {
    this.tiles.clear(); this.heads = []; this.root.setAttribute('aria-label', say('stall')); this.shut.setAttribute('aria-label', say('stallClose')); put(this.lots.kit.word, say('stallKit')); put(this.lots.again.word, say('stallAgain')); this.lots.again.root.title = say('stallAgain'); this.give.title = say('stallMate'); put(this.forWord, say('stallMate')); this.give.setAttribute('aria-label', say('stallMate')); put(this.go, say('stallReady'));
    this.shelves.replaceChildren(...v.columns.map((c, i) => { const h = el('h3', '', this.touch ? null : el('kbd', '', String(i + 1)), say(c.id)); this.heads.push(h); return el('section', 'shelf', h, ...c.tiles.map((x) => this.tile(x))); }));
  }
  private tile(x: Tile): HTMLElement {
    const price = el('span', 'cash'), many = el('i', 'many'), name = wareName(x.id), [word, bore] = wordsOf(name), fast = x.speed === null ? null : number((x.speed * HU_MM) / 1000, 1), pace = fast === null ? null : el('small', 'pace', sign('run'), fast), prize = x.reward === null ? null : el('small', 'prize', sign('skull'), cash(x.reward)), why = el('span', 'why'), main = el('button', 'main', shape(x.id), el('b', '', word, bore ? el('i', 'bore', bore) : null), price), undo = button('undo', () => {}, sign('undo')), root = el('div', 'ware', main, pace, prize, many, why, undo, this.touch ? null : el('kbd', '', String(x.key))); main.type = 'button'; main.dataset.id = x.id; undo.setAttribute('aria-label', `${say('giveBack')}: ${name}`); if (fast !== null) pace!.setAttribute('aria-label', say('stallPace', fast)); prize?.setAttribute('aria-label', say('stallPrize', cash(x.reward!))); why.ariaHidden = 'true';
    press(main, () => this.tap(x.id)); press(undo, () => this.back(x.id)); main.addEventListener('contextmenu', (e) => { e.preventDefault(); this.back(x.id); }); this.tiles.set(x.id, { root, main, undo, price, many, why }); return root;
  }
  private paint(o: Shown, x: Tile): void {
    const has = x.why === 'have', why = x.why && WHY[x.why]; o.root.className = `ware${x.many ? ' has' : ''}${x.why === 'money' ? ' dear' : ''}${x.why === 'full' || x.why === 'own' ? ' none' : ''}`; if (!has) put(o.price, cash(x.price)); else if (!o.price.firstElementChild) o.price.replaceChildren(sign('check')); if (why) o.main.setAttribute('aria-description', say(why)); else o.main.removeAttribute('aria-description'); put(o.many, x.many > 1 ? `×${x.many}` : ''); o.undo.hidden = !x.back; o.main.setAttribute('aria-disabled', String(!tap(x))); o.main.title = why && !has ? say(why) : '';
  }

  // ---------------------------------------------------------------- for somebody else
  private first(): Fighter | null { return this.m && needy(this.m, this.m.me); }
  private turnTo(o: Fighter | null): void { this.mate = o; this.next = 0; }
  /** The own side: who they are, what they can pay themselves, and what they hold. */
  private crowd(m: Match, l: readonly Fighter[]): void {
    if (l.length !== this.chips.size || l.some((o) => !this.chips.has(o))) { this.chips.clear(); this.mates.replaceChildren(...l.map((o) => { const name = el('b', '', nameOf(o)), money = el('span', 'cash'), gun = el('i', 'gun'), root = el('button', 'mate', name, money, gun); root.type = 'button'; press(root, () => { this.deeds.signal('press'); this.turnTo(o); }); this.chips.set(o, { root, name, money, gun }); return root; })); }
    for (const [o, c] of this.chips) { const id = mainOf(m, o) ?? ''; c.root.setAttribute('aria-pressed', String(o === this.mate)); put(c.money, cash(o.money)); if (c.gun.dataset.id !== id) { c.gun.dataset.id = id; c.gun.replaceChildren(...(id ? [shape(id)] : [])); } }
  }

  // ---------------------------------------------------------------- deeds
  private of(id: Ware): Tile | undefined { return this.view?.columns.flatMap((c) => c.tiles).find((t) => t.id === id); }
  /** What is not possible: the thing that was meant shakes its head and says why. */
  private no(id: Ware): void { const o = this.tiles.get(id), x = this.of(id)?.why, why = x && WHY[x]; if (!o) return; o.root.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], 160); if (!why) return; put(o.why, say(why)); o.why.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], REFUSES); }
  private tap(id: Ware): void { const t = this.of(id), what = t && tap(t); if (!what || !(this.mate ? this.deeds.gift(this.mate, id) : what === 'buy' ? this.deeds.buy(id) : this.deeds.sell(id))) this.no(id); this.next = 0; }
  private back(id: Ware): void { if (!this.of(id)?.back || !this.deeds.sell(id)) this.no(id); this.next = 0; }
  /** Everything at once that suits the plan, or that was bought last time. */
  private take(w: Lot): void { if (!this.mate) for (const id of this.view?.[w].list ?? []) this.deeds.buy(id); this.next = 0; }
  /** The same while it is shut. */
  quick(m: Match, w: Lot): void { this.deeds.signal('press'); for (const id of stallOf(m, m.me, this.deeds.loadout())?.[w].list ?? []) this.deeds.buy(id); }

  /** Keys while it is open; true when it has used one. Those with which one walks go on to the game. */
  key(code: string): boolean {
    if (!this.open) return false; this.next = 0; if (/^(Digit|Numpad)\d$/.test(code) && this.view) { const id = this.digits.press(code, this.view); this.deeds.signal('press'); if (id) this.tap(id); return true; }
    if (code === 'Escape' || code === 'Backspace') { if (!this.digits.back()) { if (this.mate) this.mate = null; else this.deeds.close(); } return true; } if (code === 'Enter' || code === 'NumpadEnter') { if (this.go.hidden) this.deeds.close(); else this.deeds.ready(); return true; }
    const a = doing(code); if (a === 'stall') { this.deeds.close(); return true; } if (a === 'kit' || a === 'again') { this.deeds.signal('press'); this.take(a); return true; } if (a !== 'drop') return false;
    const l = this.give.hidden || !this.m ? [] : matesOf(this.m, this.m.me); if (l.length) { this.deeds.signal('press'); this.turnTo(this.mate ? l[(l.indexOf(this.mate) + 1) % l.length]! : this.first()); } return true;
  }
}
