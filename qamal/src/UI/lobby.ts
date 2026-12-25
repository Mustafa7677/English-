/** Who sits where on the page of a room in which two teams play, worked out apart from the page so that it can be tested. */
import { BOMB } from '../Config/index.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';

/** Somebody who is in the room. */
export interface Guest { name: string; /** Plays already. */ here: boolean; me: boolean; /** Where they are or would like to be; 0 before they have chosen. */ side: number; /** They have said that it may begin. */ ready: boolean }
export type Mood = 'inLobby' | 'warmsUp' | 'isReady' | 'playing';
/** A place in a team; where nobody is, a bot sits, or in a room without bots it is free. */
export type Seat = { name: string; me: boolean; mood: Mood } | null;
export interface Bench { team: number; people: number; /** Places that there are. */ many: number; seats: Seat[]; /** The player could come over to it. */ free: boolean }
/** Attackers first. `warm`: the match has not begun yet; `many`: places on each side; `bots`: they take the free ones. Without them one free place is enough to look at. */
export function benchesOf(l: readonly Guest[], warm: boolean, many = BOMB.seats / 2, bots = true): [Bench, Bench] {
  const me = l.find((p) => p.me), moodOf = (p: Guest): Mood => (!p.here ? 'inLobby' : !warm ? 'playing' : p.ready ? 'isReady' : 'warmsUp');
  const bench = (team: number): Bench => { const all = l.filter((p) => p.side === team).sort((a, b) => Number(b.me) - Number(a.me) || a.name.localeCompare(b.name)); return { team, people: all.length, many: Math.max(many, all.length), seats: [...all.map((p) => ({ name: p.name, me: p.me, mood: moodOf(p) })), ...Array.from({ length: Math.min(bots ? many : 1, Math.max(0, many - all.length)) }, () => null)], free: !!me && !me.here && me.side !== team && all.length < many }; };
  return [bench(ATTACK), bench(DEFEND)];
}
