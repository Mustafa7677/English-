import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { AGAIN, type Rules } from '../Game/match.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { carried, inHand, insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Page, Room } from './hall.ts';
import { Pilot } from './pilot.ts';

const warm = (rules: Partial<Rules> = {}, seed = 3): Pilot => new Pilot({ bots: 9, goal: 13, warm: true, ...rules }, seed);
const gun = (f: Fighter): string | null => f.arms.items.find((x) => x.w.slot === 1)?.w.id ?? null, ids = (f: Fighter): string[] => f.arms.items.map((x) => x.w.id);

describe('before a match', () => {
  it('everybody warms up if the rules say so; otherwise the first round begins at once', () => { const p = warm(); expect(p.s).toMatchObject({ stage: 'warm', round: 0 }); expect(p.s.left).toBeCloseTo(BOMB.alone, 1); p.wait(3); expect(p.s.stage).toBe('warm'); expect(p.s.left).toBeCloseTo(BOMB.alone - 3, 1); expect(new Pilot({ bots: 9 }).s).toMatchObject({ stage: 'ready', round: 1 }); });
  it('everybody has full pockets and money for everything', () => { const p = warm(); for (const f of p.m.all) { expect(gun(f), f.name).not.toBeNull(); expect(f).toMatchObject({ money: MONEY.most, armor: 100, helmet: true, dead: 0 }); expect(f.arms.items.some((x) => x.w.grenade), f.name).toBe(true); } expect(new Set(p.m.all.map(gun)).size, 'not all the same').toBeGreaterThan(1); });
  it('one may run, shoot and buy, wherever one is, and pays nothing', () => {
    const p = warm(), { m, s } = p; p.put(m.me, p.at('B')).wait(0.2); expect(s.sells(m.me)).toBe(true); expect(m.buy(m.me, 'naizagai')).toBe(true); p.tick(); expect(m.me.money).toBe(MONEY.most); expect(gun(m.me)).toBe('naizagai');
    p.put(m.me, v3(-350, -1640, 0)); const at = { ...m.player.pos }; p.wait(1, B.FWD); expect(dist(m.player.pos, at)).toBeGreaterThan(100); p.wait(1.5); p.tick(B.FIRE); expect(p.of('fire').length).toBe(1);
  });
  it('rounds never run out', () => { const p = warm().wait(2), c = inHand(p.m.arms), { reserve } = c; c.mag = 1; p.tick(B.RELOAD).wait(6); expect(c.mag).toBe(c.w.mag); expect(c.reserve).toBe(reserve); });
  it('whoever falls comes back a little later with what they had, loaded, and leaves nothing behind', () => {
    const p = warm(), { m } = p, bot = p.side(DEFEND)[0]!; m.buy(m.me, 'jebe'); const c = inHand(m.arms); c.mag = 2; m.me.armor = 12; m.me.helmet = false; p.fell(m.me, bot).tick(); for (const f of [m.me, bot]) { expect(f.dead, f.name).toBeGreaterThan(AGAIN - 0.1); expect(f.dead).toBeLessThanOrEqual(AGAIN); } expect(m.loot.things).toHaveLength(0);
    p.wait(AGAIN + 0.1); expect(m.me).toMatchObject({ dead: 0, hp: 100, armor: 100, helmet: true }); expect(ids(m.me)).toContain('jebe'); expect(inHand(m.arms)).toMatchObject({ mag: weapon('jebe').mag, reserve: weapon('jebe').reserve }); expect(bot.dead).toBe(0); expect(gun(bot)).not.toBeNull(); expect(p.of('spawn').length).toBeGreaterThan(0);
  });
  it('nothing counts: there is no bomb, no round is won, and nobody hurts their own side', () => {
    const p = warm({ friendly: true }), { m, s } = p; p.fell(...p.side(DEFEND)).tick(0, 3); expect(s).toMatchObject({ stage: 'warm', round: 0, wins: [0, 0], winner: 0 }); expect(s.past).toHaveLength(0); expect(s.bomb.by).toBeNull(); p.put(m.me, p.at('A')).wait(0.3).wait(1, B.USE); expect(s.may(m.me)).toBeNull(); expect(m.me.works).toBe(false); expect(p.log.filter((e) => e.type === 'bomb')).toHaveLength(0);
    const mate = p.side(ATTACK)[1]!; p.put(m.me, v3(-350, -1640, 0)).put(mate, v3(-350, -1500, 0)); mate.safe = 0; p.wait(2); p.tick(B.FIRE).wait(0.3); expect(mate.hp).toBe(100);
  });
  it('enemies do hurt each other', () => { const p = warm(), { m } = p, foe = p.side(DEFEND)[0]!; p.put(m.me, v3(-350, -1640, 0)).put(foe, v3(-350, -1500, 0)); p.wait(2); foe.safe = 0; const { hp } = foe; p.tick(B.FIRE).wait(0.3); expect(foe.hp).toBeLessThan(hp); });
  it('bots roam and fight, each for the side, and ask nobody for orders', () => {
    const p = warm({ level: 2 }), { m } = p, from = new Map(p.m.people.map((f) => [f, { ...f.player.pos }])); m.asleep = false; m.me.dead = Infinity; let far = 0, most = 0; for (let i = 0; i < 40; i++) { p.wait(0.5); for (const f of m.people) far = Math.max(far, dist(from.get(f)!, f.player.pos)); most = Math.max(most, m.people.reduce((s, f) => s + f.kills, 0)); expect(p.s.stage).toBe('warm'); } expect(far).toBeGreaterThan(900); expect(p.log.filter((e) => e.type === 'person' && e.e.type === 'fire').length).toBeGreaterThan(5); expect(most).toBeGreaterThan(0); expect(m.people.every((f) => f.dead <= AGAIN)).toBe(true);
  });
  it('is over when the time is up, and then everybody begins with nothing', () => {
    const p = warm(), { m } = p; p.put(m.me, p.at('B')); m.me.kills = 4; m.me.deaths = 2; p.side(DEFEND)[0]!.kills = 7; p.fell(p.side(DEFEND)[1]!); p.wait(BOMB.alone + 0.1); expect(p.s).toMatchObject({ stage: 'ready', round: 1, wins: [0, 0] }); expect(p.s.left).toBeGreaterThan(BOMB.ready - 0.5);
    for (const f of m.all) { expect(f, f.name).toMatchObject({ money: MONEY.start, armor: 0, helmet: false, kills: 0, deaths: 0, dead: 0 }); expect(ids(f)).toEqual([f.team === ATTACK ? 'tulki' : 'torgai', 'qanjar']); expect(m.map.spawns.some((s) => s.team === f.team && dist(s.pos, f.player.pos) < 4), f.name).toBe(true); } p.wait(1); expect(p.s.bomb.by, 'and now there is a bomb').toBe(m.me);
  });
  it('need not last longer than the player wants', () => { const p = warm(); p.wait(2); m(p).ready = true; p.tick(0, 2); expect(p.s.left).toBeLessThanOrEqual(BOMB.prompt); expect(p.s.stage).toBe('warm'); p.wait(BOMB.prompt + 0.1); expect(p.s).toMatchObject({ stage: 'ready', round: 1 }); expect(m(p).ready).toBe(false); });
  it('also asks somebody who has just fallen', () => { const p = warm(); p.wait(2); p.fell(m(p)); p.tick(); p.wait(0.5); expect(p.s.left).toBeGreaterThan(BOMB.prompt + 5); m(p).ready = true; p.tick(0, 2); expect(p.s.left).toBeLessThanOrEqual(BOMB.prompt); });
  it('is not needed again when the match begins anew', () => { const p = warm(); p.wait(BOMB.alone + 0.2); p.m.restart(); expect(p.s).toMatchObject({ stage: 'ready', round: 1 }); });
  it('is there in the mode with the bomb only', () => { const p = new Pilot({ mode: 'teams', warm: true }); expect(p.m.siege).toBeNull(); p.wait(1); expect(p.m.me.dead).toBe(0); });
});
const m = (p: Pilot): Fighter => p.m.me;

const RULES: Partial<Rules> = { mode: 'bomb', bots: 9, goal: 13, warm: true }, sg = (p: Page): Siege => p.m.siege!, count = (p: Page, t: number): number => p.m.all.filter((f) => f.team === t).length, bots = (p: Page): number => p.m.all.filter((f) => p.m.bot(f)).length;
/** Aliya keeps the room and has come in; Bolat has come in after her. */
const two = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', { ...RULES, ...rules }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(0.6); for (const p of [a, b]) expect(sg(p).stage).toBe('warm'); return { r, a, b }; };

describe('a warm-up in a room', () => {
  it('waits for friends: its clock stands still as long as nobody else is there', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', RULES); a.m.enter(); r.wait(6); expect(sg(a)).toMatchObject({ stage: 'warm', round: 0 }); expect(sg(a).left).toBeCloseTo(BOMB.warm, 1); const b = r.add('bbb', 'Болат'); r.wait(4); expect(b.m.open).toBe(true); expect(sg(b).stage).toBe('warm'); expect(sg(a).left, 'he looks at the page of the room only').toBeCloseTo(BOMB.warm, 1);
    b.m.enter(); r.wait(6); for (const p of [a, b]) { expect(sg(p).left).toBeLessThan(BOMB.warm - 5); expect(sg(p).left).toBeGreaterThan(BOMB.warm - 7); expect(p.m.me).toMatchObject({ dead: 0, armor: 100, money: MONEY.most }); expect(gun(p.m.me)).not.toBeNull(); } expect(Math.abs(sg(a).left - sg(b).left)).toBeLessThan(0.35); r.drop(b); r.wait(4); const { left } = sg(a); r.wait(3); expect(sg(a).left, 'and stands again when he has gone').toBeCloseTo(left, 1);
  });
  it('has bots that make room at once, and that come back at once', () => { const { r, a, b } = two(); for (const p of [a, b]) expect([count(p, 1), count(p, 2), bots(p)], p.m.me.name).toEqual([5, 5, 8]); expect(a.m.me.team).not.toBe(b.m.me.team); r.drop(b); r.wait(4); expect([count(a, 1), count(a, 2), bots(a)]).toEqual([5, 5, 9]); expect(a.m.all.every((f) => f.dead <= 0)).toBe(true); });
  it('is over for everybody at the same time as soon as all are ready, and the match begins clean', () => {
    const { r, a, b } = two({}, { lag: 0.08, jitter: 0.05 }); a.m.me.kills = 3; a.m.me.ready = true; r.wait(1); expect(sg(a).left).toBeGreaterThan(BOMB.prompt + 20); expect(b.who('Алия').ready).toBe(true); b.m.me.ready = true; r.wait(0.4); for (const p of [a, b]) { expect(sg(p).stage).toBe('warm'); expect(sg(p).left).toBeLessThanOrEqual(BOMB.prompt); } r.wait(BOMB.prompt + 0.3);
    for (const p of [a, b]) { expect(sg(p), p.m.me.name).toMatchObject({ stage: 'ready', round: 1, wins: [0, 0] }); for (const n of ['Алия', 'Болат']) expect(p.who(n), n).toMatchObject({ kills: 0, deaths: 0, money: MONEY.start, armor: 0, dead: 0, ready: false }); expect(gun(p.m.me)).toBeNull(); } expect(sg(a).match).toBe(sg(b).match); r.wait(BOMB.ready); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'hunt', lonely: false });
  });
  it('can be ended by somebody who does not want to wait', () => { const r = new Room(), a = r.add('aaa', 'Алия', RULES); a.m.enter(); r.wait(3); a.m.me.ready = true; r.wait(BOMB.prompt + 0.3); expect(sg(a)).toMatchObject({ stage: 'ready', round: 1 }); });
  it('does not wait for a keeper who has not come in', () => { const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'); r.wait(0.6); b.m.enter(); r.wait(1); b.m.me.ready = true; r.wait(BOMB.prompt + 0.6); expect(sg(b)).toMatchObject({ stage: 'ready', round: 1 }); expect(sg(a).round).toBe(1); });
  it('brings back whoever falls, on every page, with what they had', () => {
    const { r, a, b } = two(); for (const p of [a, b]) { p.keys = 0; for (const f of p.m.all) f.safe = 0; } insert(b.m.me.arms, carried(weapon('sunqar')), true); r.wait(1); a.put(-350, -1640, 0.1); b.put(-350, -1420, 0.1, -90); r.wait(2); const f = a.who('Болат'); f.safe = b.m.me.safe = 0; b.m.me.hp = 1; b.m.me.armor = 0; a.at(f, 40); a.keys = B.FIRE; r.wait(0.4); a.keys = 0; r.wait(0.4); expect(b.m.me.dead).toBeGreaterThan(0); expect(b.m.me.dead).toBeLessThanOrEqual(AGAIN); expect(f.dead).toBeGreaterThan(0); expect(a.m.loot.things.length + b.m.loot.things.length).toBe(0);
    r.wait(AGAIN + 0.6); expect(b.m.me).toMatchObject({ dead: 0, armor: 100 }); expect(ids(b.m.me)).toContain('sunqar'); expect(f.dead).toBe(0); expect(sg(a).stage).toBe('warm');
  });
  it('goes on when its keeper goes', () => { const { r, a, b } = two(); r.wait(2); r.drop(a); r.wait(4); expect(b.m.keeper).toBe(true); expect(sg(b)).toMatchObject({ stage: 'warm', round: 0 }); expect([count(b, 1), count(b, 2)]).toEqual([5, 5]); expect(b.m.all.every((f) => f.dead <= AGAIN)).toBe(true); r.wait(AGAIN + 0.5); expect(b.m.all.every((f) => f.dead <= 0)).toBe(true); b.m.me.ready = true; r.wait(BOMB.prompt + 0.4); expect(sg(b)).toMatchObject({ stage: 'ready', round: 1 }); });
});
