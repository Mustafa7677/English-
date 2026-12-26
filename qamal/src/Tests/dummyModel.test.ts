import { describe, expect, it } from 'vitest';
import { newDummy } from '../Game/dummies.ts';
import { MATERIAL_NAMES } from '../Materials/library.ts';
import { dummyModel, DUMMY_LOOKS, railModel } from '../Models/dummy.ts';
import type { MeshKit } from '../Models/meshKit.ts';
import { cross, dot, norm, sub, v3, type V3 } from '../Physics/vec.ts';

const point = (k: MeshKit, i: number): V3 => v3(k.pos[i * 3], k.pos[i * 3 + 1], k.pos[i * 3 + 2]);
/** Does a line parallel to an axis meet the mesh? The two other coordinates decide. */
function covers(k: MeshKit, along: 'x' | 'y', s: number, z: number): boolean {
  const o = along === 'x' ? 1 : 0; for (let t = 0; t < k.idx.length; t += 3) {
    const q = [0, 1, 2].map((c) => { const i = k.idx[t + c]!; return [k.pos[i * 3 + o]! - s, k.pos[i * 3 + 2]! - z] as const; }), e = [0, 1, 2].map((c) => q[c]![0] * q[(c + 1) % 3]![1] - q[(c + 1) % 3]![0] * q[c]![1]); if (e.every((x) => x >= 0) || e.every((x) => x <= 0)) return true;
  } return false;
}
/** Share of the common outline in the joint outline of the picture and the hit shapes. */
function overlap(along: 'x' | 'y'): number {
  const k = dummyModel(0).body, d = newDummy(1, { x: 0, y: 0, z: 0, yaw: 0 }); let both = 0, any = 0;
  for (let s = -29; s <= 29; s += 1.5) for (let z = 1; z < 80; z += 1.5) { const a = covers(k, along, s, z), h = along === 'x' ? d.hit(v3(100, s, z), v3(-100, s, z)) : d.hit(v3(s, 100, z), v3(s, -100, z)); if (a && h) both++; if (a || h) any++; } return both / any;
}

describe('model of the practice dummy', () => {
  it('looks exactly as big as it is to hit', () => { expect(overlap('x')).toBeGreaterThan(0.86); expect(overlap('y')).toBeGreaterThan(0.8); });
  it('is well made: known materials, finite numbers, faces that look outward, a small budget', () => {
    for (let v = 0; v < DUMMY_LOOKS; v++) for (const k of Object.values(dummyModel(v))) {
      expect(k.coats.map((c) => c.mat).filter((m) => !(MATERIAL_NAMES as readonly string[]).includes(m))).toEqual([]); expect(new Set(k.which).size).toBe(k.coats.length); expect(k.pos.every(Number.isFinite) && k.nor.every(Number.isFinite)).toBe(true); expect(k.idx.length / 3).toBeLessThan(5000);
      let wrong = 0; for (let t = 0; t < k.idx.length; t += 3) { const [a, b, c] = [point(k, k.idx[t]!), point(k, k.idx[t + 1]!), point(k, k.idx[t + 2]!)] as [V3, V3, V3], n = cross(sub(b, a), sub(c, a)); if (Math.hypot(n.x, n.y, n.z) < 1e-6) continue; const i = k.idx[t]! * 3; if (dot(norm(n), v3(k.nor[i], k.nor[i + 1], k.nor[i + 2])) < 0) wrong++; } expect(wrong).toBe(0);
    }
  });
  it('comes in different clothes', () => { expect(new Set(Array.from({ length: DUMMY_LOOKS }, (_, v) => { const { coats, which } = dummyModel(v).body; return Array.from(which.slice(0, 3000), (c) => coats[c]!.tint.map((x) => x.toFixed(2)).join()).join(); })).size).toBe(DUMMY_LOOKS); });
  it('stands on a foot that stays on the ground', () => { const b = dummyModel(0).base; let lo = 9, hi = -9; for (let i = 2; i < b.pos.length; i += 3) { lo = Math.min(lo, b.pos[i]!); hi = Math.max(hi, b.pos[i]!); } expect(lo).toBeGreaterThan(-0.5); expect(lo).toBeLessThan(0.1); expect(hi).toBeLessThan(6); });
  it('rides on a rail as long as its way', () => { const r = railModel(300); let lo = 999, hi = -999, top = 0; for (let i = 0; i < r.pos.length; i += 3) { lo = Math.min(lo, r.pos[i]!); hi = Math.max(hi, r.pos[i]!); top = Math.max(top, r.pos[i + 2]!); } expect(lo).toBeLessThan(0); expect(lo).toBeGreaterThan(-16); expect(hi).toBeGreaterThan(300); expect(hi).toBeLessThan(316); expect(top).toBeLessThan(3); });
});
