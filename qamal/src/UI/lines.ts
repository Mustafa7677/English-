/** Small things that several parts of the display share: how people are called, the class that gives a side its colour, and lines that go away by themselves. */
import type { Fighter } from '../Game/fighter.ts';
import { el } from './dom.ts';
import { say } from './text.ts';

/** The player and friends may have no name of their own. */
export const nameOf = (f: { name: string; kind: Fighter['kind'] }): string => f.name || say(f.kind === 'me' ? 'you' : 'friend');
/** Attackers and defenders have their colours in all modes in which sides play. */
export const sideOf = (team: number): 'att' | 'def' | '' => (team === 1 ? 'att' : team === 2 ? 'def' : '');

export class Lines {
  readonly root: HTMLOListElement; private most: number; private long: number; private l: { e: HTMLElement; until: number }[] = [];
  /** At most so many lines, each for so many seconds. */
  constructor(name: string, most: number, long: number) { this.root = el('ol', name); this.most = most; this.long = long; }
  add(t: number, kind: string, ...inside: (Node | string | null)[]): void { this.keep(t, 1, kind, ...inside); }
  /** One that stays longer than the others. */
  keep(t: number, times: number, kind: string, ...inside: (Node | string | null)[]): void { const e = el('li', kind, ...inside); this.root.append(e); this.l.push({ e, until: t + this.long * times }); while (this.l.length > this.most) this.l.shift()!.e.remove(); }
  frame(t: number): void { if (this.l.some((x) => x.until < t)) this.l = this.l.filter((x) => { if (x.until >= t) return true; x.e.remove(); return false; }); }
  clear(): void { this.l = []; this.root.replaceChildren(); }
}
