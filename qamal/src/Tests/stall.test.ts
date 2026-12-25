import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import { consolation } from '../Game/economy.ts';
import { exchange, storeFor, USUAL } from '../Game/shop.ts';
import { ATTACK, DEFEND, turn } from '../Game/siege.ts';
import { TERMS } from '../Game/terms.ts';
import { Digits, matesOf, needy, stallOf, tap, wordsOf, type Stall, type Tile } from '../UI/stallMath.ts';
import { carried, insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

/** The player before the first round, with so much money, on this side. */
const at = (money: number = MONEY.start, team: 1 | 2 = 1): { p: Pilot; look: () => Stall; tile: (id: string) => Tile } => { const p = new Pilot({ bots: 9 }); if (team === 2) { turn(p.m.me); p.m.renew(true); } p.m.me.money = money; const look = (): Stall => stallOf(p.m, p.m.me)!; return { p, look, tile: (id) => look().columns.flatMap((c) => c.tiles).find((t) => t.id === id)! }; };

describe('the stall on the screen', () => {
  it('has five columns with what the own side may buy, each thing with its price and a key', () => {
    const a = at().look(); expect(a.columns.map((c) => c.id)).toEqual(['gear', 'pistols', 'mid', 'rifles', 'grenades']); const ids = a.columns.flatMap((c) => c.tiles.map((t) => t.id)); expect(ids).toContain('qasqyr'); expect(ids).not.toContain('sunqar'); expect(ids).not.toContain('tools'); expect(at(800, 2).look().columns.flatMap((c) => c.tiles.map((t) => t.id))).toContain('tools');
    for (const c of a.columns) { expect(c.tiles.length).toBeLessThanOrEqual(5); expect(c.tiles.map((t) => t.key)).toEqual(c.tiles.map((_, i) => i + 1)); } expect(a.columns[3]!.tiles.find((t) => t.id === 'qasqyr')!.price).toBe(weapon('qasqyr').price); expect(a.money).toBe(800);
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
  it('has only what the player wants to have in it, and the kit keeps to that, too', () => {
    const { p } = at(16000), l = exchange(USUAL, ATTACK, 'rifles', 'qasqyr', storeFor(ATTACK).find((s) => s.id === 'rifles')!.wares[0]!), s = stallOf(p.m, p.m.me, l)!, ids = s.columns.flatMap((c) => c.tiles.map((t) => t.id)); expect(ids).not.toContain('qasqyr'); p.s.plans[0] = 'full'; const { list } = stallOf(p.m, p.m.me, l)!.kit; expect(list.length).toBeGreaterThan(2); for (const id of list) expect(ids, id).toContain(id);
  });
  it('tells how fast one runs with a gun in the hands', () => { const { tile } = at(16000); expect(tile('naizagai').speed).toBe(weapon('naizagai').speed); expect(tile('naizagai').speed!).toBeLessThan(tile('ara').speed!); for (const id of ['vest', 'flash']) expect(tile(id).speed, id).toBeNull(); });
  it('tells what a fall is worth with a gun', () => { const { tile } = at(16000); for (const [id, n] of [['qasqyr', 300], ['ara', 600], ['kirpi', 900], ['naizagai', 100]] as const) expect(tile(id).reward, id).toBe(n); for (const id of ['vest', 'flash', 'he']) expect(tile(id).reward, id).toBeNull(); });
  it('knows how much one may keep in another kind of match', () => { for (const kind of ['light', 'pairs'] as const) { const { most } = TERMS[kind], p = new Pilot({ kind, bots: 3, goal: 8 }); p.m.me.money = most - 100; expect(stallOf(p.m, p.m.me)!.next, kind).toBe(most); } });
  it('tells what one has at least in the next round, even if this one is lost', () => {
    const { p, look } = at(800); expect(look().next).toBe(800 + consolation(p.s.losses[0])); p.m.buy(p.m.me, 'vest'); expect(look().next).toBe(150 + consolation(p.s.losses[0])); p.m.me.money = 15500; expect(look().next, 'more cannot be kept').toBe(MONEY.most); p.s.wins = [p.s.target - 1, 0]; expect(look().next, 'there is no next round to save for').toBeNull(); const q = new Pilot({ bots: 9, warm: true }); expect(stallOf(q.m, q.m.me)!.next, 'nothing counts before the match').toBeNull();
  });
  it('offers the same as in the last round in which something was bought', () => {
    const { p, look } = at(800), { m } = p; expect(look().again).toEqual({ list: [], cost: 0 }); for (const id of ['vest', 'jasyn']) { m.me.money = 2000; expect(m.buy(m.me, id), id).toBe(true); } expect(look().again.list, 'not yet').toEqual([]); p.go().fell(...p.side(DEFEND)).wait(BOMB.shown + 0.2); expect(p.s.stage).toBe('ready'); m.me.money = 5000; m.me.armor = 0; expect(look().again).toEqual({ list: ['vest'], cost: 650 }); // the other one is still there
    p.go().fell(...p.side(DEFEND)).wait(BOMB.shown + 0.2); m.me.armor = 0; expect(look().again.list, 'a round in which nothing was bought does not count').toEqual(['vest']); m.restart(); expect(look().again.list, 'nor does another match').toEqual([]);
  });
  it('offers guns for a mate as well, whom one can see and whose purse one knows', () => {
    const { p } = at(9000), { m } = p, me = m.me, l = matesOf(m, me); expect(l).toHaveLength(4); for (const o of l) { expect(o.team).toBe(me.team); expect(o).not.toBe(me); } l[1]!.dead = 1; expect(matesOf(m, me)).toEqual(l.filter((_, i) => i !== 1)); l[1]!.dead = 0;
    const o = l[2]!, v = stallOf(m, me, USUAL, o)!, of = (id: string): Tile => v.columns.flatMap((c) => c.tiles).find((t) => t.id === id)!; expect(of('qasqyr')).toMatchObject({ why: null, back: false, many: 0 }); expect(tap(of('qasqyr'))).toBe('buy'); expect(of('flash').why, 'only guns can be thrown over').toBe('own'); expect(of('vest').why).toBe('own'); expect(of('jasyn').why).toBe('own'); expect(of('tulki').many, 'what the mate has').toBe(1); expect(v.money, 'who pays').toBe(9000);
    const had = me.money; expect(m.gift(me, o, 'qasqyr')).toBe(true); expect(me.money).toBe(had - weapon('qasqyr').price); p.wait(1); expect(stallOf(m, me, USUAL, o)!.columns[3]!.tiles.find((t) => t.id === 'qasqyr')!.many, 'it lies at their feet, and they take it').toBe(1); me.money = 500; expect(stallOf(m, me, USUAL, o)!.columns[3]!.tiles.every((t) => t.why === 'money')).toBe(true);
  });
  it('means the mate at whom the player looks, or the poorest one without a gun', () => {
    const { p } = at(9000), { m } = p, me = m.me, l = matesOf(m, me); l.forEach((o, i) => { o.money = 3000 - i * 500; const a = (i * 80 * Math.PI) / 180; Object.assign(o.player.pos, { x: me.player.pos.x + Math.cos(a) * 200, y: me.player.pos.y + Math.sin(a) * 200, z: me.player.pos.z }); }); me.yaw = -60; expect(needy(m, me)).toBe(l[3]); insert(l[3]!.arms, carried(weapon('tarlan')), true); expect(needy(m, me), 'that one has a gun').toBe(l[2]);
    me.yaw = 82; expect(needy(m, me)).toBe(l[1]); me.yaw = -4; expect(needy(m, me)).toBe(l[0]); for (const o of l) o.dead = 1; expect(needy(m, me)).toBeNull();
  });
  it('is there only in the mode with the bomb', () => { const p = new Pilot({ mode: 'free' }); expect(stallOf(p.m, p.m.me)).toBeNull(); });
  it('a side has the same plan on the screen as its bots', () => { const p = new Pilot({ bots: 9 }), a = stallOf(p.m, p.m.me)!; expect(p.s.plans[ATTACK - 1]).toBe(a.plan); p.m.asleep = false; p.wait(2); expect(p.s.plans[DEFEND - 1]).toBe('pistol'); });
});

describe('the name in a narrow tile', () => {
  it('can go without the bore, and is never cut in the middle', () => { expect(['QARLYGASH-9', 'SHEGIRTKE-50', 'AIBALTA .50', 'QASQYR-762', 'JEBE', 'Жалын', 'Өшіру құралы'].map(wordsOf)).toEqual([['QARLYGASH', '-9'], ['SHEGIRTKE', '-50'], ['AIBALTA', ' .50'], ['QASQYR', '-762'], ['JEBE', ''], ['Жалын', ''], ['Өшіру құралы', '']]); });
});
describe('digits at the stall', () => {
  it('first the column, then the thing in it', () => { const d = new Digits(), a = at().look(); expect(d.press('Digit4', a)).toBeNull(); expect(d.column).toBe(4); expect(d.press('Digit2', a)).toBe(a.columns[3]!.tiles[1]!.id); expect(d.column, 'the column stays open for another thing').toBe(4); });
  it('goes back by one step, and does nothing for a digit that is not there', () => { const d = new Digits(), a = at().look(); d.press('Digit5', a); expect(d.back()).toBe(true); expect(d.column).toBe(0); expect(d.back()).toBe(false); expect(d.press('Digit9', a)).toBeNull(); expect(d.column).toBe(0); d.press('Digit1', a); expect(d.press('Digit5', a)).toBeNull(); expect(d.column).toBe(1); expect(d.press('KeyW', a)).toBeNull(); expect(d.press('Numpad1', a)).toBe('vest'); });
});
