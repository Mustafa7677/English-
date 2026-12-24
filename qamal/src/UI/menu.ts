/** The pages of the game: the first one, what is played and where, friends, weapons, settings, pause, and what is said when something goes wrong. */
import { goalOf, LANGUAGES, RANGE, type Language, type Play, type Settings } from '../Client/settings.ts';
import { HU_MM } from '../Config/index.ts';
import { kitFor } from '../Game/kit.ts';
import type { Mode, Rules } from '../Game/match.ts';
import { NAME, tidy } from '../Game/names.ts';
import { MAP_IDS, MAPS } from '../Maps/registry.ts';
import { CODE, isCode } from '../Net/link.ts';
import type { Guests } from '../Net/rooms.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { brand } from './bricks.ts';
import { button, el } from './dom.ts';
import { Gallery } from './gallery.ts';
import { sideOf } from './lines.ts';
import { benchesOf, type Bench, type Guest } from './lobby.ts';
import { sign, type SignName } from './signs.ts';
import { steer, type Way } from './steer.ts';
import { language, percent, say, setLanguage, type TextKey } from './text.ts';

export type Page = 'main' | 'side' | 'pause' | 'settings' | 'sign' | 'buttons' | 'rack' | 'maps' | 'bots' | 'friend' | 'rules' | 'room';
/** Pages that are reached from another one than the first. */
const PARENT: Partial<Record<Page, Page>> = { rules: 'friend', sign: 'settings', buttons: 'settings' };
const TITLE: Partial<Record<Page, TextKey>> = { side: 'chooseSide', settings: 'settings', sign: 'signIn', rack: 'weapons', maps: 'town', rules: 'roomRules', room: 'room' };
/** What stands in the bar before one plays. */
const TABS: readonly (readonly [Page, TextKey])[] = [['bots', 'modes'], ['friend', 'friends'], ['rack', 'weapons'], ['settings', 'settings']];
/** The room with friends, or the way there. */
export interface Hall { code: string; /** This page has opened it. */ mine: boolean; state: 'going' | 'empty' | 'open' | 'failed'; /** What went wrong. */ why: TextKey | null; rules: Rules | null; people: Guest[]; /** This page keeps the room, so it can begin a new round. */ keeper: boolean; /** The match with the bomb has not begun yet. */ warm: boolean }
/** What the pages can ask for. */
export interface Deeds {
  /** Goes on with what was played. */ play(): void; /** Begins what was chosen, in the town that was chosen; with the bomb it asks for the side first. */ fight(): void; /** Begins on this side; 0 leaves it to chance. */ pick(side: number): void; /** In a room: the side on which the player would like to play. */ stand(side: number): void; again(): void; /** Back to the first page; the match is over. */ leave(): void;
  take(id: string): void; /** The rules of what is played choose the weapons, so the rack is of no use. */ issued(): boolean; change(s: Partial<Settings>): void; /** In rounds with the bomb: whether the player goes over to the other side, and a way to change that. */ side(): { other: boolean; turn(): void } | null; /** The same for a timeout of the own side: how many are left, whether the player has asked for one, and whether nobody else has to agree. */ rest(): { left: number; asked: boolean; alone: boolean; turn(): void } | null; /** Loads the town anew with another picture quality. */ apply(): void; reload(): void;
  /** Goes to full screen or back; false if that is refused here. */ full(): Promise<boolean>; isFull(): boolean; /** There is a screen to fill: the game does not run as an app of its own that has all of it. */ canFull(): boolean; signal(kind: 'press' | 'hover'): void; /** Lets the player move the buttons for fingers, or ends that. */ arrange(on: boolean): void; /** What is played. */ now(): 'practice' | 'match';
  /** The town that is there. */ town(): string; /** Takes everybody in the room to another one, then shows the page `back`. */ travel(id: string, back: Page): void;
  /** Enters the room with this code, or opens it, a new one if there is no code. */ meet(code: string | null, mine: boolean): void; /** Goes out of the room before playing. */ part(): void; hall(): Hall | null; /** Sends a friend the address of the room; true if it was only copied. Nothing where friends cannot open it. */ share: (() => Promise<boolean>) | null; /** Ties a button to the sheet for inviting friends to the page; gives what a press has to do. Nothing where everybody can open the page. */ invite(at: HTMLElement, change: (g: Guests) => void): (() => void) | null;
  signed(): boolean; /** True if name and word belong together. */ signIn(name: string, word: string): Promise<boolean>; signOut(): void;
}
const PRIMARIES = WEAPONS.filter((w) => w.slot === 1).map((w) => w.id), SIDEARMS = WEAPONS.filter((w) => w.slot === 2).map((w) => w.id);
export const LEVEL_NAMES: readonly TextKey[] = ['easy', 'middling', 'hard', 'pro'];
/** All that can be played, in the order in which it is offered, and the sign of each. */
const PLAYS: readonly (readonly [Play, SignName])[] = [['bomb', 'bomb'], ['teams', 'people'], ['together', 'shield'], ['free', 'duel'], ['race', 'steps'], ['snipers', 'scope'], ['practice', 'target']];
const RULE: Record<Play, TextKey> = { practice: 'practiceRule', free: 'freeRule', teams: 'teamRule', together: 'togetherRule', bomb: 'bombRule', race: 'raceRule', snipers: 'sniperRule' };
const ARROWS: Record<string, Way> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
/** How long a message stays, ms. */
const STAYS = 8000;

export const picture = (town: string): HTMLImageElement => { const i = el('img'); i.src = `${import.meta.env.BASE_URL}maps/${town}.webp`; i.alt = ''; i.draggable = false; return i; };
const townName = (id: string): string => say(MAPS[id]!.meta.name);
/** Of several buttons one is chosen: the one that carries this value. */
const mark = (box: HTMLElement, key: string, value: string): void => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[key] === value)));
const group = (name: string, about: TextKey, ...inside: Node[]): HTMLElement => { const g = el('div', name, ...inside); g.setAttribute('role', 'group'); g.setAttribute('aria-label', say(about)); return g; };

export class Menu {
  readonly root = el('main', 'menu'); readonly gallery = new Gallery([...PRIMARIES, ...SIDEARMS]); page: Page | 'trouble' | null = null; /** The weapon that is looked at. */ shown = '';
  /** Settings as they were when the town was loaded. */ loaded: Settings['quality'] = 'auto';
  private s: Settings; private d: Deeds; private touch: boolean; private home: 'main' | 'pause' | 'room' = 'main'; /** The code that was typed last. */ code = ''; /** Looks again at what others change. */ look: () => void = () => {}; /** The town that is looked at by whoever keeps a room, and the page from which one came there. */ private place = ''; private from: Page = 'room'; /** The page from which one came to choose a side. */ private before: Page = 'main'; /** Why another town could not be reached. */ sorry: TextKey | null = null; private invite: HTMLButtonElement | null = null; private guests: Guests = null; private word = el('p', 'notice'); private quiet = 0;

  constructor(settings: Settings, deeds: Deeds, touch: boolean) {
    this.s = settings; this.d = deeds; this.touch = touch; this.root.hidden = true; this.word.setAttribute('role', 'status'); const { root } = this;
    root.addEventListener('pointerover', (e) => { const b = (e.target as Element).closest('button'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget as Node | null)) deeds.signal('hover'); }); root.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) deeds.signal('press'); });
    addEventListener('keydown', (e) => this.key(e)); const b = button('row tall', () => ask?.()), ask = deeds.invite(b, (g) => { this.guests = g; this.offer(); }); if (ask) { this.invite = b; this.offer(); }
  }
  /** The page to which one goes back. */
  private up(p: Page): Page { return p === 'maps' ? this.from : p === 'side' ? this.before : PARENT[p] ?? this.home; }
  private turn(p: typeof this.page): void { const was = this.page; this.page = p; if ((was === 'buttons') !== (p === 'buttons')) this.d.arrange(p === 'buttons'); }
  /** Escape goes back, arrows move between the buttons. */
  private key(e: KeyboardEvent): void {
    if (!this.page) return; if (this.page !== 'trouble' && (e.code === 'Escape' || (e.code === 'KeyB' && this.page === 'rack' && this.home === 'pause'))) { e.preventDefault(); e.stopImmediatePropagation(); if (this.page === 'pause' || e.code === 'KeyB') this.d.play(); else if (this.page === 'room') this.d.part(); else if (this.page !== this.home) this.show(this.up(this.page)); return; }
    const way = ARROWS[e.code], at = document.activeElement; if (!way || this.root.hidden || (at instanceof HTMLInputElement && at.type !== 'checkbox' && (way === 'left' || way === 'right'))) return; e.preventDefault();
    const all = [...this.root.querySelectorAll<HTMLElement>('button, input')].filter((x) => x !== at && x.offsetWidth > 0 && !(x as HTMLButtonElement).disabled), i = at && this.root.contains(at) ? steer(at.getBoundingClientRect(), all.map((x) => x.getBoundingClientRect()), way) : 0; all[i]?.focus();
  }

  show(page: Page): void {
    this.look = () => {}; if (page === 'main' || page === 'pause' || page === 'room') this.home = page; const was = this.page, back = was && was !== 'trouble' && was !== this.home ? was : null; this.speak(); this.turn(page); this.root.hidden = page === 'buttons'; if (page === 'buttons') return;
    this.fill(page, page === 'settings' ? this.settings() : page === 'sign' ? this.sign() : page === 'rack' ? this.weapons() : page === 'maps' ? this.maps() : page === 'bots' || page === 'rules' ? this.match(page === 'rules') : page === 'friend' ? this.friend() : page === 'room' ? this.room() : page === 'pause' ? this.pause() : page === 'side' ? this.choose() : this.first(), page === 'pause' ? null : this.top(page));
    this.fit(); this.look(); if (this.sorry) { this.tell(say(this.sorry)); this.sorry = null; }
    // back from a page: to the button that led there; else to what is chosen or leads on. A finger needs no place to start from
    const { root } = this, up = back !== null && (page === this.home || this.up(back) === page), at = up ? root.querySelector<HTMLElement>(`.page [data-to=${back}]`) ?? root.querySelector<HTMLElement>(`[data-to=${back}]`) : root.querySelector<HTMLElement>('[data-start]') ?? root.querySelector<HTMLElement>('.go') ?? root.querySelector<HTMLElement>('.page button'); if (up || !this.touch) at?.focus({ preventScroll: true });
  }
  private fill(page: Page | 'trouble', inside: (Node | null)[], top: HTMLElement | null): void { this.root.className = `menu at-${page}`; this.root.replaceChildren(...(top ? [top] : []), el('div', 'page', ...inside)); }
  private speak(): void { document.documentElement.lang = this.s.language; setLanguage(this.s.language); }
  /** Says something for a moment, over whatever page there is. */
  private tell(text: string): void { clearTimeout(this.quiet); this.word.textContent = text; this.root.append(this.word); this.quiet = window.setTimeout(() => this.word.remove(), STAYS); }
  /** The page is new, or the screen has another shape. In a row of towns that is wider than the screen the chosen one comes to the middle; a field in which somebody types stays in sight when the keyboard takes its part. */
  fit(): void { const tile = this.root.querySelector<HTMLElement>('.gun'); if (tile?.clientWidth) this.gallery.fit(tile.clientWidth); const town = this.root.querySelector('.town[aria-pressed=true]'), row = town?.parentElement; if (row) { const a = town!.getBoundingClientRect(), b = row.getBoundingClientRect(); row.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; } const at = document.activeElement; if (at instanceof HTMLInputElement && at.matches('[type=text], [type=password], :not([type])')) at.scrollIntoView({ block: 'nearest' }); }
  hide(): void { this.turn(null); this.root.hidden = true; }
  /** `why`: the reason in the words of the machine, so that a picture of the screen tells enough to repair it. */
  trouble(key: TextKey, why = ''): void { this.turn('trouble'); this.speak(); this.root.hidden = false; const p = el('p', 'lead', say(key)); p.setAttribute('role', 'alert'); this.fill('trouble', [el('section', 'panel', p, button('go', () => this.d.reload(), say('reload')), why ? el('p', 'why', why) : null, this.tongues(() => this.trouble(key, why)))], null); }

  // ---------------------------------------------------------------- what stands on every page
  private top(page: Page): HTMLElement {
    const at = PARENT[page] ?? page, tabbed = this.home === 'main' && (page === 'main' || TABS.some(([p]) => p === page)), home = button('brand', () => this.show('main'), brand()); home.setAttribute('aria-label', say('toFirst')); home.dataset.to = 'main'; const tabs = el('nav', 'tabs', ...TABS.map(([p, key]) => { const b = button('', () => this.show(p), say(key)); b.dataset.to = p; if (p === at) b.setAttribute('aria-current', 'page'); return b; })); tabs.setAttribute('aria-label', say('pages'));
    const back = button('back', () => (page === 'room' ? this.d.part() : this.show(this.up(page))), sign('back'), el('span', 'unseen', say('back')));
    return el('header', 'top', ...(tabbed ? [home, tabs] : [back, el('h2', '', say(TITLE[page] ?? 'modes'))]), this.tongues(), this.screen('full'));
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
    const hall = this.d.hall(), full = this.screen('row'), side = el('section', 'panel', el('h2', '', townName(this.d.town())), el('p', 'lead', hall ? say('goesOn', hall.code) : say('paused')), button('go', () => this.d.play(), say('resume')), el('div', 'rows', this.sides(), this.breath(), hall?.keeper ? this.road() : null, this.d.issued() ? null : this.row('weapons', () => this.show('rack'), this.arms(), 'rack'), this.row('settings', () => this.show('settings'), '', 'settings'), full, hall && !hall.keeper ? null : this.row('again', () => this.d.again(), '', 'again'), this.row(hall ? 'leaveRoom' : this.d.now() === 'match' ? 'leaveMatch' : 'toFirst', () => this.d.leave(), '', 'leave'))); return [side, this.touch ? null : this.keys()];
  }
  /** Goes over to the other side with the next round. */
  private sides(): HTMLElement | null { const s = this.d.side(); if (!s) return null; const b = this.row('changeSides', () => { s.turn(); this.show('pause'); }, s.other ? say('fromNext') : '', 'side'); b.setAttribute('aria-pressed', String(s.other)); return b; }
  /** Asks the own side for a timeout, or takes that back. */
  private breath(): HTMLElement | null { const r = this.d.rest(); if (!r) return null; const b = this.row('takeRest', () => { r.turn(); this.show('pause'); }, say(r.asked ? (r.alone ? 'restSoon' : 'restVote') : r.left ? 'restsNote' : 'noRests', r.left), 'rest'); b.setAttribute('aria-pressed', String(r.asked)); b.disabled = !r.left; return b; }
  /** Two halves of the screen, a wall in the colours of both sides below: each half is a button. */
  private choose(): Node[] {
    const half = (team: number, task: TextKey): HTMLButtonElement => { const b = button(`side ${sideOf(team)}`, () => this.d.pick(team), el('span', 'wall', el('b', '', say(team === ATTACK ? 'att' : 'def')), el('span', '', say(task)))); b.dataset.side = String(team); return b; }, any = button('any', () => this.d.pick(0), sign('dice'), say('anySide')), all = [half(ATTACK, 'plantTask'), half(DEFEND, 'guardTask')]; all[0]!.dataset.start = ''; any.dataset.side = '0'; return [...all, any];
  }
  private keys(): HTMLElement {
    const list: [TextKey, string | HTMLElement][] = [['keyMove', 'W A S D'], ['look', say('mouse')], ['keyFire', mouse('leftButton')], ['keyAim', mouse('rightButton')], ['keyJump', say('space')], ['keyDuck', 'C'], ['keySlow', 'Shift'], ['keyReload', 'R'], ['keyWeapon', '1 2 3'], ['keyGrenade', '4'], ['keyLast', 'Q'], ['keyInspect', 'F'], ['stall', 'B'], ['keyUse', 'E'], ['putDown', 'G'], ['keyTable', 'Tab'], ['keyPause', 'Esc']];
    return el('dl', 'keys', ...list.map(([k, v]) => el('div', '', el('dt', '', say(k)), el('dd', '', v))));
  }

  // ---------------------------------------------------------------- controls
  private line(box: HTMLElement, key: TextKey, control: HTMLElement): void { const l = el('span', '', say(key)); l.id = `set-${key}`; control.setAttribute('aria-labelledby', l.id); box.append(el('div', 'line', l, control)); }
  private tick(box: HTMLElement, key: TextKey, k: 'invertY' | 'rate' | 'friendly'): void { const i = el('input'); i.type = 'checkbox'; i.checked = this.s[k]; i.addEventListener('change', () => this.d.change({ [k]: i.checked })); this.line(box, key, i); }
  private slide(box: HTMLElement, key: TextKey, k: keyof typeof RANGE, step: number, show: (v: number) => string): void {
    const [lo, hi] = RANGE[k], i = el('input'), o = el('output'), put = (): void => { i.style.setProperty('--share', `${((+i.value - lo) / (hi - lo)) * 100}%`); o.textContent = show(+i.value); }; i.type = 'range'; i.min = String(lo); i.max = String(hi); i.step = String(step); i.value = String(this.s[k]); put(); i.addEventListener('input', () => { put(); this.d.change({ [k]: +i.value }); }); i.addEventListener('change', () => { if (k !== 'sensitivity' && k !== 'brightness') this.d.signal('press'); });
    const l = el('span', '', say(key)); l.id = `set-${key}`; i.setAttribute('aria-labelledby', l.id); box.append(el('div', 'line', l, el('div', 'slide', i, o)));
  }
  /** A small number between two buttons. */
  private count(box: HTMLElement, key: TextKey, k: 'bots' | 'roomBots', lo: number): void {
    const hi = RANGE[k][1], o = el('output'), less = button('less', () => put(-1), '−'), more = button('more', () => put(1), '+'), put = (by: number): void => { const v = Math.min(hi, Math.max(lo, this.s[k] + by)); if (v !== this.s[k]) this.d.change({ [k]: v }); o.textContent = String(v); less.setAttribute('aria-disabled', String(v <= lo)); more.setAttribute('aria-disabled', String(v >= hi)); };
    less.setAttribute('aria-label', say('fewer')); more.setAttribute('aria-label', say('greater')); put(0); const c = el('div', 'steps', less, o, more); c.setAttribute('role', 'group'); this.line(box, key, c);
  }
  private choice<T extends string | number>(box: HTMLElement, key: TextKey, all: readonly (readonly [T, string])[], now: () => T, pick: (v: T) => void): void {
    const c = el('div', 'choice'), see = (): void => mark(c, 'value', String(now())); c.setAttribute('role', 'group'); c.append(...all.map(([v, name]) => { const b = button('', () => { pick(v); see(); }, name); b.dataset.value = String(v); return b; })); see(); this.line(box, key, c);
  }
  private settings(): Node[] {
    const s = this.s, one = el('div', 'settings'), two = el('div', 'settings'), room = !!this.d.hall(), panel = (key: TextKey, ...inside: (Node | null)[]): HTMLElement => el('section', 'panel', el('h3', '', say(key)), ...inside);
    this.slide(one, this.touch ? 'touchSense' : 'sensitivity', 'sensitivity', 0.1, (v) => number(v, 1)); this.tick(one, 'invert', 'invertY'); this.tick(one, 'showRate', 'rate');
    const apply = button('go', () => this.d.apply(), say('apply')), fresh = (): void => { apply.hidden = s.quality === this.loaded; }; if (!room) { this.choice(two, 'quality', (['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => [q, say(q)] as const), () => s.quality, (q) => { this.d.change({ quality: q }); fresh(); }); two.append(apply); fresh(); }
    this.slide(two, 'brightness', 'brightness', 0.05, (v) => percent(v * 100)); for (const k of ['master', 'effects', 'ambience'] as const) this.slide(two, k, k, 0.05, (v) => percent(v * 100));
    return [panel('control', one, el('div', 'rows', this.touch ? this.row('buttons', () => this.show('buttons'), '', 'buttons') : null, this.d.signed() ? this.row('signOut', () => { this.d.signOut(); this.show('settings'); }, say('signedIn'), 'sign') : this.row('signIn', () => this.show('sign'), '', 'sign')), this.touch ? null : this.keys()), panel('picture', two)];
  }
  /** Login and password stand on top of their sheet: on a phone the keyboard covers everything below. */
  private sign(): Node[] {
    const name = el('input', 'field'), word = el('input', 'field'), hint = el('p', 'lead', say('signLead')), box = el('div', 'settings'); let busy = false;
    const enter = async (): Promise<void> => {
      if (busy) return; const empty = [name, word].find((i) => !i.value.trim()); if (empty) { empty.focus(); return; } busy = true; hint.textContent = say('signBusy'); const ok = await this.d.signIn(name.value, word.value).catch(() => false); busy = false; if (this.page !== 'sign' || !hint.isConnected) return;
      if (ok) this.show('settings'); else { hint.textContent = say('signWrong'); word.select(); }
    };
    name.type = 'text'; word.type = 'password'; name.autocomplete = 'username'; word.autocomplete = 'current-password'; name.autocapitalize = 'none'; name.enterKeyHint = 'next'; name.dataset.start = ''; word.enterKeyHint = 'go'; for (const i of [name, word]) { i.maxLength = 64; i.spellcheck = false; i.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (i === name && !word.value) word.focus(); else void enter(); }); }
    hint.setAttribute('role', 'status'); this.line(box, 'login', name); this.line(box, 'word', word); return [el('section', 'panel', box, hint, button('go enter', () => void enter(), say('signIn')))];
  }

  // ---------------------------------------------------------------- what is played, and where
  /** The towns side by side. */
  private towns(now: () => string, pick: (id: string) => void): HTMLElement {
    const box = group('towns', 'town'), see = (): void => mark(box, 'id', now()); box.append(...MAP_IDS.map((id) => { const b = button('town', () => { pick(id); see(); }, picture(id), el('span', '', townName(id))); b.dataset.id = id; return b; })); see(); return box;
  }
  /** What one plays with bots, or in a room of one's own. */
  private match(room: boolean): Node[] {
    const s = this.s, k = room ? 'roomMode' : 'mode', kinds = group('kinds', 'mode'), rule = el('p', 'lead'), set = el('div', 'settings'), go = button('go', () => { if (room) this.d.meet(null, true); else { this.before = 'bots'; this.d.fight(); } }, say(room ? 'openRoom' : 'begin')); if (!room) go.dataset.to = 'side';
    const tell = (): void => { const m = s[k]; rule.textContent = say(RULE[m], m === 'practice' ? '' : goalOf(m, s)); }, see = (): void => {
      const m = s[k]; mark(kinds, 'mode', m); tell(); set.replaceChildren(); if (m === 'practice') return;
      this.choice(set, 'strength', LEVEL_NAMES.map((n, i) => [i, say(n)] as const), () => s.level, (level) => this.d.change({ level })); if (m === 'bomb') { this.choice(set, 'matchLength', [['full', say('fullMatch')], ['short', say('shortMatch')]] as const, () => s.length, (length) => { this.d.change({ length }); tell(); }); this.tick(set, 'friendlyFire', 'friendly'); } else this.count(set, 'howMany', room ? 'roomBots' : 'bots', m === 'together' || !room ? 1 : 0);
    };
    kinds.append(...PLAYS.filter(([m]) => m !== (room ? 'practice' : 'together')).map(([m, icon]) => { const b = button('kind', () => { this.d.change({ [k]: m, ...(m === 'together' && !s.roomBots ? { roomBots: 4 } : {}) }); see(); }, sign(icon), el('span', '', say(m))); b.dataset.mode = m; if (m === s[k]) b.dataset.start = ''; return b; }));
    see(); return [kinds, el('div', 'choose', this.towns(() => s.map, (map) => this.d.change({ map })), rule, el('div', 'last', set, go))];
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
    for (const i of [name, code]) { i.type = 'text'; i.autocomplete = 'off'; i.spellcheck = false; } name.enterKeyHint = 'done'; code.inputMode = this.touch ? 'none' : 'numeric'; hint.setAttribute('role', 'status'); this.line(me, 'yourName', name); this.line(other, 'friendCode', code);
    const wipe = button('wipe', () => put(this.code.slice(0, -1))); wipe.innerHTML = '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M7.5 1.5H22v13H7.5L1.5 8zM11 5l6 6M17 5l-6 6"/></svg>'; wipe.setAttribute('aria-label', say('erase')); const tiles = this.touch ? el('div', 'tiles', ...'1234567890'.split('').map((d) => button('', () => put(this.code + d), d)), wipe) : null;
    return [el('section', 'panel', el('h3', '', say('friendLead')), me, el('div', 'rows', this.row('roomRules', () => this.show('rules'), `${townName(s.map)}. ${s.roomMode === 'bomb' ? say('bomb') : say('rulesNote', say(s.roomMode), s.roomBots)}`, 'rules')), button('go', () => this.d.meet(null, true), say('openRoom'))), el('section', 'panel', el('h3', '', say('joinRoom')), other, tiles, hint, button('go enter', enter, say('enterRoom')))];
  }
  /** Without an invitation to the page a friend has nowhere to type the code. */
  private offer(): void { const b = this.invite; if (!b) return; b.hidden = !this.guests; b.replaceChildren(say('invite'), ...(this.guests === 'none' ? [el('small', '', say('onlyYou'))] : [])); }
  /** Before one plays: the code for the others, and who is there. */
  private room(): Node[] {
    const start = this.d.hall(); if (!start) return []; const road = this.road(), code = el('h2', 'code'), lead = el('p', 'lead'), go = button('go', () => this.d.play(), say('playNow')), again = button('go', () => this.d.meet(start.code || null, start.mine), say('tryAgain')), own = button('go', () => this.d.meet(start.code, true), say('openHere')), who = el('ul', 'who'), teams = [ATTACK, DEFEND].map((t) => el('section', `panel team ${sideOf(t)}`)), rule = el('p', 'lead'), send = this.d.share, link = send && this.row('sendLink', () => void send().then((copied) => { if (copied) link!.textContent = say('linkCopied'); }, () => {})); let was = ''; lead.setAttribute('role', 'status');
    const rack = this.row('weapons', () => this.show('rack'), this.arms(), 'rack'); this.look = () => {
      const h = this.d.hall(), now = JSON.stringify(h); if (!h || now === was) return; was = now; code.setAttribute('aria-label', `${say('room')} ${h.code}`); code.replaceChildren(...(h.code ? [...h.code].map((d) => el('b', '', d)) : [say('room')])); go.hidden = h.state !== 'open'; again.hidden = h.state !== 'failed'; own.hidden = h.state !== 'empty' && h.why !== 'nobody'; if (link) link.hidden = h.state !== 'open';
      lead.textContent = say(h.why ?? (h.state === 'going' ? (h.mine ? 'opening' : 'going') : h.state === 'empty' ? 'emptyRoom' : 'tellCode')); const siege = h.rules?.mode === 'bomb'; this.root.classList.toggle('lobby', siege); if (siege) benchesOf(h.people, h.warm).forEach((b, i) => teams[i]!.replaceChildren(...this.bench(b))); who.replaceChildren(...h.people.map((p) => el('li', p.me ? 'mine' : '', el('b', '', p.name || say(p.me ? 'you' : 'friend')), el('span', '', say(p.here ? 'playing' : 'gettingReady'))))); rule.textContent = h.rules ? `${townName(this.d.town())}. ${h.rules.mode === 'bomb' ? say('bomb') : say('rulesNote', say(h.rules.mode), h.rules.bots)}` : ''; road.hidden = !h.keeper; rule.hidden = siege && h.keeper; rack.hidden = !!h.rules && (siege || kitFor(h.rules.mode, 0) !== null); if (!this.touch && (document.activeElement === document.body || !document.activeElement)) [go, own, again].find((b) => !b.hidden)?.focus({ preventScroll: true });
    };
    this.offer(); return [teams[0]!, el('section', 'panel hall', code, lead, go, own, again), el('section', 'panel there', el('h3', '', say('inRoom')), who, rule, el('div', 'rows', this.invite, link, road, rack, this.row('settings', () => this.show('settings'), '', 'settings'))), teams[1]!];
  }
  /** A team in the room: who sits in it and what they do, and a way over to it. */
  private bench(b: Bench): Node[] {
    const over = b.free ? button('over', () => { this.d.stand(b.team); this.look(); }, say('comeOver')) : null; if (over) over.dataset.side = String(b.team);
    return [el('h3', '', el('b', '', say(b.team === ATTACK ? 'att' : 'def')), el('span', '', `${b.people} / ${b.seats.length}`)), el('ol', 'seats', ...b.seats.map((p) => (p ? el('li', `${p.me ? 'mine ' : ''}${p.mood}`, sign(p.mood === 'isReady' ? 'check' : b.team === ATTACK ? 'att' : 'def'), el('b', '', p.name || say(p.me ? 'you' : 'friend')), el('span', '', say(p.mood))) : el('li', 'bot', sign(b.team === ATTACK ? 'att' : 'def'), el('span', '', say('botSeat')))))), ...(over ? [over] : [])];
  }

  // ---------------------------------------------------------------- weapons
  /** All weapons side by side; the words about the one that was touched last stand beside them. */
  private weapons(): Node[] {
    if (![this.s.primary, this.s.sidearm].includes(this.shown)) this.shown = this.s.primary; const about = el('section', 'panel'), box = el('div', 'guns'), see = (): void => { box.querySelectorAll<HTMLElement>('.gun').forEach((g) => { const { id } = g.dataset; g.setAttribute('aria-pressed', String(id === this.s.primary || id === this.s.sidearm)); g.classList.toggle('seen', id === this.shown); }); about.replaceChildren(...this.words()); };
    const tile = (id: string): HTMLButtonElement => { const b = button('gun', () => { this.shown = id; this.d.take(id); see(); }, this.gallery.of(id), el('span', '', weapon(id).name)); b.dataset.id = id; if (id === this.shown) b.dataset.start = ''; return b; };
    box.append(el('h3', '', say('primary')), ...PRIMARIES.map(tile), el('h3', '', say('sidearm')), ...SIDEARMS.map(tile)); see(); return [box, about];
  }
  private words(): Node[] {
    const w = weapon(this.shown), fact = (key: TextKey, v: string): HTMLElement => el('div', '', el('dt', '', say(key)), el('dd', '', v)), hits = w.pellets > 1 ? `${w.pellets} × ${w.damage}` : String(w.damage);
    return [el('h2', '', w.name), el('p', 'lead', `${say(w.type)}. ${say(w.info)}`), el('dl', 'facts', fact('damage', hits), fact('magazine', String(w.mag)), fact('rate', number(60 / Math.max(w.interval, w.time.cycle ?? 0), 0)), fact('speed', `${number((w.speed * HU_MM) / 1000, 1)} ${{ kk: 'м/с', ru: 'м/с', en: 'm/s' }[language()]}`)), this.home === 'pause' ? button('go', () => this.d.play(), say('resume')) : el('p', 'lead soft', say('rackNote'))];
  }
}
/** A mouse with the button that is meant. */
function mouse(side: 'leftButton' | 'rightButton'): HTMLElement { const e = el('span', side === 'leftButton' ? 'mouse' : 'mouse right'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', say(side)); e.title = say(side); e.innerHTML = '<svg viewBox="0 0 16 22"><path d="M7.4 1.1A6.6 6.6 0 001.4 7.6V9h6z"/><rect x="1.4" y="1" width="13.2" height="20" rx="6.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'; return e; }
const number = (v: number, digits: number): string => v.toLocaleString(language() === 'en' ? 'en-US' : 'ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
