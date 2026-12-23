import { describe, expect, it } from 'vitest';
import { PartKit } from '../Models/weapons/parts.ts';
import { weaponModel } from '../Models/weapons/index.ts';
import { scaleIn, sideView, type Picture } from '../UI/sideView.ts';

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
  it('fills its half of the rack where there is room', () => { expect(scaleIn(825, 319, 5)).toBeCloseTo(400 / 104); expect(scaleIn(1920, 1080, 12)).toBeCloseTo(900 / 104); expect(scaleIn(393, 740, 5)).toBeCloseTo(343 / 104); expect(scaleIn(3840, 1080, 12)).toBeCloseTo(9.6); });
  it('is still a drawing when the keyboard of an upright phone leaves a window that is wider than high', () => {
    for (let u = 4; u <= 16; u++) for (let w = 200; w <= 2600; w += 57) for (let h = 50; h <= 1500; h += 45) expect(scaleIn(w, h, u), `${w}×${h}, ${u}`).toBeGreaterThanOrEqual(1);
    for (const [w, h] of [[393, 330], [412, 360], [384, 300]] as const) { const p = sideView(weaponModel('tulki'), scaleIn(w, h, 5)); expect(p.w, `${w}×${h}`).toBeGreaterThan(6); expect(p.h).toBeGreaterThan(4); expect(p.data.length).toBe(p.w * p.h * 4); }
  });
  it('is made quickly enough for a click', () => { const t = performance.now(); sideView(weaponModel('naizagai'), 12); expect(performance.now() - t).toBeLessThan(400); });
});
