import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import { ATTACK, DEFEND, turn } from '../Game/siege.ts';
import { loneSite, TERMS } from '../Game/terms.ts';
import { B } from '../Input/buttons.ts';
import { v3 } from '../Physics/vec.ts';
import { atRim } from '../UI/hudMath.ts';
import { endOf } from '../UI/matchMath.ts';
import { apart, askOf, blipsOf, breakOf, callOf, clock, plateOf, pointersOf, type Plate } from '../UI/siegeMath.ts';
import { language, say, setLanguage } from '../UI/text.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

/** Everybody warms up before the match. */
const early = (): Pilot => new Pilot({ bots: 9, goal: 13, warm: true });

describe('the plate of a round with the bomb', () => {
  it('shows time as on a clock, and a second that has begun counts whole', () => { expect([100, 99.2, 60, 59.01, 9.5, 0.2, 0, -3].map(clock)).toEqual(['1:40', '1:40', '1:00', '1:00', '0:10', '0:01', '0:00', '0:00']); });
  it('tells the round, who still stands and how many rounds are won: defenders on the left, attackers on the right', () => {
    const p = new Pilot().go(), look = (): Plate => plateOf(p.m, p.s), a = look(); expect(a).toMatchObject({ round: 1, site: null, time: '1:55', stage: 'hunt' }); expect(a.halves.map((h) => [h.team, h.up, h.tags.length, h.wins])).toEqual([[DEFEND, 3, 3, 0], [ATTACK, 3, 3, 0]]);
    p.fell(p.side(DEFEND)[0]!); expect(look().halves.map((h) => h.up)).toEqual([2, 3]); expect(look().halves[0].tags.filter((t) => !t.up)).toHaveLength(1); p.s.wins = [1, 4]; expect(look().halves.map((h) => h.wins)).toEqual([4, 1]); turn(p.m.me); expect(look().halves.map((h) => h.wins), 'the sides keep their places').toEqual([4, 1]);
  });
  it('shows the health and the bomb of the own side only, and the player first', () => {
    const p = new Pilot().go(), look = (): Plate => plateOf(p.m, p.s); p.m.people.find((f) => f.team === ATTACK)!.hp = 41.2; expect(look().halves[1].tags[0]).toMatchObject({ me: true, bomb: true, hp: 100 }); expect(look().halves[1].tags.map((t) => t.hp)).toContain(42); expect(look().halves[0].tags.map((t) => t.hp)).toEqual([null, null, null]);
    p.s.bomb.by = p.m.people.find((f) => f.team === ATTACK)!; turn(p.m.me); expect(look().halves[0].tags[0]).toMatchObject({ me: true, bomb: false }); expect(look().halves[1].tags.some((t) => t.bomb || t.hp !== null), 'the other side keeps that for itself').toBe(false); p.m.me.tools = true; expect(look().halves[0].tags[0]!.tools).toBe(true);
  });
  it('says where the bomb ticks, and for how long', () => { const p = new Pilot().planted('B'), a = plateOf(p.m, p.s); expect(a.site).toBe('B'); expect(a.time).toBe(clock(BOMB.fuse)); });
  it('keeps the time of the bomb to itself if the player wants to hear it only, but no other time', () => { const p = new Pilot().planted('A'); expect(plateOf(p.m, p.s, false)).toMatchObject({ time: '', site: 'A' }); expect(plateOf(p.m, p.s, true).time).toBe(clock(p.s.left)); const q = new Pilot().go(); expect(plateOf(q.m, q.s, false).time).toBe(clock(q.s.left)); p.s.left = 3; expect(plateOf(p.m, p.s, false).short, 'nor does a colour give it away').toBe(false); });
  it('names the round, the site where the bomb ticks, the warm-up, and a timeout with the time that is left of it', () => {
    const word = (p: Pilot): unknown[] => { const a = plateOf(p.m, p.s); return [a.word, a.of, a.time, a.calm]; }, p = new Pilot().go(); expect(word(p)).toEqual(['round', 1, clock(BOMB.round), false]); expect(word(new Pilot().planted('B')).slice(0, 2)).toEqual(['bombAt', 'B']); expect(word(early())).toEqual(['warmUp', '', clock(BOMB.alone), true]);
    const q = new Pilot(); expect(word(q)).toEqual(['round', 1, clock(BOMB.ready), true]); q.wait(2); q.m.me.asks = true; q.wait(5); expect(word(q)).toEqual(['timeout', '', clock(q.s.rest!.left), true]); expect(q.s.rest!.left).toBeLessThan(BOMB.rest - 4); q.s.stage = 'half'; q.s.rest = null; expect(word(q)[3]).toBe(true); q.s.stage = 'over'; expect(word(q)[3]).toBe(false);
  });
  it('warns in the last seconds', () => { const p = new Pilot().go(), short = (left: number): boolean => { p.s.left = left; return plateOf(p.m, p.s).short; }; expect([60, 10.5, 9.9, 1].map(short)).toEqual([false, false, true, true]); p.s.stage = 'ready'; expect(short(3), 'not before a round').toBe(false); });
});

describe('what is called out', () => {
  it('at the beginning the task of the own side, and who has the bomb', () => {
    const p = new Pilot(), { s, m } = p; expect(callOf('ready', s, m, false)).toMatchObject({ head: 'youAttack', line: 'youCarry', team: ATTACK }); s.bomb.by = m.people.find((f) => f.team === ATTACK)!; expect(callOf('ready', s, m, false).line).toBe('plantTask');
    turn(m.me); expect(callOf('ready', s, m, false)).toMatchObject({ head: 'youDefend', line: 'guardTask', team: DEFEND }); expect(callOf('ready', s, m, true).head, 'after the sides have changed').toBe('nowDefend'); turn(m.me); expect(callOf('ready', s, m, true).head).toBe('nowAttack');
  });
  it('which kind of round it is: with pistols, the last before the change, one that may decide the match, the beginning of an overtime', () => {
    const p = new Pilot({ goal: 13 }), { s, m } = p, note = (round: number, wins: [number, number]): string | null => { s.round = round; s.wins = wins; return callOf('ready', s, m, false).note; };
    expect(note(1, [0, 0])).toBe('pistolRound'); expect(note(2, [1, 0])).toBeNull(); expect(note(12, [6, 5])).toBe('lastOfHalf'); expect(note(13, [5, 7])).toBe('pistolRound'); expect(note(20, [12, 7])).toBe('matchPoint'); expect(note(24, [11, 12])).toBe('matchPoint');
    expect(note(25, [12, 12])).toBe('extraTime'); expect(note(26, [13, 12])).toBeNull(); expect(note(27, [13, 13])).toBe('lastOfHalf'); expect(note(28, [14, 13]), 'they have only changed sides').toBeNull(); expect(note(29, [13, 15])).toBe('matchPoint'); expect(note(31, [15, 15])).toBe('extraTime');
  });
  it('what the break is for: the sides change or an overtime begins, with how much money, and how long it lasts', () => {
    const p = new Pilot({ goal: 13, bots: 9 }), { s, m } = p, at = (round: number, stage: 'half' | 'over' = 'half'): ReturnType<typeof breakOf> => { s.round = round; s.stage = stage; s.left = 11.2; return breakOf(s, m); };
    expect(at(12, 'over')).toBeNull(); expect(at(12)).toEqual({ head: 'sidesChange', sum: MONEY.start, left: 12, waits: false }); expect(at(24)).toEqual({ head: 'extraTime', sum: MONEY.last, left: 12, waits: false }); expect(at(27)).toMatchObject({ head: 'sidesChange', sum: MONEY.last }); expect(at(30)).toMatchObject({ head: 'extraTime' }); m.me.ready = true; expect(at(12)!.waits, 'bots need no time').toBe(false); m.people[0]!.kind = 'far'; expect(at(12)!.waits).toBe(true); m.people[0]!.ready = true; expect(at(12)!.waits).toBe(false); m.me.ready = m.people[0]!.ready = false; expect(at(12)!.waits, 'they could say so themselves').toBe(false);
  });
  it('that the match begins now, and what is to be done in it', () => { const { m, s } = early(); expect(callOf('start', s, m, false)).toMatchObject({ head: 'startsNow', line: 'plantTask', team: ATTACK, note: null }); turn(m.me); expect(callOf('start', s, m, false)).toMatchObject({ head: 'startsNow', line: 'guardTask', team: DEFEND }); });
  it('which side has taken a timeout, and how many it has left', () => {
    const p = new Pilot(), { m, s } = p; p.wait(1); m.me.asks = true; p.tick(); expect(callOf('rest', s, m, false)).toMatchObject({ head: 'attRest', line: 'restsLeft', n: BOMB.rests - 1, team: ATTACK }); s.rests = [2, 0]; s.rest = { side: DEFEND, left: 20 }; expect(callOf('rest', s, m, false)).toMatchObject({ head: 'defRest', line: 'lastRest', team: DEFEND });
  });
  it('tells in the break what the kind of the match gives', () => {
    const at = (kind: 'light' | 'pairs', round: number): ReturnType<typeof breakOf> => { const p = new Pilot({ kind, bots: 3, goal: TERMS[kind].goal }); p.s.round = round; p.s.stage = 'half'; p.s.left = 9; return breakOf(p.s, p.m); };
    expect(at('light', 7)).toMatchObject({ head: 'sidesChange', sum: 1000 }); expect(at('pairs', 8)).toMatchObject({ head: 'sidesChange', sum: MONEY.start }); expect(at('pairs', 16)).toMatchObject({ head: 'extraTime', sum: 8000 }); expect(at('pairs', 17)).toMatchObject({ head: 'sidesChange', sum: 8000 });
  });
  it('only the site that is in use, when there is one', () => { for (const town of ['sarai', 'tortbaq']) { const p = new Pilot({ kind: 'pairs', bots: 3, goal: 9 }, 3, town), one = loneSite(town); expect(pointersOf(p.m, p.s, p.m.me, false).map((q) => q.id)).toEqual([one]); expect(blipsOf(p.m, p.s, p.m.me, false).filter((q) => q.kind === 'site').map((q) => q.word)).toEqual([one]); } });
  it('that only one is left of a side, and how many the other one still has', () => {
    const p = new Pilot({ bots: 9 }).go(), { s, m } = p, down = (team: number, but: number): void => { const l = m.all.filter((f) => f.team === team && f !== m.me && f.dead <= 0); for (const f of l.slice(0, l.length - but)) f.dead = 99; };
    down(ATTACK, 0); expect(callOf('lone', s, m, false, 'me')).toMatchObject({ head: 'leftMe', line: 'leftRivals', n: 5, team: ATTACK, note: null }); m.me.dead = 99; m.all.find((f) => f.team === ATTACK && f !== m.me)!.dead = 0; down(DEFEND, 3); expect(callOf('lone', s, m, false, 'mate')).toMatchObject({ head: 'leftMate', line: 'leftRivals', n: 3, team: ATTACK });
    down(DEFEND, 1); expect(callOf('lone', s, m, false, 'foe')).toMatchObject({ head: 'leftFoe', line: 'leftOurs', n: 1, team: DEFEND });
  });
  it('nothing about the bomb once a round is over', () => { const p = new Pilot().planted('A'); for (const stage of ['over', 'half'] as const) { p.s.stage = stage; expect(pointersOf(p.m, p.s, p.m.me, true)).toEqual([]); expect(blipsOf(p.m, p.s, p.m.me, true).filter((x) => x.kind === 'bomb')).toEqual([]); } });
  it('that the bomb ticks, and what is to be done now', () => { const p = new Pilot().planted('A'), { s, m } = p; expect(callOf('planted', s, m, false)).toMatchObject({ head: 'plantedAt', site: 'A', line: 'keepIt', team: ATTACK }); expect(callOf('planted', s, m, false), 'and who has planted it').toMatchObject({ note: 'youPlanted', whose: m.me.name }); turn(m.me); expect(callOf('planted', s, m, false).line).toBe('defuseIt'); const q = new Pilot().go(), mate = q.side(ATTACK).find((f) => f !== q.m.me)!; q.s.bomb.by = mate; q.put(mate, q.at('B')).tick(); q.m.asleep = false; q.m.command = (f) => ({ buttons: f === mate ? B.USE : 0, pressed: 0, yaw: 90, pitch: 0, select: null }); q.wait(BOMB.plant + 0.2); expect(q.s.stage).toBe('ticking'); expect(callOf('planted', q.s, q.m, false)).toMatchObject({ note: 'hePlanted', whose: mate.name }); });
  it('which side has won a round and why', () => {
    const p = new Pilot().go(), { s, m } = p, says = (winner: number, cause: typeof s.cause): (string | number)[] => { s.winner = winner; s.cause = cause; const c = callOf('over', s, m, false); return [c.head, c.line, c.team]; };
    expect(says(ATTACK, 'fallen')).toEqual(['attWin', 'defFell', ATTACK]); expect(says(DEFEND, 'fallen')).toEqual(['defWin', 'attFell', DEFEND]); expect(says(DEFEND, 'time')).toEqual(['defWin', 'timeUp', DEFEND]); expect(says(ATTACK, 'blown')).toEqual(['attWin', 'hasBlown', ATTACK]); expect(says(DEFEND, 'defused')).toEqual(['defWin', 'hasDefused', DEFEND]);
  });
  it('who was the best of the round, and what for', () => { const p = new Pilot().go(), { s, m } = p, f = m.people[0]!; s.best = { who: f.id, feat: 'falls', n: 3 }; expect(callOf('over', s, m, false).best).toEqual({ name: f.name, me: false, feat: 'bestFalls', n: 3 }); s.best = { who: m.me.id, feat: 'planted', n: 0 }; expect(callOf('over', s, m, false).best).toMatchObject({ me: true, feat: 'bestPlanted' }); s.best = null; expect(callOf('over', s, m, false).best).toBeNull(); s.best = { who: 5, feat: 'falls', n: 1 }; expect(callOf('over', s, m, false).best, 'somebody who has left').toBeNull(); });
});

describe('what the player is asked', () => {
  it('in the warm-up and in a timeout, whether they are ready', () => {
    const p = early(), { m, s } = p; expect(askOf(s, m)).toEqual({ what: 'ready', note: 'warmTask', who: '', done: false, aside: false }); m.me.ready = true; expect(askOf(s, m)).toEqual({ what: 'ready', note: null, who: '', done: true, aside: false }); m.people[0]!.kind = 'far'; expect(askOf(s, m)!.note, 'somebody else is not').toBe('waitReady'); m.people[0]!.ready = true; expect(askOf(s, m)!.note).toBeNull();
    const q = new Pilot(); q.wait(1); expect(askOf(q.s, q.m), 'before a round nobody has to answer').toBeNull(); q.m.me.asks = true; q.tick(); expect(askOf(q.s, q.m)).toEqual({ what: 'ready', note: null, who: '', done: false, aside: false }); q.wait(BOMB.rest + 0.2); expect(askOf(q.s, q.m)).toBeNull(); q.go(); expect(askOf(q.s, q.m)).toBeNull();
  });
  it('not when the match begins in a moment anyway, nor with both hands at the bomb', () => {
    const p = early(), { m, s } = p; s.left = BOMB.prompt; expect(askOf(s, m)).toBeNull(); s.left = BOMB.prompt + 0.1; expect(askOf(s, m)).not.toBeNull(); const q = new Pilot({ bots: 9 }).go(), mate = q.side(ATTACK).find((f) => f !== q.m.me)!; mate.kind = 'far'; mate.asks = true; expect(askOf(q.s, q.m)).not.toBeNull(); q.m.me.works = true; expect(askOf(q.s, q.m)).toBeNull();
  });
  it('in the break too, beside the table that is open then', () => { const p = new Pilot().go(); p.s.stage = 'half'; expect(askOf(p.s, p.m)).toMatchObject({ what: 'ready', done: false, aside: true }); });
  it('whether they agree when somebody of their side wants a timeout', () => {
    const p = new Pilot({ bots: 9 }).go(), { m, s } = p, mate = p.side(ATTACK).find((f) => f !== m.me)!, foe = p.side(DEFEND)[0]!; mate.asks = foe.asks = true; expect(askOf(s, m), 'bots do not ask').toBeNull(); mate.kind = foe.kind = 'far'; expect(askOf(s, m)).toEqual({ what: 'rest', note: 'wantsRest', who: mate.name, done: false, aside: false });
    s.rests = [0, 3]; expect(askOf(s, m), 'they have none left').toBeNull(); s.rests = [1, 0]; m.me.asks = true; expect(askOf(s, m), 'they have agreed').toBeNull(); m.me.asks = false; mate.asks = false; expect(askOf(s, m), 'what the others want is not their business').toBeNull(); mate.asks = true; m.me.dead = Infinity; expect(askOf(s, m), 'whoever is out may agree as well').not.toBeNull(); m.phase = 'end'; expect(askOf(s, m)).toBeNull();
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
  it('nothing of the bomb in the warm-up, but where the sites are', () => { const { m, s } = early(); for (const sees of [false, true]) { expect(pointersOf(m, s, m.me, sees).map((q) => [q.kind, q.id])).toEqual([['site', 'A'], ['site', 'B']]); expect(blipsOf(m, s, m.me, sees).map((q) => q.kind)).toEqual(['site', 'site']); } });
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
  it('what is farther away than the small map reaches stands at its rim, in the right direction', () => { expect(atRim(10, -20, 50)).toEqual([10, -20]); expect(atRim(0, 0, 50)).toEqual([0, 0]); for (const [x, y] of [[200, 100], [-30, 300], [-80, -80]] as const) { const [u, v] = atRim(x, y, 50); expect(Math.hypot(u, v), 'the map is round').toBeCloseTo(50, 6); expect(Math.atan2(v, u)).toBeCloseTo(Math.atan2(y, x), 6); } });
});

describe('words', () => {
  it('whoever falls through the bomb is told so', () => { const p = new Pilot(); expect(endOf({ f: null, w: weapon('resonator') }, p.m.me)).toBe('bombedYou'); expect(endOf({ f: null, w: null }, p.m.me)).toBe('fellFar'); });
  it('the player is spoken to, others are called by their name', () => {
    const was = language(); setLanguage('kk'); expect(say('youPlanted', 'Алия')).toBe('Сіз бомбаны қойдыңыз'); expect(say('hePlanted', 'Алия')).toBe('Алия бомбаны қойды'); expect(say('bestDefused', 'Алия')).toContain('Алия');
    for (const l of ['ru', 'en'] as const) { setLanguage(l); expect(say('youPlanted', 'Алия')).not.toContain('Алия'); } setLanguage(was);
  });
  it('all that is called out exists in three languages', () => {
    const was = language(), keys = ['youAttack', 'youDefend', 'nowAttack', 'nowDefend', 'youCarry', 'plantTask', 'guardTask', 'plantedAt', 'keepIt', 'defuseIt', 'attWin', 'defWin', 'attFell', 'defFell', 'timeUp', 'hasBlown', 'hasDefused', 'bombedYou', 'pistolRound', 'lastOfHalf', 'matchPoint', 'startsNow', 'attRest', 'defRest', 'restsLeft', 'lastRest', 'warmUp', 'timeout', 'warmTask', 'warmWait', 'wantsRest', 'waitReady'] as const;
    for (const l of ['kk', 'ru', 'en'] as const) { setLanguage(l); const all = keys.map((k) => say(k, 'A')); expect(new Set(all).size).toBe(keys.length); for (const w of all) expect(w).not.toMatch(/[{}]/); } setLanguage(was);
  });
});
