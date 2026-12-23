/** The pages on the wall: first screen, towns, bots, friends, pause, settings, weapon rack, and what is said when something goes wrong. */
import { LANGUAGES, RANGE, type Language, type Settings } from '../Client/settings.ts';
import { HU_MM } from '../Config/index.ts';
import { kitFor } from '../Game/kit.ts';
import { MODES, type Mode, type Rules } from '../Game/match.ts';
import { NAME, tidy } from '../Game/names.ts';
import { MAP_IDS, MAPS } from '../Maps/registry.ts';
import { CODE, isCode } from '../Net/link.ts';
import type { Guests } from '../Net/rooms.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';
import { columns } from './bricks.ts';
import { button, el } from './dom.ts';
import { Gallery } from './gallery.ts';
import { scaleIn } from './sideView.ts';
import { language, percent, say, setLanguage, type TextKey } from './text.ts';

export type Page = 'main' | 'pause' | 'settings' | 'sign' | 'buttons' | 'rack' | 'maps' | 'bots' | 'friend' | 'rules' | 'room';
/** Pages that are reached from another one than the first. */
const PARENT: Partial<Record<Page, Page>> = { rules: 'friend', sign: 'settings', buttons: 'settings' };
/** The room with friends, or the way there. */
export interface Hall { code: string; /** This page has opened it. */ mine: boolean; state: 'going' | 'empty' | 'open' | 'failed'; /** What went wrong. */ why: TextKey | null; rules: Rules | null; people: { name: string; /** Plays already. */ here: boolean; me: boolean }[]; /** This page keeps the room, so it can begin a new round. */ keeper: boolean }
/** What the pages can ask for. */
export interface Deeds {
  /** Goes on with what was played. */ play(): void; practise(): void; /** Begins a match with bots. */ fight(): void; again(): void; /** Back to the first page; the match is over. */ leave(): void; /** What wins: falls, or rounds with the bomb. */ goal(m: Mode): number;
  take(id: string): void; /** The rules of what is played choose the weapons, so the rack is of no use. */ issued(): boolean; change(s: Partial<Settings>): void; /** In rounds with the bomb: whether the player goes over to the other side, and a way to change that. */ side(): { other: boolean; turn(): void } | null; /** Loads the town anew with another picture quality. */ apply(): void; reload(): void;
  /** Goes to full screen or back; false if that is refused here. */ full(): Promise<boolean>; isFull(): boolean; /** There is a screen to fill: the game does not run as an app of its own that has all of it. */ canFull(): boolean; signal(kind: 'press' | 'hover'): void; /** Takes the wall away and lets the player move the buttons for fingers, or ends that. */ arrange(on: boolean): void; /** The wall has to cover everything; the page needs a second sheet, or the room of the name. */ cover(yes: boolean, two: boolean, bare?: boolean): void; /** What is played. */ now(): 'practice' | 'match';
  /** The town that is there. */ town(): string; /** Goes to another one, then shows the page `back`. */ travel(id: string, back: Page): void;
  /** Enters the room with this code, or opens it, a new one if there is no code. */ meet(code: string | null, mine: boolean): void; /** Goes out of the room before playing. */ part(): void; hall(): Hall | null; /** Sends a friend the address of the room; true if it was only copied. Nothing where friends cannot open it. */ share: (() => Promise<boolean>) | null; /** Ties a button to the sheet for inviting friends to the page; gives what a press has to do. Nothing where everybody can open the page. */ invite(at: HTMLElement, change: (g: Guests) => void): (() => void) | null;
  signed(): boolean; /** True if name and word belong together. */ signIn(name: string, word: string): Promise<boolean>; signOut(): void;
}
const PRIMARIES = WEAPONS.filter((w) => w.slot === 1).map((w) => w.id), SIDEARMS = WEAPONS.filter((w) => w.slot === 2).map((w) => w.id);
export const LEVEL_NAMES: readonly TextKey[] = ['easy', 'medium', 'hard', 'pro'];
const RULE: Record<Mode, TextKey> = { free: 'freeRule', teams: 'teamRule', together: 'togetherRule', bomb: 'bombRule', race: 'raceRule', snipers: 'sniperRule' };

export class Menu {
  readonly root = el('main', 'menu'); readonly rack = el('section', 'rack'); readonly gallery = new Gallery([...PRIMARIES, ...SIDEARMS]); page: Page | 'laying' | 'trouble' | null = null;
  /** Settings as they were when the town was loaded. */ loaded: Settings['quality'] = 'auto';
  private s: Settings; private d: Deeds; private touch: boolean; private home: 'main' | 'pause' | 'room' = 'main'; private shown = ''; /** The code that was typed last. */ code = ''; /** Looks again at what others change. */ look: () => void = () => {}; /** The town that is looked at on the page of towns, and the page from which one came there. */ private place = ''; private from: Page = 'main'; /** Why another town could not be reached. */ sorry: TextKey | null = null; private note: { key: TextKey; share: number } = { key: 'files', share: 0 }; private invite: HTMLButtonElement | null = null; private guests: Guests = null;

  constructor(settings: Settings, deeds: Deeds, touch: boolean) {
    this.s = settings; this.d = deeds; this.touch = touch; this.rack.hidden = true;
    for (const r of [this.root, this.rack]) { r.addEventListener('pointerover', (e) => { const b = (e.target as Element).closest('button'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget as Node | null)) deeds.signal('hover'); }); r.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) deeds.signal('press'); }); }
    addEventListener('keydown', (e) => this.key(e)); const b = button('row tall', () => ask?.()), ask = deeds.invite(b, (g) => { this.guests = g; this.offer(); }); if (ask) { this.invite = b; this.offer(); }
  }
  /** The page to which one goes back. */
  private up(p: Page): Page { return p === 'maps' ? this.from : PARENT[p] ?? this.home; }
  private turn(p: typeof this.page): void { const was = this.page; this.page = p; if ((was === 'buttons') !== (p === 'buttons')) this.d.arrange(p === 'buttons'); }
  /** Escape goes back, arrows move between the buttons. */
  private key(e: KeyboardEvent): void {
    if (!this.page || this.page === 'laying' || this.page === 'trouble') return; if (e.code === 'Escape' || (e.code === 'KeyB' && this.page === 'rack' && this.home === 'pause')) { e.preventDefault(); e.stopImmediatePropagation(); if (this.page === 'pause' || e.code === 'KeyB') this.d.play(); else if (this.page !== this.home) this.show(this.up(this.page)); return; }
    const way = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0; if (!way || (e.target as HTMLElement).matches?.('input')) return; const all = [...document.querySelectorAll<HTMLElement>('.menu button, .menu input, .rack button')], i = all.indexOf(document.activeElement as HTMLElement); e.preventDefault(); all[(i + way + all.length) % all.length]?.focus();
  }

  show(page: Page): void {
    this.look = () => {}; if (page === 'main' || page === 'pause' || page === 'room') this.home = page; const back = this.page && this.page !== 'laying' && this.page !== 'trouble' && this.page !== this.home ? this.page : null; this.root.hidden = page === 'buttons'; const whole = page === 'rack' || page === 'maps'; this.rack.hidden = !whole; this.rack.classList.toggle('towns', page === 'maps'); this.d.cover(whole, !whole, page === 'rack'); document.documentElement.lang = this.s.language; setLanguage(this.s.language); this.turn(page); if (page === 'buttons') return;
    if (page === 'settings') this.settings(); else if (page === 'sign') this.sign(); else if (page === 'rack') this.weapons(); else if (page === 'maps') this.towns(); else if (page === 'bots' || page === 'rules') this.match(page === 'rules'); else if (page === 'friend') this.friend(); else if (page === 'room') this.room(); else this.first(); this.root.scrollTop = 0; const at = back && (page === this.home || this.up(back) === page) ? this.root.querySelector<HTMLElement>(`[data-to=${back}]`) : this.root.querySelector<HTMLElement>('[data-start]') ?? this.root.querySelector<HTMLElement>('.go') ?? this.root.querySelector<HTMLElement>('button'); if (back || !this.touch) at?.focus({ preventScroll: true });
  }
  /** The screen has another shape; `u` is a course of the wall. A field in which somebody types stays in sight when the keyboard takes its part of the screen. */
  fit(u: number): void { this.gallery.fit(scaleIn(innerWidth, innerHeight, u)); this.spread(); const at = document.activeElement; if (at instanceof HTMLInputElement && at.matches('[type=text], [type=password], :not([type])')) at.scrollIntoView({ block: 'nearest' }); }
  hide(): void { this.turn(null); this.root.hidden = this.rack.hidden = true; }
  /** How far loading is. */
  laying(key: TextKey, share: number): void {
    this.note = { key, share }; if (this.page !== 'laying') { this.turn('laying'); this.look = () => {}; this.root.hidden = false; this.rack.hidden = true; this.d.cover(true, false); setLanguage(this.s.language); document.documentElement.lang = this.s.language; const b = el('b'), p = el('p'); p.setAttribute('role', 'status'); this.root.replaceChildren(el('div', 'col', el('div', 'laying', b, p), this.tongues())); }
    const [b, p] = this.root.querySelector('.laying')!.children as unknown as [HTMLElement, HTMLElement]; b.textContent = percent(Math.round(share * 100)); if (p.textContent !== say(key)) p.textContent = say(key);
  }
  /** `why`: the reason in the words of the machine, so that a picture of the screen tells enough to repair it. */
  trouble(key: TextKey, why = ''): void { this.turn('trouble'); this.root.hidden = false; this.rack.hidden = true; this.d.cover(true, false); setLanguage(this.s.language); document.documentElement.lang = this.s.language; const p = el('p', 'lead', say(key)); p.setAttribute('role', 'alert'); this.root.replaceChildren(el('div', 'col', p, button('go', () => this.d.reload(), say('reload')), ...(why ? [el('p', 'why', why)] : []), this.tongues(() => this.trouble(key, why)))); }

  private tongues(again: () => void = () => { if (this.page === 'laying') { this.page = null; this.laying(this.note.key, this.note.share); } else this.show(this.page as Page); }): HTMLElement {
    return el('div', 'tongues', ...(Object.keys(LANGUAGES) as Language[]).map((l) => { const b = button('', () => { this.d.change({ language: l }); again(); }, LANGUAGES[l]); b.lang = l; b.setAttribute('aria-pressed', String(l === this.s.language)); return b; }));
  }
  /** The weapons that are taken along; a name stays on one line. */
  private arms(): string { return [this.s.primary, this.s.sidearm].map((id) => weapon(id).name.replace(' ', '\u00a0')).join(', '); }
  /** Leads to the page of towns. */
  private road(): HTMLButtonElement { return this.row('town', () => { this.from = this.page as Page; this.place = this.d.town(); this.sorry = null; this.show('maps'); }, say(MAPS[this.d.town()]!.meta.name), 'maps'); }
  private row(key: TextKey, act: () => void, note = '', to = ''): HTMLButtonElement { const b = button('row', act, say(key), note ? el('small', '', note) : null); if (to) b.dataset.to = to; return b; }
  /** The two sheets of a page; on most screens the second one stands below the first. */
  private sheets(first: (Node | null)[], second: (Node | null)[]): void { this.root.replaceChildren(el('div', 'col', ...first), el('div', 'col', ...second)); }

  private first(): void {
    const start = this.home === 'main', hall = this.d.hall(), last = this.tongues(), big = (key: TextKey, act: () => void, to = ''): HTMLButtonElement => { const b = button('go', act, say(key)); if (to) b.dataset.to = to; return b; }, more = [start || !this.d.issued() ? this.row('rack', () => this.show('rack'), this.arms(), 'rack') : null, this.row('settings', () => this.show('settings'), '', 'settings')], wide = this.d.isFull() ? 'window' as const : 'full' as const; if (this.d.canFull()) { if (this.touch) more.push(this.screen(wide)); else last.append(button('full', () => void this.d.full(), say(wide))); }
    if (start) this.sheets([el('h1', 'unseen', 'ҚАМАЛ'), el('div', 'ways', big('withBots', () => this.show('bots'), 'bots'), big('withFriend', () => this.show('friend'), 'friend'), big('practice', () => this.d.practise(), 'practice'))], [el('div', 'rows', this.road(), ...more), ...(this.touch ? [] : [this.keys()]), last]);
    else this.sheets([el('h1', 'unseen', 'ҚАМАЛ'), el('p', 'lead', hall ? say('goesOn', hall.code) : say('paused')), big('resume', () => this.d.play()), el('div', 'rows', hall && !hall.keeper ? null : this.row('again', () => this.d.again(), '', 'again'), this.row(hall ? 'leaveRoom' : this.d.now() === 'match' ? 'leaveMatch' : 'toFirst', () => this.d.leave(), '', 'leave'))], [el('div', 'rows', hall?.keeper ? this.road() : null, this.sides(), ...more), ...(this.touch ? [] : [this.keys()]), last]);
  }
  /** Full screen on a phone. An app that shows the page may refuse it; then the row tells where it works. */
  private screen(key: 'full' | 'window'): HTMLButtonElement { const b: HTMLButtonElement = this.row(key, () => void this.d.full().then((ok) => { if (!ok && !b.querySelector('small')) b.append(el('small', '', say(!/iPhone|iPod/.test(navigator.userAgent) ? 'fullChrome' : this.d.share ? 'fullHome' : 'fullNot'))); }), '', 'full'); return b; }
  /** Goes over to the other side with the next round. */
  private sides(): HTMLElement | null { const s = this.d.side(); if (!s) return null; const b = this.row('changeSides', () => { s.turn(); this.show('pause'); }, s.other ? say('fromNext') : '', 'side'); b.setAttribute('aria-pressed', String(s.other)); return b; }
  private keys(): HTMLElement {
    const list: [TextKey, string | HTMLElement][] = [['keyMove', 'W A S D'], ['look', say('mouse')], ['keyFire', mouse('leftButton')], ['keyAim', mouse('rightButton')], ['keyJump', say('space')], ['keyReload', 'R'], ['keyDuck', 'C'], ['keyWeapon', '1 2 3'], ['keyGrenade', '4'], ['keySlow', 'Shift'], ['keyUse', 'E'], ['putDown', 'G'], ['keyLast', 'Q'], ['rack', 'B'], ['keyTable', 'Tab'], ['keyInspect', 'F'], ['keyPause', 'Esc']];
    return el('dl', 'keys', ...list.map(([k, v]) => el('div', '', el('dt', '', say(k)), el('dd', '', v))));
  }

  // ---------------------------------------------------------------- pages with something to choose
  private title(name: string | HTMLElement, back: () => void = () => this.show(this.home)): HTMLElement { return el('div', 'title', typeof name === 'string' ? el('h2', '', name) : name, button('back', back, say('back'))); }
  private line(box: HTMLElement, key: TextKey, control: HTMLElement, wide = false): void { const l = el('span', '', say(key)); l.id = `set-${key}`; control.setAttribute('aria-labelledby', l.id); if (wide) control.classList.add('wide'); box.append(l, control); }
  private tick(box: HTMLElement, key: TextKey, k: 'invertY' | 'rate'): void { const i = el('input'); i.type = 'checkbox'; i.checked = this.s[k]; i.addEventListener('change', () => this.d.change({ [k]: i.checked })); this.line(box, key, i); }
  private slide(box: HTMLElement, key: TextKey, k: keyof typeof RANGE, step: number, show: (v: number) => string, lo: number = RANGE[k][0]): void {
    const hi = RANGE[k][1], i = el('input'), o = el('output'), put = (): void => { i.style.setProperty('--share', `${((+i.value - lo) / (hi - lo)) * 100}%`); o.textContent = show(+i.value); }; i.type = 'range'; i.min = String(lo); i.max = String(hi); i.step = String(step); i.value = String(this.s[k]); put(); i.addEventListener('input', () => { put(); this.d.change({ [k]: +i.value }); }); i.addEventListener('change', () => { if (k !== 'sensitivity' && k !== 'brightness') this.d.signal('press'); });
    const l = el('span', '', say(key)); l.id = `set-${key}`; i.setAttribute('aria-labelledby', l.id); box.append(l, el('div', 'slide', i, o));
  }
  private choice<T extends string | number>(box: HTMLElement, key: TextKey, all: readonly (readonly [T, string])[], now: () => T, pick: (v: T) => void, wide = false): void {
    const c = el('div', 'choice'), mark = (): void => c.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(all[i]![0] === now()))); c.setAttribute('role', 'group'); c.append(...all.map(([v, name]) => button('', () => { pick(v); mark(); }, name))); mark(); this.line(box, key, c, wide);
  }
  private settings(): void {
    const s = this.s, one = el('div', 'settings'), two = el('div', 'settings');
    this.choice(one, 'language', Object.entries(LANGUAGES) as [Language, string][], () => s.language, (l) => { this.d.change({ language: l }); this.show('settings'); }, true);
    const apply = button('go wide', () => this.d.apply(), say('apply')), fresh = (): void => { apply.hidden = s.quality === this.loaded; }; if (!this.d.hall()) this.choice(one, 'quality', (['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => [q, say(q)] as const), () => s.quality, (q) => { this.d.change({ quality: q }); fresh(); }, true); fresh(); if (!this.d.hall()) one.append(apply);
    this.slide(two, this.touch ? 'touchSense' : 'sensitivity', 'sensitivity', 0.1, (v) => number(v, 1)); this.tick(two, 'invert', 'invertY');
    for (const k of ['master', 'effects', 'ambience', 'brightness'] as const) this.slide(two, k, k, 0.05, (v) => percent(v * 100)); this.tick(two, 'showRate', 'rate');
    this.sheets([this.title(say('settings')), one], [two, el('div', this.touch ? 'rows pair' : 'rows', this.touch ? this.row('buttons', () => this.show('buttons'), '', 'buttons') : null, this.d.signed() ? this.row('signOut', () => { this.d.signOut(); this.show('settings'); }, say('signedIn'), 'sign') : this.row('signIn', () => this.show('sign'), '', 'sign'))]);
  }
  /** Login and password stand on top of their sheet: on a phone the keyboard covers everything below. */
  private sign(): void {
    const name = el('input', 'field'), word = el('input', 'field'), hint = el('p', 'lead'), box = el('div', 'settings'); let busy = false;
    const enter = async (): Promise<void> => {
      if (busy) return; const empty = [name, word].find((i) => !i.value.trim()); if (empty) { empty.focus(); return; } busy = true; hint.textContent = say('signBusy'); const ok = await this.d.signIn(name.value, word.value).catch(() => false); busy = false; if (this.page !== 'sign' || !hint.isConnected) return;
      if (ok) this.show('settings'); else { hint.textContent = say('signWrong'); word.select(); }
    };
    name.type = 'text'; word.type = 'password'; name.autocomplete = 'username'; word.autocomplete = 'current-password'; name.autocapitalize = 'none'; name.enterKeyHint = 'next'; name.dataset.start = ''; word.enterKeyHint = 'go'; for (const i of [name, word]) { i.maxLength = 64; i.spellcheck = false; i.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (i === name && !word.value) word.focus(); else void enter(); }); }
    hint.setAttribute('role', 'status'); this.line(box, 'login', name); this.line(box, 'word', word); this.sheets([this.title(say('signIn'), () => this.show('settings')), el('p', 'lead', say('signLead'))], [box, button('go enter', () => void enter(), say('signIn')), hint]);
  }
  /** How a match with bots is played, or the one in a room of one's own. */
  private match(room: boolean): void {
    const s = this.s, m = room ? 'roomMode' : 'mode', box = el('div', 'settings'); this.choice(box, 'mode', MODES.filter((x) => room || x !== 'together').map((x) => [x, say(x)] as const), () => s[m], (x) => { this.d.change({ [m]: x, ...(x === 'together' && !s.roomBots ? { roomBots: 4 } : {}) }); this.show(this.page as Page); if (!this.touch) this.root.querySelector<HTMLElement>('.choice [aria-pressed=true]')?.focus(); }, true);
    this.slide(box, 'howMany', room ? 'roomBots' : 'bots', 1, String, room && s.roomMode === 'together' ? 1 : undefined); this.choice(box, 'strength', LEVEL_NAMES.map((n, i) => [i, say(n)] as const), () => s.level, (level) => this.d.change({ level }), true);
    this.sheets([this.title(say(room ? 'roomRules' : 'withBots'), room ? () => this.show('friend') : undefined), el('p', 'lead', say(RULE[s[m]], this.d.goal(s[m]))), button('go', () => (room ? this.d.meet(null, true) : this.d.fight()), say(room ? 'openRoom' : 'begin'))], [el('div', 'rows', this.road()), box]);
  }

  // ---------------------------------------------------------------- a room with friends
  /** Opens a room, or finds the one of a friend. */
  private friend(): void {
    const s = this.s, name = el('input', 'field'), code = el('input', 'field digits'), hint = el('p', 'lead'), box = el('div', 'settings'), put = (v: string): void => { this.code = code.value = v.replace(/\D/g, '').slice(0, CODE); hint.textContent = ''; }, enter = (): void => { if (isCode(this.code)) this.d.meet(this.code, false); else hint.textContent = say('fiveDigits'); };
    name.value = s.name; name.maxLength = NAME; name.addEventListener('input', () => this.d.change({ name: tidy(name.value) })); put(this.code); code.addEventListener('input', () => put(code.value)); code.addEventListener('keydown', (e) => { if (e.key === 'Enter') enter(); }); name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { if (this.touch) name.blur(); else code.focus(); } });
    // on a phone the digits stand on the wall, so that no keyboard has to cover it
    for (const i of [name, code]) { i.type = 'text'; i.autocomplete = 'off'; i.spellcheck = false; } name.enterKeyHint = 'done'; code.inputMode = this.touch ? 'none' : 'numeric'; hint.setAttribute('role', 'status'); this.line(box, 'yourName', name); this.line(box, 'friendCode', code);
    const wipe = button('wipe', () => put(this.code.slice(0, -1))); wipe.innerHTML = '<svg viewBox="0 0 24 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M7.5 1.5H22v13H7.5L1.5 8zM11 5l6 6M17 5l-6 6"/></svg>'; wipe.setAttribute('aria-label', say('erase')); const tiles = this.touch ? el('div', 'tiles', ...'1234567890'.split('').map((d) => button('', () => put(this.code + d), d)), wipe) : null;
    this.sheets([this.title(say('withFriend')), el('p', 'lead', say('friendLead')), button('go', () => this.d.meet(null, true), say('openRoom')), el('div', 'rows', this.row('roomRules', () => this.show('rules'), say('rulesNote', say(s.roomMode), s.roomBots), 'rules'))], [box, tiles, hint, button('go enter', enter, say('enterRoom'))]);
  }
  /** Without an invitation to the page a friend has nowhere to type the code. */
  private offer(): void { const b = this.invite; if (!b) return; b.hidden = !this.guests; b.replaceChildren(say('invite'), ...(this.guests === 'none' ? [el('small', '', say('onlyYou'))] : [])); }
  /** Before one plays: the code for the others, and who is there. */
  private room(): void {
    const start = this.d.hall(); if (!start) return; const road = this.road(), code = el('h2', 'code'), lead = el('p', 'lead'), go = button('go', () => this.d.play(), say('playNow')), again = button('go', () => this.d.meet(start.code || null, start.mine), say('tryAgain')), own = button('go', () => this.d.meet(start.code, true), say('openHere')), who = el('ul', 'who'), rule = el('p', 'lead'), send = this.d.share, link = send && this.row('sendLink', () => void send().then((copied) => { if (copied) link!.textContent = say('linkCopied'); }, () => {})); let was = ''; lead.setAttribute('role', 'status');
    const rack = this.row('rack', () => this.show('rack'), this.arms(), 'rack'); this.look = () => {
      const h = this.d.hall(), now = JSON.stringify(h); if (!h || now === was) return; was = now; code.setAttribute('aria-label', `${say('room')} ${h.code}`); code.replaceChildren(...(h.code ? [...h.code].map((d) => el('b', '', d)) : [say('room')])); go.hidden = h.state !== 'open'; again.hidden = h.state !== 'failed'; own.hidden = h.state !== 'empty' && h.why !== 'nobody'; if (link) link.hidden = h.state !== 'open';
      lead.textContent = say(h.why ?? (h.state === 'going' ? (h.mine ? 'opening' : 'going') : h.state === 'empty' ? 'emptyRoom' : 'tellCode')); who.replaceChildren(...h.people.map((p) => el('li', p.me ? 'me' : '', el('b', '', p.name || say(p.me ? 'you' : 'friend')), el('span', '', say(p.here ? 'playing' : 'gettingReady'))))); rule.textContent = h.rules ? `${say(MAPS[this.d.town()]!.meta.name)}. ${say('rulesNote', say(h.rules.mode), h.rules.bots)}` : ''; road.hidden = !h.keeper; rack.hidden = !!h.rules && kitFor(h.rules.mode, 0) !== null; if (!this.touch && (document.activeElement === document.body || !document.activeElement)) [go, own, again].find((b) => !b.hidden)?.focus({ preventScroll: true });
    };
    const last = this.tongues(); last.classList.add('spare'); this.offer(); this.sheets([this.title(code, () => this.d.part()), lead, go, own, again], [el('h3', '', say('inRoom')), who, rule, el('div', 'rows', this.invite, link, road, rack, this.row('settings', () => this.show('settings'), '', 'settings')), last]); this.look();
  }

  /** The towns as openings in the wall; the words about the one that is looked at stand beside. */
  private towns(): void {
    const mark = (): void => { this.rack.querySelectorAll<HTMLElement>('.town').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.id === this.place))); this.about(); };
    this.rack.setAttribute('aria-label', say('town')); this.rack.replaceChildren(...MAP_IDS.map((id, i) => {
      const img = el('img'), hole = el('span', 'hole', img), b = button('town', () => { this.place = id; this.sorry = null; mark(); }, hole, el('span', 'name', say(MAPS[id]!.meta.name))); img.src = `${import.meta.env.BASE_URL}maps/${id}.webp`; img.alt = ''; img.draggable = false; hole.style.clipPath = breach(i); b.dataset.id = id; return b;
    })); this.spread(); mark();
  }
  /** As many columns of openings as make them largest; the last one takes the room that is left. */
  private spread(): void {
    const all = [...this.rack.querySelectorAll<HTMLElement>('.town')], n = all.length; if (!n || this.rack.hidden) return; const { width, height } = this.rack.getBoundingClientRect(), gap = getComputedStyle(this.rack), c = columns(n, width, height, parseFloat(gap.columnGap), parseFloat(gap.rowGap), Math.max(...all.map((t) => t.querySelector<HTMLElement>('.name')!.offsetWidth)));
    this.rack.style.setProperty('--cols', String(c)); all[n - 1]!.style.gridColumn = `span ${c - ((n - 1) % c)}`;
  }
  private about(): void {
    const { name, blurb } = MAPS[this.place]!.meta, here = this.place === this.d.town(), words = el('p', 'lead', this.sorry ? say(this.sorry) : say(blurb)); if (this.sorry) words.setAttribute('role', 'alert');
    this.root.replaceChildren(el('div', 'col', this.title(say(name), () => this.show(this.from)), words, button('go stay', () => (here ? this.show(this.from) : this.d.travel(this.place, this.from)), say(here ? 'taken' : 'goThere'))));
  }

  /** All weapons on the wall; the words about the chosen one stand beside. */
  private weapons(): void {
    if (![this.s.primary, this.s.sidearm].includes(this.shown)) this.shown = this.s.primary; const hang = (id: string, small: boolean): HTMLButtonElement => { const w = weapon(id), b = button(small ? 'gun small' : 'gun', () => { this.shown = id; this.d.take(id); this.rack.querySelectorAll<HTMLElement>('.gun').forEach((g) => g.setAttribute('aria-pressed', String(g.dataset.id === this.s.primary || g.dataset.id === this.s.sidearm))); this.words(); }, this.gallery.of(id), el('span', '', w.name)); b.dataset.id = id; b.setAttribute('aria-pressed', String(id === this.s.primary || id === this.s.sidearm)); return b; };
    this.rack.setAttribute('aria-label', say('rack')); this.rack.replaceChildren(...PRIMARIES.map((id) => hang(id, false)), ...SIDEARMS.map((id) => hang(id, true))); this.words();
  }
  private words(): void {
    const w = weapon(this.shown), fact = (key: TextKey, v: string): HTMLElement => el('div', '', el('dt', '', say(key)), el('dd', '', v)), hits = w.pellets > 1 ? `${w.pellets} × ${w.damage}` : String(w.damage);
    this.root.replaceChildren(el('div', 'col',
      el('p', 'lead pick', say('pick')), this.title(w.name), el('p', 'lead', `${say(w.type)}. ${say(w.info)}`), el('dl', 'facts', fact('damage', hits), fact('magazine', String(w.mag)), fact('rate', number(60 / Math.max(w.interval, w.time.cycle ?? 0), 0)), fact('speed', `${number((w.speed * HU_MM) / 1000, 1)} ${{ kk: 'м/с', ru: 'м/с', en: 'm/s' }[language()]}`), w.zoom.length ? el('div', '', el('dt', '', say('scoped'))) : null),
      button('go stay', () => (this.home === 'pause' ? this.d.play() : this.show(this.home)), say(this.home === 'pause' ? 'resume' : 'taken'))));
  }
}
/** Outline of an opening in the wall: whole bricks have fallen out, so its sides are toothed. */
function breach(n: number): string {
  const left: string[] = [], right: string[] = []; for (let r = 0; r < 60; r++) { const a = (r % 2) + (((r + n) * 7) % 5 < 2 ? 1 : 0), b = ((r + 1) % 2) + (((r + n) * 5) % 7 < 3 ? 1 : 0); for (const y of [r, r + 1]) { left.unshift(`calc(var(--u) * ${a}) calc(var(--u) * ${y})`); right.push(`calc(100% - var(--u) * ${b}) calc(var(--u) * ${y})`); } }
  return `polygon(${[...right, ...left].join()})`;
}
/** A mouse with the button that is meant. */
function mouse(side: 'leftButton' | 'rightButton'): HTMLElement { const e = el('span', side === 'leftButton' ? 'mouse' : 'mouse right'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', say(side)); e.title = say(side); e.innerHTML = '<svg viewBox="0 0 16 22"><path d="M7.4 1.1A6.6 6.6 0 001.4 7.6V9h6z"/><rect x="1.4" y="1" width="13.2" height="20" rx="6.6" fill="none" stroke-width="1.8"/></svg>'; return e; }
const number = (v: number, digits: number): string => v.toLocaleString(language() === 'en' ? 'en-US' : 'ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
