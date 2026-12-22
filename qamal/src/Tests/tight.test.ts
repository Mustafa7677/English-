import { describe, expect, it } from 'vitest';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { holesIn, pitsIn } from './see.ts';

describe.each(MAP_IDS)('the walls of %s', (id) => {
  const map = loadMap(id);
  it('are closed: nothing solid can be looked through, and nothing is seen from behind', () => {
    const { seen, holes } = holesIn(map, 40000), places = new Map<string, number>(); for (const h of holes) { const k = `${h.what} near ${[h.at.x, h.at.y, h.at.z].map((x) => Math.round(x / 100) * 100).join()}`; places.set(k, (places.get(k) ?? 0) + 1); }
    // a slit at the edge of a roof may stay, a hole as large as a window may not
    expect(seen).toBeGreaterThan(20000); expect([...places].filter(([, n]) => n > 1).map(([k, n]) => `${n}x ${k}`)).toEqual([]); expect(holes.length / seen).toBeLessThan(3e-4);
  });
  it('let nobody fall out of the town', () => { expect(pitsIn(map)).toEqual([]); });
});
