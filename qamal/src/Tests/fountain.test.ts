import { describe, expect, it } from 'vitest';
import { Rng } from '../Engine/random.ts';
import { GRAVITY, KIND, Particles, type Grain } from '../Effects/particles.ts';
import { trickle } from '../Effects/recipes.ts';
import { MapBuilder } from '../Maps/builder.ts';
import '../Maps/kit.ts';
import { SARAI_META } from '../Maps/sarai.ts';
import { C, MASK } from '../Physics/surfaces.ts';
import { v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';

const b = new MapBuilder({ ...SARAI_META, id: 'square' }); b.floor(-400, -400, 400, 400, 0, 'pavers', 16); b.prop('fountain', 100, 50, 0, 0, { scale: 0.9 }); const map = b.finish(), world = new CollisionWorld(map.brushes), k = 0.9;
const fall = (x: number, y: number): number => { const t = world.ray(v3(100 + x, 50 + y, 200), v3(100 + x, 50 + y, -50), MASK.SHOT); return t.end.z; }, wet = (x: number, y: number, z: number): boolean => (world.contentsAt(v3(100 + x, 50 + y, z)) & C.WATER) !== 0;

describe('a fountain', () => {
  it('holds water in its basin, as round as that is', () => { expect(map.waters.length).toBe(1); expect(map.waters[0]!.round).toBe(true); const z = map.waters[0]!.z; expect(z).toBeGreaterThan(18 * k); expect(z).toBeLessThan(27 * k); for (const [x, y] of [[60, 0], [0, -60], [42, 42], [-42, 42]] as const) { expect(wet(x * k, y * k, z - 1)).toBe(true); expect(wet(x * k, y * k, z + 1)).toBe(false); } for (const [x, y] of [[52, 52], [-52, 52], [76, 0], [0, 76]] as const) expect(wet(x * k, y * k, z - 1)).toBe(false); });
  it('is open from above: a grenade sinks to the bottom, only its rim and its bowls are in the way', () => { for (let a = 0; a < 360; a += 7) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); expect(fall(55 * k * c, 55 * k * s)).toBeCloseTo(10 * k, 0); expect(fall(75 * k * c, 75 * k * s)).toBeCloseTo(27 * k, 0); expect(fall(25 * k * c, 25 * k * s)).toBeGreaterThan(45 * k); expect(fall(95 * k * c, 95 * k * s)).toBeCloseTo(0, 0); } });
  it('has no gap in its rim', () => { for (let a = 0; a < 360; a += 0.7) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), t = world.ray(v3(100 + 120 * c, 50 + 120 * s, 20 * k), v3(100 + 40 * c, 50 + 40 * s, 20 * k), MASK.SHOT); expect(t.hit).toBe(true); expect(Math.hypot(t.end.x - 100, t.end.y - 50)).toBeGreaterThan(76 * k); } });
  it('runs from bowl to bowl and into the basin', () => { const [top, low] = map.springs; expect(map.springs.length).toBe(2); expect(top!.p.x).toBeCloseTo(100); expect(top!.p.y).toBeCloseTo(50); expect(top!.r).toBeLessThan(low!.r); expect(top!.low).toBeCloseTo(low!.p.z, 0); expect(low!.low).toBeCloseTo(map.waters[0]!.z); });
});

describe('the water that runs over a rim', () => {
  const s = { p: v3(100, 50, 60), r: 30, low: 20 }, drops: Partial<Grain>[] = [], r = new Rng(5); for (let i = 0; i < 200; i++) trickle(s, [1, 1, 1], r, (g) => drops.push(g));
  it('leaves the rim all around and falls outside of it', () => { const seen = new Set<number>(); for (const g of drops.filter((q) => q.kind === KIND.STREAK)) { const x = g.p!.x - 100, y = g.p!.y - 50; expect(Math.hypot(x, y)).toBeCloseTo(30, 0); expect(g.p!.z).toBeCloseTo(60, 0); expect(x * g.v!.x + y * g.v!.y).toBeGreaterThan(0); seen.add(Math.round(Math.atan2(y, x) / 0.8)); } expect(seen.size).toBeGreaterThan(6); });
  it('is gone soon after it has met the water below', () => { const fallTime = Math.sqrt((2 * 40) / GRAVITY); for (const g of drops.filter((q) => q.kind === KIND.STREAK)) { expect(g.floor).toBe(20); expect(g.life).toBeGreaterThan(fallTime); expect(g.life).toBeLessThan(fallTime * 1.6); } const p = new Particles(400); for (const g of drops) p.add(g); p.step(fallTime * 0.95); const n = p.write(), o = Array.from({ length: n }, (_, i) => p.b[i * 4 + 3] === KIND.STREAK ? p.b[i * 4 + 2]! : 21); expect(Math.min(...o)).toBeGreaterThan(19); for (let i = 0; i < 30; i++) p.step(1 / 60); expect(p.write()).toBe(0); });
});
