import { describe, expect, it } from 'vitest';
import { BOMB, DT, MONEY } from '../Config/index.ts';
import { consolation } from '../Game/economy.ts';
import type { Fighter } from '../Game/fighter.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { inHand } from '../Weapons/arms.ts';
import { Pilot } from './pilot.ts';

const alive = (l: Fighter[]): number => l.filter((f) => f.dead <= 0).length;

describe('a round with the bomb', () => {
  it('begins at home with two sides of the same size, and nobody moves or is hurt before it goes off', () => {
    const p = new Pilot(), { m, s } = p; expect(p.side(1)).toHaveLength(3); expect(p.side(2)).toHaveLength(3); expect(m.me.team).toBe(1); expect(s.stage).toBe('ready'); expect(s.round).toBe(1); expect(m.sides).toEqual([0, 0]);
    for (const f of m.all) expect(m.map.spawns.some((q) => q.team === f.team && dist(q.pos, f.player.pos) < 3), f.name).toBe(true);
    const was = { ...m.player.pos }; p.wait(1, B.FWD | B.FIRE); expect(dist(m.player.pos, was)).toBeLessThan(2); expect(p.of('fire')).toHaveLength(0); p.fell(m.people[0]!); expect(m.people[0]!.hp).toBe(100); expect(s.left).toBeCloseTo(BOMB.ready - 1, 1);
    p.wait(BOMB.ready - 0.9); expect(s.stage).toBe('hunt'); expect(p.of('siege').map((e) => e.stage)).toEqual(['hunt']); expect(s.left).toBeGreaterThan(BOMB.round - 0.3); p.wait(1, B.FWD); expect(dist(m.player.pos, was)).toBeGreaterThan(60);
  });

  it('gives the bomb to the player, if they attack, otherwise to a bot', () => {
    const p = new Pilot(); expect(p.s.bomb).toMatchObject({ by: p.m.me, set: false }); const q = new Pilot({ bots: 6 }, 8); q.m.me.team = 2; q.m.restart(); expect(q.m.me.team).toBe(2); expect(q.s.bomb.by!.team).toBe(1); expect(q.s.bomb.by).not.toBe(q.m.me);
  });

  it('lets the bomb be planted on a site only, by holding the key, and meanwhile the hands are busy', () => {
    const p = new Pilot().go(), { m, s } = p; expect(s.may(m.me)).toBeNull(); p.wait(BOMB.plant + 0.5, B.USE); expect(s.stage).toBe('hunt'); p.put(m.me, p.at('A')).wait(0.2); expect(s.may(m.me)).toBe('plant'); expect(s.siteAt(m.player.pos)).toBe('A'); const was = { ...m.player.pos };
    p.log.length = 0; p.wait(BOMB.plant - 0.4, B.USE | B.FWD | B.FIRE | B.JUMP); expect(s.stage).toBe('hunt'); expect(p.bomb('planting')).toHaveLength(1); expect(p.of('fire')).toHaveLength(0); expect(dist(m.player.pos, was)).toBeLessThan(6); expect(m.player.duck).toBeGreaterThan(0.9); expect(s.job!.who).toBe(m.me); expect(s.job!.t / s.job!.of).toBeGreaterThan(0.8);
    p.wait(0.3); expect(s.job).toBeNull(); expect(p.of('draw'), 'the weapon comes back into the hands').toHaveLength(1); p.wait(BOMB.plant - 0.2, B.USE); expect(s.stage, 'whoever lets go begins anew').toBe('hunt'); p.wait(0.4, B.USE); expect(s.stage).toBe('ticking'); expect(s.left).toBeGreaterThan(BOMB.fuse - 0.4); expect(s.bomb).toMatchObject({ by: null, set: true, site: 'A' }); expect(dist(s.bomb.p, m.player.pos)).toBeLessThan(40); expect(p.bomb('planted')).toHaveLength(1); expect(p.bomb('planted')[0]).toMatchObject({ who: m.me, site: 'A' });
    p.log.length = 0; p.wait(1.2); p.wait(0.3, B.FIRE); expect(p.of('fire').length).toBeGreaterThan(0);
  });

  it('is won by the attackers when the bomb goes off, which nobody near it survives', () => {
    const p = new Pilot().planted('B'), { m, s } = p; const [near, far] = p.side(2); p.put(near!, p.at('B')); p.put(m.me, m.map.spawns.find((q) => dist(q.pos, s.bomb.p) > 1500)!.pos); expect(dist(far!.player.pos, s.bomb.p)).toBeGreaterThan(1300); p.wait(BOMB.fuse - 1); expect(s.stage).toBe('ticking'); expect(p.bomb('blown')).toHaveLength(0);
    p.wait(1.2); expect(p.bomb('blown')).toHaveLength(1); expect(s.stage).toBe('over'); expect([s.winner, s.cause]).toEqual([1, 'blown']); expect(m.sides).toEqual([1, 0]); expect(near!.dead).toBeGreaterThan(0); expect(near!.hp).toBe(0); expect(far!.dead).toBe(0); expect(m.hp).toBe(100); const k = p.of('kill').find((e) => e.who === near)!; expect(k.by).toBeNull(); expect(k.w!.id).toBe('resonator'); expect(m.me.kills).toBe(0);
  });

  it('beeps faster and faster', () => { const p = new Pilot().planted(), at: number[] = []; const emit = p.m.emit; p.m.emit = (e) => { if (e.type === 'bomb' && e.what === 'beep') at.push(p.s.left); emit(e); }; p.wait(BOMB.fuse - 0.3); const gap = at.slice(1).map((t, i) => at[i]! - t); expect(gap[0]).toBeGreaterThan(0.8); expect(gap.at(-1)).toBeLessThan(0.2); for (let i = 1; i < gap.length; i++) expect(gap[i]).toBeLessThan(gap[i - 1]! + 2 * DT); expect(at.length).toBeGreaterThan(40); expect(at.length).toBeLessThan(140); });

  it('is won by the defenders when one of them defuses the bomb in time', () => {
    const p = new Pilot().planted(), { m, s } = p, d = p.side(2)[0]!; m.command = (f) => ({ buttons: f === d ? keys : 0, pressed: 0, yaw: f.yaw, pitch: 0, select: null }); m.asleep = false; let keys = 0; expect(s.may(d)).toBeNull(); expect(s.may(m.me), 'not by those who have planted it').toBeNull(); p.put(d, v3(s.bomb.p.x + 30, s.bomb.p.y, s.bomb.p.z)).wait(0.2); expect(s.may(d)).toBe('defuse');
    keys = B.USE; p.wait(BOMB.defuse - 0.5); expect(s.stage).toBe('ticking'); expect(p.bomb('defusing')).toHaveLength(1); expect(s.job).toMatchObject({ who: d, of: BOMB.defuse }); keys = 0; p.tick(0, 2); expect(s.job).toBeNull(); keys = B.USE; p.wait(BOMB.defuse - 0.2); expect(s.stage).toBe('ticking'); p.wait(0.4); expect(s.stage).toBe('over'); expect([s.winner, s.cause]).toEqual([2, 'defused']); expect(m.sides).toEqual([0, 1]); expect(p.bomb('defused')[0]).toMatchObject({ who: d }); p.wait(2); expect(p.bomb('blown')).toHaveLength(0);
  });

  it('lets the player defuse it with the key, too', () => { const p = new Pilot(), { m, s } = p; m.me.team = 2; m.restart(); p.go(); const a = p.side(1)[0]!; p.put(a, p.at('B')); s.bomb.by = a; m.asleep = false; m.command = (f) => ({ buttons: f === a ? B.USE : 0, pressed: 0, yaw: 0, pitch: 0, select: null }); p.wait(BOMB.plant + 0.3); expect(s.stage).toBe('ticking'); p.put(m.me, s.bomb.p).wait(0.1).wait(BOMB.defuse + 0.1, B.USE); expect(s.cause).toBe('defused'); });

  it('ends when one side has fallen, but not for the attackers while their bomb ticks', () => {
    const p = new Pilot().go(); p.fell(...p.side(2)).tick(0, 2); expect(p.s.stage).toBe('over'); expect([p.s.winner, p.s.cause]).toEqual([1, 'fallen']);
    const q = new Pilot().go(); q.fell(...q.side(1)).tick(0, 2); expect([q.s.winner, q.s.cause]).toEqual([2, 'fallen']);
    const r = new Pilot().planted(); r.fell(...r.side(1)).wait(3); expect(r.s.stage).toBe('ticking'); r.wait(BOMB.fuse); expect([r.s.winner, r.s.cause]).toEqual([1, 'blown']);
    const t = new Pilot().planted(); t.fell(...t.side(2)).tick(0, 2); expect([t.s.winner, t.s.cause]).toEqual([1, 'fallen']);
  });

  it('is won by the defenders when the time is up', () => { const p = new Pilot().go().wait(BOMB.round - 0.5); expect(p.s.stage).toBe('hunt'); p.wait(0.6); expect(p.s.stage).toBe('over'); expect([p.s.winner, p.s.cause]).toEqual([2, 'time']); expect(p.of('siege').at(-1)).toMatchObject({ stage: 'over' }); });

  it('goes on without anybody on the other side', () => { const p = new Pilot({ bots: 0 }).go().wait(5); expect(p.s.stage).toBe('hunt'); p.put(p.m.me, p.at()).wait(0.1).wait(BOMB.plant + 0.1, B.USE); expect(p.s.stage).toBe('ticking'); p.wait(BOMB.fuse); expect(p.s.cause).toBe('blown'); });
});

describe('the bomb', () => {
  it('lies where its carrier falls, until another attacker walks over it', () => {
    const p = new Pilot().go(), { m, s } = p, mate = p.side(1).find((f) => f !== m.me)!, foe = p.side(2)[0]!, at = { ...m.player.pos }; p.fell(m.me).tick(); expect(s.bomb.by).toBeNull(); expect(s.bomb.set).toBe(false); expect(dist(s.bomb.p, at)).toBeLessThan(20); expect(p.bomb('dropped')).toHaveLength(1); p.put(foe, s.bomb.p).wait(0.3); expect(s.bomb.by).toBeNull(); p.put(mate, s.bomb.p).wait(0.1); expect(s.bomb.by).toBe(mate); expect(p.bomb('taken').at(-1)).toMatchObject({ who: mate });
  });
  it('can be put down for others, and does not jump back into the same hands', () => {
    const p = new Pilot().go(), { m, s } = p; p.put(m.me, v3(-350, -1300, 0)).wait(0.3).tick(B.DROP).wait(0.3); expect(s.bomb.by).toBeNull(); expect(dist(s.bomb.p, m.player.pos)).toBeLessThan(110); const at = { ...s.bomb.p }, mate = p.side(1).find((f) => f !== m.me)!; p.put(mate, at).wait(0.1); expect(s.bomb.by).toBe(mate); p.fell(mate).tick(); p.put(m.me, v3(at.x, at.y, at.z)).wait(1.6); expect(s.bomb.by).toBe(m.me);
  });
  it('does not get lost where nobody can go', () => { const p = new Pilot().go().wait(0.5), { m, s } = p, at = { ...m.player.pos }; p.put(m.me, v3(at.x, at.y, m.map.bounds.z0 + 4)); p.wait(0.6); expect(m.dead).toBeGreaterThan(0); expect(s.bomb.by).toBeNull(); expect(dist(s.bomb.p, at)).toBeLessThan(30); });
  it('is not left with somebody who goes away', () => { const p = new Pilot().go(), mate = p.side(1).find((f) => f !== p.m.me)!; p.s.bomb.by = mate; p.m.drop(mate); p.tick(); expect(p.s.bomb.by).toBeNull(); });
});

describe('a match with the bomb', () => {
  it('leaves the fallen out until the next round, in which everybody stands at home again, and the table goes on', () => {
    const p = new Pilot().go(), { m, s } = p, foe = p.side(2)[0]!; m.hurt(foe, 500, m.me, 'head', inHand(m.arms).w, v3(1, 0, 0)); p.wait(8); expect(foe.dead).toBeGreaterThan(0); expect(m.me.kills).toBe(1); m.me.hp = 40; p.wait(9); expect(m.hp, 'no healing').toBe(40); p.fell(...p.side(2)).tick(0, 2); expect(m.sides).toEqual([1, 0]); expect(s.left).toBeCloseTo(BOMB.shown, 1); p.log.length = 0;
    p.wait(BOMB.shown + 0.1); expect(s.stage).toBe('ready'); expect(s.round).toBe(2); expect(alive(m.all)).toBe(6); expect(m.hp).toBe(100); expect(m.me.kills).toBe(1); expect(foe.deaths).toBe(1); expect(p.of('restart')).toHaveLength(1); expect(p.of('spawn')).toHaveLength(1); expect(p.of('revive')).toHaveLength(5); for (const f of m.all) expect(m.map.spawns.some((q) => dist(q.pos, f.player.pos) < 3)).toBe(true); expect(s.bomb).toMatchObject({ by: m.me, set: false, site: null });
  });
  it('lets people move and hit each other after a round is decided, but that changes nothing', () => { const p = new Pilot().go().wait(BOMB.round); expect(p.s.stage).toBe('over'); const was = { ...p.m.player.pos }; p.wait(1, B.FWD); expect(dist(p.m.player.pos, was)).toBeGreaterThan(60); p.fell(...p.side(2)); p.wait(1); expect(p.m.sides).toEqual([0, 1]); });
  it('changes sides once, and everybody takes along what they have won', () => {
    const p = new Pilot({ goal: 3 }), { m, s } = p, mine = p.side(1), theirs = p.side(2); p.go().fell(...theirs).wait(BOMB.shown + 0.2); expect(m.sides).toEqual([1, 0]); p.go().fell(...mine).tick(0, 2); expect(m.sides).toEqual([1, 1]); p.wait(BOMB.shown + BOMB.half + 0.2); expect(s.round).toBe(3); expect(m.me.team).toBe(2); expect(m.me.look).toBe('def'); for (const f of mine) expect(f.team).toBe(2); for (const f of theirs) expect(f.team).toBe(1); expect(theirs).toContain(s.bomb.by);
    p.go().fell(...mine).wait(BOMB.shown + 0.2); expect(m.sides, 'the others are the first side now').toEqual([2, 1]); expect(m.me.team, 'only once').toBe(2); expect(s.round).toBe(4); expect(m.phase).toBe('play');
    p.go().fell(...mine).tick(0, 2); expect(m.sides).toEqual([3, 1]); expect(m.phase).toBe('end'); expect(m.winner).toBe(1); expect(p.of('round').at(-1)).toMatchObject({ phase: 'end' });
    m.me.kills = 4; p.wait(BOMB.result + 0.2); expect(m.phase).toBe('play'); expect(m.sides).toEqual([0, 0]); expect(m.me.kills).toBe(0); expect(s.round).toBe(1); expect(s.stage).toBe('ready');
  });
  it('tells what money is paid for', () => {
    const p = new Pilot({ bots: 9 }).go(), of = (f: Fighter): [string, number][] => p.of('paid').filter((e) => e.who === f).map((e) => [e.why, e.sum]), [, a] = p.side(ATTACK) as [Fighter, Fighter], [d, rich] = p.side(DEFEND) as [Fighter, Fighter]; rich.money = MONEY.most - 100; p.fell(a); p.s.left = 0.01; p.wait(0.1); expect(p.s).toMatchObject({ stage: 'over', cause: 'time' });
    expect(of(p.m.me), 'they had it in their hands').toEqual([['late', 0]]); expect(of(a)).toEqual([['loss', consolation(1)]]); expect(of(d)).toEqual([['win', MONEY.winRound], ['guard', MONEY.guard]]); expect(of(rich), 'only as much as they can carry').toEqual([['win', 100]]);
  });
  it('is not decided by falls', () => { const p = new Pilot({ goal: 2 }).go(), { m } = p, foe = p.side(2)[0]!; m.me.kills = 9; m.hurt(foe, 500, m.me, 'head', inHand(m.arms).w, v3(1, 0, 0)); p.tick(0, 3); expect(m.phase).toBe('play'); expect(m.sides).toEqual([0, 0]); });
  it('is something that other modes know nothing of', () => { const p = new Pilot({ mode: 'teams' }); expect(p.m.siege).toBeNull(); p.wait(1, B.USE); expect(p.of('bomb')).toHaveLength(0); expect(p.of('siege')).toHaveLength(0); });
});
