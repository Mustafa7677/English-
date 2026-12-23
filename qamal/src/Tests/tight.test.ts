import { describe, expect, it } from 'vitest';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { holesIn, leaksIn, pitsIn, stopsIn, VOID } from './see.ts';

describe.each(MAP_IDS)('the walls of %s', (id) => {
  const map = loadMap(id);
  it('are closed: nothing solid can be looked through, and nothing is seen from behind', () => {
    const { seen, holes } = holesIn(map, 40000), places = new Map<string, number>(); for (const h of holes) { const k = `${h.what} near ${[h.at.x, h.at.y, h.at.z].map((x) => Math.round(x / 100) * 100).join()}`; places.set(k, (places.get(k) ?? 0) + 1); }
    // a slit at the edge of a roof may stay; a hole as large as a window may not, nor may the ground be missing anywhere
    expect(seen).toBeGreaterThan(20000); expect([...places].filter(([k, n]) => n > 1 || k.startsWith(VOID)).map(([k, n]) => `${n}x ${k}`)).toEqual([]); expect(holes.length / seen).toBeLessThan(3e-4);
  });
  // looked at every two feet: a single spot high up on a wall may stay
  it('keep the sun out of their inside, so that no light shines through at their feet', () => { const { looked, leaks } = leaksIn(map); expect(looked).toBeGreaterThan(map.faces.length * 4); expect(leaks.filter((l) => !l.startsWith('1x'))).toEqual([]); });
  it('let nobody fall out of the town', () => { expect(pitsIn(map)).toEqual([]); });
  // a ceiling that is too low over a stair is not noticed until one's head knocks against it
  it('stop nobody who walks upright where the way looks free', () => { const { walked, stops } = stopsIn(map, 6000); expect(walked).toBe(6000); expect(stops).toEqual([]); });
});
