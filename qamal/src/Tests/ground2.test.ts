import { describe, expect, it } from 'vitest';
import { Xf } from '../Animation/xf.ts';
import { DT, LOB } from '../Config/index.ts';
import { glowOf, Tongues } from '../Effects/tongues.ts';
import { Blaze } from '../Game/flames.ts';
import { DOWN, type Thing } from '../Game/loot.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { norm, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { lie, sizeOf, type Size } from '../Rendering/lying.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';
import { floor } from './helpers.ts';

const UP = v3(0, 0, 1), P = v3(120, -40, 8), thing = (id: string | null, o: Partial<Thing> = {}): Thing => ({ id: 4, w: id ? weapon(id) : null, mag: 0, reserve: 0, p: P, yaw: 30, from: v3(100, -60, 48), by: 1, age: 9, ...o });
/** All corners of the box around a model where it lies. */
const corners = (s: Size, x: Xf, k = 1): V3[] => [s.x0, s.x1].flatMap((a) => [s.y0, s.y1].flatMap((b) => [s.z0, s.z1].map((c) => { const q = x.point(a * k, b * k, c * k); return v3(q[0], q[1], q[2]); })));

describe('things on the ground', () => {
  it('lie flat on it, on one side, with their middle at their place', () => {
    for (const w of [...WEAPONS.filter((x) => x.id !== 'resonator' && x.id !== 'qanjar').map((x) => x.id), 'kit']) for (const id of [4, 5]) for (const k of [1, 1.6]) {
      const s = sizeOf(weaponModel(w, 1)), at = lie(s, thing(w === 'kit' ? null : w, { id }), UP, 9, k, new Xf()), c = corners(s, at, k), low = Math.min(...c.map((q) => q.z)), high = Math.max(...c.map((q) => q.z)); expect(low - P.z, w).toBeGreaterThan(-0.05); expect(low - P.z, w).toBeLessThan(0.3); expect(high - low, w).toBeCloseTo((s.y1 - s.y0) * k, 1);
      for (const a of ['x', 'y'] as const) { const l = c.map((q) => q[a]); expect((Math.min(...l) + Math.max(...l)) / 2, w).toBeCloseTo(P[a], 1); }
    }
  });
  it('point where they were let go, and not all with the same side up', () => { const s = sizeOf(weaponModel('qasqyr', 1)), a = lie(s, thing('qasqyr'), UP, 9, 1, new Xf()), d = a.dir(1, 0, 0); expect((Math.atan2(d[1]!, d[0]!) * 180) / Math.PI).toBeCloseTo(30, 1); const up = (id: number): number => lie(s, thing('qasqyr', { id }), UP, 9, 1, new Xf()).dir(0, 1, 0)[2]!; expect(up(4) * up(5)).toBeCloseTo(-1, 3); });
  it('lean with a slope', () => { const n = norm(v3(0.4, 0, 1)), s = sizeOf(weaponModel('sunqar', 1)), a = lie(s, thing('sunqar'), n, 9, 1, new Xf()), d = a.dir(0, 1, 0), low = Math.min(...corners(s, a).map((q) => (q.x - P.x) * n.x + (q.y - P.y) * n.y + (q.z - P.z) * n.z)); expect(Math.abs(d[0]! * n.x + d[1]! * n.y + d[2]! * n.z)).toBeCloseTo(1, 3); expect(low).toBeGreaterThan(-0.05); expect(low).toBeLessThan(0.3); });
  it('come out of the hand in an arc and turn over on the way', () => {
    const s = sizeOf(weaponModel('qasqyr', 1)), t = thing('qasqyr'), mid = (age: number): V3 => { const c = corners(s, lie(s, t, UP, age, 1, new Xf())); return v3(c.reduce((n, q) => n + q.x, 0) / 8, c.reduce((n, q) => n + q.y, 0) / 8, c.reduce((n, q) => n + q.z, 0) / 8); }; const a = mid(0), b = mid(DOWN), c = mid(9); expect(Math.hypot(a.x - t.from.x, a.y - t.from.y, a.z - t.from.z)).toBeLessThan(0.1); expect(Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z)).toBeLessThan(0.1); expect(mid(DOWN * 0.3).z, 'thrown up a little').toBeGreaterThan(t.from.z - 6);
    let far = 0, turned = 0; const one = (age: number): Xf => lie(s, t, UP, age, 1, new Xf()); for (let k = 0; k < 40; k++) { const p = mid((k / 40) * DOWN), q = mid(((k + 1) / 40) * DOWN), e = one((k / 40) * DOWN).dir(0, 1, 0); far = Math.max(far, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)); if (Math.abs(e[2]!) < 0.5) turned++; } expect(far, 'no jump').toBeLessThan(6); expect(turned).toBeGreaterThan(4);
  });
});

describe('the look of fire', () => {
  const W = new CollisionWorld([floor()]), burn = (sec: number, def = weapon('molotov').grenade!): Blaze => { const b = new Blaze(W, v3(0, 0, 0.1), def); for (let t = 0; t < sec; t += DT) b.step(DT); return b; };
  it('has tongues over every spot that burns, low where it has just come, none where it is out', () => {
    const f = burn(2), t = new Tongues(600), n = t.write([f], 2); expect(n).toBeGreaterThan(f.cells.length * 1.6); for (let i = 0; i < n; i++) { const x = t.a[i * 4]!, y = t.a[i * 4 + 1]!; expect(Math.min(...f.cells.map((c) => Math.hypot(c.p.x - x, c.p.y - y)))).toBeLessThan(LOB.flame); expect(t.b[i * 4]!).toBeGreaterThan(4); expect(t.b[i * 4]!).toBeLessThan(90); }
    const young = new Tongues(600), m = young.write([burn(0.2)], 2); expect(m).toBeGreaterThan(0); expect(m).toBeLessThan(n / 2); for (const c of f.cells.slice(0, 40)) c.out = true; expect(t.write([f], 2)).toBeLessThanOrEqual((f.cells.length - 40) * 2); for (const c of f.cells) c.out = true; expect(t.write([f], 2)).toBe(0); expect(t.write([], 2)).toBe(0);
  });
  it('stays the same from picture to picture, so that nothing jumps, and within its room', () => { const f = burn(2), a = new Tongues(600), b = new Tongues(600); a.write([f], 2); b.write([f], 2); expect([...a.a.slice(0, 80)]).toEqual([...b.a.slice(0, 80)]); const tight = new Tongues(50); expect(tight.write([f, burn(1)], 3)).toBe(50); });
  it('puts a small tongue on the rag of a bottle, after those of the fires, and only while there is room', () => {
    const f = burn(2), t = new Tongues(600), n = t.write([f], 2), foot = [...t.a.slice(0, n * 4)], m = t.torch(v3(10, 20, 60), 8, 1.5, n); expect(m).toBe(n + 1); expect([...t.a.slice(0, n * 4)]).toEqual(foot); expect([...t.a.slice(n * 4, n * 4 + 4)]).toEqual([10, 20, 60, 1.5]); expect(t.b[n * 4]).toBe(8); expect(t.b[n * 4 + 2]).toBe(1); expect(t.torch(v3(0, 0, 0), 8, 1.5, m)).toBe(n + 2); const tight = new Tongues(2); expect(tight.torch(v3(), 8, 1, 2)).toBe(2); expect(tight.torch(v3(), 8, 1, 1)).toBe(2);
  });
  it('lights the place while it burns, flickers a little, and grows and dies with the flames', () => {
    const f = burn(2), l = Array.from({ length: 60 }, (_, i) => glowOf(f, i / 60)!); expect(l.every((g) => g.power > 0 && g.p.z > 10 && g.far > 200)).toBe(true); const p = l.map((g) => g.power), mean = p.reduce((a, b) => a + b, 0) / 60; expect(Math.max(...p) - Math.min(...p)).toBeGreaterThan(mean * 0.05); expect(Math.max(...p) - Math.min(...p)).toBeLessThan(mean * 0.6); expect(glowOf(burn(0.1), 0)?.power ?? 0).toBeLessThan(mean * 0.6); for (const c of f.cells) c.out = true; expect(glowOf(f, 0)).toBeNull();
  });
});
