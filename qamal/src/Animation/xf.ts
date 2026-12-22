/** Rigid transforms (rotation + position) and the small amount of joint math that all skeletons share. */

export type N3 = readonly [number, number, number];
export type N4 = readonly [number, number, number, number];

export class Xf {
  x = 0; y = 0; z = 0; qx = 0; qy = 0; qz = 0; qw = 1;
  constructor(x = 0, y = 0, z = 0, qx = 0, qy = 0, qz = 0, qw = 1) { this.x = x; this.y = y; this.z = z; this.qx = qx; this.qy = qy; this.qz = qz; this.qw = qw; }
  copy(o: Xf): this { this.x = o.x; this.y = o.y; this.z = o.z; this.qx = o.qx; this.qy = o.qy; this.qz = o.qz; this.qw = o.qw; return this; }
  clone(): Xf { return new Xf().copy(this); }
  pos(x: number, y: number, z: number): this { this.x = x; this.y = y; this.z = z; return this; }
  rot(q: N4): this { this.qx = q[0]; this.qy = q[1]; this.qz = q[2]; this.qw = q[3]; return this; }
  /** Rotates a direction. */
  dir(x: number, y: number, z: number, out: number[] = [0, 0, 0]): number[] {
    const { qx, qy, qz, qw } = this, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    out[0] = x + qw * tx + qy * tz - qz * ty; out[1] = y + qw * ty + qz * tx - qx * tz; out[2] = z + qw * tz + qx * ty - qy * tx;
    return out;
  }
  point(x: number, y: number, z: number, out: number[] = [0, 0, 0]): number[] { this.dir(x, y, z, out); out[0]! += this.x; out[1]! += this.y; out[2]! += this.z; return out; }
  /** this = a * b (b is expressed in a's space). Safe when this is a or b. */
  mul(a: Xf, b: Xf): this {
    a.point(b.x, b.y, b.z, TMP); const { qx: ax, qy: ay, qz: az, qw: aw } = a, { qx: bx, qy: by, qz: bz, qw: bw } = b;
    this.x = TMP[0]!; this.y = TMP[1]!; this.z = TMP[2]!;
    this.qx = aw * bx + ax * bw + ay * bz - az * by; this.qy = aw * by - ax * bz + ay * bw + az * bx; this.qz = aw * bz + ax * by - ay * bx + az * bw; this.qw = aw * bw - ax * bx - ay * by - az * bz;
    return this;
  }
  invert(o: Xf = this): this { const x = o.x, y = o.y, z = o.z; this.qx = -o.qx; this.qy = -o.qy; this.qz = -o.qz; this.qw = o.qw; this.dir(-x, -y, -z, TMP); this.x = TMP[0]!; this.y = TMP[1]!; this.z = TMP[2]!; return this; }
  lerp(a: Xf, b: Xf, t: number): this {
    let bx = b.qx, by = b.qy, bz = b.qz, bw = b.qw, d = a.qx * bx + a.qy * by + a.qz * bz + a.qw * bw; if (d < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; d = -d; }
    let s = 1 - t, u = t; if (d < 0.9995) { const th = Math.acos(d), si = Math.sin(th); s = Math.sin((1 - t) * th) / si; u = Math.sin(t * th) / si; }
    this.qx = a.qx * s + bx * u; this.qy = a.qy * s + by * u; this.qz = a.qz * s + bz * u; this.qw = a.qw * s + bw * u; const l = 1 / Math.hypot(this.qx, this.qy, this.qz, this.qw); this.qx *= l; this.qy *= l; this.qz *= l; this.qw *= l;
    this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t;
    return this;
  }
  /** Writes the three rows of the matrix, optionally followed by a uniform scale. */
  rows(o: Float32Array, at: number, scale = 1): void {
    const { qx: x, qy: y, qz: z, qw: w } = this, s = scale;
    o[at] = (1 - 2 * (y * y + z * z)) * s; o[at + 1] = 2 * (x * y - z * w) * s; o[at + 2] = 2 * (x * z + y * w) * s; o[at + 3] = this.x;
    o[at + 4] = 2 * (x * y + z * w) * s; o[at + 5] = (1 - 2 * (x * x + z * z)) * s; o[at + 6] = 2 * (y * z - x * w) * s; o[at + 7] = this.y;
    o[at + 8] = 2 * (x * z - y * w) * s; o[at + 9] = 2 * (y * z + x * w) * s; o[at + 10] = (1 - 2 * (x * x + y * y)) * s; o[at + 11] = this.z;
  }
}
const TMP = [0, 0, 0], D = Math.PI / 180;

export function axisAngle(ax: number, ay: number, az: number, deg: number): N4 { const l = Math.hypot(ax, ay, az) || 1, s = Math.sin((deg * D) / 2) / l; return [ax * s, ay * s, az * s, Math.cos((deg * D) / 2)]; }
export function qmul(a: N4, b: N4): N4 { return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]; }
/** Roll about X, then pitch about Y, then yaw about Z, in degrees. */
export function euler(roll: number, pitch: number, yaw: number): N4 { return qmul(qmul(axisAngle(0, 0, 1, yaw), axisAngle(0, 1, 0, pitch)), axisAngle(1, 0, 0, roll)); }
/** Rotation whose X and Z axes point along the given directions (Z is made perpendicular to X). */
export function basis(x: N3, zHint: N3): N4 {
  const X = unit(x), k = X[0] * zHint[0] + X[1] * zHint[1] + X[2] * zHint[2], Z = unit([zHint[0] - X[0] * k, zHint[1] - X[1] * k, zHint[2] - X[2] * k]), Y = cross3(Z, X);
  return fromAxes(X, Y, Z);
}
export function fromAxes(X: N3, Y: N3, Z: N3): N4 {
  const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], t = m00 + m11 + m22;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
}
export const cross3 = (a: N3, b: N3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: N3): [number, number, number] => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/**
 * Two-bone limb: bends at `mid` so that the limb reaches from `a` toward `b`. The bend points toward `pole`.
 * Bones run along their own +X. Returns how far the target was out of reach.
 */
export function twoBone(a: N3, b: N3, pole: N3, l1: number, l2: number, upper: Xf, lower: Xf): number {
  let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const full = Math.hypot(dx, dy, dz) || 1e-6, d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, full)); dx /= full; dy /= full; dz /= full;
  const k = pole[0] * dx + pole[1] * dy + pole[2] * dz, p = unit([pole[0] - dx * k, pole[1] - dy * k, pole[2] - dz * k]), c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s = Math.sqrt(Math.max(0, 1 - c * c));
  const ex = a[0] + (dx * c + p[0] * s) * l1, ey = a[1] + (dy * c + p[1] * s) * l1, ez = a[2] + (dz * c + p[2] * s) * l1, wx = a[0] + dx * d, wy = a[1] + dy * d, wz = a[2] + dz * d;
  upper.pos(a[0], a[1], a[2]).rot(basis([ex - a[0], ey - a[1], ez - a[2]], p)); lower.pos(ex, ey, ez).rot(basis([wx - ex, wy - ey, wz - ez], p));
  return Math.max(0, full - (l1 + l2));
}
export const smooth01 = (t: number): number => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Framerate-independent approach factor. */
export const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
