/** What is seen while a town is fetched and made ready: its picture over the whole screen, how it is played and by whom, something worth knowing, and a wall that is built from the left to the right. */
import { kindFor, type Play } from '../Client/settings.ts';
import { MAPS } from '../Maps/registry.ts';
import { brand } from './bricks.ts';
import { calm, el, put } from './dom.ts';
import { picture } from './menu.ts';
import { percent, say, type TextKey } from './text.ts';

/** What is worth knowing: in every match, and in rounds with the bomb. */
const TIPS: readonly TextKey[] = ['tip1', 'tip2', 'tip4', 'tip5', 'tip9'], SIEGE: readonly TextKey[] = ['tip3', 'tip6', 'tip7', 'tip8'];
/** Milliseconds in which it fades. */
const FADE = 350;

export class Loading {
  readonly root = el('div', 'loading'); private cast = el('div', 'cast'); private town = el('h2'); private mode = el('p'); private tip = el('p', 'tip'); private what = el('p'); private share = el('b'); private wall = el('i'); private view = el('div', 'view'); private gone = 0; private n = Math.floor(performance.now()) % 9;
  constructor() { this.root.hidden = true; this.what.setAttribute('role', 'status'); this.root.append(this.view, brand(), el('div', 'ahead', el('div', 'where', this.town, this.mode), this.cast), this.tip, el('div', 'built', this.what, this.share, el('div', 'wall', this.wall))); }
  /** Covers everything. `what`: null when one only comes to the first page. `sides`: the names of those who will play, the own side first; only one list where everybody fights alone. */
  show(town: string, what: Play | null, sides: readonly (readonly string[])[] = []): void {
    clearTimeout(this.gone); this.root.classList.remove('fades'); this.root.hidden = false; put(this.town, say(MAPS[town]!.meta.name)); put(this.mode, what ? say(what) : ''); const all = what && !kindFor(what) ? TIPS : [...TIPS, ...SIEGE]; put(this.tip, say(all[this.n++ % all.length]!));
    this.cast.replaceChildren(...sides.filter((l) => l.length).map((l, i, all) => el('section', '', el('h3', '', say(all.length < 2 ? 'players' : i ? 'rivals' : 'ourSide')), el('ul', '', ...l.map((n) => el('li', '', n))))));
    if (this.view.dataset.town !== town) { this.view.dataset.town = town; this.view.replaceChildren(picture(town)); }
  }
  tell(key: TextKey, share: number): void { put(this.what, say(key)); put(this.share, percent(share * 100)); this.wall.style.width = `${share * 100}%`; }
  hide(): void { if (this.root.hidden || this.root.classList.contains('fades')) return; this.root.classList.add('fades'); this.gone = window.setTimeout(() => { this.root.hidden = true; }, calm() ? 0 : FADE); }
}
