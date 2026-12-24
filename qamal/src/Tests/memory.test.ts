import { describe, expect, it } from 'vitest';
import { Memory, zonesFor } from '../Bots/memory.ts';
import { v3 } from '../Physics/vec.ts';

describe('what bots remember of the others', () => {
  it('leans towards the site to which they have come, more with every time, and forgets it again', () => {
    const m = new Memory(); expect(m.lean).toBe(0); m.came('A', 40); const one = m.lean; expect(one).toBeGreaterThan(0.1); m.came('A', 40); m.came('A', 40); const three = m.lean; expect(three).toBeGreaterThan(one + 0.15); expect(three).toBeLessThan(1);
    m.came('B', 40); expect(m.lean).toBeLessThan(three); for (let i = 0; i < 4; i++) m.came('B', 40); expect(m.lean).toBeLessThan(-0.2);
  });
  it('knows whether they come at once', () => { const m = new Memory(); expect(m.soon).toBe(0); m.came('A', 9); m.came('B', 11); expect(m.soon).toBeGreaterThan(0.6); m.came('B', 60); m.came('A', 70); m.came('A', 70); expect(m.soon).toBeLessThan(0.4); });
  it('knows how strongly they have held each site', () => { const m = new Memory(); expect(m.held('A')).toBe(m.held('B')); m.stood('A', 3); m.stood('B', 1); expect(m.held('A')).toBeGreaterThan(m.held('B') + 0.8); for (let i = 0; i < 4; i++) { m.stood('A', 1); m.stood('B', 3); } expect(m.held('B')).toBeGreaterThan(m.held('A') + 0.8); });
  it('knows what of its own has worked', () => { const m = new Memory(); expect(m.luck('rush A')).toBe(0); m.tried('rush A', true); expect(m.luck('rush A')).toBeGreaterThan(0.3); m.tried('storm B', false); m.tried('storm B', false); expect(m.luck('storm B')).toBeLessThan(-0.3); expect(m.luck('rush A')).toBeGreaterThan(m.luck('storm B')); for (let i = 0; i < 8; i++) m.tried('split A', false); expect(Math.abs(m.luck('rush A')), 'long ago').toBeLessThan(0.2); });
  it('remembers where they have stood, the most usual place first, and that one place is one', () => {
    const m = new Memory(); m.saw(v3(100, 100, 0)); m.saw(v3(900, 0, 0)); m.saw(v3(130, 90, 0)); const l = m.haunts(3); expect(l).toHaveLength(2); expect(Math.hypot(l[0]!.x - 115, l[0]!.y - 95)).toBeLessThan(40); m.fade(); m.fade(); m.fade(); m.fade(); m.fade(); m.fade(); m.fade(); m.fade(); m.saw(v3(-500, 0, 0)); expect(m.haunts(1)[0]!.x).toBe(-500);
  });
  it('knows where its own have fallen', () => { const m = new Memory(); expect(m.grave(v3())).toBe(0); m.fell(v3(10, 0, 0)); const once = m.grave(v3()); expect(once).toBeGreaterThan(0.5); m.fell(v3(-20, 0, 0)); expect(m.grave(v3())).toBeGreaterThan(once); expect(m.grave(v3(400, 0, 0))).toBe(0); });
  it('does not grow without end', () => { const m = new Memory(); for (let i = 0; i < 500; i++) { m.saw(v3(i * 200, 0, 0)); m.fell(v3(i * 200, 0, 0)); } expect(m.haunts(1000).length).toBeLessThanOrEqual(24); });
});

describe('where five defenders stand', () => {
  const count = (z: readonly string[], x: string): number => z.filter((q) => q === x).length, many = (lean: number, wits: number, need: ('A' | 'B' | 'M')[] | null = null, n = 5) => { let k = 0; const l = Array.from({ length: 400 }, () => zonesFor(n, lean, wits, need, () => (k = (k * 0.618034 + 0.41) % 1))), mean = (x: string): number => l.reduce((s, z) => s + count(z, x), 0) / l.length; return { l, a: mean('A'), b: mean('B'), m: mean('M') }; };
  it('is two at each site and one between them, when nothing is known', () => { const { l, a, b } = many(0, 1); for (const z of l) { expect(z).toHaveLength(5); expect(count(z, 'A')).toBeGreaterThan(0); expect(count(z, 'B')).toBeGreaterThan(0); } expect(a).toBeCloseTo(b, 0); });
  it('is more of them where the others usually come, if they are clever enough', () => { const clever = many(0.6, 1), dull = many(0.6, 0); expect(clever.a).toBeGreaterThan(clever.b + 1); expect(Math.abs(dull.a - dull.b)).toBeLessThan(0.5); expect(many(-0.6, 1).b).toBeGreaterThan(many(-0.6, 1).a + 1); });
  it('leaves no site empty while there are enough', () => { for (const lean of [-1, 1]) for (const z of many(lean, 1).l) { expect(count(z, 'A')).toBeGreaterThan(0); expect(count(z, 'B')).toBeGreaterThan(0); } });
  it('fits any number of them and a town in which one site is harder to reach', () => { for (const n of [0, 1, 2, 3, 4, 5, 6]) for (const z of many(0, 1, null, n).l.slice(0, 20)) { expect(z).toHaveLength(n); if (n >= 2) { expect(count(z, 'A')).toBeGreaterThan(0); expect(count(z, 'B')).toBeGreaterThan(0); } } const w = many(0, 1, ['B', 'A', 'B', 'A', 'B', 'M']); expect(w.b).toBeGreaterThan(w.a); });
});
