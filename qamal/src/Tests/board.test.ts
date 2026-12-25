import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { CALLS, HOW, type Call, type GameEvent } from '../Game/session.ts';
import { ATTACK, DEFEND, turn } from '../Game/siege.ts';
import { TERMS } from '../Game/terms.ts';
import { v3 } from '../Physics/vec.ts';
import { boardOf, columnsOf, fallOf, lineOf, radioOf, reportOf, sumOf, whomOf, type Board, type FallLine } from '../UI/boardMath.ts';
import { language, say, setLanguage } from '../UI/text.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

describe('the table of a match with the bomb', () => {
  it('has both sides, defenders above, best first, with rounds won', () => {
    const p = new Pilot({ bots: 9 }).go(), look = (): Board => boardOf(p.m)!, d = p.side(DEFEND), a = p.side(ATTACK); expect(look().tables.map((t) => [t.team, t.list.length])).toEqual([[DEFEND, 5], [ATTACK, 5]]); d[2]!.kills = 4; d[3]!.kills = 4; d[3]!.deaths = 2; a[1]!.kills = 1; p.s.wins = [3, 5];
    expect(look().tables[0].list.slice(0, 2).map((r) => r.id)).toEqual([d[2]!.id, d[3]!.id]); expect(look().tables[1].list[0]!.id).toBe(a[1]!.id); expect(look().tables.map((t) => t.wins)).toEqual([5, 3]); expect(look().tables[1].list.filter((r) => r.me)).toHaveLength(1);
  });
  it('tells money, bomb and tools of the own side, not of the other one', () => {
    const p = new Pilot({ bots: 9 }).go(), look = (): Board => boardOf(p.m)!, own = (): Board['tables'][0]['list'] => look().tables[1].list, theirs = (): Board['tables'][0]['list'] => look().tables[0].list; expect(own().every((r) => r.money === MONEY.start)).toBe(true); expect(theirs().every((r) => r.money === null)).toBe(true); expect(own().filter((r) => r.bomb)).toHaveLength(1); p.side(DEFEND)[0]!.tools = true; expect(theirs().some((r) => r.tools)).toBe(false); turn(p.m.me); expect(theirs().some((r) => r.tools)).toBe(true); expect(own().some((r) => r.bomb)).toBe(false);
  });
  it('tells what the own side holds, but not of those who have fallen, nor of the others', () => {
    const p = new Pilot({ bots: 9 }), a = p.side(ATTACK), guns = (i: 0 | 1): (string | null)[] => [...boardOf(p.m)!.tables[i].list].sort((x, y) => x.id - y.id).map((r) => r.gun); expect(guns(1), 'everybody begins with a pistol').toEqual(Array(5).fill('tulki')); expect(guns(0)).toEqual(Array(5).fill(null));
    a[2]!.money = 9000; expect(p.m.buy(a[2]!, 'qasqyr')).toBe(true); const l = (f: Fighter): string | null => boardOf(p.m)!.tables[1].list.find((r) => r.id === f.id)!.gun; expect(l(a[2]!), 'the main gun, whatever is in the hands').toBe('qasqyr'); p.go().fell(a[2]!); expect(l(a[2]!)).toBeNull(); expect(l(a[1]!)).toBe('tulki');
  });
  it('counts damage per round, and does not divide by nothing before the first one', () => { const p = new Pilot({ bots: 9 }), row = (): number => boardOf(p.m)!.tables[1].list.find((r) => r.me)!.dealt; expect(row()).toBe(0); p.m.me.dealt = 300; expect(row()).toBe(300); p.go(); p.s.round = 4; expect(row()).toBe(75); p.s.stage = 'ready'; expect(row(), 'the fourth has not begun yet').toBe(100); });
  it('shows who has fallen and what has been won for being the best', () => { const p = new Pilot({ bots: 9 }).go(), f = p.side(DEFEND)[0]!; f.stars = 2; f.assists = 3; p.fell(f); expect(boardOf(p.m)!.tables[0].list.find((r) => r.id === f.id)).toMatchObject({ up: false, stars: 2, assists: 3, deaths: 1 }); });
  it('keeps all rounds in two halves', () => { const p = new Pilot({ bots: 9, goal: 13 }); p.s.past = [{ side: 1, cause: 'blown' }, { side: 2, cause: 'time' }]; const b = boardOf(p.m)!; expect(b.cells).toHaveLength(24); expect(b.cells.slice(0, 3)).toEqual([{ past: { side: 1, cause: 'blown' }, turn: false }, { past: { side: 2, cause: 'time' }, turn: false }, { past: null, turn: false }]); expect(b.cells.flatMap((c, i) => (c.turn ? [i] : []))).toEqual([12]); });
  it('has room for overtimes, and leaves out the oldest halves when there are too many rounds', () => {
    const p = new Pilot({ bots: 9, goal: 13 }), at = (round: number, stage: 'ready' | 'half' = 'ready'): Board => { p.s.round = round; p.s.stage = stage; p.s.past = Array.from({ length: stage === 'half' ? round : round - 1 }, (_, i) => ({ side: 1 + (i % 2), cause: 'time' as const })); return boardOf(p.m)!; }, turns = (b: Board): number[] => b.cells.flatMap((c, i) => (c.turn ? [i] : []));
    expect(at(24).cells).toHaveLength(24); for (const b of [at(24, 'half'), at(25), at(28), at(30)]) { expect(b.cells).toHaveLength(30); expect(turns(b)).toEqual([12, 24, 27]); } const b = at(32); expect(b.cells).toHaveLength(24); expect(turns(b), 'the second half stands first now').toEqual([12, 15, 18, 21]); expect(b.cells.filter((c) => c.past)).toHaveLength(31 - 12); expect(at(55).cells.length).toBeLessThanOrEqual(30); expect(at(55).cells.filter((c) => c.past).length).toBeGreaterThan(20);
  });
  it('has as many rounds as the kind of the match can have', () => {
    const at = (kind: 'light' | 'pairs', round: number): [number, number[]] => { const p = new Pilot({ kind, bots: 3, goal: TERMS[kind].goal }); p.s.round = round; p.s.past = Array.from({ length: round - 1 }, (_, i) => ({ side: 1 + (i % 2), cause: 'time' as const })); const { cells } = boardOf(p.m)!; return [cells.length, cells.flatMap((c, i) => (c.turn ? [i] : []))]; };
    for (const r of [1, 8, 15]) expect(at('light', r), `${r}`).toEqual([15, [7]]); for (const r of [1, 9, 16]) expect(at('pairs', r), `${r}`).toEqual([16, [8]]); for (const r of [17, 18, 19]) expect(at('pairs', r), `${r}`).toEqual([19, [8, 16, 17]]);
  });
  it('has all rounds still before it in the warm-up', () => { const p = new Pilot({ bots: 9, goal: 13, warm: true }), b = boardOf(p.m)!; expect(p.s.round).toBe(0); expect(b.cells).toHaveLength(24); expect(b.cells.every((c) => c.past === null)).toBe(true); expect(b.cells.flatMap((c, i) => (c.turn ? [i] : []))).toEqual([12]); expect(b.tables.map((t) => t.list.length)).toEqual([5, 5]); });
  it('is there only for rounds with the bomb', () => { expect(boardOf(new Pilot({ mode: 'teams' }).m)).toBeNull(); });
});

describe('a line about a fall', () => {
  type Kill = Extract<GameEvent, { type: 'kill' }>; const kill = (who: Fighter, by: Fighter | null, o: Partial<Kill> = {}): Kill => ({ type: 'kill', who, by, w: weapon('qasqyr'), head: false, dir: v3(1, 0, 0), aid: null, how: 0, ...o });
  it('names both, the weapon and what was special about it', () => {
    const p = new Pilot({ bots: 9 }).go(), [a, b] = p.side(DEFEND) as [Fighter, Fighter], c = p.side(ATTACK)[1]!, l = (o: Partial<Kill>, who = c, by: Fighter | null = a): FallLine => fallOf(kill(who, by, o), p.m.me); expect(l({})).toMatchObject({ by: { name: a.name, team: DEFEND, me: false }, who: { name: c.name, team: ATTACK }, aid: null, w: 'qasqyr', before: [], signs: [], tone: '' });
    expect(l({ head: true, how: HOW.WALL | HOW.SMOKE }).signs).toEqual(['smoke', 'wall', 'head']); expect(l({ how: HOW.BARE }).signs).toEqual(['bare']); expect(l({ how: HOW.BLIND }).before).toEqual(['blind']); expect(l({ aid: b }).aid).toMatchObject({ name: b.name }); expect(l({}, c, null)).toMatchObject({ by: null, w: 'qasqyr' }); expect(l({ w: null }, c, null)).toMatchObject({ by: null, w: null }); expect(l({ w: weapon('he') }, a, a), 'by their own grenade').toMatchObject({ by: null, w: 'he' });
  });
  it('names who has helped on a small screen only when it was the player', () => { const p = new Pilot({ bots: 9 }).go(), f = p.side(DEFEND)[0]!, [a, b] = p.side(ATTACK) as [Fighter, Fighter], { me } = p.m, by = [a, b].find((x) => x !== me)!, other = p.side(ATTACK).find((x) => x !== me && x !== by)!; expect(fallOf(kill(f, by, { aid: other }), me).aid?.name).toBe(other.name); expect(fallOf(kill(f, by, { aid: other }), me, true).aid).toBeNull(); expect(fallOf(kill(f, by, { aid: me }), me, true)).toMatchObject({ aid: { me: true }, tone: 'did' }); });
  it('marks what the player has done and suffered', () => { const p = new Pilot({ bots: 9 }).go(), f = p.side(DEFEND)[0]!, { me } = p.m; expect(fallOf(kill(f, me), me).tone).toBe('did'); expect(fallOf(kill(me, f), me).tone).toBe('fell'); expect(fallOf(kill(me, f), me).who.me).toBe(true); expect(fallOf(kill(f, p.side(ATTACK)[1]!, { aid: me }), me).tone).toBe('did'); });
});

describe('what else the display tells', () => {
  it('how much one has taken from whoever brought one down, and the other way round', () => { const p = new Pilot({ bots: 9 }).go(), f = p.side(DEFEND)[0]!, { me } = p.m; f.harmed.set(me.id, { lost: 61.4, hits: 3 }); me.harmed.set(f.id, { lost: 100, hits: 2 }); f.hp = 38.6; expect(reportOf(me, f)).toEqual({ given: 61, hits: 3, taken: 100, blows: 2, left: 39 }); });
  it('whom one watches: the name, the money and what is in the hands', () => { const p = new Pilot({ bots: 9 }).go(), f = p.side(ATTACK)[1]!; f.money = 2350; expect(whomOf(f)).toEqual({ id: f.id, name: f.name, team: ATTACK, money: 2350, w: 'tulki' }); });
  it('all of the damage of a round in one line', () => { const one = { id: 3, name: 'Барыс', team: DEFEND }; expect(sumOf([])).toBeNull(); expect(sumOf([{ ...one, given: 61, hits: 3, taken: 0, blows: 0 }, { ...one, given: 0, hits: 0, taken: 40, blows: 2 }, { ...one, given: 9, hits: 1, taken: 12, blows: 1 }])).toEqual({ given: 70, taken: 52 }); });
  it('the time to their page only when somebody plays on another one', () => { const p = new Pilot({ bots: 9 }).go(), b = boardOf(p.m)!; expect(columnsOf(b)).toEqual({ ping: false }); b.tables[0].list[1]!.ping = 48; expect(columnsOf(b)).toEqual({ ping: true }); });
  it('all calls of the own side in three languages, with the site where one belongs', () => { const was = language(), all: readonly Call[] = CALLS, sited: Call[] = ['rush', 'storm', 'split', 'feint', 'go', 'turn', 'seen', 'bomb', 'to']; for (const l of ['kk', 'ru', 'en'] as const) { setLanguage(l); const lines = all.map((c) => say(radioOf(c), 'B')); expect(new Set(lines).size).toBe(all.length); for (const [i, x] of lines.entries()) { expect(x).not.toMatch(/[{}]/); expect(x.includes('B'), `${all[i]} ${l}`).toBe(sited.includes(all[i]!)); } } setLanguage(was); });
  it('how many of the others somebody counts, and where that is when one wants to know it', () => {
    const was = language(); setLanguage('en'); const p = new Pilot({ bots: 9 }).go(), who = p.side(ATTACK)[0]!, { map } = p.m, at = v3(-350, -1500, 0), w = { who, site: null, n: 0, p: at } as const;
    expect(lineOf({ ...w, what: 'seen', site: 'B', n: 3 }, map)).toBe('Three at B'); expect(lineOf({ ...w, what: 'seen', site: 'B' }, map)).toBe('Enemies at B'); expect(lineOf({ ...w, what: 'seen', site: 'B', n: 12 }, map), 'nobody counts so far').toBe('Enemies at B');
    const place = lineOf({ ...w, what: 'foe' }, map); expect(place).toMatch(/^Enemy here: ./); expect(lineOf({ ...w, what: 'help' }, map).split(': ')[1]).toBe(place.split(': ')[1]); expect(lineOf({ ...w, what: 'thanks' }, map)).toBe('Thanks'); expect(lineOf({ ...w, what: 'foe', p: v3(9e5, 9e5, 0) }, map), 'nowhere').toBe('Enemy here'); setLanguage(was);
  });
  it('the time to look at a result is long enough to read it', () => { expect(BOMB.shown).toBeGreaterThanOrEqual(6); });
});
