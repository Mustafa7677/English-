import { describe, expect, it } from 'vitest';
import { loadMap } from '../Maps/registry.ts';
import { TEAM } from '../Maps/types.ts';
import type { V3 } from '../Physics/vec.ts';
import { Ways } from './ways.ts';

/** Speed with the knife in the hand, HU per second. */
const RUN = 250;
const look = (id: Parameters<typeof loadMap>[0]) => { const town = new Ways(loadMap(id)), sec = (a: V3, b: V3): number => town.length(a, b) / RUN; return { sec, att: town.home(TEAM.ATT), def: town.home(TEAM.DEF), site: { A: town.site('A'), B: town.site('B') } }; };

/** What gives a round with the bomb its rhythm: who is first at a site, and how soon somebody comes from one site to help at the other. On the ground, without a jump. */
describe.each(['sarai', 'otyrar', 'taraz', 'almaty', 'syganaq'] as const)('the times of %s, a town for five against five', (id) => {
  const { sec, att, def, site } = look(id);
  it.each(['A', 'B'] as const)('the defenders are at site %s before the others, long enough to choose a place and no longer', (s) => { const first = sec(att, site[s]) - sec(def, site[s]); expect(first).toBeGreaterThan(2.5); expect(first).toBeLessThan(6); });
  it('the attackers are at the nearer site after 9 to 12 seconds and at the farther one before 14', () => { const [near, far] = [sec(att, site.A), sec(att, site.B)].sort((a, b) => a - b) as [number, number]; expect(near).toBeGreaterThan(9); expect(near).toBeLessThan(12); expect(far).toBeLessThan(14); });
  it.each([['A', 'B'], ['B', 'A']] as const)('from site %s to site %s it takes 9.5 to 15 seconds', (a, b) => { const t = sec(site[a], site[b]); expect(t).toBeGreaterThan(9.5); expect(t).toBeLessThan(15); });
});

it('in the small town for two against two everything is near, and nobody is much earlier than the others', () => {
  const { sec, att, def, site } = look('tortbaq'); for (const s of [site.A, site.B]) { for (const p of [att, def]) { expect(sec(p, s)).toBeGreaterThan(3); expect(sec(p, s)).toBeLessThan(6); } expect(Math.abs(sec(att, s) - sec(def, s))).toBeLessThan(1); } expect(sec(site.A, site.B)).toBeLessThan(7);
});
