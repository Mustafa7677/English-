import { describe, expect, it } from 'vitest';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { boxBrush, type Brush } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { cross, dot, norm, sub, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { faceGeometry, wallsOf } from '../Rendering/meshBuffers.ts';

describe('a way through solid ground', () => {
  const box = (x0: number, x1: number, contents: number = C.SOLID): Brush => boxBrush(x0, 0, 0, x1, 10, 10, contents, 0), way = (list: Brush[], x0: number, x1: number, y = 5): boolean => new CollisionWorld(list).covered(v3(x0, y, 5), v3(x1, y, 5), C.SOLID);
  it('is covered by one brush or by several that touch', () => { expect(way([box(0, 100)], 10, 90)).toBe(true); expect(way([box(0, 40), box(40, 70), box(65, 100)], 10, 90)).toBe(true); expect(way([box(65, 100), box(0, 40), box(40, 70)], 90, 10)).toBe(true); });
  it('is not covered where a slit is left, where an end looks out, beside it, or by glass', () => { expect(way([box(0, 40), box(41, 100)], 10, 90)).toBe(false); expect(way([box(0, 80)], 10, 90)).toBe(false); expect(way([box(20, 100)], 10, 90)).toBe(false); expect(way([box(0, 100)], 10, 90, 12)).toBe(false); expect(way([box(0, 100, C.GLASS)], 10, 90)).toBe(false); });
  it('may be a single point', () => { expect(way([box(0, 100)], 10, 10)).toBe(true); expect(way([box(0, 100)], 110, 110)).toBe(false); });
});

describe.each(MAP_IDS)('the faces of the walls of %s, as they are drawn', (town) => {
  const map = loadMap(town), walls = wallsOf(map), inside = (q: V3): boolean => walls.contentsAt(q) !== 0, p = faceGeometry(map.faces, () => 0, 1, 0, () => 0, walls).getAttribute('position'), drawn: V3[][] = []; let v = 0; for (const f of map.faces) drawn.push(f.p.map(() => v3(p.getX(v), p.getY(v), p.getZ(v++))));
  const on = (a: V3, b: V3, t: number, o: V3, d: number, n: V3, h: number): V3 => v3(a.x + (b.x - a.x) * t + o.x * d + n.x * h, a.y + (b.y - a.y) * t + o.y * d + n.y * h, a.z + (b.z - a.z) * t + o.z * d + n.z * h), out = (a: V3, b: V3, n: V3): V3 => norm(cross(sub(b, a), n)), along = Array.from({ length: 9 }, (_, i) => 0.01 + (i / 8) * 0.98);
  const edges = (cb: (i: number, k: number, a: V3, b: V3, o: V3, n: V3) => void): void => map.faces.forEach((f, i) => f.p.forEach((a, k) => { const b = f.p[(k + 1) % f.p.length]!; if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 0.01) cb(i, k, a, b, out(a, b, f.n), f.n); }));
  it('stay in their planes', () => { expect(v).toBe(p.count); let off = 0; map.faces.forEach((f, i) => f.p.forEach((q, k) => { off = Math.max(off, Math.abs(dot(sub(drawn[i]![k]!, q), f.n))); })); expect(off).toBeLessThan(2e-3); });
  it('cover every spot that can be seen', () => {
    const lost: string[] = []; let seen = 0; const beyond = (l: V3[], q: V3, n: V3): number => Math.max(...l.map((c, j) => { const e = l[(j + 1) % l.length]!; return Math.hypot(e.x - c.x, e.y - c.y, e.z - c.z) > 0.01 ? dot(sub(q, c), out(c, e, n)) : -Infinity; }));
    edges((i, _k, a, b, o, n) => { for (const t of along) { const q = on(a, b, t, o, -0.01, n, 0); if (beyond(map.faces[i]!.p, q, n) > 0 || inside(on(q, q, 0, o, 0, n, 0.5)) || inside(on(q, q, 0, o, 0, n, 0.05))) continue; seen++; if (beyond(drawn[i]!, q, n) > 0) lost.push(`face ${i} at ${q.x.toFixed(1)},${q.y.toFixed(1)},${q.z.toFixed(1)}`); } });
    expect(seen).toBeGreaterThan(50000); expect(lost.slice(0, 5)).toEqual([]);
  });
  it('overlap where they lie side by side, so that no light shines through the joint', () => {
    const key = (a: V3, b: V3): string => [a, b].map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)}`).sort().join('|'), first = new Map<string, [number, number]>(), mid = (i: number): V3 => { const l = map.faces[i]!.p; return l.reduce((m, q) => v3(m.x + q.x / l.length, m.y + q.y / l.length, m.z + q.z / l.length), v3()); }; let joints = 0, gaps = 0;
    edges((i, k, a, b, o, n) => {
      const id = key(a, b), g = first.get(id); if (!g) { first.set(id, [i, k]); return; }
      if (dot(n, map.faces[g[0]]!.n) < 0.9999 || dot(sub(mid(i), a), o) * dot(sub(mid(g[0]), a), o) > 0 || inside(on(a, b, 0.5, o, 0, n, 0.5))) return;
      joints++; if (dot(sub(drawn[i]![k]!, a), o) - dot(sub(drawn[g[0]]![g[1]]!, map.faces[g[0]]!.p[g[1]]!), o) < 0.005) gaps++;
    });
    expect(joints).toBeGreaterThan(300); expect(gaps).toBe(0);
  });
  it('end under the surface of a wall they run into, or they would shimmer through it', () => {
    // the inner wall of the tea house runs through the wall by the window and ended level with its lit side, y = 60
    if (town === 'sarai') { const i = map.faces.findIndex((f) => f.n.x === 1 && f.p.every((q) => q.x === -1084 && q.y >= 25 && q.y <= 60 && q.z >= 204)); expect(i).toBeGreaterThan(0); expect(Math.max(...drawn[i]!.map((q) => q.y))).toBeLessThan(59.6); expect(Math.min(...drawn[i]!.map((q) => q.y))).toBeLessThanOrEqual(25); }
    // and so everywhere, slivers aside: an edge that is out of sight all along draws back
    let hidden = 0; const up: string[] = [];
    edges((j, k, a, b, o, n) => { if (Math.min(map.faces[j]!.w, map.faces[j]!.h) < 2 || ![0.05, 1].every((d) => walls.covered(on(a, b, 0, o, -d, n, 0.5), on(a, b, 1, o, -d, n, 0.5), C.SOLID))) return; hidden++; const l = drawn[j]!, c = l[k]!, e = l[(k + 1) % l.length]!; if ([0.1, 0.5, 0.9].some((t) => dot(sub(on(c, e, t, o, 0, n, 0), a), o) > -0.1)) up.push(`face ${j} ${map.faces[j]!.mat} ${map.faces[j]!.w}x${map.faces[j]!.h}`); });
    expect(hidden).toBeGreaterThan(map.faces.length / 8); expect(up.slice(0, 5)).toEqual([]);
  });
});
