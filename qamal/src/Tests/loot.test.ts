import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Thing } from '../Game/loot.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { carried, inHand, insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

const ids = (f: Fighter): string[] => f.arms.items.map((x) => x.w.id), names = (l: readonly Thing[]): string[] => l.map((t) => t.w?.id ?? 'tools').sort(), count = (f: Fighter, id: string): number => f.arms.items.find((x) => x.w.id === id)?.mag ?? 0;
/** A round has begun; nobody has anything but a pistol. */
const start = (): { p: Pilot; me: Fighter; mate: Fighter; foe: Fighter } => { const p = new Pilot({ bots: 9, goal: 13 }).go(), me = p.m.me; return { p, me, mate: p.side(ATTACK).find((f) => f !== me)!, foe: p.side(DEFEND)[0]! }; };
const arm = (f: Fighter, ...l: string[]): void => { for (const id of l) insert(f.arms, { ...carried(weapon(id)), ...(weapon(id).grenade ? { mag: 1 } : {}) }, weapon(id).slot === 1); };
/** An open place in silk street. */
const OPEN = v3(-350, -1300, 0), far = v3(-350, -900, 0);

describe('things on the ground', () => {
  it('are left by those who fall: the best gun, a grenade and the tools, on ground that can be reached', () => {
    const { p, foe } = start(); arm(foe, 'sunqar', 'flash', 'smoke'); foe.tools = true; foe.arms.items[0]!.mag = 7; p.put(foe, OPEN).tick(0, 3).fell(foe).tick(); const l = p.m.loot.things; expect(names(l)).toHaveLength(3); expect(names(l)).toEqual(expect.arrayContaining(['sunqar', 'tools'])); expect(l.find((t) => t.w?.id === 'sunqar')).toMatchObject({ mag: 7, reserve: 120 }); for (const t of l) { expect(dist(t.p, OPEN)).toBeLessThan(80); expect(p.m.nav!.find(t.p, 40)).not.toBeNull(); } expect(new Set(l.map((t) => t.id)).size).toBe(3); expect(p.of('loot')).toHaveLength(3);
    const q = start(); q.p.put(q.foe, OPEN).tick(0, 3).fell(q.foe).tick(); expect(names(q.p.m.loot.things), 'a pistol, if there is nothing better').toEqual(['torgai']);
  });
  it('are taken by walking over them, but only into an empty place', () => {
    const { p, me, foe } = start(); arm(foe, 'sunqar'); foe.arms.items[0]!.mag = 9; p.put(foe, OPEN).tick(0, 3).fell(foe).tick(); p.put(me, OPEN).wait(0.6); expect(ids(me)).toEqual(['sunqar', 'tulki', 'qanjar']); expect(me.arms.items[0]!.mag).toBe(9); expect(inHand(me.arms).w.id, 'it is better than the pistol').toBe('sunqar'); expect(p.m.loot.things).toHaveLength(0); expect(p.of('loot').at(-1)).toMatchObject({ what: 'taken', who: me });
    const q = start(); arm(q.me, 'qasqyr'); arm(q.foe, 'sunqar', 'smoke'); q.p.put(q.foe, OPEN).tick(0, 3).fell(q.foe).tick(); q.p.put(q.me, OPEN).wait(0.6); expect(ids(q.me)).toEqual(['qasqyr', 'tulki', 'qanjar', 'smoke']); expect(names(q.p.m.loot.things)).toEqual(['sunqar']);
  });
  it('are exchanged with the key when the place is taken', () => {
    const { p, me, foe } = start(); arm(me, 'tarlan'); me.arms.items[0]!.mag = 3; arm(foe, 'sunqar'); p.put(foe, OPEN).tick(0, 3).fell(foe).tick(); const t = p.m.loot.things[0]!; p.put(me, v3(t.p.x, t.p.y - 50, 0)); p.yaw = 90; p.wait(0.5); expect(p.m.near(me)?.id).toBe(t.id); p.tick(B.USE).tick(); expect(ids(me)).toEqual(['sunqar', 'tulki', 'qanjar']); expect(inHand(me.arms).w.id).toBe('sunqar'); expect(names(p.m.loot.things)).toEqual(['tarlan']); expect(p.m.loot.things[0]).toMatchObject({ mag: 3 }); p.yaw = -90; p.tick(); expect(p.m.near(me)?.w?.id ?? null, 'only what is before one or at one’s feet').not.toBe('sunqar'); p.put(me, far).tick(); expect(p.m.near(me)).toBeNull();
  });
  it('are laid down with the key by who has not the bomb, for somebody else to take', () => {
    const { p, me, mate } = start(); p.s.bomb.by = mate; arm(me, 'qasqyr'); p.put(me, OPEN).put(mate, far).wait(1.5); p.yaw = 90; p.tick(B.DROP).tick(); expect(ids(me)).toEqual(['tulki', 'qanjar']); expect(names(p.m.loot.things)).toEqual(['qasqyr']); const t = p.m.loot.things[0]!; expect(dist(t.p, OPEN)).toBeGreaterThan(45); p.wait(0.3); p.put(mate, t.p).wait(0.6); expect(ids(mate)).toContain('qasqyr'); expect(p.s.bomb.by).toBe(mate);
    p.tick(B.DROP).tick(); expect(ids(me), 'then the pistol').toEqual(['qanjar']); p.tick(B.DROP).tick(); expect(ids(me), 'never the blade').toEqual(['qanjar']);
  });
  it('are given away before the round even by whoever carries the bomb, which stays on the back', () => { const p = new Pilot({ bots: 9, goal: 13 }), me = p.m.me; p.wait(1); expect(p.s.stage).toBe('ready'); p.s.bomb.by = me; arm(me, 'qasqyr'); p.wait(1.5).tick(B.DROP).wait(0.3); expect(ids(me)).toEqual(['tulki', 'qanjar']); expect(names(p.m.loot.things)).toEqual(['qasqyr']); expect(p.s.bomb.by).toBe(me); p.wait(p.s.left + 0.3); expect(p.s.stage).toBe('hunt'); expect(p.s.bomb.by, 'nor is it let go later').toBe(me); p.tick(B.DROP).wait(0.3); expect(p.s.bomb.by).toBeNull(); });
  it('do not jump back into the hands that have just let them go', () => { const { p, me, mate } = start(); p.s.bomb.by = mate; arm(me, 'qasqyr'); p.put(me, OPEN).put(mate, far).wait(1.5).tick(B.DROP).tick(); const t = p.m.loot.things[0]!; p.put(me, t.p).wait(0.5); expect(ids(me)).not.toContain('qasqyr'); p.wait(1); expect(ids(me)).toContain('qasqyr'); });
  it('of which there is no use are left lying: tools for attackers, a fifth grenade', () => { const { p, me, foe } = start(); arm(me, 'he', 'flash', 'smoke', 'molotov'); foe.tools = true; arm(foe, 'incendiary', 'sunqar'); p.put(foe, OPEN).tick(0, 3).fell(foe).tick(); p.put(me, OPEN).wait(0.6); expect(me.tools).toBe(false); expect(names(p.m.loot.things)).toEqual(['incendiary', 'tools']); const d = p.side(DEFEND)[1]!; p.put(me, far).put(d, OPEN).wait(0.6); expect(d.tools).toBe(true); expect(count(d, 'incendiary')).toBe(1); });
  it('are gone in the next round, and there are none in other modes', () => { const { p, foe } = start(); p.fell(foe).tick(); expect(p.m.loot.things.length).toBeGreaterThan(0); p.fell(...p.side(DEFEND)).wait(BOMB.shown + 0.2); expect(p.m.loot.things).toHaveLength(0); const q = new Pilot({ mode: 'teams' }); q.m.people[0]!.safe = 0; q.wait(2).fell(q.m.people[0]!).tick(); expect(q.m.people[0]!.dead).toBeGreaterThan(0); expect(q.m.loot.things).toHaveLength(0); });
  it('do not include somebody who has fallen out of the world', () => { const { p, foe } = start(); arm(foe, 'sunqar'); p.put(foe, v3(OPEN.x, OPEN.y, p.m.map.bounds.z0 - 40)); p.fell(foe).tick(); expect(p.m.loot.things).toHaveLength(0); });
});

describe('the stun gun', () => {
  const p0 = (): Pilot => { const p = new Pilot({ bots: 9, goal: 13 }); p.m.me.money = 9000; expect(p.m.buy(p.m.me, 'jasyn')).toBe(true); return p; };
  it('does not throw the blade away when it is bought, and is not left behind by who falls', () => { const p = p0(), { me } = p.m; expect(p.m.loot.things).toHaveLength(0); expect(ids(me)).toEqual(['tulki', 'qanjar', 'jasyn']); p.go().put(me, OPEN).tick(0, 3).fell(me).tick(); expect(names(p.m.loot.things)).not.toContain('jasyn'); });
  it('waits for the next round as long as it is charged, and is gone once it has fired', () => {
    const p = p0(), { me } = p.m; p.go().fell(...p.side(DEFEND)).wait(BOMB.shown + 0.2); expect(p.s.stage).toBe('ready'); expect(ids(me)).toContain('jasyn'); me.arms.items.find((x) => x.w.id === 'jasyn')!.mag = 0; expect(p.m.buy(me, 'jasyn'), 'the empty one makes room').toBe(true); expect(ids(me).filter((x) => x === 'jasyn')).toHaveLength(1); p.go(); me.arms.items.find((x) => x.w.id === 'jasyn')!.mag = 0; p.fell(...p.side(DEFEND)).wait(BOMB.shown + 0.2); expect(ids(me)).toEqual(['tulki', 'qanjar']);
  });
});

describe('a gun for which another is bought', () => { it('is laid down, too', () => { const p = new Pilot({ bots: 9, goal: 13 }), { me } = p.m; me.money = 9000; p.m.buy(me, 'tarlan'); p.m.buy(me, 'qasqyr'); expect(names(p.m.loot.things)).toEqual(['tarlan']); expect(ids(me)).toEqual(['qasqyr', 'tulki', 'qanjar']); p.tick(0, 3); expect(ids(me), 'and stays there').toEqual(['qasqyr', 'tulki', 'qanjar']); }); });
