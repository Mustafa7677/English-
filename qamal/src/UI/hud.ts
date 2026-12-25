/** What stands over the picture while playing: the small map, money, health and armor, rounds, what one carries, crosshair, scope, and the stall. */
import type { Client } from '../Client/client.ts';
import type { Settings } from '../Client/settings.ts';
import { placeAt } from '../Game/places.ts';
import type { GameEvent } from '../Game/session.ts';
import type { RadarImage } from '../Maps/lightData.ts';
import { Online } from '../Net/online.ts';
import { inHand } from '../Weapons/arms.ts';
import { ArcView } from './arc.ts';
import { CrossView } from './cross.ts';
import { USUAL_CROSS } from './crossMath.ts';
import { button, el, press, put } from './dom.ts';
import { beltOf, cornersOf, firstWord, gapOf, Rate, share, signed, Till } from './hudMath.ts';
import { keyOf, told } from './keyNames.ts';
import { MatchHud } from './matchHud.ts';
import { Radar } from './radar.ts';
import { SiegeHud } from './siegeHud.ts';
import { shape, sign, type SignName } from './signs.ts';
import { SprayView } from './spray.ts';
import { glass } from './glass.ts';
import { cash, Stall, type StallDeeds } from './stall.ts';
import { Talk, type TalkDeeds } from './talk.ts';
import { nameFor, say, type TextKey } from './text.ts';

/** Seconds for which it is told how to throw, and how often. */
const LESSON = 6, LESSONS = 2;
/** From so much health on it is time to worry. */
const LOW = 25;
const bits = (n: number): HTMLElement[] => Array.from({ length: n }, () => el('i'));
const LENS = '<svg viewBox="-100 -100 200 200" aria-hidden="true"><g stroke="#07090c" fill="none"><path stroke-width=".35" d="M-98 0H98M0-98V98"/><path stroke-width="1.6" d="M-98 0H-34M34 0H98M0 34V98"/><path stroke-width=".5" d="M-3 8H3M-2 16H2M-3 24H3M-2-0.01V.01"/></g><circle r=".7" fill="#e5484d"/></svg>';
/** A number with a sign before it and a bar below. */
const gauge = (kind: string, name: SignName): { root: HTMLElement; n: HTMLElement; bar: HTMLElement } => { const n = el('b'), bar = el('i'); return { root: el('div', `gauge ${kind}`, sign(name), n, el('span', 'bar', bar)), n, bar }; };

export interface HudDeeds extends Omit<StallDeeds, 'close'>, TalkDeeds { /** Opens and closes the stall. */ stall(on: boolean): void; /** Takes something in hand. */ take(code: number): void }

/** The keys for what one carries, by slots. */
const TAKES = ['gun', 'pistol', 'blade', 'nade'] as const;

export class Hud {
  readonly root = el('div', 'hud'); readonly match: MatchHud; readonly siege: SiegeHud; readonly stall: Stall; readonly talk: Talk; /** What fingers may touch while the game goes on; for them it lies among their buttons. */ readonly near = el('div', 'near'); private c: Client; private radar: Radar; private fingers: boolean; private deeds: HudDeeds;
  /** Shows pictures per second. */ private speed = el('span', 'rate'); private rate = new Rate(); private place = el('p'); private hp = gauge('hp', 'health'); private armor = gauge('armor', 'vest'); private tools = sign('pliers'); private health = el('div', 'health', this.hp.root, this.armor.root, this.tools); private name = el('span', 'name'); private mag = el('b'); private spare = el('span', 'rest'); private ammo = el('div', 'ammo', this.name, this.mag, this.spare); private belt = el('ol', 'belt'); private score = el('dl', 'score plain');
  private purse = el('div', 'purse'); private money = el('b', 'cash'); private sums = el('ol', 'sums'); private till = new Till(); private asks: HTMLButtonElement; private askKey = el('kbd'); private askWord = el('span'); private askLeft = el('b');
  private cross = new CrossView(USUAL_CROSS); private struck = el('div', 'struck', ...bits(4)); private dealt = el('span', 'dealt'); private hint = el('p', 'hint'); private tips = el('p', 'tips'); private news = el('p', 'news'); private lens = el('div', 'lens'); private arc = new ArcView(); private spray = new SprayView(); /** It has been told what the picture of a burst shows. */ private sprayed = false;
  private was = { hp: -1, armor: '', mag: '', w: '', belt: '', place: '', hint: '', line: '', money: '' }; private t = 0; /** What the score plate says, and when to look at it again: in a room others count for themselves. */ private tally = ''; private countAt = 0; private beltUntil = 0; private advice: TextKey = 'rackHint'; private newsUntil = 0; private tipUntil = -1; private lessons = LESSONS; /** The player knows that the button for marks has phrases as well. */ private taught = false;

  constructor(c: Client, radar: RadarImage, fingers: boolean, deeds: HudDeeds) {
    this.c = c; this.fingers = fingers; this.deeds = deeds; this.root.classList.toggle('fingers', fingers); this.near.classList.toggle('fingers', fingers); this.radar = new Radar(radar); this.lens.innerHTML = LENS; for (const e of [this.struck, this.dealt]) e.setAttribute('aria-hidden', 'true');
    this.stall = new Stall({ ...deeds, close: () => deeds.stall(false) }, fingers); this.asks = button('ask', () => {}, sign('cart'), fingers ? null : this.askKey, this.askWord, this.askLeft); press(this.asks, () => deeds.stall(true)); this.purse.append(sign('cart'), this.money, this.sums); for (const e of [this.lens, this.news, this.hint, this.tips, this.asks, this.purse, this.armor.root, this.tools as unknown as HTMLElement]) e.toggleAttribute('hidden', true);
    this.near.append(this.asks, this.belt); this.root.append(this.arc.root, this.lens, el('div', 'map', this.radar.canvas, this.speed, this.place, this.purse), this.score, this.health, this.ammo, this.cross.root, this.struck, this.dealt, this.hint, this.tips, this.news, this.spray.root); if (!fingers) this.root.append(this.near); this.match = new MatchHud(c, this.root, fingers); this.talk = new Talk(c, this.root, fingers, deeds); this.siege = new SiegeHud(c, this.root, fingers, this.talk); this.score.after(this.siege.plate); this.root.append(el('div', 'beneath', this.match.card, this.siege.watch)); this.root.append(this.stall.root); this.relabel();
  }
  /** As the player wants it to look. */
  dress(s: Pick<Settings, 'rate' | 'cross' | 'turns' | 'digits'>): void { this.speed.hidden = !s.rate; this.cross.wear(s.cross); this.radar.turns = s.turns; this.siege.digits = s.digits; }
  /** The small map of another town. */
  chart(r: RadarImage): void { const n = new Radar(r); n.turns = this.radar.turns; this.radar.canvas.replaceWith(n.canvas); this.radar = n; this.was.place = this.place.textContent = ''; }
  /** Writes all words anew, after another language was chosen. */
  relabel(): void { this.was = { hp: -1, armor: '', mag: '', w: '', belt: '', place: '', hint: '', line: '', money: '' }; this.match.clear(); this.talk.clear(); this.siege.relabel(); this.stall.relabel(); this.spray.relabel(); put(this.askKey, keyOf('stall')); put(this.askWord, say('stall')); put(this.tips, told(this.advice)); this.news.hidden = true; this.tally = ''; this.count(); }
  /** Shows for a while which keys lead out of the game, or what the two thumbs do, unless that is `known`. */
  tip(known: Set<string>): void { const key = firstWord(this.fingers, this.c.match, known); if (key) this.advise(key, 8); }
  /** The place under the score is taken, so a question has to wait where there is no other room for it. */
  get speaks(): boolean { return !this.tips.hidden || this.siege.speaks; }
  private advise(key: TextKey, time: number): void { this.advice = key; this.tips.textContent = told(key); this.tipUntil = this.t + time; }

  on(e: GameEvent): void {
    const m = this.c.match, siege = !!m?.siege; if (m) this.match.on(e, m); if (e.type === 'bomb' || e.type === 'siege' || e.type === 'last') this.siege.on(e); else if (e.type === 'radio' || e.type === 'chat') this.talk.on(e);
    switch (e.type) {
      case 'restart': this.till.reset(); this.count(); break;
      // a half begins with money of its own, which nobody has earned or lost
      case 'siege': if (e.stage === 'ready' && m?.siege && m.siege.round === m.siege.part.first) this.till.reset(); break;
      case 'paid': if (e.who === m?.me) this.talk.paid(e.sum, e.why); break;
      case 'fire': if (!m && this.spray.fire(e.w, this.c.game.arms.spray - 1, this.c.controls, e.dirs[0]!) && !this.sprayed) { this.sprayed = true; this.advise('sprayHint', 9); } break;
      case 'shot': case 'kill': case 'revive': case 'round': this.count(); break;
      // with the bomb the picture itself has to tell whether somebody was hit
      case 'hit': { this.count(); if (siege) break; const head = e.group === 'head'; this.struck.classList.toggle('head', head); this.dealt.classList.toggle('head', head); this.dealt.textContent = String(Math.round(e.damage)); const s = e.killed ? 1.5 : 1, long = e.killed ? 420 : 240; this.struck.querySelectorAll<HTMLElement>('i').forEach((i) => i.animate([{ transform: `translateX(${0.9 * s}em)`, opacity: 1 }, { transform: `translateX(${0.7 * s}em)`, opacity: 1, offset: 0.6 }, { transform: `translateX(${0.7 * s}em)`, opacity: 0 }], { duration: long, fill: 'forwards' })); this.struck.animate([{ opacity: 1 }, { opacity: 1 }], long); this.dealt.animate([{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], 900); break; }
      case 'draw': this.beltUntil = this.t + 1.8; if (e.w.grenade && this.lessons > 0) { this.lessons--; this.advise(this.fingers ? 'touchThrow' : 'keyThrow', LESSON); } break;
      case 'beacon': if (this.fingers && !this.taught && e.who === m?.me) { this.taught = true; this.advise('talkHint', LESSON); } break;
      case 'died': if (m) break; this.news.textContent = say(e.w ? 'ownNade' : 'fell'); this.news.hidden = false; this.newsUntil = this.t + 2.4; break;
      default:
    }
  }
  /** The plate in all modes without the bomb: the own number, what it is about, the number of the other side. */
  private count(): void {
    const m = this.c.match, s = this.c.practice.stats, a = share(s.hits, s.shots), all: [string, string | number][] = m ? this.match.score(m) : [[say('accuracy'), a === null ? '–' : `${a}\u00a0%`], [say('targets'), s.kills], [say('heads'), s.heads]], now = `${m ? m.me.team : -1} ${all.join()}`; this.countAt = this.t + 0.25; if (now === this.tally) return; this.tally = now;
    const cells = all.map(([k, v], i) => el('div', !m ? '' : i === 2 ? 'mid' : m.me.team ? ((m.me.team === 1) === (i === 0) ? 'att' : 'def') : i === 0 ? 'me' : '', el('dt', '', k), el('dd', '', String(v)))); this.score.replaceChildren(...(m ? [cells[0]!, cells[2]!, cells[1]!] : cells));
  }

  /** Call once per picture. */
  frame(dt: number): void {
    this.t += dt; const fps = this.rate.push(dt); if (fps !== null && !this.speed.hidden) this.speed.textContent = `${fps} FPS`; const m = this.c.match, s = m?.siege ?? null; if (m) { this.match.frame(dt, m); this.spray.clear(); } else this.spray.frame(dt); this.arc.frame(this.c, dt); this.siege.frame(dt, m); this.talk.frame(dt, m); if (this.score.hidden !== !!s) this.score.hidden = !!s; if (m && !s && this.t > this.countAt) this.count(); this.trade();
    // whoever has fallen sees the numbers of the one whom they watch
    const g = this.c.game, f = this.c.shown, other = !!m && !!f && f !== m.me, { hp, w, mag, reserve, cone, up } = cornersOf(g, other ? f : null), was = this.was, { first } = this.c; this.root.classList.toggle('out', !!m && g.dead > 0); this.root.classList.toggle('other', other); if (hp !== was.hp) { was.hp = hp; put(this.hp.n, hp); this.hp.bar.style.scale = `${Math.max(0, Math.min(1, hp / 100))} 1`; this.health.classList.toggle('low', hp <= LOW); this.health.setAttribute('aria-label', `${say('health')} ${hp}`); }
    if (w.id !== was.w) { was.w = w.id; was.mag = ''; put(this.name, nameFor(w)); this.ammo.classList.toggle('nade', !!w.grenade); this.mag.hidden = !w.mag && !w.grenade; }
    const left = `${mag} ${reserve} ${!!s}`; if (left !== was.mag) { was.mag = left; put(this.mag, w.grenade && !m ? '∞' : mag); put(this.spare, w.grenade || !w.mag ? '' : s ? reserve : '∞'); this.spare.hidden = !w.mag || !!w.grenade; this.ammo.classList.toggle('low', w.mag > 0 && !w.grenade && mag <= w.mag * 0.2); }
    this.carry(); this.near.classList.toggle('shown', this.t < this.beltUntil); this.belt.classList.toggle('shown', this.t < this.beltUntil); if (this.t > this.newsUntil) this.news.hidden = true;
    // long rifles have no crosshair of their own when it is about the bomb
    const scoped = first.scope > 0.6, plain = !!s && w.zoom.length > 0 && !!w.time.cycle; this.lens.hidden = !scoped; this.cross.show(w.mag && !w.grenade ? gapOf(cone, first.fov, glass.h) : null, !(scoped || plain || !up || (other && !first.who) || this.stall.open));
    const may = s && g.dead <= 0 && !m!.me.works ? s.may(m!.me) : null, thing = s && !may && !this.fingers ? m!.near(m!.me)?.w : null, hint = this.fingers || g.dead > 0 ? '' : may ? told(may === 'plant' ? 'plantHint' : 'defuseHint') : thing ? told('takeHint', nameFor(thing)) : w.grenade ? '' : w.mag && mag === 0 && g.arms.phase === 'ready' ? told('reloadHint') : ''; if (hint !== was.hint) { was.hint = hint; this.hint.hidden = !hint; this.hint.textContent = hint; } const line = m instanceof Online ? m.trouble ?? '' : ''; if (line !== was.line) { was.line = line; this.tipUntil = -1; if (line) this.tips.textContent = say(line); } const known = !line && (this.t > this.tipUntil || !!hint); if (this.tips.hidden !== known) this.tips.hidden = known;
    if ((this.t * 30) % 1 < dt * 30) { const { watch } = this.c, p = watch.on ? watch.who?.player.pos ?? s?.bomb.p ?? g.player.pos : g.player.pos; this.radar.draw(p, watch.on ? first.cam.yaw : this.c.controls.yaw, m ? [...this.match.marks(m, watch.who), ...this.siege.marks(m), ...this.talk.marks(m)] : g.dummies.flatMap((o) => (o.state === 'up' ? [{ x: o.pos.x, y: o.pos.y, kind: 'target' as const }] : []))); const n = placeAt(g.map, p), name = n ? say(n) : ''; if (name && name !== was.place) { was.place = name; this.place.textContent = name; } }
  }
  /** Money, armor and the stall: only in rounds with the bomb. */
  private trade(): void {
    const m = this.c.match, s = m?.siege; if (!m || !s) { if (this.stall.open) this.deeds.stall(false); for (const e of [this.purse, this.asks, this.armor.root]) if (!e.hidden) e.hidden = true; this.tools.toggleAttribute('hidden', true); return; }
    const f = m.me, was = this.was, sells = s.sells(f); if (this.stall.open) { if (sells) this.stall.frame(m, f, this.t); else this.deeds.stall(false); } /* in the warm-up it would stand between the thumbs all the time; the cart at the top is there for them */ const ask = !sells || this.stall.open || (this.fingers && s.stage === 'warm'); if (this.asks.hidden !== ask) this.asks.hidden = ask; if (sells) put(this.askLeft, s.waits ? '' : Math.ceil(s.trade)); this.purse.hidden = false; this.purse.classList.toggle('open', sells);
    const sums = this.till.push(f.money, this.t), money = `${f.money} ${sums.join()}`; if (money !== was.money) { was.money = money; put(this.money, cash(f.money)); this.sums.replaceChildren(...sums.map((n) => el('li', n > 0 ? 'more' : 'less', signed(n)))); }
    const o = this.c.shown ?? f, armor = `${Math.ceil(o.armor)} ${o.helmet} ${o.tools}`; if (armor !== was.armor) { was.armor = armor; const n = Math.ceil(o.armor); put(this.armor.n, n); this.armor.bar.style.scale = `${n / 100} 1`; this.armor.root.firstElementChild!.replaceWith(sign(o.helmet && n ? 'helmet' : 'vest')); this.armor.root.classList.toggle('none', !n); this.tools.toggleAttribute('hidden', !o.tools); } this.armor.root.hidden = false;
  }
  /** Outlines of everything one has, the one in hand marked. */
  private carry(): void {
    const m = this.c.match, f = this.c.shown, a = (f ?? this.c.game).arms, bomb = !!m?.siege && m.siege.bomb.by === f, belt = beltOf(m && f ? m.belongings(f) : a.items, inHand(a)), all = `${belt.map((l) => `${l.id}${l.many}${l.now}`).join()} ${bomb}`; if (all === this.was.belt) return; this.was.belt = all;
    this.belt.replaceChildren(...belt.map((l) => { const e = el('li', `s${Math.min(4, +l.key)}${l.now ? ' now' : ''}`, this.fingers ? null : el('kbd', '', keyOf(TAKES[+l.key - 1] ?? 'nade')), shape(l.id), l.many > 1 ? el('small', '', `×${l.many}`) : null); e.setAttribute('aria-label', l.name); if (this.fingers) e.addEventListener('pointerdown', (p) => { p.stopPropagation(); this.deeds.take(l.code); }); return e; }), ...(bomb ? [el('li', 's4 bomb', sign('bomb'))] : []));
  }
}
