/** What the display adds while a match is played: the score, who brought down whom, the table, where wounds come from, names. */
import type { Client } from '../Client/client.ts';
import { playOf } from '../Client/settings.ts';
import { MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { ATTACK } from '../Game/siege.ts';
import { eyePos } from '../Player/moveState.ts';
import { isWeapon, weapon, type WeaponDef } from '../Weapons/defs.ts';
import { boardOf, fallOf, reportOf, type FallLine, type Named } from './boardMath.ts';
import { BoardView } from './boardView.ts';
import { el, put } from './dom.ts';
import { told } from './keyNames.ts';
import { Lines, nameOf, sideOf } from './lines.ts';
import { aimedAt, atLast, endOf, foremost, linesOf, onScreen, rowsOf, wonBy, woundAt } from './matchMath.ts';
import { breakOf, SHOW } from './siegeMath.ts';
import type { Mark } from './radar.ts';
import { shape, sign } from './signs.ts';
import { glass } from './glass.ts';
import { Spotter } from './talkMath.ts';
import { cash } from './stall.ts';
import { nameFor, say, times } from './text.ts';

/** Seconds for which a line about a fall stays, how many lines there are, and for how long a shot betrays a place. */
const LINE = 5.5, LINES = 4, LOUD = 1.4;
/** A touch screen lower than this is that of a phone, CSS pixels. */
const PHONE = 500;
/** Seconds after a fall until it is told who has brought it about, and for how long, when one is out until the next round. */
const SOON = 0.4, REPORT = 7;
/** Up to here people of the own side have a name over their head, farther away a dot; HU. */
const NEAR = 750;
/** Names closer together than this would cover each other, CSS pixels: only the nearest one is written. */
const ASIDE = 70, OVER = 15;

export class MatchHud {
  /** Tab is held. */ table = false; private c: Client; private feed = new Lines('feed', LINES, LINE); private board = new BoardView(); private told = el('p', 'told'); private wounds = el('div', 'wounds'); private tags = el('div', 'tags'); private named = new Map<Fighter, HTMLElement>(); private loud = new Map<Fighter, number>(); /** Enemies whom others of the own side see. */ private spotter = new Spotter(); private t = 0; /** Who has brought the player down. */ readonly card = el('div', 'fallen'); /** By whom and with what they have fallen, and from when on that is told. */ private fall: { l: FallLine; f: Fighter | null; w: WeaponDef | null; from: number } | null = null; /** Seconds until they are back, as they stand there; -1 before anything does. */ private back = -1; private next = 0; private aimed: Fighter | null = null; private toldUntil = 0; /** Who has been known to have only the last weapon left. */ private last: Fighter[] = []; /** How far the player had got in a race, and whether the last fall has cost a weapon. */ private kills = 0; private lost = false; private fingers: boolean;
  constructor(c: Client, root: HTMLElement, fingers: boolean) { this.c = c; this.fingers = fingers; for (const e of [this.wounds, this.tags]) e.setAttribute('aria-hidden', 'true'); this.board.root.hidden = this.told.hidden = this.card.hidden = true; root.append(this.tags, this.wounds, this.feed.root, this.told, this.board.root); }
  /** Another session begins, or another language. */
  clear(): void { this.feed.clear(); this.wounds.replaceChildren(); this.tags.replaceChildren(); this.named.clear(); this.loud.clear(); this.spotter.clear(); this.fall = null; this.board.clear(); this.table = false; this.board.root.hidden = this.told.hidden = this.card.hidden = true; this.toldUntil = 0; this.aimed = null; this.last = []; }
  /** Lines of the score. */
  score(m: Match): [string, string | number][] { return linesOf(m); }

  on(e: GameEvent, m: Match): void {
    switch (e.type) {
      case 'person': if (e.e.type === 'shot') this.loud.set(e.who, this.t); break;
      case 'kill': { const l = fallOf(e, m.me, this.fingers && Math.min(glass.w, glass.h) < PHONE); this.line(l); if (e.who === m.me) { const f = { l, f: e.by, w: e.w }; this.lost = m.me.kills < this.kills; this.fall = { ...f, from: this.t + (endOf(f, m.me) === 'bombedYou' ? SHOW : SOON) }; this.back = -1; } else if (e.by === m.me && !m.siege) this.tell(say('downed', nameOf(e.who))); break; }
      case 'hurt': if (e.from) this.wound(woundAt(this.c.controls.yaw, m.player.pos, e.from), e.amount); break;
      case 'spawn': this.fall = null; break;
      case 'hit': { const o = e.mate && m.all.find((f) => f.id === e.id); if (o) this.tell(e.killed ? say('mateDown', nameOf(o), cash(MONEY.mateFell)) : say('mateHit', nameOf(o)), e.killed ? 3 : 1.7); break; }
      case 'bomb': { const f = e.who, mine = f === m.me; if (!f) break; if (e.what === 'taken' && mine && m.siege?.stage === 'hunt') this.tell(say('haveBomb')); else if (e.what === 'dropped' && !mine && m.me.team === ATTACK) this.tell(say('bombLies')); break; }
      case 'visit': this.feed.add(this.t, '', el('b', `${this.side(e.who)} long`, say(e.here ? 'cameIn' : 'wentOut', nameOf(e.who)))); break;
      case 'restart': this.feed.clear(); this.loud.clear(); break;
      default:
    }
  }
  private line(l: FallLine): void {
    const name = (n: Named): HTMLElement => el('b', sideOf(n.team) || (n.me ? 'me' : ''), n.name || say(n.me ? 'you' : 'friend')); this.feed.add(this.t, l.tone, ...(l.by ? [...l.before.map((n) => sign(n)), name(l.by), ...(l.aid ? [el('i', '', '+'), name(l.aid)] : [])] : []), l.w ? shape(l.w) : el('span', '', say('height')), ...l.signs.map((n) => sign(n)), name(l.who));
  }
  private side(f: Fighter): string { return sideOf(f.team) || (f === this.c.match?.me ? 'me' : ''); }
  private tell(s: string, long = 1.7): void { this.told.textContent = s; this.told.hidden = false; this.toldUntil = this.t + long; }
  /** Says who has only the last weapon of a race left. */
  private warn(m: Match): void { const l = atLast(m); for (const f of l) if (!this.last.includes(f)) { if (f === m.me) this.tell(say('lastGunYou'), 4); else this.feed.add(this.t, '', el('b', `${this.side(f)} long`, say('lastGun', nameOf(f)))); } this.last = l; }
  private wound(angle: number, amount: number): void { const i = el('i'); i.style.rotate = `${angle}deg`; i.style.setProperty('--w', String(Math.min(1.5, 0.7 + amount / 60))); this.wounds.append(i); i.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 1100).finished.then(() => i.remove(), () => i.remove()); }

  frame(dt: number, m: Match): void {
    this.t += dt; this.feed.frame(this.t); if (!this.told.hidden && this.t > this.toldUntil) this.told.hidden = true; this.names(m); if (m.phase !== 'end') this.warn(m); if (m.dead <= 0) this.kills = m.me.kills;
    // after a fall one sees who has brought it about and then the others, so the table opens only on demand, and in the break between two halves
    this.report(m); const over = m.phase === 'end', open = over || this.table || m.siege?.stage === 'half', { root } = this.board; if (root.hidden === open) { root.hidden = !open; this.board.clear(); } if (open && this.t > this.next) { this.next = this.t + 0.15; if (m.siege) this.rounds(m, over); else this.list(m, over); }
  }
  /** Who has brought the player down and with what, what there was between the two, and when the player is back. */
  private report(m: Match): void {
    const f = this.fall, out = !!m.siege && !m.warm, on = !!f && m.dead > 0 && m.phase !== 'end' && this.t >= f.from && (!out || this.t < f.from + REPORT); if (this.card.hidden === on) this.card.hidden = !on; const left = out ? 0 : Math.max(1, Math.ceil(m.dead)); if (!f || !on || left === this.back) return; this.back = left;
    const by = f.l.by && f.f, w = by && f.l.w, r = by && reportOf(m.me, by), sum = (n: number, hits: number): string => (hits ? `${n} (${times(hits)})` : String(n));
    this.card.replaceChildren(el('p', 'by', sign('skull'), ...(by ? [el('b', this.side(by), nameOf(by)), ...f.l.before.map((n) => sign(n)), ...(w ? [shape(w), isWeapon(w) ? nameFor(weapon(w)) : ''] : []), ...f.l.signs.map((n) => sign(n))] : [say(endOf(f, m.me))])), ...(r ? [el('p', 'sums', el('span', '', say('given', sum(r.given, r.hits))), el('span', '', say('gotten', sum(r.taken, r.blows))), by!.dead > 0 ? null : el('span', '', say('leftOver', r.left)))] : []), ...(left ? [el('p', '', `${this.lost ? `${say('oneBack')}. ` : ''}${say('backIn', left)}`)] : []));
  }
  /** Names over the heads of the own side, and of whoever is aimed at. */
  private names(m: Match): void {
    const c = this.c, cam = c.first.cam, a = c.g.aspect, me = m.me, out = me.dead > 0, seer = c.watch.on ? c.watch.who : null, blind = m.phase === 'end' || (out && !c.watch.on); if (Math.floor(this.t * 12) !== Math.floor((this.t - 0.02) * 12)) this.aimed = blind || out ? null : aimedAt({ visible: (a, b) => m.world.visible(a, b) && m.air.sees(a, b) }, eyePos(me.player), cam.yaw, cam.pitch, m.people);
    const seen: { f: Fighter; e: HTMLElement; mate: boolean; x: number; y: number; d: number }[] = []; for (const f of m.people) {
      const mate = me.team > 0 && f.team === me.team, p = !blind && f !== seer && (mate || f === this.aimed) ? c.crowd.top(f) : null, s = p && onScreen(cam, a, p); let e = this.named.get(f); if (!s || s.x < 0 || s.x > 1 || s.y < 0 || s.y > 1) { if (e) e.hidden = true; continue; } if (!e) { e = el('span'); this.named.set(f, e); this.tags.append(e); } e.hidden = false; seen.push({ f, e, mate, x: s.x * glass.w, y: s.y * glass.h, d: f === this.aimed ? 0 : s.d });
    }
    const written = foremost(seen, ASIDE, OVER); seen.forEach((o, i) => { const kind = o.mate ? sideOf(o.f.team) : 'foe'; if (o.e.className !== kind) o.e.className = kind; put(o.e, o.d < NEAR && written[i] ? nameOf(o.f) : ''); o.e.style.transform = `translate(${o.x.toFixed(1)}px, ${o.y.toFixed(1)}px) translate(-50%, -100%)`; });
    for (const [f, e] of this.named) if (!m.people.includes(f)) { e.remove(); this.named.delete(f); }
  }
  private rounds(m: Match, over: boolean): void {
    const s = m.siege!, won = over ? wonBy(m) : null, b = over ? null : breakOf(s, m); if (b) { this.board.siege(boardOf(m)!, { head: say(b.head), won: false, note: say('startsWith', cash(b.sum)), foot: [say('breakLeft', b.left), ...(b.waits ? [say('waitReady')] : this.fingers || m.me.ready ? [] : [told('readyHint')])].join('. ') }); return; }
    this.board.siege(boardOf(m)!, { head: won ? say(won.mine ? 'victory' : 'defeat') : say(playOf(m.rules)), won: !!won?.mine, note: `${say(m.map.meta.name)}, ${s.stage === 'warm' ? say('warmUp') : say('round', s.round)}`, foot: over ? say('nextMatch', Math.max(1, Math.ceil(m.left))) : m.dead > 0 ? say('nextTurn') : '' });
  }
  private list(m: Match, over: boolean): void {
    const all = rowsOf(m), won = over ? wonBy(m) : null, left = Math.max(1, Math.ceil(over ? m.left : m.dead)), by = this.fall, head = won ? (won.mine ? say(m.me.team ? 'ourWin' : 'youWin') : won.name === null ? say('theirWin') : say('nameWins', won.name)) : m.dead > 0 && by ? say(endOf(by, m.me), by.f ? nameOf(by.f) : '') : '', foot = over ? say('nextRound', left) : m.dead > 0 ? `${this.lost ? `${say('oneBack')}. ` : ''}${say('backIn', left)}` : '';
    this.board.plain(all, all.map((l) => l.reduce((n, r) => n + r.kills, 0)), m.me.team ? [m.me.team, 3 - m.me.team] : [0], say(m.rules.mode === 'race' ? 'atGun' : 'kills'), { head, won: !!won?.mine, note: '', foot });
  }
  /** People that the map shows: the own side, and enemies whom anybody of it sees or who have just fired. */
  marks(m: Match, eye: Fighter | null = null): Mark[] { const told = this.spotter.frame(m, this.t); return m.people.filter((f) => f.dead <= 0 && f !== eye).flatMap((f): Mark[] => { const mate = m.me.team > 0 && f.team === m.me.team; return mate || told.includes(f) || this.c.crowd.seen(f) || this.t - (this.loud.get(f) ?? -9) < LOUD ? [{ x: f.player.pos.x, y: f.player.pos.y, kind: mate ? 'mate' : 'foe', yaw: f.yaw, team: f.team }] : []; }); }
}
