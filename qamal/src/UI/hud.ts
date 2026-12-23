/** What stands over the picture while playing: health, rounds, map, score, crosshair, scope. */
import type { Client } from '../Client/client.ts';
import { placeAt } from '../Game/places.ts';
import type { GameEvent } from '../Game/session.ts';
import type { RadarImage } from '../Maps/lightData.ts';
import { Online } from '../Net/online.ts';
import { inHand } from '../Weapons/arms.ts';
import { el } from './dom.ts';
import { beltOf, bricksOf, gapOf, Rate, roundsOf, share } from './hudMath.ts';
import { MatchHud } from './matchHud.ts';
import { Radar } from './radar.ts';
import { SiegeHud } from './siegeHud.ts';
import { nameFor, say } from './text.ts';

/** Seconds for which it is told how to throw, and how often. */
const LESSON = 6, LESSONS = 2;
const bits = (n: number): HTMLElement[] => Array.from({ length: n }, () => el('i'));
const LENS = '<svg viewBox="-100 -100 200 200" aria-hidden="true"><g stroke="#060b1e" fill="none"><path stroke-width=".35" d="M-98 0H98M0-98V98"/><path stroke-width="1.6" d="M-98 0H-34M34 0H98M0 34V98"/><path stroke-width=".5" d="M-3 8H3M-2 16H2M-3 24H3M-2-0.01V.01"/></g><circle r=".7" fill="#c4232f"/></svg>';

export class Hud {
  readonly root = el('div', 'hud'); readonly match: MatchHud; readonly siege: SiegeHud; private c: Client; private radar: Radar; private fingers: boolean;
  /** Shows pictures per second. */ private speed = el('span', 'rate'); private rate = new Rate();
  private place = el('p'); private hp = el('b'); private standing = bits(10); private health: HTMLElement; private mag = el('b'); private name = el('span'); private rounds = el('span', 'rounds'); private ammo: HTMLElement; private score = el('dl', 'plate east score'); private belt = el('ol', 'plate east belt'); private endless = el('span', 'endless', '8');
  private aim = el('div', 'cross', ...bits(4), el('b')); private struck = el('div', 'struck', ...bits(4)); private dealt = el('span', 'dealt'); private hint = el('p', 'hint'); private tips = el('p', 'tips'); private news = el('p', 'news'); private lens = el('div', 'lens');
  private was = { hp: -1, mag: -1, w: '', belt: '', place: '', aim: '', hint: '', line: '' }; private t = 0; /** What the score plate says, and when to look at it again: in a room others count for themselves. */ private tally = ''; private countAt = 0; private beltUntil = 0; private newsUntil = 0; private tipUntil = -1; private lessons = LESSONS;

  constructor(c: Client, radar: RadarImage, fingers: boolean) {
    this.c = c; this.fingers = fingers; this.root.classList.toggle('fingers', fingers); this.radar = new Radar(radar); this.lens.innerHTML = LENS; this.lens.hidden = this.news.hidden = this.hint.hidden = this.tips.hidden = true; for (const e of [this.aim, this.struck, this.dealt]) e.setAttribute('aria-hidden', 'true');
    this.health = el('div', 'plate west health', this.hp, el('span', 'course', ...this.standing)); this.ammo = el('div', 'plate east ammo', this.name, this.rounds, this.mag, this.endless);
    this.root.append(this.lens, el('div', 'plate west map', this.radar.canvas, this.place, this.speed), this.score, this.health, this.ammo, this.belt, this.aim, this.struck, this.dealt, this.hint, this.tips, this.news); this.match = new MatchHud(c, this.root); this.siege = new SiegeHud(c, this.root); this.score.after(this.siege.plate); this.relabel();
  }
  /** Whether pictures per second are shown. */
  set counts(yes: boolean) { this.speed.hidden = !yes; }
  /** The small map of another town. */
  chart(r: RadarImage): void { const n = new Radar(r); this.radar.canvas.replaceWith(n.canvas); this.radar = n; this.was.place = this.place.textContent = ''; }
  /** Writes all words anew, after another language was chosen. */
  relabel(): void { this.was = { hp: -1, mag: -1, w: '', belt: '', place: '', aim: '', hint: '', line: '' }; this.match.clear(); this.siege.relabel(); this.news.hidden = true; this.count(); }
  /** Shows for a while which keys lead out of the game, or what the two thumbs do. */
  tip(): void { this.tips.textContent = say(this.fingers ? 'touchHelp' : this.c.match ? (this.c.match.issued ? 'issuedHint' : 'matchHint') : 'rackHint'); this.tipUntil = this.t + 8; }

  on(e: GameEvent): void {
    const m = this.c.match; if (m) this.match.on(e, m); if (e.type === 'bomb' || e.type === 'siege') this.siege.on(e);
    switch (e.type) {
      case 'shot': case 'restart': case 'kill': case 'revive': case 'round': this.count(); break;
      case 'hit': { this.count(); const head = e.group === 'head'; this.struck.classList.toggle('head', head); this.dealt.classList.toggle('head', head); this.dealt.textContent = String(Math.round(e.damage)); const s = e.killed ? 1.5 : 1; this.struck.querySelectorAll<HTMLElement>('i').forEach((i, n) => i.animate([{ transform: `translateX(${0.9 * s}em)`, opacity: 1 }, { transform: `translateX(${0.7 * s}em)`, opacity: 1, offset: 0.6 }, { transform: `translateX(${0.7 * s}em)`, opacity: 0 }], { duration: e.killed ? 420 : 240, fill: 'forwards' }) && void n); this.struck.animate([{ opacity: 1 }, { opacity: 1 }], e.killed ? 420 : 240); this.dealt.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], 900); break; }
      case 'draw': this.beltUntil = this.t + 1.8; if (e.w.grenade && this.lessons > 0) { this.lessons--; this.tips.textContent = say(this.fingers ? 'touchThrow' : 'keyThrow'); this.tipUntil = this.t + LESSON; } break;
      case 'died': if (m) break; this.news.textContent = say(e.w ? 'ownNade' : 'fell'); this.news.hidden = false; this.newsUntil = this.t + 2.4; break;
      default:
    }
  }
  private count(): void { const m = this.c.match, s = this.c.practice.stats, a = share(s.hits, s.shots), all: [string, string | number][] = m ? this.match.score(m) : [[say('accuracy'), a === null ? '–' : `${a}\u00a0%`], [say('targets'), s.kills], [say('heads'), s.heads]], now = all.join(); this.countAt = this.t + 0.25; if (now === this.tally) return; this.tally = now; this.score.replaceChildren(...all.map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', String(v))))); }

  /** Call once per picture. */
  frame(dt: number): void {
    this.t += dt; const fps = this.rate.push(dt); if (fps !== null && !this.speed.hidden) this.speed.textContent = `${fps} FPS`; const m = this.c.match, s = m?.siege ?? null; if (m) this.match.frame(dt, m); this.siege.frame(dt, m); if (this.score.hidden !== !!s) this.score.hidden = !!s; if (m && !s && this.t > this.countAt) this.count(); const g = this.c.game, a = g.arms, now = inHand(a), w = now.w, was = this.was, first = this.c.first, hp = Math.ceil(g.hp);
    if (hp !== was.hp) { was.hp = hp; this.hp.textContent = String(hp); const n = bricksOf(g.hp); this.standing.forEach((b, i) => b.classList.toggle('gone', i >= n)); this.health.classList.toggle('low', hp <= 30); this.health.setAttribute('aria-label', `${say('health')} ${hp}`); }
    if (w.id !== was.w) {
      was.w = w.id; was.mag = -1; this.name.textContent = nameFor(w); const n = w.mag, r = roundsOf(n); this.rounds.hidden = !n || !!w.grenade; this.mag.hidden = !n || (!!w.grenade && !m); this.endless.hidden = !n || (!!w.grenade && !!m); this.ammo.classList.toggle('nade', !!w.grenade); this.rounds.style.gridTemplateColumns = `repeat(${r.perRow}, minmax(0, calc(var(--u) * 1.4)))`; this.rounds.style.justifyContent = 'end'; this.rounds.classList.toggle('two', r.rows > 1); this.rounds.replaceChildren(...bits(n));
    }
    const belt = beltOf(a.items, now), all = belt.map((l) => `${l.name}${l.many}${l.now}`).join(); if (all !== was.belt) { was.belt = all; this.belt.replaceChildren(...belt.map((l) => el('li', l.now ? 'now' : '', this.fingers ? null : el('span', '', l.key), l.name, l.many > 1 ? el('small', '', `×${l.many}`) : null))); }
    if (now.mag !== was.mag) { was.mag = now.mag; this.mag.textContent = String(now.mag); this.rounds.childNodes.forEach((b, i) => (b as HTMLElement).classList.toggle('gone', i >= now.mag)); this.ammo.classList.toggle('low', w.mag > 0 && now.mag <= w.mag * 0.2); }
    this.belt.classList.toggle('shown', this.t < this.beltUntil); if (this.t > this.newsUntil) this.news.hidden = true;
    const scoped = first.scope > 0.6; this.lens.hidden = !scoped; const gap = Math.round(gapOf(g.cone, first.fov, innerHeight)) + 2, aim = scoped || g.dead > 0 ? 'none' : w.mag && !w.grenade ? String(gap) : 'dot';
    if (aim !== was.aim) { was.aim = aim; this.aim.hidden = aim === 'none'; const i = this.aim.children as HTMLCollectionOf<HTMLElement>; for (let n = 0; n < 4; n++) i[n]!.hidden = aim === 'dot'; i[0]!.style.transform = `translateX(${-gap}px)`; i[1]!.style.transform = `translateX(${gap}px)`; i[2]!.style.transform = `translateY(${-gap}px)`; i[3]!.style.transform = `translateY(${gap}px)`; }
    const may = s && g.dead <= 0 && !m!.me.works ? s.may(m!.me) : null, hint = this.fingers ? '' : may ? say(may === 'plant' ? 'plantHint' : 'defuseHint', 'E') : w.grenade ? '' : w.mag && now.mag === 0 && a.phase === 'ready' ? say('reloadHint', 'R') : ''; if (hint !== was.hint) { was.hint = hint; this.hint.hidden = !hint; this.hint.textContent = hint; } const line = m instanceof Online ? m.trouble ?? '' : ''; if (line !== was.line) { was.line = line; this.tipUntil = -1; if (line) this.tips.textContent = say(line); } const told = !line && (this.t > this.tipUntil || !!hint); if (this.tips.hidden !== told) this.tips.hidden = told;
    if ((this.t * 30) % 1 < dt * 30) { const { watch } = this.c, p = watch.on ? watch.who?.player.pos ?? s?.bomb.p ?? g.player.pos : g.player.pos; this.radar.draw(p, watch.on ? first.cam.yaw : this.c.controls.yaw, m ? [...this.match.marks(m, watch.who), ...this.siege.marks(m)] : g.dummies.flatMap((o) => (o.state === 'up' ? [{ x: o.pos.x, y: o.pos.y, kind: 'target' as const }] : []))); const n = placeAt(g.map, p), name = n ? say(n) : ''; if (name && name !== was.place) { was.place = name; this.place.textContent = name; } }
  }
}
