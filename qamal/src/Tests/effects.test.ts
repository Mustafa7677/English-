import { describe, expect, it } from 'vitest';
import { Rng } from '../Engine/random.ts';
import { Cases } from '../Effects/cases.ts';
import { Marks, MARK } from '../Effects/marks.ts';
import { KIND, Particles, type Grain } from '../Effects/particles.ts';
import { bolt, breakPane, embers, erupt, explode, glare, hitDust, Loose, markOf, smash, splash, wick } from '../Effects/recipes.ts';
import { hazeOf } from '../Effects/haze.ts';
import { Cloud } from '../Game/smoke.ts';
import { weapon } from '../Weapons/defs.ts';
import { Ripples } from '../Effects/ripples.ts';
import { SURFACES, surfaceId } from '../Physics/surfaces.ts';
import { clamp, dot, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { box, floor } from './helpers.ts';

const LIGHT = [1, 0.9, 0.8] as const;
describe('particles', () => {
  const run = (p: Particles, sec: number, dt = 1 / 60): void => { for (let t = 0; t < sec - 1e-9; t += dt) p.step(dt); };
  it('live for their time and are gone', () => { const p = new Particles(50); p.add({ life: 0.5, p: v3(1, 2, 3) }); run(p, 0.4); expect(p.write()).toBe(1); expect([...p.a.slice(0, 3)]).toEqual([1, 2, 3]); run(p, 0.2); expect(p.write()).toBe(0); });
  it('fall, slow down and grow', () => { const p = new Particles(9); p.add({ life: 5, p: v3(0, 0, 500), v: v3(100, 0, 0), gravity: 1, drag: 0, size: 2, grow: 3 }); run(p, 1); p.write(); expect(p.a[0]).toBeCloseTo(100, 0); expect(p.a[2]).toBeCloseTo(500 - 400, -1.2); expect(p.a[3]).toBeCloseTo(5, 1); p.add({ life: 5, v: v3(100, 0, 0), drag: 4 }); run(p, 3); p.write(); expect(p.a[4]).toBeCloseTo(25, 0); });
  it('stay on the floor that is under them', () => { const p = new Particles(9); p.add({ life: 5, p: v3(0, 0, 40), v: v3(30, 0, 0), gravity: 1, floor: 0 }); run(p, 3); p.write(); expect(p.a[2]).toBeGreaterThanOrEqual(0); expect(p.a[2]).toBeLessThan(2); const x = p.a[0]!; run(p, 0.5); p.write(); expect(p.a[0]! - x).toBeLessThan(1); });
  it('never outgrow their room; the oldest give way', () => { const p = new Particles(20); for (let i = 0; i < 100; i++) p.add({ life: 9, p: v3(i, 0, 0) }); expect(p.write()).toBe(20); expect(Math.min(...Array.from({ length: 20 }, (_, i) => p.a[i * 4]!))).toBe(80); });
  it('fade out softly', () => { const p = new Particles(5); p.add({ life: 1, color: [1, 1, 1], alpha: 0.8 }); run(p, 0.5); p.write(); const mid = p.c[3]!; run(p, 0.45); p.write(); expect(mid).toBeGreaterThan(0.2); expect(p.c[3]).toBeLessThan(mid * 0.35); });
  it('are dimmed by what hangs before them', () => { const p = new Particles(5); for (const x of [0, 100]) p.add({ life: 1, p: v3(x, 0, 0), color: [2, 2, 2], alpha: 1, rise: 0 }); p.write(); const free = [...p.c.slice(0, 8)]; p.write((q) => (q.x > 50 ? 0.25 : 1)); expect([...p.c.slice(0, 4)]).toEqual(free.slice(0, 4)); for (let i = 4; i < 8; i++) expect(p.c[i]).toBeCloseTo(free[i]! * 0.25, 5); });
  it('stretch a streak behind its head', () => { const p = new Particles(5); p.add({ kind: KIND.STREAK, life: 1, v: v3(1000, 0, 0), trail: 0.1 }); run(p, 0.2); p.write(); expect(p.b[0]! - p.a[0]!).toBeCloseTo(100, 0); expect(p.b[0]).toBeCloseTo(200, -1); expect(p.b[7 - 4]).toBe(KIND.STREAK); });
  it('can be a line that stays between two places', () => { const p = new Particles(5); p.add({ kind: KIND.STREAK, life: 1, p: v3(1, 2, 3), to: v3(40, 50, 60), rise: 0 }); p.write(); expect([...p.a.slice(0, 3), ...p.b.slice(0, 3)]).toEqual([1, 2, 3, 40, 50, 60]); run(p, 0.3); p.write(); expect([...p.a.slice(0, 3), ...p.b.slice(0, 3)]).toEqual([1, 2, 3, 40, 50, 60]); p.add({ kind: KIND.STREAK, life: 2, p: v3(9, 9, 9), v: v3(100, 0, 0), trail: 0.1 }); run(p, 0.9); p.write(); expect(p.b[0]! - p.a[0]!, 'the next one flies again').toBeCloseTo(10, 0); });
});

describe('the spark of a stun gun', () => {
  const A = v3(10, 0, 50), B = v3(150, 60, 40), of = (seed: number, much = 1): Grain[] => { const l: Grain[] = []; bolt(A, B, new Rng(seed), much, (x) => l.push(x as Grain)); return l; }, off = (p: V3): number => { const d = v3(B.x - A.x, B.y - A.y, B.z - A.z), k = dot(v3(p.x - A.x, p.y - A.y, p.z - A.z), d) / dot(d, d); return Math.hypot(p.x - A.x - d.x * k, p.y - A.y - d.y * k, p.z - A.z - d.z * k); }, same = (a: V3, b: V3): boolean => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-6;
  it('leads from the muzzle to what it meets without a gap', () => { const l = of(1).filter((x) => x.kind === KIND.STREAK && x.to); let at = A, n = 0; while (!same(at, B) && n++ < 60) { const next = l.find((x) => same(x.p, at) && dot(v3(x.to!.x - at.x, x.to!.y - at.y, x.to!.z - at.z), v3(B.x - A.x, B.y - A.y, B.z - A.z)) > 0); expect(next, `after ${n} pieces`).toBeDefined(); at = next!.to!; } expect(same(at, B)).toBe(true); expect(n).toBeGreaterThan(6); });
  it('is jagged, blue, and another one every time, but keeps near the straight line', () => { const l = of(2).filter((x) => x.to), far = l.map((x) => off(x.p)); expect(Math.max(...far)).toBeGreaterThan(2.5); expect(Math.max(...far)).toBeLessThan(26); for (const x of l) { expect(x.color[2]).toBeGreaterThan(x.color[0] * 1.4); expect(x.life).toBeLessThan(0.09); } expect(of(3).map((x) => x.p)).not.toEqual(of(2).map((x) => x.p)); });
  it('ends in sparks that fall, fewer on weak machines', () => { const fly = (much: number): Grain[] => of(4, much).filter((x) => !x.to && x.kind === KIND.STREAK); expect(fly(1).length).toBeGreaterThan(5); expect(fly(0.4).length).toBeLessThan(fly(1).length); for (const x of fly(1)) { expect(Math.hypot(x.p.x - B.x, x.p.y - B.y, x.p.z - B.z)).toBeLessThan(6); expect(x.gravity).toBeGreaterThan(0.3); } });
});

describe('what a bullet throws up', () => {
  const N = v3(0, -1, 0), D = v3(0.2, 0.95, -0.2);
  it('differs by surface and always leaves the wall', () => {
    for (let s = 0; s < SURFACES.length; s++) { const list: { kind?: number; v?: V3; life?: number; size?: number; color?: readonly number[] }[] = []; hitDust(s, v3(), N, D, LIGHT, new Rng(4), 1, (x) => list.push(x)); expect(list.length, SURFACES[s]).toBeGreaterThan(2); for (const x of list) { expect(dot(x.v ?? v3(), N), SURFACES[s]).toBeGreaterThanOrEqual(-1e-6); expect(x.life).toBeGreaterThan(0); expect((x.color ?? [1]).every((c) => Number.isFinite(c) && c >= 0)).toBe(true); } }
    const sparks = (s: 'metal' | 'sand'): number => { let n = 0; hitDust(surfaceId(s), v3(), N, D, LIGHT, new Rng(1), 1, (x) => { if (x.kind === KIND.STREAK) n++; }); return n; }; expect(sparks('metal')).toBeGreaterThan(3); expect(sparks('sand')).toBe(0);
  });
  it('is less on weak machines', () => { const count = (k: number): number => { let n = 0; hitDust(0, v3(), N, D, LIGHT, new Rng(1), k, () => n++); return n; }; expect(count(0.4)).toBeLessThan(count(1)); });
  /** How much of the place that was hit the dust hides from somebody who stands before the wall; the clouds are drawn soft and thin out towards the wall. */
  const hidden = (p: Particles): number => { let through = 1; for (let i = 0, n = p.write(); i < n; i++) { const o = i * 4; if (p.b[o + 3] !== KIND.PUFF) continue; const at = v3(p.a[o], p.a[o + 1], p.a[o + 2]), size = p.a[o + 3]!, far = dot(at, N), side = Math.sqrt(Math.max(0, dot(at, at) - far * far)), x = clamp((1 - side / size) / 0.85, 0, 1); through *= 1 - p.c[o + 3]! * x * x * (3 - 2 * x) * clamp(far / (size * 0.6 + 1), 0, 1); } return 1 - through; };
  const burst = (shots: number, after: number, seed: number): number => { const p = new Particles(900), r = new Rng(seed), l = new Loose(); let t = 0; const wait = (sec: number): void => { for (const end = t + sec; t < end - 1e-9; t += 1 / 60) p.step(1 / 60); }; for (let i = 0; i < shots; i++) { if (i) wait(0.1); hitDust(surfaceId('plaster'), v3(), N, D, LIGHT, r, 1, p.add, -Infinity, l.take(v3(), t)); } wait(after); return hidden(p); };
  const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], mean = (f: (seed: number) => number): number => SEEDS.reduce((n, s) => n + f(s), 0) / SEEDS.length;
  it('raises a cloud that lets the hole be seen a moment later', () => { expect(mean((s) => burst(1, 0.06, s))).toBeGreaterThan(0.25); expect(mean((s) => burst(1, 0.25, s))).toBeLessThan(0.3); });
  it('blows the loose dust off a place only once, so that a burst does not hide where it goes', () => { expect(mean((s) => burst(7, 0.12, s))).toBeLessThan(0.45); const l = new Loose(); expect(l.take(v3(), 0)).toBe(1); expect(l.take(v3(3, 0, 0), 0)).toBe(1); expect(l.take(v3(3, 0, 0), 0.1)).toBeLessThan(0.5); expect(l.take(v3(90, 0, 0), 0.1)).toBe(1); expect(l.take(v3(), 9)).toBe(1); });
  it('leaves a mark that suits the surface', () => { expect(markOf(surfaceId('metal'))).toBe(MARK.METAL); expect(markOf(surfaceId('wood'))).toBe(MARK.WOOD); expect(markOf(surfaceId('sand'))).toBe(MARK.SOFT); expect(markOf(surfaceId('water'))).toBeNull(); for (let s = 0; s < SURFACES.length; s++) expect(markOf(s) === null || Number.isInteger(markOf(s))).toBe(true); });
  it('spreads the pieces of a pane over the whole pane', () => { const c = [v3(0, 0, 100), v3(60, 0, 100), v3(60, 0, 160), v3(0, 0, 160)] as const, list: V3[] = []; breakPane([...c] as [V3, V3, V3, V3], v3(0, 1, 0), v3(30, 0, 130), LIGHT, new Rng(2), 1, 0, (x) => { if (x.kind === KIND.CHIP) list.push(x.p!); }); expect(list.length).toBeGreaterThan(30); expect(Math.min(...list.map((p) => p.x))).toBeLessThan(10); expect(Math.max(...list.map((p) => p.x))).toBeGreaterThan(50); expect(list.every((p) => p.x >= 0 && p.x <= 60 && p.z >= 100 && p.z <= 160)).toBe(true); });
});

describe('grenades that go off', () => {
  const P = v3(5, 6, 12), what = (f: typeof explode | typeof glare | typeof erupt, much = 1): { kind?: number; p?: V3; v?: V3; life?: number; color?: readonly number[]; alpha?: number }[] => { const l: ReturnType<typeof what> = []; f(P, LIGHT, new Rng(4), much, 10, (x) => l.push(x)); return l; };
  it('throw fire, dust, splinters and sparks, nothing below the ground', () => { const l = what(explode), of = (k: number): number => l.filter((x) => (x.kind ?? KIND.PUFF) === k).length; expect(of(KIND.PUFF)).toBeGreaterThan(12); expect(of(KIND.CHIP)).toBeGreaterThan(8); expect(of(KIND.STREAK)).toBeGreaterThan(8); expect(l.some((x) => x.alpha === 0 && (x.color?.[0] ?? 0) > 5)).toBe(true); for (const x of l) { expect(x.p!.z).toBeGreaterThanOrEqual(10); expect((x.color ?? [1]).every((c) => Number.isFinite(c) && c >= 0)).toBe(true); expect(x.life).toBeGreaterThan(0); } });
  it('are less on weak machines', () => { expect(what(explode, 0.4).length).toBeLessThan(what(explode).length * 0.7); });
  it('glare white and leave little smoke when they only dazzle', () => { const l = what(glare), hot = l.filter((x) => x.alpha === 0), c = hot[0]!.color!; expect(hot.length).toBeGreaterThan(3); expect(Math.min(...c)).toBeGreaterThan(Math.max(...c) * 0.6); expect(l.filter((x) => (x.alpha ?? 1) > 0).length).toBeLessThan(what(explode).filter((x) => (x.alpha ?? 1) > 0).length / 2); });
});

describe('fire', () => {
  const P = v3(5, 6, 12), what = (f: typeof smash, much = 1, seed = 4): Partial<Grain>[] => { const l: Partial<Grain>[] = []; f(P, LIGHT, new Rng(seed), much, 10, (x) => l.push(x)); return l; }, kind = (l: Partial<Grain>[], k: number): Partial<Grain>[] => l.filter((x) => (x.kind ?? KIND.PUFF) === k);
  it('begins with the splinters of a bottle and a flare, not with a blast', () => { const l = what(smash); expect(kind(l, KIND.CHIP).length).toBeGreaterThan(8); expect(l.some((x) => x.alpha === 0 && x.color![0]! > 5)).toBe(true); expect(l.length).toBeLessThan(what(explode).length * 0.8); expect(kind(l, KIND.PUFF).filter((x) => x.alpha! > 0.4)).toHaveLength(0); for (const x of l) { expect(x.p!.z).toBeGreaterThanOrEqual(10); expect(x.life).toBeGreaterThan(0); } expect(what(smash, 0.4).length).toBeLessThan(l.length * 0.7); });
  it('throws up embers that rise, and smoke so thin that one can look through it', () => {
    const l = Array.from({ length: 60 }, (_, i) => what(embers, 1, i)).flat(), hot = kind(l, KIND.STREAK), soft = kind(l, KIND.PUFF); expect(hot.length).toBeGreaterThan(20); expect(soft.length).toBeGreaterThan(5); expect(soft.length).toBeLessThan(hot.length); for (const x of hot) { expect(x.v!.z).toBeGreaterThan(20); expect(x.color![0]!).toBeGreaterThan(x.color![2]! * 5); expect(x.gravity ?? 0).toBeLessThan(0.1); } for (const x of soft) { expect(x.alpha!).toBeLessThan(0.35); expect(x.v!.z).toBeGreaterThan(20); }
  });
  it('burns small on the rag of a bottle: short-lived, near the rag, rising', () => { const l = Array.from({ length: 40 }, (_, i) => what(wick, 1, i)).flat(); expect(l.length).toBeGreaterThan(20); for (const x of l) { expect(x.life!).toBeLessThan(0.4); expect(x.size!).toBeLessThan(2.5); expect(Math.hypot(x.p!.x - P.x, x.p!.y - P.y, x.p!.z - P.z)).toBeLessThan(2); expect(x.v!.z).toBeGreaterThan(0); expect(x.color![0]!).toBeGreaterThan(x.color![2]! * 4); } });
});

describe('the bomb that goes off', () => {
  const P = v3(5, 6, 12), what = (f: typeof explode, much = 1): { kind?: number; p: V3; v?: V3; life: number; size: number; grow?: number; color?: readonly number[]; alpha?: number }[] => { const l: unknown[] = []; f(P, LIGHT, new Rng(4), much, 10, (x) => l.push(x)); return l as never; }, reach = (f: typeof explode): number => Math.max(...what(f).filter((x) => (x.kind ?? KIND.PUFF) === KIND.PUFF).map((x) => x.size + (x.grow ?? 0) * x.life));
  it('is far larger than a grenade and hangs in the air for longer, but leaves nothing below the ground', () => { expect(reach(erupt)).toBeGreaterThan(reach(explode) * 1.8); const long = (f: typeof explode): number => Math.max(...what(f).map((x) => x.life)); expect(long(erupt)).toBeGreaterThan(long(explode) * 1.4); for (const x of what(erupt)) { expect(x.p.z).toBeGreaterThanOrEqual(10); expect(x.life).toBeGreaterThan(0); expect(Number.isFinite(x.size)).toBe(true); } });
  it('is a ball of fire: thick, red and yellow, and it rises for a while before it turns into smoke', () => { const fire = what(erupt).filter((x) => (x.kind ?? KIND.PUFF) === KIND.PUFF && x.alpha! > 0.5 && x.color![0]! > 2); expect(fire.length).toBeGreaterThan(9); for (const f of fire) { expect(f.color![0]!).toBeGreaterThan(f.color![2]! * 6); expect(f.life).toBeGreaterThan(0.4); expect(f.life).toBeLessThan(1.6); } expect(fire.filter((f) => f.v!.z > 100).length).toBeGreaterThan(5); });
  it('sends dust far along the ground, and is less on weak machines', () => { const wave = what(erupt).filter((x) => (x.kind ?? KIND.PUFF) === KIND.PUFF && x.p.z < 30 && Math.hypot(x.v?.x ?? 0, x.v?.y ?? 0) > 700); expect(wave.length).toBeGreaterThan(8); expect(what(erupt).length).toBeLessThan(400); expect(what(erupt, 0.4).length).toBeLessThan(what(erupt).length * 0.7); });
});

describe('light in smoke', () => {
  const cloud = (): Cloud => { const c = new Cloud(new CollisionWorld([floor()]), v3(0, 0, 2), weapon('smoke').grenade!); c.ahead(4); return c; }, SUN = v3(0.8, 0, 0.6);
  it('holds the thickness of every cell as it is now', () => { const c = cloud(), h = hazeOf(c, SUN, () => true); expect(h.length).toBe(c.nx * c.ny * c.nz * 2); for (let i = 0; i < c.now.length; i++) expect(Math.abs(h[i * 2]! / 255 - c.now[i]!)).toBeLessThan(0.003); });
  it('is brighter towards the sun, and dark where a wall stands before it', () => {
    const c = cloud(), at = (h: Uint8Array, x: number): number => { const i = Math.round((x - c.org.x) / 28), j = Math.round(-c.org.y / 28), k = Math.round((60 - c.org.z) / 28); return h[(i + (j + k * c.ny) * c.nx) * 2 + 1]!; }, sun = hazeOf(c, SUN, () => true), none = hazeOf(c, SUN, () => false); expect(at(sun, 100)).toBeGreaterThan(at(sun, -100) * 1.5); expect(at(sun, 100)).toBeGreaterThan(90); expect(Math.max(...none.filter((_, i) => i % 2))).toBe(0);
  });
});

describe('bullet marks', () => {
  it('use the room of the oldest when all is taken', () => { const m = new Marks(4); for (let i = 0; i < 6; i++) m.add(v3(i, 0, 0), v3(0, 0, 1), MARK.STONE, 2, 0.3); expect(m.count).toBe(4); expect([0, 1, 2, 3].map((i) => m.place[i * 4])).toEqual([4, 5, 2, 3]); expect(m.changed).toBe(true); m.clear(); expect(m.count).toBe(0); });
});

describe('spent cases', () => {
  it('fly, ring on the floor and lie down', () => {
    const w = new CollisionWorld([floor()]), rings: number[] = [], c = new Cases(w, 8, (_k, _p, speed) => rings.push(speed)); c.eject('rifle', v3(0, 0, 60), v3(0, -1, 0.5), v3(), new Rng(3)); let high = 0; for (let i = 0; i < 240; i++) { c.step(1 / 60); high = Math.max(high, c.list[0]!.xf.z); }
    const e = c.list[0]!, axis = e.xf.dir(0, 0, 1); expect(high).toBeGreaterThan(62); expect(e.xf.z).toBeGreaterThan(0); expect(e.xf.z).toBeLessThan(0.6); expect(Math.abs(axis[2]!)).toBeLessThan(0.15); expect(Math.hypot(e.xf.x, e.xf.y)).toBeLessThan(220); expect(e.xf.y).toBeLessThan(-15); expect(rings.length).toBeGreaterThanOrEqual(1); expect(rings.length).toBeLessThan(6); const x = e.xf.x; c.step(1 / 60); expect(e.xf.x).toBe(x);
  });
  it('do not go through walls', () => { const w = new CollisionWorld([floor(), box(-100, -40, 0, 100, -30, 200)]), c = new Cases(w, 8, () => {}); for (let i = 0; i < 8; i++) c.eject('pistol', v3(0, -14, 60), v3(0, -1, 0.3), v3(), new Rng(i)); for (let i = 0; i < 200; i++) c.step(1 / 60); for (const e of c.list) expect(e.xf.y).toBeGreaterThan(-30.1); });
  it('are taken away after a while, the oldest first', () => { const c = new Cases(new CollisionWorld([floor()]), 3, () => {}); for (let i = 0; i < 5; i++) c.eject('shell', v3(i * 50, 0, 40), v3(0, 1, 0), v3(), new Rng(i)); expect(c.list.filter((x) => x.live)).toHaveLength(3); for (let i = 0; i < 60 * 30; i++) c.step(1 / 60); expect(c.list.filter((x) => x.live)).toHaveLength(0); });
  it('come from every weapon that throws one', () => { const c = new Cases(new CollisionWorld([floor()]), 3, () => {}); c.eject('none', v3(), v3(0, 1, 0), v3(), new Rng(1)); expect(c.list.filter((x) => x.live)).toHaveLength(0); });
});

describe('water that is hit', () => {
  const Z = 66, P = v3(10, 20, Z), rise = (power: number, much = 1): { top: number; low: number; n: number; late: number } => { const p = new Particles(900), o = { top: 0, low: 0, n: 0, late: 0 }; splash(P, LIGHT, new Rng(3), much, power, p.add); o.n = p.write(); for (let t = 0; t < 1.6; t += 1 / 60) { p.step(1 / 60); const n = p.write(); for (let i = 0; i < n; i++) { const h = p.a[i * 4 + 2]! - Z; o.top = Math.max(o.top, h); o.low = Math.min(o.low, h); } o.late = n; } return o; };
  it('throws up drops that fall back and are gone where they meet the surface', () => { const s = rise(1); expect(s.n).toBeGreaterThan(12); expect(s.top).toBeGreaterThan(14); expect(s.top).toBeLessThan(70); expect(s.low).toBeGreaterThan(-5); /* one picture's fall */ expect(s.late).toBe(0); });
  it('jumps higher when it is hit harder, and is less on weak machines', () => { expect(rise(1.8).top).toBeGreaterThan(rise(0.6).top * 1.3); expect(rise(1, 0.4).n).toBeLessThan(rise(1).n); });
  it('carries rings that widen and die away; the oldest gives way', () => {
    const r = new Ripples(3), of = (i: number): number[] => [...r.data.slice(i * 4, i * 4 + 4)]; r.add(1, 2, 0.5); expect(of(0)).toEqual([1, 2, 0, 0.5]); r.step(0.5); expect(of(0)[2]).toBeCloseTo(0.5, 5); expect(of(0)[3]).toBe(0.5);
    r.step(Ripples.LIFE); expect(of(0)[3]).toBe(0); r.add(5, 5, 1); r.step(0.1); r.add(6, 6, 1); r.add(7, 7, 1); r.add(8, 8, 1); const xs = [0, 1, 2].map((i) => of(i)[0]); expect(xs.sort()).toEqual([6, 7, 8]); r.clear(); expect(Math.max(...[0, 1, 2].map((i) => of(i)[3]!))).toBe(0);
  });
});
