import { describe, expect, it } from 'vitest';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { MASK } from '../Physics/surfaces.ts';
import { cross, dot, sub, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { Ways } from './ways.ts';

const WORDS: Record<string, string[]> = { sarai: ['ШАЙХАНА', 'БАЗАР'], otyrar: ['МОНША', 'КЕРУЕН САРАЙ'], taraz: ['САРАЙ', 'БАЗАР'], tortbaq: ['ТӨРТБАҚ', 'АЙВАН'], almaty: ['КӨК БАЗАР', 'МҰРАЖАЙ', 'КІТАПХАНА', 'БЕКЕТ'], syganaq: ['БАЗАР', 'МЕДРЕСЕ', 'КЕРУЕН САРАЙ'] };

/** Share of the way from a to b at which a triangle is met, or 2. */
function meets(a: V3, d: V3, p: V3, q: V3, r: V3): number {
  const e = sub(q, p), f = sub(r, p), h = cross(d, f), k = dot(e, h); if (Math.abs(k) < 1e-9) return 2; const s = sub(a, p), u = dot(s, h) / k; if (u < 0 || u > 1) return 2;
  const g = cross(s, e), v = dot(d, g) / k; if (v < 0 || u + v > 1) return 2; const t = dot(f, g) / k; return t > 0 ? t : 2;
}

describe.each(MAP_IDS)('the signs of %s', (town) => {
  const map = loadMap(town), world = new CollisionWorld(map.brushes), list = map.decals.filter((d) => d.kind.startsWith('sign:')), paint = map.decals.filter((d) => /^(letter|arrow):/.test(d.kind)), arrows = paint.filter((d) => d.kind.startsWith('arrow:'));
  /** Everything that is drawn and stands still, trim included: walls that only stop bullets do not tell what hides a sign. Whatever is more than a quarter of a unit before it does. */
  const free = (a: V3, b: V3): boolean => {
    const d = sub(b, a), end = 1 - 0.25 / Math.hypot(d.x, d.y, d.z); for (const f of map.faces) for (let i = 1; i < f.p.length - 1; i++) if (meets(a, d, f.p[0]!, f.p[i]!, f.p[i + 1]!) < end) return false;
    for (const { kit } of map.details) { const at = (i: number): V3 => v3(kit.pos[i * 3], kit.pos[i * 3 + 1], kit.pos[i * 3 + 2]); for (let i = 0; i < kit.idx.length; i += 3) if (meets(a, d, at(kit.idx[i]!), at(kit.idx[i + 1]!), at(kit.idx[i + 2]!)) < end) return false; } return true;
  };
  it('are there', () => { expect(list.map((d) => d.kind.slice(5))).toEqual(expect.arrayContaining(WORDS[town]!)); });
  it.each([...list, ...paint].map((d) => [`${d.kind} at ${Math.round(d.pos.x)},${Math.round(d.pos.y)}`, d] as const))('%s hangs on a wall', (_name, d) => {
    const u = cross(d.up, d.n); for (const [x, y] of [[0, 0], [-0.42, 0.42], [0.42, 0.42], [-0.42, -0.42], [0.42, -0.42]] as const) { const p = v3(d.pos.x + u.x * d.w * x, d.pos.y + u.y * d.w * x, d.pos.z + d.h * y), a = v3(p.x + d.n.x * 3, p.y + d.n.y * 3, p.z), b = v3(p.x - d.n.x * 4, p.y - d.n.y * 4, p.z); expect(map.faces.some((f) => f.p.slice(2).some((q, i) => meets(a, sub(b, a), f.p[0]!, f.p[i + 1]!, q) <= 1))).toBe(true); }
  });
  it.each([...list, ...paint].map((d) => [`${d.kind} at ${Math.round(d.pos.x)},${Math.round(d.pos.y)}`, d] as const))('%s can be read by somebody in the street', (_name, d) => {
    const u = cross(d.up, d.n), spot = (x: number, y: number): V3 => v3(d.pos.x + u.x * d.w * x + d.up.x * d.h * y + d.n.x * 0.5, d.pos.y + u.y * d.w * x + d.up.y * d.h * y + d.n.y * 0.5, d.pos.z + u.z * d.w * x + d.up.z * d.h * y), spots = [spot(0, 0), spot(0, 0.42), spot(0, -0.42), spot(-0.45, 0.4), spot(0.45, 0.4), spot(-0.45, -0.4), spot(0.45, -0.4)];
    expect([110, 150, 200, 260, 320].some((far) => { const x = d.pos.x + d.n.x * far, y = d.pos.y + d.n.y * far, eye = v3(x, y, world.ray(v3(x, y, d.pos.z), v3(x, y, d.pos.z - 400), MASK.PLAYER).end.z + 64); return spots.every((s) => free(eye, s)); })).toBe(true);
  });
  const ways = arrows.length ? new Ways(map) : null;
  it.each(arrows.map((d) => [`${d.kind} at ${Math.round(d.pos.x)},${Math.round(d.pos.y)}`, d] as const))('%s points the way to its site', (_name, d) => {
    // whoever follows it for some steps comes to the site without passing the sign again, and not much later than on the shortest way
    const right = cross(d.up, d.n), s = d.kind.includes('<') ? -200 : 200, site = ways!.site(d.kind.slice(-1)), from = ways!.stand(v3(d.pos.x + d.n.x * 60, d.pos.y + d.n.y * 60, d.pos.z - 90))!, next = ways!.stand(v3(from.x + right.x * s, from.y + right.y * s, from.z))!;
    expect((next.x - from.x) * right.x * Math.sign(s) + (next.y - from.y) * right.y * Math.sign(s)).toBeGreaterThan(90); expect(ways!.length(next, site)).toBeLessThan(ways!.length(from, site) * 1.12);
    const on = ways!.line(next, site)!, past = Math.min(...on.slice(1).map((q, i) => { const p = on[i]!, l = (q.x - p.x) ** 2 + (q.y - p.y) ** 2, u = l ? Math.min(1, Math.max(0, ((from.x - p.x) * (q.x - p.x) + (from.y - p.y) * (q.y - p.y)) / l)) : 0; return Math.hypot(p.x + (q.x - p.x) * u - from.x, p.y + (q.y - p.y) * u - from.y); })); expect(past).toBeGreaterThan(90);
  });
});
