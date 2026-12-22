/**
 * Practice dummies ("қарақшы", a scarecrow): sacks of straw on a post that sway when hit, fall over and stand up again.
 * Local space: X where it faces, Y its left, Z up, origin at the foot of the post.
 */
import { axisAngle, qmul, Xf } from '../Animation/xf.ts';
import { DT } from '../Config/index.ts';
import data from '../Config/dummies.json' with { type: 'json' };
import { values } from '../Config/params.ts';
import { rayCapsule } from '../Physics/capsule.ts';
import { C, MASK, surfaceId } from '../Physics/surfaces.ts';
import { smooth, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld, HullBody } from '../Physics/world.ts';
import type { HitGroup, Shootable } from '../Weapons/ballistics.ts';

export const DUMMY = values(data.params);
export interface DummySpot { x: number; y: number; z: number; yaw: number; /** It slides on a rail to this point and back. */ to?: readonly [number, number]; /** Greatest speed on the rail, HU/s. */ speed?: number }
export type DummyEvent = { type: 'thud'; id: number; p: V3; speed: number } | { type: 'rise'; id: number; p: V3 };
export interface Dummy extends Shootable {
  spot: DummySpot; pos: V3; yaw: number; hp: number; state: 'up' | 'falling' | 'down' | 'rising'; /** Seconds in this state. */ t: number;
  /** Lean of the post as a vector on the ground: where the top goes and how far, radians. */ lean: [number, number]; leanV: [number, number];
  /** Angle at which it meets the ground or a wall; negative until it has been looked up. */ limit: number; /** Place on the rail, as an angle. */ ride: number;
  /** Whole transform, lean included. */ readonly xf: Xf;
}

/** Hit shapes. They follow the model in Models/dummy.ts. */
export const ZONES: readonly { group: HitGroup; a: V3; b: V3; r: number }[] = [
  { group: 'head', a: v3(0.4, 0, 63.5), b: v3(0.4, 0, 66), r: 5.1 },
  { group: 'chest', a: v3(0, -4, 49.5), b: v3(0, 4, 49.5), r: 7.8 },
  { group: 'stomach', a: v3(0, -3, 36.5), b: v3(0, 3, 36.5), r: 7.4 },
  { group: 'arm', a: v3(0, 9, 53), b: v3(0, 22, 52), r: 3.1 }, { group: 'arm', a: v3(0, -9, 53), b: v3(0, -22, 52), r: 3.1 },
  { group: 'leg', a: v3(0, 0, 3), b: v3(0, 0, 30), r: 2.4 },
];

export function newDummy(id: number, spot: DummySpot): Dummy {
  const d: Dummy = { id, spot, surface: surfaceId('fabric'), pos: v3(spot.x, spot.y, spot.z), yaw: spot.yaw, hp: DUMMY.health, state: 'up', t: 0, lean: [0, 0], leanV: [0, 0], limit: -1, ride: 0, xf: new Xf(), hit: (a, b) => trace(d, a, b) };
  pose(d); return d;
}
/** Puts it back as it was at first. */
export function resetDummy(d: Dummy): void { const { hit: _hit, xf: _xf, ...first } = newDummy(d.id, d.spot); Object.assign(d, first); pose(d); }
const L0 = [0, 0, 0], L1 = [0, 0, 0];
function trace(d: Dummy, a: V3, b: V3): ReturnType<Shootable['hit']> {
  const o = INV.invert(d.xf), p = v3(), q = v3(); o.point(a.x, a.y, a.z, L0); o.point(b.x, b.y, b.z, L1); p.x = L0[0]!; p.y = L0[1]!; p.z = L0[2]!; q.x = L1[0]!; q.y = L1[1]!; q.z = L1[2]!;
  let best: ReturnType<Shootable['hit']> = null; for (const z of ZONES) { const h = rayCapsule(p, q, z.a, z.b, z.r); if (h && (!best || h.fraction < best.fraction)) best = { ...h, group: z.group }; }
  if (best) { const n = d.xf.dir(best.n.x, best.n.y, best.n.z); best.n = v3(n[0], n[1], n[2]); } return best;
}
const INV = new Xf();
function pose(d: Dummy): void {
  const a = Math.hypot(d.lean[0], d.lean[1]), yaw = axisAngle(0, 0, 1, d.yaw); d.xf.pos(d.pos.x, d.pos.y, d.pos.z).rot(a > 1e-6 ? qmul(axisAngle(-d.lean[1], d.lean[0], 0, (a * 180) / Math.PI), yaw) : yaw);
}
/** The room it takes from the player, or null while it lies on the ground. */
export const bodyOf = (d: Dummy): HullBody | null => (d.state === 'up' ? { id: d.id, mins: v3(d.pos.x - 9, d.pos.y - 9, d.pos.z), maxs: v3(d.pos.x + 9, d.pos.y + 9, d.pos.z + 70) } : null);

/** Takes damage; `dir` is the flight of the bullet. True when this hit brought it down. */
export function hurtDummy(d: Dummy, damage: number, group: HitGroup, dir: V3): boolean {
  const l = Math.hypot(dir.x, dir.y) || 1, x = dir.x / l, y = dir.y / l; if (d.state !== 'up') return false;
  const v = Math.min(damage, 60) * DUMMY.push * (group === 'head' ? 1.3 : group === 'leg' ? 0.5 : 1); d.leanV[0] += x * v; d.leanV[1] += y * v; d.hp = Math.max(0, d.hp - damage); if (d.hp > 0) return false;
  d.state = 'falling'; d.t = 0; d.limit = -1; const s = Math.max(DUMMY.fallStart, Math.hypot(d.leanV[0], d.leanV[1])), k = Math.max(0.02, Math.hypot(d.lean[0], d.lean[1])); d.lean = [x * k, y * k]; d.leanV = [x * s, y * s]; return true;
}

/** How far the post can tip before the sacks touch something. */
function room(d: Dummy, w: CollisionWorld): number {
  const l = Math.hypot(d.lean[0], d.lean[1]) || 1, x = d.lean[0] / l, y = d.lean[1] / l;
  for (let a = 0.16; a < 1.75; a += 0.04) for (const [h, r] of [[65, 4.6], [50, 6], [36, 6]] as const) { const s = Math.sin(a) * h, z = Math.cos(a) * h; if (w.overlaps(v3(d.pos.x + x * s, d.pos.y + y * s, d.pos.z + z), r, r, r, MASK.PLAYER | C.DETAIL)) return a - 0.02; }
  return 1.75;
}

export function stepDummy(d: Dummy, w: CollisionWorld, player: V3, emit: (e: DummyEvent) => void): void {
  d.t += DT; const s = d.spot;
  switch (d.state) {
    case 'up': {
      if (s.to) { const len = Math.hypot(s.to[0] - s.x, s.to[1] - s.y); d.ride += ((2 * (s.speed ?? 100)) / len) * DT; const k = (1 - Math.cos(d.ride)) / 2; d.pos.x = s.x + (s.to[0] - s.x) * k; d.pos.y = s.y + (s.to[1] - s.y) * k; }
      for (const i of [0, 1] as const) { d.leanV[i] += (-DUMMY.stiffness * d.lean[i] - DUMMY.damping * d.leanV[i]) * DT; d.lean[i] = Math.max(-0.4, Math.min(0.4, d.lean[i] + d.leanV[i] * DT)); }
      break;
    }
    case 'falling': {
      if (d.limit < 0) d.limit = room(d, w); let a = Math.hypot(d.lean[0], d.lean[1]), v = d.leanV[0] * d.lean[0] + d.leanV[1] * d.lean[1]; const x = d.lean[0] / a, y = d.lean[1] / a; v = v / a + DUMMY.fall * Math.sin(a) * DT; a += v * DT;
      if (a >= d.limit) { a = d.limit; if (v > 0.5) emit({ type: 'thud', id: d.id, p: v3(d.pos.x + x * Math.sin(a) * 48, d.pos.y + y * Math.sin(a) * 48, d.pos.z + Math.cos(a) * 48), speed: v }); v = v > 0.9 ? -v * DUMMY.bounce : 0; if (v === 0) { d.state = 'down'; d.t = 0; } }
      a = Math.max(0.01, a); d.lean = [x * a, y * a]; d.leanV = [x * v, y * v]; break;
    }
    case 'down': if (d.t >= DUMMY.downTime && Math.hypot(player.x - d.pos.x, player.y - d.pos.y) > DUMMY.clearance) { d.state = 'rising'; d.t = 0; emit({ type: 'rise', id: d.id, p: { ...d.pos } }); } break;
    case 'rising': { const a = d.limit * (1 - smooth(d.t / DUMMY.riseTime)), l = Math.hypot(d.lean[0], d.lean[1]) || 1; d.lean = [(d.lean[0] / l) * Math.max(a, 1e-4), (d.lean[1] / l) * Math.max(a, 1e-4)]; if (d.t >= DUMMY.riseTime) { d.state = 'up'; d.t = 0; d.hp = DUMMY.health; d.leanV = [(-d.lean[0] / Math.max(a, 1e-4)) * 0.5, (-d.lean[1] / Math.max(a, 1e-4)) * 0.5]; } break; }
  }
  pose(d);
}
