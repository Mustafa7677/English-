import { CAM, PHYS } from '../Config/index.ts';
import { lerp, smooth, v3, type V3 } from '../Physics/vec.ts';

/** Everything the movement simulation remembers between ticks. Plain data, so it can be networked and replayed. */
export interface MoveState {
  /** Feet position, HU. */
  pos: V3;
  vel: V3;
  onGround: boolean;
  groundSurface: number;
  /** Crouch blend, 0 standing to 1 crouched. */
  duck: number;
  /** Which collision hull is active. */
  ducked: boolean;
  duckRate: number;
  sinceDuck: number;
  wantedDuck: boolean;
  onLadder: boolean;
  ladderN: V3;
  ladderBlock: number;
  tick: number;
  landedAt: number;
  landedVel: V3;
  lastJumpPress: number;
  usableJump: number;
  walkedSinceJump: boolean;
  /** 0 dry, 1 feet, 2 waist, 3 eyes. */
  water: number;
  /** Gait phase in cycles; each half cycle is one footstep. Drives both sounds and leg animation. */
  gait: number;
  /** Eye offset left over from an airborne crouch; decays to zero. */
  eyeLag: number;
}

export function newMoveState(pos: V3 = v3()): MoveState {
  return {
    pos: { ...pos }, vel: v3(), onGround: false, groundSurface: 0,
    duck: 0, ducked: false, duckRate: 8, sinceDuck: 1, wantedDuck: false,
    onLadder: false, ladderN: v3(), ladderBlock: 0,
    tick: 0, landedAt: -1000, landedVel: v3(), lastJumpPress: -1000, usableJump: -Infinity,
    walkedSinceJump: true, water: 0, gait: 0, eyeLag: 0,
  };
}

export const hullHeight = (s: MoveState): number => (s.ducked ? PHYS.crouchHeight : PHYS.standHeight);
export const eyeHeight = (s: MoveState): number => lerp(CAM.standEye, CAM.crouchEye, smooth(s.duck)) + s.eyeLag;
export const eyePos = (s: MoveState): V3 => v3(s.pos.x, s.pos.y, s.pos.z + eyeHeight(s));

export function copyMoveState(o: MoveState, a: MoveState): MoveState {
  const { pos, vel, ladderN, landedVel } = o;
  Object.assign(o, a);
  o.pos = Object.assign(pos, a.pos); o.vel = Object.assign(vel, a.vel);
  o.ladderN = Object.assign(ladderN, a.ladderN); o.landedVel = Object.assign(landedVel, a.landedVel);
  return o;
}
