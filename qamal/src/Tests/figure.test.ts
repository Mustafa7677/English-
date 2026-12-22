import { describe, expect, it } from 'vitest';
import { carry } from '../Animation/carry.ts';
import { UPPER_ARM } from '../Animation/arms.ts';
import { ARM_L, ARM_R, BONE, Figure, LEG, type Posture } from '../Animation/figure.ts';
import type { Xf } from '../Animation/xf.ts';
import { CAM, DT } from '../Config/index.ts';
import { FOREARM } from '../Models/hand.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { strideLength } from '../Player/movement.ts';
import { WEAPONS } from '../Weapons/defs.ts';

const HELD = WEAPONS.filter((w) => w.slot <= 3).map((w) => w.id), STAND: Posture = { pitch: 0, eye: CAM.standEye, duck: 0, vf: 0, vl: 0, gait: 0, ground: true };
const dist = (a: Xf, b: Xf): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), make = (p: Partial<Posture> = {}, id = 'qasqyr'): Figure => { const f = new Figure(); f.solve({ ...STAND, ...p }, carry(id)); return f; };
const POSES: Partial<Posture>[] = [{}, { pitch: 60 }, { pitch: -60 }, { duck: 1, eye: CAM.crouchEye }, { duck: 1, eye: CAM.crouchEye, pitch: -50 }, { duck: 0.5, eye: 55 }, { vf: 250, gait: 0.2 }, { vf: 250, gait: 0.7 }, { vf: -200, gait: 0.4 }, { vl: 220, gait: 0.1 }, { vl: -220, gait: 0.6 }, { ground: false, vf: 200 }];

describe('the skeleton of a person', () => {
  it('has its eyes where the camera of that person is', () => {
    for (const p of POSES) { const e = make(p).eye(); expect(Math.hypot(e.x, e.y), JSON.stringify(p)).toBeLessThan(3.5); expect(Math.abs(e.z - (p.eye ?? CAM.standEye)), JSON.stringify(p)).toBeLessThan(p.vf || p.vl ? 3.6 : p.pitch === 60 ? 4.6 : 1); }
  });

  it('keeps the length of every limb', () => {
    for (const id of HELD) for (const p of POSES) {
      const b = make(p, id).bones, why = `${id} ${JSON.stringify(p)}`;
      expect(dist(b[BONE.thighR]!, b[BONE.shinR]!), why).toBeCloseTo(LEG.thigh, 1); expect(dist(b[BONE.shinL]!, b[BONE.footL]!), why).toBeCloseTo(LEG.shin, 1);
      expect(dist(b[BONE.upperR]!, b[ARM_R]!), why).toBeCloseTo(UPPER_ARM, 0); expect(dist(b[BONE.upperL]!, b[ARM_L]!), why).toBeCloseTo(UPPER_ARM, 0); expect(dist(b[ARM_R]!, b[ARM_R + 2]!), why).toBeCloseTo(FOREARM, 1);
    }
  });

  it('points every weapon where it aims', () => {
    for (const id of HELD.filter((i) => i !== 'qanjar')) for (const pitch of [-45, 0, 45]) { const d = make({ pitch }, id).gun.dir(1, 0, 0), a = (pitch * Math.PI) / 180; expect(d[0]! * Math.cos(a) - d[2]! * Math.sin(a), `${id} ${pitch}`).toBeGreaterThan(0.995); }
  });

  it('stands with both soles on the ground', () => { for (const p of [{}, { pitch: 60 }, { duck: 1, eye: CAM.crouchEye }]) { const b = make(p).bones; for (const f of [BONE.footR, BONE.footL]) expect(Math.abs(b[f]!.z - LEG.ankle), JSON.stringify(p)).toBeLessThan(2.4); } });

  it('walks without sliding: a foot on the ground stays where it is', () => {
    for (const [vf, vl] of [[250, 0], [120, 0], [-180, 0], [0, 200], [150, -150]] as const) {
      const speed = Math.hypot(vf, vl), slip: number[] = []; let on = 0, n = 0, was: { r: V3; l: V3 } | null = null;
      for (let t = 0, x = 0, y = 0, gait = 0; t < 2; t += DT) {
        x += vf * DT; y += vl * DT; gait += (speed * DT) / strideLength(speed); const b = make({ vf, vl, gait }).bones, at = (i: number): V3 => v3(b[i]!.x + x, b[i]!.y + y, b[i]!.z), now = { r: at(BONE.footR), l: at(BONE.footL) };
        if (was) for (const s of ['r', 'l'] as const) if (now[s].z < LEG.ankle + 0.3 && was[s].z < LEG.ankle + 0.3) { slip.push(Math.hypot(now[s].x - was[s].x, now[s].y - was[s].y) / DT / speed); on++; } was = now; n++;
      }
      expect(on / n, `${vf} ${vl}`).toBeGreaterThan(speed > 200 ? 0.2 : 0.3); slip.sort((a, b) => a - b); expect(slip[Math.floor(slip.length * 0.9)]!, `${vf} ${vl}`).toBeLessThan(0.12);
    }
  });

  it('is hit in the part that stands in the way', () => {
    const f = make(), shot = (z: number, y = 0): string | undefined => f.hit(v3(300, y, z), v3(-300, y, z))?.group;
    expect(shot(66)).toBe('head'); expect(shot(51)).toBe('chest'); expect(shot(40)).toBe('stomach'); expect(shot(20, f.bones[BONE.shinL]!.y)).toBe('leg'); expect(shot(80)).toBeUndefined(); expect(shot(50, 30)).toBeUndefined();
    const h = f.hit(v3(300, 0, 66), v3(-300, 0, 66))!; expect(h.fraction).toBeGreaterThan(0.45); expect(h.fraction).toBeLessThan(0.5); expect(h.n.x).toBeGreaterThan(0.6);
  });

  it('is out of the way of a shot at the head while crouching', () => { expect(make({ duck: 1, eye: CAM.crouchEye }).hit(v3(300, 0, 66), v3(-300, 0, 66))).toBeNull(); expect(make({ duck: 1, eye: CAM.crouchEye }).hit(v3(300, 0, 47), v3(-300, 0, 47))?.group).toBe('head'); });
});
