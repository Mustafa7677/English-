import { describe, expect, it } from 'vitest';
import { carry, wayOf } from '../Animation/carry.ts';
import { ARM_L, ARM_R, BONE, Figure, LEG, type Posture } from '../Animation/figure.ts';
import { Ragdoll } from '../Animation/ragdoll.ts';
import { euler, Xf } from '../Animation/xf.ts';
import { loadMap } from '../Maps/registry.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { box, floor } from './helpers.ts';

const stand: Posture = { pitch: 0, eye: 64, duck: 0, vf: 0, vl: 0, gait: 0, ground: true };
/** Somebody who stands at a place and falls because of a hit. */
function fall(w: CollisionWorld, o: Partial<{ at: Xf; posture: Posture; vel: V3; push: V3; id: string; seed: number }> = {}): { doll: Ragdoll; figure: Figure; root: Xf; gun: Xf; before: Xf[] } {
  const id = o.id ?? 'qasqyr', figure = new Figure(), root = o.at ?? new Xf(0, 0, 0).rot(euler(0, 0, 90)), gun = new Xf(); figure.solve({ ...(o.posture ?? stand), way: wayOf(id) }, carry(id)); gun.mul(root, figure.gun);
  const before = figure.bones.map((b) => new Xf().mul(root, b)); return { doll: new Ragdoll(w, figure, root, gun, 30, o.vel ?? v3(), o.push ?? v3(0, -160, 0), 'chest', o.seed ?? 1), figure, root, gun, before };
}
const run = (d: Ragdoll, sec: number): void => { for (let t = 0; t < sec; t += 1 / 60) d.step(1 / 60); };
const world = (f: { figure: Figure; root: Xf; doll: Ragdoll; gun: Xf }): Xf[] => { f.doll.pose(f.figure, f.root, f.gun); return f.figure.bones.map((b) => new Xf().mul(f.root, b)); };
const gap = (a: Xf, b: Xf): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), turn = (a: Xf, b: Xf): number => 1 - Math.abs(a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw);

describe('a body that falls', () => {
  it('begins exactly in the pose of the last moment', () => {
    const f = fall(new CollisionWorld([floor()])), g = f.gun.clone(), now = world(f); now.forEach((b, i) => { expect(gap(b, f.before[i]!), `bone ${i}`).toBeLessThan(1e-4); expect(turn(b, f.before[i]!), `bone ${i}`).toBeLessThan(1e-6); }); expect(gap(g, f.gun)).toBeLessThan(1e-4);
  });
  it('lies on the ground after a moment and comes to rest', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const a = seed * 1.1, f = fall(new CollisionWorld([floor()]), { push: v3(Math.cos(a) * 170, Math.sin(a) * 170, 0), seed }); run(f.doll, 3); const b = world(f);
      for (const i of [BONE.head, BONE.chest, BONE.pelvis, BONE.shinR, BONE.shinL]) { expect(b[i]!.z, `bone ${i}, push ${seed}`).toBeLessThan(14); expect(b[i]!.z).toBeGreaterThan(0.5); }
      expect(f.gun.z, 'weapon').toBeLessThan(9); const was = b.map((x) => x.clone()); run(f.doll, 1); world(f).forEach((x, i) => expect(gap(x, was[i]!), `bone ${i} is still`).toBeLessThan(1)); run(f.doll, 4); expect(f.doll.still).toBe(true);
    }
  });
  it('stretches out instead of staying folded on its knees', () => {
    let bad = 0; const all: string[] = []; for (let n = 0; n < 24; n++) {
      const a = n * 2.4, f = fall(new CollisionWorld([floor()]), { push: v3(Math.cos(a) * 170, Math.sin(a) * 170, 20), vel: n % 2 ? v3(120, 0, 0) : v3(), seed: n + 1, at: new Xf(0, 0, 0).rot(euler(0, 0, n * 40)), posture: { ...stand, duck: n % 5 === 0 ? 1 : 0, eye: n % 5 === 0 ? 46 : 64 } }); run(f.doll, 3.5); const b = world(f), fold = Math.min(gap(b[BONE.chest]!, b[BONE.shinR]!), gap(b[BONE.chest]!, b[BONE.shinL]!)); all.push(`${fold.toFixed(0)}/${b[BONE.pelvis]!.z.toFixed(0)}`); if (fold < 21 || b[BONE.pelvis]!.z > 10.5) bad++;
    } expect(bad, `folded, distance from chest to knee / height of the hips: ${all.join(' ')}`).toBeLessThanOrEqual(1);
  });
  it('keeps its head on the shoulders', () => {
    for (let n = 0; n < 16; n++) { const a = n * 1.7, f = fall(new CollisionWorld([floor()]), { push: v3(Math.cos(a) * 200, Math.sin(a) * 200, 30), seed: n + 40, at: new Xf(0, 0, 0).rot(euler(0, 0, n * 55)) }); for (let t = 0; t < 3; t += 0.1) { run(f.doll, 0.1); const b = world(f); expect(gap(b[BONE.head]!, b[BONE.pelvis]!), `fall ${n} at ${t.toFixed(1)} s`).toBeGreaterThan(20.5); } }
  });
  it('keeps the length of its limbs', () => {
    const f = fall(new CollisionWorld([floor()]), { vel: v3(220, 60, 30) }); for (let t = 0; t < 2.5; t += 0.1) { run(f.doll, 0.1); const b = world(f); for (const [i, j, l] of [[BONE.thighR, BONE.shinR, LEG.thigh], [BONE.thighL, BONE.shinL, LEG.thigh], [BONE.upperR, ARM_R, 11.4], [BONE.upperL, ARM_L, 11.4]] as const) expect(Math.abs(gap(b[i]!, b[j]!) - l), `${i} at ${t.toFixed(1)} s`).toBeLessThan(1.6); }
  });
  it('is thrown where the bullet went', () => { for (const s of [1, -1]) { const f = fall(new CollisionWorld([floor()]), { push: v3(s * 220, 0, 0) }); run(f.doll, 2.5); expect(world(f)[BONE.chest]!.x * s).toBeGreaterThan(10); } });
  it('does not go through a wall', () => {
    const f = fall(new CollisionWorld([floor(), box(20, -200, 0, 60, 200, 200)]), { push: v3(300, 0, 0), vel: v3(240, 0, 0) }); run(f.doll, 3); for (const i of [BONE.head, BONE.chest, BONE.pelvis, BONE.shinR, BONE.footL]) expect(world(f)[i]!.x, `bone ${i}`).toBeLessThan(21);
  });
  it('falls down a stairwell of the town and finds a floor there', () => {
    const m = loadMap('sarai'), w = new CollisionWorld(m.brushes); for (const s of m.spawns.slice(0, 6)) { const f = fall(w, { at: new Xf(s.pos.x, s.pos.y, s.pos.z).rot(euler(0, 0, s.yaw)), push: v3(0, 200, 0) }); run(f.doll, 3); expect(Math.abs(world(f)[BONE.pelvis]!.z - s.pos.z)).toBeLessThan(90); }
  });
  it('costs little', () => { const w = new CollisionWorld(loadMap('sarai').brushes), s = loadMap('sarai').spawns[0]!, all = Array.from({ length: 8 }, (_, i) => fall(w, { at: new Xf(s.pos.x + i * 20, s.pos.y, s.pos.z), seed: i })), t = performance.now(); for (let i = 0; i < 60; i++) for (const f of all) { f.doll.step(1 / 60); f.doll.pose(f.figure, f.root, f.gun); } expect((performance.now() - t) / 60, 'ms for eight bodies in one picture').toBeLessThan(4); });
});
