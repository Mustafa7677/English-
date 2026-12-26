/** The pages of the game: the first one, what is played and where, friends, weapons, settings, pause, and what is said when something goes wrong. */
import { goalOf, kindFor, LANGUAGES, playOf, RANGE, rulesOf, type Language, type Play, type Settings } from '../Client/settings.ts';
import { kitFor } from '../Game/kit.ts';
import type { Rules } from '../Game/match.ts';
import { NAME, tidy } from '../Game/names.ts';
import type { Action } from '../Input/keys.ts';
import { MAP_IDS, MAPS } from '../Maps/registry.ts';
import { CODE, isCode } from '../Net/link.ts';
import type { Guests } from '../Net/rooms.ts';
import { weapon } from '../Weapons/defs.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { loneSite, seatsOf } from '../Game/terms.ts';
import { brand } from './bricks.ts';
import { CrossPage } from './crossPage.ts';
import { button, el, walk } from './dom.ts';
import { choice, line, slider, tick } from './fields.ts';
import { Gallery } from './gallery.ts';
import { doing, keyOf } from './keyNames.ts';
import { KeyPage } from './keyPage.ts';
import { sideOf } from './lines.ts';
import { benchesOf, type Bench, type Guest } from './lobby.ts';
import { Outfit } from './outfit.ts';
import { RACK, type View } from './outfitMath.ts';
import { cardOf, cardsOf, lengthOf } from './plays.ts';
import { sign } from './signs.ts';
import type { Way } from './steer.ts';
import { number, percent, say, setLanguage, type TextKey } from './text.ts';

export type Page = 'main' | 'match' | 'side' | 'pause' | 'settings' | 'sign' | 'buttons' | 'keys' | 'cross' | 'display' | 'rack' | 'maps' | 'bots' | 'friend' | 'rules' | 'room';
/** Pages that are reached from another one than the first. */
const PARENT: Partial<Record<Page, Page>> = { rules: 'friend', sign: 'settings', buttons: 'settings', keys: 'settings', cross: 'settings', display: 'settings' };
const TITLE: Partial<Record<Page, TextKey>> = { side: 'chooseSide', settings: 'settings', sign: 'signIn', keys: 'keys', cross: 'cross', display: 'display', rack: 'loadout', maps: 'town', rules: 'roomRules', room: 'room' };
/** What stands in the bar before one plays. */
const TABS: readonly (readonly [Page, TextKey])[] = [['bots', 'modes'], ['friend', 'friends'], ['rack', 'loadout'], ['settings', 'settings']];
/** The room with friends, or the way there. */
export interface Hall { code: string; /** This page has opened it. */ mine: boolean; state: 'going' | 'empty' | 'open' | 'failed'; /** What went wrong. */ why: TextKey | null; rules: Rules | null; people: Guest[]; /** This page keeps the room, so it can begin a new round. */ keeper: boolean; /** All places are taken, and none of them is the player's. */ full: boolean; /** The match with the bomb has not begun yet. */ warm: boolean }
/** What the pages can ask for. */
export interface Deeds {
  /** Goes on with what was played. */ play(): void; /** Begins what was chosen, in the town that was chosen; with the bomb it asks for the side first. */ fight(): void; /** Begins on this side; 0 leaves it to chance. */ pick(side: number): void; /** In a room: the side on which the player would like to play. */ stand(side: number): void; again(): void; /** Back to the first page; the match is over. */ leave(): void;
  take(id: string): void; /** The rules of what is played choose the weapons, so the rack is of no use. */ issued(): boolean; change(s: Partial<Settings>): void; /** In rounds with the bomb: whether the player goes over to the other side, and a way to change that. */ side(): { /** The one on which the player is. */ team: number; other: boolean; turn(): void } | null; /** The same for a timeout of the own side: how many are left, whether the player has asked for one, and whether nobody else has to agree. */ rest(): { left: number; asked: boolean; alone: boolean; turn(): void } | null; /** Loads the town anew with another picture quality. */ apply(): void; reload(): void;
  /** Goes to full screen or back; false if that is refused here. */ full(): Promise<boolean>; isFull(): boolean; /** There is a screen to fill: the game does not run as an app of its own that has all of it. */ canFull(): boolean; signal(kind: 'press' | 'hover'): void; /** Lets the voice say something. */ sample(): void; /** Lets the player move the buttons for fingers, or ends that. */ arrange(on: boolean): void; /** What is played. */ now(): 'practice' | 'match';
  /** The town that is there. */ town(): string; /** Takes everybody in the room to another one, then shows the page `back`. */ travel(id: string, back: Page): void;
  /** Enters the room with this code, or opens it, a new one if there is no code. */ meet(code: string | null, mine: boolean): void; /** Goes out of the room before playing. */ part(): void; hall(): Hall | null; /** Sends a friend the address of the room; true if it was only copied. Nothing where friends cannot open it. */ share: (() => Promise<boolean>) | null; /** Ties a button to the sheet for inviting friends to the page; gives what a press has to do. Nothing where everybody can open the page. */ invite(at: HTMLElement, change: (g: Guests) => void): (() => void) | null;
  /** In a room that this page keeps: whether bots play in it, whether that is so only after this round, and a way to change it. Nothing where they are the enemy. */ crowd(): { on: boolean; soon: boolean; turn(): void } | null;
  signed(): boolean; /** True if name and word belong together. */ signIn(name: string, word: string): Promise<boolean>; signOut(): void;
}
export const LEVEL_NAMES: readonly TextKey[] = ['easy', 'middling', 'hard', 'pro'];
/** The pages of the bar from left to right, and what the digits choose on a page: the first of these that it has. */
const BAR: readonly Page[] = ['main', ...TABS.map(([p]) => p)], COUNTED = ['.kind', '.town', '.side, .any', '.at-pause :is(.go, .row)', '.page .row', '.tabs button'];
const ARROWS: Record<string, Way> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
/** How long a message stays, ms. */
const STAYS = 8000;

const image = (path: string): HTMLImageElement => { const i = el('img'); i.src = `${import.meta.env.BASE_URL}${path}.webp`; i.alt = ''; i.draggable = false; return i; };
export const picture = (town: string): HTMLImageElement => image(`maps/${town}`);
const townName = (id: string): string => say(MAPS[id]!.meta.name);
/** What is played in a room, and with how many bots where that does not go without saying. */
const played = (p: Play, bots: number): string => (!bots ? say('rulesBare', say(p)) : kindFor(p) ? say(p) : say('rulesNote', say(p), bots));
/** Of several buttons one is chosen: the one that carries this value. */
const mark = (box: HTMLElement, key: string, value: string): void => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === value)));
const group = (name: string, about: TextKey, ...inside: Node[]): HTMLElement => { const g = el('div', name, ...inside); g.setAttribute('role', 'group'); g.setAttribute('aria-label', say(about)); return g; };

export class Menu {
  readonly root = el('main', 'menu'); readonly gallery = new Gallery([...RACK.primary, ...RACK.sidearm]); readonly outfit: Outfit; page: Page | 'trouble' | null = null;
  /** The quality with which the town was loaded; null when its picture is lighter than anything one may choose, because the game had stopped. */ loaded: Settings['quality'] | null = 'auto';
  private s: Settings; private d: Deeds; private touch: boolean; private home: 'main' | 'pause' | 'room' = 'main'; /** The code that was typed last. */ code = ''; /** Looks again at what others change. */ look: () => void = () => {}; /** The town that is looked at by whoever keeps a room, and the page from which one came there. */ private place = ''; private from: Page = 'room'; /** The page from which one came to choose a side. */ private before: Page = 'main'; /** What is chosen now is for a room, not for one alone. */ private ours = false; /** Why another town could not be reached. */ sorry: TextKey | null = null; private invite: HTMLButtonElement | null = null; private guests: Guests = null; private word = el('p', 'notice'); private quiet = 0; private keyPage: KeyPage; private crossPage: CrossPage; /** Somebody goes about with keys: the digits stand on what they choose. */ private keyed = false;

  constructor(settings: Settings, deeds: Deeds, touch: boolean) {
    this.s = settings; this.d = deeds; this.touch = touch; this.outfit = new Outfit(settings, deeds, this.gallery); this.outfit.onSize = () => this.fit(); this.keyPage = new KeyPage(() => this.s.keys, (keys) => { deeds.change({ keys }); deeds.signal('press'); }); this.crossPage = new CrossPage(() => this.s.cross, (cross) => deeds.change({ cross })); this.root.hidden = true; this.word.setAttribute('role', 'status'); const { root } = this;
    root.addEventListener('pointerover', (e) => { const b = (e.target as Element).closest('button'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget as Node | null)) deeds.signal('hover'); }); root.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) deeds.signal('press'); });
    addEventListener('keydown', (e) => this.key(e)); const b = button('row tall', () => ask?.()), ask = deeds.invite(b, (g) => { this.guests = g; this.offer(); }); if (ask) { this.invite = b; this.offer(); }
  }
  /** The page to which one goes back. */
  private up(p: Page): Page { return p === 'maps' ? this.from : p === 'side' ? this.before : p === 'match' ? (this.ours ? 'rules' : 'bots') : PARENT[p] ?? this.home; }
  private turn(p: typeof this.page): void { const was = this.page; this.page = p; if ((was === 'buttons') !== (p === 'buttons')) this.d.arrange(p === 'buttons'); if (was === 'keys') this.keyPage.stop(); if (was === 'cross') this.crossPage.stop(); }
  /** Escape goes back, arrows move between the buttons. */
  private key(e: KeyboardEvent): void {
    if (!this.page) return; if (this.page !== 'trouble' && (e.code === 'Escape' || (this.page === 'rack' && this.home === 'pause' && doing(e.code) === 'stall'))) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code !== 'Escape') this.d.play(); else this.back(); return; }
    const at = document.activeElement, field = at instanceof HTMLInputElement && at.type !== 'checkbox' && at.type !== 'range', n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1]; if (this.root.hidden) return; if (n && !field && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); this.digit(+n); return; }
    const way = ARROWS[e.code]; if (!way || (at instanceof HTMLInputElement && at.type !== 'checkbox' && (way === 'left' || way === 'right'))) return; e.preventDefault(); this.step(way);
  }
  /** One page up; from the pause back into the game. */
  back(): void { const { page } = this; if (!page || page === 'trouble') return; if (page === 'pause') this.d.play(); else if (page === 'room') this.d.part(); else if (page !== this.home) this.show(this.up(page)); }
  step(way: Way): void { if (!this.page || this.root.hidden) return; if (this.root.contains(document.activeElement)) walk(this.root, way); else this.begin(); this.number(); }
  /** Presses what has the focus. */
  press(): void { const at = document.activeElement; if (at instanceof HTMLElement && this.root.contains(at)) at.click(); else this.begin(); }
  /** Gives the focus to the first of these that can be seen, else to what is chosen or leads on. */
  private begin(first: readonly string[] = []): void { for (const q of [...first, '[data-start]', '.go', '.page button']) { const at = [...this.root.querySelectorAll<HTMLElement>(q)].find((x) => x.offsetWidth > 0); if (at) { at.focus({ preventScroll: true }); break; } } }
  private get counted(): HTMLElement[] { for (const q of COUNTED) { const l = [...this.root.querySelectorAll<HTMLElement>(q)].filter((b) => b.offsetWidth > 0 && !(b as HTMLButtonElement).disabled); if (l.length) return l; } return []; }
  private digit(n: number): void { const b = this.counted[n - 1], { page } = this; if (!b) return; this.keyed = true; b.focus({ preventScroll: true }); b.click(); if (this.page === page) this.number(); }
  private number(): void { this.keyed = true; this.root.classList.add('keyed'); if (!this.root.querySelector('kbd.n')) this.counted.slice(0, 9).forEach((b, i) => b.append(el('kbd', 'n', String(i + 1)))); }

  show(page: Page): void {
    this.look = () => {}; if (page === 'main' || page === 'pause' || page === 'room') this.home = page; const was = this.page, back = was && was !== 'trouble' && was !== this.home ? was : null, up = back !== null && (page === this.home || this.up(back) === page), at = BAR.indexOf(page), left = up || (at >= 0 && at < BAR.indexOf(was as Page)); this.speak(); this.turn(page); this.root.hidden = page === 'buttons'; if (page === 'buttons') return;
    this.fill(page, page === 'settings' ? this.settings() : page === 'sign' ? this.sign() : page === 'keys' ? this.keyPage.open() : page === 'cross' ? this.crossPage.open(picture(this.d.town())) : page === 'display' ? this.display() : page === 'rack' ? this.outfit.open(this.home === 'pause' ? this.d.side()?.team ?? 0 : null, () => (this.home === 'pause' ? button('go', () => this.d.play(), say('resume')) : null)) : page === 'maps' ? this.maps() : page === 'bots' || page === 'rules' ? this.modes(page === 'rules') : page === 'match' ? this.match(this.ours) : page === 'friend' ? this.friend() : page === 'room' ? this.room() : page === 'pause' ? this.pause() : page === 'side' ? this.choose() : this.first(), page === 'pause' ? null : this.top(page), !was || was === page || was === 'trouble' ? '' : left ? ' back' : ' on'); if (this.keyed) this.number();
    this.fit(); this.look(); if (this.sorry) { this.tell(say(this.sorry)); this.sorry = null; }
    // back from a page: to the button that led there, if a single one does. A finger needs no place to start from
    if (up || !this.touch) this.begin(up ? [`.page [data-to=${back}]`, `[data-to=${back}]`] : []);
  }
  /** `way`: from which side the page comes in, if it is another one than before. */
  private fill(page: Page | 'trouble', inside: (Node | null)[], top: HTMLElement | null, way = ''): void { this.root.className = `menu at-${page}${this.keyed ? ' keyed' : ''}`; this.root.replaceChildren(...(top ? [top] : []), el('div', `page${way}`, ...inside)); }
  private speak(): void { document.documentElement.lang = this.s.language; setLanguage(this.s.language); }
  /** Says something for a moment, over whatever page there is. */
  private tell(text: string): void { clearTimeout(this.quiet); this.word.textContent = text; this.root.append(this.word); this.quiet = window.setTimeout(() => this.word.remove(), STAYS); }
  /** The page is new, or the screen has another shape. In a row of towns that is wider than the screen the chosen one comes to the middle; a field in which somebody types stays in sight when the keyboard takes its part. */
  fit(): void { const tile = this.root.querySelector<HTMLElement>('.gun'); if (tile?.clientWidth) { this.gallery.fit(tile.clientWidth); this.outfit.measure(); } const town = this.root.querySelector('.town[aria-pressed=true]'), row = town?.parentElement; if (row) { const a = town!.getBoundingClientRect(), b = row.getBoundingClientRect(); row.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; } const at = document.activeElement; if (at instanceof HTMLInputElement && at.matches('[type=text], [type=password], :not([type])')) at.scrollIntoView({ block: 'nearest' }); }
  hide(): void { this.turn(null); this.root.hidden = true; }
  /** `why`: the reason in the words of the machine, so that a picture of the screen tells enough to repair it. `go`: what the button does, if it is not to load the page anew. */
  trouble(key: TextKey, why = '', go: { say: TextKey; deed: () => void } = { say: 'reload', deed: () => this.d.reload() }): void { this.turn('trouble'); this.speak(); this.root.hidden = false; const p = el('p', 'lead', say(key)); p.setAttribute('role', 'alert'); this.fill('trouble', [el('section', 'panel', p, button('go', go.deed, say(go.say)), why ? el('p', 'why', why) : null, this.tongues(() => this.trouble(key, why, go)))], null); }

  // ---------------------------------------------------------------- what stands on every page
  private top(page: Page): HTMLElement {
    const at = PARENT[page] ?? page, tabbed = this.home === 'main' && (page === 'main' || TABS.some(([p]) => p === page)), home = button('brand', () => this.show('main'), brand()); home.setAttribute('aria-label', say('toFirst')); home.dataset.to = 'main'; const tabs = el('nav', 'tabs', ...TABS.map(([p, key]) => { const b = button('', () => this.show(p), say(key)); b.dataset.to = p; if (p === at) b.setAttribute('aria-current', 'page'); return b; })); tabs.setAttribute('aria-label', say('pages'));
    const back = button('back', () => (page === 'room' ? this.d.part() : this.show(this.up(page))), sign('back'), el('span', 'unseen', say('back')));
    return el('header', 'top', ...(tabbed ? [home, tabs] : [back, el('h2', '', say(page === 'match' ? this.s[this.ours ? 'roomMode' : 'mode'] : TITLE[page] ?? 'modes'))]), this.tongues(), this.screen('full'));
  }
  private tongues(again: () => void = () => this.show(this.page as Page)): HTMLElement { return group('tongues', 'language', ...(Object.keys(LANGUAGES) as Language[]).map((l) => { const b = button('', () => { this.d.change({ language: l }); again(); }, el('span', '', LANGUAGES[l])); b.lang = l; b.setAttribute('aria-label', LANGUAGES[l]); b.dataset.short = LANGUAGES[l].slice(0, 3); b.setAttribute('aria-pressed', String(l === this.s.language)); return b; })); }
  /** Full screen or back. An app that shows the page may refuse it; then it is told where it works. */
  private screen(name: string): HTMLButtonElement | null {
    if (!this.d.canFull()) return null; const b = button(name, () => void this.d.full().then((ok) => { if (!ok) this.tell(`${say('full')}: ${say(!/iPhone|iPod/.test(navigator.userAgent) ? 'fullChrome' : this.d.share ? 'fullHome' : 'fullNot')}`); }), sign('full'), el('span', '', say(this.d.isFull() ? 'window' : 'full'))); b.dataset.to = 'full'; return b;
  }
  /** The page has gone to full screen or back. */
  widened(): void { this.root.querySelectorAll('[data-to=full] > span').forEach((x) => { x.textContent = say(this.d.isFull() ? 'window' : 'full'); }); }
  /** The weapons that are taken along; a name stays on one line. */
  private arms(): string { return [this.s.primary, this.s.sidearm].map((id) => weapon(id).name.replace(' ', '\u00a0')).join(', '); }
  /** Leads whoever keeps the room to the page of towns. */
  private road(): HTMLButtonElement { return this.row('town', () => { this.from = this.page as Page; this.place = this.d.town(); this.show('maps'); }, townName(this.d.town()), 'maps'); }
  private row(key: TextKey, act: () => void, note = '', to = ''): HTMLButtonElement { const b = button('row', act, say(key), note ? el('small', '', note) : null); if (to) b.dataset.to = to; return b; }

  // ---------------------------------------------------------------- before one plays, and while the game waits
  private first(): Node[] {
    const { map, mode, level } = this.s, card = button('card', () => this.show('bots'), picture(map), el('span', 'words', el('b', '', say(mode)), el('span', '', townName(map)), mode === 'practice' ? null : el('span', '', say('botsAre', say(LEVEL_NAMES[level]!).toLowerCase()))), el('span', 'other', say('change'))), go = button('go', () => { this.before = 'main'; this.d.fight(); }, say('playNow'));
    card.dataset.to = 'bots'; go.dataset.to = 'side'; go.dataset.start = ''; return [el('h1', 'unseen', 'ҚАМАЛ'), card, go];
  }
  private pause(): (Node | null)[] {
    const hall = this.d.hall(), full = this.screen('row'), side = el('section', 'panel', el('h2', '', townName(this.d.town())), el('p', 'lead', hall ? say('goesOn', hall.code) : say('paused')), button('go', () => this.d.play(), say('resume')), el('div', 'rows', this.row('settings', () => this.show('settings'), '', 'settings'), this.row(hall ? 'leaveRoom' : this.d.now() === 'match' ? 'leaveMatch' : 'toFirst', () => this.d.leave(), '', 'leave')),
      el('div', 'rows extra', this.sides(), this.breath(), this.d.side() ? this.row('loadout', () => this.show('rack'), '', 'rack') : this.d.issued() ? null : this.row('weapons', () => this.show('rack'), this.arms(), 'rack'), this.crew(), hall?.keeper ? this.road() : null, hall && !hall.keeper ? null : this.row('again', () => this.d.again(), '', 'again'), full)); return [side, this.touch ? null : this.keys()];
  }
  /** Goes over to the other side with the next round. */
  private sides(): HTMLElement | null { const s = this.d.side(); if (!s) return null; const b = this.row('changeSides', () => { s.turn(); this.show('pause'); }, s.other ? say('fromNext') : '', 'side'); b.setAttribute('aria-pressed', String(s.other)); return b; }
  /** Whoever keeps the room sends the bots home or calls them back. */
  private crew(): HTMLElement | null {
    if (!this.d.crowd()) return null; const note = el('small'), b = this.row('bots', () => { this.d.crowd()?.turn(); this.look(); }, '', 'crowd'); b.append(note);
    this.look = () => { const c = this.d.crowd(); b.hidden = !c; if (!c) return; const text = say(c.on ? (c.soon ? 'botsCome' : 'botsOn') : c.soon ? 'botsGo' : 'botsOff'); if (note.textContent !== text) note.textContent = text; b.setAttribute('aria-pressed', String(c.on)); }; return b;
  }
  /** Asks the own side for a timeout, or takes that back. */
  private breath(): HTMLElement | null { const r = this.d.rest(); if (!r) return null; const b = this.row('takeRest', () => { r.turn(); this.show('pause'); }, say(r.asked ? (r.alone ? 'restSoon' : 'restVote') : r.left ? 'restsNote' : 'noRests', r.left), 'rest'); b.setAttribute('aria-pressed', String(r.asked)); b.disabled = !r.left; return b; }
  /** Two halves of the screen, a wall in the colours of both sides below: each half is a button. */
  private choose(): Node[] {
    const half = (team: number, task: TextKey): HTMLButtonElement => { const b = button(`side ${sideOf(team)}`, () => this.d.pick(team), el('span', 'wall', el('b', '', say(team === ATTACK ? 'att' : 'def')), el('span', '', say(task)))); b.dataset.side = String(team); return b; }, any = button('any', () => this.d.pick(0), sign('dice'), say('anySide')), all = [half(ATTACK, 'plantTask'), half(DEFEND, 'guardTask')]; all[0]!.dataset.start = ''; any.dataset.side = '0'; return [...all, any];
  }
  private keys(): HTMLElement {
    const k = (...a: Action[]): string | HTMLElement => { const n = a.map(keyOf); return n[0] === say('leftButton') ? mouse('leftButton') : n[0] === say('rightButton') ? mouse('rightButton') : n.join(n.some((x) => x.length > 1) ? ', ' : ' '); };
    const list: [TextKey, string | HTMLElement][] = [['keyMove', k('fwd', 'left', 'back', 'right')], ['look', say('mouse')], ['keyFire', k('fire')], ['keyAim', k('aim')], ['keyJump', k('jump')], ['keyDuck', k('duck')], ['keySlow', k('walk')], ['keyReload', k('reload')], ['keyWeapon', k('gun', 'pistol', 'blade')], ['keyGrenade', k('nade')], ['keyLast', k('last')], ['keyInspect', k('inspect')], ['stall', k('stall')], ['keyUse', k('use')], ['putDown', k('drop')], ['keyMark', k('mark')], ['keyWords', k('words')], ...(this.d.hall() ? [['keyChat', k('all', 'own')] as [TextKey, string]] : []), ['keyTable', k('table')], ['keyPause', 'Esc']];
    return el('dl', 'keys', ...list.map(([k, v]) => el('div', '', el('dt', '', say(k)), el('dd', '', v))));
  }

  // ---------------------------------------------------------------- controls
  private tick(box: HTMLElement, key: TextKey, k: 'invertY' | 'rate' | 'friendly' | 'calm' | 'turns' | 'digits'): void { line(box, key, tick(this.s[k], (on) => this.d.change({ [k]: on }))); }
  private slide(box: HTMLElement, key: TextKey, k: keyof typeof RANGE, step: number, show: (v: number) => string): void {
    const { root, input } = slider(RANGE[k], step, this.s[k], show, (v) => this.d.change({ [k]: v })); if (k === 'master' || k === 'effects') input.addEventListener('change', () => this.d.signal('press')); else if (k === 'voice') input.addEventListener('change', () => this.d.sample()); line(box, key, root, input);
  }
  /** A small number between two buttons. */
  private count(box: HTMLElement, key: TextKey, k: 'bots' | 'roomBots'): void {
    const [lo, hi] = RANGE[k], o = el('output'), less = button('less', () => put(-1), '−'), more = button('more', () => put(1), '+'), put = (by: number): void => { const v = Math.min(hi, Math.max(lo, this.s[k] + by)); if (v !== this.s[k]) this.d.change({ [k]: v }); o.textContent = String(v); less.setAttribute('aria-disabled', String(v <= lo)); more.setAttribute('aria-disabled', String(v >= hi)); };
    less.setAttribute('aria-label', say('fewer')); more.setAttribute('aria-label', say('greater')); put(0); const c = el('div', 'steps', less, o, more); c.setAttribute('role', 'group'); line(box, key, c);
  }
  private choice<T extends string | number>(box: HTMLElement, key: TextKey, all: readonly (readonly [T, string])[], now: () => T, pick: (v: T) => void): void { line(box, key, choice(all, now, pick)); }
  /** Everything on the screen that is not the crosshair: the hands, the small map, the clock of the bomb. */
  private display(): Node[] {
    const box = el('div', 'settings'); this.choice(box, 'hand', [['left', say('handLeft')], ['right', say('handRight')]] as const, () => this.s.hand, (hand) => this.d.change({ hand })); this.tick(box, 'calm', 'calm'); this.tick(box, 'turns', 'turns'); this.tick(box, 'digits', 'digits'); this.tick(box, 'showRate', 'rate'); return [el('section', 'panel', box)];
  }
  private settings(): Node[] {
    const s = this.s, one = el('div', 'settings'), two = el('div', 'settings'), loud = el('div', 'settings loud'), room = !!this.d.hall(), panel = (key: TextKey, ...inside: (Node | null)[]): HTMLElement => el('section', 'panel', el('h3', '', say(key)), ...inside);
    this.slide(one, this.touch ? 'touchSense' : 'sensitivity', 'sensitivity', 0.1, (v) => number(v, 1)); this.slide(one, 'scopeSense', 'scoped', 0.05, (v) => percent(v * 100)); this.tick(one, 'invert', 'invertY');
    const eased = this.loaded === null, apply = button('go', () => this.d.apply(), say(eased ? 'fullPicture' : 'apply')), fresh = (): void => { apply.hidden = s.quality === this.loaded; }; if (!room) { this.choice(two, 'quality', (['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => [q, say(q)] as const), () => s.quality, (q) => { this.d.change({ quality: q }); fresh(); }); if (eased) two.append(el('p', 'lead', say('eased'))); two.append(apply); fresh(); }
    for (const k of ['brightness', 'master', 'effects', 'voice', 'ambience', 'music'] as const) this.slide(loud, k, k, 0.05, (v) => percent(v * 100));
    return [panel('control', one, el('div', 'rows', this.touch ? this.row('buttons', () => this.show('buttons'), '', 'buttons') : this.row('keys', () => this.show('keys'), '', 'keys'), this.row('cross', () => this.show('cross'), '', 'cross'), this.row('display', () => this.show('display'), '', 'display'), this.d.signed() ? this.row('signOut', () => { this.d.signOut(); this.show('settings'); }, say('signedIn'), 'sign') : this.row('signIn', () => this.show('sign'), '', 'sign'))), panel('picture', two, loud)];
  }
  /** Login and password stand on top of their sheet: on a phone the keyboard covers everything below. */
  private sign(): Node[] {
    const name = el('input', 'field'), word = el('input', 'field'), hint = el('p', 'lead', say('signLead')), box = el('div', 'settings'); let busy = false;
    const enter = async (): Promise<void> => {
      if (busy) return; const empty = [name, word].find((i) => !i.value.trim()); if (empty) { empty.focus(); return; } busy = true; hint.textContent = say('signBusy'); const ok = await this.d.signIn(name.value, word.value).catch(() => false); busy = false; if (this.page !== 'sign' || !hint.isConnected) return;
      if (ok) this.show('settings'); else { hint.textContent = say('signWrong'); word.select(); }
    };
    name.type = 'text'; word.type = 'password'; name.autocomplete = 'username'; word.autocomplete = 'current-password'; name.autocapitalize = 'none'; name.enterKeyHint = 'next'; name.dataset.start = ''; word.enterKeyHint = 'go'; for (const i of [name, word]) { i.maxLength = 64; i.spellcheck = false; i.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (i === name && !word.value) word.focus(); else void enter(); }); }
    hint.setAttribute('role', 'status'); line(box, 'login', name); line(box, 'word', word); return [el('section', 'panel', box, hint, button('go enter', () => void enter(), say('signIn')))];
  }

  // ---------------------------------------------------------------- what is played, and where
  /** The towns side by side. */
  private towns(now: () => string, pick: (id: string) => void): HTMLElement {
    const box = group('towns', 'town'), see = (): void => mark(box, 'id', now()); box.append(...MAP_IDS.map((id) => { const b = button('town', () => { pick(id); see(); }, picture(id), el('span', '', townName(id))); b.dataset.id = id; return b; })); see(); return box;
  }
  /** All that one can play alone, or in a room of one's own: a card for each, with a picture out of the game. */
  private modes(room: boolean): Node[] {
    const s = this.s, k = room ? 'roomMode' : 'mode'; return [group('kinds', 'mode', ...cardsOf(room).map(({ play, icon, line }) => {
      const b = button('kind', () => { this.d.change({ [k]: play }); this.ours = room; this.show('match'); }, image(`modes/${play}`), el('span', 'words', el('b', '', sign(icon), say(play)), el('span', '', say(line)), el('small', '', lengthOf(play, s)))); b.dataset.mode = play; if (play === s[k]) { b.setAttribute('aria-current', 'true'); b.dataset.start = ''; } return b;
    }))];
  }
  /** The town for it, and what else can be chosen before it begins. */
  private match(room: boolean): Node[] {
    const s = this.s, play = s[room ? 'roomMode' : 'mode'], kind = kindFor(play), bare = room && play !== 'together', rule = el('p', 'lead'), set = el('div', 'settings'), tell = (): void => { rule.textContent = say(cardOf(play).rule, play === 'practice' ? '' : goalOf(play, s), loneSite(s.map)) + (bare && !s.roomFill ? ` ${say('duelRule')}` : ''); }, go = button('go', () => { if (room) this.d.meet(null, true); else { this.before = 'match'; this.d.fight(); } }, say(room ? 'openRoom' : 'begin')); if (!room) go.dataset.to = 'side';
    const strong = LEVEL_NAMES.map((n, i) => [i, say(n)] as const); let many: HTMLElement | null = null; const see = (): void => { if (many) many.hidden = bare && !s.roomFill; tell(); };
    if (bare) this.choice(set, 'bots', [[-1, say('noBots')], ...strong], () => (s.roomFill ? s.level : -1), (level) => { this.d.change(level < 0 ? { roomFill: false } : { roomFill: true, level }); see(); }); else if (play !== 'practice') this.choice(set, 'strength', strong, () => s.level, (level) => this.d.change({ level })); if (play === 'bomb') this.choice(set, 'matchLength', [['full', say('fullMatch')], ['short', say('shortMatch')]] as const, () => s.length, (length) => { this.d.change({ length }); tell(); }); if (kind && kind !== 'light') this.tick(set, 'friendlyFire', 'friendly'); else if (!kind && play !== 'practice') { this.count(set, 'howMany', room ? 'roomBots' : 'bots'); many = set.lastElementChild as HTMLElement; }
    see(); return [el('div', 'choose', this.towns(() => s.map, (map) => { this.d.change({ map }); tell(); }), rule, el('div', 'last', set, go))];
  }
  /** Whoever keeps an open room takes everybody to another town. */
  private maps(): Node[] {
    const words = el('p', 'lead'), go = button('go', () => (this.place === this.d.town() ? this.show(this.from) : this.d.travel(this.place, this.from))), see = (): void => { words.textContent = say(MAPS[this.place]!.meta.blurb); go.textContent = say(this.place === this.d.town() ? 'taken' : 'goThere'); };
    see(); return [this.towns(() => this.place, (id) => { this.place = id; see(); }), el('div', 'last', words, go)];
  }

  // ---------------------------------------------------------------- a room with friends
  /** Opens a room, or finds the one of a friend. */
  private friend(): Node[] {
    const s = this.s, name = el('input', 'field'), code = el('input', 'field digits'), hint = el('p', 'lead'), me = el('div', 'settings'), other = el('div', 'settings'), put = (v: string): void => { this.code = code.value = v.replace(/\D/g, '').slice(0, CODE); hint.textContent = ''; }, enter = (): void => { if (isCode(this.code)) this.d.meet(this.code, false); else hint.textContent = say('fiveDigits'); };
    name.value = s.name; name.maxLength = NAME; name.addEventListener('input', () => this.d.change({ name: tidy(name.value) })); put(this.code); code.addEventListener('input', () => put(code.value)); code.addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); }); name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { if (this.touch) name.blur(); else code.focus(); } });
    // on a phone the digits stand on the page, so that no keyboard has to cover it
    for (const i of [name, code]) { i.type = 'text'; i.autocomplete = 'off'; i.spellcheck = false; } name.enterKeyHint = 'done'; code.inputMode = this.touch ? 'none' : 'numeric'; hint.setAttribute('role', 'status'); line(me, 'yourName', name); line(other, 'friendCode', code);
    const wipe = button('wipe', () => put(this.code.slice(0, -1))); wipe.innerHTML = '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M7.5 1.5H22v13H7.5L1.5 8zM11 5l6 6M17 5l-6 6"/></svg>'; wipe.setAttribute('aria-label', say('erase')); const tiles = this.touch ? el('div', 'tiles', ...'1234567890'.split('').map((d) => button('', () => put(this.code + d), d)), wipe) : null;
    return [el('section', 'panel', el('h3', '', say('friendLead')), me, el('div', 'rows', this.row('roomRules', () => this.show('rules'), `${townName(s.map)}. ${played(s.roomMode, rulesOf(s, true)!.bots)}`, 'rules')), button('go', () => this.d.meet(null, true), say('openRoom'))), el('section', 'panel', el('h3', '', say('joinRoom')), other, tiles, hint, button('go enter', enter, say('enterRoom')))];
  }
  /** Without an invitation to the page a friend has nowhere to type the code. */
  private offer(): void { const b = this.invite; if (!b) return; b.hidden = !this.guests; b.replaceChildren(say('invite'), ...(this.guests === 'none' ? [el('small', '', say('onlyYou'))] : [])); }
  /** Before one plays: the code for the others, and who is there. */
  private room(): Node[] {
    const start = this.d.hall(); if (!start) return []; const road = this.road(), code = el('h2', 'code'), lead = el('p', 'lead'), go = button('go', () => this.d.play(), say('playNow')), again = button('go', () => this.d.meet(start.code || null, start.mine), say('tryAgain')), own = button('go', () => this.d.meet(start.code, true), say('openHere')), who = el('ul', 'who'), teams = [ATTACK, DEFEND].map((t) => el('section', `panel team ${sideOf(t)}`)), rule = el('p', 'lead'), send = this.d.share, link = send && this.row('sendLink', () => void send().then((copied) => { if (copied) link!.textContent = say('linkCopied'); }, () => {})); let was = ''; lead.setAttribute('role', 'status');
    const rack = this.row('weapons', () => this.show('rack'), this.arms(), 'rack'), fill = tick(true, () => { this.d.crowd()?.turn(); this.look(); }), crew = el('label', 'row', el('span', '', say('bots')), fill); this.look = () => {
      const h = this.d.hall(), now = JSON.stringify(h); if (!h || now === was) return; was = now; code.setAttribute('aria-label', `${say('room')} ${h.code}`); code.replaceChildren(...(h.code ? [...h.code].map((d) => el('b', '', d)) : [say('room')])); go.hidden = h.state !== 'open' || h.full; again.hidden = h.state !== 'failed'; own.hidden = h.state !== 'empty' && h.why !== 'nobody'; if (link) link.hidden = h.state !== 'open';
      lead.textContent = say(h.why ?? (h.state === 'going' ? (h.mine ? 'opening' : 'going') : h.state === 'empty' ? 'emptyRoom' : h.full ? 'roomFull' : 'tellCode')); const { rules } = h, play = rules && playOf(rules), siege = !!play && !!kindFor(play); this.root.classList.toggle('lobby', siege); if (siege) benchesOf(h.people, h.warm, seatsOf(rules!), rules!.bots > 0).forEach((b, i) => teams[i]!.replaceChildren(...this.bench(b, rules!.bots > 0))); who.replaceChildren(...h.people.map((p) => el('li', p.me ? 'mine' : '', el('b', '', p.name || say(p.me ? 'you' : 'friend')), el('span', '', say(p.here ? 'playing' : 'gettingReady'))))); rule.textContent = play ? `${townName(this.d.town())}. ${played(play, rules.bots)}` : ''; const c = this.d.crowd(); crew.hidden = !c; if (c) fill.checked = c.on; road.hidden = !h.keeper; rule.hidden = siege && h.keeper; rack.hidden = !!rules && (siege || kitFor(rules.mode, 0) !== null); if (!this.touch && (document.activeElement === document.body || !document.activeElement)) [go, own, again].find((b) => !b.hidden)?.focus({ preventScroll: true });
    };
    this.offer(); return [teams[0]!, el('section', 'panel hall', code, lead, go, own, again, el('h3', '', say('inRoom')), who), el('section', 'panel there', rule, el('div', 'rows', this.invite, link, crew, road, rack, this.row('settings', () => this.show('settings'), '', 'settings'))), teams[1]!];
  }
  /** A team in the room: who sits in it and what they do, and a way over to it. */
  private bench(b: Bench, bots: boolean): Node[] {
    const over = b.free ? button('over', () => { this.d.stand(b.team); this.look(); }, say('comeOver')) : null; if (over) over.dataset.side = String(b.team);
    return [el('h3', '', el('b', '', say(b.team === ATTACK ? 'att' : 'def')), el('span', '', `${b.people} / ${b.many}`)), el('ol', 'seats', ...b.seats.map((p) => (p ? el('li', `${p.me ? 'mine ' : ''}${p.mood}`, sign(p.mood === 'isReady' ? 'check' : b.team === ATTACK ? 'att' : 'def'), el('b', '', p.name || say(p.me ? 'you' : 'friend')), el('span', '', say(p.mood))) : el('li', 'bot', sign(b.team === ATTACK ? 'att' : 'def'), el('span', '', say(bots ? 'botSeat' : 'freeSeat')))))), ...(over ? [over] : [])];
  }
}
/** A mouse with the button that is meant. */
function mouse(side: 'leftButton' | 'rightButton'): HTMLElement { const e = el('span', side === 'leftButton' ? 'mouse' : 'mouse right'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', say(side)); e.title = say(side); e.innerHTML = '<svg viewBox="0 0 16 22"><path d="M7.4 1.1A6.6 6.6 0 001.4 7.6V9h6z"/><rect x="1.4" y="1" width="13.2" height="20" rx="6.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'; return e; }
