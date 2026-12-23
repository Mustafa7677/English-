/** What the display adds for rounds with the bomb: time and rounds, what is called out, signs over the sites and the bomb, the work at it, whom one watches. */
import type { Client } from '../Client/client.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { ATTACK, type Siege, type SiegeEvent } from '../Game/siege.ts';
import { clamp, v3 } from '../Physics/vec.ts';
import { el } from './dom.ts';
import { onScreen } from './matchMath.ts';
import type { Mark } from './radar.ts';
import { apart, blipsOf, callOf, metres, plateOf, pointersOf, SHOW, type News, type Plate, type Pointer } from './siegeMath.ts';
import { say } from './text.ts';

/** Seconds for which it is called out that the bomb ticks, and for which a bomb that somebody has seen is known to lie there. */
const CALL = 3.2, RECALL = 3;
/** Signs near the middle of the picture are fainter: from this share of its height on they are whole, and no fainter than so much. */
const CLEAR = 0.2, FAINT = 0.22;
/** On a phone the buttons of the right thumb stand here, vmin from the right and from below; signs behind them would only confuse. */
const THUMB = [81, 59] as const;
/** Room a sign takes, in heights of its letters: width and height. */
const SIGN = [2.6, 3.2] as const;
/** Courses of work under the crosshair. */
const COURSE = 10;
export const BOMB_ICON = 'M10 6.2a8 8 0 108 8 7.9 7.9 0 00-1.9-5.1l1.5-1.5 1 1 1.4-1.4-3.4-3.4-1.4 1.4 1 1-1.5 1.5A7.9 7.9 0 0010 6.2zM18.9 1l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z';
export const icon = (path: string): SVGSVGElement => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', path); s.append(p); return s; };
const bits = (n: number): HTMLElement[] => Array.from({ length: n }, () => el('i'));
const put = (e: HTMLElement, s: string): void => { if (e.textContent !== s) e.textContent = s; };

export class SiegeHud {
  /** Takes the place of the score. */ readonly plate = el('div', 'plate east score siege'); private c: Client; private root: HTMLElement; private t = 0; private m: Match | null = null; private stage = ''; private match = 0; /** The side of the player in the round before. */ private side = 0; private news: News | null = null; private changed = false; private from = 0; private until = 0; private seenAt = -9; private looked = 0;
  private nth = el('span'); private clock = el('b'); private halves = ['mate', 'foe'].map((k) => { const name = el('span'), men = el('span', 'men'), wins = el('b'); return { row: el('div', k, name, men, wins), name, men, wins, all: -1 }; }); private head = el('h2'); private line = el('p'); private call = el('section', 'call', this.head, this.line); private does = el('span'); private bricks = bits(COURSE); private work = el('div', 'work', this.does, el('span', 'course', ...this.bricks)); private signs = el('div', 'signs'); private shown = new Map<string, { e: HTMLElement; far: HTMLElement }>(); private whom = el('b'); private then = el('span'); private watch = el('p', 'watch', this.whom, this.then); private carry = el('p', 'plate west carry');
  constructor(c: Client, root: HTMLElement) {
    this.c = c; this.root = root; this.plate.append(el('div', 'time', this.nth, this.clock), ...this.halves.map((h) => h.row)); this.signs.setAttribute('aria-hidden', 'true'); this.call.setAttribute('role', 'status'); root.append(this.signs, this.call, this.work, this.watch, this.carry); this.rest();
  }
  private rest(): void { for (const e of [this.plate, this.call, this.work, this.watch, this.carry]) e.hidden = true; this.signs.replaceChildren(); this.shown.clear(); this.root.classList.remove('out', 'siege'); this.m = null; this.stage = ''; this.side = 0; this.news = null; }
  /** Another language was chosen. */
  relabel(): void { for (const h of this.halves) h.all = -1; this.carry.replaceChildren(icon(BOMB_ICON), say('haveBomb')); this.signs.replaceChildren(); this.shown.clear(); }

  on(e: SiegeEvent): void { if (e.type !== 'bomb' || e.what !== 'beep') return; const s = this.shown.get('bomb')?.e.firstElementChild; s?.animate([{ background: '#ff6a5c' }, { background: '#a81f2b' }], 240); if (this.c.match?.siege?.stage === 'ticking') this.clock.animate([{ opacity: 1 }, { opacity: 0.6 }], 240); }
  /** The one through whose eyes the round is seen. */
  private get eye(): Fighter { const { watch } = this.c; return (watch.on && watch.who) || this.c.match!.me; }

  /** Rests when no such round is played. */
  frame(dt: number, m: Match | null): void {
    const s = m?.siege; if (!m || !s) { if (this.m) this.rest(); return; } this.t += dt; if (this.m !== m) { this.rest(); this.m = m; this.plate.hidden = false; this.root.classList.add('siege'); this.relabel(); } this.enter(m, s); const down = m.me.dead > 0, { watch } = this.c;
    this.root.classList.toggle('out', down); this.lay(plateOf(m, s)); this.speak(m, s); this.labour(s, m.me); this.look(m, s); this.watch.hidden = !watch.on || m.phase === 'end'; if (watch.on) { put(this.whom, watch.who ? say('watching', watch.who.name || say('friend')) : say('watchBomb')); put(this.then, say('nextTurn')); } this.carry.hidden = down || s.bomb.by !== m.me || s.stage === 'over';
  }
  /** Notices that a round has gone on. */
  private enter(m: Match, s: Siege): void {
    const now = `${s.match} ${s.round} ${s.stage}`; if (now === this.stage) return; this.stage = now; if (this.match !== s.match) this.side = 0; this.match = s.match; this.news = null; this.from = this.t;
    if (s.stage === 'ready') { this.changed = this.side > 0 && this.side !== m.me.team; this.side = m.me.team; this.news = 'ready'; this.until = Infinity; this.seenAt = -9; } else if (s.stage === 'ticking') { this.news = 'planted'; this.until = this.t + CALL; } else if (s.stage === 'over') { this.news = 'over'; this.until = Infinity; if (s.cause === 'blown') this.from += SHOW; }
  }
  private lay(p: Plate): void {
    put(this.nth, p.site ? say('bombAt', p.site) : say('round', p.round)); put(this.clock, p.time); this.plate.classList.toggle('ticks', !!p.site);
    p.halves.forEach((h, i) => { const o = this.halves[i]!; if (o.all !== h.all) { o.all = h.all; put(o.name, say(i ? 'theirSide' : 'ourSide')); o.men.replaceChildren(...bits(h.all)); } for (let n = 0; n < h.all; n++) (o.men.children[n] as HTMLElement).classList.toggle('gone', n >= h.up); put(o.wins, String(h.wins)); });
  }
  private speak(m: Match, s: Siege): void {
    if (this.t > this.until) this.news = null; this.call.hidden = !this.news || this.t < this.from || m.phase === 'end' || (this.news === 'planted' && !!s.may(m.me)); if (!this.news) return; const c = callOf(this.news, s, m.me, this.changed), site = c.site ?? ''; put(this.head, say(c.head, site)); put(this.line, say(c.line)); this.call.className = `call ${c.tone}`;
  }
  /** The bomb is planted or defused by whoever one sees through. */
  private labour(s: Siege, me: Fighter): void { const j = s.job, eye = this.eye, on = !!j && (j.who === eye || (eye === me && me.works)); this.work.hidden = !on; if (!on) return; put(this.does, say(j.what === 'plant' ? 'plants' : 'defuses')); this.bricks.forEach((b, i) => b.classList.toggle('gone', i >= (COURSE * j.t) / j.of)); }

  // ---------------------------------------------------------------- signs in the picture and on the small map
  private get known(): boolean { return this.t - this.seenAt < RECALL; }
  /** Does the bomb lie before the eyes of a defender? */
  private seek(m: Match, s: Siege): void { if (this.t < this.looked) return; this.looked = this.t + 0.12; const b = s.bomb, { cam } = this.c.first, p = v3(b.p.x, b.p.y, b.p.z + 6); if (b.by || m.me.team === ATTACK) return; const at = onScreen(cam, this.c.g.aspect, p); if (at && at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1 && m.world.visible(cam, p) && m.air.sees(cam, p)) this.seenAt = this.t; }
  private look(m: Match, s: Siege): void {
    this.seek(m, s); const { cam } = this.c.first, a = this.c.g.aspect, eye = this.eye, l = m.phase === 'end' ? [] : pointersOf(m, s, eye, this.known), keys = l.map((p) => (p.kind === 'bomb' ? 'bomb' : p.id)), v = Math.min(innerWidth, innerHeight) / 100, thumb = this.root.classList.contains('fingers') && m.me.dead <= 0 ? [1 - (THUMB[0] * v) / innerWidth, 1 - (THUMB[1] * v) / innerHeight] as const : [2, 2] as const; for (const [k, o] of this.shown) if (!keys.includes(k)) { o.e.remove(); this.shown.delete(k); }
    const t = parseFloat(getComputedStyle(this.signs).fontSize) || 14, seen: { o: { e: HTMLElement }; x: number; y: number }[] = []; l.forEach((p, i) => {
      const at = onScreen(cam, a, p.p), k = keys[i]!; let o = this.shown.get(k); if (!at || at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1 || (at.x > thumb[0] && at.y > thumb[1])) { if (o) o.e.hidden = true; return; } if (!o) this.shown.set(k, (o = this.sign(p))); o.e.hidden = false; const mid = Math.hypot((at.x - 0.5) * a, at.y - 0.5);
      put(o.far, say('metres', metres(at.d))); o.e.style.opacity = clamp(FAINT + (1 - FAINT) * (mid / CLEAR), FAINT, 1).toFixed(2); seen.push({ o, x: at.x * innerWidth, y: at.y * innerHeight });
    });
    const aside = apart(seen, SIGN[0] * t, SIGN[1] * t); seen.forEach((q, i) => { q.o.e.style.transform = `translate(${(q.x + aside[i]!).toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -50%)`; });
  }
  private sign(p: Pointer): { e: HTMLElement; far: HTMLElement } { const far = el('small'), e = el('span', p.kind, el('b', '', p.kind === 'bomb' ? icon(BOMB_ICON) : p.id), far); this.signs.append(e); return { e, far }; }
  marks(m: Match): Mark[] { return m.siege ? blipsOf(m, m.siege, this.eye, this.known) : []; }
}
