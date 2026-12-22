/** Where the camera is between two ticks. Steps of stairs are turned into a short glide. */
import { CAM, DT } from '../Config/index.ts';
import { approach, clamp, copy, lerp, v3, type V3 } from '../Physics/vec.ts';
import { eyePos, type MoveState } from './moveState.ts';

/** Feet never rise this much in one tick on a slope that can be walked, only on a step. */
const STEP = 4.5, MOST = 26;

export class EyeTrack {
  private a = v3(); private b = v3(); private feet = 0; private ground = false; private lag = 0;
  /** Jumps to a new place without a glide. */
  reset(s: MoveState): void { copy(this.b, eyePos(s)); copy(this.a, this.b); this.feet = s.pos.z; this.ground = s.onGround; this.lag = 0; }
  /** Call after every tick. */
  update(s: MoveState): void {
    copy(this.a, this.b); const dz = s.pos.z - this.feet; if (s.onGround && this.ground && Math.abs(dz) > STEP) this.lag = clamp(this.lag - dz, -MOST, MOST);
    this.lag = approach(this.lag, 0, Math.max(CAM.stepSmoothSpeed, Math.abs(this.lag) * 9) * DT); copy(this.b, eyePos(s)); this.b.z += this.lag; this.feet = s.pos.z; this.ground = s.onGround;
  }
  /** 0 is the previous tick, 1 the last one. */
  at(t: number): V3 { return v3(lerp(this.a.x, this.b.x, t), lerp(this.a.y, this.b.y, t), lerp(this.a.z, this.b.z, t)); }
}
