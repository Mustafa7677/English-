/** The table with everybody in it: two sides with money and all rounds of the match when it is about the bomb, otherwise a list or two with falls. */
import type { Cause } from '../Game/siege.ts';
import type { Board, Entry, Table } from './boardMath.ts';
import { el } from './dom.ts';
import { sideOf } from './lines.ts';
import type { Row } from './matchMath.ts';
import { sign, type SignName } from './signs.ts';
import { cash } from './stall.ts';
import { say } from './text.ts';

/** What stands above the table; `foot`: when it goes on. */
export interface Frame { head: string; /** The player or their side has won. */ won: boolean; note: string; foot: string }
const CAUSES: Readonly<Record<Cause, SignName>> = { fallen: 'skull', time: 'clock', blown: 'blast', defused: 'pliers' };
const cell = (text: string | number, kind = ''): HTMLElement => el('td', kind, String(text));

export class BoardView {
  readonly root = el('section', 'board'); private was = '';
  /** Draws it anew the next time in any case. */
  clear(): void { this.was = ''; }
  private changed(...all: unknown[]): boolean { const now = JSON.stringify(all); if (now === this.was) return false; this.was = now; return true; }
  private fill(f: Frame, ...inside: HTMLElement[]): void { this.root.replaceChildren(...(f.head || f.note || f.foot ? [el('header', '', el('h2', f.won ? 'won' : '', f.head), f.foot ? el('p', 'foot', f.foot) : null, el('span', '', f.note))] : []), ...inside); }

  siege(b: Board, f: Frame): void {
    if (!this.changed(b, f)) return; this.root.className = 'board rounds'; const most = Math.max(b.half * 2, b.past.length), strip = el('ol', 'past', ...Array.from({ length: most }, (_, i) => { const p = b.past[i], e = el('li', p ? sideOf(p.side) : '', p ? sign(CAUSES[p.cause]) : null); if (i === b.half) e.classList.add('turn'); return e; })); strip.style.setProperty('--n', String(most));
    this.fill(f, this.side(b.tables[0]), strip, this.side(b.tables[1]));
  }
  private side(t: Table): HTMLElement {
    const titles = ['money', 'kills', 'aids', 'deaths', 'colDealt'] as const; return el('table', sideOf(t.team), el('thead', '', el('tr', '', el('th', '', el('b', '', String(t.wins)), say(t.team === 1 ? 'att' : 'def')), ...titles.map((k) => el('th', '', say(k))), el('th', '', sign('star')))), el('tbody', '', ...t.list.map((e) => this.entry(e))));
  }
  private entry(e: Entry): HTMLElement { return el('tr', `${e.me ? 'me' : ''}${e.up ? '' : ' down'}`, el('td', '', ...(e.up ? (e.bomb ? [sign('bomb')] : e.tools ? [sign('pliers')] : []) : [sign('skull')]), e.name || say(e.me ? 'you' : 'friend')), cell(e.money === null ? '' : cash(e.money), 'cash'), cell(e.kills), cell(e.assists), cell(e.deaths), cell(e.dealt), cell(e.stars || '')); }

  /** `sums`: what stands beside the name of each side; `kills`: what the number of falls means here. */
  plain(lists: Row[][], sums: readonly number[], teams: readonly number[], kills: string, f: Frame): void {
    if (!this.changed(lists, sums, teams, kills, f)) return; this.root.className = 'board'; const row = (r: Row): HTMLElement => el('tr', `${r.me ? 'me' : ''}${r.down ? ' down' : ''}`, el('td', '', r.name || say(r.me ? 'you' : 'friend')), cell(r.kills), cell(r.deaths));
    this.fill(f, el('div', 'lists', ...lists.map((l, i) => el('table', sideOf(teams[i] ?? 0), el('thead', '', el('tr', '', el('th', '', ...(lists.length > 1 ? [el('b', '', String(sums[i])), say(i ? 'theirSide' : 'ourSide')] : [])), el('th', '', kills), el('th', '', say('deaths')))), el('tbody', '', ...l.map(row))))));
  }
}
