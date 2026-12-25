import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { benchesOf, type Guest } from '../UI/lobby.ts';

const one = (name: string, side: number, o: Partial<Guest> = {}): Guest => ({ name, side, here: false, me: false, ready: false, ...o }), half = BOMB.seats / 2;

describe('the two teams on the page of a room', () => {
  it('have five places each, attackers first; bots sit where nobody is', () => {
    const [a, d] = benchesOf([one('Алия', ATTACK, { me: true }), one('Болат', DEFEND)], true); expect([a.team, d.team]).toEqual([ATTACK, DEFEND]); for (const b of [a, d]) { expect(b.seats).toHaveLength(half); expect(b.people).toBe(1); expect(b.seats.slice(1).every((s) => s === null)).toBe(true); } expect(a.seats[0]).toMatchObject({ name: 'Алия', me: true }); expect(d.seats[0]).toMatchObject({ name: 'Болат', me: false });
  });
  it('without bots have one free place, as long as there is one, and still tell how many there are', () => {
    const me = one('Алия', ATTACK, { me: true }), l = [me, one('Болат', DEFEND), one('Сәуле', DEFEND)]; for (const [many, seats] of [[5, [2, 3]], [2, [2, 2]]] as const) { const all = benchesOf(l, true, many, false); expect(all.map((b) => b.seats.length), String(many)).toEqual(seats); expect(all.map((b) => b.many)).toEqual([many, many]); expect(all.map((b) => b.people)).toEqual([1, 2]); expect(all[0].seats[1]).toBeNull(); expect(all[1].free).toBe(many > 2); } for (const b of benchesOf([one('A', 0, { me: true })], true, 5, false)) expect(b.seats).toEqual([null]);
  });
  it('have two places each when two play against two', () => { const me = one('A', ATTACK, { me: true }), [a, d] = benchesOf([me, one('B', DEFEND)], true, 2); for (const b of [a, d]) expect(b.seats).toHaveLength(2); expect(d.free).toBe(true); expect(benchesOf([me, one('B', DEFEND), one('C', DEFEND)], true, 2)[1].free).toBe(false); });
  it('begin with the player, then come the others in the order of their names', () => { const [a] = benchesOf([one('Самат', ATTACK), one('Айша', ATTACK), one('Нұрлан', ATTACK, { me: true })], true); expect(a.seats.map((s) => s?.name ?? null)).toEqual(['Нұрлан', 'Айша', 'Самат', null, null]); });
  it('tell what everybody does: they look at this page, warm up, are ready, or play', () => {
    const mood = (o: Partial<Guest>, warm: boolean): unknown => benchesOf([one('A', ATTACK, o)], warm)[0].seats[0]!.mood; expect(mood({}, true)).toBe('inLobby'); expect(mood({}, false)).toBe('inLobby'); expect(mood({ here: true }, true)).toBe('warmsUp'); expect(mood({ here: true, ready: true }, true)).toBe('isReady'); expect(mood({ here: true }, false)).toBe('playing'); expect(mood({ here: true, ready: true }, false), 'before a round that is nothing special').toBe('playing');
  });
  it('the player can go over to the other one as long as a place is free', () => {
    const me = one('A', ATTACK, { me: true }), many = (n: number, side: number): Guest[] => Array.from({ length: n }, (_, i) => one(`B${i}`, side)); expect(benchesOf([me], true).map((b) => b.free)).toEqual([false, true]); expect(benchesOf([{ ...me, side: DEFEND }], true).map((b) => b.free)).toEqual([true, false]); expect(benchesOf([me, ...many(half - 1, DEFEND)], true)[1].free).toBe(true); expect(benchesOf([me, ...many(half, DEFEND)], true)[1].free).toBe(false);
    expect(benchesOf([{ ...me, here: true }], true).map((b) => b.free), 'whoever plays already changes sides in the game').toEqual([false, false]);
  });
  it('whoever has not chosen yet sits nowhere, and too many people do not break the page', () => { const b = benchesOf([one('A', 0, { me: true }), one('B', 0)], true); expect(b.map((x) => x.people)).toEqual([0, 0]); expect(b.map((x) => x.free)).toEqual([true, true]); const c = benchesOf(Array.from({ length: 8 }, (_, i) => one(`B${i}`, DEFEND)), true)[1]; expect(c.seats.length).toBe(8); expect(c.people).toBe(8); expect(c.many).toBe(8); });
});
