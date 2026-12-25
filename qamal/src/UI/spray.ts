/** Only in practice: where the rounds of a gun go that is held down, by itself and under the player's hand. */
import type { WeaponDef } from '../Weapons/defs.ts';
import type { V3 } from '../Physics/vec.ts';
import { el, put } from './dom.ts';
import { boxOf, Burst, HELD_IN, learns, sprayOf, type Dot } from './sprayMath.ts';
import { percent, say } from './text.ts';

/** It appears with so many rounds of a burst, and stays for so many seconds after the last one. */
const FROM = 4, STAY = 5;
const at = ([x, y]: Dot, r: number, name = ''): string => `<circle${name ? ` class="${name}"` : ''} cx="${x.toFixed(2)}" cy="${(-y).toFixed(2)}" r="${r}"/>`;

export class SprayView {
  readonly root = el('div', 'spray'); private share = el('b'); private word = el('span'); private picture = el('div'); private burst = new Burst(); private drawn: WeaponDef | null = null; private left = 0; private own: Element | null = null; private place: Element | null = null; /** How many of the rounds are in the picture. */ private many = 0;
  constructor() { this.root.append(el('p', '', this.word, this.share), this.picture); this.root.hidden = true; this.relabel(); }
  relabel(): void { put(this.word, say('sprayHeld')); }
  clear(): void { this.burst.clear(); this.left = 0; this.root.hidden = true; }

  /** A round leaves the gun as number `place` of its pattern; true when the picture comes up because of it. */
  fire(w: WeaponDef, place: number, view: { yaw: number; pitch: number }, dir: V3): boolean {
    const b = this.burst; if (!learns(w)) { this.clear(); return false; } b.fire(w, place, view, dir); if (b.shots.length < FROM) { if (b.shots.length === 1) this.many = 0; return false; }
    if (this.drawn !== w) { this.drawn = w; const p = sprayOf(w), v = boxOf(w); this.picture.innerHTML = `<svg viewBox="${v.x} ${-v.y - v.h} ${v.w} ${v.h}" aria-hidden="true"><polyline points="${p.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join(' ')}"/>${at([0, 0], HELD_IN, 'ring')}<g class="gun">${p.map((d) => at(d, 0.13)).join('')}</g><g class="own"></g>${at([0, 0], 0.34, 'place')}</svg>`; this.own = this.picture.querySelector('.own'); this.place = this.picture.querySelector('.place'); this.many = 0; }
    if (!this.many) this.own!.innerHTML = ''; const more = b.shots.slice(this.many); this.many = b.shots.length; this.own!.insertAdjacentHTML('beforeend', more.map((d) => at(d, 0.24)).join('')); const [x, y] = sprayOf(w)[b.place]!; this.place!.setAttribute('cx', x.toFixed(2)); this.place!.setAttribute('cy', (-y).toFixed(2));
    put(this.share, percent(b.share * 100)); const comes = !!this.root.hidden; this.left = STAY; this.root.hidden = false; return comes;
  }
  frame(dt: number): void { if (this.root.hidden) return; this.left -= dt; if (this.left <= 0) this.root.hidden = true; }
}
