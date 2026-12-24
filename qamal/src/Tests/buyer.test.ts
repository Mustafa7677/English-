import { describe, expect, it } from 'vitest';
import { purseOf } from '../Bots/buyer.ts';
import { BOMB, MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { startKit } from '../Game/shop.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

/** Five against five; only the bots buy, and nobody walks. */
const five = (seed = 3, level = 2): Pilot => { const p = new Pilot({ bots: 9, goal: 13, level }, seed); p.m.asleep = false; return p; };
const gun = (f: Fighter, slot = 1): string | null => f.arms.items.find((x) => x.w.slot === slot)?.w.id ?? null, nades = (f: Fighter): number => f.arms.items.filter((x) => x.w.grenade).reduce((n, x) => n + x.mag, 0);
const bots = (p: Pilot, t?: number): Fighter[] => p.m.people.filter((f) => !t || f.team === t);
/** The time before the round, up to its last moment. */
const shop = (p: Pilot): Pilot => p.wait(p.s.left - 0.2);
/** Gives everybody of a side so much, and takes away what they have. */
const poor = (p: Pilot, t: number, money: number): void => { for (const f of p.side(t)) { f.money = money; f.arms.items = f.arms.items.filter((x) => x.w.slot !== 1 && !x.w.grenade); f.arms.active = 0; f.armor = 0; f.helmet = false; } };

describe('the money of bots', () => {
  it('goes into pistols, vests and grenades in the first round, and nobody owes anything', () => {
    const p = shop(five()); for (const f of bots(p)) { expect(f.money, f.name).toBeGreaterThanOrEqual(0); expect(f.money).toBeLessThan(MONEY.start); expect(f.armor > 0 || nades(f) > 0 || f.tools || !startKit(f.team).includes(gun(f, 2)!), 'has got something').toBe(true); expect(gun(f)).toBeNull(); expect(f.money + f.bought.reduce((n, r) => n + r.paid, 0)).toBe(MONEY.start); }
    expect(new Set(bots(p).map((f) => f.bought.map((r) => r.id).join(' '))).size, 'not all the same').toBeGreaterThan(2);
  });
  it('is spent one thing after the other, not by all at the same moment', () => { const p = five(), t: number[] = []; let last = 0; while (p.s.stage === 'ready') { p.tick(); const n = p.of('bought').length; if (n > last) { t.push(p.m.time); last = n; } } expect(t.length).toBeGreaterThan(8); expect(t[0]).toBeGreaterThan(0.5); expect(t.at(-1)! - t[0]!).toBeGreaterThan(2); expect(t.at(-1)).toBeLessThan(BOMB.ready - 1); });
  it('buys rifles, vests and grenades for everybody as soon as they can all afford it', () => {
    const p = five(5); p.m.asleep = true; p.go(); for (const t of [1, 2]) for (const f of p.side(t)) f.money = 8000; p.fell(...p.side(2)).tick(); p.wait(BOMB.shown + 0.1); p.m.asleep = false; for (const f of p.m.all) f.money = 8000; shop(p); for (const t of [1, 2]) expect(purseOf(p.m, t).plan).toBe('full');
    for (const f of bots(p)) { expect(weapon(gun(f)!).price, f.name).toBeGreaterThan(1800); expect(f.armor).toBe(100); expect(f.helmet).toBe(true); } expect(bots(p).reduce((n, f) => n + nades(f), 0)).toBeGreaterThan(18); for (const t of [1, 2]) { const long = bots(p, t).filter((f) => gun(f) === 'naizagai'); expect(long.length, `long rifles of side ${t}`).toBeLessThanOrEqual(1); } expect(bots(p).some((f) => gun(f) === 'naizagai')).toBe(true); expect(bots(p, 2).filter((f) => f.tools).length).toBeGreaterThan(1);
  });
  it('is saved together when it does not suffice, so that the next round is a good one', () => {
    let eco = 0; for (let seed = 1; seed <= 12; seed++) { const p = five(seed, 3); p.m.asleep = true; p.go().fell(...p.side(2)).tick(); p.wait(BOMB.shown + 0.1); p.m.asleep = false; p.s.losses = [1, 1]; poor(p, 2, 1900); const { plan } = purseOf(p.m, 2); shop(p); if (plan !== 'eco') { for (const f of bots(p, 2)) expect(f.money).toBeLessThan(1200); continue; } eco++; for (const f of bots(p, 2)) { expect(gun(f), f.name).toBeNull(); expect(f.money).toBeGreaterThan(1300); } } expect(eco, 'now and then they try it with less').toBeLessThan(11); expect(eco).toBeGreaterThan(2);
  });
  it('is all spent in a round after which there is no other', () => { const p = five(7); p.m.asleep = true; p.go().fell(...p.side(2)).tick(); p.wait(BOMB.shown + 0.1); p.s.wins = [12, 3]; p.s.flipped = true; p.m.asleep = false; poor(p, 2, 2600); expect(purseOf(p.m, 2).plan).toBe('last'); shop(p); for (const f of bots(p, 2)) { expect(gun(f), f.name).not.toBeNull(); expect(f.money).toBeLessThan(900); } });
  it('buys a gun for somebody who cannot, and throws it to them', () => { for (let seed = 8; seed < 14; seed++) {
    const p = five(seed), me = p.m.me; p.m.asleep = true; p.go().fell(...p.side(3 - me.team)).tick(); p.wait(BOMB.shown + 0.1); p.m.asleep = false; for (const f of p.m.all) f.money = 9000; me.money = 150; me.arms.items = me.arms.items.filter((x) => x.w.slot !== 1); me.arms.active = 0; shop(p); const mine = p.of('loot').filter((e) => e.what === 'taken' && e.who === me && e.thing.w?.slot === 1); expect(mine, `seed ${seed}`).toHaveLength(1); expect(gun(me)).toBe(mine[0]!.thing.w!.id); const from = p.m.people.find((f) => f.id === mine[0]!.thing.by)!; expect([from.kind, from.team]).toEqual(['bot', me.team]); expect(from.money).toBeGreaterThanOrEqual(0); expect(me.money).toBe(150); expect(gun(from), 'keeps their own').not.toBeNull();
  } });
  it('is nobody\'s business in the other modes', () => { const p = new Pilot({ mode: 'teams', bots: 5, goal: 30 }); p.m.asleep = false; p.wait(3); expect(p.of('bought')).toHaveLength(0); });
});
