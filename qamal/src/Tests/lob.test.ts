import { describe, expect, it } from 'vitest';
import { DT, LOB } from '../Config/index.ts';
import type { Brush } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { foresee, launchOf, stepBody, thrown, type Body } from '../Weapons/lob.ts';
import { box, floor, ramp } from './helpers.ts';

const EYE = v3(0, 0, 64), REST = v3();
const world = (...b: Brush[]): CollisionWorld => new CollisionWorld([floor(), ...b]);
/** Lets it fly for some seconds and writes down where it has been. */
function run(b: Body, w: CollisionWorld, sec: number): V3[] { const way: V3[] = []; for (let t = 0; t < sec; t += DT) { stepBody(b, w, DT); way.push({ ...b.pos }); } return way; }

describe('a throw', () => {
  it('goes the way one looks, a little upwards, and farther with more strength', () => {
    const w = world(), far = [0, 0.5, 1].map((k) => { const b = thrown(launchOf(w, EYE, 0, 0, k, REST)); expect(b.vel.z).toBeGreaterThan(0); expect(Math.abs(b.vel.y)).toBeLessThan(1.5); const way = run(b, w, 8); expect(b.still).toBe(true); return way.at(-1)!.x; });
    expect(far[0]).toBeGreaterThan(120); expect(far[1]).toBeGreaterThan(far[0]! * 1.4); expect(far[2]).toBeGreaterThan(far[1]! * 1.4); expect(far[2]).toBeLessThan(1500);
    const up = thrown(launchOf(w, EYE, 90, -89, 1, REST)); expect(Math.hypot(up.vel.x, up.vel.y)).toBeLessThan(25); expect(up.vel.z).toBeGreaterThan(LOB.speed * 0.99);
  });
  it('takes along how the thrower moves', () => {
    const w = world(), a = launchOf(w, EYE, 0, 0, 1, REST), b = launchOf(w, EYE, 0, 0, 1, v3(200, 0, 0)), c = launchOf(w, EYE, 0, 0, 1, v3(0, -100, 0)); expect(b.vel.x - a.vel.x).toBeCloseTo(250, -1); expect(c.vel.y).toBeCloseTo(-125, -1);
  });
  it('never begins inside a wall', () => {
    const w = world(box(10, -200, 0, 60, 200, 200)), l = launchOf(w, v3(0, 0, 64), 0, 0, 1, REST); expect(l.pos.x).toBeLessThanOrEqual(10 - LOB.size + 0.05); expect(l.pos.x).toBeGreaterThan(0); const b = thrown(l); run(b, w, 5); expect(b.pos.x).toBeLessThan(10); expect(b.still).toBe(true);
  });
  it('is written down in whole steps, so that every page of a room can repeat it', () => {
    const l = launchOf(world(), v3(1.23456, 2.34567, 64.0101), 33.3, -12.7, 0.77, v3(12.3, 45.6, 0)); for (const k of ['x', 'y', 'z'] as const) { expect(l.pos[k] * 10).toBeCloseTo(Math.round(l.pos[k] * 10), 6); expect(Number.isInteger(l.vel[k])).toBe(true); }
    const w = world(box(300, -60, 0, 340, 90, 70)), a = thrown(l), b = thrown(JSON.parse(JSON.stringify(l))); run(a, w, 6); run(b, w, 6); expect(a.pos).toEqual(b.pos);
  });
});

describe('in the air', () => {
  it('jumps off a wall and off the ground, lower every time, and comes to rest', () => {
    const w = world(box(300, -400, 0, 340, 400, 400)), b = thrown(launchOf(w, EYE, 0, 0, 1, REST)); let most = 0; const way = run(b, w, 8); for (const p of way) most = Math.max(most, p.x);
    expect(most).toBeLessThan(300); expect(b.pos.x).toBeLessThan(most - 40); expect(b.still).toBe(true); expect(b.pos.z).toBeCloseTo(LOB.size, 0);
    const tops: number[] = []; for (let i = 1; i < way.length - 1; i++) if (way[i]!.z > way[i - 1]!.z && way[i]!.z >= way[i + 1]!.z) tops.push(way[i]!.z); for (let i = 1; i < tops.length; i++) expect(tops[i]).toBeLessThan(tops[i - 1]!); expect(tops.length).toBeGreaterThan(1);
    const end = { ...b.pos }; run(b, w, 1); expect(b.pos).toEqual(end);
  });
  it('tells what it meets and how hard', () => {
    const w = world(box(200, -400, 0, 240, 400, 400)), b = thrown(launchOf(w, EYE, 0, 0, 1, REST)), hits: { n: V3; speed: number }[] = []; for (let t = 0; t < 6; t += DT) stepBody(b, w, DT, (hit, speed) => { hits.push({ n: { ...hit.normal }, speed }); return false; });
    expect(hits[0]!.n.x).toBe(-1); expect(hits[0]!.speed).toBeGreaterThan(500); expect(hits.some((h) => h.n.z === 1)).toBe(true); for (const h of hits) expect(h.speed).toBeGreaterThan(0);
  });
  it('goes through a pane that breaks and loses some of its speed', () => {
    const pane = box(200, -100, 0, 202, 100, 200, C.GLASS), w = world(pane), b = thrown(launchOf(w, EYE, 0, 0, 1, REST)); let before = 0; for (let t = 0; t < 5; t += DT) { const v = Math.hypot(b.vel.x, b.vel.y); stepBody(b, w, DT, (hit) => { if (hit.brush !== pane) return false; before = v; pane.enabled = false; return true; }); if (before && b.pos.x > 210) { expect(Math.hypot(b.vel.x, b.vel.y)).toBeCloseTo(before * LOB.pane, -1); break; } } expect(before).toBeGreaterThan(0); expect(b.pos.x).toBeGreaterThan(210);
  });
  it('lies still on a slope that one can stand on, but not on a steep one', () => {
    const easy = world(ramp(0, 400, -200, 200, 100)), b = thrown({ pos: v3(200, 0, 60), vel: v3(0, 0, 0) }); run(b, easy, 4); expect(b.still).toBe(true); expect(b.pos.x).toBeGreaterThan(120); expect(b.pos.z).toBeGreaterThan(20);
    const steep = world(ramp(0, 200, -200, 200, 400)), c = thrown({ pos: v3(100, 0, 220), vel: v3(0, 0, 0) }); run(c, steep, 6); expect(c.still).toBe(true); expect(c.pos.x).toBeLessThan(0);
  });
  it('is slowed down by water and sinks to the bottom of it', () => {
    const w = world(box(100, -300, 0, 900, 300, 40, C.WATER)), b = thrown(launchOf(w, EYE, 0, 0, 1, REST)); let into = 0; for (let t = 0; t < 6; t += DT) stepBody(b, w, DT, (hit, speed) => { if (hit.contents & C.WATER) { expect(into).toBe(0); into = speed; } return false; });
    expect(into).toBeGreaterThan(50); expect(b.still).toBe(true); expect(b.pos.z).toBeCloseTo(LOB.size, 0); expect(b.pos.x).toBeLessThan(850);
  });
});

describe('looking ahead', () => {
  it('knows the end of a throw before it is thrown, and breaks nothing', () => {
    const pane = box(200, -100, 0, 202, 100, 200, C.GLASS), w = world(pane, box(500, -400, 0, 540, 400, 400)), l = launchOf(w, EYE, 0, -10, 1, REST), end = foresee(l, w, 1.6).pos; expect(pane.enabled).toBe(true); expect(end.x).toBeGreaterThan(210); expect(l.pos).toEqual(launchOf(w, EYE, 0, -10, 1, REST).pos);
    const b = thrown(l); for (let i = 0; i < Math.round(1.6 / DT); i++) stepBody(b, w, DT, (hit) => { if (hit.brush !== pane) return false; pane.enabled = false; return true; }); expect(b.pos).toEqual(end);
    expect(foresee(l, w, 9, true).still).toBe(true); expect(foresee(l, w, 9, true).age).toBeLessThan(7);
  });
});
