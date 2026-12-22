import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { C, MASK } from '../Physics/surfaces.ts';
import { sub, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { bodyOf, DUMMY, hurtDummy, newDummy, stepDummy, type Dummy, type DummyEvent } from '../Game/dummies.ts';
import { SPOTS } from '../Game/spots.ts';
import { box, floor } from './helpers.ts';

const open = (): CollisionWorld => new CollisionWorld([floor()]);
const run = (d: Dummy, w: CollisionWorld, sec: number, player: V3 = v3(9999, 0, 0)): DummyEvent[] => { const ev: DummyEvent[] = []; for (let i = 0; i < sec / DT; i++) stepDummy(d, w, player, (e) => ev.push(e)); return ev; };
/** A ray at a height, coming from a compass direction. */
const from = (d: Dummy, deg: number, z: number) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return d.hit(v3(d.pos.x + c * 200, d.pos.y + s * 200, d.pos.z + z), v3(d.pos.x - c * 200, d.pos.y - s * 200, d.pos.z + z)); };
const EAST = v3(1, 0, 0);

describe('practice dummy', () => {
  it('has a head, a chest, a belly and a post, seen from every side', () => {
    const d = newDummy(1, { x: 100, y: 50, z: 0, yaw: 30 });
    for (const side of [0, 45, 90, 200, 300]) {
      expect(from(d, side, 66)?.group).toBe('head'); expect(['chest', 'arm']).toContain(from(d, side, 50)?.group); expect(from(d, side, 35)?.group).toBe('stomach'); expect(from(d, side, 14)?.group).toBe('leg');
      expect(from(d, side, 90)).toBeNull();
    }
    expect(d.hit(v3(100, 50, 200), v3(100, 50, 0))?.n.z).toBeGreaterThan(0.8);
  });

  it('spreads its arms to both sides', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }), at = (y: number) => d.hit(v3(200, y, 52), v3(-200, y, 52))?.group;
    expect(at(18)).toBe('arm'); expect(at(-18)).toBe('arm'); expect(at(30)).toBeUndefined();
  });

  it('falls after losing all health, away from the shot, and rests on the ground', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 90 }), w = open();
    expect(hurtDummy(d, 60, 'chest', EAST)).toBe(false); expect(d.hp).toBe(40); expect(hurtDummy(d, 60, 'chest', EAST)).toBe(true); expect(d.hp).toBe(0);
    const ev = run(d, w, 1.4); expect(ev.some((e) => e.type === 'thud')).toBe(true);
    const top = d.xf.point(0, 0, 64); expect(top[0]).toBeGreaterThan(50); expect(top[2]).toBeGreaterThan(0); expect(top[2]).toBeLessThan(14); expect(Math.abs(top[1]!)).toBeLessThan(4);
  });

  it('can be shot while it falls but dies only once', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }); hurtDummy(d, 500, 'head', EAST); expect(hurtDummy(d, 500, 'head', EAST)).toBe(false);
  });

  it('stands up again with full health', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }), w = open(); hurtDummy(d, 500, 'head', EAST);
    const ev = run(d, w, DUMMY.downTime + DUMMY.riseTime + 1.5); expect(ev.some((e) => e.type === 'rise')).toBe(true); expect(d.state).toBe('up'); expect(d.hp).toBe(DUMMY.health);
    const top = d.xf.point(0, 0, 64); expect(Math.hypot(top[0]!, top[1]!)).toBeLessThan(1); expect(top[2]).toBeCloseTo(64, 0);
  });

  it('waits until nobody stands on it', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }), w = open(); hurtDummy(d, 500, 'head', EAST);
    run(d, w, 9, v3(10, 0, 0)); expect(d.state).toBe('down'); run(d, w, 2, v3(300, 0, 0)); expect(d.state).toBe('up');
  });

  it('leans against a wall instead of falling through it', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }), w = new CollisionWorld([floor(), box(30, -100, 0, 60, 100, 200)]); hurtDummy(d, 500, 'chest', EAST); run(d, w, 1.5);
    const top = d.xf.point(0, 0, 66); expect(top[0]).toBeLessThan(31); expect(top[0]).toBeGreaterThan(12); expect(top[2]).toBeGreaterThan(50);
  });

  it('sways when hit and calms down', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }), w = open(); hurtDummy(d, 30, 'chest', EAST); run(d, w, 0.1); const x = d.xf.point(0, 0, 64)[0]!; expect(x).toBeGreaterThan(1); expect(x).toBeLessThan(20); run(d, w, 3); expect(Math.abs(d.xf.point(0, 0, 64)[0]!)).toBeLessThan(0.1);
  });

  it('slides along its rail and back, and stops while it is down', () => {
    const d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0, to: [300, 0], speed: 150 }), w = open(); let far = 0, back = Infinity, fastest = 0, px = 0;
    for (let i = 0; i < 9 / DT; i++) { stepDummy(d, w, v3(9999, 0, 0), () => {}); far = Math.max(far, d.pos.x); if (i * DT > 2.5) back = Math.min(back, d.pos.x); fastest = Math.max(fastest, Math.abs(d.pos.x - px) / DT); px = d.pos.x; }
    expect(far).toBeCloseTo(300, 0); expect(back).toBeLessThan(2); expect(fastest).toBeLessThan(156); expect(fastest).toBeGreaterThan(140);
    hurtDummy(d, 500, 'head', EAST); const x = d.pos.x; run(d, w, 1); expect(d.pos.x).toBe(x);
  });

  it('is an obstacle for the player only while it stands', () => {
    const d = newDummy(4, { x: 10, y: 0, z: 5, yaw: 0 }), b = bodyOf(d)!; expect(b.mins.z).toBe(5); expect(b.maxs.x - b.mins.x).toBeGreaterThan(12); hurtDummy(d, 500, 'head', EAST); expect(bodyOf(d)).toBeNull();
  });
});

describe.each(MAP_IDS)('dummies in %s', (town) => {
  const map = loadMap(town), w = new CollisionWorld(map.brushes), all = SPOTS[town]!;
  const ends = all.flatMap((s) => (s.to ? [s, { ...s, x: s.to[0], y: s.to[1] }] : [s]));

  it('are enough to make a walk through the whole map worth it', () => {
    expect(all.length).toBeGreaterThanOrEqual(16); expect(all.filter((s) => s.to).length).toBeGreaterThanOrEqual(3);
  });
  it('stand on firm ground with room around them', () => {
    for (const s of ends) {
      const n = `${s.x},${s.y}`, t = w.sweep(v3(s.x, s.y, s.z + 40), v3(s.x, s.y, s.z - 40), 8, 8, 0, MASK.PLAYER);
      expect(t.startSolid, n).toBe(false); expect(Math.abs(t.end.z - s.z), `${n} floor at ${t.end.z.toFixed(1)}`).toBeLessThan(1.5); expect(t.normal.z, n).toBeGreaterThan(0.95);
      expect(w.overlaps(v3(s.x, s.y, s.z + 40), 15, 15, 36, MASK.PLAYER | C.DETAIL), `${n} is blocked`).toBe(false);
    }
  });
  it('slide freely from end to end', () => {
    for (const s of all) if (s.to) { const a = v3(s.x, s.y, s.z + 40), b = v3(s.to[0], s.to[1], s.z + 40), t = w.sweep(a, b, 15, 15, 36, MASK.PLAYER | C.DETAIL); expect(t.hit, `${s.x},${s.y}`).toBe(false); expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(120); }
  });
  it('do not crowd each other', () => {
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) { const d = sub(all[i]! as V3, all[j]! as V3); expect(Math.hypot(d.x, d.y), `${i} and ${j}`).toBeGreaterThan(110); }
  });
  it('greet the player right at the start', () => {
    const eye = map.spawns.filter((s) => s.team === 1).map((s) => v3(s.pos.x, s.pos.y, s.pos.z + 64))[0]!;
    expect(all.filter((s) => w.visible(eye, v3(s.x, s.y, s.z + 60)) && Math.hypot(s.x - eye.x, s.y - eye.y) < 1100).length).toBeGreaterThanOrEqual(4);
  });
});
