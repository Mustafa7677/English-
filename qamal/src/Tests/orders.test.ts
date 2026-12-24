import { describe, expect, it } from 'vitest';
import { planOf } from '../Bots/plan.ts';
import { purseOf } from '../Bots/buyer.ts';
import { BOMB, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Call, GameEvent } from '../Game/session.ts';
import { angleDelta, len2D, v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { weapon } from '../Weapons/defs.ts';
import { Match } from '../Game/match.ts';
import { kitOf } from '../Game/kit.ts';
import { loadMap } from '../Maps/registry.ts';
import { navOf } from './helpers.ts';
import { Field } from './field.ts';

const REST = { buttons: 0, pressed: 0, select: null }, flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);
type Said = Extract<GameEvent, { type: 'radio' }>;
/** The player among bots of their own side. The others stand still at home, where nobody meets them. */
class Squad extends Field {
  constructor(side: 1 | 2, seed = 5, town = 'sarai', level = 2) {
    super(town, side === 1 ? 4 : 5, side === 1 ? 5 : 4, seed, level); const { m } = this; m.command = (x) => (x.team === m.me.team ? m.brains.get(x)!.think() : { ...REST, yaw: x.yaw, pitch: x.pitch });
    this.here = true; m.me.team = side; m.restart(); this.log = [];
  }
  /** The bots beside the player. */
  get mates(): Fighter[] { return this.side(this.m.me.team); }
  hunt(): this { this.until(() => this.s.stage === 'hunt', BOMB.ready + 2); return this; }
  said(what?: Call): Said[] { return this.of('radio').filter((e) => !what || e.what === what); }
  /** What bots have said since `n` lines. */
  after(n: number, what: Call): Said[] { return this.of('radio').slice(n).filter((e) => e.who !== this.m.me && e.what === what); }
  wait(sec: number, each?: () => void): this { this.until(() => false, sec, each); return this; }
  /** A roomy place whose way from `p` is about so long. */
  away(p: V3, far: number): V3 { const n = this.m.nav!, d = n.distances(p); return n.center(n.areas.filter((a) => a.x1 - a.x0 > 60 && a.y1 - a.y0 > 60 && !a.crouch).sort((a, b) => Math.abs(d[a.id]! - far) - Math.abs(d[b.id]! - far))[0]!); }
  /** How far those are who do now what the player has asked for. */
  get come(): number[] { return this.m.orders.asked(this.m.me).map((x) => Math.round(flat(x.player.pos, this.m.me.player.pos))); }
  near(p: V3, r: number): Fighter[] { return this.mates.filter((f) => flat(f.player.pos, p) < r && Math.abs(f.player.pos.z - p.z) < 90); }
  look(p: V3): this { const e = eyePos(this.m.player), a = vecToAngles(v3(p.x - e.x, p.y - e.y, p.z - e.z)); this.yaw = this.m.me.yaw = a.yaw; this.m.me.pitch = a.pitch; return this; }
}

describe('bots that a person asks', () => {
  it('to come along: the two nearest do, one of them says so, and all of them when they are asked again', () => {
    const f = new Squad(1).hunt(), { m } = f, home = { ...m.me.player.pos }; f.wait(1); const n = f.said().length; expect(m.call(m.me, 'follow')).toBe(true); f.wait(1.5); expect(f.after(n, 'yes')).toHaveLength(1); expect(f.said('follow').map((e) => e.who.id)).toEqual([m.me.id]);
    const to = f.away(home, 1100); f.put(m.me, to); f.wait(9); expect(f.come).toHaveLength(2); expect(Math.max(...f.come)).toBeLessThan(330); const back = f.away(to, 900); f.put(m.me, back); f.wait(8); expect(f.come).toHaveLength(2); expect(Math.max(...f.come)).toBeLessThan(330);
    for (const x of f.mates) if (!m.orders.busy(x)) f.put(x, home); m.call(m.me, 'follow'); f.wait(0.2); expect(f.come).toHaveLength(4); f.wait(14); expect(Math.max(...f.come)).toBeLessThan(420);
  });
  it('and they do not stand on each other or run ahead of whom they follow', () => {
    const f = new Squad(1).hunt(), { m } = f; m.call(m.me, 'follow'); f.wait(0.7); m.call(m.me, 'follow'); f.wait(6); expect(f.come.length).toBeGreaterThanOrEqual(3); const to = f.away(m.me.player.pos, 700); f.put(m.me, to); f.wait(9); expect(Math.min(...f.come), 'not in their way').toBeGreaterThan(50); expect(Math.max(...f.come)).toBeLessThan(420);
  });
  it('to stay: they hold the place where they were asked and look where the person looked', () => {
    const f = new Squad(1).hunt(), { m } = f, p = f.away(m.me.player.pos, 900); m.call(m.me, 'follow'); f.put(m.me, p); f.wait(8); expect(f.come).toHaveLength(2); const two = m.orders.asked(m.me); f.yaw = 40; f.tick(); const n = f.said().length; expect(m.call(m.me, 'stay')).toBe(true); f.wait(2.5); expect(f.after(n, 'yes')).toHaveLength(1);
    f.put(m.me, f.away(p, 1500)); f.wait(7); expect(m.orders.asked(m.me)).toEqual(two); expect(flat(two[0]!.player.pos, two[1]!.player.pos)).toBeGreaterThan(36); for (const x of two) { expect(flat(x.player.pos, p)).toBeLessThan(190); expect(len2D(x.player.vel)).toBeLessThan(20); expect(Math.abs(angleDelta(x.yaw, 40))).toBeLessThan(45); }
  });
  it('or at a place to which the person points', () => {
    const f = new Squad(2).hunt(), { m } = f, p = { ...m.me.player.pos }, n = m.nav!, spot = n.areas.filter((a) => a.x1 - a.x0 > 60 && a.y1 - a.y0 > 60).map((a) => n.center(a)).find((q) => flat(q, p) > 350 && flat(q, p) < 700 && Math.abs(q.z - p.z) < 30 && m.world.visible(eyePos(m.player), v3(q.x, q.y, q.z + 3)))!; f.look(spot); const b = m.point(m.me)!; expect(b.kind).toBe('place'); expect(flat(b.p, spot)).toBeLessThan(40); m.call(m.me, 'stay'); f.wait(9); expect(f.near(spot, 60)).toHaveLength(1);
  });
  it('for help: two come, stay for a while and then go on with what the side does', () => {
    const f = new Squad(2).hunt(), { m } = f, p = f.away(m.me.player.pos, 1500); f.wait(8); f.put(m.me, p); expect(m.call(m.me, 'help')).toBe(true); let most = 0; f.wait(12, () => { most = Math.max(most, f.near(m.me.player.pos, 330).length); }); expect(most).toBeGreaterThanOrEqual(2); f.wait(12); expect(m.orders.asked(m.me)).toHaveLength(0);
  });
  it('until a new round, or until whoever has asked falls', () => {
    const f = new Squad(1).hunt(), { m } = f; m.call(m.me, 'follow'); f.wait(0.5); expect(m.orders.asked(m.me)).toHaveLength(2); m.me.dead = 99; f.here = false; f.wait(0.2); expect(m.orders.asked(m.me)).toHaveLength(0);
    const g = new Squad(1).hunt(); g.m.call(g.m.me, 'follow'); g.wait(0.5); g.m.renew(); g.wait(0.2); expect(g.m.orders.asked(g.m.me)).toHaveLength(0);
  });
  it('but not the one with the bomb, and with nobody else left it says that it cannot', () => {
    const f = new Squad(1).hunt(), { m, s } = f, [a, ...rest] = f.mates; s.bomb.by = a!; for (const x of rest) { x.dead = Infinity; } const n = f.said().length; m.call(m.me, 'follow'); f.wait(1.5); expect(m.orders.asked(m.me)).toHaveLength(0); expect(f.after(n, 'busy')).toHaveLength(1); expect(f.after(n, 'yes')).toHaveLength(0);
  });
  it('and when the bomb ticks nobody forgets it for that', () => {
    const f = new Squad(2).hunt(), { m, s } = f, foe = m.people.find((x) => x.team === 1)!; s.bomb.by = foe; f.put(foe, f.at('A')); m.command = (x) => (x === foe ? { ...REST, buttons: 0x40000000 & 0, yaw: x.yaw, pitch: 0 } : x.team === 2 ? m.brains.get(x)!.think() : { ...REST, yaw: x.yaw, pitch: x.pitch }); m.call(m.me, 'follow'); f.wait(0.3); expect(m.orders.asked(m.me)).toHaveLength(2);
    Object.assign(s.bomb, { by: null, p: { ...foe.player.pos }, set: true, site: 'A' }); s.stage = 'ticking'; s.left = BOMB.fuse; f.wait(0.3); expect(m.orders.asked(m.me)).toHaveLength(0); m.call(m.me, 'follow'); f.wait(0.3); expect(m.orders.asked(m.me).length).toBeGreaterThan(0); s.left = 15; f.wait(0.3); expect(m.orders.asked(m.me)).toHaveLength(0);
  });
  it('also where there is no bomb', () => {
    const m = new Match(loadMap('sarai'), kitOf('qasqyr', 'tulki'), { mode: 'teams', bots: 5, level: 1, goal: 99 }, 4, navOf('sarai')); m.command = (x) => (x.team === m.me.team ? m.brains.get(x)!.think() : { ...REST, yaw: x.yaw, pitch: x.pitch }); for (const x of m.people) if (x.team !== m.me.team) x.dead = 1e9; m.me.hp = 1e6; const mates = m.people.filter((x) => x.team === m.me.team); expect(mates.length).toBeGreaterThan(1);
    expect(m.call(m.me, 'follow')).toBe(true); for (let t = 0; t < 14; t += DT) m.tick({ ...REST, yaw: 90, pitch: 0 }); expect(mates.filter((x) => flat(x.player.pos, m.me.player.pos) < 330)).toHaveLength(2);
  });
});

describe('a person says where to go', () => {
  it('attackers take the bomb there, wait for each other, and go in at once when they are told again', () => {
    for (const id of ['A', 'B'] as const) { const f = new Squad(1, 7), { m } = f; f.until(() => f.s.left < BOMB.ready - 1, 3); expect(m.call(m.me, 'to', id)).toBe(true); f.wait(1.5); const p = planOf(m); expect(p.att.target).toBe(id); for (const x of p.att.parts.values()) expect(p.ground.lanes[id]).toContain(x.lane); expect(f.said('yes').length).toBe(1); f.hunt(); f.s.bomb.by = f.mates[0]!; f.wait(3); expect(p.att.target).toBe(id); if (!p.att.on) { m.call(m.me, 'to', id); const own = f.said().filter((e) => e.who === m.me).at(-1)!; expect([own.what, own.site]).toEqual(['go', id]); expect(p.att.on).toBe(true); expect(f.said('go').filter((e) => e.who !== m.me), 'nobody says the same again').toHaveLength(0); } f.until(() => f.s.stage === 'ticking', 80); expect(f.s.bomb.site).toBe(id); }
  });
  it('and nothing that they think themselves changes it', () => { const f = new Squad(1, 9).hunt(), { m } = f, p = planOf(m), id = p.att.target === 'A' ? 'B' : 'A'; f.wait(6); m.call(m.me, 'to', id); f.wait(0.3); f.s.bomb.by = m.me; f.put(m.me, f.at(id === 'A' ? 'B' : 'A')); f.wait(4); expect(p.att.target).toBe(id); });
  it('defenders go to that site, but one stays at the other until they are told again', () => {
    const f = new Squad(2, 4).hunt(), { m } = f; f.put(m.me, m.map.spawns.find((x) => x.team === 2)!.pos); m.call(m.me, 'to', 'A'); f.wait(24); const p = planOf(m), at = (id: string): number => f.mates.filter((x) => p.siteOf(x.player.pos) === id).length; expect(at('A')).toBe(3); expect(at('B')).toBe(1); m.call(m.me, 'to', 'A'); f.wait(24); expect(at('A')).toBe(4);
  });
});

describe('money', () => {
  /** A round for which everybody of the player's side has so much. */
  const rich = (money: number, seed = 5): Squad => { const f = new Squad(1, seed); f.tick(); f.s.round = 3; f.s.begin(); for (const x of f.m.all) x.money = money; f.tick(); f.log = []; return f; };
  it('a side saves when a person says so, and gives back what it has bought already', () => {
    const f = rich(5200), { m } = f; purseOf(m, 1).plan = 'full'; f.until(() => f.mates.filter((x) => x.bought.length).length >= 3, 8); expect(m.call(m.me, 'eco')).toBe(true); f.wait(3); expect(purseOf(m, 1).plan).toBe('eco'); expect(f.s.plans[0]).toBe('eco'); f.until(() => f.s.left < 1, 12); for (const x of f.mates) { expect(x.arms.items.some((i) => i.w.slot === 1), x.name).toBe(false); expect(x.money).toBeGreaterThan(4300); } expect(f.said('yes')).toHaveLength(1);
  });
  it('and spends it when a person says that', () => { const f = rich(4600), { m } = f; purseOf(m, 1).plan = 'eco'; f.wait(5.5); expect(m.call(m.me, 'buy')).toBe(true); f.until(() => f.s.left < 1, 12); for (const x of f.mates) expect(x.arms.items.some((i) => i.w.slot === 1), x.name).toBe(true); expect(['full', 'force']).toContain(purseOf(m, 1).plan); });
  it('the richest one near buys a gun for a person who asks', () => { const f = rich(1500), { m } = f, a = f.mates[2]!; a.money = 9000; m.me.money = 200; expect(m.call(m.me, 'gun')).toBe(true); f.wait(1.5); expect(f.said('take').map((e) => e.who.id)).toEqual([a.id]); const got = m.me.arms.items.find((i) => i.w.slot === 1)?.w ?? m.loot.things.find((t) => t.w?.slot === 1 && flat(t.p, m.me.player.pos) < 60)?.w; expect(got?.id).toBe('qasqyr'); });
  it('and says so when nobody has the money', () => { const f = rich(300), { m } = f; m.call(m.me, 'gun'); f.wait(1.5); expect(f.said('poor')).toHaveLength(1); expect(m.loot.things).toHaveLength(0); });
  it('bots say what kind of round it will be, once', () => { for (const [money, what] of [[600, 'eco'], [9000, 'buy']] as const) { const f = rich(money, 6); f.until(() => f.s.left < 1, 15); const l = f.said().filter((e) => e.who.team === 1); expect(l.filter((e) => e.what === what), what).toHaveLength(1); expect(l.filter((e) => ['eco', 'buy', 'force'].includes(e.what))).toHaveLength(1); } });
});

describe('what is told', () => {
  it('bots say how many they have seen at a site', () => {
    const f = new Squad(2, 3).hunt(), { m } = f, p = planOf(m), foes = m.people.filter((x) => x.team === 1), c = f.at('B'); f.wait(12); const by = f.mates[0]!; for (const x of foes) x.hp = 1e6; f.log = []; f.put(foes[0]!, c); p.report(by, foes[0]!); const one = f.said('seen').at(-1)!; expect([one.who.id, one.site, one.n]).toEqual([by.id, 'B', 1]); f.wait(1); for (const x of foes.slice(0, 3)) f.put(x, c); for (const x of foes.slice(0, 3)) p.report(by, x); f.wait(1); for (const x of foes.slice(0, 3)) p.report(by, x); const l = f.said('seen').filter((e) => e.site === 'B' && e.who.team === 2).map((e) => e.n); expect(l.at(-1)).toBe(3); expect(new Set(l).size, 'every number once').toBe(l.length);
  });
  it('a person who sees somebody tells it to all bots of the side', () => {
    const f = new Squad(2, 3).hunt(), { m } = f, p = planOf(m), foe = m.people.find((x) => x.team === 1)!; f.wait(8); f.put(foe, f.at('A')); const n = m.nav!, from = n.areas.map((a) => n.center(a)).find((q) => flat(q, foe.player.pos) > 250 && flat(q, foe.player.pos) < 500 && m.world.visible(v3(q.x, q.y, q.z + 60), v3(foe.player.pos.x, foe.player.pos.y, foe.player.pos.z + 50)))!; f.put(m.me, from); for (const x of f.mates) f.put(x, m.map.spawns.find((s) => s.team === 2)!.pos); f.look(v3(foe.player.pos.x, foe.player.pos.y, foe.player.pos.z + 45));
    expect(p.talk[2]!.strength('A', m.time, 0).n).toBe(0); expect(m.call(m.me, 'foe')).toBe(true); expect(p.talk[2]!.strength('A', m.time, 0).n).toBe(1); expect(m.beacons).toHaveLength(1); expect(m.beacons[0]!.who).toBe(m.me); expect(m.beacons[0]!.kind).toBe('foe'); expect(f.said().filter((e) => e.who === m.me).map((e) => e.what)).toEqual(['foe']);
  });
  it('one who has only heard them points at the place, and that counts as well', () => { const f = new Squad(2, 3).hunt(), { m } = f, p = planOf(m); f.wait(3); const c = f.at('B'); f.put(m.me, c); f.look(v3(c.x + 100, c.y, c.z)); m.call(m.me, 'foe'); expect(p.talk[2]!.strength('B', m.time, 0).n).toBeGreaterThan(0.5); m.call(m.me, 'here'); f.wait(0.6); m.call(m.me, 'here'); expect(p.talk[2]!.strength('B', m.time, 0).bomb).toBe(true); });
  it('nobody can flood the others with words', () => { const f = new Squad(1).hunt(), { m } = f; let n = 0; for (let t = 0; t < 6; t += DT) { if (m.call(m.me, 'thanks')) n++; f.tick(); } expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(5); });
  it('nor does anybody speak who has fallen or has no side', () => { const f = new Squad(1).hunt(), { m } = f; m.me.dead = 9; expect(m.call(m.me, 'yes')).toBe(false); expect(m.point(m.me)).toBeNull(); const free = new Match(loadMap('sarai'), kitOf('qasqyr', 'tulki'), { mode: 'free', bots: 2, level: 1, goal: 9 }, 4, navOf('sarai')); expect(free.call(free.me, 'yes')).toBe(false); expect(free.point(free.me)).toBeNull(); });
});

describe('a place to which somebody points', () => {
  it('is where they look, for some seconds, and each has only one', () => {
    const f = new Squad(1).hunt(), { m } = f, e = eyePos(m.player); f.look(v3(e.x + 200, e.y + 40, m.me.player.pos.z)); const a = m.point(m.me)!; expect(a.kind).toBe('place'); expect(flat(a.p, v3(e.x + 200, e.y + 40, 0))).toBeLessThan(30); expect(f.of('beacon')).toHaveLength(1); expect(m.point(m.me), 'not at once again').toBeNull(); f.wait(1); f.look(v3(e.x + 150, e.y - 60, m.me.player.pos.z)); expect(m.point(m.me)).not.toBeNull(); expect(m.beacons).toHaveLength(1); f.wait(7); expect(m.beacons).toHaveLength(1); f.wait(1.5); expect(m.beacons).toHaveLength(0);
  });
  it('tells an enemy, the bomb and a gun from a mere place', () => {
    const f = new Squad(1).hunt(), { m, s } = f, foe = m.people.find((x) => x.team === 2)!, p = m.me.player.pos, open = m.nav!.areas.map((a) => m.nav!.center(a)).find((q) => flat(q, p) > 250 && flat(q, p) < 600 && m.world.visible(eyePos(m.player), v3(q.x, q.y, q.z + 5)) && m.world.visible(eyePos(m.player), v3(q.x, q.y, q.z + 60)))!; m.asleep = true; m.command = null; for (const x of f.mates) f.put(x, m.map.spawns.find((q) => q.team === 2)!.pos);
    f.put(foe, open); f.look(v3(open.x, open.y, open.z + 40)); expect(m.point(m.me)?.kind).toBe('foe'); f.put(foe, m.map.spawns.find((q) => q.team === 2)!.pos); f.wait(1); s.bomb.by = null; s.bomb.p = { ...open }; f.look(open); expect(m.point(m.me)?.kind).toBe('bomb'); f.wait(1); s.bomb.p = { ...m.map.spawns.find((q) => q.team === 2)!.pos }; m.loot.lay({ id: 77, w: weapon('jebe'), mag: 5, reserve: 10, p: { ...open }, yaw: 0, from: { ...open }, by: 0, age: 9 }); f.look(open); expect(m.point(m.me)?.kind).toBe('gun');
  });
  it('is nowhere when they look into the sky', () => { const f = new Squad(1).hunt(), { m } = f; m.me.pitch = -88; expect(m.point(m.me)).toBeNull(); });
});
