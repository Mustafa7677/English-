import { describe, expect, it } from 'vitest';
import { MapBuilder } from '../Maps/builder.ts';
import { gable } from '../Maps/kit.ts';
import { SARAI_META } from '../Maps/sarai.ts';
import { MASK } from '../Physics/surfaces.ts';
import { v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { drawn } from './see.ts';

describe.each(['x', 'y'] as const)('a pitched roof with its ridge along %s', (along) => {
  const b = new MapBuilder({ ...SARAI_META, id: 'roof' }), X = along === 'x' ? 400 : 240, Y = along === 'x' ? 240 : 400; b.boxB(0, 0, 0, X, Y, 200, 'plaster'); gable(b, 0, 0, X, Y, 200, { along, rise: 90, out: 14, sk: 'corrugated', end: 'wood' }); const map = b.finish(), { rays } = drawn(map), world = new CollisionWorld(map.brushes);
  const across = (x: number, y: number): number => (along === 'x' ? y : x), height = (x: number, y: number): number => 200 + 90 * (1 - Math.abs(across(x, y) - 120) / 120);
  it('covers the house and reaches over its walls', () => { for (let x = -13; x < X + 13; x += 9.7) for (let y = -13; y < Y + 13; y += 9.7) { const over = along === 'x' ? x < -9 || x > X + 9 : y < -9 || y > Y + 9; if (over) continue; expect(rays.trace(x, y, 600, 0, 0, -1, 900)).toBeGreaterThanOrEqual(0); expect(rays.back).toBe(false); expect(600 - rays.t).toBeGreaterThan(height(x, y) - 2); expect(600 - rays.t).toBeLessThan(height(x, y) + 9); } });
  it('stops what falls on it where it is drawn', () => { for (let x = 3; x < X; x += 17) for (let y = 3; y < Y; y += 17) { const t = world.ray(v3(x, y, 600), v3(x, y, 100), MASK.SHOT); expect(Math.abs(t.end.z - height(x, y))).toBeLessThan(1.5); } });
  it('stops shots at its eaves as well', () => { for (let s = 6; s < 400; s += 13) for (const d of [3, 8, 12]) for (const side of [-1, 1]) { const c = side < 0 ? -d : 240 + d, [x, y] = along === 'x' ? [Math.min(s, X), c] : [c, Math.min(s, Y)], t = world.ray(v3(x, y, 60), v3(x, y, 400), MASK.SHOT); expect(rays.trace(x, y, 60, 0, 0, 1, 900)).toBeGreaterThanOrEqual(0); expect(t.fraction).toBeLessThan(1); expect(Math.abs(t.end.z - 60 - rays.t)).toBeLessThan(1); } });
  it('is closed: no light gets in, and nobody looks at its inside from the street', () => {
    for (let a = 0; a < 6.28; a += 0.21) for (const up of [0.05, 0.3, 0.6, 0.9]) { const k = Math.sqrt(1 - up * up); expect(rays.trace(X / 2, Y / 2, 204, Math.cos(a) * k, Math.sin(a) * k, up, 900)).toBeGreaterThanOrEqual(0); }
    for (let s = 4; s < 400; s += 11) for (const d of [3, 8, 12]) for (const side of [-1, 1]) { const c = side < 0 ? -d : 240 + d, [x, y] = along === 'x' ? [Math.min(s, X), c] : [c, Math.min(s, Y)]; expect(rays.trace(x, y, 20, 0, 0, 1, 900)).toBeGreaterThanOrEqual(0); expect(rays.back).toBe(false); }
    for (let c = 4; c < 240; c += 7) for (const e of [-4, 404]) { const [x, y] = along === 'x' ? [e, c] : [c, e]; expect(rays.trace(x, y, 20, 0, 0, 1, 900)).toBeGreaterThanOrEqual(0); expect(rays.back).toBe(false); }
    // straight at the boards of its ends
    for (let c = 20; c < 220; c += 13) for (const e of [-1, 1]) { const z = 200 + (90 * (1 - Math.abs(c - 120) / 120)) / 2, [x, y, dx, dy] = along === 'x' ? [e < 0 ? -60 : X + 60, c, -e, 0] : [c, e < 0 ? -60 : Y + 60, 0, -e]; expect(rays.trace(x!, y!, z, dx!, dy!, 0, 90)).toBeGreaterThanOrEqual(0); expect(rays.back).toBe(false); }
  });
});
