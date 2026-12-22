/**
 * A body that falls: joints held together by rods of fixed length that bump into the town, and the weapon that slips out of
 * the hands. Only for the eyes; nothing in the game depends on it. The bones follow the joints, so a fall begins exactly in
 * the pose of the last moment.
 */
import { DT, MOVE } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { FOREARM } from '../Models/hand.ts';
import { MASK } from '../Physics/surfaces.ts';
import { clamp, copy, lerp, smooth, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import { UPPER_ARM } from './arms.ts';
import { ARM_L, ARM_R, BONE, LEG, REST, type Figure } from './figure.ts';
import { basis, cross3, unit, Xf, type N3 } from './xf.ts';

/** Joints, then three points of the weapon. */
const J = { hipR: 0, hipL: 1, shR: 2, shL: 3, neck: 4, head: 5, kneeR: 6, kneeL: 7, ankR: 8, ankL: 9, toeR: 10, toeL: 11, elbR: 12, elbL: 13, wriR: 14, wriL: 15, muzzle: 16, butt: 17, belly: 18 } as const;
/** Half the thickness at each joint, HU, and how easily it is moved. */
const THICK = [4.6, 4.6, 4.2, 4.2, 3, 4.4, 3, 3, 2.2, 2.2, 1.2, 1.2, 2, 2, 1.4, 1.4, 0.9, 0.9, 0.9], EASY = [0.5, 0.5, 0.5, 0.5, 0.6, 1, 1, 1, 1.3, 1.3, 2, 2, 1.4, 1.4, 1.8, 1.8, 1, 1, 1];
const far = (a: N3, b: N3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), other = (p: N3): N3 => [p[0], -p[1], p[2]], HIP = REST.hip, SH = REST.shoulder;
/** Pairs of joints with their distance in a body at ease; without a number the distance of the first moment stays. */
const RODS: readonly (readonly [number, number, number?])[] = [
  [J.hipR, J.hipL, far(HIP, other(HIP))], [J.shR, J.shL, far(SH, other(SH))], [J.hipR, J.shR, far(HIP, SH)], [J.hipL, J.shL, far(HIP, SH)], [J.hipR, J.shL, far(HIP, other(SH))], [J.hipL, J.shR, far(HIP, other(SH))],
  [J.neck, J.shR, far(REST.neck, SH)], [J.neck, J.shL, far(REST.neck, SH)], [J.neck, J.hipR, far(REST.neck, HIP)], [J.neck, J.hipL, far(REST.neck, HIP)], [J.neck, J.head],
  [J.hipR, J.kneeR, LEG.thigh], [J.hipL, J.kneeL, LEG.thigh], [J.kneeR, J.ankR, LEG.shin], [J.kneeL, J.ankL, LEG.shin], [J.ankR, J.toeR], [J.ankL, J.toeL],
  [J.shR, J.elbR, UPPER_ARM], [J.shL, J.elbL, UPPER_ARM], [J.elbR, J.wriR, FOREARM], [J.elbL, J.wriL, FOREARM], [J.muzzle, J.butt], [J.muzzle, J.belly], [J.butt, J.belly],
];
/** How near and how far two joints can come: what flesh and tendons allow. The fifth number is how near they are when no strength is left: a limp body unfolds. */
const ROPES: readonly (readonly [number, number, number, number, number?])[] = [
  [J.head, J.shR, 8.5, 12.4], [J.head, J.shL, 8.5, 12.4], [J.head, J.hipR, 26.5, 31], [J.head, J.hipL, 26.5, 31], [J.hipR, J.ankR, 14, 34.2, 23], [J.hipL, J.ankL, 14, 34.2, 27], [J.shR, J.wriR, 8, 21.9, 13], [J.shL, J.wriL, 8, 21.9, 13], [J.kneeR, J.shR, 13, 40.5, 31], [J.kneeL, J.shL, 13, 40.5, 29], [J.kneeR, J.shL, 13, 46, 27], [J.kneeL, J.shR, 13, 46, 29], [J.toeR, J.kneeR, 15.5, 20.2], [J.toeL, J.kneeL, 15.5, 20.2],
  [J.kneeR, J.kneeL, 5.5, 27], [J.ankR, J.ankL, 4.5, 99], [J.elbR, J.hipR, 5, 99], [J.elbL, J.hipL, 5, 99], [J.wriR, J.hipR, 5, 99], [J.wriL, J.hipL, 5, 99], [J.wriR, J.head, 6, 99], [J.wriL, J.head, 6, 99],
];
/** Seconds until a body is at ease, the time in which it unfolds, and until nothing moves any more in any case. Share of the speed that is left after a tick. Friction. */
const EASE = 0.35, LIMP = [0.25, 1.3] as const, LAST = 5, DRAG = 0.994, RUB = 0.65;

/** A frame that joints define, and where the bones that go with it are in it. */
interface Piece { bones: readonly number[]; at: Xf[]; frame: (o: Xf) => void }

export class Ragdoll {
  /** Nothing moves any more. */ still = false;
  private w: CollisionWorld; private p: V3[] = []; private was: V3[] = []; private before: V3[] = []; private r: number[] = []; private len: number[]; /** Joints that began inside a wall. */ private lost: boolean[] = []; private t = 0; private rest = 0; private calm = 0; private pieces: Piece[] = []; private now: V3[] = []; private hint = new Map<number, [number, number, number]>();

  /** `gun` is the place of the weapon in the world and `length` how far its muzzle is ahead; `push` is the speed that the last hit gives, in the place it met. */
  constructor(world: CollisionWorld, f: Figure, root: Xf, gun: Xf, length: number, vel: V3, push: V3, group: HitGroup, seed: number) {
    this.w = world; const r = new Rng(seed), b = f.bones, at = (x: Xf, a = 0, c = 0, e = 0): V3 => { const m = x.point(a, c, e, T), n = root.point(m[0]!, m[1]!, m[2]!, T); return v3(n[0], n[1], n[2]); }, arm = (x: number, y: number, z: number): V3 => { const n = gun.point(x, y, z, T); return v3(n[0], n[1], n[2]); };
    this.p = [
      at(b[BONE.thighR]!), at(b[BONE.thighL]!), at(b[BONE.upperR]!), at(b[BONE.upperL]!), at(b[BONE.neck]!), at(b[BONE.head]!, 0.6, 0, 3.6), at(b[BONE.shinR]!), at(b[BONE.shinL]!), at(b[BONE.shinR]!, LEG.shin), at(b[BONE.shinL]!, LEG.shin), at(b[BONE.footR]!, 4.8, 0, -1.7), at(b[BONE.footL]!, 4.8, 0, -1.7),
      at(b[ARM_R]!), at(b[ARM_L]!), at(b[ARM_R + 2]!), at(b[ARM_L + 2]!), arm(Math.max(5, length * 0.9), 0, 0), arm(-Math.min(9, length * 0.3), 0, -2), arm(length * 0.15, 0, -4.5),
    ];
    // the last hit moves most what it met; the knees give way
    const ahead = root.dir(1, 0, 0, T), fx = ahead[0]!, fy = ahead[1]!, share = group === 'head' ? [0.35, 0.9, 1.7] : group === 'leg' ? [0.8, 0.45, 0.4] : [0.6, 1.15, 0.9];
    this.was = this.p.map((p, i) => {
      const k = i <= J.hipL ? share[0]! : i <= J.neck ? share[1]! : i === J.head ? share[2]! : i <= J.kneeL ? share[0]! * 0.7 : i <= J.toeL ? 0.1 : i <= J.wriL ? 0.7 : 0.35, knee = i === J.kneeR || i === J.kneeL ? r.range(50, 110) : 0, side = r.range(-14, 14), gunUp = i >= J.muzzle ? r.range(10, 60) : 0;
      return v3(p.x - (vel.x * 0.85 + push.x * k + fx * knee + side) * DT, p.y - (vel.y * 0.85 + push.y * k + fy * knee - side) * DT, p.z - (vel.z * 0.85 + push.z * k * 0.6 + gunUp) * DT);
    });
    this.before = this.p.map((p) => ({ ...p })); this.now = this.p.map((p) => ({ ...p })); this.len = RODS.map(([a, c]) => Math.hypot(this.p[a]!.x - this.p[c]!.x, this.p[a]!.y - this.p[c]!.y, this.p[a]!.z - this.p[c]!.z));
    // what is in a corner of a wall already gets thinner, or has to find its way out first
    this.p.forEach((p, i) => { const t = THICK[i]!, k = [1, 0.6, 0.3, 0.1].find((x) => !this.w.overlaps(p, t * x, t * x, t * x, MASK.SHOT)); this.r[i] = t * (k ?? 0.3); this.lost[i] = k === undefined; });
    this.attach(b, root, gun);
  }

  // ---------------------------------------------------------------- bones on joints
  private mid(a: number, b: number): N3 { const p = this.now[a]!, q = this.now[b]!; return [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2]; }
  private way(a: number, b: number): N3 { const p = this.now[a]!, q = this.now[b]!; return unit([q.x - p.x, q.y - p.y, q.z - p.z]); }
  private attach(b: readonly Xf[], root: Xf, gun: Xf): void {
    const on = (o: Xf, at: N3, x: N3, z: N3): void => { o.pos(at[0], at[1], at[2]).rot(basis(x, z)); }, point = (i: number): N3 => { const p = this.now[i]!; return [p.x, p.y, p.z]; }, up = (): N3 => { const h = this.mid(J.hipR, J.hipL), n = this.now[J.neck]!; return [n.x - h[0], n.y - h[1], n.z - h[2]]; };
    // a limb does not say how it is turned about itself, so it keeps the turn it had a moment ago
    const limb = (bones: readonly number[], a: number, c: number): Piece => ({ bones, at: [], frame: (o) => { const x = this.way(a, c), h = this.hint.get(c) ?? cross3(x, Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]); on(o, point(a), x, h); const z = o.dir(0, 0, 1, T); this.hint.set(c, [z[0]!, z[1]!, z[2]!]); } }), arm = (from: number): number[] => Array.from({ length: ARM_L - ARM_R }, (_, i) => from + i);
    this.pieces = [
      { bones: [BONE.pelvis], at: [], frame: (o) => on(o, this.mid(J.hipR, J.hipL), this.way(J.hipR, J.hipL), up()) },
      { bones: [BONE.spine], at: [], frame: (o) => { const h = this.mid(J.hipR, J.hipL), s = this.mid(J.shR, J.shL), a = this.way(J.hipR, J.hipL), c = this.way(J.shR, J.shL); on(o, [lerp(h[0], s[0], 0.35), lerp(h[1], s[1], 0.35), lerp(h[2], s[2], 0.35)], [a[0] + c[0], a[1] + c[1], a[2] + c[2]], up()); } },
      { bones: [BONE.chest], at: [], frame: (o) => on(o, this.mid(J.shR, J.shL), this.way(J.shR, J.shL), up()) }, { bones: [BONE.neck], at: [], frame: (o) => on(o, point(J.neck), this.way(J.shR, J.shL), this.way(J.neck, J.head)) }, { bones: [BONE.head], at: [], frame: (o) => on(o, point(J.head), this.way(J.shR, J.shL), this.way(J.neck, J.head)) },
      limb([BONE.thighR], J.hipR, J.kneeR), limb([BONE.thighL], J.hipL, J.kneeL), limb([BONE.shinR], J.kneeR, J.ankR), limb([BONE.shinL], J.kneeL, J.ankL), limb([BONE.footR], J.ankR, J.toeR), limb([BONE.footL], J.ankL, J.toeL), limb([BONE.upperR], J.shR, J.elbR), limb([BONE.upperL], J.shL, J.elbL), limb(arm(ARM_R), J.elbR, J.wriR), limb(arm(ARM_L), J.elbL, J.wriL),
      { bones: [-1], at: [], frame: (o) => on(o, point(J.butt), this.way(J.butt, J.muzzle), this.way(J.belly, J.butt)) },
    ];
    for (const p of this.pieces) { p.frame(F); F.invert(); p.at = p.bones.map((i) => (i < 0 ? new Xf().mul(F, gun) : new Xf().mul(root, b[i]!))).map((x, n) => (p.bones[n]! < 0 ? x : new Xf().mul(F, x))); }
  }
  /** Writes the bones of the figure, in the space of `root`, and the place of the weapon in the world. */
  pose(f: Figure, root: Xf, gun: Xf): void {
    const k = this.still ? 1 : clamp(this.rest / DT, 0, 1); this.p.forEach((p, i) => { const a = this.before[i]!, n = this.now[i]!; n.x = lerp(a.x, p.x, k); n.y = lerp(a.y, p.y, k); n.z = lerp(a.z, p.z, k); }); INV.invert(root);
    for (const p of this.pieces) { p.frame(F); p.bones.forEach((i, n) => { if (i < 0) gun.mul(F, p.at[n]!); else f.bones[i]!.mul(INV, G.mul(F, p.at[n]!)); }); }
  }
  /** Middle of the body, for its light. */
  get middle(): V3 { const m = this.mid(J.hipR, J.shL); return v3(m[0], m[1], m[2]); }

  // ---------------------------------------------------------------- falling
  /** Lets some time go by. */
  step(dt: number): void { if (this.still) return; this.rest += Math.min(dt, 0.1); while (this.rest >= DT && !this.still) { this.rest -= DT; this.tick(); } }
  private tick(): void {
    this.t += DT; const p = this.p, ease = Math.min(1, this.t / EASE), limp = smooth((this.t - LIMP[0]) / (LIMP[1] - LIMP[0])), pull = MOVE.gravity * DT * DT; let most = 0;
    p.forEach((a, i) => { const q = this.was[i]!, k = this.lost[i] ? 0.8 : DRAG, x = (a.x - q.x) * k, y = (a.y - q.y) * k, z = (a.z - q.z) * k; copy(this.before[i]!, a); copy(q, a); a.x += x; a.y += y; a.z += z - (this.lost[i] ? 0 : pull); });
    for (let n = 0; n < 5; n++) { RODS.forEach(([a, b, l], i) => { const l0 = this.len[i]!; this.hold(a, b, l === undefined ? l0 : lerp(l0, l, ease)); }); for (const [a, b, lo, hi, last = lo] of ROPES) { const d = Math.hypot(p[a]!.x - p[b]!.x, p[a]!.y - p[b]!.y, p[a]!.z - p[b]!.z), least = lerp(lo, last, limp); if (d < lo) this.hold(a, b, lo, 0.6); else if (d < least) this.hold(a, b, least, 0.45); else if (d > hi) this.hold(a, b, hi, 0.6); } this.joints(); }
    for (let i = 0; i < p.length; i++) { this.bump(i); const a = p[i]!, o = this.before[i]!; most = Math.max(most, Math.abs(a.x - o.x) + Math.abs(a.y - o.y) + Math.abs(a.z - o.z)); }
    this.calm = most < 0.05 ? this.calm + DT : 0; if (this.calm > 0.4 || this.t > LAST) this.still = true;
  }
  /** Brings two joints to a distance. */
  private hold(a: number, b: number, l: number, k = 1): void { const p = this.p[a]!, q = this.p[b]!, x = q.x - p.x, y = q.y - p.y, z = q.z - p.z, d = Math.hypot(x, y, z) || 1e-6, ea = EASY[a]!, eb = EASY[b]!, m = (((d - l) / d) * k) / (ea + eb); p.x += x * m * ea; p.y += y * m * ea; p.z += z * m * ea; q.x -= x * m * eb; q.y -= y * m * eb; q.z -= z * m * eb; }
  /** Knees bend only ahead, elbows only back. */
  private joints(): void {
    const p = this.p, l = [p[J.hipL]!.x - p[J.hipR]!.x + p[J.shL]!.x - p[J.shR]!.x, p[J.hipL]!.y - p[J.hipR]!.y + p[J.shL]!.y - p[J.shR]!.y, p[J.hipL]!.z - p[J.hipR]!.z + p[J.shL]!.z - p[J.shR]!.z] as const, u = [p[J.neck]!.x - p[J.hipR]!.x, p[J.neck]!.y - p[J.hipR]!.y, p[J.neck]!.z - p[J.hipR]!.z] as const, f = unit(cross3(l, u));
    for (const [k, a, b, way] of BENDS) { const m = p[k]!, c = p[a]!, e = p[b]!, d = ((m.x - (c.x + e.x) / 2) * f[0] + (m.y - (c.y + e.y) / 2) * f[1] + (m.z - (c.z + e.z) / 2) * f[2]) * way; if (d >= 0) continue; const s = -d * 0.35 * way; m.x += f[0] * s; m.y += f[1] * s; m.z += f[2] * s; for (const o of [c, e]) { o.x -= f[0] * s * 0.5; o.y -= f[1] * s * 0.5; o.z -= f[2] * s * 0.5; } }
  }
  /** Nothing goes through walls; what slides along them slows down. */
  private bump(i: number): void {
    const p = this.p[i]!, q = this.was[i]!, r = this.r[i]!; if (this.lost[i]) { if (!this.w.overlaps(p, r, r, r, MASK.SHOT)) this.lost[i] = false; return; }
    const t = this.w.sweep(q, p, r, r, r, MASK.SHOT); if (t.startSolid) { copy(p, q); return; } if (!t.hit) return;
    const n = t.normal, x = p.x - t.end.x, y = p.y - t.end.y, z = p.z - t.end.z, into = x * n.x + y * n.y + z * n.z, sx = x - n.x * into, sy = y - n.y * into, sz = z - n.z * into, l = Math.hypot(sx, sy, sz), k = l > 1e-6 ? Math.max(0, l + into * RUB) / l : 0, from = { ...t.end };
    copy(p, k > 0 ? this.w.sweep(from, v3(from.x + sx * k, from.y + sy * k, from.z + sz * k), r, r, r, MASK.SHOT).end : from);
  }
}
/** Joint in the middle, its two neighbours, and the side to which it bends. */
const BENDS = [[J.kneeR, J.hipR, J.ankR, 1], [J.kneeL, J.hipL, J.ankL, 1], [J.elbR, J.shR, J.wriR, -1], [J.elbL, J.shL, J.wriL, -1]] as const;
const T = [0, 0, 0], F = new Xf(), G = new Xf(), INV = new Xf();
