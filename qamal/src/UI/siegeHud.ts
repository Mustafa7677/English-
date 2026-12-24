/** What the display adds for rounds with the bomb: people, time and rounds, what is called out, signs over the sites and the bomb, the work at it, the radio of the own side, who has brought the player down, whom one watches. */
import type { Client } from '../Client/client.ts';
import { BOMB } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import { clamp, v3 } from '../Physics/vec.ts';
import { fallOf, radioOf, reportOf, whomOf, type FallLine } from './boardMath.ts';
import { el, put } from './dom.ts';
import { Lines, nameOf, sideOf } from './lines.ts';
import { endOf, onScreen } from './matchMath.ts';
import type { Mark } from './radar.ts';
import { apart, askOf, blipsOf, callOf, metres, plateOf, pointersOf, SHOW, type Half, type News, type Plate, type Pointer } from './siegeMath.ts';
import { shape, sign } from './signs.ts';
import { nameFor, say } from './text.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';

/** Seconds: how long it is called out that the bomb ticks, and at the beginning of a round what is to be done; for how long a bomb that somebody has seen is known to lie there; how long it is told who has brought the player down. */
const CALL = 3.2, TASK = 5, RECALL = 3, REPORT = 7;
/** Signs near the middle of the picture are fainter: from this share of its height on they are whole, and no fainter than so much. */
const CLEAR = 0.2, FAINT = 0.22;
/** On a phone the buttons of the right thumb stand here, vmin from the right and from below; signs behind them would only confuse. */
const THUMB = [81, 59] as const;
/** Room a sign takes, in heights of its letters: width and height. */
const SIGN = [2.6, 3.2] as const;
/** Health from which on somebody on the plate looks hurt. */
const HURT = 35;

interface Face { e: HTMLElement; bar: HTMLElement }
interface Side { root: HTMLElement; tags: HTMLElement; wins: HTMLElement; faces: Face[]; key: string }
const halfOf = (team: number): Side => { const tags = el('ol', 'faces'), wins = el('b', 'wins'); return { root: el('div', `half ${sideOf(team)}`, tags, wins), tags, wins, faces: [], key: '' }; };

export class SiegeHud {
  /** Takes the place of the score. */ readonly plate = el('div', 'score siege'); private c: Client; private root: HTMLElement; private t = 0; private m: Match | null = null; private stage = ''; private match = 0; private round = ''; /** The side of the player in the round before. */ private side = 0; private news: News | null = null; private changed = false; private from = 0; private until = 0; private seenAt = -9; private looked = 0;
  private nth = el('span'); private clock = el('b'); private time = el('div', 'time', sign('bomb'), this.clock, this.nth); private halves = [halfOf(DEFEND), halfOf(ATTACK)] as const;
  private head = el('h2'); private line = el('p'); private note = el('p', 'note'); private best = el('p', 'best'); private call = el('section', 'call', this.head, this.line, this.note, this.best); private said = '';
  private does = el('span'); private rest = el('b'); private done = el('i'); private work = el('div', 'work', sign('bomb'), sign('pliers'), this.does, this.rest, el('span', 'bar', this.done)); private signs = el('div', 'signs'); private shown = new Map<string, { e: HTMLElement; far: HTMLElement }>();
  private watch = el('div', 'watch'); private seen = ''; private radio: Lines; /** Who has brought the player down, and until when that is told. */ private fall: { l: FallLine; by: Fighter | null; from: number; until: number } | null = null; private card = el('div', 'fallen'); /** Seconds until the player is back, as they stand on the card; -1 before anything stands there. */ private told = -1; private fingers: boolean;
  /** What the player is asked, and who of the own side has wanted a timeout already. */ private asked = el('p', 'asked'); private question = ''; private tired = new Set<Fighter>();
  constructor(c: Client, root: HTMLElement, fingers: boolean) {
    this.c = c; this.root = root; this.fingers = fingers; this.asked.setAttribute('role', 'status'); this.radio = new Lines('radio', fingers ? 3 : 5, 6); this.plate.append(this.halves[0].root, this.time, this.halves[1].root); this.signs.setAttribute('aria-hidden', 'true'); this.call.setAttribute('role', 'status'); root.append(this.signs, this.asked, this.call, this.work, this.card, this.watch, this.radio.root); this.quiet();
  }
  /** Something is called out or in work, in the place under the score. */
  get speaks(): boolean { return !this.call.hidden || !this.work.hidden; }
  private quiet(): void { for (const e of [this.plate, this.asked, this.call, this.work, this.watch, this.card]) e.hidden = true; this.radio.clear(); this.signs.replaceChildren(); this.shown.clear(); this.root.classList.remove('out', 'siege', 'asks'); this.tired.clear(); this.m = null; this.stage = this.round = this.question = ''; this.side = 0; this.news = null; this.fall = null; }
  /** Another language was chosen. */
  relabel(): void { this.signs.replaceChildren(); this.shown.clear(); this.radio.clear(); this.said = this.seen = ''; this.question = '?'; this.told = -1; }

  on(e: Extract<GameEvent, { type: 'bomb' | 'siege' | 'radio' | 'kill' | 'spawn' }>): void {
    const m = this.c.match, me = m?.me; if (!m?.siege || !me) return;
    switch (e.type) {
      case 'radio': if (e.who.team === me.team) this.hear(e.who, say(radioOf(e.what), e.site ?? '')); break;
      case 'kill': if (e.who === me) { const l = fallOf(e, me), blown = endOf({ f: e.by, w: e.w }, me) === 'bombedYou'; this.fall = { l, by: e.by === me ? null : e.by, from: this.t + (blown ? SHOW : 0.4), until: this.t + REPORT }; this.told = -1; } break;
      case 'spawn': this.fall = null; break;
      case 'bomb':
        if (e.what === 'beep') { this.shown.get('bomb')?.e.firstElementChild?.animate([{ background: '#ff7a6c' }, { background: '#c22a34' }], 240); if (m.siege.stage === 'ticking') this.time.firstElementChild!.animate([{ opacity: 1, scale: 1.25 }, { opacity: 0.55, scale: 1 }], 260); }
        else if ((e.what === 'planting' || e.what === 'defusing') && e.who && e.who !== me && e.who.team === me.team) this.hear(e.who, say(e.what === 'planting' ? 'callPlant' : 'callDefuse')); break;
      default:
    }
  }
  private hear(f: Fighter, words: string): void { this.radio.add(this.t, '', el('b', sideOf(f.team), nameOf(f)), words); }
  /** The one through whose eyes the round is seen. */
  private get eye(): Fighter { const { watch } = this.c; return (watch.on && watch.who) || this.c.match!.me; }

  /** Rests when no such round is played. */
  frame(dt: number, m: Match | null): void {
    const s = m?.siege; if (!m || !s) { if (this.m) this.quiet(); return; } this.t += dt; if (this.m !== m) { this.quiet(); this.m = m; this.plate.hidden = false; this.root.classList.add('siege'); this.relabel(); } this.enter(m, s); this.root.classList.toggle('out', m.me.dead > 0); this.lay(plateOf(m, s)); this.inquire(m, s); this.speak(m, s); this.labour(s, m.me); this.look(m, s); this.radio.frame(this.t); this.report(m, s); this.follow(m);
  }
  /** Notices that a round has gone on. */
  private enter(m: Match, s: Siege): void {
    const soon = s.stage === 'warm' && !s.waits && s.left <= BOMB.prompt, now = `${s.match} ${s.round} ${s.stage} ${soon} ${!!s.rest}`; if (now === this.stage) return; this.stage = now; if (this.match !== s.match) this.side = 0; this.match = s.match; this.news = null; this.from = this.t;
    if (s.stage === 'ready') { const round = `${s.match} ${s.round}`; if (round !== this.round) { this.round = round; this.changed = this.side > 0 && this.side !== m.me.team; this.side = m.me.team; this.seenAt = -9; this.radio.clear(); } this.news = s.rest ? 'rest' : 'ready'; this.until = this.t + TASK; } else if (soon) { this.news = 'start'; this.until = Infinity; } else if (s.stage === 'ticking') { this.news = 'planted'; this.until = this.t + CALL; } else if (s.stage === 'over') { this.news = 'over'; this.until = Infinity; if (s.cause === 'blown') this.from += SHOW; }
  }
  private lay(p: Plate): void {
    put(this.nth, say(p.word, p.of)); put(this.clock, p.time); this.plate.classList.toggle('ticks', !!p.site); this.plate.classList.toggle('short', p.short); this.plate.classList.toggle('waits', p.calm);
    p.halves.forEach((h, i) => this.half(this.halves[i]!, h));
  }
  private half(o: Side, h: Half): void {
    const key = h.tags.map((x) => x.id).join(); if (key !== o.key) { o.key = key; o.faces = h.tags.map(() => { const bar = el('i'), e = el('li', '', sign(h.team === ATTACK ? 'att' : 'def'), sign('skull'), sign('bomb'), sign('pliers'), el('span', 'bar', bar)); return { e, bar }; }); o.tags.replaceChildren(...o.faces.map((f) => f.e)); }
    h.tags.forEach((x, i) => { const f = o.faces[i]!, kind = `${x.me ? 'me ' : ''}${x.up ? '' : 'down '}${x.bomb ? 'bomb ' : x.tools ? 'kit ' : ''}${x.hp === null ? 'blank' : x.hp <= HURT ? 'low' : ''}`; if (f.e.className !== kind) f.e.className = kind; const share = `${(x.hp ?? 0) / 100} 1`; if (f.bar.style.scale !== share) f.bar.style.scale = share; }); put(o.wins, h.wins);
  }
  /** What the player is asked stands below the plate; for fingers it is one of their buttons. Whoever of the own side wants a timeout says so. */
  private inquire(m: Match, s: Siege): void {
    for (const f of m.takers) if (f.team === m.me.team && f.asks !== this.tired.has(f)) { if (f.asks) { this.tired.add(f); this.hear(f, say('restCall')); } else this.tired.delete(f); }
    const a = askOf(s, m), now = a && !a.aside ? `${a.what} ${a.note} ${a.who} ${a.done}` : ''; if (now === this.question) return; this.question = now; this.root.classList.toggle('asks', !!now && !this.fingers); this.asked.hidden = !now || this.fingers; if (!a || !now) return;
    const rest = a.what === 'rest'; this.asked.replaceChildren(...(a.note ? [el('span', '', say(a.note, a.who || say('friend')))] : []), a.done ? sign('check') : el('kbd', '', rest ? 'F1' : 'Enter'), el('b', '', say(rest ? 'agreeRest' : 'stallReady')));
  }
  private speak(m: Match, s: Siege): void {
    if (this.t > this.until) this.news = null; this.call.hidden = !this.news || this.t < this.from || m.phase === 'end' || (this.news === 'planted' && !!s.may(m.me)); if (this.call.hidden) { this.said = ''; return; } const c = callOf(this.news!, s, m, this.changed), site = c.site ?? '', b = c.best;
    const now = `${c.head} ${c.line} ${c.n} ${site} ${c.note} ${c.whose} ${b?.name} ${b?.feat} ${b?.n}`; if (now === this.said) return; const fresh = !this.said; this.said = now; put(this.head, say(c.head, site)); put(this.line, say(c.line, c.n ?? '')); this.note.hidden = !c.note; if (c.note) put(this.note, say(c.note, c.whose || say('friend'))); this.best.hidden = !b; if (b) this.best.replaceChildren(sign('star'), say(b.feat, b.name || say(b.me ? 'you' : 'friend'), b.n)); this.call.className = `call ${sideOf(c.team)} ${this.news}`; if (fresh) this.call.animate([{ opacity: 0, clipPath: 'inset(0 50%)' }, { opacity: 1, clipPath: 'inset(0 0)' }], { duration: 260, easing: 'ease-out' });
  }
  /** The bomb is planted or defused by whoever one sees through. */
  private labour(s: Siege, me: Fighter): void { const j = s.job, eye = this.eye, on = !!j && (j.who === eye || (eye === me && me.works)); this.work.hidden = !on; if (!on) return; this.work.className = `work ${j.what}`; put(this.does, say(j.what === 'plant' ? 'plants' : 'defuses')); put(this.rest, Math.max(0, j.of - j.t).toFixed(1)); this.done.style.scale = `${Math.min(1, j.t / j.of)} 1`; }
  /** Who has brought the player down, and what there was between the two. */
  private report(m: Match, s: Siege): void {
    const f = this.fall, on = !!f && this.t >= f.from && this.t < f.until && m.phase !== 'end'; if (this.card.hidden === on) this.card.hidden = !on; const left = s.stage === 'warm' ? Math.max(1, Math.ceil(m.me.dead)) : 0; if (!f || !on || this.told === left) return; this.told = left; const { l, by } = f, r = by && reportOf(m.me, by), way = endOf({ f: by, w: l.w && isWeapon(l.w) ? weapon(l.w) : null }, m.me);
    this.card.replaceChildren(el('p', 'by', ...(by ? [sign('skull'), el('b', sideOf(by.team), nameOf(by))] : [sign('skull'), say(way)])), ...(by && l.w ? [el('p', 'with', ...l.before.map((n) => sign(n)), shape(l.w), isWeapon(l.w) ? nameFor(weapon(l.w)) : '', ...l.signs.map((n) => sign(n)))] : []), ...(r ? [el('p', 'sums', el('span', '', say('given', r.given)), el('span', '', say('gotten', r.taken)), by!.dead > 0 ? null : el('span', '', say('leftOver', r.left)))] : []), ...(left ? [el('p', '', say('backIn', left))] : []));
  }
  /** Whom one watches after the own fall. */
  private follow(m: Match): void {
    const { watch } = this.c, on = watch.on && m.phase !== 'end'; if (this.watch.hidden === on) this.watch.hidden = !on; if (!on) { this.seen = ''; return; } const f = watch.who, w = f && whomOf(f), now = w ? `${w.id} ${w.hp} ${w.armor} ${w.helmet} ${w.tools} ${w.w}` : 'bomb'; if (now === this.seen) return; this.seen = now;
    if (!w) { this.watch.className = 'watch'; this.watch.replaceChildren(sign('bomb'), el('b', 'name', say('watchBomb'))); return; } this.watch.className = `watch ${sideOf(w.team)}`; this.watch.replaceChildren(el('b', 'name', nameOf(f)), el('span', 'gauge', sign('health'), el('b', '', String(w.hp))), el('span', 'gauge', sign(w.helmet ? 'helmet' : 'vest'), el('b', '', String(w.armor))), ...(w.tools ? [sign('pliers')] : []), shape(w.w));
  }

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
  private sign(p: Pointer): { e: HTMLElement; far: HTMLElement } { const far = el('small'), e = el('span', p.kind, el('b', '', p.kind === 'bomb' ? sign('bomb') : p.id), far); this.signs.append(e); return { e, far }; }
  marks(m: Match): Mark[] { return m.siege ? blipsOf(m, m.siege, this.eye, this.known) : []; }
}
