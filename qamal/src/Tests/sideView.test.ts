import { describe, expect, it } from 'vitest';
import { PartKit } from '../Models/weapons/parts.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { lengthOf, scaleIn, sideView, type Picture } from '../UI/sideView.ts';
import { WEAPONS } from '../Weapons/defs.ts';

const alpha = (p: Picture, x: number, z: number): number => { const c = Math.round((x - p.x0) * p.k), r = Math.round(p.h - (z - p.z0) * p.k); return p.data[(r * p.w + c) * 4 + 3] ?? 0; };
const light = (p: Picture, x: number, z: number): number => { const c = Math.round((x - p.x0) * p.k), r = Math.round(p.h - (z - p.z0) * p.k), i = (r * p.w + c) * 4; return p.data[i]! + p.data[i + 1]! + p.data[i + 2]!; };
const box = (k: PartKit, y: number, mat: string): PartKit => k.part('body', (m) => m.with({ mat }, () => { m.box(0, y, 0, 10, y + 1, 4); }));

describe('drawings of the weapons for the rack', () => {
  it('shows the whole weapon at the asked scale, muzzle to the right', () => { const p = sideView(box(new PartKit(), 0, 'gunmetal'), 8); expect(p.w).toBeGreaterThanOrEqual(80); expect(p.w).toBeLessThan(90); expect(p.h).toBeGreaterThanOrEqual(32); expect(p.h).toBeLessThan(42); expect(alpha(p, 5, 2)).toBe(255); expect(p.data[3]).toBe(0); });
  it('lets near parts hide far ones: the drawing is seen from the right side of the shooter', () => {
    const a = sideView(box(box(new PartKit(), -3, 'gunwood'), 3, 'gunmetal'), 6), b = sideView(box(box(new PartKit(), 3, 'gunwood'), -3, 'gunmetal'), 6), wood = sideView(box(new PartKit(), 0, 'gunwood'), 6), metal = sideView(box(new PartKit(), 0, 'gunmetal'), 6);
    expect(light(a, 5, 2)).toBe(light(wood, 5, 2)); expect(light(b, 5, 2)).toBe(light(metal, 5, 2)); expect(light(wood, 5, 2)).not.toBe(light(metal, 5, 2));
  });
  it('keeps the true proportions between weapons', () => { const len = (id: string): number => sideView(weaponModel(id), 4).w; expect(len('naizagai')).toBeGreaterThan(len('qasqyr')); expect(len('qasqyr')).toBeGreaterThan(len('tulki') * 2.5); });
  it('has light and dark places, not only an outline', () => { const p = sideView(weaponModel('qasqyr'), 8), tones = new Set<number>(); for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 3] === 255) tones.add((p.data[i]! << 16) | (p.data[i + 1]! << 8) | p.data[i + 2]!); expect(tones.size).toBeGreaterThan(4); });
  const guns = WEAPONS.filter((x) => x.slot === 1 || x.slot === 2).map((x) => ({ id: x.id, slot: x.slot, long: lengthOf(weaponModel(x.id)) }));
  it('knows how long a weapon is', () => { for (const g of guns) expect(sideView(weaponModel(g.id), 8).w / 8, g.id).toBeCloseTo(g.long, -0.3); expect(lengthOf(box(new PartKit(), 0, 'gunmetal'))).toBeCloseTo(10, 5); });
  it('fits the longest weapon into its tile, with some air around it', () => { const w = Math.max(...guns.map((g) => g.long)); for (const tile of [70, 88, 150, 240]) { const k = scaleIn(tile, w); expect(w * k, `${tile} pixels`).toBeLessThan(tile * 0.95); expect(w * k).toBeGreaterThan(tile * 0.75); } });
  it('draws a pistol large enough to tell it from another one, and still smaller than every long weapon', () => { const width = (g: { long: number }): number => g.long * scaleIn(88, g.long), short = guns.filter((g) => g.slot === 2).map(width), long = guns.filter((g) => g.slot === 1).map(width); expect(Math.min(...short)).toBeGreaterThan(30); expect(Math.max(...short)).toBeLessThan(Math.min(...long)); });
  it('keeps the order of lengths in the tiles', () => { const all = [...guns].sort((a, b) => a.long - b.long).map((g) => g.long * scaleIn(100, g.long)); expect(all).toEqual([...all].sort((a, b) => a - b)); });
  it('is still a drawing in a tile that has no width yet', () => { for (const tile of [0, 4, 30]) { const p = sideView(weaponModel('tulki'), scaleIn(tile, lengthOf(weaponModel('tulki')))); expect(p.w).toBeGreaterThan(6); expect(p.h).toBeGreaterThan(4); expect(p.data.length).toBe(p.w * p.h * 4); } });
  it('stands out against a dark tile: steel is lighter than the tile, and wood is brown', () => { const p = sideView(weaponModel('qasqyr'), 8); let steel = 0, many = 0, wood = 0, n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 3] === 255) { const [r, g, b] = [p.data[i]!, p.data[i + 1]!, p.data[i + 2]!]; n++; if (Math.max(r, g, b) - Math.min(r, g, b) < 24) { steel += r + g + b; many++; } else if (r > g && g > b) wood++; } expect(steel / many / 3, 'a tile is about 25').toBeGreaterThan(60); expect(wood / n).toBeGreaterThan(0.12); });
  it('is made quickly enough for a click', () => { const t = performance.now(); sideView(weaponModel('naizagai'), 12); expect(performance.now() - t).toBeLessThan(400); });
});
