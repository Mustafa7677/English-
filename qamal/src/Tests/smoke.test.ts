import { describe, expect, it } from 'vitest';
import { DT, LOB } from '../Config/index.ts';
import { Cloud } from '../Game/smoke.ts';
import type { Brush } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { weapon } from '../Weapons/defs.ts';
import { box, floor } from './helpers.ts';

const DEF = weapon('smoke').grenade!, world = (...b: Brush[]): CollisionWorld => new CollisionWorld([floor(), ...b]);
const at = v3(0, 0, 2), cloud = (w: CollisionWorld, p = at): Cloud => new Cloud(w, p, DEF);
const run = (c: Cloud, sec: number): Cloud => { for (let t = 0; t < sec; t += DT) c.step(DT); return c; }, grown = (w: CollisionWorld, p = at): Cloud => run(cloud(w, p), 2);
/** Places with more than so much smoke. */
function places(c: Cloud, least = 0.5): V3[] { const l: V3[] = []; for (let z = 4; z < 500; z += 8) for (let y = -500; y < 500; y += 10) for (let x = -500; x < 500; x += 10) if (c.at(x, y, z) > least) l.push(v3(x, y, z)); return l; }
const span = (l: V3[], k: keyof V3): [number, number] => [Math.min(...l.map((p) => p[k])), Math.max(...l.map((p) => p[k]))];

describe('smoke in the air', () => {
  it('stands on the ground like a low dome, as wide as its kind says', () => {
    const l = places(grown(world())), [x0, x1] = span(l, 'x'), [y0, y1] = span(l, 'y'), [z0, z1] = span(l, 'z'); for (const r of [-x0, x1, -y0, y1]) { expect(r).toBeGreaterThan(DEF.radius * 0.8); expect(r).toBeLessThan(DEF.radius * 1.25); } expect(z0).toBeLessThan(6); expect(z1).toBeGreaterThan(90); expect(z1).toBeLessThan(180);
  });
  it('hides feet as well as heads', () => { const c = grown(world()); for (const z of [2, 10, 30, 64]) expect(c.at(0, 0, z), `at ${z}`).toBeGreaterThan(0.9); });
  it('flows round a wall but not through it', () => {
    const w = world(box(40, -900, 0, 72, 900, 600)), c = grown(w), l = places(c, 0.4); for (const p of l) expect(p.x).toBeLessThan(72); expect(span(l, 'x')[0]).toBeLessThan(-DEF.radius * 1.02);
    const gap = world(box(40, -900, 0, 72, -40, 600), box(40, 40, 0, 72, 900, 600)), d = places(grown(gap)); expect(d.some((p) => p.x > 100 && Math.abs(p.y) < 60)).toBe(true);
  });
  it('fills a passage lengthwise', () => { const w = world(box(-900, -96, 0, 900, -44, 600), box(-900, 44, 0, 900, 96, 600), box(-900, -96, 104, 900, 96, 160)), l = places(grown(w)), [x0, x1] = span(l, 'x'); expect(x1).toBeGreaterThan(DEF.radius * 1.5); expect(x0).toBeLessThan(-DEF.radius * 1.5); expect(x1).toBeLessThan(DEF.radius * LOB.reach + LOB.cell); });
  it('stays behind a pane', () => { const w = world(box(40, -900, 0, 42, 900, 600, C.GLASS)); for (const p of places(grown(w), 0.4)) expect(p.x).toBeLessThan(68); });
  it('comes within a second, stays for its time and goes', () => {
    const c = cloud(world()); expect(c.at(0, 0, 40)).toBe(0); run(c, 0.35); expect(c.at(0, 0, 20)).toBeGreaterThan(0.5); expect(c.at(110, 0, 20)).toBeLessThan(0.2); run(c, 1); expect(c.at(110, 0, 20)).toBeGreaterThan(0.6);
    run(c, DEF.duration - 1.6); expect(c.at(0, 0, 40)).toBeGreaterThan(0.95); expect(c.over).toBe(false); run(c, DEF.fade * 0.6); expect(c.at(0, 0, 40)).toBeLessThan(0.6); run(c, DEF.fade * 0.6); expect(c.over).toBe(true); expect(c.at(0, 0, 40)).toBe(0);
  });
  it('tells the picture when it has changed, and only then', () => { const c = grown(world()), r = c.revision; run(c, 1); expect(c.revision).toBe(r); c.pierce(v3(-300, 0, 40), v3(300, 0, 40)); run(c, 0.1); expect(c.revision).toBeGreaterThan(r); });
});

describe('sight through smoke', () => {
  const c = grown(world()), hides = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean => c.murk(v3(ax, ay, az), v3(bx, by, bz)) > LOB.blind;
  it('is lost across it and deep in it', () => { expect(hides(-400, 0, 64, 400, 0, 64)).toBe(true); expect(hides(-400, 0, 64, 0, 0, 40)).toBe(true); expect(hides(0, 0, 64, 400, 0, 64)).toBe(true); expect(hides(400, 0, 64, -400, 0, 64)).toBe(true); });
  it('is free before it, beside it and above it', () => { expect(hides(-400, 0, 64, -200, 0, 64)).toBe(false); expect(hides(-400, 260, 64, 400, 260, 64)).toBe(false); expect(hides(-400, 0, 260, 400, 0, 260)).toBe(false); expect(c.murk(v3(-900, 400, 60), v3(900, 400, 60))).toBe(0); });
  it('reaches a little way when two stand close together in it', () => { expect(hides(0, 0, 64, 34, 0, 64)).toBe(false); expect(hides(0, 0, 64, 90, 0, 64)).toBe(true); });
});

describe('smoke that is parted', () => {
  it('lets one look through the way of a burst for a moment', () => { const c = grown(world()), a = v3(-400, 0, 60), b = v3(400, 0, 60), whole = c.murk(a, b); for (let i = 0; i < 3; i++) c.pierce(a, b); run(c, 0.05); expect(c.murk(a, b)).toBeLessThan(whole * 0.5); expect(c.at(0, 90, 40)).toBeGreaterThan(0.9); run(c, LOB.bulletGap + 0.1); expect(c.murk(a, b)).toBeCloseTo(whole, 1); });
  it('is blown away by a blast and closes again', () => { const c = grown(world()), a = v3(-400, 0, 50), b = v3(400, 0, 50), whole = c.murk(a, b), r = weapon('he').grenade!.radius; c.blow(v3(0, 0, 10), r); run(c, 0.1); expect(c.murk(a, b)).toBeLessThan(LOB.blind); run(c, LOB.blastGap); expect(c.murk(a, b)).toBeCloseTo(whole, 1); });
  it('does not care about a blast far away', () => { const c = grown(world()), r = c.revision; c.blow(v3(900, 0, 10), 380); run(c, 0.2); expect(c.revision).toBe(r); });
});
