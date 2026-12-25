/** The voice that tells what happens in a round: what it says when, and where that stands in its recording (tools/voice/make.py). */
import data from '../Config/voice.json' with { type: 'json' };
import type { GameEvent, Session } from '../Game/session.ts';
import { ATTACK, type Siege } from '../Game/siege.ts';

export type Word = 'go' | 'planted' | 'defused' | 'att' | 'def' | 'lastMe' | 'lastMate' | 'lastFoe';
/** Seconds from the beginning of the recording, and how long it takes. */
export type Cut = readonly [from: number, sec: number];
/** The same is said in different words now and then. */
export const CUTS = data.cuts as unknown as Record<Word, readonly Cut[]>;
export const LENGTH: number = data.length;
/** Seconds by which the signal of the same event goes ahead. */
export const AFTER: Record<Word, number> = { go: 0.4, planted: 0.55, defused: 0.3, att: 1, def: 1, lastMe: 0.5, lastMate: 0.5, lastFoe: 0.5 };
/** Seconds: what would have to wait longer than this for its turn is no news any more; the pause between two sayings. */
const LATE = 3, PAUSE = 0.15;

/** What there is to say about an event. */
export function wordOf(e: GameEvent, g: Session & { siege?: Siege | null }): Word | null {
  switch (e.type) {
    case 'siege': return e.stage === 'hunt' ? 'go' : e.stage === 'over' ? (g.siege?.winner === ATTACK ? 'att' : 'def') : null;
    case 'bomb': return e.what === 'planted' || e.what === 'defused' ? e.what : null;
    case 'last': return e.who === 'me' ? 'lastMe' : e.who === 'mate' ? 'lastMate' : 'lastFoe';
    default: return null;
  }
}

/** One part of the recording; `at`: when it begins, by the clock of the device. */
export interface Saying { from: number; sec: number; at: number }
/** Says one thing after the other. */
export class Speaker {
  private free = 0;
  /** `now`: the clock of the device when it happens. Null when it would come too late. */
  ask(w: Word, now: number, random: () => number = Math.random): Saying | null {
    const wish = now + AFTER[w], at = Math.max(wish, this.free), l = CUTS[w]; if (at - wish > LATE) return null;
    const [from, sec] = l[Math.min(l.length - 1, Math.floor(random() * l.length))]!; this.free = at + sec + PAUSE; return { from, sec, at };
  }
}
