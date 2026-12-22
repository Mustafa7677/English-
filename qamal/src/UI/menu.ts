/** The pages on the wall: first screen, bots, pause, settings, weapon rack, and what is said when something goes wrong. */
import { LANGUAGES, RANGE, type Language, type Settings } from '../Client/settings.ts';
import { HU_MM } from '../Config/index.ts';
import type { Mode } from '../Game/match.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';
import { button, el } from './dom.ts';
import { Gallery } from './gallery.ts';
import { language, say, setLanguage, type TextKey } from './text.ts';

export type Page = 'main' | 'pause' | 'settings' | 'rack' | 'bots';
/** What the pages can ask for. */
export interface Deeds {
  /** Goes on with what was played. */ play(): void; practise(): void; /** Begins a match with bots. */ fight(): void; again(): void; /** Back to the first page; the match is over. */ leave(): void; /** Falls that win a round. */ goal(m: Mode): number;
  take(id: string): void; change(s: Partial<Settings>): void; /** Loads the town anew with another picture quality. */ apply(): void; reload(): void;
  full(): void; isFull(): boolean; canFull: boolean; signal(kind: 'press' | 'hover'): void; /** The wall has to cover everything; the page needs a second sheet. */ cover(yes: boolean, two: boolean): void; /** What is played. */ now(): 'practice' | 'match';
}
const PRIMARIES = WEAPONS.filter((w) => w.slot === 1).map((w) => w.id), SIDEARMS = WEAPONS.filter((w) => w.slot === 2).map((w) => w.id);
export const LEVEL_NAMES: readonly TextKey[] = ['easy', 'medium', 'hard', 'pro'];

export class Menu {
  readonly root = el('main', 'menu'); readonly rack = el('section', 'rack'); readonly gallery = new Gallery([...PRIMARIES, ...SIDEARMS]); page: Page | 'laying' | 'trouble' | null = null;
  /** Settings as they were when the town was loaded. */ loaded: Settings['quality'] = 'auto';
  private s: Settings; private d: Deeds; private touch: boolean; private home: 'main' | 'pause' = 'main'; private shown = ''; private targets: number; private note: { key: TextKey; share: number } = { key: 'files', share: 0 };

  constructor(settings: Settings, deeds: Deeds, touch: boolean, targets: number) {
    this.s = settings; this.d = deeds; this.touch = touch; this.targets = targets; this.rack.hidden = true;
    for (const r of [this.root, this.rack]) { r.addEventListener('pointerover', (e) => { const b = (e.target as Element).closest('button'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget as Node | null)) deeds.signal('hover'); }); r.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) deeds.signal('press'); }); }
    addEventListener('keydown', (e) => this.key(e));
  }
  /** Escape goes back, arrows move between the buttons. */
  private key(e: KeyboardEvent): void {
    if (!this.page || this.page === 'laying' || this.page === 'trouble') return; if (e.code === 'Escape' || (e.code === 'KeyB' && this.page === 'rack' && this.home === 'pause')) { e.preventDefault(); e.stopImmediatePropagation(); if (this.page === 'pause' || e.code === 'KeyB') this.d.play(); else if (this.page !== 'main') this.show(this.home); return; }
    const way = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0; if (!way || (e.target as HTMLElement).matches?.('input')) return; const all = [...document.querySelectorAll<HTMLElement>('.menu button, .menu input, .rack button')], i = all.indexOf(document.activeElement as HTMLElement); e.preventDefault(); all[(i + way + all.length) % all.length]?.focus();
  }

  show(page: Page): void {
    if (page === 'main' || page === 'pause') this.home = page; const back = this.page && this.page !== 'laying' && this.page !== 'trouble' && this.page !== this.home ? this.page : null; this.page = page; this.root.hidden = false; this.rack.hidden = page !== 'rack'; this.d.cover(page === 'rack', page !== 'rack'); document.documentElement.lang = this.s.language; setLanguage(this.s.language);
    if (page === 'settings') this.settings(); else if (page === 'rack') this.weapons(); else if (page === 'bots') this.bots(); else this.first(); this.root.scrollTop = 0; const at = back && page === this.home ? this.root.querySelector<HTMLElement>(`[data-to=${back}]`) : this.root.querySelector<HTMLElement>('.go') ?? this.root.querySelector<HTMLElement>('button'); if (back || !this.touch) at?.focus({ preventScroll: true });
  }
  /** The longest weapon has to fit into its half of the rack. `u` is a course of the wall. */
  fit(u: number): void { const w = innerWidth > innerHeight ? innerWidth - 85 * u : innerWidth - 10 * u; this.gallery.fit(Math.min(u * 0.8, w / 2 / 52)); }
  hide(): void { this.page = null; this.root.hidden = this.rack.hidden = true; }
  /** How far loading is. */
  laying(key: TextKey, share: number): void {
    this.note = { key, share }; if (this.page !== 'laying') { this.page = 'laying'; this.root.hidden = false; this.rack.hidden = true; this.d.cover(true, false); setLanguage(this.s.language); document.documentElement.lang = this.s.language; const b = el('b'), p = el('p'); p.setAttribute('role', 'status'); this.root.replaceChildren(el('div', 'col', el('div', 'laying', b, p), this.tongues())); }
    const [b, p] = this.root.querySelector('.laying')!.children as unknown as [HTMLElement, HTMLElement]; b.textContent = percent(Math.round(share * 100)); if (p.textContent !== say(key)) p.textContent = say(key);
  }
  /** `why`: the reason in the words of the machine, so that a picture of the screen tells enough to repair it. */
  trouble(key: TextKey, why = ''): void { this.page = 'trouble'; this.root.hidden = false; this.rack.hidden = true; this.d.cover(true, false); setLanguage(this.s.language); document.documentElement.lang = this.s.language; const p = el('p', 'lead', say(key)); p.setAttribute('role', 'alert'); this.root.replaceChildren(el('div', 'col', p, button('go', () => this.d.reload(), say('reload')), ...(why ? [el('p', 'why', why)] : []), this.tongues(() => this.trouble(key, why)))); }

  private tongues(again: () => void = () => { if (this.page === 'laying') { this.page = null; this.laying(this.note.key, this.note.share); } else this.show(this.page as Page); }): HTMLElement {
    return el('div', 'tongues', ...(Object.keys(LANGUAGES) as Language[]).map((l) => { const b = button('', () => { this.d.change({ language: l }); again(); }, LANGUAGES[l]); b.lang = l; b.setAttribute('aria-pressed', String(l === this.s.language)); return b; }));
  }
  private row(key: TextKey, act: () => void, note = '', to = ''): HTMLButtonElement { const b = button('row', act, say(key), note ? el('small', '', note) : null); if (to) b.dataset.to = to; return b; }
  /** The two sheets of a page; on most screens the second one stands below the first. */
  private sheets(first: (Node | null)[], second: (Node | null)[]): void { this.root.replaceChildren(el('div', 'col', ...first), el('div', 'col', ...second)); }

  private first(): void {
    const start = this.home === 'main', full = this.d.canFull ? this.row(this.d.isFull() ? 'window' : 'full', () => { this.d.full(); }) : null, big = (key: TextKey, act: () => void, to = ''): HTMLButtonElement => { const b = button('go', act, say(key)); if (to) b.dataset.to = to; return b; }, more = [this.row('rack', () => this.show('rack'), `${weapon(this.s.primary).name}, ${weapon(this.s.sidearm).name}`, 'rack'), this.row('settings', () => this.show('settings'), '', 'settings'), full];
    if (start) this.sheets([el('h1', 'unseen', 'ҚАМАЛ'), el('div', 'ways', big('withBots', () => this.show('bots'), 'bots'), big('practice', () => this.d.practise(), 'practice'))], [el('div', 'rows', ...more), ...(this.touch ? [] : [this.keys()]), this.tongues()]);
    else this.sheets([el('h1', 'unseen', 'ҚАМАЛ'), el('p', 'lead', say('paused')), big('resume', () => this.d.play()), el('div', 'rows', this.row('again', () => this.d.again(), '', 'again'), this.row(this.d.now() === 'match' ? 'leaveMatch' : 'toFirst', () => this.d.leave(), '', 'leave'))], [el('div', 'rows', ...more), ...(this.touch ? [] : [this.keys()]), this.tongues()]);
  }
  private keys(): HTMLElement {
    const list: [TextKey, string | HTMLElement][] = [['keyMove', 'W A S D'], ['look', say('mouse')], ['keyFire', mouse('leftButton')], ['keyAim', mouse('rightButton')], ['keyJump', say('space')], ['keyReload', 'R'], ['keyDuck', 'C'], ['keyWeapon', '1 2 3'], ['keySlow', 'Shift'], ['keyLast', 'Q'], ['rack', 'B'], ['keyTable', 'Tab'], ['keyInspect', 'F'], ['keyPause', 'Esc']];
    return el('dl', 'keys', ...list.map(([k, v]) => el('div', '', el('dt', '', say(k)), el('dd', '', v))));
  }

  // ---------------------------------------------------------------- pages with something to choose
  private title(name: string): HTMLElement { return el('div', 'title', el('h2', '', name), button('back', () => this.show(this.home), say('back'))); }
  private line(box: HTMLElement, key: TextKey, control: HTMLElement, wide = false): void { const l = el('span', '', say(key)); l.id = `set-${key}`; control.setAttribute('aria-labelledby', l.id); if (wide) control.classList.add('wide'); box.append(l, control); }
  private slide(box: HTMLElement, key: TextKey, k: keyof typeof RANGE, step: number, show: (v: number) => string): void {
    const [lo, hi] = RANGE[k], i = el('input'), o = el('output'), put = (): void => { i.style.setProperty('--share', `${((+i.value - lo) / (hi - lo)) * 100}%`); o.textContent = show(+i.value); }; i.type = 'range'; i.min = String(lo); i.max = String(hi); i.step = String(step); i.value = String(this.s[k]); put(); i.addEventListener('input', () => { put(); this.d.change({ [k]: +i.value }); }); i.addEventListener('change', () => { if (k !== 'sensitivity' && k !== 'brightness') this.d.signal('press'); });
    const l = el('span', '', say(key)); l.id = `set-${key}`; i.setAttribute('aria-labelledby', l.id); box.append(l, el('div', 'slide', i, o));
  }
  private choice<T extends string | number>(box: HTMLElement, key: TextKey, all: readonly (readonly [T, string])[], now: () => T, pick: (v: T) => void, wide = false): void {
    const c = el('div', 'choice'), mark = (): void => c.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(all[i]![0] === now()))); c.setAttribute('role', 'group'); c.append(...all.map(([v, name]) => button('', () => { pick(v); mark(); }, name))); mark(); this.line(box, key, c, wide);
  }
  private settings(): void {
    const s = this.s, one = el('div', 'settings'), two = el('div', 'settings');
    this.choice(one, 'language', Object.entries(LANGUAGES) as [Language, string][], () => s.language, (l) => { this.d.change({ language: l }); this.show('settings'); }, true);
    const apply = button('go wide', () => this.d.apply(), say('apply')), fresh = (): void => { apply.hidden = s.quality === this.loaded; }; this.choice(one, 'quality', (['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => [q, say(q)] as const), () => s.quality, (q) => { this.d.change({ quality: q }); fresh(); }, true); fresh(); one.append(apply);
    this.slide(two, this.touch ? 'touchSense' : 'sensitivity', 'sensitivity', 0.1, (v) => number(v, 1)); const flip = el('input'); flip.type = 'checkbox'; flip.checked = s.invertY; flip.addEventListener('change', () => this.d.change({ invertY: flip.checked })); this.line(two, 'invert', flip);
    for (const k of ['master', 'effects', 'ambience', 'brightness'] as const) this.slide(two, k, k, 0.05, (v) => percent(v * 100));
    this.sheets([this.title(say('settings')), one], [two]);
  }
  private bots(): void {
    const s = this.s, box = el('div', 'settings'), rule = el('p', 'lead'), tell = (): void => { rule.textContent = say(s.mode === 'free' ? 'freeRule' : 'teamRule', this.d.goal(s.mode)); }; tell();
    this.choice(box, 'mode', [['free', say('free')], ['teams', say('teams')]] as const, () => (s.mode === 'free' ? 'free' : 'teams'), (mode) => { this.d.change({ mode }); tell(); }, true); this.slide(box, 'howMany', 'bots', 1, (v) => String(v));
    this.choice(box, 'strength', LEVEL_NAMES.map((n, i) => [i, say(n)] as const), () => s.level, (level) => this.d.change({ level }), true); this.sheets([this.title(say('withBots')), rule, button('go', () => this.d.fight(), say('begin'))], [box]);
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
      button('go stay', () => (this.home === 'main' ? this.show('main') : this.d.play()), say(this.home === 'main' ? 'taken' : 'resume'))));
  }
}
/** A mouse with the button that is meant. */
function mouse(side: 'leftButton' | 'rightButton'): HTMLElement { const e = el('span', side === 'leftButton' ? 'mouse' : 'mouse right'); e.setAttribute('role', 'img'); e.setAttribute('aria-label', say(side)); e.title = say(side); e.innerHTML = '<svg viewBox="0 0 16 22"><path d="M7.4 1.1A6.6 6.6 0 001.4 7.6V9h6z"/><rect x="1.4" y="1" width="13.2" height="20" rx="6.6" fill="none" stroke-width="1.8"/></svg>'; return e; }
const number = (v: number, digits: number): string => v.toLocaleString(language() === 'en' ? 'en-US' : 'ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** Kazakh and Russian leave a gap before the sign. */
const percent = (v: number): string => `${Math.round(v)}${language() === 'en' ? '' : '\u00a0'}%`;
