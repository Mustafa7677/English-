import { describe, expect, it } from 'vitest';
import { BOMB, DT, MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { loneSite, TERMS } from '../Game/terms.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { weapon } from '../Weapons/defs.ts';
import { v3 } from '../Physics/vec.ts';
import { Pilot } from './pilot.ts';

const { light, pairs } = TERMS, ids = (f: Fighter): string[] => f.arms.items.map((x) => x.w.id), LIGHT = { kind: 'light', bots: light.seats - 1, goal: light.goal } as const, PAIRS = { kind: 'pairs', bots: pairs.seats - 1, goal: pairs.goal } as const;
/** Waits until everybody may move, whatever the kind of the match says about it. */
const go = (p: Pilot): Pilot => { for (let i = 0; i < 20 / DT && p.s.stage !== 'hunt'; i++) p.tick(); expect(p.s.stage).toBe('hunt'); return p.wait(0.1); };
/** One side falls, and the next round begins. */
const round = (p: Pilot, loser: number): Pilot => { go(p).fell(...p.side(loser)).tick(0, 2); if (p.m.phase === 'end') return p; p.wait(BOMB.shown + 0.1); return p.s.stage === 'half' ? p.wait(BOMB.half + 0.1) : p; };
const play = (p: Pilot, ...losers: [number, number][]): Pilot => { for (const [n, l] of losers) for (let i = 0; i < n; i++) round(p, l); return p; };

describe('a light match with the bomb', () => {
  it('gives everybody a vest, a helmet and tools in every round, and some more money', () => {
    const p = new Pilot(LIGHT), { m } = p; expect(m.all).toHaveLength(10); for (const f of m.all) expect([f.money, f.armor, f.helmet, f.tools], f.name).toEqual([1000, 100, true, f.team === DEFEND]);
    go(p); m.me.armor = 12; m.me.helmet = false; round(p, DEFEND); for (const f of m.all) expect([f.armor, f.helmet, f.tools], f.name).toEqual([100, true, f.team === DEFEND]);
  });
  it('is on its way after five seconds, and the stall stays open for forty-five more', () => {
    const p = new Pilot(LIGHT), { m, s } = p; expect(s.left).toBeCloseTo(5, 1); expect(s.trade).toBeCloseTo(50, 1); go(p); expect(s.left).toBeCloseTo(BOMB.round, 0); p.wait(40); expect(s.sells(m.me)).toBe(true); m.me.money = 9000; expect(m.buy(m.me, 'qasqyr')).toBe(true); p.wait(5.2); expect(s.sells(m.me)).toBe(false);
  });
  it('lets nobody have more than ten thousand', () => { const p = new Pilot(LIGHT), { m } = p; m.me.money = 9500; round(p, DEFEND); expect(m.me.money).toBe(10000); m.buy(m.me, 'smoke'); m.me.money = 9990; m.sell(m.me, 'smoke'); expect(m.me.money).toBe(10000); go(p); const o = p.side(DEFEND)[0]!; o.safe = 0; m.hurt(o, 500, m.me, 'chest', weapon('qasqyr'), v3(1, 0, 0)); expect(m.me.money).toBe(10000); });
  it('changes sides after seven rounds, and the fifteenth decides', () => {
    const p = new Pilot(LIGHT), { m, s } = p; play(p, [7, DEFEND]); expect([s.round, m.me.team, ...m.sides]).toEqual([8, DEFEND, 0, 7]); for (const f of m.all) expect(f.money).toBe(1000); play(p, [7, DEFEND]); expect([s.round, m.me.team, ...m.sides], 'the same people stay where they are').toEqual([15, DEFEND, 7, 7]); expect(s.target).toBe(8); expect(s.final).toBe(true); round(p, ATTACK); expect(m.sides).toEqual([7, 8]); expect(m.phase).toBe('end'); expect(m.winner).toBe(DEFEND);
  }, 30000);
});

describe('two against two', () => {
  it('have only one site, in each town the same', () => {
    for (const town of ['tortbaq', 'sarai']) { const p = new Pilot(PAIRS, 3, town), { m, s } = p, one = loneSite(town), other = one === 'A' ? 'B' : 'A'; expect([p.side(ATTACK).length, p.side(DEFEND).length]).toEqual([2, 2]); go(p); s.bomb.by = m.me; expect(s.sites.map((x) => x.id)).toEqual([one]); p.put(m.me, p.at(other)).wait(0.2); expect(s.siteAt(m.player.pos)).toBeNull(); expect(s.may(m.me)).toBeNull(); p.put(m.me, p.at(one)).wait(0.2); expect(s.may(m.me)).toBe('plant'); p.wait(BOMB.plant + 0.1, B.USE).tick(); expect(s.stage).toBe('ticking'); expect(s.bomb.site).toBe(one); }
    expect(loadMap('tortbaq').sites).toHaveLength(2);
  });
  it('have ten seconds before a round, ninety to plant the bomb, and not more than eight thousand', () => { const p = new Pilot(PAIRS), { m, s } = p; expect(s.left).toBeCloseTo(10, 1); m.me.money = 7000; for (const f of m.all) expect(f.armor).toBe(0); go(p); expect(s.left).toBeCloseTo(90, 0); p.fell(...p.side(DEFEND)).tick(0, 2); expect(m.me.money).toBe(8000); });
  it('play to nine, and after eight each to ten: once more on each side, then a last round', () => {
    const p = new Pilot(PAIRS), { m, s } = p; play(p, [8, DEFEND]); expect([s.round, m.me.team, ...m.sides]).toEqual([9, DEFEND, 0, 8]); play(p, [8, DEFEND]); expect([s.round, m.me.team, ...m.sides]).toEqual([17, DEFEND, 8, 8]); expect(s.target).toBe(10); for (const f of m.all) expect(f.money).toBe(pairs.last);
    round(p, DEFEND); expect([s.round, m.me.team, ...m.sides], 'they change once more').toEqual([18, ATTACK, 8, 9]); for (const f of m.all) expect(f.money).toBe(pairs.last); expect(m.phase).toBe('play'); round(p, DEFEND); expect([s.round, m.me.team, ...m.sides]).toEqual([19, ATTACK, 9, 9]); expect(s.final).toBe(true); round(p, ATTACK); expect(m.sides).toEqual([9, 10]); expect([m.phase, m.winner]).toEqual(['end', DEFEND]);
  }, 30000);
  it('are over sooner when one side wins nine', () => { const p = new Pilot(PAIRS), { m } = p; play(p, [8, DEFEND], [1, ATTACK]); expect(m.sides).toEqual([0, 9]); expect(m.phase).toBe('end'); }, 30000);
  it('begin with the money of the usual match', () => { const p = new Pilot(PAIRS); for (const f of p.m.all) { expect(f.money).toBe(MONEY.start); expect(ids(f)).toEqual([f.team === ATTACK ? 'tulki' : 'torgai', 'qanjar']); } });
});
