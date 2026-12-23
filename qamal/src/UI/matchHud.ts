/** What the display adds while a match is played: the score, who brought down whom, the table, where wounds come from, names. */
import type { Client } from '../Client/client.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { ATTACK } from '../Game/siege.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import { eyePos } from '../Player/moveState.ts';
import { el } from './dom.ts';
import { aimedAt, atLast, deedOf, endOf, linesOf, onScreen, rowsOf, wonBy, woundAt, type Row } from './matchMath.ts';
import { SHOW } from './siegeMath.ts';
import type { Mark } from './radar.ts';
import { nameFor, say } from './text.ts';

/** Seconds for which a line about a fall stays, how many lines there are, and for how long a shot betrays a place. */
const LINE = 5.5, LINES = 4, LOUD = 1.4;
/** Up to here people of the own side have a name over their head, farther away a brick; HU. */
const NEAR = 750;
const nameOf = (f: Fighter): string => f.name || say(f.kind === 'me' ? 'you' : 'friend');

export class MatchHud {
  /** Tab is held. */ table = false; private c: Client; private feed = el('ol', 'feed'); private board = el('section', 'board'); private told = el('p', 'told'); private wounds = el('div', 'wounds'); private tags = el('div', 'tags'); private lines: { e: HTMLElement; until: number }[] = []; private named = new Map<Fighter, HTMLElement>(); private loud = new Map<Fighter, number>(); private t = 0; private by: { f: Fighter | null; w: WeaponDef | null } | null = null; private next = 0; private was = ''; private aimed: Fighter | null = null; private toldUntil = 0; /** Before that the board stays closed. */ private from = 0; /** Who has been known to have only the last weapon left. */ private last: Fighter[] = []; /** How far the player had got in a race, and whether the last fall has cost a weapon. */ private kills = 0; private lost = false;
  constructor(c: Client, root: HTMLElement) { this.c = c; for (const e of [this.wounds, this.tags]) e.setAttribute('aria-hidden', 'true'); this.board.hidden = this.told.hidden = true; root.append(this.tags, this.wounds, this.feed, this.told, this.board); }
  /** Another session begins, or another language. */
  clear(): void { this.feed.replaceChildren(); this.wounds.replaceChildren(); this.tags.replaceChildren(); this.named.clear(); this.loud.clear(); this.lines = []; this.by = null; this.was = ''; this.table = false; this.board.hidden = this.told.hidden = true; this.toldUntil = 0; this.aimed = null; this.last = []; }
  /** Lines of the score. */
  score(m: Match): [string, string | number][] { return linesOf(m); }

  on(e: GameEvent, m: Match): void {
    switch (e.type) {
      case 'person': if (e.e.type === 'shot') this.loud.set(e.who, this.t); break;
      case 'kill': this.line(e.who, e.by, e.w, e.head); if (e.who === m.me) { this.lost = m.me.kills < this.kills; this.by = { f: e.by, w: e.w }; this.from = this.t + (endOf(this.by, m.me) === 'bombedYou' ? SHOW : 0); } else if (e.by === m.me) this.tell(say('downed', nameOf(e.who))); break;
      case 'hurt': if (e.from) this.wound(woundAt(this.c.controls.yaw, m.player.pos, e.from), e.amount); break;
      case 'spawn': this.by = null; break;
      case 'bomb': { const f = e.who, mine = f === m.me; if (!f) break; if (e.what === 'planted' || e.what === 'defused') this.add(mine ? 'mine' : '', el('b', this.side(f), say(deedOf(e.what, mine), nameOf(f)))); else if (e.what === 'taken' && mine && m.siege?.stage === 'hunt') this.tell(say('haveBomb')); else if (e.what === 'dropped' && !mine && m.me.team === ATTACK) this.tell(say('bombLies')); break; }
      case 'visit': this.add('', el('b', this.side(e.who), say(e.here ? 'cameIn' : 'wentOut', nameOf(e.who)))); break;
      case 'restart': this.lines = []; this.feed.replaceChildren(); this.loud.clear(); break;
      default:
    }
  }
  private line(who: Fighter, by: Fighter | null, w: WeaponDef | null, head: boolean): void {
    const mine = who.kind === 'me' || by?.kind === 'me'; this.add(mine ? 'mine' : '', by && by !== who ? el('b', this.side(by), nameOf(by)) : null, el('span', head ? 'head' : '', w ? nameFor(w) : say('height')), el('b', this.side(who), nameOf(who)));
  }
  private add(kind: string, ...words: (HTMLElement | null)[]): void { const e = el('li', kind, ...words); this.feed.append(e); this.lines.push({ e, until: this.t + LINE }); while (this.lines.length > LINES) this.lines.shift()!.e.remove(); }
  private side(f: Fighter): string { const me = this.c.match?.me; return !me || !f.team ? (f === me ? 'mate' : '') : f.team === me.team ? 'mate' : 'foe'; }
  private tell(s: string, long = 1.7): void { this.told.textContent = s; this.told.hidden = false; this.toldUntil = this.t + long; }
  /** Says who has only the last weapon of a race left. */
  private warn(m: Match): void { const l = atLast(m); for (const f of l) if (!this.last.includes(f)) { if (f === m.me) this.tell(say('lastGunYou'), 4); else this.add('', el('b', this.side(f), say('lastGun', nameOf(f)))); } this.last = l; }
  private wound(angle: number, amount: number): void { const i = el('i'); i.style.rotate = `${angle}deg`; i.style.setProperty('--w', String(Math.min(1.5, 0.7 + amount / 60))); this.wounds.append(i); i.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 1100).finished.then(() => i.remove(), () => i.remove()); }

  frame(dt: number, m: Match): void {
    this.t += dt; while (this.lines.length && this.lines[0]!.until < this.t) this.lines.shift()!.e.remove(); if (!this.told.hidden && this.t > this.toldUntil) this.told.hidden = true; this.names(m); if (m.phase !== 'end') this.warn(m); if (m.dead <= 0) this.kills = m.me.kills;
    const over = m.phase === 'end', open = over || this.table || (m.dead > 0 && !this.c.watch.on && this.t >= this.from); if (this.board.hidden === open) { this.board.hidden = !open; this.was = ''; } if (open && this.t > this.next) { this.next = this.t + 0.15; this.list(m, over); }
  }
  /** Names over the heads of the own side, and of whoever is aimed at. */
  private names(m: Match): void {
    const c = this.c, cam = c.first.cam, a = c.g.aspect, me = m.me, out = me.dead > 0, seer = c.watch.on ? c.watch.who : null, blind = m.phase === 'end' || (out && !c.watch.on); if (Math.floor(this.t * 12) !== Math.floor((this.t - 0.02) * 12)) this.aimed = blind || out ? null : aimedAt({ visible: (a, b) => m.world.visible(a, b) && m.air.sees(a, b) }, eyePos(me.player), cam.yaw, cam.pitch, m.people);
    for (const f of m.people) { const mate = me.team > 0 && f.team === me.team, p = !blind && f !== seer && (mate || f === this.aimed) ? c.crowd.top(f) : null, s = p && onScreen(cam, a, p); let e = this.named.get(f); if (!s || s.x < 0 || s.x > 1 || s.y < 0 || s.y > 1) { if (e) e.hidden = true; continue; } if (!e) { e = el('span', mate ? 'mate' : ''); this.named.set(f, e); this.tags.append(e); } e.hidden = false; const name = s.d < NEAR || f === this.aimed ? nameOf(f) : ''; if (e.textContent !== name) e.textContent = name; e.style.transform = `translate(${(s.x * innerWidth).toFixed(1)}px, ${(s.y * innerHeight).toFixed(1)}px) translate(-50%, -100%)`; }
    for (const [f, e] of this.named) if (!m.people.includes(f)) { e.remove(); this.named.delete(f); }
  }
  private list(m: Match, over: boolean): void {
    const all = rowsOf(m), won = over ? wonBy(m) : null, s = m.siege, left = Math.max(1, Math.ceil(over ? m.left : m.dead)), by = this.by, head = won ? (won.mine ? say(m.me.team ? 'ourWin' : 'youWin') : won.name === null ? say('theirWin') : say('nameWins', won.name)) : m.dead > 0 && by ? say(endOf(by, m.me), by.f ? nameOf(by.f) : '') : '', foot = over ? say(s ? 'nextMatch' : 'nextRound', left) : m.dead > 0 ? (s ? say('nextTurn') : `${this.lost ? `${say('oneBack')}. ` : ''}${say('backIn', left)}`) : '';
    const now = JSON.stringify([all, head, foot, s && m.sides]); if (now === this.was) return; this.was = now;
    const line = (r: Row): HTMLElement => el('tr', r.me ? 'me' : r.down ? 'down' : '', el('td', '', r.name || say(r.me ? 'you' : 'friend')), el('td', '', String(r.kills)), el('td', '', String(r.deaths))), sum = (l: Row[], i: number): number => (s ? m.sides[i ? 2 - m.me.team : m.me.team - 1]! : l.reduce((n, r) => n + r.kills, 0));
    this.board.replaceChildren(...(head ? [el('h2', won?.mine ? 'won' : '', head)] : []), el('div', 'lists', ...all.map((l, i) => el('table', '', el('thead', '', el('tr', '', el('th', '', all.length > 1 ? `${say(i ? 'theirSide' : 'ourSide')} ${sum(l, i)}` : ''), el('th', '', say(m.rules.mode === 'race' ? 'atGun' : 'kills')), el('th', '', say('deaths')))), el('tbody', '', ...l.map(line))))), ...(foot ? [el('p', '', foot)] : []));
  }
  /** People that the map shows: the own side, and enemies who are seen or have just fired. */
  marks(m: Match, eye: Fighter | null = null): Mark[] { return m.people.filter((f) => f.dead <= 0 && f !== eye).flatMap((f): Mark[] => { const mate = m.me.team > 0 && f.team === m.me.team; return mate || this.c.crowd.seen(f) || this.t - (this.loud.get(f) ?? -9) < LOUD ? [{ x: f.player.pos.x, y: f.player.pos.y, kind: mate ? 'mate' : 'foe' }] : []; }); }
}
