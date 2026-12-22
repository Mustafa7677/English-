import { describe, expect, it } from 'vitest';
import { loadMap } from '../Maps/registry.ts';
import { cross, dot, sub, v3, type V3 } from '../Physics/vec.ts';

/** Share of the way from a to b at which a triangle is met, or 2. */
function meets(a: V3, d: V3, p: V3, q: V3, r: V3): number {
  const e = sub(q, p), f = sub(r, p), h = cross(d, f), k = dot(e, h); if (Math.abs(k) < 1e-9) return 2; const s = sub(a, p), u = dot(s, h) / k; if (u < 0 || u > 1) return 2;
  const g = cross(s, e), v = dot(d, g) / k; if (v < 0 || u + v > 1) return 2; const t = dot(f, g) / k; return t > 0 ? t : 2;
}

describe('the signs of the town', () => {
  const map = loadMap('sarai'), list = map.decals.filter((d) => d.kind.startsWith('sign:'));
  /** Everything that is drawn and stands still, trim included: walls that only stop bullets do not tell what hides a sign. */
  const free = (a: V3, b: V3): boolean => {
    const d = sub(b, a); for (const f of map.faces) for (let i = 1; i < f.p.length - 1; i++) if (meets(a, d, f.p[0]!, f.p[i]!, f.p[i + 1]!) < 0.995) return false;
    for (const { kit } of map.details) { const at = (i: number): V3 => v3(kit.pos[i * 3], kit.pos[i * 3 + 1], kit.pos[i * 3 + 2]); for (let i = 0; i < kit.idx.length; i += 3) if (meets(a, d, at(kit.idx[i]!), at(kit.idx[i + 1]!), at(kit.idx[i + 2]!)) < 0.995) return false; } return true;
  };
  it('are there', () => { expect(list.map((d) => d.kind.slice(5))).toEqual(expect.arrayContaining(['ШАЙХАНА', 'БАЗАР'])); });
  it.each(list.map((d) => [d.kind.slice(5), d] as const))('%s can be read by somebody in the street', (_name, d) => {
    const u = cross(d.up, d.n), spot = (x: number, y: number): V3 => v3(d.pos.x + u.x * d.w * x + d.up.x * d.h * y + d.n.x * 0.5, d.pos.y + u.y * d.w * x + d.up.y * d.h * y + d.n.y * 0.5, d.pos.z + u.z * d.w * x + d.up.z * d.h * y), spots = [spot(0, 0), spot(-0.45, 0.4), spot(0.45, 0.4), spot(-0.45, -0.4), spot(0.45, -0.4)];
    expect([150, 200, 260, 320].some((far) => { const eye = v3(d.pos.x + d.n.x * far, d.pos.y + d.n.y * far, 64); return spots.every((s) => free(eye, s)); })).toBe(true);
  });
});
