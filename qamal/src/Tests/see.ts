/** Looks around in a town, from every place where somebody can stand, and tells where a wall is missing. */
import { walkGrid } from '../Bots/navgen.ts';
import { Rng } from '../Engine/random.ts';
import { seat } from '../Maps/recess.ts';
import type { MapData } from '../Maps/types.ts';
import { C, MASK } from '../Physics/surfaces.ts';
import { add, cross, dot, norm, scale, sub, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld, emptyTrace } from '../Physics/world.ts';
import { B } from '../Input/buttons.ts';
import { sunDirection } from '../Rendering/skyModel.ts';
import { buildBvh, Tracer } from '../../tools/bake/bvh.ts';
import { Rig } from './helpers.ts';

/** Where the ground is missing, even if it is only a narrow strip. */
export const VOID = 'the void below the town';
export interface Hole { eye: V3; at: V3; what: string }
/** Everything that is drawn, ready for rays: walls first (`face` tells which one a triangle belongs to), then trim (-1). */
export function drawn(map: MapData): { rays: Tracer; face: (tri: number) => number } {
  const n = map.faces.reduce((a, f) => a + f.p.length - 2, 0) + map.details.reduce((a, d) => a + d.kit.idx.length / 3, 0), v = new Float32Array(n * 9), face = new Int32Array(n).fill(-1); let q = 0;
  map.faces.forEach((f, i) => { for (let k = 1; k < f.p.length - 1; k++) { face[q] = i; let o = q++ * 9; for (const p of [f.p[0]!, f.p[k]!, f.p[k + 1]!]) { v[o++] = p.x; v[o++] = p.y; v[o++] = p.z; } } });
  for (const { kit } of map.details) for (let i = 0; i < kit.idx.length; i += 3) { let o = q++ * 9; for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) v[o++] = kit.pos[kit.idx[i + j]! * 3 + a]!; }
  const B = buildBvh(v, n); return { rays: new Tracer(B.nodes, B.tris, new Uint8Array(n), new Int32Array(n).fill(-2)), face: (tri) => (tri < 0 ? -1 : face[B.order[tri]!]!) };
}

/** Tells whether somebody standing in the town can look at a place on a face with the normal n: asks at places all over the town. A glimpse from one or two of them is only a crack. */
export function onlookers(map: MapData, rays: Tracer): (p: V3, n: V3) => boolean {
  const grid = walkGrid(new CollisionWorld(map.brushes), map.spawns.map((s) => s.pos)).nodes, r = new Rng(3);
  return (p, n) => { const o = add(p, scale(n, 0.6)); let from = 0; for (let j = 0; j < 1500; j++) { const c = grid[r.int(0, grid.length - 1)]!, v = sub(v3(c.i * 16, c.j * 16, c.z + 64), o), l = Math.hypot(v.x, v.y, v.z); if (l < 1600 && dot(v, n) > 1 && rays.trace(o.x, o.y, o.z, v.x / l, v.y / l, v.z / l, l - 1, true) < 0 && ++from > 2) return true; } return false; };
}

/** Places where something solid can be looked through, where a wall is seen from behind, or where a wall that is seen stops nothing. Furniture is left out: its shapes are only roughly those of its solids; so is what lies behind glass. */
export function holesIn(map: MapData, looks: number, seed = 7): { seen: number; holes: Hole[] } {
  const thing = (o: number): string => map.objects[o]?.kind ?? 'ground', walls = new CollisionWorld(map.brushes.filter((b) => !thing(b.owner).startsWith('prop.')).map((b) => ({ ...b }))), { rays, face } = drawn(map), hit = emptyTrace(), grid = walkGrid(new CollisionWorld(map.brushes), map.spawns.map((s) => s.pos)).nodes, r = new Rng(seed), holes: Hole[] = []; let seen = 0;
  /** What is wrong with the view in this direction, and how far away. */
  const look = (e: V3, d: V3): { t: number; what: string } | null => {
    walls.sweep(e, add(e, scale(d, 6000)), 0, 0, 0, C.GLASS, hit); const pane = hit.hit ? hit.fraction * 6000 : Infinity;
    walls.sweep(e, add(e, scale(d, 6000)), 0, 0, 0, MASK.SIGHT, hit); const solid = hit.hit ? hit.fraction * 6000 : Infinity, owner = hit.brush?.owner ?? -1, tri = rays.trace(e.x, e.y, e.z, d.x, d.y, d.z, 9000), far = tri < 0 ? Infinity : rays.t, f = face(tri);
    if (tri < 0 && !hit.hit && d.z > -0.1 || pane < Math.min(far, solid)) return null; seen++; if (tri < 0 && d.z < -0.1) return { t: hit.hit ? solid : 3000, what: VOID }; if (tri >= 0 && rays.back && f >= 0) return { t: far, what: `the back of ${map.faces[f]!.mat} of ${thing(map.faces[f]!.object)}` };
    if (f >= 0 && far < solid - 30) return { t: far, what: `${map.faces[f]!.mat} of ${thing(map.faces[f]!.object)} that stops nothing` };
    // a door stands back in the wall that it closes; towers are round, their solids are not
    const end = hit.hit ? dot(sub(seat(map.recesses, { p: add(e, scale(d, solid)), n: { ...hit.normal }, surface: 0 }, d).p, e), d) : solid; if (far < Math.max(solid, end) + 40 || thing(owner) === 'minaret') return null; const out = walls.exitPoint(add(e, scale(d, solid + 0.1)), d, 400, MASK.SIGHT); return out && out.dist < 40 ? null : { t: solid, what: `through ${thing(owner)}` };
  };
  for (let i = 0; i < looks; i++) {
    const c = grid[r.int(0, grid.length - 1)]!, a = r.range(0, Math.PI * 2), up = r.range(-0.95, 0.97), k = Math.sqrt(1 - up * up), e = v3(c.i * 16 + r.range(-7, 7), c.j * 16 + r.range(-7, 7), c.z + (c.crouch ? 46 : 64)), d = v3(Math.cos(a) * k, Math.sin(a) * k, up), w = look(e, d); if (!w) continue;
    // hairlines between two faces are none: all around it must be open too
    const s = (w.what === VOID ? 0.4 : 1.5) / Math.max(w.t, 30), l = v3(-Math.sin(a), Math.cos(a), 0), z = v3(-Math.cos(a) * up, -Math.sin(a) * up, k); if (![[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([x, y]) => look(e, add(d, add(scale(l, x! * s), scale(z, y! * s)))))) continue;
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

/**
 * Places where the sun gets into the inside of walls and houses. The soft edge of the shadow map looks a little way behind
 * every wall; if it is bright there, the foot of the wall shines.
 */
export function leaksIn(map: MapData, step = 24): { looked: number; leaks: string[] } {
  const { rays } = drawn(map), world = new CollisionWorld(map.brushes), seen = onlookers(map, rays), sun = sunDirection(map.meta.env), lit = (p: V3): boolean => rays.trace(p.x, p.y, p.z, sun.x, sun.y, sun.z, 2e4, true) < 0, found = new Map<string, { n: number; at: string }>(); let looked = 0;
  for (const f of map.faces) {
    if (dot(f.n, sun) < 0.02) continue; const m = f.p.reduce((a, p) => add(a, scale(p, 1 / f.p.length)), v3());
    f.p.forEach((a, i) => {
      const e = sub(f.p[(i + 1) % f.p.length]!, a), L = Math.hypot(e.x, e.y, e.z); if (L < 1) return; const along = scale(e, 1 / L), side = norm(cross(f.n, along)), inn = dot(side, sub(m, a)) < 0 ? scale(side, -1) : side, n = Math.ceil(L / step);
      for (let k = 0; k < n; k++) {
        const at = (d: number, h: number): V3 => add(add(add(a, scale(along, ((k + 0.5) / n) * L)), scale(inn, d)), scale(f.n, h)), p = at(-3, 2), q = at(3, 2), d = sub(q, p); looked++;
        // behind a wall, in the dark: the sun must not be there
        if (!(world.contentsAt(p) & C.SOLID) || !lit(p) || rays.trace(p.x, p.y, p.z, d.x / 6, d.y / 6, d.z / 6, 6, true) < 0 || [1, 3, 8].some((x) => lit(at(x, 0.5))) || !seen(at(1, 0), f.n)) continue;
        const w = `${f.mat} of ${map.objects[f.object]?.kind ?? 'ground'} near ${[p.x, p.y, p.z].map((x) => Math.round(x / 100) * 100).join()}`; const o = found.get(w); if (o) o.n++; else found.set(w, { n: 1, at: [at(0, 0).x, at(0, 0).y, at(0, 0).z].map((x) => x.toFixed(1)).join() });
      }
    });
  }
  return { looked, leaks: [...found].map(([w, { n, at }]) => `${n}x ${w}, first at ${at}`) };
}

/**
 * Lets somebody walk upright through the town, the way a player does, along ways that lead to somewhere: places where they do
 * not get on although nothing is to be seen that stands in the way between knee and chin.
 */
export function stopsIn(map: MapData, walks: number, seed = 5): { walked: number; stops: string[] } {
  const LONG = 12, body = new Rig(map.brushes), world = body.world, nodes = walkGrid(world, map.spawns.map((s) => s.pos)).nodes, r = new Rng(seed), t = emptyTrace(), found = new Map<string, { n: number; at: string }>(); let walked = 0;
  for (let tries = 0; walked < walks && tries < walks * 4; tries++) {
    const a = r.int(0, nodes.length - 1), p = nodes[a]!; if (p.crouch || world.overlaps(v3(p.i * 16, p.j * 16, p.z + 36.2), 16.04, 16.04, 36, MASK.PLAYER)) continue;
    // a goal some way off, and the shortest way there on foot
    const from = new Map([[a, -1]]); let front = [a], end: number[] = []; for (let s = 0; s < LONG && front.length; s++) { const next: number[] = []; for (const q of front) nodes[q]!.link.forEach((m, d) => { if (m >= 0 && nodes[q]!.kind[d] === 0 && !from.has(m)) { from.set(m, q); next.push(m); } }); if (next.length) end = next; front = next; }
    end = end.filter((q) => !nodes[q]!.crouch); if (!end.length) continue; const way: V3[] = []; for (let q = end[r.int(0, end.length - 1)]!; q !== -1; q = from.get(q)!) way.unshift(v3(nodes[q]!.i * 16, nodes[q]!.j * 16, nodes[q]!.z));
    const w = new Rig([], v3(way[0]!.x, way[0]!.y, way[0]!.z + 0.1)), far = (k: number): number => Math.hypot(way[k]!.x - w.s.pos.x, way[k]!.y - w.s.pos.y); w.world = world; walked++; let k = 1, still = 0, tried = 0, aside = 0;
    for (let n = 0; n < 64 * 12 && k < way.length; n++) {
      for (let q = Math.min(way.length - 1, k + 3); q >= k; q--) if (far(q) < 20) { k = q + 1; break; } if (k >= way.length) break;
      // whoever does not get on tries it a little to the left and to the right
      w.yaw = Math.atan2(way[k]!.y - w.s.pos.y, way[k]!.x - w.s.pos.x) * 180 / Math.PI + (aside > 0 ? (tried % 2 ? 60 : -60) : 0); aside--; w.tick(B.FWD); still = w.speed < 20 ? still + 1 : 0; if (still > 20) { if (++tried > 6) break; aside = 14 + tried * 3; still = 0; }
    }
    if (k >= way.length) continue; const at = w.s.pos, l = far(k) || 1, x = (way[k]!.x - at.x) / l, y = (way[k]!.y - at.y) / l;
    if ([0, 25, -25].some((turn) => { const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180); world.sweep(v3(at.x, at.y, at.z + 40), v3(at.x + (x * c - y * s) * 30, at.y + (x * s + y * c) * 30, at.z + 40), 11, 11, 21, MASK.SHOT, t); return t.startSolid || t.fraction < 0.999; })) continue;
    const c = map.callouts.find((o) => at.x > o.x0 && at.x < o.x1 && at.y > o.y0 && at.y < o.y1 && at.z > o.z0 - 40 && at.z < o.z1), place = `${c?.name.en ?? 'somewhere'} near ${[at.x, at.y, at.z].map((q) => Math.round(q / 50) * 50).join()}`, o = found.get(place); if (o) o.n++; else found.set(place, { n: 1, at: [at.x, at.y, at.z].map((q) => q.toFixed(0)).join() });
  }
  return { walked, stops: [...found].map(([place, { n, at }]) => `${n}x ${place}, first at ${at}`) };
}
