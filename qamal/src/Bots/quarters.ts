/** The parts of a town that have a name, for bots: every one of them is worth a visit, however small it is. */
import { CAM } from '../Config/index.ts';
import { placeAt } from '../Game/places.ts';
import type { MapData } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { DEG, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { HoldSpot, NavMesh } from './navmesh.ts';

interface Quarters { /** What they are called, in the order of `points`. */ names: string[]; /** Points one can go to, part by part. */ points: V3[][]; /** Where one can hold out: what the baker has found, and one place in every part where it has found none. */ posts: HoldSpot[] }
const KNOWN = new WeakMap<NavMesh, Quarters>();

export function quartersOf(map: MapData, n: NavMesh, w: CollisionWorld): Quarters {
  let q = KNOWN.get(n); if (q) return q; const by = new Map<string, V3[]>(), held = new Set(n.spots.map((s) => placeAt(map, v3(s.x, s.y, s.z))?.en)), posts = [...n.spots];
  for (const a of n.areas) { const p = n.center(a), name = placeAt(map, p)?.en; if (!name) continue; const l = by.get(name); if (l) l.push(p); else by.set(name, [p]); }
  for (const [name, points] of by) { if (held.has(name)) continue; let best: HoldSpot | null = null; for (const p of points) { const v = widest(w, p); if (!best || v.d > best.range) best = { x: p.x, y: p.y, z: p.z, yaw: v.yaw, zone: name, cover: 0, range: v.d }; } if (best) posts.push(best); }
  q = { names: [...by.keys()], points: [...by.values()], posts }; KNOWN.set(n, q); return q;
}
/** Where one sees farthest from a place. */
export function widest(w: CollisionWorld, p: V3): { yaw: number; d: number } { const e = v3(p.x, p.y, p.z + CAM.standEye); let yaw = 0, d = -1; for (let i = 0; i < 16; i++) { const a = i * 22.5, r = w.ray(e, v3(e.x + Math.cos(a * DEG) * 1500, e.y + Math.sin(a * DEG) * 1500, e.z), MASK.SIGHT).fraction * 1500; if (r > d + 15) { d = r; yaw = a; } } return { yaw, d }; }
