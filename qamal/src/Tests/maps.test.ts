import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { placeAt } from '../Game/places.ts';
import { freshMap, loadMap, MAP_IDS, MAPS } from '../Maps/registry.ts';
import { TEAM } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { forwardVec, ma, v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { navOf } from './helpers.ts';

describe.each(MAP_IDS)('the town %s', (id) => {
  const { meta, view } = MAPS[id]!, map = loadMap(id), world = new CollisionWorld(map.brushes), nav = navOf(id);
  it('has a name and a few words in three languages, unlike any other town', () => {
    expect(meta.id).toBe(id); for (const text of [meta.name, meta.blurb]) for (const l of ['kk', 'ru', 'en'] as const) expect(text[l].trim().length, l).toBeGreaterThan(3);
    // the words stand beside the pictures on a phone, so they have to be short
    for (const l of ['kk', 'ru', 'en'] as const) { expect(meta.blurb[l].length).toBeLessThan(110); expect(MAP_IDS.filter((o) => MAPS[o]!.meta.name[l] === meta.name[l])).toEqual([id]); }
  });
  it('shows itself from a place in the open with a wide view', () => {
    const p = v3(view.x, view.y, view.z); expect(world.overlaps(p, 16, 16, 16, MASK.SHOT)).toBe(false); expect(world.ray(p, ma(p, forwardVec(view.pitch, view.yaw), 5000), MASK.SHOT).fraction * 5000).toBeGreaterThan(300);
  });
  it('has a picture to choose it by, small enough for a phone', () => {
    const f = readFileSync(new URL(`../../public/maps/${id}.webp`, import.meta.url)); expect(f.toString('latin1', 0, 4) + f.toString('latin1', 8, 12)).toBe('RIFFWEBP'); expect(f.length).toBeGreaterThan(8000); expect(f.length).toBeLessThan(60000);
  });
  it('gives both sides room to begin', () => {
    for (const team of [TEAM.ATT, TEAM.DEF]) {
      const all = map.spawns.filter((s) => s.team === team); expect(all.length).toBeGreaterThanOrEqual(10);
      for (const { pos: p } of all) { const n = `${team} at ${p.x},${p.y}`; expect(world.overlaps(v3(p.x, p.y, p.z + 37), 16, 16, 36, MASK.PLAYER), n).toBe(false); expect(p.z - world.sweep(v3(p.x, p.y, p.z + 1), v3(p.x, p.y, p.z - 60), 16, 16, 0, MASK.PLAYER).end.z, n).toBeLessThan(1); }
    }
  });
  it('has a name for every place where somebody can stand', () => { expect(nav.areas.filter((a) => (a.x1 - a.x0) * (a.y1 - a.y0) > 400).map((a) => nav.center(a)).filter((p) => !placeAt(map, p)).map((p) => [p.x, p.y, p.z].map(Math.round).join())).toEqual([]); });
  it('lets no cable hang lower than the head of somebody who stands there', () => {
    // whoever climbs onto the roof of a stall has to look out themselves
    const low = new Set<string>(), roomy = nav.areas.filter((a) => Math.min(a.x1 - a.x0, a.y1 - a.y0) >= 60); for (const { kit: k } of map.details) k.which.forEach((c, i) => { const { mat, tint } = k.coats[c]!; if (mat !== 'plastic' || Math.abs(tint[0] - 0.08) > 1e-3) return; const p = v3(k.pos[i * 3]!, k.pos[i * 3 + 1]!, k.pos[i * 3 + 2]!); if (roomy.some((a) => p.x > a.x0 && p.x < a.x1 && p.y > a.y0 && p.y < a.y1 && p.z > nav.height(a, p.x, p.y) && p.z < nav.height(a, p.x, p.y) + 80)) low.add(`${Math.round(p.x / 50) * 50},${Math.round(p.y / 50) * 50}`); });
    expect([...low]).toEqual([]);
  });
  it('has both sites, and not more panes than fit into a message', () => { expect(map.sites.map((s) => s.id).sort()).toEqual(['A', 'B']); expect(map.glass.length).toBeLessThanOrEqual(31); });
});

describe('the list of towns', () => {
  it('gives a town of its own to everybody who draws it, and the same one to all who only look', () => {
    const a = loadMap('tortbaq'), b = freshMap('tortbaq'), c = freshMap('tortbaq'); expect(loadMap('tortbaq')).toBe(a); expect(new Set([a, b, c]).size).toBe(3); expect(new Set([a, b, c].map((m) => m.details[0]!.kit)).size).toBe(3);
  });
  it('knows no town by another name', () => { expect(() => loadMap('atlantis')).toThrow(); });
});
