/** Looks around in a town, from every place where somebody can stand, and tells where a wall is missing. */
import { walkGrid } from '../Bots/navgen.ts';
import { Rng } from '../Engine/random.ts';
import type { MapData } from '../Maps/types.ts';
import { C, MASK } from '../Physics/surfaces.ts';
import { add, scale, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld, emptyTrace } from '../Physics/world.ts';
import { buildBvh, Tracer } from '../../tools/bake/bvh.ts';

export interface Hole { eye: V3; at: V3; what: string }
/** Places where something solid can be looked through, where a wall is seen from behind, or where a wall that is seen stops nothing. Furniture is left out: its shapes are only roughly those of its solids; so is what lies behind glass. */
export function holesIn(map: MapData, looks: number, seed = 7): { seen: number; holes: Hole[] } {
  const thing = (o: number): string => map.objects[o]?.kind ?? 'ground', walls = new CollisionWorld(map.brushes.filter((b) => !thing(b.owner).startsWith('prop.')).map((b) => ({ ...b }))), n = map.faces.reduce((a, f) => a + f.p.length - 2, 0) + map.details.reduce((a, d) => a + d.kit.idx.length / 3, 0), v = new Float32Array(n * 9), face = new Int32Array(n).fill(-1); let q = 0;
  map.faces.forEach((f, i) => { for (let k = 1; k < f.p.length - 1; k++) { face[q] = i; let o = q++ * 9; for (const p of [f.p[0]!, f.p[k]!, f.p[k + 1]!]) { v[o++] = p.x; v[o++] = p.y; v[o++] = p.z; } } });
  for (const { kit } of map.details) for (let i = 0; i < kit.idx.length; i += 3) { let o = q++ * 9; for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) v[o++] = kit.pos[kit.idx[i + j]! * 3 + a]!; }
  const B = buildBvh(v, n), rays = new Tracer(B.nodes, B.tris, new Uint8Array(n), new Int32Array(n).fill(-2)), hit = emptyTrace(), grid = walkGrid(new CollisionWorld(map.brushes), map.spawns.map((s) => s.pos)).nodes, r = new Rng(seed), holes: Hole[] = []; let seen = 0;
  /** What is wrong with the view in this direction, and how far away. */
  const look = (e: V3, d: V3): { t: number; what: string } | null => {
    walls.sweep(e, add(e, scale(d, 6000)), 0, 0, 0, C.GLASS, hit); const pane = hit.hit ? hit.fraction * 6000 : Infinity;
    walls.sweep(e, add(e, scale(d, 6000)), 0, 0, 0, MASK.SIGHT, hit); const solid = hit.hit ? hit.fraction * 6000 : Infinity, owner = hit.brush?.owner ?? -1, tri = rays.trace(e.x, e.y, e.z, d.x, d.y, d.z, 9000), far = tri < 0 ? Infinity : rays.t, f = tri < 0 ? -1 : face[B.order[tri]!]!;
    if (tri < 0 && !hit.hit || pane < Math.min(far, solid)) return null; seen++; if (tri >= 0 && rays.back && f >= 0) return { t: far, what: `the back of ${map.faces[f]!.mat} of ${thing(map.faces[f]!.object)}` };
    if (f >= 0 && far < solid - 30) return { t: far, what: `${map.faces[f]!.mat} of ${thing(map.faces[f]!.object)} that stops nothing` };
    // towers are round, their solids are not
    if (far < solid + 40 || thing(owner) === 'minaret') return null; const out = walls.exitPoint(add(e, scale(d, solid + 0.1)), d, 400, MASK.SIGHT); return out && out.dist < 40 ? null : { t: solid, what: `through ${thing(owner)}` };
  };
  for (let i = 0; i < looks; i++) {
    const c = grid[r.int(0, grid.length - 1)]!, a = r.range(0, Math.PI * 2), up = r.range(-0.5, 0.97), k = Math.sqrt(1 - up * up), e = v3(c.i * 16 + r.range(-7, 7), c.j * 16 + r.range(-7, 7), c.z + (c.crouch ? 46 : 64)), d = v3(Math.cos(a) * k, Math.sin(a) * k, up), w = look(e, d); if (!w) continue;
    // hairlines between two faces are none: all around it must be open too
    const s = 1.5 / Math.max(w.t, 30), l = v3(-Math.sin(a), Math.cos(a), 0), z = v3(-Math.cos(a) * up, -Math.sin(a) * up, k); if (![[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([x, y]) => look(e, add(d, add(scale(l, x! * s), scale(z, y! * s)))))) continue;
    holes.push({ eye: e, at: add(e, scale(d, w.t)), what: w.what });
  }
  return { seen, holes };
}

/** Places beside the ground of a town where somebody would fall and fall. */
export function pitsIn(map: MapData): string[] {
  const world = new CollisionWorld(map.brushes), t = emptyTrace(), out = new Set<string>(), W = 15.9, free = (a: V3, b: V3, h: number): boolean => { world.sweep(a, b, W, W, h / 2, MASK.PLAYER, t); return !t.startSolid && t.fraction === 1; };
  for (const n of walkGrid(world, map.spawns.map((s) => s.pos)).nodes) for (const up of [0.1, 18, 56]) for (const [x, y] of [[16, 0], [0, 16], [-16, 0], [0, -16], [40, 0], [0, 40], [-40, 0], [0, -40]] as const) {
    const h = up > 20 || n.crouch ? 54 : 72, a = v3(n.i * 16, n.j * 16, n.z + 0.1 + h / 2), b = v3(a.x, a.y, a.z + up), c = v3(b.x + x, b.y + y, b.z); if (free(a, b, h) && free(b, c, h) && free(c, v3(c.x, c.y, map.bounds.z0 - 400), h)) out.add(`${Math.round(c.x / 64) * 64},${Math.round(c.y / 64) * 64} beside the ground at ${Math.round(n.z)}`);
  }
  return [...out];
}
