import { describe, expect, it } from 'vitest';
import { PROPS } from '../Maps/props.ts';
import { MeshKit } from '../Models/meshKit.ts';

/** A prop as it is drawn: how far it reaches on every side, and of how many triangles it is made. */
function drawn(kind: string, lod: 0 | 1, variant: number): { lo: [number, number, number]; hi: [number, number, number]; triangles: number } {
  const k = new MeshKit(), lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity]; PROPS[kind]!.build(k, lod, variant);
  for (let i = 0; i < k.pos.length; i++) { const a = i % 3, v = k.pos[i]!; lo[a] = Math.min(lo[a]!, v); hi[a] = Math.max(hi[a]!, v); }
  expect([...lo, ...hi, ...k.nor.slice(0, 3)].every(Number.isFinite), `${kind} ${variant}`).toBe(true); return { lo, hi, triangles: k.idx.length / 3 };
}
/** What the caravan, the tanners, the weavers and the smiths bring along. */
const NEW = ['camel', 'vat', 'hide_rack', 'loom', 'forge', 'anvil', 'banner'];

describe('things that stand in the towns', () => {
  it('there are those of the caravan, the tanners, the weavers and the smiths', () => { for (const kind of NEW) expect(PROPS[kind], kind).toBeTruthy(); });
  it.each(Object.keys(PROPS))('%s: fits the size that it gives, whatever its kind', (kind) => {
    const [w, d, h] = PROPS[kind]!.size ?? [0, 0, 0]; expect(w * d * h, 'has a size').toBeGreaterThan(0);
    for (let v = 0; v < 8; v++) for (const lod of [0, 1] as const) { const { lo, hi, triangles } = drawn(kind, lod, v); expect(triangles, `${kind} ${v} ${lod}`).toBeGreaterThan(0); if (!NEW.includes(kind)) continue; for (const [a, half] of [[0, w / 2], [1, d / 2]] as const) { expect(lo[a]!, `${kind} ${v} axis ${a}`).toBeGreaterThan(-half - 3); expect(hi[a]!, `${kind} ${v} axis ${a}`).toBeLessThan(half + 3); } expect(hi[2]).toBeLessThan(h + 3); expect(hi[2]).toBeGreaterThan(h * 0.8); expect(lo[2]).toBeGreaterThan(-3); }
  });
  it.each(NEW)('%s: is made of fewer pieces when it is far away, and never of too many', (kind) => { for (let v = 0; v < 4; v++) { const near = drawn(kind, 0, v).triangles, far = drawn(kind, 1, v).triangles; expect(far).toBeLessThan(near * 0.7); expect(near).toBeLessThan(5200); expect(far).toBeLessThan(1500); } });
  it.each(NEW)('%s: is as solid as it looks', (kind) => {
    const { lo, hi } = drawn(kind, 0, 0), solids = PROPS[kind]!.solids!(0); expect(solids.length).toBeGreaterThan(0);
    for (const s of solids) { const a = ((s.yaw ?? 0) * Math.PI) / 180, c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a)), [rx, ry] = s.r !== undefined ? [s.r, s.r] : [(s.w! * c + s.d! * q) / 2, (s.w! * q + s.d! * c) / 2]; expect(s.x - rx).toBeGreaterThan(lo[0] - 5); expect(s.x + rx).toBeLessThan(hi[0] + 5); expect(s.y - ry).toBeGreaterThan(lo[1] - 5); expect(s.y + ry).toBeLessThan(hi[1] + 5); expect(s.z1).toBeLessThan(hi[2] + 5); }
  });
});
