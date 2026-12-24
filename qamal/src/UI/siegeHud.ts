/** What the display adds for rounds with the bomb: people, time and rounds, what is called out, signs over the sites and the bomb, the work at it, the radio of the own side, whom one watches, what one has done in a round. */
import type { Client } from '../Client/client.ts';
import { BOMB } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import { clamp, v3 } from '../Physics/vec.ts';
import { radioOf, sumOf, tollOf, whomOf } from './boardMath.ts';
import { el, put } from './dom.ts';
import { Lines, nameOf, sideOf } from './lines.ts';
import { onScreen } from './matchMath.ts';
import type { Mark } from './radar.ts';
import { apart, askOf, blipsOf, callOf, metres, plateOf, pointersOf, SHOW, type Half, type News, type Plate, type Pointer } from './siegeMath.ts';
import { shape, sign } from './signs.ts';
import { cash } from './stall.ts';
import { say, times } from './text.ts';

/** Seconds: how long it is called out that the bomb ticks, and at the beginning of a round what is to be done; for how long a bomb that somebody has seen is known to lie there. */
const CALL = 3.2, TASK = 5, RECALL = 3;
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
  private head = el('h2'); private line = el('p'); private note = el('p', 'note'); private best = el('p', 'best'); private sum = el('p', 'sum'); private call = el('section', 'call', this.head, this.line, this.note, this.best, this.sum); private said = '';
  private does = el('span'); private rest = el('b'); private done = el('i'); private work = el('div', 'work', sign('bomb'), sign('pliers'), this.does, this.rest, el('span', 'bar', this.done)); private signs = el('div', 'signs'); private shown = new Map<string, { e: HTMLElement; far: HTMLElement }>();
  /** Whom one watches. */ readonly watch = el('div', 'watch'); private seen = ''; private radio: Lines; /** What one has taken from whom in the round, and the other way round. */ private toll = el('div', 'toll'); private tolls = ''; private fingers: boolean;
  /** What the player is asked, and who of the own side has wanted a timeout already. */ private asked = el('p', 'asked'); private question = ''; private tired = new Set<Fighter>();
  constructor(c: Client, root: HTMLElement, fingers: boolean) {
    this.c = c; this.root = root; this.fingers = fingers; this.asked.setAttribute('role', 'status'); this.radio = new Lines('radio', fingers ? 3 : 5, 6); this.plate.append(this.halves[0].root, this.time, this.halves[1].root); this.signs.setAttribute('aria-hidden', 'true'); this.call.setAttribute('role', 'status'); root.append(this.signs, this.asked, this.call, this.work, this.toll, this.radio.root); this.quiet();
  }
  /** Something is called out or in work, in the place under the score. */
  get speaks(): boolean { return !this.call.hidden || !this.work.hidden; }
  private quiet(): void { for (const e of [this.plate, this.asked, this.call, this.work, this.watch, this.toll]) e.hidden = true; this.radio.clear(); this.signs.replaceChildren(); this.shown.clear(); this.root.classList.remove('siege', 'asks'); this.tired.clear(); this.m = null; this.stage = this.round = this.question = ''; this.side = 0; this.news = null; }
  /** Another language was chosen. */
  relabel(): void { this.signs.replaceChildren(); this.shown.clear(); this.radio.clear(); this.said = this.seen = ''; this.question = this.tolls = '?'; }

  on(e: Extract<GameEvent, { type: 'bomb' | 'siege' | 'radio' }>): void {
    const m = this.c.match, me = m?.me; if (!m?.siege || !me) return;
    switch (e.type) {
      case 'radio': if (e.who.team === me.team) this.hear(e.who, say(radioOf(e.what), e.site ?? '')); break;
      case 'bomb':
        if (e.what === 'beep') { this.shown.get('bomb')?.e.firstElementChild?.animate([{ background: '#ff7a6c' }, { background: '#c22a34' }], 240); if (m.siege.stage === 'ticking') this.time.firstElementChild!.animate([{ opacity: 1, scale: 1.25 }, { opacity: 0.55, scale: 1 }], 260); }
        else if ((e.what === 'planting' || e.what === 'defusing') && e.who && e.who !== me && e.who.team === me.team) this.hear(e.who, say(e.what === 'planting' ? 'callPlant' : 'callDefuse')); break;
      default:
    }
  }
  private hear(f: Fighter, words: string): void { this.radio.add(this.t, '', el('b', sideOf(f.team), nameOf(f)), words); }
  /** The one through whose eyes the round is seen. */
  private get eye(): Fighter { return this.c.shown ?? this.c.match!.me; }

  /** Rests when no such round is played. */
  frame(dt: number, m: Match | null): void {
    const s = m?.siege; if (!m || !s) { if (this.m) this.quiet(); return; } this.t += dt; if (this.m !== m) { this.quiet(); this.m = m; this.plate.hidden = false; this.root.classList.add('siege'); this.relabel(); } this.enter(m, s); this.lay(plateOf(m, s)); this.inquire(m, s); this.speak(m, s); this.labour(s, m.me); this.look(m, s); this.radio.frame(this.t); this.settle(m, s); this.follow(m);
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
    if (this.t > this.until) this.news = null; this.call.hidden = !this.news || this.t < this.from || m.phase === 'end' || (this.news === 'planted' && !!s.may(m.me)); if (this.call.hidden) { this.said = ''; return; } const c = callOf(this.news!, s, m, this.changed), site = c.site ?? '', b = c.best, d = this.news === 'over' && !this.lists(m) ? sumOf(tollOf(m)) : null;
    const now = `${c.head} ${c.line} ${c.n} ${site} ${c.note} ${c.whose} ${b?.name} ${b?.feat} ${b?.n} ${d?.given} ${d?.taken}`; if (now === this.said) return; const fresh = !this.said; this.said = now; put(this.head, say(c.head, site)); put(this.line, say(c.line, c.n ?? '')); this.note.hidden = !c.note; if (c.note) put(this.note, say(c.note, c.whose || say('friend'))); this.best.hidden = !b; if (b) this.best.replaceChildren(sign('star'), say(b.feat, b.name || say(b.me ? 'you' : 'friend'), b.n)); this.sum.hidden = !d; if (d) put(this.sum, say('tollLine', d.given, d.taken)); this.call.className = `call ${sideOf(c.team)} ${this.news}`; if (fresh) this.call.animate([{ opacity: 0, clipPath: 'inset(0 50%)' }, { opacity: 1, clipPath: 'inset(0 0)' }], { duration: 260, easing: 'ease-out' });
  }
  /** The bomb is planted or defused by whoever one sees through. */
  private labour(s: Siege, me: Fighter): void { const j = s.job, eye = this.eye, on = !!j && (j.who === eye || (eye === me && me.works)); this.work.hidden = !on; if (!on) return; this.work.className = `work ${j.what}`; put(this.does, say(j.what === 'plant' ? 'plants' : 'defuses')); put(this.rest, Math.max(0, j.of - j.t).toFixed(1)); this.done.style.scale = `${Math.min(1, j.t / j.of)} 1`; }
  /** On a phone the buttons take the room for a list as long as one stands; then the sums are one line of what is called out. */
  private lists(m: Match): boolean { return !this.fingers || m.me.dead > 0; }
  /** At the end of a round: how much one has taken from whom and with how many hits, and the other way round. */
  private settle(m: Match, s: Siege): void {
    const l = s.stage === 'over' && this.t >= this.from && m.phase !== 'end' && this.lists(m) ? tollOf(m) : [], now = l.map((t) => Object.values(t).join(' ')).join(); if (now === this.tolls) return; this.tolls = now; this.toll.hidden = !l.length; const cell = (n: number, hits: number): HTMLElement => el('td', '', ...(hits ? [el('b', '', String(n)), el('small', '', times(hits))] : ['–']));
    this.toll.replaceChildren(el('table', '', el('thead', '', el('tr', '', el('th', '', say('colDealt')), el('th', '', say('tollFrom')), el('th', '', say('tollTo')))), el('tbody', '', ...l.map((t) => el('tr', '', el('td', sideOf(t.team), t.name || say('friend')), cell(t.given, t.hits), cell(t.taken, t.blows))))));
  }
  /** Whom one watches after the own fall, and with which keys one sees more; fingers have buttons for that beside it. */
  private follow(m: Match): void {
    const { watch } = this.c, on = watch.on && m.phase !== 'end'; if (this.watch.hidden === on) this.watch.hidden = !on; if (!on) { this.seen = ''; return; } const f = watch.who, w = f && whomOf(f), c = this.fingers ? null : watch.choice, now = `${w ? Object.values(w).join(' ') : 'bomb'} ${c?.next} ${c?.to}`; if (now === this.seen) return; this.seen = now; this.watch.className = `watch ${sideOf(w?.team ?? 0)}`;
    this.watch.replaceChildren(...(w ? [el('b', 'name', nameOf(f)), el('b', 'cash', cash(w.money)), shape(w.w)] : [sign('bomb'), el('b', 'name', say('watchBomb'))]), ...(c?.next ? [el('span', '', sign('click'), say('another'))] : []), ...(c?.to ? [el('span', '', el('kbd', '', say('space')), say(c.to === 'eyes' ? 'fromEyes' : 'fromBehind'))] : []));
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
