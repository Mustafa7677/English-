import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { AGAIN, Match, SAFE, type Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { len2D, v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { eyePos, newMoveState } from '../Player/moveState.ts';
import { navOf } from './helpers.ts';

/** Plays a match without a screen. The bots stand still unless they are woken. */
class Pilot {
  m: Match; log: GameEvent[] = []; yaw = 90; pitch = 0; private prev = 0;
  constructor(rules: Partial<Rules> = {}, primary = 'qasqyr', seed = 3) { this.m = new Match(loadMap('sarai'), [primary, 'tulki', 'qanjar'], { mode: 'free', bots: 3, level: 1, goal: 25, ...rules }, seed, navOf('sarai')); this.m.asleep = true; this.m.emit = (e) => this.log.push(e); this.m.me.safe = 0; for (const f of this.m.people) f.safe = 0; }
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
