import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import type { AirEvent } from '../Game/airborne.ts';
import { Arena } from '../Game/arena.ts';
import { Practice } from '../Game/practice.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { angleVectors, dist, v3 } from '../Physics/vec.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import { recoilAt, weapon, WEAPONS } from '../Weapons/defs.ts';
import { launchOf, wayOf } from '../Weapons/lob.ts';
import { cutBy, ringAt, strokes } from '../UI/arcMath.ts';
import { boxOf, Burst, HELD_IN, learns, sprayOf } from '../UI/sprayMath.ts';

const TOWN = loadMap('sarai'), EYE = v3(-350, -1640, 64);

describe('the way of a grenade', () => {
  it.each(['he', 'flash', 'smoke', 'molotov', 'decoy'])('of the kind %s is foreseen to the place where it goes off', (id) => {
    const w = weapon(id), a = new Arena(TOWN), log: AirEvent[] = [], hear = (e: AirEvent): void => { log.push(e); }, from = launchOf(a.world, EYE, 80, -14, 1, v3(60, 0, 0)), way = wayOf(from, a.world, w.grenade!); a.air.toss(w, from, null, hear);
    const there = (): (AirEvent & { p: { x: number; y: number; z: number } }) | undefined => log.find((e) => e.type === 'burst' || e.type === 'lure') as never; for (let i = 0; i < 64 * 12 && !there(); i++) a.air.tick(hear);
    expect(dist(way.end, there()!.p)).toBeLessThan(0.5); expect(way.points.at(-1)).toEqual(way.end); expect(way.points[0]).toEqual(from.pos); const met = log.filter((e) => e.type === 'bounce'); expect(way.hops).toHaveLength(met.length); met.forEach((e, i) => expect(dist(e.p, way.hops[i]!)).toBeLessThan(0.5)); if (id !== 'molotov') expect(met.length).toBeGreaterThan(0);
  });
  it('is made of points that lie close to each other, so that it can be drawn', () => { const a = new Arena(TOWN), { points } = wayOf(launchOf(a.world, EYE, 80, -14, 1, v3()), a.world, weapon('smoke').grenade!); for (let i = 1; i < points.length; i++) expect(dist(points[i]!, points[i - 1]!)).toBeLessThan(60); expect(points.length).toBeLessThan(220); });
  it('is asked for only while the pin is out, and is the way that it then takes', () => {
    const g = new Practice(TOWN, ['qasqyr', 'tulki', 'qanjar', 'he']), go = (buttons: number, sec: number, select: number | null = null): void => { let was = 0; for (let i = 0; i < Math.round(sec / DT); i++) { g.tick({ buttons, pressed: buttons & ~was, select: i ? null : select, yaw: 100, pitch: -10 }); was = buttons; } };
    go(0, 1.5); expect(g.plan).toBeNull(); go(0, 1.5, 4); expect(g.arms.phase).toBe('ready'); expect(g.plan).toBeNull(); go(B.FIRE, 1.2); expect(g.arms.phase).toBe('held'); const far = g.plan!; expect(far.w.id).toBe('he'); expect(far.from).toEqual(launchOf(g.world, v3(g.player.pos.x, g.player.pos.y, g.player.pos.z + 64), 100, -10, 1, g.player.vel));
    go(B.ALT, 1); const near = g.plan!; expect(near.from.vel.y).toBeLessThan(far.from.vel.y * 0.7); let last = near; for (let i = 0; i < 64 && !g.air.shells.length; i++) { last = g.plan ?? last; go(0, DT); } expect(g.air.shells[0]!.from).toEqual(last.from); expect(g.plan).toBeNull();
  });
});

describe('a line in the picture', () => {
  const cam = (yaw = 0, pitch = 0): CameraState => ({ x: 0, y: 0, z: 64, yaw, pitch, roll: 0, fov: 60, viewFov: 60 });
  it('goes through the places where its points are seen', () => { const [l] = strokes(cam(), 2, [v3(100, 0, 64), v3(200, 0, 64), v3(200, -50, 64)]); expect(l).toHaveLength(3); expect(l![0]![0]).toBeCloseTo(0.5, 6); expect(l![0]![1]).toBeCloseTo(0.5, 6); expect(l![2]![0]).toBeGreaterThan(0.5); expect(l![2]![1]).toBeCloseTo(0.5, 6); });
  it('ends just before the eye where it runs on behind it', () => {
    const l = strokes(cam(), 2, [v3(200, 0, 0), v3(100, 0, 0), v3(-100, 0, 0), v3(-100, 300, 0), v3(100, 300, 0), v3(200, 300, 0)]); expect(l).toHaveLength(2); expect(l[0]).toHaveLength(3); expect(l[1]).toHaveLength(3); for (const s of l) for (const [x, y] of s) { expect(Number.isFinite(x)).toBe(true); expect(Number.isFinite(y)).toBe(true); } expect(l[0]![2]![1]).toBeGreaterThan(1); expect(l[1]![0]![0]).toBeLessThan(0);
    expect(strokes(cam(180), 2, [v3(100, 0, 0), v3(200, 0, 0)])).toEqual([]);
  });
  it('is cut where it goes behind something, without a gap', () => {
    const p = Array.from({ length: 6 }, (_, i) => v3(i * 10, 0, 0)), x = (l: { x: number }[][]): number[][] => l.map((s) => s.map((q) => q.x / 10)), of = (...o: number[]): ReturnType<typeof cutBy> => cutBy(p, o.map((n) => n > 0));
    expect(x(of(1, 1, 1, 1, 1, 1).open)).toEqual([[0, 1, 2, 3, 4, 5]]); expect(of(1, 1, 1, 1, 1, 1).hidden).toEqual([]); const c = of(1, 1, 0, 0, 1, 1); expect(x(c.open)).toEqual([[0, 1], [3, 4, 5]]); expect(x(c.hidden)).toEqual([[1, 2, 3]]); const d = of(0, 0, 0, 1, 0, 0); expect(x(d.hidden)).toEqual([[0, 1, 2], [3, 4, 5]]); expect(x(d.open)).toEqual([[2, 3]]); expect(cutBy([], [])).toEqual({ open: [], hidden: [] });
  });
  it('closes a ring on the ground', () => { const r = ringAt(v3(300, 0, 2), 144); expect(r[0]).toEqual(r.at(-1)); expect(r.length).toBeGreaterThan(20); for (const p of r) { expect(Math.hypot(p.x - 300, p.y)).toBeCloseTo(144, 4); expect(p.z).toBe(2); } });
});

describe('holding a gun down', () => {
  const Q = weapon('qasqyr'), out: [number, number] = [0, 0], fire = (b: Burst, n: number, hand: (up: number, left: number) => [number, number], from = 0): void => { for (let i = from; i < from + n; i++) { recoilAt(Q, i, out); const [pitch, yaw] = hand(out[0], out[1]), at = { yaw: 170 + yaw, pitch: 5 + pitch }; b.fire(Q, i, at, angleVectors(at.pitch - out[0], at.yaw + out[1]).fwd); } };
  it('is learned with guns that go on firing', () => { expect(learns(Q)).toBe(true); expect(learns(weapon('tulki'))).toBe(false); expect(learns(weapon('jebe'))).toBe(false); expect(learns(weapon('ayu'))).toBe(false); expect(learns(weapon('he'))).toBe(false); expect(WEAPONS.filter(learns).length).toBeGreaterThan(9); });
  it('has a point for every round, to the right and up', () => { const p = sprayOf(Q); expect(p).toHaveLength(30); expect(p[0]).toEqual([0, 0]); recoilAt(Q, 9, out); expect(p[9]![0]).toBeCloseTo(-out[1], 9); expect(p[9]![1]).toBeCloseTo(out[0], 9); });
  it('has a frame with room for all of it and for the ring in which the rounds should stay', () => { for (const w of WEAPONS.filter(learns)) { const b = boxOf(w); expect(b.x).toBeLessThanOrEqual(-HELD_IN); expect(b.y).toBeLessThanOrEqual(-HELD_IN); expect(b.x + b.w).toBeGreaterThanOrEqual(HELD_IN); for (const [x, y] of sprayOf(w)) { expect(x).toBeGreaterThan(b.x); expect(x).toBeLessThan(b.x + b.w); expect(y).toBeGreaterThan(b.y); expect(y).toBeLessThan(b.y + b.h); } } });
  it('shows the pattern itself if the hand does nothing', () => { const b = new Burst(); fire(b, 20, () => [0, 0]); const p = sprayOf(Q); expect(b.shots).toHaveLength(20); b.shots.forEach(([x, y], i) => { expect(x).toBeCloseTo(p[i]![0], 1); expect(y).toBeCloseTo(p[i]![1], 1); }); expect(b.place).toBe(19); expect(b.share).toBeLessThan(0.3); });
  it('shows a heap at the first place if the hand goes the other way', () => { const b = new Burst(); fire(b, 20, (up, left) => [up, -left]); for (const [x, y] of b.shots) expect(Math.hypot(x, y)).toBeLessThan(0.3); expect(b.share).toBe(1); });
  it('begins anew with the first round of the next burst, and with another gun', () => { const b = new Burst(); fire(b, 8, () => [0, 0]); fire(b, 3, () => [0, 40]); expect(b.shots).toHaveLength(3); expect(b.shots[0]![0]).toBeCloseTo(0, 6); fire(b, 4, () => [0, 0], 3); expect(b.shots).toHaveLength(7); b.fire(weapon('ara'), 5, { yaw: 0, pitch: 0 }, angleVectors(0, 0).fwd); expect(b.shots).toHaveLength(1); });
});
