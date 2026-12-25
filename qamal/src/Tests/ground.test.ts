import { describe, expect, it } from 'vitest';
import { groundOf, SITE_IDS, type Lane } from '../Bots/ground.ts';
import { LINK } from '../Bots/navmesh.ts';
import { Arena } from '../Game/arena.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { navOf } from './helpers.ts';

const eye = (p: V3): V3 => v3(p.x, p.y, p.z + 60), flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);
const look = (id: string) => { const map = loadMap(id), arena = new Arena(map), n = navOf(id); return { map, n, w: arena.world, g: groundOf(map, n, arena.world) }; };
/** How far somebody is from a way at most, at its farthest point. */
const apart = (a: Lane, b: Lane): number => Math.max(...a.way.map((p) => Math.min(...b.way.map((q) => dist(p, q)))));

describe.each(MAP_IDS)('what bots know of %s', (id) => {
  const { map, n, w, g } = look(id);
  it('has more than one way to each site for the attackers, and they are different ones', () => {
    for (const s of SITE_IDS) { const l = g.lanes[s]; expect(l.length, s).toBeGreaterThanOrEqual(2); expect(l.length).toBeLessThanOrEqual(3); for (const x of l) { expect(dist(x.way[0]!, g.home.att)).toBeLessThan(80); expect(g.places[s].some((p) => flat(p, x.way.at(-1)!) < 700), `${s} ends at the site`).toBe(true); expect(x.len).toBeLessThan(l[0]!.len * 1.75 + 400); } expect(apart(l[1]!, l[0]!), s).toBeGreaterThan(200); }
  });
  it('can be walked: every point of a way is on the ground and near the last one', () => { for (const s of SITE_IDS) for (const l of [...g.lanes[s], ...g.guards[s]]) l.way.forEach((p, i) => { expect(n.find(p, 60), `${s} ${i}`).not.toBeNull(); if (i) expect(flat(p, l.way[i - 1]!)).toBeLessThan(90); }); });
  it('has room for the bomb where one simply walks: nobody climbs a crate or a well to plant it', () => {
    const start = n.find(g.home.att)!, dry = new Set([start.id]), next = [start]; for (let a; (a = next.pop());) for (const l of a.links) if (l.kind !== LINK.JUMP && !dry.has(l.to)) { dry.add(l.to); next.push(n.areas[l.to]!); }
    for (const s of SITE_IDS) { expect(g.places[s].filter((p) => !dry.has(n.find(p)!.id)).map((p) => `${p.x} ${p.y} ${p.z.toFixed(0)}`), s).toEqual([]); expect(g.places[s].length, s).toBeGreaterThan(2); }
  });
  it('has places where a group can wait close to a site without being seen from there', () => {
    for (const s of SITE_IDS) for (const l of g.lanes[s]) {
      expect(l.camps.length, s).toBeGreaterThanOrEqual(3); const inside = g.places[s].slice(0, 12), seen = l.camps.filter((c) => inside.some((p) => w.visible(eye(c), eye(p)))); expect(seen.length, `${s}: seen from the site`).toBeLessThanOrEqual(1);
      l.camps.forEach((c, i) => { expect(w.overlaps(v3(c.x, c.y, c.z + 38), 16, 16, 35, 1), 'free').toBe(false); for (const o of l.camps.slice(0, i)) expect(flat(c, o)).toBeGreaterThan(40); expect(map.sites.some((x) => c.x > x.x0 && c.x < x.x1 && c.y > x.y0 && c.y < x.y1 && c.z > x.z0 - 8 && c.z < x.z1), 'not on a site').toBe(false); });
    }
  });
  it('knows where smoke keeps the defenders out: on their way to the site', () => { for (const s of SITE_IDS) { expect(g.veils[s].length, s).toBeGreaterThanOrEqual(1); for (const p of g.veils[s]) { expect(n.find(p, 60)).not.toBeNull(); expect(Math.min(...g.guards[s].flatMap((l) => l.way.map((q) => dist(p, q)))), s).toBeLessThan(140); expect(Math.min(...g.places[s].map((q) => flat(p, q))), 'not on those who plant').toBeGreaterThan(110); } } });
  it('has places in the middle that the defenders reach before anybody can see them there, and from which they see others come', () => {
    const l = g.posts.filter((q) => q.def < q.att && q.a > 500 && q.b > 500 && q.risk === 0 && q.sees > 0), ways = [...g.lanes.A, ...g.lanes.B]; expect(l.length).toBeGreaterThan(2);
    for (const q of l) { let seen = false; for (const x of ways) x.way.forEach((p, i) => { const d = flat(p, q.p), sight = d < 1500 && w.visible(eye(q.p), eye(p)); if (sight && x.at[i]! < q.def - 200 && x.at[i]! > 760) expect.fail(`${q.p.x} ${q.p.y} is seen from ${p.x} ${p.y}`); if (sight) seen = true; }); expect(seen).toBe(true); }
  });
  it('has places at each site from which those who hold it see where the others come out, and gets there first', () => {
    // where the others come out long before anybody of this side can be there, they are met farther on
    const few: string[] = []; for (const s of SITE_IDS) g.lanes[s].slice(0, 2).forEach((l, i) => { const gate = v3(l.gate.x, l.gate.y, l.gate.z + 56), good = g.stands[s].filter((q) => { const d = flat(q.p, l.gate); return d > 300 && d < 1400 && q.def < q.att && w.visible(eye(q.p), gate); }); if (good.length < 3) few.push(`${s}${i}: ${good.length}`); for (const q of good) expect(n.find(q.p, 60)).not.toBeNull(); }); expect(few.length, few.join()).toBeLessThanOrEqual(1);
  });
  it('is looked through quickly', () => { const m = loadMap(id), a = new Arena(m), t = performance.now(); groundOf(m, Object.assign(Object.create(Object.getPrototypeOf(n)), n), a.world); expect(performance.now() - t).toBeLessThan(400); });
});
