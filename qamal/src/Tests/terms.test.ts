import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import { loneSite, seatsOf, sitesOf, TERMS, termsOf } from '../Game/terms.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';

describe('the numbers of a match with the bomb', () => {
  it('are the usual ones unless the rules name another kind', () => {
    const t = termsOf({}); expect(t).toBe(TERMS.match); expect(t).toMatchObject({ goal: 13, ready: BOMB.ready, round: BOMB.round, open: MONEY.open, start: MONEY.start, most: MONEY.most, last: MONEY.last, extra: BOMB.extra, overtimes: Infinity, seats: BOMB.seats, geared: false, lone: false });
  });
  it('are kinder to beginners in a light one', () => { expect(termsOf({ kind: 'light' })).toMatchObject({ goal: 8, overtimes: 0, ready: 5, open: 45, start: 1000, most: 10000, geared: true, round: BOMB.round, seats: 10, lone: false }); });
  it('are those of a short fight for two against two', () => { expect(termsOf({ kind: 'pairs' })).toMatchObject({ goal: 9, overtimes: 1, extra: 1, round: 90, seats: 4, lone: true, geared: false, start: MONEY.start }); const t = TERMS.pairs; expect(t.last).toBeLessThanOrEqual(t.most); });
  it('never give anybody more at the beginning than they may have', () => { for (const t of Object.values(TERMS)) { expect(t.start).toBeLessThanOrEqual(t.most); expect(t.last).toBeLessThanOrEqual(t.most); expect(t.ready).toBeGreaterThan(BOMB.prompt); } });
  it('leave one site of every town when there are only two on each side', () => {
    for (const id of MAP_IDS) { const map = loadMap(id), all = sitesOf(map, {}), one = sitesOf(map, { kind: 'pairs' }); expect(all.map((s) => s.id).sort(), id).toEqual(['A', 'B']); expect(one.map((s) => s.id), id).toEqual([loneSite(id)]); expect(sitesOf(map, { kind: 'light' })).toHaveLength(2); }
    expect(sitesOf(loadMap('sarai'), { kind: 'pairs' })).toBe(sitesOf(loadMap('sarai'), { kind: 'pairs' }));
  });
  it('tell how many play on each side', () => { expect(seatsOf({})).toBe(5); expect(seatsOf({ kind: 'light' })).toBe(5); expect(seatsOf({ kind: 'pairs' })).toBe(2); });
});
