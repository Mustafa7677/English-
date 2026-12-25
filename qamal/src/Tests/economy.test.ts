import { describe, expect, it } from 'vitest';
import { absorb } from '../Game/armor.ts';
import { consolation, MONEY, needOf, planOf, rowAfter, sharesOf, wage, type Means, type Outlook, type Reason } from '../Game/economy.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { weapon } from '../Weapons/defs.ts';

describe('the pay for a round', () => {
  const pay = (side: number, o: Partial<Parameters<typeof wage>[0]> = {}): number => wage({ side, winner: ATTACK, cause: 'fallen', planted: false, losses: 1, alive: false, ...o });
  it('is more for a round that the bomb has decided', () => { expect(pay(ATTACK)).toBe(3250); expect(pay(DEFEND, { winner: DEFEND, cause: 'time' })).toBe(3250); expect(pay(ATTACK, { cause: 'blown', planted: true })).toBe(3500); expect(pay(DEFEND, { winner: DEFEND, cause: 'defused', planted: true })).toBe(3500); });
  it('grows with every round that is lost in a row, up to a limit', () => { expect([0, 1, 2, 3, 4, 5, 9].map(consolation)).toEqual([1400, 1900, 2400, 2900, 3400, 3400, 3400]); expect(pay(DEFEND, { losses: 3 })).toBe(2900); });
  it('falls back by one step only when a round is won', () => { expect(rowAfter(1, false)).toBe(2); expect(rowAfter(4, false)).toBe(4); expect(rowAfter(4, true)).toBe(3); expect(rowAfter(0, true)).toBe(0); });
  it('comforts attackers who have planted the bomb and lost all the same', () => { expect(pay(ATTACK, { winner: DEFEND, cause: 'defused', planted: true, losses: 2 })).toBe(2400 + 800); expect(pay(ATTACK, { winner: DEFEND, planted: false, losses: 2 })).toBe(2400); expect(pay(DEFEND, { winner: ATTACK, cause: 'blown', planted: true, losses: 2 }), 'not the defenders').toBe(2400); });
  it('is a little more for defenders for every attacker who has fallen, whoever has won', () => { expect(pay(DEFEND, { falls: 3 })).toBe(1900 + 150); expect(pay(DEFEND, { winner: DEFEND, falls: 5 })).toBe(3250 + 250); expect(pay(ATTACK, { falls: 5 })).toBe(3250); });
  it('can be taken apart again by a page that has only been told the sum', () => {
    for (const side of [ATTACK, DEFEND]) for (const winner of [ATTACK, DEFEND]) for (const cause of ['fallen', 'time', 'blown', 'defused'] as const) for (const planted of [false, true]) for (const losses of [0, 1, 2, 3, 4]) for (const falls of [0, 1, 2, 3, 4, 5]) {
      const sum = wage({ side, winner, cause, planted, losses, alive: false, falls }), won = side === winner, l = sharesOf(side, winner, cause, sum), of = (why: Reason): number => l.filter((x) => x.why === why).reduce((n, x) => n + x.sum, 0);
      expect({ win: of('win'), loss: of('loss'), laid: of('laid'), guard: of('guard'), all: l.reduce((n, x) => n + x.sum, 0) }, `${side} ${winner} ${cause} ${planted} ${losses} ${falls}`).toEqual({ win: won ? (cause === 'blown' || cause === 'defused' ? MONEY.winBomb : MONEY.winRound) : 0, loss: won ? 0 : consolation(losses), laid: !won && side === ATTACK && planted ? MONEY.planted : 0, guard: side === DEFEND ? falls * MONEY.guard : 0, all: sum }); expect(l.every((x) => x.sum > 0)).toBe(true);
    }
  });
  it('is nothing for attackers who have hidden until the time was up', () => { expect(pay(ATTACK, { winner: DEFEND, cause: 'time', alive: true })).toBe(0); expect(pay(ATTACK, { winner: DEFEND, cause: 'time', alive: false })).toBe(1900); expect(pay(DEFEND, { winner: ATTACK, cause: 'blown', planted: true, alive: true }), 'defenders may save their weapons').toBe(1900); });
});

describe('what a side does with its money', () => {
  const five = (money: number, o: Partial<Means> = {}): Means[] => Array.from({ length: 5 }, () => ({ money, gun: false, vest: false, ...o })), plan = (money: number, o: Partial<Outlook> = {}): string => planOf({ side: ATTACK, means: five(money), losses: 1, first: false, last: false, daring: 0, ...o });
  it('begins each half with pistols', () => { expect(plan(MONEY.start, { first: true })).toBe('pistol'); });
  it('buys everything when nearly everybody can', () => { expect(needOf(ATTACK)).toBe(weapon('qasqyr').price + 1000); expect(needOf(DEFEND)).toBe(weapon('sunqar').price + 1000); expect(plan(needOf(ATTACK))).toBe('full'); expect(plan(needOf(ATTACK) - 50)).not.toBe('full'); const mixed = [...five(4000).slice(0, 4), ...five(900).slice(0, 1)]; expect(plan(0, { means: mixed }), 'one is too poor').toBe('full'); expect(plan(0, { means: [...mixed.slice(1), ...five(900).slice(0, 1)] }), 'two are too poor').not.toBe('full'); });
  it('counts what people still have', () => { expect(plan(0, { means: five(300, { gun: true, vest: true }) })).toBe('full'); expect(plan(0, { means: five(1000, { gun: true }) })).toBe('full'); expect(plan(0, { means: five(800, { gun: true }) })).not.toBe('full'); });
  it('saves when that is enough for everything in the next round', () => { expect(plan(2000)).toBe('eco'); expect(plan(1300, { losses: 3 })).toBe('eco'); });
  it('spends what there is when nothing can be saved for: the last round of a half, or one that would lose the match', () => { expect(plan(2000, { last: true })).toBe('last'); expect(plan(5000, { last: true }), 'but whoever has enough simply buys everything').toBe('full'); });
  it('tries its luck with less, if it dares to', () => { expect(plan(2000, { daring: 0.95 })).toBe('force'); expect(plan(3300, { daring: 0.5 }), 'nearly enough').toBe('force'); expect(plan(3300, { daring: 0 })).toBe('eco'); expect(plan(600, { daring: 1 }), 'there is nothing to try it with').toBe('eco'); });
  it('has no answer for nobody', () => { expect(planOf({ side: ATTACK, means: [], losses: 1, first: false, last: false, daring: 0 })).toBe('eco'); });
});

describe('armor', () => {
  const rifle = weapon('qasqyr'), bare = { armor: 0, helmet: false }, vest = { armor: 100, helmet: false }, both = { armor: 100, helmet: true };
  it('lets through only the share that the weapon is made for, and wears off meanwhile', () => { expect(absorb(bare, 36, 'chest', rifle)).toEqual({ health: 36, armor: 0 }); const a = absorb(vest, 36, 'chest', rifle); expect(a.health).toBe(Math.round(36 * rifle.armor)); expect(a.armor).toBe(Math.round((36 * (1 - rifle.armor)) / 2)); expect(absorb(vest, 100, 'stomach', weapon('torgai')).health).toBe(51); });
  it('covers chest, stomach and arms, the head only with a helmet, and never the legs', () => { for (const g of ['chest', 'stomach', 'arm'] as const) expect(absorb(vest, 40, g, rifle).health, g).toBeLessThan(40); expect(absorb(both, 40, 'leg', rifle)).toEqual({ health: 40, armor: 0 }); expect(absorb(vest, 144, 'head', rifle)).toEqual({ health: 144, armor: 0 }); expect(absorb(both, 144, 'head', rifle).health).toBe(Math.round(144 * rifle.armor)); });
  it('that is nearly used up holds back only little', () => { const a = absorb({ armor: 4, helmet: true }, 100, 'chest', weapon('torgai')); expect(a).toEqual({ health: 92, armor: 4 }); expect(absorb({ armor: 0, helmet: true }, 100, 'head', rifle), 'a helmet needs the vest').toEqual({ health: 100, armor: 0 }); });
  it('does not help against a fall, nor against fire', () => { expect(absorb(both, 30, 'chest', null)).toEqual({ health: 30, armor: 0 }); expect(absorb(both, 8, 'chest', weapon('molotov'))).toEqual({ health: 8, armor: 0 }); });
  it('makes the difference between one hit in the head and two', () => { const head = (id: string, s: typeof both): number => absorb(s, weapon(id).damage * weapon(id).headMul, 'head', weapon(id)).health; expect(head('qasqyr', both)).toBeGreaterThanOrEqual(100); expect(head('sunqar', both)).toBeLessThan(100); expect(head('sunqar', vest)).toBeGreaterThanOrEqual(100); expect(head('torgai', both)).toBeLessThan(100); expect(head('torgai', bare)).toBeGreaterThanOrEqual(100); expect(head('naizagai', both)).toBeGreaterThanOrEqual(100); });
});
