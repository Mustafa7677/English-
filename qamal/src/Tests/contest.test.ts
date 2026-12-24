import { describe, expect, it } from 'vitest';
import { BOMB, DT, MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

const five = (goal = 13, seed = 3): Pilot => new Pilot({ bots: 9, goal }, seed), ids = (f: Fighter): string[] => f.arms.items.map((x) => x.w.id), hit = (p: Pilot, o: Fighter, by: Fighter, damage = 500, w = 'qasqyr', group: 'head' | 'chest' | 'leg' = 'chest'): boolean => { o.safe = 0; return p.m.hurt(o, damage, by, group, weapon(w), v3(1, 0, 0)); };
/** One side falls, and the next round begins. */
const round = (p: Pilot, loser: number): Pilot => { p.go().fell(...p.side(loser)).tick(0, 2).wait(BOMB.shown + 0.1); return p.s.stage === 'half' ? p.wait(BOMB.half + 0.1) : p; };

describe('five against five', () => {
  it('begin with a pistol, the blade and 800 $', () => { const p = five(); expect([p.side(ATTACK).length, p.side(DEFEND).length]).toEqual([5, 5]); for (const f of p.m.all) { expect(ids(f), f.name).toEqual([f.team === ATTACK ? 'tulki' : 'torgai', 'qanjar']); expect([f.money, f.armor, f.helmet, f.tools]).toEqual([MONEY.start, 0, false, false]); } });
  it('stay as they are for the whole match, whoever comes or goes', () => { const p = five(); p.m.drop(p.side(DEFEND)[2]!); expect(p.side(DEFEND)).toHaveLength(4); round(p, DEFEND); expect([p.side(ATTACK).length, p.side(DEFEND).length]).toEqual([5, 5]); });
  it('can look around, change weapons and look at them before it begins, but neither go nor fire', () => {
    const p = five(), { m } = p, at = { ...m.player.pos }; p.wait(1.5); p.log.length = 0; p.yaw = 10; p.wait(0.5, B.FWD | B.FIRE); expect(dist(m.player.pos, at)).toBeLessThan(1); expect(m.me.yaw).toBe(10); expect(p.of('fire')).toHaveLength(0); p.tick(B.INSPECT); expect(p.of('inspect')).toHaveLength(1); m.tick({ buttons: 0, pressed: 0, yaw: 0, pitch: 0, select: 3 }); expect(inHand(m.arms).w.id).toBe('qanjar');
  });
  it('need not wait when all people have said that they are ready', () => { const p = five(); p.wait(2); expect(p.s.left).toBeCloseTo(BOMB.ready - 2, 1); p.m.me.ready = true; p.tick(0, 2); expect(p.s.left).toBeLessThanOrEqual(BOMB.prompt); p.wait(BOMB.prompt + 0.1); expect(p.s.stage).toBe('hunt'); round(p, DEFEND); expect(p.m.me.ready, 'for one round only').toBe(false); expect(p.s.left).toBeGreaterThan(BOMB.ready - 0.5); });
  it('have only the rounds that they carry', () => { const p = five().go(), c = inHand(p.m.arms); expect([c.mag, c.reserve]).toEqual([20, 60]); c.mag = 3; p.tick(B.RELOAD).wait(3.5); expect([c.mag, c.reserve]).toEqual([20, 43]); });
});

describe('the stall in a round', () => {
  it('is open before the round and a little after its beginning, but only at home', () => {
    const p = five(), { m, s } = p; m.me.money = 9000; expect(s.sells(m.me)).toBe(true); expect(m.buy(m.me, 'qasqyr')).toBe(true); expect(ids(m.me)).toEqual(['qasqyr', 'tulki', 'qanjar']); expect(m.me.money).toBe(9000 - 2700); expect(p.of('bought')).toHaveLength(1); p.go(); expect(s.stage).toBe('hunt'); expect(m.buy(m.me, 'smoke')).toBe(true); const home = { ...m.player.pos }; p.put(m.me, p.at('B')).tick(); expect(s.sells(m.me), 'not on a site').toBe(false); expect(m.buy(m.me, 'flash')).toBe(false); p.put(m.me, home).tick(); expect(s.sells(m.me)).toBe(true); p.wait(MONEY.open); expect(s.sells(m.me), 'too late').toBe(false); expect(m.sell(m.me, 'smoke')).toBe(false);
  });
  it('takes back what has not been used', () => { const p = five(), { m } = p; m.me.money = 5000; m.buy(m.me, 'qasqyr'); m.buy(m.me, 'helmet'); expect(m.sell(m.me, 'qasqyr')).toBe(true); expect([m.me.money, m.me.armor]).toEqual([4000, 100]); expect(p.of('bought').at(-1)).toMatchObject({ id: 'qasqyr', back: true }); });
  it('sells nothing to those who have fallen, and nothing in other modes', () => { const p = five().go(); p.fell(p.m.me); expect(p.s.sells(p.m.me)).toBe(false); const q = new Pilot({ mode: 'teams' }); q.m.me.money = 9000; expect(q.m.buy(q.m.me, 'qasqyr')).toBe(false); expect(q.m.me.money).toBe(9000); });
});

describe('from round to round', () => {
  it('whoever has survived keeps what they have, with new rounds in it; whoever has fallen begins with a pistol', () => {
    const p = five(), { m } = p, mate = p.side(ATTACK).find((f) => f !== m.me)!; for (const f of [m.me, mate]) { f.money = 9000; for (const id of ['qasqyr', 'helmet', 'smoke', 'flash']) expect(m.buy(f, id)).toBe(true); } p.go(); const c = inHand(m.arms); c.mag = 4; c.reserve = 11; m.me.armor = 63; p.fell(mate); round(p, DEFEND);
    expect(ids(m.me)).toEqual(['qasqyr', 'tulki', 'qanjar', 'flash', 'smoke']); expect(m.arms.items[0]).toMatchObject({ mag: 30, reserve: 90 }); expect(m.arms.items[3]!.mag, 'one flash was bought').toBe(1); expect([m.me.armor, m.me.helmet]).toEqual([63, true]); expect(ids(mate)).toEqual(['tulki', 'qanjar']); expect([mate.armor, mate.helmet]).toEqual([0, false]);
  });
  it('is paid for: more for those who have won, and more with every loss', () => {
    const p = five(), mine = p.side(ATTACK), theirs = p.side(DEFEND); p.go().fell(...theirs).tick(0, 2); expect(p.s.pays).toEqual([3250, 1900]); for (const f of mine) expect(f.money).toBe(800 + 3250); for (const f of theirs) expect(f.money).toBe(800 + 1900); p.wait(BOMB.shown + 0.1); expect(mine[0]!.money, 'only once').toBe(4050); round(p, DEFEND); expect(theirs[0]!.money).toBe(800 + 1900 + 2400); round(p, ATTACK); expect(theirs[0]!.money).toBe(5100 + 3250 + 5 * MONEY.guard); expect(mine[1]!.money, 'their row begins with one win less').toBe(4050 + 3250 + 1400); for (const f of p.m.all) f.money = 15900; round(p, ATTACK); for (const f of p.m.all) expect(f.money).toBe(MONEY.most);
  });
  it('pays for falls what the weapon is worth', () => { const p = five().go(), [a, b, c] = p.side(DEFEND) as [Fighter, Fighter, Fighter], { me } = p.m; hit(p, a, me, 500, 'qasqyr'); expect(me.money).toBe(800 + 300); hit(p, b, me, 500, 'ara'); expect(me.money).toBe(1100 + 600); hit(p, c, me, 500, 'qanjar'); expect(me.money).toBe(1700 + 1500); expect(a.money).toBe(800); });
  it('pays the one who plants, the one who defuses, and comforts those who have planted in vain', () => {
    const p = five().planted('A'), { m, s } = p, d = p.side(DEFEND)[0]!; expect(m.me.money).toBe(800 + 300); m.asleep = false; m.command = (f) => ({ buttons: f === d ? B.USE : 0, pressed: 0, yaw: f.yaw, pitch: 0, select: null }); p.put(d, v3(s.bomb.p.x + 30, s.bomb.p.y, s.bomb.p.z)).wait(BOMB.defuse + 0.2); expect(s.cause).toBe('defused'); expect(d.money).toBe(800 + 300 + 3500); expect(m.me.money).toBe(1100 + 1900 + 800); expect(s.pays).toEqual([2700, 3500]);
  });
  it('pays attackers nothing who are still there when the time is up', () => { const p = five().go(), { m } = p, mate = p.side(ATTACK).find((f) => f !== m.me)!; p.fell(mate).wait(BOMB.round); expect(p.s.cause).toBe('time'); expect(m.me.money).toBe(800); expect(mate.money).toBe(800 + 1900); });
  it('remembers how every round has ended', () => { const p = five(); round(p, DEFEND); round(p, ATTACK); expect(p.s.past.map((x) => [x.side, x.cause])).toEqual([[ATTACK, 'fallen'], [DEFEND, 'fallen']]); });
});

describe('a match to thirteen', () => {
  /** Plays rounds until so many are over; the loser of each is given. */
  const play = (p: Pilot, losers: number[]): Pilot => { for (const l of losers) round(p, l); return p; }, many = (n: number, l: number): number[] => Array.from({ length: n }, () => l);
  it('changes sides after twelve rounds, and everybody begins anew with a pistol', () => {
    const p = five(), { m, s } = p, mine = p.side(ATTACK); play(p, [...many(7, DEFEND), ...many(4, ATTACK)]); expect(s.round).toBe(12); expect(s.final, 'nothing to save for').toBe(true); m.me.money = 7000; m.buy(m.me, 'qasqyr'); round(p, DEFEND); expect(s.round).toBe(13); expect(m.me.team).toBe(DEFEND); expect(m.sides).toEqual([4, 8]); for (const f of mine) expect(f.team).toBe(DEFEND); for (const f of m.all) { expect(f.money, f.name).toBe(MONEY.start); expect(ids(f)).toEqual([f.team === ATTACK ? 'tulki' : 'torgai', 'qanjar']); expect(f.armor).toBe(0); } expect(s.losses).toEqual([1, 1]); expect(s.past).toHaveLength(12); expect(s.past[0], 'seen from the side on which they are now').toEqual({ side: DEFEND, cause: 'fallen' });
  });
  it('ends with thirteen rounds won, not earlier', () => { const p = five(), { m, s } = p; play(p, many(12, DEFEND)); expect(m.sides).toEqual([0, 12]); expect(m.phase).toBe('play'); p.go().fell(...p.side(ATTACK)).tick(0, 2); expect(m.sides).toEqual([0, 13]); expect(m.phase).toBe('end'); expect(m.winner).toBe(DEFEND); expect(m.left).toBeCloseTo(BOMB.result, 1); p.wait(BOMB.result + 0.2); expect(m.phase).toBe('play'); expect(s.round).toBe(1); expect(s.past).toEqual([]); for (const f of m.all) expect([f.money, f.kills, f.assists, f.stars, f.dealt]).toEqual([800, 0, 0, 0, 0]); });
  it('goes into overtime when both have twelve: everybody has ten thousand and nothing else, and stays on their side', () => {
    const p = five(), { m, s } = p; play(p, [...many(6, DEFEND), ...many(6, ATTACK), ...many(6, DEFEND), ...many(5, ATTACK)]); const mine = p.side(ATTACK); m.me.money = 9000; m.buy(m.me, m.me.team === ATTACK ? 'qasqyr' : 'sunqar'); round(p, ATTACK); expect(m.sides).toEqual([12, 12]); expect(s.round).toBe(25); expect(s.target).toBe(16); expect(m.phase).toBe('play'); expect(p.side(ATTACK)).toEqual(mine);
    for (const f of m.all) { expect(f.money, f.name).toBe(MONEY.last); expect(ids(f)).toEqual([f.team === ATTACK ? 'tulki' : 'torgai', 'qanjar']); } expect(s.fresh, 'no pistol round').toBe(false); expect(s.losses).toEqual([1, 1]);
    play(p, many(3, DEFEND)); expect(m.sides, 'they have changed sides').toEqual([12, 15]); expect(mine[0]!.team).toBe(DEFEND); for (const f of m.all) expect(f.money).toBe(MONEY.last); expect(m.phase).toBe('play'); p.go().fell(...p.side(ATTACK)).tick(0, 2); expect(m.sides).toEqual([12, 16]); expect(m.phase).toBe('end'); expect(m.winner).toBe(DEFEND);
  }, 20000);
  it('goes on for another overtime when both have won three', () => { const p = five(3), { m, s } = p; play(p, [DEFEND, ATTACK, DEFEND, ATTACK]); expect(s.round).toBe(5); expect(s.target).toBe(6); play(p, [DEFEND, ATTACK, DEFEND, DEFEND, ATTACK, DEFEND]); expect(m.sides).toEqual([5, 5]); expect(s.round).toBe(11); expect(s.target).toBe(9); expect(m.phase).toBe('play'); for (const f of m.all) expect(f.money).toBe(MONEY.last); }, 20000);
});

describe('the break between two halves', () => {
  /** The last round of the first half is over. */
  const till = (goal = 3): Pilot => { const p = five(goal); round(p, DEFEND); p.go().fell(...p.side(ATTACK).slice(1)); p.fell(...p.side(DEFEND)).tick(0, 2); expect(p.s.stage).toBe('over'); return p; };
  it('is longer than the pause after a round, nobody can move or be hurt, and then the sides change', () => {
    const p = till(), { m, s } = p, team = m.me.team; expect(s.left).toBeCloseTo(10, 1); p.wait(BOMB.shown + 0.1); expect(s.stage).toBe('half'); expect(s.left).toBeCloseTo(15, 0); expect(s.round).toBe(2); expect(m.me.team, 'not yet').toBe(team); expect(s.trade).toBe(0); expect(m.buy(m.me, 'vest')).toBe(false);
    const at = { ...m.me.player.pos }; m.me.hp = 100; p.wait(1, B.FWD); expect(dist(at, m.me.player.pos)).toBeLessThan(2); expect(m.hurt(m.me, 50, null, 'chest', null, v3(1, 0, 0))).toBe(false); expect(m.me.hp).toBe(100); p.wait(BOMB.half - 1); expect(s.stage).toBe('ready'); expect(s.round).toBe(3); expect(m.me.team).toBe(3 - team);
  });
  it('is over at once when all people want to go on, whether they are on their feet or not', () => { const p = till(), { m, s } = p; m.me.ready = true; p.wait(BOMB.shown + 0.1); expect(s.stage).toBe('half'); p.wait(2); expect(s.left, 'what has been said before the round does not count').toBeGreaterThan(BOMB.half - 3); p.m.me.dead = Infinity; m.me.ready = true; p.wait(0.2); expect(s.left).toBeLessThanOrEqual(BOMB.prompt); p.wait(BOMB.prompt); expect(s.round).toBe(3); expect(m.me.ready).toBe(false); });
  it('comes before an overtime and in its middle too, but not between other rounds', () => { const p = five(2), seen: number[] = []; for (const l of [DEFEND, DEFEND, DEFEND, ATTACK, DEFEND]) { p.go().fell(...p.side(l)).tick(0, 2).wait(BOMB.shown + 0.1); if (p.s.stage === 'half') { seen.push(p.s.round); p.wait(BOMB.half + 0.1); } } expect(p.m.sides[0] + p.m.sides[1]).toBe(5); expect(seen).toEqual([1, 2, 5]); });
});

describe('hits', () => {
  it('are held back by vest and helmet, which wear off', () => {
    const p = five().go(), foe = p.side(DEFEND)[0]!, { me } = p.m; hit(p, foe, me, 36); expect(foe.hp).toBe(64); foe.hp = 100; foe.armor = 100; hit(p, foe, me, 36); expect(foe.hp).toBe(72); expect(foe.armor).toBeLessThan(100); const left = foe.armor; hit(p, foe, me, 20, 'qasqyr', 'leg'); expect(foe.hp).toBe(52); expect(foe.armor).toBe(left); foe.hp = 100; expect(hit(p, foe, me, 144, 'qasqyr', 'head'), 'no helmet').toBe(true);
  });
  it('are told to the shooter as what they have really taken', () => { const p = five().go(), foe = p.side(DEFEND)[0]!, { m } = p; foe.armor = 100; foe.safe = 0; p.put(m.me, v3(-350, -1640, 0)).put(foe, v3(-350, -1500, 0)); p.yaw = 90; p.wait(1.7); foe.safe = 0; foe.yaw = -90; p.log.length = 0; for (let i = 0; i < 90 && !p.of('hit').length; i++) p.tick(i % 20 < 3 ? B.FIRE : 0); const h = p.of('hit')[0]!; expect(h.damage).toBe(100 - foe.hp); });
  it('count as help for those who have taken much from somebody', () => { const p = five().go(), [a, b] = p.side(DEFEND) as [Fighter, Fighter], mate = p.side(ATTACK).find((f) => f !== p.m.me)!, { me } = p.m; hit(p, a, me, 45); hit(p, a, mate, 80); expect([me.assists, mate.assists, me.kills, mate.kills]).toEqual([1, 0, 0, 1]); expect(p.of('kill').at(-1)).toMatchObject({ by: mate, aid: me }); hit(p, b, mate, 20); hit(p, b, me, 90); expect(mate.assists, 'too little').toBe(0); expect(me.dealt).toBe(45 + 80); });
});

describe('the best of a round', () => {
  it('is who has brought down most of the losers, or who has done it with the bomb', () => {
    const p = five().go(), { me } = p.m, foe = p.side(DEFEND), mate = p.side(ATTACK).find((f) => f !== me)!; hit(p, foe[0]!, mate); hit(p, foe[1]!, me); hit(p, foe[2]!, me); hit(p, foe[3]!, mate, 60); hit(p, foe[3]!, me, 60); p.fell(foe[4]!).tick(0, 2); expect(p.s.best).toEqual({ who: me.id, feat: 'falls', n: 3 }); expect(me.stars).toBe(1); expect(mate.stars).toBe(0);
    const q = five().planted('B'); q.put(q.m.me, q.m.map.spawns.find((x) => dist(x.pos, q.s.bomb.p) > 1500)!.pos).wait(BOMB.fuse + 0.2); expect(q.s.best).toMatchObject({ who: q.m.me.id, feat: 'planted' });
  });
  it('is nobody when nothing has happened', () => { const p = five().go().wait(BOMB.round); expect(p.s.cause).toBe('time'); expect(p.s.best).toBeNull(); });
});

describe('tools', () => {
  it('halve the time that it takes to defuse', () => { const p = five().planted(), { m, s } = p, d = p.side(DEFEND)[0]!; d.tools = true; m.asleep = false; m.command = (f) => ({ buttons: f === d ? B.USE : 0, pressed: 0, yaw: f.yaw, pitch: 0, select: null }); p.put(d, v3(s.bomb.p.x + 30, s.bomb.p.y, s.bomb.p.z)).wait(1); expect(s.job!.of).toBe(BOMB.tools); p.wait(BOMB.tools - 0.9 + DT * 4); expect(s.cause).toBe('defused'); });
});
