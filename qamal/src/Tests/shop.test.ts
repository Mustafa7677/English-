import { describe, expect, it } from 'vitest';
import { DT, MONEY } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { newFighter, type Fighter } from '../Game/fighter.ts';
import { basket, buy, pocketsOf, priceOf, refuse, sell, sellable, SHELVES, startKit, waresFor } from '../Game/shop.ts';
import { ATTACK, DEFEND, lookOf } from '../Game/siege.ts';
import { carried, inHand, insert, newArms, remove, stepArms, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';

const who = (team = ATTACK, money: number = MONEY.start): Fighter => Object.assign(newFighter({ id: 1, name: 'А', team, look: lookOf(team), kind: 'bot' }, startKit(team)), { money });
const ids = (a: ArmsState): string[] => a.items.map((x) => x.w.id), count = (f: Fighter, id: string): number => f.arms.items.find((x) => x.w.id === id)?.mag ?? 0;
const idle = (a: ArmsState, sec: number): ArmsEvent[] => { const out: ArmsEvent[] = []; for (let t = 0; t < sec; t += DT) stepArms(a, { buttons: 0, pressed: 0, select: null, yaw: 0, pitch: 0, stance: { speed: 0, maxSpeed: 250, grounded: true, ladder: false, duck: 0, sinceLand: 9, landSpeed: 0 }, rng: new Rng(1), infinite: false, emit: (e) => out.push(e) }); return out; };

describe('what somebody carries', () => {
  it('keeps its order: guns, the blade, grenades; what is in the hands stays there', () => {
    const a = newArms(['tulki', 'qanjar'].map(weapon)); idle(a, 1); expect(inHand(a).w.id).toBe('tulki'); insert(a, carried(weapon('smoke'))); insert(a, carried(weapon('qasqyr'))); insert(a, carried(weapon('he'))); expect(ids(a)).toEqual(['qasqyr', 'tulki', 'qanjar', 'he', 'smoke']); expect(inHand(a).w.id).toBe('tulki'); expect(a.phase).toBe('ready'); expect(a.items[a.previous]!.w.id, 'and so does what was there before').toBe('qanjar');
    insert(a, { w: weapon('jebe'), mag: 3, reserve: 7 }, true); expect(ids(a), 'another gun of the same place is replaced').toEqual(['jebe', 'tulki', 'qanjar', 'he', 'smoke']); expect(inHand(a)).toMatchObject({ mag: 3, reserve: 7 }); expect(idle(a, 0.1).some((e) => e.type === 'draw' && e.w.id === 'jebe')).toBe(true); expect(a.items[a.previous]!.w.id).toBe('tulki');
  });
  it('goes to something else when it is taken out of the hands', () => {
    const a = newArms(['qasqyr', 'tulki', 'qanjar', 'flash'].map(weapon)); idle(a, 1.5); expect(remove(a, 0)!.w.id).toBe('qasqyr'); expect(ids(a)).toEqual(['tulki', 'qanjar', 'flash']); expect(inHand(a).w.id).toBe('tulki'); expect(idle(a, 0.1).some((e) => e.type === 'draw')).toBe(true); expect(remove(a, 0)!.w.id).toBe('tulki'); expect(inHand(a).w.id).toBe('qanjar'); expect(a.previous).toBeLessThan(a.items.length); expect(remove(a, 0), 'the blade stays').toBeNull();
    const b = newArms(['qasqyr', 'tulki', 'qanjar'].map(weapon)); idle(b, 1.5); remove(b, 1); expect(inHand(b).w.id).toBe('qasqyr'); expect(b.phase, 'nothing has changed for the hands').toBe('ready'); expect(b.items[b.previous]!.w.id).toBe('qanjar');
  });
});

describe('the stall', () => {
  it('has five shelves, and each side sees only what is made for it', () => {
    expect(SHELVES.map((s) => s.id)).toEqual(['gear', 'pistols', 'mid', 'rifles', 'grenades']); const all = (t: number): string[] => waresFor(t).flatMap((s) => [...s.wares]); expect(all(ATTACK)).toEqual(expect.arrayContaining(['vest', 'helmet', 'tulki', 'ara', 'qasqyr', 'tarlan', 'naizagai', 'molotov'])); for (const id of ['tulki', 'ara', 'qasqyr', 'tarlan', 'molotov']) expect(all(DEFEND), id).not.toContain(id); for (const id of ['tools', 'torgai', 'susar', 'sunqar', 'tarpan', 'incendiary']) { expect(all(ATTACK), id).not.toContain(id); expect(all(DEFEND), id).toContain(id); } for (const t of [ATTACK, DEFEND]) for (const s of waresFor(t)) { expect(s.wares.length, s.id).toBeGreaterThan(1); expect(s.wares.length).toBeLessThan(6); for (const id of s.wares) { expect(priceOf(pocketsOf(who(t)), id), id).toBeGreaterThan(0); expect(isWeapon(id) || ['vest', 'helmet', 'tools'].includes(id)).toBe(true); } }
  });
  it('sells a gun, takes the money and puts it into the hands', () => {
    const f = who(ATTACK, 3000); expect(refuse(pocketsOf(f), 'qasqyr')).toBeNull(); expect(buy(f, 'qasqyr')).toBe(true); expect(f.money).toBe(300); expect(ids(f.arms)).toEqual(['qasqyr', 'tulki', 'qanjar']); expect(inHand(f.arms)).toMatchObject({ mag: 30, reserve: 90 }); expect(refuse(pocketsOf(f), 'qasqyr')).toBe('have'); expect(refuse(pocketsOf(f), 'tarlan')).toBe('money'); expect(buy(f, 'tarlan')).toBe(false); expect(f.money).toBe(300); expect(refuse(pocketsOf({ ...f, money: 9000 }), 'sunqar')).toBe('side'); expect(refuse(pocketsOf(f), 'qanjar')).toBe('side');
  });
  it('sells vest and helmet, and only what is missing', () => {
    const f = who(DEFEND, 5000), price = (id: string): number => priceOf(pocketsOf(f), id); expect([price('vest'), price('helmet')]).toEqual([650, 1000]); expect(buy(f, 'vest')).toBe(true); expect([f.armor, f.helmet, f.money]).toEqual([100, false, 4350]); expect(refuse(pocketsOf(f), 'vest')).toBe('have'); expect(price('helmet')).toBe(350); expect(buy(f, 'helmet')).toBe(true); expect([f.armor, f.helmet, f.money]).toEqual([100, true, 4000]); expect(refuse(pocketsOf(f), 'helmet')).toBe('have'); f.armor = 40; expect(price('helmet')).toBe(650); expect(buy(f, 'vest')).toBe(true); expect([f.armor, f.helmet, f.money]).toEqual([100, true, 3350]);
    expect(buy(f, 'tools')).toBe(true); expect([f.tools, f.money]).toEqual([true, 2950]); expect(buy(f, 'tools')).toBe(false); expect(refuse(pocketsOf(who(ATTACK)), 'tools')).toBe('side');
  });
  it('sells grenades one by one, two flashes and four in all at most, and leaves the hands alone', () => {
    const f = who(ATTACK, 5000); idle(f.arms, 1); expect(buy(f, 'flash')).toBe(true); expect(count(f, 'flash')).toBe(1); expect(inHand(f.arms).w.id).toBe('tulki'); expect(f.arms.phase).toBe('ready'); expect(buy(f, 'flash')).toBe(true); expect(count(f, 'flash')).toBe(2); expect(refuse(pocketsOf(f), 'flash')).toBe('have'); expect(buy(f, 'smoke')).toBe(true); expect(refuse(pocketsOf(f), 'smoke')).toBe('have'); expect(buy(f, 'he')).toBe(true); expect(refuse(pocketsOf(f), 'molotov')).toBe('full'); expect(f.money).toBe(5000 - 200 * 2 - 300 - 300); expect(ids(f.arms)).toEqual(['tulki', 'qanjar', 'he', 'flash', 'smoke']);
  });
  it('knows what the poor cannot pay', () => { const p = pocketsOf(who(DEFEND, 640)); expect(refuse(p, 'vest')).toBe('money'); expect(refuse(p, 'aibalta')).toBe('money'); expect(refuse(p, 'susar')).toBeNull(); });
});

describe('what somebody would take', () => {
  it('is a better pistol, on both sides, when no gun can be paid', () => {
    for (const t of [ATTACK, DEFEND]) { const l = basket(pocketsOf(who(t, 1400)), 'force', { n: 1 }), guns = l.filter((id) => isWeapon(id) && weapon(id).slot === 2); expect(guns, `side ${t}: ${l}`).toHaveLength(1); }
    for (const t of [ATTACK, DEFEND]) { const first = [0, 1, 2, 3, 4].map((n) => basket(pocketsOf(who(t, 800)), 'pistol', { n })); for (const l of first) expect(l.length, `side ${t}`).toBeGreaterThan(0); expect(first.flat().some((id) => isWeapon(id) && weapon(id).slot === 2), `side ${t}: ${JSON.stringify(first)}`).toBe(true); }
  });
});

describe('giving something back', () => {
  it('returns the money for what has not been used', () => {
    const f = who(DEFEND, 5000); for (const id of ['sunqar', 'helmet', 'tools', 'flash', 'flash']) expect(buy(f, id), id).toBe(true); expect(f.money).toBe(5000 - 2900 - 1000 - 400 - 400); expect(sellable(f)).toEqual(expect.arrayContaining(['sunqar', 'helmet', 'tools', 'flash'])); expect(sell(f, 'flash')).toBe(true); expect(count(f, 'flash')).toBe(1); expect(sell(f, 'flash')).toBe(true); expect(ids(f.arms)).not.toContain('flash'); expect(sell(f, 'flash')).toBe(false); expect(sell(f, 'helmet')).toBe(true); expect([f.armor, f.helmet]).toEqual([0, false]); expect(sell(f, 'tools')).toBe(true); expect(sell(f, 'sunqar')).toBe(true); expect(f.money).toBe(5000); expect(ids(f.arms)).toEqual(['torgai', 'qanjar']); expect(sellable(f)).toEqual([]);
  });
  it('is not possible with what one had before, or with what has been used', () => { const f = who(ATTACK, 5000); expect(sell(f, 'tulki')).toBe(false); buy(f, 'qasqyr'); inHand(f.arms).mag--; expect(sellable(f)).toEqual([]); expect(sell(f, 'qasqyr')).toBe(false); buy(f, 'vest'); f.armor = 80; expect(sell(f, 'vest')).toBe(false); buy(f, 'helmet'); expect(sell(f, 'helmet')).toBe(true); expect([f.armor, f.helmet], 'as it was before').toEqual([80, false]); });
  it('is not possible with a gun that has been exchanged for another', () => { const f = who(ATTACK, 9000); buy(f, 'tarlan'); buy(f, 'qasqyr'); expect(sellable(f)).toEqual(['qasqyr']); expect(sell(f, 'tarlan')).toBe(false); });
});

describe('a basket that somebody else fills', () => {
  const fill = (team: number, money: number, plan: Parameters<typeof basket>[1], o: Parameters<typeof basket>[2] = {}): Fighter => { const f = who(team, money); for (const id of basket(pocketsOf(f), plan, o)) expect(buy(f, id), `${id} with ${f.money}`).toBe(true); return f; };
  it('is one that can be paid', () => { for (const t of [ATTACK, DEFEND]) for (const plan of ['pistol', 'eco', 'force', 'full', 'last'] as const) for (let m = 0; m <= 16000; m += 350) for (const sniper of [false, true]) fill(t, m, plan, { sniper }); });
  it('of a first round has no gun that is dear', () => { const f = fill(ATTACK, 800, 'pistol'); expect(f.money).toBeLessThan(400); expect(f.arms.items.some((x) => x.w.slot === 1)).toBe(false); });
  it('of a full round has rifle, vest, helmet and what is still possible', () => { const f = fill(DEFEND, 16000, 'full'); expect(ids(f.arms)).toEqual(expect.arrayContaining(['sunqar', 'smoke', 'flash'])); expect([f.armor, f.helmet, f.tools]).toEqual([100, true, true]); const g = fill(ATTACK, 3750, 'full'); expect(ids(g.arms)).toContain('qasqyr'); expect([g.armor, g.helmet]).toEqual([100, true]); expect(ids(fill(ATTACK, 7000, 'full', { sniper: true }).arms)).toContain('naizagai'); });
  it('of a round of saving keeps the money', () => { expect(fill(ATTACK, 2000, 'eco').money).toBeGreaterThanOrEqual(1300); });
  it('of a round that is forced has a gun and a vest, and spends nearly everything', () => { for (const m of [1900, 2400, 3300]) { const f = fill(DEFEND, m, 'force'); expect(f.armor, String(m)).toBe(100); expect(f.arms.items.some((x) => x.w.slot === 1 || ['susar', 'aibalta'].includes(x.w.id)), String(m)).toBe(true); expect(f.money, String(m)).toBeLessThan(500); } });
  it('leaves alone what somebody already has', () => { const f = who(ATTACK, 2000); insert(f.arms, carried(weapon('naizagai')), true); f.armor = 100; f.helmet = true; const b = basket(pocketsOf(f), 'full'); expect(b).not.toContain('qasqyr'); expect(b).not.toContain('helmet'); expect(b).toContain('smoke'); });
});
