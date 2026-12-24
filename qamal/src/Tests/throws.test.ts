import { describe, expect, it } from 'vitest';
import { groundOf, SITE_IDS } from '../Bots/ground.ts';
import { bestOf, Book, coversSight, kindOf, sightsOf, type Line } from '../Bots/throws.ts';
import { DT, LOB } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import type { AirEvent } from '../Game/airborne.ts';
import { Arena } from '../Game/arena.ts';
import { loadMap } from '../Maps/registry.ts';
import { C } from '../Physics/surfaces.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { weapon } from '../Weapons/defs.ts';
import { foresee, launchOf } from '../Weapons/lob.ts';
import { box, floor, navOf } from './helpers.ts';

const dice = (seed: number): (() => number) => { const r = new Rng(seed); return () => r.next(); };
const plain = new CollisionWorld([floor(), box(300, -400, 0, 330, 400, 300)]);
describe('throws that are thought through', () => {
  it('end where the real thing ends, whatever makes it go off', () => {
    const arena = new Arena(loadMap('sarai')), from = v3(-350, -1640, 64); for (const id of ['smoke', 'flash', 'he', 'molotov']) for (const [yaw, pitch] of [[90, -20], [60, 5], [100, -50]] as const) {
      const w = weapon(id), g = w.grenade!, l = launchOf(arena.world, from, yaw, pitch, 1, v3()), log: AirEvent[] = [], mind = foresee(l, arena.world, g.trigger === 'rest' ? LOB.patience : g.fuse, g.trigger); arena.air.clear(); arena.air.toss(w, l, null, (e) => log.push(e)); for (let t = 0; t < 6; t += DT) arena.air.tick((e) => log.push(e)); const e = log.find((x) => x.type === 'burst'); expect(e, id).toBeDefined(); if (e?.type === 'burst') expect(dist(e.p, mind.pos), `${id} ${yaw} ${pitch}`).toBeLessThan(6);
    }
  });
  it('are kept, but not without end, and never two of the same', () => { const b = new Book(), rnd = dice(1); for (let i = 0; i < 600; i++) b.think(plain, v3(0, 0, 0), v3(900, 0, 0), 'smoke', rnd); const l = b.of('smoke'); expect(l.length).toBeGreaterThan(20); expect(l.length).toBeLessThanOrEqual(60); for (const x of l) for (const y of l) if (x !== y) expect(dist(x.to, y.to) > 20 || dist(x.from, y.from) > 20).toBe(true); expect(l.some((x) => x.to.x > 340), 'over the wall').toBe(true); expect(b.of('flash')).toHaveLength(0); });
  it('begin where one stands, with the eyes at their height', () => { const b = new Book(), at = v3(-200, 40, 0), rnd = dice(2); for (let i = 0; i < 80; i++) b.think(plain, at, v3(900, 0, 0), 'smoke', rnd); const l = b.of('smoke')[0]!, g = launchOf(plain, v3(at.x, at.y, at.z + 64), l.yaw, l.pitch, l.power, v3()); expect(l.from).toEqual(at); expect(dist(foresee(g, plain, LOB.patience, 'rest').pos, l.to)).toBeLessThan(1); });
  it('know which kind a grenade is', () => { expect(['smoke', 'flash', 'he', 'molotov', 'incendiary', 'qasqyr'].map((x) => kindOf(weapon(x)))).toEqual(['smoke', 'flash', 'blast', 'fire', 'fire', null]); });
  it('smoke hides those who are behind it from each other, and nobody else', () => { const a = v3(0, 0, 60), b = v3(1000, 0, 60); expect(coversSight(v3(500, 60, 0), a, b)).toBe(true); expect(coversSight(v3(500, 260, 0), a, b)).toBe(false); expect(coversSight(v3(-200, 0, 0), a, b)).toBe(false); expect(coversSight(v3(500, 0, -200), a, b)).toBe(false); });
  it('the best one is chosen by what comes of it', () => { const line = (x: number): Line => ({ kind: 'smoke', from: v3(), yaw: 0, pitch: 0, power: 1, to: v3(x, 0, 0) }), l = [line(100), line(400), line(900)]; expect(bestOf(l, (p) => 1 - Math.abs(p.x - 380) / 1000, 0.5)!.to.x).toBe(400); expect(bestOf(l, () => 0.2, 0.5)).toBeNull(); expect(bestOf([], () => 1, 0)).toBeNull(); });
  it('find smoke that helps on the way to a site, in most cases', () => {
    let good = 0, all = 0; for (const id of ['sarai', 'taraz']) { const map = loadMap(id), n = navOf(id), w = new Arena(map).world, g = groundOf(map, n, w); for (const s of SITE_IDS) for (const l of g.lanes[s]) { const sights = sightsOf(w, g, s, l); expect(sights.length, `${id} ${s}: somebody watches`).toBeGreaterThan(3); const b = new Book(), rnd = dice(3); for (let i = 0; i < 240; i++) b.think(w, l.camps[i % Math.min(3, l.camps.length)]!, l.way.at(-1)!, 'smoke', rnd); const x = bestOf(b.of('smoke'), (p) => sights.reduce((m, q) => m + (coversSight(p, q.a, q.b) ? q.k : 0), 0) / sights.reduce((m, q) => m + q.k, 0), 0.15); all++; if (x) good++; } } expect(good / all).toBeGreaterThan(0.7);
  });
  it('are quickly thought through', () => { const map = loadMap('sarai'), w = new Arena(map).world, b = new Book(), rnd = dice(4), t = performance.now(); for (let i = 0; i < 200; i++) b.think(w, v3(-350, -1640, 0), v3(-350, 0, 0), 'smoke', rnd); expect((performance.now() - t) / 200).toBeLessThan(3); expect(C.SOLID).toBeGreaterThan(0); });
});
