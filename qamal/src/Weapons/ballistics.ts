/** Flight of a single bullet: what it meets, what it passes through and how much force is left. */
import { SHOOT } from '../Config/index.ts';
import { penetrationOf } from '../Materials/library.ts';
import type { Brush } from '../Physics/brush.ts';
import type { ShapeHit } from '../Physics/capsule.ts';
import { C, MASK, surfaceId } from '../Physics/surfaces.ts';
import { ma, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { WeaponDef } from './defs.ts';

export type HitGroup = 'head' | 'chest' | 'stomach' | 'arm' | 'leg';
/** Anything alive or movable that a bullet can hit. */
export interface Shootable { id: number; /** Surface class of its outside. */ surface: number; armored?: boolean; hit(a: V3, b: V3): (ShapeHit & { group: HitGroup }) | null }
export interface Impact {
  /** `exit` is the far side of a wall that the bullet went through, `water` the surface of a pool. */
  kind: 'wall' | 'exit' | 'glass' | 'body' | 'water'; p: V3; /** Outward normal of the surface. */ n: V3; surface: number; /** HU flown so far. */ dist: number;
  brush: Brush | null; /** Id of the body that was hit. */ body?: number; group?: HitGroup; damage: number; /** It happened under water. */ wet?: boolean;
}
export interface Flight { from: V3; dir: V3; end: V3; impacts: Impact[] }

/** Whole hit points taken. `carry` is the share of force left after walls. */
export function damageTo(w: WeaponDef, group: HitGroup, dist: number, carry = 1, armored = false): number {
  const mul = group === 'head' ? w.headMul : group === 'stomach' ? w.stomachMul : group === 'leg' ? w.legMul : 1;
  return Math.round(w.damage * mul * carry * w.falloff ** (dist / SHOOT.falloffStep) * (armored && group !== 'leg' ? w.armor : 1));
}

/** Follows one bullet until it stops, leaves its range or has no force left. Does not change the world. */
export function fly(world: CollisionWorld, bodies: readonly Shootable[], from: V3, dir: V3, w: WeaponDef): Flight {
  const impacts: Impact[] = []; let at = from, gone = 0, carry = 1, walls = 0; /** Is it under water from `at` on? */ let wet = (world.contentsAt(from) & C.WATER) !== 0;
  const done = (end: V3): Flight => ({ from, dir, end, impacts });
  for (let guard = 0; guard < 24; guard++) {
    const left = wet ? Math.min(w.range - gone, SHOOT.waterReach) : w.range - gone; if (left <= 1) return done(at);
    const last = ma(at, dir, left), t = world.ray(at, last, MASK.SHOT); let near = t.fraction, who: Shootable | null = null, hit: (ShapeHit & { group: HitGroup }) | null = null;
    for (const b of bodies) { const h = b.hit(at, last); if (h && h.fraction < near) { near = h.fraction; who = b; hit = h; } }
    if (!wet) { const pool = world.ray(at, last, C.WATER); if (pool.hit && pool.fraction < near) { at = pool.end; gone += left * pool.fraction; wet = true; impacts.push({ kind: 'water', p: at, n: v3(0, 0, 1), surface: surfaceId('water'), dist: gone, brush: null, damage: 0 }); continue; } }
    const p = v3(at.x + (last.x - at.x) * near, at.y + (last.y - at.y) * near, at.z + (last.z - at.z) * near), dist = gone + left * near; if (wet) carry *= 1 - (left * near) / SHOOT.waterReach;
    if (who && hit) { impacts.push({ kind: 'body', p, n: hit.n, surface: who.surface, dist, brush: null, body: who.id, group: hit.group, damage: damageTo(w, hit.group, dist, carry, who.armored), wet }); return done(p); }
    if (!t.hit) return done(last);
    const glass = (t.contents & C.GLASS) !== 0, soft = penetrationOf(t.surface), reach = glass ? 24 : SHOOT.wallReach * w.penetration * soft;
    impacts.push({ kind: glass ? 'glass' : 'wall', p, n: { ...t.normal }, surface: t.surface, dist, brush: t.brush, damage: 0, wet });
    if (reach < 1 || (!glass && ++walls > SHOOT.wallMax)) return done(p);
    // measured from just inside, so the wall itself is what the ray leaves
    const out = world.exitPoint(ma(p, dir, 0.1), dir, reach, MASK.SHOT); if (!out || out.dist > reach) return done(p);
    carry *= glass ? 1 - SHOOT.glassLoss : 1 - SHOOT.wallEntry - (1 - SHOOT.wallEntry) * (out.dist / reach); if (w.damage * carry < 1) return done(p);
    gone = dist + out.dist + 0.1; at = ma(out.point, dir, 0.1); wet = (world.contentsAt(at) & C.WATER) !== 0;
    if (!glass) impacts.push({ kind: 'exit', p: out.point, n: out.normal, surface: out.surface || t.surface, dist: gone, brush: t.brush, damage: 0, wet });
  }
  return done(at);
}
