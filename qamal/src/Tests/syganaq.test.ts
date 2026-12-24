import { describe, expect, it } from 'vitest';
import { loadMap } from '../Maps/registry.ts';
import { TEAM } from '../Maps/types.ts';
import type { V3 } from '../Physics/vec.ts';
import { Ways } from './ways.ts';

const town = new Ways(loadMap('syganaq')), RUN = 250, att = town.home(TEAM.ATT), def = town.home(TEAM.DEF), A = town.site('A'), B = town.site('B'), top = town.called('Базар төбесі');
/** Seconds with the knife in the hand. */
const time = (a: V3, b: V3, closed: string[] = []): number => town.length(a, b, closed) / RUN, MIDDLE = ['Базар төбесі', 'Күмбез асты', 'Тоқымашылар', 'Су қоймасы'];

describe('the times of Syganaq, with the knife in the hand', () => {
  it.each([
    ['attackers to site A', att, A, [], 11], ['attackers to site B by the lane of the smiths', att, B, MIDDLE, 15], ['attackers to the top of the bazaar', att, top, [], 9],
    ['defenders to site A', def, A, [], 7], ['defenders to site B', def, B, [], 9], ['defenders to the top of the bazaar', def, top, [], 5],
    ['from A to B through the street of the defenders', A, B, MIDDLE, 12], ['from A to B through the weavers and the cistern', A, B, ['Орда көшесі'], 10],
  ] as [string, V3, V3, string[], number][])('%s', (_name, a, b, closed, sec) => { const t = time(a, b, closed); expect(t).toBeGreaterThan(sec - 1); expect(t).toBeLessThan(sec + 1); });
  it('defenders are at each site before the others, but not long before', () => { for (const s of [A, B]) { const first = time(att, s) - time(def, s); expect(first).toBeGreaterThan(2.5); expect(first).toBeLessThan(8); } });
  it('the tower and the window are reached later than the sites below them', () => { expect(time(def, town.called('Мұнара'))).toBeGreaterThan(time(def, A) + 1); expect(time(def, town.called('Терезе'))).toBeGreaterThan(time(def, B) + 1); expect(time(att, town.called('Терезе'))).toBeGreaterThan(13); });
});

describe('the streets of Syganaq', () => {
  it('nobody looks further than across the bazaar', () => { const v = town.view(), at = [v.from, v.to].map((p) => [p.x, p.y, p.z].map(Math.round).join()).join(' - '); expect(v.length, at).toBeGreaterThan(1300); expect(v.length, at).toBeLessThan(1950); });
  it('two run side by side everywhere: nothing narrows a way to less than 72', () => expect(town.shut(72)).toEqual([]));
  it('each site is entered from three sides, by ways that one cloud of smoke closes', () => {
    /** Widths of the openings around a zone: runs of ground just outside of it. */
    const doors = (kk: string, z: number): number[] => {
      const c = town.zone(kk), out: number[] = [], look = (n: number, at: (i: number) => [number, number]): void => { let run = 0; for (let i = 0; i <= n; i++) { const [x, y] = at(i), open = i < n && [...town.floor].some((id) => { const a = town.nav.areas[id]!; return x > a.x0 && x < a.x1 && y > a.y0 && y < a.y1 && Math.abs(town.nav.center(a).z - z) < 50; }); if (open) run++; else { if (run > 3) out.push(run * 8 + 32); run = 0; } } }, w = (c.x1 - c.x0) / 8, h = (c.y1 - c.y0) / 8;
      look(w, (i) => [c.x0 + i * 8, c.y0 - 20]); look(w, (i) => [c.x0 + i * 8, c.y1 + 20]); look(h, (i) => [c.x0 - 20, c.y0 + i * 8]); look(h, (i) => [c.x1 + 20, c.y0 + i * 8]); return out;
    };
    for (const [kk, z] of [['A алаңы', 0], ['B алаңы', 32]] as const) { const w = doors(kk, z); expect(w.filter((x) => x > 100).length, `${kk}: ${w.join()}`).toBe(3); for (const x of w) expect(x).toBeLessThan(200); }
  });
});
