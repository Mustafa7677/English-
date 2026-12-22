/** Small engraved emblems: own drawings, thin relief on receiver sides. */
import type { MeshKit, P2 } from './parts.ts';
import { P } from './parts.ts';

const line = (k: MeshKit, pts: P2[], w: number, x: number, y: number, z: number, s: number): void => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]!, [bx, bz] = pts[i + 1]!, l = Math.hypot(bx - ax, bz - az) || 1, nx = (-(bz - az) / l) * w, nz = ((bx - ax) / l) * w, ex = ((bx - ax) / l) * w, ez = ((bz - az) / l) * w;
    k.extrude([[x + (ax - ex + nx) * s, z + (az - ez + nz) * s], [x + (ax - ex - nx) * s, z + (az - ez - nz) * s], [x + (bx + ex - nx) * s, z + (bz + ez - nz) * s], [x + (bx + ex + nx) * s, z + (bz + ez + nz) * s]], y - 0.012, y + 0.018, { bevel: 0.006 });
  }
};
export const WEAPON_MARKS = {
  /** Wolf head in profile, cut as one angular line. */
  wolf(k: MeshKit, x: number, y: number, z: number, s: number): void { k.with(P.steel(1.1), () => line(k, [[-0.9, -0.5], [-0.62, 0.35], [-0.72, 0.95], [-0.25, 0.55], [0.12, 0.5], [0.95, 0.02], [0.85, -0.2], [0.3, -0.22], [0.12, -0.55]], 0.055, x, y, z, s)); },
  /** Round shield with a sun cross. */
  shield(k: MeshKit, x: number, y: number, z: number, s: number): void { k.with(P.steel(1.1), () => { const c: P2[] = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; c.push([Math.cos(a) * 0.85, Math.sin(a) * 0.85]); } line(k, c, 0.05, x, y, z, s); line(k, [[-0.5, 0], [0.5, 0]], 0.05, x, y, z, s); line(k, [[0, -0.5], [0, 0.5]], 0.05, x, y, z, s); }); },
};
