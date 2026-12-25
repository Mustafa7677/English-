/** The page of the weapons: which five of each kind stand in the stall of a side, and what one takes along where nothing is bought. */
import { kindFor, type Settings } from '../Client/settings.ts';
import { HU_MM } from '../Config/index.ts';
import { exchange, type Ware } from '../Game/shop.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { weapon } from '../Weapons/defs.ts';
import { button, el } from './dom.ts';
import type { Gallery } from './gallery.ts';
import { boardOf, frontOf, heldBy, partners, RACK, shelfOf, type View } from './outfitMath.ts';
import { sign } from './signs.ts';
import { cash } from './stall.ts';
import { language, number, say, type TextKey } from './text.ts';

export interface OutfitDeeds { change(s: Partial<Settings>): void; /** Takes a weapon along at once. */ take(id: string): void }
/** So far a finger or the mouse has to go before a gun comes along, CSS pixels. */
const PULL = 9;
/** So much has to be free between the shelves and the words for somebody to be seen there, CSS pixels. */
const ROOM = 60;

export class Outfit {
  /** Whose stall is on the page; null until it has been opened once. */ private view: View | null = null; private s: Settings; private d: OutfitDeeds; private gallery: Gallery; private box = el('div', 'guns'); private about = el('section', 'panel'); /** The weapon that is looked at. */ private shown = ''; /** The player chooses with what it changes places. */ private asks = false; /** Nothing has been touched yet: a small screen explains the page then instead of the weapon. */ private tells = true; /** The middle of what the page leaves free, -1 at the left edge of the screen to 1 at the right one; null where it leaves nothing. */ gap: number | null = null; private tail: () => Node | null = () => null; /** A gun that is being moved to another place. */ private pull: { id: Ware; x: number; y: number; ghost: HTMLElement | null } | null = null; /** What has just changed places. */ private fresh: readonly Ware[] = []; private late = false; /** The page is as wide as it was; the drawings may have to be made anew. */ onSize: () => void = () => {};
  constructor(s: Settings, d: OutfitDeeds, gallery: Gallery) {
    this.s = s; this.d = d; this.gallery = gallery; const { box } = this; box.addEventListener('pointerdown', (e) => this.grab(e)); box.addEventListener('pointermove', (e) => this.move(e)); box.addEventListener('pointerup', (e) => this.drop(e)); box.addEventListener('pointercancel', () => this.let()); box.addEventListener('dragstart', (e) => e.preventDefault());
  }
  /** What the two people behind the page hold, and which of them has what is looked at. */
  get held(): [Ware, Ware] { return heldBy(this.view ?? 0, this.shown || this.s.primary, this.s); } get front(): number { return frontOf(this.view ?? 0, this.shown); }
  /** The page has got its size. */
  measure(): void { const a = this.box.getBoundingClientRect(), b = this.about.getBoundingClientRect(); this.gap = b.left - a.right > ROOM ? (a.right + b.left) / innerWidth - 1 : null; }
  /** `tail`: what stands below the words, if anything does. `side`: the stall that is wanted first. */
  open(side: View | null, tail: () => Node | null): Node[] { this.tail = tail; if (side !== null || this.view === null) this.view = side ?? (kindFor(this.s.mode) ? ATTACK : 0); this.look(this.view); return [this.box, this.about]; }
  private look(v: View): void { this.view = v; this.asks = false; this.tells = true; this.fresh = []; const at = v ? boardOf(this.s.loadout, v).shelves[2]!.wares : [this.s.primary, this.s.sidearm]; if (!at.includes(this.shown)) this.shown = v ? at.find((id) => id === (v === ATTACK ? 'qasqyr' : 'sunqar')) ?? at[0]! : this.s.primary; this.draw(); }

  // ---------------------------------------------------------------- the shelves
  private draw(): void {
    const { box, view } = this; box.className = `guns ${view ? 'stalls' : 'rack'}`; const focus = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.id : null;
    if (view) { const b = boardOf(this.s.loadout, view); box.replaceChildren(...b.shelves.map((s) => el('section', 'bay', el('h3', '', say(s.id)), ...s.wares.map((id) => this.tile(id)))), el('section', 'bay store', el('h3', '', say('store')), ...b.store.map((x) => this.tile(x.ware)))); } else box.replaceChildren(...(['primary', 'sidearm'] as const).flatMap((k) => [el('h3', '', say(k)), ...RACK[k].map((id) => this.tile(id))]));
    if (focus) box.querySelector<HTMLElement>(`[data-id=${focus}]`)?.focus({ preventScroll: true }); this.mark(); this.words(); this.onSize();
  }
  private tile(id: Ware): HTMLButtonElement { const w = weapon(id), b = button('gun', () => this.tap(id), this.gallery.of(id), el('span', '', w.name), this.view ? el('i', 'cash', cash(w.price)) : null); b.dataset.id = id; if (id === this.shown) b.dataset.start = ''; if (this.fresh.includes(id)) b.classList.add('fresh'); return b; }
  /** Shows what is chosen, and with what it can change places. */
  private mark(): void {
    const { view, shown, s } = this, can = view && (this.asks || this.pull?.ghost) ? partners(s.loadout, view, this.pull?.ghost ? this.pull.id : shown) : null; this.box.classList.toggle('asks', !!can);
    this.box.querySelectorAll<HTMLElement>('.gun').forEach((g) => { const id = g.dataset.id!; g.classList.toggle('seen', id === shown); g.classList.toggle('fits', !!can?.includes(id)); if (!view) g.setAttribute('aria-pressed', String(id === s.primary || id === s.sidearm)); });
  }
  private tap(id: Ware): void {
    if (this.late) return; const { view } = this; this.tells = false; if (!view) { this.shown = id; this.d.take(id); } else if (this.asks && id !== this.shown && partners(this.s.loadout, view, this.shown).includes(id)) { this.swap(this.shown, id); return; } else { this.asks = false; this.shown = id; } this.mark(); this.words();
  }
  private swap(a: Ware, b: Ware): void { const { view } = this, shelf = shelfOf(a); if (!view || !shelf) return; this.asks = this.tells = false; this.fresh = [a, b]; this.shown = a; this.d.change({ loadout: exchange(this.s.loadout, view, shelf, a, b) }); this.draw(); this.fresh = []; }

  // ---------------------------------------------------------------- a gun can also be moved to its place
  private grab(e: PointerEvent): void { const g = (e.target as Element).closest<HTMLElement>('.gun'); this.late = false; if (!this.view || !g || e.button) return; this.pull = { id: g.dataset.id!, x: e.clientX, y: e.clientY, ghost: null }; }
  private move(e: PointerEvent): void {
    const p = this.pull; if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!p.ghost) { if (Math.hypot(dx, dy) < PULL) return; const g = this.box.querySelector<HTMLElement>(`[data-id=${p.id}]`)!, r = g.getBoundingClientRect(), one = this.gallery.of(p.id), c = el('canvas'); c.width = one.width; c.height = one.height; c.style.cssText = one.style.cssText; c.getContext('2d')?.drawImage(one, 0, 0); p.ghost = el('div', 'gun ghost', c); p.ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; this.box.append(p.ghost); this.box.setPointerCapture(e.pointerId); this.asks = this.tells = false; this.shown = p.id; this.mark(); this.words(); }
    p.ghost.style.translate = `${dx}px ${dy}px`; const at = this.over(e); this.box.querySelectorAll('.gun').forEach((g) => g.classList.toggle('over', g === at));
  }
  /** The place under the finger, if what is moved fits there. */
  private over(e: PointerEvent): HTMLElement | null { const g = document.elementsFromPoint(e.clientX, e.clientY).map((x) => x.closest<HTMLElement>('.gun:not(.ghost)')).find((x) => x) ?? null; return g?.classList.contains('fits') ? g : null; }
  private drop(e: PointerEvent): void { const p = this.pull; if (!p?.ghost) { this.pull = null; return; } const at = this.over(e)?.dataset.id; this.let(); this.late = true; setTimeout(() => { this.late = false; }, 60); if (at) this.swap(p.id, at); }
  private let(): void { const g = this.pull?.ghost; this.pull = null; if (!g) return; g.remove(); this.box.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); this.mark(); }

  // ---------------------------------------------------------------- the words beside them
  private words(): void {
    const { view, shown } = this, w = weapon(shown), fact = (key: TextKey, v: string): HTMLElement => el('div', '', el('dt', '', say(key)), el('dd', '', v)), hits = w.pellets > 1 ? `${w.pellets} × ${w.damage}` : String(w.damage), pick = (v: View, name: string, ...inside: Node[]): HTMLButtonElement => { const b = button(v ? (v === ATTACK ? 'att' : 'def') : '', () => this.look(v), ...inside); b.dataset.view = String(v); b.setAttribute('aria-pressed', String(v === view)); b.setAttribute('aria-label', name); b.title = name; return b; };
    const whose = el('div', 'choice whose', pick(ATTACK, say('att'), sign('att')), pick(DEFEND, say('def'), sign('def')), pick(0, say('otherModes'), el('span', '', say('otherModes')))); whose.setAttribute('role', 'group'); whose.setAttribute('aria-label', say('whoseStall'));
    const stored = !!view && boardOf(this.s.loadout, view).store.some((x) => x.ware === shown), can = !!view && partners(this.s.loadout, view, shown).length > 0, act = can ? button('row swap', () => { this.asks = !this.asks; this.tells = false; this.mark(); this.words(); /* on an upright phone they stand below */ this.box.querySelector('.fits')?.scrollIntoView({ block: 'nearest' }); }, say(this.asks ? 'cancel' : stored ? 'intoStall' : 'swapPlaces')) : null; act?.setAttribute('aria-pressed', String(this.asks)); const focus = this.about.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null, was = focus?.dataset.view ?? (focus?.classList.contains('swap') ? 'swap' : null);
    this.about.classList.toggle('tells', this.tells || this.asks); this.about.replaceChildren(whose, el('div', 'name', el('h2', '', w.name), ...(act ? [act] : [])), el('p', 'lead info', `${say(w.type)}. ${say(w.info)}`), el('dl', 'facts', ...(view ? [fact('price', cash(w.price))] : []), fact('damage', hits), fact('magazine', String(w.mag)), fact('rate', number(60 / Math.max(w.interval, w.time.cycle ?? 0), 0)), fact('speed', `${number((w.speed * HU_MM) / 1000, 1)} ${{ kk: 'м/с', ru: 'м/с', en: 'm/s' }[language()]}`)), el('p', 'lead soft note', say(view ? (this.asks ? 'swapWith' : 'stallNote') : 'rackNote')), ...[this.tail()].filter((x) => x !== null));
    if (was) this.about.querySelector<HTMLElement>(was === 'swap' ? '.swap' : `[data-view="${was}"]`)?.focus({ preventScroll: true });
  }
}
