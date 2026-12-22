/** Minimal mutable 3-vector maths. World space is Z-up: x = east, y = north, z = up, in HU. */
export interface V3 { x: number; y: number; z: number }

export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const clone = (a: V3): V3 => ({ x: a.x, y: a.y, z: a.z });
export const set = (o: V3, x: number, y: number, z: number): V3 => { o.x = x; o.y = y; o.z = z; return o; };
export const copy = (o: V3, a: V3): V3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
export const add = (a: V3, b: V3): V3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a: V3, b: V3): V3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a: V3, s: number): V3 => ({ x: a.x * s, y: a.y * s, z: a.z * s });
/** a + b * s */
export const ma = (a: V3, b: V3, s: number): V3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
export const dot = (a: V3, b: V3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: V3, b: V3): V3 => ({
  x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x,
});
export const lenSq = (a: V3): number => a.x * a.x + a.y * a.y + a.z * a.z;
export const len = (a: V3): number => Math.sqrt(lenSq(a));
export const len2D = (a: V3): number => Math.hypot(a.x, a.y);
export const dist = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const dist2D = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a: V3): V3 => { const l = len(a); return l > 1e-12 ? scale(a, 1 / l) : v3(); };
export const lerp3 = (a: V3, b: V3, t: number): V3 => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
});
export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const saturate = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (t: number): number => { const x = saturate(t); return x * x * (3 - 2 * x); };
export const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);
/** Frame-rate independent exponential smoothing factor. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export const DEG = Math.PI / 180;
export const wrap180 = (a: number): number => {
  let r = (a + 180) % 360;
  if (r < 0) r += 360;
  return r - 180;
};
export const angleDelta = (from: number, to: number): number => wrap180(to - from);

/** View angles in degrees: pitch is positive looking down, yaw is counter-clockwise from +X. */
export interface Basis { fwd: V3; right: V3; up: V3 }
export function angleVectors(pitch: number, yaw: number, roll = 0): Basis {
  const sp = Math.sin(pitch * DEG), cp = Math.cos(pitch * DEG);
  const sy = Math.sin(yaw * DEG), cy = Math.cos(yaw * DEG);
  const sr = Math.sin(roll * DEG), cr = Math.cos(roll * DEG);
  return {
    fwd: v3(cp * cy, cp * sy, -sp),
    right: v3(-sr * sp * cy + cr * sy, -sr * sp * sy - cr * cy, -sr * cp),
    up: v3(cr * sp * cy + sr * sy, cr * sp * sy - sr * cy, cr * cp),
  };
}
export const forwardVec = (pitch: number, yaw: number): V3 => {
  const cp = Math.cos(pitch * DEG);
  return v3(cp * Math.cos(yaw * DEG), cp * Math.sin(yaw * DEG), -Math.sin(pitch * DEG));
};
export const vecToAngles = (d: V3): { pitch: number; yaw: number } => ({
  pitch: -Math.atan2(d.z, Math.hypot(d.x, d.y)) / DEG,
  yaw: Math.atan2(d.y, d.x) / DEG,
});

/** Conversions for Y-up formats such as glTF. The game itself runs Z-up everywhere, including in Three.js. */
export const toYUp = (a: V3): V3 => ({ x: a.x, y: a.z, z: -a.y });
export const fromYUp = (a: V3): V3 => ({ x: a.x, y: -a.z, z: a.y });
