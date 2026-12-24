import { describe, expect, it } from 'vitest';
import { exchange, OWN, PLACES, storeFor, USUAL, waresFor } from '../Game/shop.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { boardOf, frontOf, heldBy, partners, RACK, shelfOf } from '../UI/outfitMath.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';

describe('the page of the weapons', () => {
  it('shows three shelves as they stand in the stall, and the storeroom beside them', () => {
    for (const team of [ATTACK, DEFEND]) {
      const b = boardOf(USUAL, team), stall = waresFor(team).filter((s) => (OWN as readonly string[]).includes(s.id)); expect(b.shelves.map((s) => s.id)).toEqual([...OWN]); expect(b.shelves).toEqual(stall); expect(b.store).toEqual(storeFor(team).flatMap((s) => s.wares.map((ware) => ({ id: s.id, ware }))));
      expect(b.store.length, 'as many rows as a shelf has').toBeLessThanOrEqual(PLACES); const all = [...b.shelves.flatMap((s) => s.wares), ...b.store.map((x) => x.ware)]; expect(new Set(all).size).toBe(all.length); expect(all.length).toBe(WEAPONS.filter((w) => (w.slot === 1 || w.slot === 2) && (w.team === 0 || w.team === team)).length);
    }
  });
  it('says with what a gun can change places: with all others of its shelf, but nothing in the storeroom with something there', () => {
    const { store, shelves } = boardOf(USUAL, ATTACK), mid = shelves[1]!.wares, spare = store.filter((x) => x.id === 'mid').map((x) => x.ware); expect(partners(USUAL, ATTACK, mid[0]!)).toEqual([...mid.slice(1), ...spare]); expect(partners(USUAL, ATTACK, spare[0]!)).toEqual([...mid]);
    const l = exchange(USUAL, ATTACK, 'mid', mid[2]!, spare[0]!); expect(boardOf(l, ATTACK).shelves[1]!.wares[2]).toBe(spare[0]); expect(boardOf(l, ATTACK).store.map((x) => x.ware)).toContain(mid[2]); expect(boardOf(l, DEFEND), 'the other side keeps its own').toEqual(boardOf(USUAL, DEFEND)); expect(shelfOf('ara')).toBe('mid'); expect(shelfOf('vest')).toBeNull();
  });
  it('offers every gun for the modes in which nothing is bought', () => { expect([...RACK.primary].sort()).toEqual(WEAPONS.filter((w) => w.slot === 1).map((w) => w.id).sort()); expect([...RACK.sidearm].sort()).toEqual(WEAPONS.filter((w) => w.slot === 2).map((w) => w.id).sort()); });
  it('lets the one of the two behind it hold what is looked at whose stall is on the page', () => {
    const s = { primary: 'jebe', sidearm: 'susar' }; expect(heldBy(ATTACK, 'tarlan', s)[0]).toBe('tarlan'); expect(weapon(heldBy(ATTACK, 'tarlan', s)[1]).team).not.toBe(ATTACK); expect(heldBy(DEFEND, 'tarpan', s)[1]).toBe('tarpan'); expect(weapon(heldBy(DEFEND, 'tarpan', s)[0]).team).not.toBe(DEFEND); expect(heldBy(0, 'jebe', s)).toEqual(['jebe', 'susar']);
    // and that one comes to where the page leaves room
    expect([frontOf(ATTACK, 'tarlan'), frontOf(DEFEND, 'tarpan'), frontOf(0, 'jebe'), frontOf(0, 'susar')]).toEqual([0, 1, 0, 1]);
  });
});
