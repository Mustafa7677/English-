import { describe, expect, it } from 'vitest';
import { Arena } from '../Game/arena.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { navOf } from './helpers.ts';

/** Seconds a side has at least before anybody can come into view, at a run. The small court is over quickly anyway. */
const CALM: Record<string, number> = { sarai: 4, otyrar: 4, taraz: 4, almaty: 4, tortbaq: 0.5, syganaq: 4 }, RUN = 250, eye = (p: V3, up = 62): V3 => v3(p.x, p.y, p.z + up);

describe('a round begins out of sight', () => {
  for (const id of MAP_IDS) it(`${id}: nobody looks from one home into the other, and both sides have time to spread out`, () => {
    const map = loadMap(id), nav = navOf(id), world = new Arena(map).world, homes = [1, 2].map((t) => map.spawns.filter((s) => s.team === t).map((s) => s.pos)), calm = CALM[id]!;
    expect(homes[0]!.length).toBeGreaterThan(4); expect(homes[1]!.length).toBeGreaterThan(4);
    const seen = homes[0]!.flatMap((a) => homes[1]!.filter((b) => world.visible(eye(a), eye(b)) || world.visible(eye(a), eye(b, 40)) || world.visible(eye(a, 40), eye(b))).map((b) => [a, b])); expect(seen).toEqual([]);
    // every place that somebody can have reached by then, against every such place of the others
    const near = homes.map((h) => { const l = h.map((p) => nav.distances(p)); return nav.areas.filter((a) => Math.min(...l.map((d) => d[a.id]!)) < calm * RUN).map((a) => eye(nav.center(a))); });
    expect(near[0]!.length).toBeGreaterThan(5); const early = near[0]!.flatMap((a) => near[1]!.filter((b) => world.visible(a, b)).map((b) => `${Math.round(a.x)},${Math.round(a.y)} - ${Math.round(b.x)},${Math.round(b.y)}`)); expect(early).toEqual([]);
  });
});
