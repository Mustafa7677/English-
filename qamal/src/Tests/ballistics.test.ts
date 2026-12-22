import { describe, expect, it } from 'vitest';
import { boxBrush } from '../Physics/brush.ts';
import { rayCapsule } from '../Physics/capsule.ts';
import { C, surfaceId, surfaceName, type SurfaceName } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { damageTo, fly, type Impact, type Shootable } from '../Weapons/ballistics.ts';
import { weapon } from '../Weapons/defs.ts';

const rifle = weapon('qasqyr'), pistol = weapon('torgai');
/** A wall across the x axis, `thick` HU deep, starting at x. */
const wall = (x: number, thick: number, s: SurfaceName, contents: number = C.SOLID) => boxBrush(x, -200, -200, x + thick, 200, 200, contents, surfaceId(s));
/** A round post at x with a head on top; the whole body is one capsule. */
const post = (x: number, group: 'chest' | 'head' | 'leg' = 'chest'): Shootable => ({ id: 7, surface: surfaceId('fabric'), hit: (a, b) => { const h = rayCapsule(a, b, v3(x, 0, -30), v3(x, 0, 30), 8); return h ? { ...h, group } : null; } });
const X = v3(1, 0, 0), O = v3();
const shoot = (w: typeof rifle, brushes: ReturnType<typeof wall>[], bodies: Shootable[] = [], from: V3 = O, dir: V3 = X) => fly(new CollisionWorld(brushes), bodies, from, dir, w);

describe('ray against a capsule', () => {
  const a = v3(0, 0, 0), up = v3(0, 0, 40);
  it('hits the side of the cylinder', () => {
    const h = rayCapsule(v3(-50, 0, 20), v3(50, 0, 20), a, up, 5)!;
    expect(h.fraction).toBeCloseTo(0.45, 9); expect(h.n.x).toBeCloseTo(-1, 9);
  });
  it('hits the round ends', () => {
    const h = rayCapsule(v3(0, 0, 100), v3(0, 0, 0), a, up, 5)!;
    expect(h.fraction).toBeCloseTo(0.55, 9); expect(h.n.z).toBeCloseTo(1, 9);
    expect(rayCapsule(v3(-50, 0, 44), v3(50, 0, 44), a, up, 5)).not.toBeNull();
    expect(rayCapsule(v3(-50, 0, 46), v3(50, 0, 46), a, up, 5)).toBeNull();
  });
  it('misses beside it, short of it and behind the start', () => {
    expect(rayCapsule(v3(-50, 6, 20), v3(50, 6, 20), a, up, 5)).toBeNull();
    expect(rayCapsule(v3(-50, 0, 20), v3(-10, 0, 20), a, up, 5)).toBeNull();
    expect(rayCapsule(v3(20, 0, 20), v3(60, 0, 20), a, up, 5)).toBeNull();
  });
  it('treats a ball as a capsule of no length', () => {
    expect(rayCapsule(v3(-10, 0, 0), v3(10, 0, 0), a, a, 2)!.fraction).toBeCloseTo(0.4, 9);
  });
});

describe('damage', () => {
  it('is the listed value at the muzzle and depends on where it lands', () => {
    expect(damageTo(rifle, 'chest', 0)).toBe(36);
    expect(damageTo(rifle, 'head', 0)).toBe(144);
    expect(damageTo(rifle, 'stomach', 0)).toBe(45);
    expect(damageTo(rifle, 'leg', 0)).toBe(27);
  });
  it('falls with distance', () => {
    expect(damageTo(pistol, 'chest', 500)).toBe(Math.round(35 * 0.91));
    expect(damageTo(pistol, 'chest', 1500)).toBe(Math.round(35 * 0.91 ** 3));
  });
  it('is reduced by armour, except on the legs', () => {
    expect(damageTo(rifle, 'chest', 0, 1, true)).toBe(Math.round(36 * 0.78));
    expect(damageTo(rifle, 'leg', 0, 1, true)).toBe(27);
  });
});

describe('flight of a bullet', () => {
  it('ends in the first wall and reports where and what it hit', () => {
    const f = shoot(pistol, [wall(100, 64, 'stone'), wall(300, 64, 'stone')]);
    expect(f.impacts).toHaveLength(1);
    const i = f.impacts[0]!;
    expect(i.kind).toBe('wall'); expect(i.p.x).toBeCloseTo(100, 1); expect(i.n.x).toBeCloseTo(-1, 9); expect(i.surface).toBe(surfaceId('stone')); expect(i.dist).toBeCloseTo(100, 1);
    expect(f.end.x).toBeCloseTo(100, 1);
  });

  it('flies on for its whole range through open air', () => {
    const f = shoot(rifle, []);
    expect(f.impacts).toHaveLength(0); expect(f.end.x).toBeCloseTo(rifle.range, 6);
  });

  it('hits a body in front of a wall, not one behind a thick wall', () => {
    const front = shoot(rifle, [wall(300, 64, 'stone')], [post(200)]);
    expect(front.impacts.map((i) => i.kind)).toEqual(['body']);
    expect(front.impacts[0]).toMatchObject({ body: 7, group: 'chest', damage: 36 });
    const behind = shoot(rifle, [wall(100, 64, 'stone')], [post(300)]);
    expect(behind.impacts.map((i) => i.kind)).toEqual(['wall']);
  });

  it('goes through a wooden door and loses part of its force', () => {
    const f = shoot(rifle, [wall(100, 4, 'wood')], [post(200)]);
    expect(f.impacts.map((i) => i.kind)).toEqual(['wall', 'exit', 'body']);
    expect(f.impacts[1]!.p.x).toBeCloseTo(104, 1); expect(f.impacts[1]!.n.x).toBeCloseTo(1, 6);
    const d = f.impacts[2]!.damage; expect(d).toBeLessThan(34); expect(d).toBeGreaterThan(22);
  });

  it('lets a rifle through where a pistol stops', () => {
    const crate = [wall(100, 48, 'wood')];
    expect(shoot(rifle, crate, [post(300)]).impacts.at(-1)!.kind).toBe('body');
    expect(shoot(pistol, crate, [post(300)]).impacts.at(-1)!.kind).toBe('wall');
  });

  it('breaks glass and keeps going', () => {
    const f = shoot(pistol, [wall(100, 2, 'glass', C.GLASS)], [post(200)]);
    expect(f.impacts.map((i) => i.kind)).toEqual(['glass', 'body']);
    expect(f.impacts[0]!.brush!.contents).toBe(C.GLASS);
    expect(f.impacts[1]!.damage).toBeGreaterThan(damageTo(pistol, 'chest', 200) * 0.9);
  });

  it('counts the whole way flown for the loss over distance', () => {
    const f = shoot(pistol, [wall(500, 2, 'glass', C.GLASS)], [post(1508)]);
    expect(f.impacts[1]!.dist).toBeCloseTo(1500, 0);
    expect(f.impacts[1]!.damage).toBe(Math.round(35 * 0.91 ** (f.impacts[1]!.dist / 500) * 0.94));
  });

  it('never loops forever between thin sheets', () => {
    const f = shoot(rifle, Array.from({ length: 12 }, (_, i) => wall(100 + i * 10, 1, 'fabric')));
    expect(f.impacts.filter((i) => i.kind === 'wall').length).toBeLessThanOrEqual(5);
  });
});

describe('water', () => {
  // the surface lies at z = 0; the shots come down at 45 degrees and reach it at x = 0
  const D = Math.SQRT1_2, down = v3(D, 0, -D), from = v3(-50, 0, 50), pool = (deep: number, contents: number = C.WATER) => [boxBrush(-900, -200, -deep, 900, 200, 0, contents, surfaceId('stone')), boxBrush(-900, -200, -deep - 60, 900, 200, -deep, C.SOLID, surfaceId('tile'))], AIR = 0;
  const leg: Shootable = { id: 7, surface: surfaceId('fabric'), hit: (a, b) => { const h = rayCapsule(a, b, v3(20, 0, -60), v3(20, 0, -10), 6); return h ? { ...h, group: 'leg' } : null; } };
  it('is hit where the bullet goes in; what lies below is hit under water', () => {
    const [a, b] = shoot(rifle, pool(28), [], from, down).impacts as [Impact, Impact]; expect([a.kind, surfaceName(a.surface), a.wet ?? false]).toEqual(['water', 'water', false]); expect([b.kind, surfaceName(b.surface), b.wet]).toEqual(['wall', 'tile', true]);
    expect(a.p.x).toBeCloseTo(0, 1); expect(a.p.z).toBeCloseTo(0, 1); expect(a.n).toEqual(v3(0, 0, 1)); expect(a.dist).toBeCloseTo(50 / D, 1); expect(b.p.z).toBeCloseTo(-28, 1); expect(b.dist).toBeCloseTo(78 / D, 1);
  });
  it('takes force from the bullet', () => { const wet = shoot(rifle, pool(80), [leg], from, down).impacts.at(-1)!, dry = shoot(rifle, pool(80, AIR), [leg], from, down).impacts.at(-1)!; expect([wet.kind, dry.kind]).toEqual(['body', 'body']); expect(wet.wet).toBe(true); expect(dry.wet ?? false).toBe(false); expect(wet.damage).toBeLessThan(dry.damage * 0.95); expect(wet.damage).toBeGreaterThan(0); });
  it('swallows a bullet that has a long way to the bottom', () => { const f = shoot(rifle, pool(600), [], from, down); expect(f.impacts.map((i) => i.kind)).toEqual(['water']); expect(f.end.z).toBeLessThan(-20); expect(f.end.z).toBeGreaterThan(-200); });
  it('is left alone by a level shot above it and by one from below', () => { expect(shoot(rifle, pool(28), [], v3(-50, 0, 5)).impacts).toEqual([]); expect(shoot(rifle, pool(600), [], v3(0, 0, -40), v3(0, 0, 1)).impacts).toEqual([]); });
  it('surrounds a bullet that comes through the rim below the surface', () => { const rim = boxBrush(-5, -200, -28, 1, 200, 8, C.SOLID, surfaceId('fabric')), f = shoot(rifle, [boxBrush(1, -200, -28, 900, 200, 0, C.WATER, 0), rim, boxBrush(-900, -200, -90, 900, 200, -28, C.SOLID, surfaceId('tile'))], [], from, down); expect(f.impacts.map((i) => `${i.kind}${i.wet ? ' wet' : ''}`).slice(0, 3)).toEqual(['wall', 'exit wet', 'wall wet']); });
});
