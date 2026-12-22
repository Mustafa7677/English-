/**
 * The body of a person: where all bones are for a way of standing, walking, crouching and aiming, and which part a bullet
 * meets. Space of the figure: X where it aims, Y its left, Z up, origin on the ground below the eyes. Nothing is kept from
 * one picture to the next, so every player sees the same body and hits what is seen.
 */
import { ARM_BONES } from '../Models/hand.ts';
import { rayCapsule } from '../Physics/capsule.ts';
import { clamp, DEG, lerp, saturate, smooth, v3, type V3 } from '../Physics/vec.ts';
import { strideLength } from '../Player/movement.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import { ArmRig, UPPER_ARM } from './arms.ts';
import type { Way } from './carry.ts';
import type { ViewModel } from './viewmodel.ts';
import { basis, euler, twoBone, Xf, type N3, type N4 } from './xf.ts';

export const BONE = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, thighR: 5, shinR: 6, footR: 7, thighL: 8, shinL: 9, footL: 10, upperR: 11, upperL: 12 } as const;
export const ARM_R = 13, ARM_L = ARM_R + ARM_BONES, FIGURE_BONES = ARM_L + ARM_BONES;
/** Lengths of the leg; `ankle` is the height of the joint over the sole. */
export const LEG = { thigh: 17.6, shin: 16.8, ankle: 3.2 } as const;
/** Joints of a person standing upright, right side. The left side is the mirror image. */
export const REST = { pelvis: [0, 0, 39.6], spine: [0, 0, 43.6], chest: [0, 0, 49.6], neck: [-0.5, 0, 60.2], head: [0.1, 0, 63.8], eye: [3.3, 0, 67.8], hip: [0, -3.7, 37.6], shoulder: [-0.6, -7.1, 58.1] } as const;
/** The arm hangs off the body while it is sculpted. */
export const HANG: N3 = [0, -Math.SQRT1_2, -Math.SQRT1_2];
const DOWN: N4 = basis([0, 0, -1], [1, 0, 0]), flip = (p: N3): N3 => [p[0], -p[1], p[2]];
export const REST_BONES: readonly Xf[] = (() => {
  const at = (p: N3): Xf => new Xf(p[0], p[1], p[2]), out: Xf[] = [REST.pelvis, REST.spine, REST.chest, REST.neck, REST.head].map(at);
  for (const m of [(p: N3): N3 => p, flip]) { const h = m(REST.hip); out.push(at(h).rot(DOWN), at([h[0], h[1], h[2] - LEG.thigh]).rot(DOWN), at([h[0], h[1], h[2] - LEG.thigh - LEG.shin])); }
  for (const m of [(p: N3): N3 => p, flip]) out.push(at(m(REST.shoulder)).rot(basis(m(HANG), [-1, 0, 0]))); return out;
})();

export interface Posture {
  /** Aim, degrees down. */ pitch: number; /** Height of the eyes over the ground, HU. */ eye: number; /** 0 standing .. 1 crouched. */ duck: number;
  /** Speed ahead and to the left, HU/s. */ vf: number; vl: number; /** Steps so far, in pairs. */ gait: number; ground: boolean; way?: Way;
}
/** How far a foot can stay behind and ahead while the body passes over it, HU, and the share of a pair of steps for which it is on the ground. */
const REACH = 40, duty = (speed: number): number => Math.min(0.6, REACH / strideLength(speed));
/** One foot within a pair of steps: place along the way (0.46 where it comes down .. -0.54 where it leaves), height, tilt of the sole (heel up). */
function pace(phase: number, d: number, run: number): [number, number, number] {
  const u = phase - Math.floor(phase), off = 30 + 22 * run, down = -12 * run; if (u < d) { const k = u / d; return [0.46 - k, 0, off * smooth((k - 0.6) / 0.4) + down * (1 - smooth(k / 0.12))]; }
  const w = (u - d) / (1 - d); return [-0.54 + smooth(w), Math.sin(Math.PI * w ** 0.82) * lerp(3.2, 12.5, run), lerp(off, down, smooth(w)) + 24 * run * Math.sin(Math.PI * Math.min(1, w * 1.5))];
}

interface Zone { bone: number; group: HitGroup; a: V3; b: V3; r: number }
const zone = (bone: number, group: HitGroup, a: N3, b: N3, r: number): Zone => ({ bone, group, a: v3(...a), b: v3(...b), r });
/** Shapes that bullets hit, in the space of their bone. They follow the model in Models/person.ts. */
export const ZONES: readonly Zone[] = [
  zone(BONE.head, 'head', [0.7, 0, 1.6], [0.5, 0, 5.6], 4.5), zone(BONE.neck, 'chest', [0, 0, 0], [0.2, 0, 3], 2.9), zone(BONE.chest, 'chest', [0, -3.8, 6], [0, 3.8, 6], 5.6), zone(BONE.chest, 'chest', [0, -2.8, 1], [0, 2.8, 1], 5.7), zone(BONE.pelvis, 'stomach', [0, -2.6, 0.6], [0, 2.6, 0.6], 5.9),
  ...[BONE.upperR, BONE.upperL].map((b) => zone(b, 'arm', [0, 0, 0], [UPPER_ARM, 0, 0], 2.7)), ...[ARM_R, ARM_L].map((b) => zone(b, 'arm', [0, 0, 0], [13, 0, 0], 2.3)),
  ...[BONE.thighR, BONE.thighL].map((b) => zone(b, 'leg', [1.5, 0, 0], [LEG.thigh, 0, 0], 3.7)), ...[BONE.shinR, BONE.shinL].map((b) => zone(b, 'leg', [0, 0, 0], [LEG.shin, 0, 0], 2.9)), ...[BONE.footR, BONE.footL].map((b) => zone(b, 'leg', [-1.4, 0, -1.6], [5.4, 0, -1.8], 1.9)),
];

export class Figure {
  readonly bones: Xf[]; readonly inv: readonly Xf[]; readonly gun = new Xf(); private arm = { r: new ArmRig('r'), l: new ArmRig('l') }; private hold = { r: new Xf(), l: new Xf() };
  constructor() { const { r, l } = this.arm; this.bones = [...REST_BONES.map((b) => b.clone()), ...r.bones, ...l.bones]; this.inv = [...REST_BONES.map((b) => b.clone().invert()), ...r.inv, ...l.inv]; }

  /** `held` is the weapon in the hands as the eyes of this person see it. */
  solve(p: Posture, held: Pick<ViewModel, 'gun' | 'hands'>): void {
    const b = this.bones, way = p.way ?? 'long', speed = Math.hypot(p.vf, p.vl), run = p.ground ? saturate(speed / 235) : 0, go = p.ground ? smooth(speed / 55) : 0, d = smooth(p.duck), step = p.gait * Math.PI * 2;
    // ---- hips follow the way of walking, the chest stays behind the weapon
    let way0 = speed > 8 ? Math.atan2(p.vl, p.vf) / DEG : 0; if (Math.abs(way0) > 100) way0 -= Math.sign(way0) * 180; const turn = way === 'long' ? -31 : way === 'short' ? -7 : -14, hips = lerp(way === 'long' ? -20 : -8, clamp(way0 * 0.62, -46, 46), go), lean = 4 + 13 * d + (p.vf / 250) * 7 * (1 - d) + p.pitch * (p.pitch > 0 ? 0.2 : 0.34), side = clamp(p.vl / 250, -1, 1) * -4 + Math.sin(step) * 1.4 * run, sway = Math.sin(step) * 3.4 * run;
    const Q = [euler(side * 0.5, lean * 0.3 + 3 * d, hips + sway), euler(side, lean * 0.7, (hips + turn) / 2), euler(side, lean, turn - sway * 0.6), euler(0, lean * 0.45 + p.pitch * 0.55, turn * 0.4), euler(way === 'long' ? 5 : 0, clamp(p.pitch * 0.92, -62, 62), way === 'long' ? -3 : 0)];
    // ---- spine from below, then everything moved so that the eyes are where they belong
    let last: N3 = REST.pelvis; b[0]!.pos(0, 0, 0); for (let i = 0; i < 5; i++) { const at = [REST.pelvis, REST.spine, REST.chest, REST.neck, REST.head][i]!; if (i) { const o = b[i - 1]!.point(at[0] - last[0], at[1] - last[1], at[2] - last[2], T); b[i]!.pos(o[0]!, o[1]!, o[2]!); } b[i]!.rot(Q[i]!); last = at; }
    const bob = -Math.cos(step * 2) * 0.85 * run, e = this.eye(), dx = (way === 'long' ? 0.6 : 0) + 1.2 * run - e.x, dy = (way === 'long' ? -0.9 : 0) - e.y, dz = p.eye + bob - e.z; for (let i = 0; i < 5; i++) { const x = b[i]!; x.x += dx; x.y += dy; x.z += dz; }
    // ---- feet: standing, on their way or in the air
    const D = duty(speed), travel = strideLength(speed) * D, ux = speed > 1 ? p.vf / speed : 1, uy = speed > 1 ? p.vl / speed : 0, far = way === 'long' ? 1 : 0.45; let drop = 0;
    for (const s of [0, 1] as const) {
      const f = FEET[s], h = b[0]!.point(0, s ? -REST.hip[1] : REST.hip[1], REST.hip[2] - REST.pelvis[2], T), [k, up, heel] = pace(p.gait + (s ? 0 : 0.5), D, run); f.hip = [h[0]!, h[1]!, h[2]!];
      // with a long weapon the left foot is in front; crouched the right knee goes down
      let x = lerp(lerp((s ? 5.6 : -6.6) * far, s ? 7.4 : -8.6, d), ux * k * travel, go), y = lerp(s ? 5 : -5.4, uy * k * travel + (s ? 3.4 : -3.4) * lerp(1, 0.55, run), go), z = up * go; f.tip = lerp(s ? 0 : 34 * d + 5 * (1 - d) * far, heel, go); f.yaw = lerp(s ? 2 : -34 * far, hips * 0.8, go);
      if (!p.ground) { x = clamp(p.vf * 0.012, -3, 3) + (s ? 5.5 : -5.5); y = s ? 4 : -4; z = Math.max(0, f.hip[2] - (s ? 25 : 30) - LEG.ankle); f.tip = s ? 18 : 40; f.yaw = hips; }
      // the sole turns about the ball of the foot, so the ankle goes up and ahead with the heel
      const t = f.tip * DEG, ahead = t > 0 ? BALL * (1 - Math.cos(t)) + LEG.ankle * Math.sin(t) : 0; f.ankle = [x + Math.cos(f.yaw * DEG) * ahead, y + Math.sin(f.yaw * DEG) * ahead, z + LEG.ankle * Math.cos(t) + (t > 0 ? BALL * Math.sin(t) : 0)];
      // the hips come down as far as a leg that stands needs it
      if (p.ground && z < 0.5) { const q = LONG * LONG - (f.hip[0] - f.ankle[0]) ** 2 - (f.hip[1] - f.ankle[1]) ** 2; drop = Math.max(drop, f.hip[2] - f.ankle[2] - Math.sqrt(Math.max(0, q))); }
    }
    drop = Math.min(drop, 4.5); for (let i = 0; i < 5; i++) b[i]!.z -= drop;
    for (const s of [0, 1] as const) {
      const f = FEET[s], out = clamp(f.yaw, -40, 40) * 0.6 + (s ? 6 : -6) * (1 + d), shin = b[s ? BONE.shinL : BONE.shinR]!; f.hip[2] -= drop; twoBone(f.hip, f.ankle, [Math.cos(out * DEG), Math.sin(out * DEG), 0.12], LEG.thigh, LEG.shin, b[s ? BONE.thighL : BONE.thighR]!, shin); const a = shin.point(LEG.shin, 0, 0, T); b[s ? BONE.footL : BONE.footR]!.pos(a[0]!, a[1]!, a[2]!).rot(euler(0, f.tip, f.yaw));
    }
    // ---- the weapon hangs on the eyes, the hands on the weapon, the arms between shoulders and hands
    EYE.pos(0, 0, p.eye + bob * 0.7 - drop).rot(euler(0, p.pitch, 0)); this.gun.mul(EYE, held.gun);
    for (const s of ['r', 'l'] as const) {
      const r = this.arm[s], left = s === 'l', o = b[2]!.point(REST.shoulder[0] - REST.chest[0], left ? -REST.shoulder[1] : REST.shoulder[1], REST.shoulder[2] - REST.chest[2], T), hand = this.hold[s].mul(EYE, held.hands[s].xf); let sh: N3 = [o[0]!, o[1]!, o[2]!];
      // a hand far away takes the shoulder with it
      const dist = Math.hypot(hand.x - sh[0], hand.y - sh[1], hand.z - sh[2]), miss = dist - 21.7; if (miss > 0) { const m = Math.min(miss, 3.4) / dist; sh = [sh[0] + (hand.x - sh[0]) * m, sh[1] + (hand.y - sh[1]) * m, sh[2] + (hand.z - sh[2]) * m]; const rest = miss - 3.4; if (rest > 0) { const m2 = rest / dist; hand.x -= (hand.x - sh[0]) * m2; hand.y -= (hand.y - sh[1]) * m2; hand.z -= (hand.z - sh[2]) * m2; } }
      const pole = EYE.dir(-0.35, left ? 0.5 : -0.8, -0.95, T2); r.solve(sh, hand, held.hands[s].pose, [pole[0]!, pole[1]!, pole[2]!]); b[left ? BONE.upperL : BONE.upperR]!.copy(r.upper);
    }
  }
  /** Between the eyes. */
  eye(): V3 { const e = this.bones[BONE.head]!.point(REST.eye[0] - REST.head[0], 0, REST.eye[2] - REST.head[2], T); return v3(e[0], e[1], e[2]); }

  /** First touch of the segment a-b with the body, in the space of the figure. */
  hit(a: V3, b: V3): { fraction: number; n: V3; group: HitGroup } | null {
    if (!rayCapsule(a, b, LOW, HIGH, 34)) return null; let best: { fraction: number; n: V3; group: HitGroup } | null = null;
    for (const z of ZONES) { const x = this.bones[z.bone]!, p = x.point(z.a.x, z.a.y, z.a.z, T), q = x.point(z.b.x, z.b.y, z.b.z, T2), h = rayCapsule(a, b, v3(p[0], p[1], p[2]), v3(q[0], q[1], q[2]), z.r); if (h && (!best || h.fraction < best.fraction)) best = { fraction: h.fraction, n: h.n, group: z.group }; }
    return best;
  }
}
/** From the ankle to the ball of the foot, and a leg that is not quite straight. */
const BALL = 4.6, LONG = LEG.thigh + LEG.shin - 0.25;
interface Foot { hip: [number, number, number]; ankle: [number, number, number]; tip: number; yaw: number }
const FEET: readonly [Foot, Foot] = [{ hip: [0, 0, 0], ankle: [0, 0, 0], tip: 0, yaw: 0 }, { hip: [0, 0, 0], ankle: [0, 0, 0], tip: 0, yaw: 0 }];
const T = [0, 0, 0], T2 = [0, 0, 0], EYE = new Xf(), LOW = v3(0, 0, 10), HIGH = v3(0, 0, 50);
