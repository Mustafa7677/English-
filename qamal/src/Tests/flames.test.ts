import { describe, expect, it } from 'vitest';
import { BOMB, DT } from '../Config/index.ts';
import { Blaze } from '../Game/flames.ts';
import type { AirEvent } from '../Game/airborne.ts';
import { Arena } from '../Game/arena.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { MapData } from '../Maps/types.ts';
import type { Brush } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import { launchOf } from '../Weapons/lob.ts';
import { box, floor } from './helpers.ts';
import { Pilot } from './pilot.ts';

const FIRE = weapon('molotov'), SMOKE = weapon('smoke'), LONG = FIRE.grenade!.duration + FIRE.grenade!.fade;
/** An empty plain with a few walls. */
class Yard {
  readonly a: Arena; log: (AirEvent & { t: number })[] = []; t = 0;
  constructor(...b: Brush[]) { const brushes = [floor(), ...b]; this.a = new Arena({ brushes, glass: [], bounds: { x0: -4000, y0: -4000, z0: -200, x1: 4000, y1: 4000, z1: 2000 } } as unknown as MapData); }
  readonly hear = (e: AirEvent): void => { this.log.push({ ...e, t: this.t }); };
  lob(w = FIRE, yaw = 0, pitch = 0, eye = v3(0, 0, 64)): this { this.a.air.toss(w, launchOf(this.a.world, eye, yaw, pitch, 1, v3()), null, this.hear); return this; }
  wait(sec: number): this { for (let i = 0; i < Math.round(sec / DT); i++) { this.t += DT; this.a.air.tick(this.hear); } return this; }
  of<T extends AirEvent['type']>(t: T): (Extract<AirEvent, { type: T }> & { t: number })[] { return this.log.filter((e) => e.type === t) as never; }
  fire(p: V3): Blaze { const f = new Blaze(this.a.world, p, FIRE.grenade!); for (let t = 0; t < 1.6; t += DT) f.step(DT); return f; }
}

describe('fire', () => {
  it('breaks out where the bottle meets the floor, at once, but not at a wall', () => {
    const y = new Yard(box(300, -400, 0, 320, 400, 400)).lob(FIRE, 0, 8).wait(3), b = y.of('burst'); expect(b).toHaveLength(1); expect(b[0]!.t).toBeLessThan(FIRE.grenade!.fuse); expect(b[0]!.p.z).toBeLessThan(6); expect(y.of('bounce').length).toBeGreaterThan(0); expect(y.of('blaze')).toHaveLength(1); expect(y.a.air.fires).toHaveLength(1); expect(y.a.air.shells).toHaveLength(0);
  });
  it('drops to the floor from a bottle that has flown too long, and is lost when there is none near', () => {
    const y = new Yard().lob(FIRE, 0, -62).wait(FIRE.grenade!.fuse + 0.1); expect(y.of('burst')).toHaveLength(1); expect(y.of('burst')[0]!.t).toBeCloseTo(FIRE.grenade!.fuse, 1); expect(y.of('blaze')).toHaveLength(0);
    const z = new Yard(); z.a.air.toss(FIRE, { pos: v3(0, 0, 60), vel: v3(0, 0, 330) }, null, z.hear); z.wait(FIRE.grenade!.fuse + 0.1); expect(z.of('blaze'), 'just over the floor').toHaveLength(1); expect(z.a.air.fires[0]!.pos.z).toBeLessThan(3);
  });
  it('spreads over the floor, but not through walls', () => {
    const y = new Yard(box(60, -300, 0, 76, 300, 200)), f = y.fire(v3(0, 0, 0.1)); expect(f.at(v3(0, 0, 0))).toBeGreaterThan(0.8); expect(f.at(v3(-90, 30, 0))).toBeGreaterThan(0); expect(f.at(v3(100, 0, 0)), 'behind the wall').toBe(0); expect(f.at(v3(-FIRE.grenade!.radius * 2.2, 0, 0))).toBe(0); expect(f.at(v3(0, 0, 90)), 'above it').toBe(0);
    const open = new Yard().fire(v3(0, 0, 0.1)); for (const a of [0, 90, 180, 270]) expect(open.at(v3(Math.cos(a / 57.3) * 100, Math.sin(a / 57.3) * 100, 0)), `${a}`).toBeGreaterThan(0.5);
  });
  it('begins small and grows', () => { const f = new Blaze(new Yard().a.world, v3(0, 0, 0.1), FIRE.grenade!), far = v3(105, 0, 0); for (let t = 0; t < 0.25; t += DT) f.step(DT); expect(f.at(v3())).toBeGreaterThan(0.3); expect(f.at(far)).toBe(0); for (let t = 0; t < 1.5; t += DT) f.step(DT); expect(f.at(far)).toBeGreaterThan(0.5); });
  it('goes up a step and down from a ledge, but not up onto one', () => {
    const f = new Yard(box(50, -200, 0, 200, 200, 14)).fire(v3(0, 0, 0.1)); expect(f.at(v3(90, 0, 14))).toBeGreaterThan(0); const g = new Yard(box(50, -200, 0, 200, 200, 60)); expect(g.fire(v3(0, 0, 0.1)).at(v3(90, 0, 60))).toBe(0); expect(g.fire(v3(100, 0, 60.1)).at(v3(20, 0, 0)), 'it drips down').toBeGreaterThan(0);
  });
  it('is over after its time', () => { const y = new Yard().lob(FIRE, 0, 10).wait(2.5), at = y.of('blaze')[0]!.t; y.wait(at + LONG - y.t - 0.2); expect(y.a.air.fires).toHaveLength(1); y.wait(0.4); expect(y.a.air.fires).toHaveLength(0); });
  it('goes out where smoke lies on it, and does not break out in smoke', () => {
    const y = new Yard().lob(SMOKE, 0, 8).wait(6), at = y.a.air.clouds[0]!.pos; y.a.air.toss(FIRE, { pos: v3(at.x - 30, at.y, 90), vel: v3(0, 0, -200) }, null, y.hear); y.wait(1.5); expect(y.of('burst').filter((e) => e.w === FIRE)).toHaveLength(1); expect(y.a.air.fires).toHaveLength(0);
    const z = new Yard(); z.a.air.toss(FIRE, { pos: v3(0, 0, 90), vel: v3(0, 0, -200) }, null, z.hear); z.wait(1.5); expect(z.a.air.burns(v3())).toBe(true); z.a.air.toss(SMOKE, { pos: v3(0, 0, 20), vel: v3(0, 0, -20) }, null, z.hear); z.wait(2.5); expect(z.a.air.burns(v3())).toBe(false);
  });
  it('does not burn on water', () => { const y = new Yard(box(-300, -300, 0, 300, 300, 10, C.WATER)); y.a.air.toss(FIRE, { pos: v3(0, 0, 90), vel: v3(0, 0, -200) }, null, y.hear); y.wait(3); expect(y.a.air.fires).toHaveLength(0); });
  it('is the same on a page that hears of it later', () => {
    const y = new Yard(box(60, -300, 0, 76, 300, 200)), z = new Yard(box(60, -300, 0, 76, 300, 200)), l = launchOf(y.a.world, v3(-300, 0, 64), 0, 12, 1, v3()); y.a.air.toss(FIRE, l, null, y.hear); y.wait(2.5); z.a.air.toss(FIRE, l, null, z.hear, 2.5); const a = y.a.air.fires[0]!, b = z.a.air.fires[0]!; expect(b.pos).toEqual(a.pos); expect(Math.abs(b.t - a.t)).toBeLessThan(DT * 1.5); expect(b.cells.length).toBe(a.cells.length); z.wait(9); expect(z.a.air.fires).toHaveLength(0); z.a.air.toss(FIRE, l, null, z.hear, 30); expect(z.a.air.fires).toHaveLength(0);
  });
  it('is quickly worked out', () => { const y = new Yard(), t = performance.now(); for (let i = 0; i < 20; i++) new Blaze(y.a.world, v3(i * 300, 0, 0.1), FIRE.grenade!); expect((performance.now() - t) / 20).toBeLessThan(8); });
});

describe('fire in a match', () => {
  const place = v3(-350, -1500, 0), start = (): { p: Pilot; by: Fighter; foe: Fighter; mate: Fighter } => { const p = new Pilot({ bots: 5 }).go(), by = p.m.me, foe = p.side(3 - by.team)[0]!, mate = p.side(by.team).find((f) => f !== by)!; p.m.all.forEach((f, i) => p.put(f, v3(-350 + (i % 3) * 60 - 700, -2600 + i * 60, 0))); return { p, by, foe, mate }; };
  const light = (p: Pilot, by: Fighter): Pilot => { p.m.arena.air.toss(FIRE, { pos: v3(place.x, place.y, 90), vel: v3(0, 0, -300) }, by, () => {}); return p.wait(0.6); };
  it('takes health from the others and from whoever has thrown it, whatever they wear, but not from their own side', () => {
    const { p, by, foe, mate } = start(); p.put(foe, place).put(mate, v3(place.x + 40, place.y, 0)).put(by, v3(place.x, place.y + 40, 0)); foe.armor = 100; foe.helmet = true; light(p, by); const a = foe.hp; p.wait(1); expect(a - foe.hp).toBeGreaterThan(28); expect(a - foe.hp).toBeLessThan(48); expect(foe.armor).toBe(100); expect(by.hp).toBeLessThan(75); expect(mate.hp).toBe(100);
    p.put(foe, v3(place.x - 500, place.y, 0)); const b = foe.hp; p.wait(1); expect(foe.hp).toBe(b);
  });
  it('can bring somebody down, and whoever has thrown it is told of', () => { const { p, by, foe } = start(); p.put(foe, place); light(p, by); p.wait(3); expect(foe.dead).toBeGreaterThan(0); const e = p.of('kill').find((x) => x.who === foe)!; expect([e.by, e.w?.id, e.head]).toEqual([by, 'molotov', false]); expect(by.kills).toBe(1); });
  it('ends with the round', () => { const { p, by } = start(); light(p, by); expect(p.m.air.fires).toHaveLength(1); p.m.restart(); expect(p.m.air.fires).toHaveLength(0); expect(BOMB.ready).toBeGreaterThan(1); });
});
