import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import { AGAIN, Match, SAFE, type Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { len2D, v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { eyePos, newMoveState } from '../Player/moveState.ts';
import { KIND } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { navOf } from './helpers.ts';

/** Plays a match without a screen. The bots stand still unless they are woken. */
class Pilot {
  m: Match; log: GameEvent[] = []; yaw = 90; pitch = 0; private prev = 0;
  constructor(rules: Partial<Rules> = {}, primary = 'qasqyr', seed = 3) { this.m = new Match(loadMap('sarai'), kitOf(primary, 'tulki'), { mode: 'free', bots: 3, level: 1, goal: 25, ...rules }, seed, navOf('sarai')); this.m.asleep = true; this.m.emit = (e) => this.log.push(e); this.m.me.safe = 0; for (const f of this.m.people) f.safe = 0; }
  tick(buttons = 0, n = 1): this { for (let i = 0; i < n; i++) { this.m.tick({ buttons, pressed: buttons & ~this.prev, yaw: this.yaw, pitch: this.pitch, select: null }); this.prev = buttons; } return this; }
  wait(sec: number, buttons = 0): this { return this.tick(buttons, Math.ceil(sec / DT)); }
  put(f: Fighter, x: number, y: number, z: number, yaw = 90): this { Object.assign(f.player, newMoveState(v3(x, y, z))); f.yaw = yaw; f.pitch = 0; return this; }
  look(p: V3): this { const e = eyePos(this.m.player), a = vecToAngles(v3(p.x - e.x, p.y - e.y, p.z - e.z)); this.yaw = a.yaw; this.pitch = a.pitch; return this; }
  at(f: Fighter, up = 50): this { const p = f.player.pos; return this.look(v3(p.x, p.y, p.z + up)); }
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e) => e.type === t) as never; }
}
/** Both stand in the yard of the attackers, 260 HU apart, with nothing between. */
const duel = (rules: Partial<Rules> = {}, primary = 'qasqyr'): { p: Pilot; foe: Fighter } => { const p = new Pilot({ bots: 1, ...rules }, primary), foe = p.m.people[0]!; p.put(p.m.me, -350, -1640, 0.1).put(foe, -350, -1380, 0.1, -90).wait(1.2); return { p, foe }; };

describe('a match', () => {
  it('fills up with people of different names who stand on firm ground, apart from each other', () => {
    const { m } = new Pilot({ bots: 7 }).wait(0.5); expect(m.people).toHaveLength(7); expect(new Set(m.people.map((f) => f.name)).size).toBe(7); const all = [m.me, ...m.people]; expect(new Set(all.map((f) => f.id)).size).toBe(8);
    for (const f of all) { expect(f.player.onGround, f.name).toBe(true); expect(f.hp).toBe(100); for (const o of all) if (o !== f) expect(Math.hypot(o.player.pos.x - f.player.pos.x, o.player.pos.y - f.player.pos.y), `${f.name} ${o.name}`).toBeGreaterThan(40); }
  });

  it('takes health from the one who is hit, more from the head', () => {
    const { p, foe } = duel(); p.at(foe).tick(B.FIRE); const h = p.of('hit'); expect(h).toHaveLength(1); expect(h[0]).toMatchObject({ id: foe.id, killed: false }); expect(foe.hp).toBe(100 - h[0]!.damage); expect(h[0]!.damage).toBeGreaterThan(25);
    const q = duel(); q.p.at(q.foe, 66).tick(B.FIRE); expect(q.p.of('hit')[0]).toMatchObject({ group: 'head', killed: true }); expect(q.foe.dead).toBeGreaterThan(0); expect(q.p.of('kill')[0]).toMatchObject({ who: q.foe, by: q.p.m.me, head: true });
  });

  it('counts who brought down whom, and lets the fallen come back whole and somewhere else', () => {
    const { p, foe } = duel(); p.at(foe).wait(0.8, B.FIRE); expect(foe.dead).toBeGreaterThan(0); expect(p.m.me.kills).toBe(1); expect(foe.deaths).toBe(1); expect(p.of('kill')).toHaveLength(1); const was = { ...foe.player.pos };
    p.at(foe).tick(B.FIRE, 5); expect(p.of('kill')).toHaveLength(1); p.wait(AGAIN + 0.2); expect(foe.dead).toBe(0); expect(foe.hp).toBe(100); expect(foe.safe).toBeGreaterThan(0); expect(Math.hypot(foe.player.pos.x - was.x, foe.player.pos.y - was.y)).toBeGreaterThan(300); expect(p.of('revive').at(-1)).toMatchObject({ who: foe });
  });

  it('wounds the player, says where it came from, and brings the player back after a fall', () => {
    const { p, foe } = duel(); const m = p.m; m.shoot(foe, v3(-350, -1380, 50), v3(0, -1, 0)); expect(m.hp).toBeLessThan(100); expect(p.of('hurt')[0]!.from).toMatchObject({ x: foe.player.pos.x }); while (m.dead <= 0) m.shoot(foe, v3(-350, -1380, 50), v3(0, -1, 0)); expect(p.of('died')).toHaveLength(1); expect(foe.kills).toBe(1); expect(m.me.deaths).toBe(1);
    p.wait(AGAIN + 0.1); expect(m.dead).toBe(0); expect(m.hp).toBe(100); expect(p.of('spawn')).toHaveLength(1);
  });

  it('protects those who have just come back, until they fire', () => {
    const { p, foe } = duel(); p.m.me.safe = SAFE; p.m.shoot(foe, v3(-350, -1380, 50), v3(0, -1, 0)); expect(p.m.hp).toBe(100); p.at(foe).tick(B.FIRE); expect(p.m.me.safe).toBe(0); p.m.shoot(foe, v3(-350, -1380, 50), v3(0, -1, 0)); expect(p.m.hp).toBeLessThan(100);
  });

  it('heals after a pause', () => { const { p, foe } = duel(); p.m.shoot(foe, v3(-350, -1380, 50), v3(0, -1, 0)); const low = p.m.hp; p.wait(2); expect(p.m.hp).toBe(low); p.wait(10); expect(p.m.hp).toBe(100); });

  it('forms two sides of nearly the same size, whose members cannot hurt each other', () => {
    const p = new Pilot({ mode: 'teams', bots: 5 }), all = [p.m.me, ...p.m.people], side = (t: number): Fighter[] => all.filter((f) => f.team === t); expect(side(1)).toHaveLength(3); expect(side(2)).toHaveLength(3); expect(side(2)[0]!.look).not.toBe(side(1)[0]!.look);
    const friend = side(p.m.me.team).find((f) => f !== p.m.me)!, foe = all.find((f) => f.team !== p.m.me.team)!; for (const f of all) if (f !== p.m.me && f !== friend) p.put(f, 180, 1300, 96); p.put(p.m.me, -350, -1640, 0.1).put(friend, -350, -1380, 0.1, -90).wait(1.2).at(friend).wait(0.8, B.FIRE); expect(friend.hp).toBe(100); expect(p.of('hit')).toHaveLength(0);
    p.put(friend, 180, 1240, 96).put(foe, -350, -1380, 0.1, -90).wait(0.3).at(foe).wait(0.8, B.FIRE); expect(foe.dead).toBeGreaterThan(0); expect(p.m.sides).toEqual([1, 0]);
  });

  it('stands together against the bots in the mode for that', () => { const p = new Pilot({ mode: 'together', bots: 4 }); expect(p.m.people.every((f) => f.team !== p.m.me.team)).toBe(true); expect(new Set(p.m.people.map((f) => f.team)).size).toBe(1); });

  it('ends a round at the goal, shows the result for a while and begins anew', () => {
    const { p, foe } = duel({ goal: 1 }); p.at(foe).wait(0.8, B.FIRE); expect(p.m.phase).toBe('end'); expect(p.m.winner).toBe(p.m.me); expect(p.of('round')[0]).toMatchObject({ phase: 'end' }); const x = p.m.player.pos.x; p.wait(1, B.FWD | B.LEFT); expect(p.m.player.pos.x).toBeCloseTo(x, 0);
    p.wait(12); expect(p.m.phase).toBe('play'); expect(p.m.me.kills).toBe(0); expect(p.m.people[0]!.deaths).toBe(0); expect(p.of('round').at(-1)).toMatchObject({ phase: 'play' });
  });

  it('lets a blade cut a person, worse from behind', () => {
    const { p, foe } = duel(); p.m.give('qanjar'); p.put(p.m.me, -350, -1420, 0.1).at(foe).wait(0.9); p.wait(0.3, B.FIRE); const front = 100 - foe.hp; expect(front).toBeGreaterThan(20); foe.hp = 100; foe.yaw = 90; p.wait(0.6).tick(B.ALT).wait(0.6); expect(foe.dead).toBeGreaterThan(0);
  });

  it('tells what others do, so that it can be seen and heard', () => {
    const { p, foe } = duel(); p.m.asleep = false; p.m.command = (f) => ({ buttons: f === foe ? B.FIRE | B.LEFT : 0, pressed: f === foe && p.m.time % 1 < DT * 2 ? B.FIRE : 0, yaw: 90, pitch: 0, select: null }); p.wait(1.5); const mine = p.of('person').filter((e) => e.who === foe).map((e) => e.e.type); expect(mine).toContain('shot'); expect(mine).toContain('footstep');
  });

  it('never puts people back where an enemy sees them, if there is any other place', () => {
    const p = new Pilot({ bots: 3 }), m = p.m; let seen = 0; for (let i = 0; i < 40; i++) { const f = m.people[i % 3]!; m.hurt(f, 500, m.me, 'chest', m.arms.items[0]!.w, v3(1, 0, 0)); p.wait(AGAIN + 0.05); expect(f.dead).toBe(0); if (m.world.visible(eyePos(f.player), eyePos(m.player))) seen++; expect(len2D(v3(f.player.pos.x - m.player.pos.x, f.player.pos.y - m.player.pos.y))).toBeGreaterThan(400); f.safe = 0; m.me.kills = 0; } expect(seen).toBeLessThan(3);
  });
});

describe('grenades in a match', () => {
  const HE = weapon('he'), FLASH = weapon('flash'), SMOKE = weapon('smoke'), down = v3(0, 0, 0);
  /** Lets one burst at a place at once. */
  const burst = (p: Pilot, by: Fighter, w: typeof HE, at: V3): void => { p.m.arena.air.toss({ ...w, grenade: { ...w.grenade!, fuse: DT } }, { pos: at, vel: down }, by, () => {}); p.tick(); };

  it('come back with every life, for everybody', () => {
    const { p, foe } = duel(), left = (f: Fighter): Record<string, number> => Object.fromEntries(f.arms.items.filter((i) => i.w.grenade).map((i) => [i.w.id, i.mag])), all = { he: 1, flash: 2, smoke: 1 }; for (const f of [p.m.me, foe]) { expect(left(f), f.name).toEqual(all); for (const i of f.arms.items) if (i.w.grenade) i.mag = 0; p.m.hurt(f, 200, null, 'chest', null, v3(1, 0, 0)); } p.wait(AGAIN + 0.2); for (const f of [p.m.me, foe]) expect(left(f), f.name).toEqual(all);
  });
  it('fly where the thrower looks, and everybody can see and hear them', () => {
    const { p } = duel(), n = HE.n; p.yaw = 90; p.pitch = 10; p.m.tick({ buttons: 0, pressed: 0, yaw: 90, pitch: 10, select: KIND + n }); p.wait(0.9); p.wait(0.6, B.FIRE).tick(0, 20); expect(p.of('throw')).toHaveLength(1); const s = p.m.air.shells[0]!; expect(s.by).toBe(p.m.me); expect(s.w).toBe(HE); expect(s.body.vel.y).toBeGreaterThan(400); p.wait(2); const b = p.of('burst'); expect(b).toHaveLength(1); expect(b[0]!.by).toBe(p.m.me); expect(p.of('bounce').length).toBeGreaterThan(0); expect(p.m.me.arms.items.find((i) => i.w === HE)!.mag).toBe(0);
  });
  it('wound enemies near by, and the thrower hears of it', () => {
    const { p, foe } = duel(), at = { ...foe.player.pos }; burst(p, p.m.me, HE, v3(at.x + 60, at.y + 125, 4)); const h = p.of('hit'); expect(h).toHaveLength(1); expect(h[0]).toMatchObject({ id: foe.id, killed: false, group: 'chest' }); expect(foe.hp).toBe(100 - h[0]!.damage); expect(foe.hp).toBeLessThan(50); expect(p.m.hp).toBe(100);
    foe.hp = 20; burst(p, p.m.me, HE, v3(at.x + 60, at.y + 125, 4)); expect(foe.dead).toBeGreaterThan(0); expect(p.m.me.kills).toBe(1); expect(p.of('kill')[0]).toMatchObject({ who: foe, by: p.m.me, head: false }); expect(p.of('kill')[0]!.w!.id).toBe('he'); expect(p.of('kill')[0]!.dir.x).toBeLessThan(0);
  });
  it('tell the wounded where they burst', () => { const { p, foe } = duel(), me = { ...p.m.player.pos }; burst(p, foe, HE, v3(me.x + 120, me.y, 4)); const h = p.of('hurt')[0]!; expect(h.from!.x).toBeCloseTo(me.x + 120, 0); expect(h.from!.y).toBeCloseTo(me.y, 0); });
  it('spare friends but not whoever threw them, and nobody wins by that', () => {
    const p = new Pilot({ mode: 'teams', bots: 3 }), mate = p.m.people.find((f) => f.team === p.m.me.team)!; p.put(p.m.me, -350, -1640, 0.1).put(mate, -350, -1600, 0.1).wait(1.2); burst(p, p.m.me, HE, v3(-350, -1560, 4)); expect(mate.hp).toBe(100); expect(p.m.hp).toBeLessThan(80); expect(p.of('hit')).toHaveLength(0);
    p.m.me.hp = 10; burst(p, p.m.me, HE, v3(-350, -1610, 4)); expect(p.m.dead).toBeGreaterThan(0); expect(p.m.me.kills).toBe(0); expect(p.m.me.deaths).toBe(1); expect(p.m.sides).toEqual([0, 0]);
  });
  it('do nothing to somebody behind a wall or just come back', () => { const { p, foe } = duel(), at = { ...foe.player.pos }; foe.safe = 1; burst(p, p.m.me, HE, v3(at.x + 60, at.y, 4)); expect(foe.hp).toBe(100); foe.safe = 0; burst(p, p.m.me, HE, v3(at.x, at.y, -40)); expect(foe.hp).toBe(100); });
  it('blind enemies who look at them, and the thrower, but no friends', () => {
    const { p, foe } = duel(); foe.yaw = -90; p.yaw = 90; burst(p, p.m.me, FLASH, v3(-350, -1500, 40)); expect(foe.blind).toBeGreaterThan(3); expect(p.m.blind).toBeGreaterThan(3); p.wait(1); expect(p.m.blind).toBeLessThan(3.7); p.wait(FLASH.grenade!.duration); expect(p.m.blind).toBe(0); expect(foe.blind).toBe(0);
    const q = new Pilot({ mode: 'teams', bots: 3 }), mate = q.m.people.find((f) => f.team === q.m.me.team)!; q.put(q.m.me, -350, -1640, 0.1).put(mate, -300, -1640, 0.1).wait(0.1); burst(q, q.m.me, FLASH, v3(-330, -1500, 40)); expect(mate.blind).toBe(0); q.m.hurt(q.m.me, 200, null, 'chest', null, v3(1, 0, 0)); q.wait(AGAIN + 0.1); expect(q.m.blind).toBe(0);
  });
  it('blind nobody for longer because they have fallen', () => { const { p } = duel(); p.yaw = 90; burst(p, p.m.me, FLASH, v3(-350, -1500, 40)); expect(p.m.blind).toBeGreaterThan(3); p.m.me.dead = Infinity; p.wait(6); expect(p.m.me.dead).toBe(Infinity); expect(p.m.blind).toBe(0); });
  it('blind the player less when the eyes are shaded', () => { const { p } = duel(); p.yaw = 90; p.m.shade = 0.25; burst(p, p.m.me, FLASH, v3(-350, -1500, 40)); expect(p.m.blind).toBeGreaterThan(0.5); expect(p.m.blind).toBeLessThan(FLASH.grenade!.duration * 0.25 + 0.01); });
  it('fill the air with smoke that ends with the round', () => { const { p } = duel(); burst(p, p.m.me, { ...SMOKE, grenade: { ...SMOKE.grenade!, trigger: 'rest' } }, v3(-350, -1500, 2.05)); p.wait(6); expect(p.of('cloud')).toHaveLength(1); expect(p.m.air.clouds).toHaveLength(1); expect(p.m.air.sees(v3(-350, -1640, 60), v3(-350, -1380, 60))).toBe(false); p.m.restart(); expect(p.m.air.clouds).toHaveLength(0); });
  it('break the panes around them', () => { const p = new Pilot({ bots: 0 }), near = (i: number): V3 | undefined => { const pane = p.m.map.glass[i]!, c = pane.corners.reduce((a, q) => v3(a.x + q.x / 4, a.y + q.y / 4, a.z + q.z / 4), v3()); return [60, -60].map((d) => v3(c.x + pane.n.x * d, c.y + pane.n.y * d, c.z)).find((q) => !p.m.world.contentsAt(q)); }, g = p.m.map.glass.findIndex((x, i) => x.breakable && near(i)); expect(p.m.arena.broken & (1 << g)).toBe(0); burst(p, p.m.me, HE, near(g)!); expect(p.m.arena.broken & (1 << g)).not.toBe(0); expect(p.of('glass').length).toBeGreaterThan(0); });
});
