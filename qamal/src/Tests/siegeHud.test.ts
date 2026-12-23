import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { ATTACK, DEFEND, turn } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { v3 } from '../Physics/vec.ts';
import { atRim } from '../UI/hudMath.ts';
import { deedOf, endOf } from '../UI/matchMath.ts';
import { apart, blipsOf, callOf, clock, plateOf, pointersOf } from '../UI/siegeMath.ts';
import { language, say, setLanguage } from '../UI/text.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

describe('the plate of a round with the bomb', () => {
  it('shows time as on a clock, and a second that has begun counts whole', () => { expect([100, 99.2, 60, 59.01, 9.5, 0.2, 0, -3].map(clock)).toEqual(['1:40', '1:40', '1:00', '1:00', '0:10', '0:01', '0:00', '0:00']); });
  it('tells the round, who still stands and how many rounds are won, the own side first', () => {
    const p = new Pilot().go(), a = plateOf(p.m, p.s); expect(a).toMatchObject({ round: 1, site: null, time: '1:55' }); expect(a.halves).toEqual([{ up: 3, all: 3, wins: 0 }, { up: 3, all: 3, wins: 0 }]);
    p.fell(p.side(DEFEND)[0]!); expect(plateOf(p.m, p.s).halves.map((h) => h.up)).toEqual([3, 2]); p.s.wins = [1, 4]; expect(plateOf(p.m, p.s).halves.map((h) => h.wins)).toEqual([1, 4]); turn(p.m.me); expect(plateOf(p.m, p.s).halves.map((h) => h.wins)).toEqual([4, 1]);
  });
  it('says where the bomb ticks, and for how long', () => { const p = new Pilot().planted('B'), a = plateOf(p.m, p.s); expect(a.site).toBe('B'); expect(a.time).toBe(clock(BOMB.fuse)); });
});

describe('what is called out', () => {
  it('at the beginning the task of the own side, and who has the bomb', () => {
    const p = new Pilot(), { s, m } = p; expect(callOf('ready', s, m.me, false)).toMatchObject({ head: 'youAttack', line: 'youCarry' }); s.bomb.by = m.people.find((f) => f.team === ATTACK)!; expect(callOf('ready', s, m.me, false).line).toBe('plantTask');
    turn(m.me); expect(callOf('ready', s, m.me, false)).toMatchObject({ head: 'youDefend', line: 'guardTask' }); expect(callOf('ready', s, m.me, true).head, 'after the sides have changed').toBe('nowDefend'); turn(m.me); expect(callOf('ready', s, m.me, true).head).toBe('nowAttack');
  });
  it('that the bomb ticks, and what is to be done now', () => { const p = new Pilot().planted('A'), { s, m } = p; expect(callOf('planted', s, m.me, false)).toMatchObject({ head: 'plantedAt', site: 'A', line: 'keepIt' }); turn(m.me); expect(callOf('planted', s, m.me, false).line).toBe('defuseIt'); });
  it('who has won a round and why', () => {
    const p = new Pilot().go(), { s, m } = p, says = (winner: number, cause: typeof s.cause): string[] => { s.winner = winner; s.cause = cause; const c = callOf('over', s, m.me, false); return [c.head, c.line, c.tone]; };
    expect(says(ATTACK, 'fallen')).toEqual(['roundOurs', 'theyFell', 'ours']); expect(says(DEFEND, 'fallen')).toEqual(['roundTheirs', 'weFell', 'theirs']); expect(says(DEFEND, 'time')).toEqual(['roundTheirs', 'timeUp', 'theirs']); expect(says(ATTACK, 'blown')).toEqual(['roundOurs', 'hasBlown', 'ours']); expect(says(DEFEND, 'defused')).toEqual(['roundTheirs', 'hasDefused', 'theirs']);
  });
});

describe('what the picture and the small map point out', () => {
  it('both sites, but not the one on which somebody stands', () => {
    const p = new Pilot().go(); expect(pointersOf(p.m, p.s, p.m.me, false).map((q) => q.id)).toEqual(['A', 'B']); const at = p.at('A'); p.put(p.m.me, at).wait(0.1); const l = pointersOf(p.m, p.s, p.m.me, false); expect(l.map((q) => q.id)).toEqual(['B']); const b = p.m.map.sites.find((x) => x.id === 'B')!; expect(l[0]!.p.x).toBe((b.x0 + b.x1) / 2); expect(l[0]!.p.z).toBeGreaterThan(b.z0 + 40);
  });
  it('a bomb that lies there: attackers know of it, defenders only when they see it', () => {
    const p = new Pilot().go(); expect(pointersOf(p.m, p.s, p.m.me, false).some((q) => q.kind === 'bomb'), 'it is carried').toBe(false); p.put(p.m.me, v3(-350, -1300, 0)).wait(0.3).wait(0.05, B.DROP); expect(p.s.bomb.by).toBeNull(); p.m.me.player.pos.x -= 300; const bomb = (sees: boolean): boolean => pointersOf(p.m, p.s, p.m.me, sees).some((q) => q.kind === 'bomb'), blip = (sees: boolean): boolean => blipsOf(p.m, p.s, p.m.me, sees).some((q) => q.kind === 'bomb');
    expect([bomb(false), blip(false)]).toEqual([true, true]); turn(p.m.me); expect([bomb(false), blip(false)]).toEqual([false, false]); expect([bomb(true), blip(true)]).toEqual([true, true]);
  });
  it('nothing of the bomb as long as nobody has been given it', () => { const p = new Pilot(); p.s.bomb.by = null; expect(p.s.stage).toBe('ready'); expect(pointersOf(p.m, p.s, p.m.me, true).map((q) => q.kind)).toEqual(['site', 'site']); expect(blipsOf(p.m, p.s, p.m.me, true).map((q) => q.kind)).toEqual(['site', 'site']); });
  it('while it ticks only the bomb, for everybody', () => { const p = new Pilot().planted('A'); p.m.me.player.pos.x -= 300; for (const team of [ATTACK, DEFEND]) { p.m.me.team = team; const l = pointersOf(p.m, p.s, p.m.me, false); expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ kind: 'bomb', id: 'A' }); expect(Math.hypot(l[0]!.p.x - p.s.bomb.p.x, l[0]!.p.y - p.s.bomb.p.y)).toBeLessThan(1); expect(blipsOf(p.m, p.s, p.m.me, false).filter((q) => q.kind === 'bomb')).toHaveLength(1); } });
  it('not the bomb at which somebody stands already, it would only be hidden by its sign', () => { const p = new Pilot().planted('A'), b = p.s.bomb.p, away = (d: number): number => { Object.assign(p.m.me.player.pos, { x: b.x - d, y: b.y, z: b.z }); return pointersOf(p.m, p.s, p.m.me, true).length; }; expect([away(30), away(100), away(200), away(900)]).toEqual([0, 0, 1, 1]); });
  it('signs that would cover each other move apart, the others stay', () => {
    const at = (...l: [number, number][]): { x: number; y: number }[] => l.map(([x, y]) => ({ x, y })); expect(apart(at([100, 50], [300, 50]), 40, 50)).toEqual([0, 0]); expect(apart(at([100, 50], [110, 120]), 40, 50), 'one above the other').toEqual([0, 0]); expect(apart(at([100, 50], [110, 60]), 40, 50)).toEqual([-15, 15]); expect(apart(at([110, 60], [100, 50]), 40, 50)).toEqual([15, -15]); expect(apart(at([100, 50], [100, 50]), 40, 50).map(Math.abs)).toEqual([20, 20]);
    const l = at([100, 50], [110, 50], [120, 50]), d = apart(l, 40, 50), x = l.map((p, i) => p.x + d[i]!).sort((a, b) => a - b); expect(x[1]! - x[0]!).toBeGreaterThan(38); expect(x[2]! - x[1]!).toBeGreaterThan(38); expect((x[0]! + x[2]!) / 2).toBeCloseTo(110, 0); expect(apart([], 40, 50)).toEqual([]);
  });
  it('the site where the bomb ticks is marked on the small map', () => { const p = new Pilot().go(), hot = (): (string | undefined)[] => blipsOf(p.m, p.s, p.m.me, true).filter((q) => q.kind === 'site' && q.hot).map((q) => q.word); expect(hot()).toEqual([]); p.put(p.m.me, p.at('B')).wait(0.2).wait(BOMB.plant + 0.1, B.USE); expect(p.s.stage).toBe('ticking'); expect(hot()).toEqual(['B']); });
  it('nothing any more when the round is decided', () => { const p = new Pilot().go(); p.fell(...p.side(DEFEND)).tick(); expect(p.s.stage).toBe('over'); expect(pointersOf(p.m, p.s, p.m.me, true)).toEqual([]); const q = new Pilot().planted('A').wait(BOMB.fuse + 0.2); expect(q.s.cause).toBe('blown'); expect(blipsOf(q.m, q.s, q.m.me, true).map((o) => o.kind)).toEqual(['site', 'site']); });
  it('on the small map the letters of the sites, and somebody of the own side who has the bomb', () => {
    const p = new Pilot().go(); expect(blipsOf(p.m, p.s, p.m.me, false).map((q) => [q.kind, q.word])).toEqual([['site', 'A'], ['site', 'B']]); const f = p.m.people.find((x) => x.team === ATTACK)!; p.s.bomb.by = f; expect(blipsOf(p.m, p.s, p.m.me, false).find((q) => q.kind === 'bomb')).toMatchObject({ x: f.player.pos.x, y: f.player.pos.y }); turn(p.m.me); expect(blipsOf(p.m, p.s, p.m.me, false).some((q) => q.kind === 'bomb'), 'the other side does not learn it').toBe(false);
  });
  it('what is farther away than the small map reaches stands at its rim, in the right direction', () => { expect(atRim(10, -20, 50)).toEqual([10, -20]); expect(atRim(200, 100, 50)).toEqual([50, 25]); expect(atRim(-30, 300, 50)).toEqual([-5, 50]); expect(atRim(0, 0, 50)).toEqual([0, 0]); });
});

describe('words', () => {
  it('whoever falls through the bomb is told so', () => { const p = new Pilot(); expect(endOf({ f: null, w: weapon('resonator') }, p.m.me)).toBe('bombedYou'); expect(endOf({ f: null, w: null }, p.m.me)).toBe('fellFar'); });
  it('the player is spoken to, others are called by their name', () => {
    const was = language(); setLanguage('kk'); expect(say(deedOf('planted', true), 'Алия')).toBe('Сіз бомбаны қойдыңыз'); expect(say(deedOf('defused', true), 'Алия')).toBe('Сіз бомбаны залалсыздандырдыңыз'); expect(say(deedOf('planted', false), 'Алия')).toBe('Алия бомбаны қойды'); expect(say(deedOf('defused', false), 'Алия')).toBe('Алия бомбаны залалсыздандырды');
    for (const l of ['ru', 'en'] as const) { setLanguage(l); expect(say(deedOf('planted', true), 'Алия')).not.toContain('Алия'); } setLanguage(was);
  });
  it('all that is called out exists in three languages', () => {
    const was = language(), keys = ['youAttack', 'youDefend', 'nowAttack', 'nowDefend', 'youCarry', 'plantTask', 'guardTask', 'plantedAt', 'keepIt', 'defuseIt', 'roundOurs', 'roundTheirs', 'theyFell', 'weFell', 'timeUp', 'hasBlown', 'hasDefused', 'bombedYou'] as const;
    for (const l of ['kk', 'ru', 'en'] as const) { setLanguage(l); const all = keys.map((k) => say(k, 'A')); expect(new Set(all).size).toBe(keys.length); for (const w of all) expect(w).not.toMatch(/[{}]/); } setLanguage(was);
  });
});
