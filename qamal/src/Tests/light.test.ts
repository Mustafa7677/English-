import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { mapHash, unpackBaked } from '../Maps/lightData.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { add, cross, norm, scale, sub, v3, type V3 } from '../Physics/vec.ts';
import { drawn, onlookers } from './see.ts';

describe.each(MAP_IDS)('the computed light of %s', (id) => {
  const map = loadMap(id), light = unpackBaked(new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/maps/${id}.qmap`, import.meta.url)))));
  it('belongs to the town as it is built now', () => { expect(light.hash).toBe(mapHash(map)); });
  it('reaches all trim that somebody can see: no door or shutter is black', () => {
    const seen = onlookers(map, drawn(map).rays), black = new Map<string, number>(); let base = 0, all = 0;
    for (const { kit } of map.details) {
      const { pos, idx, coats, which } = kit, at = (i: number): V3 => v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), bright = (i: number): number => { const o = (base + i) * 4; return (Math.max(light.vertE[o]!, light.vertE[o + 1]!, light.vertE[o + 2]!) / 256) * 2 ** (light.vertE[o + 3]! - 128); };
      for (let i = 0; i < idx.length; i += 3) {
        const [a, b, c] = [at(idx[i]!), at(idx[i + 1]!), at(idx[i + 2]!)] as const, x = cross(sub(b, a), sub(c, a)), wide = Math.hypot(x.x, x.y, x.z) / Math.max(...[sub(b, a), sub(c, b), sub(a, c)].map((e) => Math.hypot(e.x, e.y, e.z))); if (wide < 1) continue; // the grooves between two boards may be dark
        const n = norm(x), p = scale(add(add(a, b), c), 1 / 3); all++;
        if ([0, 1, 2].every((k) => bright(idx[i + k]!) < 0.003) && seen(p, n)) { const w = `${coats[which[idx[i]!]!]!.mat} near ${[p.x, p.y, p.z].map((e) => Math.round(e / 100) * 100).join()}`; black.set(w, (black.get(w) ?? 0) + 1); }
      }
      base += pos.length / 3;
    }
    expect(all).toBeGreaterThan(10000); // the backs of a few boards can be glimpsed through a crack; a whole door is far more
    expect([...black].filter(([, n]) => n > 6).map(([w, n]) => `${n}x ${w}`)).toEqual([]);
  });
  it('falls on every thing, also on those that hang on a wall or from a ceiling', () => {
    // whoever got none kept the plain light of the sky, which comes from no side at all
    const plain = map.props.filter((_, i) => [1, 2, 3, 5, 6, 7, 9, 10, 11].every((k) => light.props[i * 12 + k] === 0)); expect(plain.map((p) => `${p.type} ${p.pos.x},${p.pos.y},${p.pos.z}`)).toEqual([]);
  });
});
