/** Arm rig shared by the first-person view and full characters: elbow placement, forearm twist and finger joints. */
import { ARM_BONES, BIND, fingerJoints, FOREARM, mirror, type HandPose } from '../Models/hand.ts';
import { basis, twoBone, unit, Xf, type N3 } from './xf.ts';

export const UPPER_ARM = 11.4;
export type Side = 'r' | 'l';
/** First-person arms, in view space: where they start and where the elbows point. */
export const SHOULDER: Readonly<Record<Side, N3>> = { r: [-3.4, -8.2, -9.6], l: [-2.2, 8.4, -10.2] }, POLE: Readonly<Record<Side, N3>> = { r: [-0.35, -0.75, -0.8], l: [-0.25, 0.7, -0.9] };
const FINGER_TMP = Array.from({ length: 15 }, () => new Xf());

/** Skinning bones of one arm. Index 0 and 1 are the forearm (at the elbow and near the wrist), 2 the hand, then the fingers. */
export class ArmRig {
  readonly side: Side;
  readonly bones: Xf[] = Array.from({ length: ARM_BONES }, () => new Xf());
  readonly upper = new Xf();
  readonly inv: Xf[];
  constructor(side: Side) { this.side = side; this.inv = BIND.map((b) => { const x = b.clone(); if (side === 'l') mirror(x); return x.invert(); }); }

  /**
   * Places the arm so that the hand takes `hand` (hand space of this side). `pole` is the direction the elbow points to.
   * Returns how far the target lies beyond the reach of the arm.
   */
  solve(shoulder: N3, hand: Xf, pose: HandPose, pole: N3, l1 = UPPER_ARM, l2 = FOREARM): number {
    const b = this.bones, miss = twoBone(shoulder, [hand.x, hand.y, hand.z], pole, l1, l2, this.upper, b[0]!);
    this.finish(hand, pose, l2); return miss;
  }
  /** Same, with the elbow already known. */
  finish(hand: Xf, pose: HandPose, l2 = FOREARM): void {
    const b = this.bones, e = b[0]!, X = unit([hand.x - e.x, hand.y - e.y, hand.z - e.z]), hz = hand.dir(0, 0, 1) as [number, number, number], pz = e.dir(0, 0, 1) as [number, number, number];
    // the forearm turns with the hand near the wrist and only a little at the elbow
    b[1]!.pos(hand.x - X[0] * l2, hand.y - X[1] * l2, hand.z - X[2] * l2).rot(basis(X, hz)); const z0 = unit([hz[0] * 0.55 - pz[0] * 0.45, hz[1] * 0.55 - pz[1] * 0.45, hz[2] * 0.55 - pz[2] * 0.45]);
    b[0]!.pos(b[1]!.x, b[1]!.y, b[1]!.z).rot(basis(X, z0)); b[2]!.copy(hand); fingerJoints(pose, FINGER_TMP);
    for (let i = 0; i < 15; i++) { const f = FINGER_TMP[i]!; if (this.side === 'l') mirror(f); b[3 + i]!.mul(hand, f); }
  }
}
