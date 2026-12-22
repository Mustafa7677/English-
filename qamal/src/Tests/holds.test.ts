import { describe, expect, it } from 'vitest';
import { drawClip, idleClip, reloadClip } from '../Animation/clips.ts';
import { ViewModel } from '../Animation/viewmodel.ts';
import { euler, Xf } from '../Animation/xf.ts';
import { EXTRA_HOLDS, HOLDS, type HandAt } from '../Models/weapons/holds.ts';
import { weapon, WEAPONS } from '../Weapons/defs.ts';

const KEYS = ['main', 'fore', 'mag', 'bolt', 'cover'] as const;
const places = (): [string, HandAt][] => [
  ...Object.entries(HOLDS).flatMap(([id, h]) => KEYS.filter((k) => h[k]).map((k) => [`${id}.${k}`, h[k]!] as [string, HandAt])),
  ...Object.entries(EXTRA_HOLDS).flatMap(([id, m]) => Object.entries(m).map(([k, h]) => [`${id}.${k}`, h] as [string, HandAt])),
];
/** Where a point given in the hand's own space ends up on the weapon. */
const reach = (h: HandAt, x: number, y: number, z: number): number[] => new Xf(...h.p).rot(h.q).point(x, y, z);

describe('hand places', () => {
  it('store the hand frame as a unit quaternion', () => {
    const all = places();
    expect(all.length).toBeGreaterThan(60);
    for (const [name, h] of all) expect(Math.hypot(...h.q), name).toBeCloseTo(1, 9);
  });

  it('put the pinching fingers exactly on the handle they work', () => {
    // left hand: the contact point of the right hand mirrored across Y
    const at = reach(HOLDS.qasqyr!.bolt!, 4.15, -1.0, -2.9);
    [5.86, -1.45, 1.86].forEach((v, i) => expect(at[i]).toBeCloseTo(v, 9));
    // right hand on the knob of a turning bolt
    const knob = reach(HOLDS.naizagai!.bolt!, 4.15, 1.0, -2.9);
    [-1.23, -2.0, 2.7].forEach((v, i) => expect(knob[i]).toBeCloseTo(v, 9));
  });

  it('keep the authored roll, pitch and yaw of grips given in angles', () => {
    const q = HOLDS.qanjar!.main.q, e = euler(96, 4, 4);
    e.forEach((v, i) => expect(q[i]).toBeCloseTo(v, 12));
  });
});

describe('view model', () => {
  const still = { yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: 1 / 60 };
  const numbers = (vm: ViewModel): number[] => [vm.gun, vm.hands.r.xf, vm.hands.l.xf].flatMap((x) => [x.x, x.y, x.z, x.qx, x.qy, x.qz, x.qw]);

  it('places gun and hands for every weapon at rest', () => {
    for (const w of WEAPONS) {
      if (!HOLDS[w.id]) continue;
      const vm = new ViewModel(); vm.setWeapon(w.id, idleClip(true));
      for (let i = 0; i < 3; i++) vm.update(still);
      expect(numbers(vm).every(Number.isFinite), w.id).toBe(true);
    }
  });

  it('carries the left hand to the magazine and back during a reload', () => {
    const w = weapon('qasqyr'), vm = new ViewModel(); vm.setWeapon('qasqyr', drawClip(w.anim, w.time.draw));
    for (let i = 0; i < 90; i++) vm.update(still);
    const home = vm.hands.l.xf.clone(); let far = 0, done = false;
    vm.play(reloadClip('qasqyr', w.anim, w.time.reload, false)); vm.onDone = () => { done = true; vm.idle(); };
    for (let i = 0; i < 60 * (w.time.reload + 0.6); i++) { vm.update(still); const l = vm.hands.l.xf; far = Math.max(far, Math.hypot(l.x - home.x, l.y - home.y, l.z - home.z)); }
    const l = vm.hands.l.xf;
    expect(done).toBe(true);
    expect(far).toBeGreaterThan(6);
    expect(Math.hypot(l.x - home.x, l.y - home.y, l.z - home.z)).toBeLessThan(0.6);
  });
});
