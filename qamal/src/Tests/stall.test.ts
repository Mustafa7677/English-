import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import { ATTACK, DEFEND, turn } from '../Game/siege.ts';
import { Digits, stallOf, tap, type Stall, type Tile } from '../UI/stallMath.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

/** The player before the first round, with so much money, on this side. */
const at = (money: number = MONEY.start, team: 1 | 2 = 1): { p: Pilot; look: () => Stall; tile: (id: string) => Tile } => { const p = new Pilot({ bots: 9 }); if (team === 2) { turn(p.m.me); p.m.renew(true); } p.m.me.money = money; const look = (): Stall => stallOf(p.m, p.m.me)!; return { p, look, tile: (id) => look().columns.flatMap((c) => c.tiles).find((t) => t.id === id)! }; };

describe('the stall on the screen', () => {
  it('has five columns with what the own side may buy, each thing with its price and a key', () => {
    const a = at().look(); expect(a.columns.map((c) => c.id)).toEqual(['gear', 'pistols', 'mid', 'rifles', 'grenades']); const ids = a.columns.flatMap((c) => c.tiles.map((t) => t.id)); expect(ids).toContain('qasqyr'); expect(ids).not.toContain('sunqar'); expect(ids).not.toContain('tools'); expect(at(800, 2).look().columns.flatMap((c) => c.tiles.map((t) => t.id))).toContain('tools');
    for (const c of a.columns) { expect(c.tiles.length).toBeLessThanOrEqual(4); expect(c.tiles.map((t) => t.key)).toEqual(c.tiles.map((_, i) => i + 1)); } expect(a.columns[3]!.tiles.find((t) => t.id === 'qasqyr')!.price).toBe(weapon('qasqyr').price); expect(a.money).toBe(800);
  });
  it('says what one can pay for, what one has, and gives back what has just been bought', () => {
    const { p, tile } = at(4000); expect(tile('qasqyr')).toMatchObject({ why: null, back: false, many: 0 }); expect(tap(tile('qasqyr'))).toBe('buy'); expect(tile('naizagai').why).toBe('money'); expect(tap(tile('naizagai'))).toBeNull(); expect(tile('tulki')).toMatchObject({ why: 'have', many: 1 }); expect(tap(tile('tulki')), 'the pistol with which one begins is not for sale').toBeNull();
    expect(p.m.buy(p.m.me, 'qasqyr')).toBe(true); expect(tile('qasqyr')).toMatchObject({ why: 'have', back: true, many: 1 }); expect(tap(tile('qasqyr'))).toBe('back'); expect(p.m.sell(p.m.me, 'qasqyr')).toBe(true); expect(tap(tile('qasqyr'))).toBe('buy');
  });
  it('sells a second flash before it takes the first one back', () => { const { p, tile } = at(4000); p.m.buy(p.m.me, 'flash'); expect(tile('flash')).toMatchObject({ why: null, back: true, many: 1 }); expect(tap(tile('flash'))).toBe('buy'); p.m.buy(p.m.me, 'flash'); expect(tile('flash').many).toBe(2); expect(tap(tile('flash'))).toBe('back'); });
  it('knows a helmet comes with a vest and costs less for whoever has one', () => { const { p, tile } = at(4000); expect(tile('helmet').price).toBe(MONEY.vest + MONEY.helmet); p.m.buy(p.m.me, 'vest'); expect(tile('helmet').price).toBe(MONEY.helmet); expect(tile('vest').many).toBe(1); });
  it('tells how long it stays open, and closes away from home', () => { const { p, look } = at(); expect(look().open).toBe(true); expect(look().left).toBeCloseTo(BOMB.ready + MONEY.open, 0); p.go(); expect(look().open).toBe(true); expect(look().left).toBeLessThan(MONEY.open); p.put(p.m.me, p.at('A')).tick(); expect(look().open).toBe(false); });
  it('tells no time as long as its clock stands and waits for friends', () => { const p = new Pilot({ bots: 9, warm: true }), left = (): number | null => stallOf(p.m, p.m.me)!.left; expect(left()).toBeCloseTo(BOMB.alone, 1); Object.defineProperty(p.m, 'awaits', { value: true }); expect(left()).toBeNull(); p.m.me.ready = true; expect(left(), 'whoever is there wants to begin').toBeCloseTo(BOMB.alone, 1); });
  it('offers everything at once that suits the plan of the side', () => {
    const { p, look } = at(800); expect(look().plan).toBe('pistol'); const k = look().kit; expect(k.list.length).toBeGreaterThan(0); expect(k.cost).toBeGreaterThan(0); expect(k.cost).toBeLessThanOrEqual(800); for (const id of k.list) expect(p.m.buy(p.m.me, id), id).toBe(true); expect(p.m.me.money).toBe(800 - k.cost); expect(look().kit.list, 'nothing is left to be bought').toEqual([]);
    const q = at(800, 2); q.p.m.renew(); for (const f of q.p.m.all) f.money = 9000; q.p.s.round = 4; const r = q.look(); expect(r.plan).toBe('full'); expect(r.kit.list).toContain('sunqar'); expect(r.kit.list).toContain('helmet');
  });
  it('is there only in the mode with the bomb', () => { const p = new Pilot({ mode: 'free' }); expect(stallOf(p.m, p.m.me)).toBeNull(); });
  it('a side has the same plan on the screen as its bots', () => { const p = new Pilot({ bots: 9 }), a = stallOf(p.m, p.m.me)!; expect(p.s.plans[ATTACK - 1]).toBe(a.plan); p.m.asleep = false; p.wait(2); expect(p.s.plans[DEFEND - 1]).toBe('pistol'); });
});

describe('digits at the stall', () => {
  it('first the column, then the thing in it', () => { const d = new Digits(), a = at().look(); expect(d.press('Digit4', a)).toBeNull(); expect(d.column).toBe(4); expect(d.press('Digit2', a)).toBe(a.columns[3]!.tiles[1]!.id); expect(d.column, 'the column stays open for another thing').toBe(4); });
  it('goes back by one step, and does nothing for a digit that is not there', () => { const d = new Digits(), a = at().look(); d.press('Digit5', a); expect(d.back()).toBe(true); expect(d.column).toBe(0); expect(d.back()).toBe(false); expect(d.press('Digit9', a)).toBeNull(); expect(d.column).toBe(0); d.press('Digit1', a); expect(d.press('Digit4', a)).toBeNull(); expect(d.column).toBe(1); expect(d.press('KeyW', a)).toBeNull(); expect(d.press('Numpad1', a)).toBe('vest'); });
});
