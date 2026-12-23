import { describe, expect, it } from 'vitest';
import { Quake, shockOf } from '../Client/quake.ts';

describe('the ground trembles', () => {
  const most = (q: Quake): number => Math.max(Math.abs(q.x), Math.abs(q.y), Math.abs(q.z), Math.abs(q.roll));
  it('stronger near a blast than far from it, and not at all beyond', () => { expect(shockOf(50, 380)).toBeGreaterThan(0.7); expect(shockOf(400, 380)).toBeLessThan(shockOf(150, 380)); expect(shockOf(400, 380)).toBeGreaterThan(0.05); expect(shockOf(3000, 380)).toBe(0); });
  it('moves the picture a little and comes to rest within a second', () => { const q = new Quake(); q.step(0.01); expect(most(q)).toBe(0); q.hit(1); let far = 0; for (let t = 0; t < 0.3; t += 1 / 60) { q.step(1 / 60); far = Math.max(far, most(q)); } expect(far).toBeGreaterThan(0.6); expect(far).toBeLessThan(5); for (let t = 0; t < 0.9; t += 1 / 60) q.step(1 / 60); expect(most(q)).toBeLessThan(0.06); });
  it('lasts longer after something large', () => { const q = new Quake(), left = (long?: number): number => { q.rest(); q.hit(1, long); let far = 0; for (let t = 0; t < 1.2; t += 1 / 60) { q.step(1 / 60); if (t > 0.7) far = Math.max(far, most(q)); } return far; }; expect(left()).toBeLessThan(0.1); expect(left(4)).toBeGreaterThan(0.5); expect(left(), 'the next small one is short again').toBeLessThan(0.1); });
  it('is not added up by many at once, and is forgotten at a new start', () => { const q = new Quake(); let far = 0; for (let i = 0; i < 9; i++) q.hit(1); for (let i = 0; i < 20; i++) { q.step(1 / 60); far = Math.max(far, most(q)); } expect(far).toBeLessThan(5); q.rest(); q.step(0.01); expect(most(q)).toBe(0); });
});
