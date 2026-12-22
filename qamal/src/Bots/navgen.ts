/**
 * Builds the navigation mesh by walking the player's own collision hull over the map, so an area exists
 * only where a player really fits and a link only where a player can really move.
 */
import { C, MASK } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { emptyTrace, type CollisionWorld } from '../Physics/world.ts';
import type { MapData } from '../Maps/types.ts';
import { LINK, NavMesh, type HoldSpot, type LinkKind, type NavArea } from './navmesh.ts';

const CELL = 16, STEP = 18, JUMP = 64, DROP = 230, HALF = 16, STAND = 72, CROUCH = 54, DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

interface Node { i: number; j: number; z: number; crouch: boolean; link: (number | -1)[]; kind: number[]; area: number }

export interface NavGrid { nodes: Node[]; cell: number }

export function walkGrid(world: CollisionWorld, seeds: V3[]): NavGrid {
  const nodes: Node[] = [], at = new Map<number, number[]>(), t = emptyTrace();
  const key = (i: number, j: number): number => (i + 4096) * 8192 + (j + 4096);
  const sweep = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, h: number): boolean => {
    world.sweep(v3(ax, ay, az + h / 2), v3(bx, by, bz + h / 2), HALF - 0.05, HALF - 0.05, h / 2, MASK.PLAYER, t);
    return !t.startSolid;
  };
  const fits = (x: number, y: number, z: number, h: number): boolean => !world.overlaps(v3(x, y, z + h / 2), HALF - 0.05, HALF - 0.05, h / 2 - 0.02, MASK.PLAYER);
  const add = (i: number, j: number, z: number): number => {
    const k = key(i, j), l = at.get(k);
    if (l) for (const n of l) if (Math.abs(nodes[n]!.z - z) < 8) return n;
    const x = i * CELL, y = j * CELL, stand = fits(x, y, z + 0.1, STAND);
    if (!stand && !fits(x, y, z + 0.1, CROUCH)) return -1;
    nodes.push({ i, j, z, crouch: !stand, link: [-1, -1, -1, -1], kind: [0, 0, 0, 0], area: -1 });
    if (l) l.push(nodes.length - 1); else at.set(k, [nodes.length - 1]);
    return nodes.length - 1;
  };
  for (const s of seeds) {
    const i = Math.round(s.x / CELL), j = Math.round(s.y / CELL), x = i * CELL, y = j * CELL;
    if (sweep(x, y, s.z + 24, x, y, s.z - 64, STAND) && t.hit) add(i, j, t.end.z - STAND / 2);
  }
  for (let q = 0; q < nodes.length; q++) {
    const n = nodes[q]!, x = n.i * CELL, y = n.j * CELL, h = n.crouch ? CROUCH : STAND;
    for (let d = 0; d < 4; d++) {
      const [dx, dy] = DIRS[d]!, i = n.i + dx, j = n.j + dy, nx = i * CELL, ny = j * CELL;
      let to = -1, kind: LinkKind = LINK.WALK;
      for (const hh of h === STAND ? [STAND, CROUCH] : [CROUCH]) {
        // walk: up a step, across, down
        if (!sweep(x, y, n.z + 0.1, x, y, n.z + STEP, hh)) continue;
        const uz = t.end.z - hh / 2;
        if (!sweep(x, y, uz, nx, ny, uz, hh) || t.fraction < 0.999) continue;
        if (!sweep(nx, ny, uz, nx, ny, n.z - DROP, hh) || !t.hit || t.normal.z < 0.7) continue;
        const z = t.end.z - hh / 2;
        to = add(i, j, z); kind = n.z - z > STEP + 6 ? LINK.DROP : LINK.WALK;
        if (to >= 0) break;
      }
      if (to < 0) {
        // crouch-jump onto something up to 64 HU high
        if (sweep(x, y, n.z + 0.1, x, y, n.z + JUMP + 2, CROUCH) && t.fraction > 0.98) {
          const uz = n.z + JUMP + 1;
          if (sweep(x, y, uz, nx, ny, uz, CROUCH) && t.fraction > 0.999 && sweep(nx, ny, uz, nx, ny, n.z + STEP - 1, CROUCH) && t.hit && t.normal.z > 0.7) {
            const z = t.end.z - CROUCH / 2;
            if (z > n.z + STEP) { to = add(i, j, z); kind = LINK.JUMP; }
          }
        }
      }
      if (to >= 0 && to !== q) { n.link[d] = to; n.kind[d] = kind; }
    }
  }
  return { nodes, cell: CELL };
}

/** Groups grid nodes into large flat rectangles and joins them with portals. */
export function gridToMesh(grid: NavGrid): NavArea[] {
  const { nodes } = grid, areas: NavArea[] = [], MAX = 22;
  const walk = (n: number, d: number): number => (nodes[n]!.kind[d] === LINK.WALK ? nodes[n]!.link[d]! : -1);
  const mutual = (n: number, d: number): number => { const m = walk(n, d); return m >= 0 && nodes[m]!.area < 0 && walk(m, (d + 2) % 4) === n && nodes[m]!.crouch === nodes[n]!.crouch ? m : -1; };
  const order = nodes.map((_, i) => i).sort((a, b) => nodes[a]!.j - nodes[b]!.j || nodes[a]!.i - nodes[b]!.i);
  for (const s of order) {
    if (nodes[s]!.area >= 0) continue;
    const zs = nodes[s]!.z, r = mutual(s, 0), u = mutual(s, 1), sx = r >= 0 ? nodes[r]!.z - zs : 0, sy = u >= 0 ? nodes[u]!.z - zs : 0;
    let rows: number[][] = [[s]], W = 1;
    const ok = (n: number, a: number, b: number): boolean => Math.abs(nodes[n]!.z - (zs + sx * a + sy * b)) < 2.5;
    while (W < MAX) { const m = mutual(rows[0]![W - 1]!, 0); if (m < 0 || !ok(m, W, 0)) break; rows[0]!.push(m); W++; }
    while (rows.length < MAX) {
      const last = rows[rows.length - 1]!, row: number[] = [];
      for (let a = 0; a < last.length; a++) { const m = mutual(last[a]!, 1); if (m < 0 || !ok(m, a, rows.length) || (a > 0 && mutual(row[a - 1]!, 0) !== m)) break; row.push(m); }
      if (row.length < last.length) {
        // shrink only when it pays off
        const keep = last.length * rows.length, alt = row.length * (rows.length + 1);
        if (row.length >= 3 && alt > keep * 1.15 && row.length >= last.length * 0.6) { rows = rows.map((q) => q.slice(0, row.length)); rows.push(row); continue; }
        break;
      }
      rows.push(row);
    }
    const id = areas.length, n0 = nodes[rows[0]![0]!]!, w = rows[0]!.length, h = rows.length, e = CELL / 2;
    const zc = (a: number, b: number): number => nodes[rows[b]![a]!]!.z;
    const gx = w > 1 ? (zc(w - 1, 0) - zc(0, 0)) / (w - 1) / 2 : 0, gy = h > 1 ? (zc(0, h - 1) - zc(0, 0)) / (h - 1) / 2 : 0;
    areas.push({
      id, x0: n0.i * CELL - e, y0: n0.j * CELL - e, x1: (n0.i + w - 1) * CELL + e, y1: (n0.j + h - 1) * CELL + e,
      z: [zc(0, 0) - gx - gy, zc(w - 1, 0) + gx - gy, zc(w - 1, h - 1) + gx + gy, zc(0, h - 1) - gx + gy], crouch: nodes[rows[0]![0]!]!.crouch, links: [],
    });
    for (const q of rows) for (const n of q) nodes[n]!.area = id;
  }
  // portals: contiguous runs of node links between the same two areas in the same direction
  const runs = new Map<string, { cells: number[]; from: number; to: number; kind: LinkKind; d: number; line: number }>();
  for (const n of nodes) for (let d = 0; d < 4; d++) {
    const m = n.link[d]!;
    if (m < 0 || nodes[m]!.area === n.area) continue;
    const line = d % 2 === 0 ? n.i : n.j, along = d % 2 === 0 ? n.j : n.i, k = `${n.area}|${nodes[m]!.area}|${n.kind[d]}|${d}|${line}`;
    const r = runs.get(k);
    if (r) r.cells.push(along); else runs.set(k, { cells: [along], from: n.area, to: nodes[m]!.area, kind: n.kind[d]! as LinkKind, d, line });
  }
  for (const r of runs.values()) {
    r.cells.sort((a, b) => a - b);
    let s = 0;
    for (let i = 1; i <= r.cells.length; i++) {
      if (i < r.cells.length && r.cells[i] === r.cells[i - 1]! + 1) continue;
      const a = r.cells[s]! * CELL, b = r.cells[i - 1]! * CELL, off = (r.line + (r.d < 2 ? 0.5 : -0.5)) * CELL;
      areas[r.from]!.links.push(r.d % 2 === 0 ? { to: r.to, kind: r.kind, ax: off, ay: a, bx: off, by: b } : { to: r.to, kind: r.kind, ax: a, ay: off, bx: b, by: off });
      s = i;
    }
  }
  return areas;
}

/** Joins both ends of every ladder. */
function ladders(world: CollisionWorld, mesh: NavMesh): void {
  for (const b of world.brushes) {
    if (!(b.contents & C.LADDER)) continue;
    const x = (b.mins.x + b.maxs.x) / 2, y = (b.mins.y + b.maxs.y) / 2;
    const lo = mesh.find(v3(x, y, b.mins.z), 90), hi = mesh.find(v3(x, y, b.maxs.z), 110);
    if (!lo || !hi || lo === hi) continue;
    lo.links.push({ to: hi.id, kind: LINK.LADDER, ax: x, ay: y, bx: x, by: y }); hi.links.push({ to: lo.id, kind: LINK.LADDER, ax: x, ay: y, bx: x, by: y });
  }
}

/** Places worth defending from: near cover, with a view of the ways into a zone. */
function holdSpots(world: CollisionWorld, mesh: NavMesh, map: MapData): HoldSpot[] {
  const out: HoldSpot[] = [];
  const att = map.spawns.find((s) => s.team === 1), def = map.spawns.find((s) => s.team === 2);
  if (!att || !def) return out;
  const dAtt = mesh.distances(att.pos);
  const zones = map.sites.map((s) => ({ name: s.id as string, x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2, z: s.z0, r: 620 }));
  // the middle of the map: area with equal distance to both spawns, closest to the straight line
  const dDef = mesh.distances(def.pos);
  let mid: V3 | null = null, best = Infinity;
  for (const a of mesh.areas) { const da = dAtt[a.id]!, dd = dDef[a.id]!; if (!Number.isFinite(da + dd)) continue; const s = Math.abs(da - dd) + (da + dd) * 0.5; if (s < best) { best = s; mid = mesh.center(a); } }
  if (mid) zones.push({ name: 'M', x: mid.x, y: mid.y, z: mid.z, r: 560 });
  const eye = 62;
  for (const zn of zones) {
    const dz = mesh.distances(v3(zn.x, zn.y, zn.z));
    // ways in: areas 450..1100 HU away that attackers pass on their way
    const gates = mesh.areas.filter((a) => dz[a.id]! > 380 && dz[a.id]! < 1150 && dAtt[a.id]! + dz[a.id]! < dAtt[mesh.find(v3(zn.x, zn.y, zn.z), 300)?.id ?? 0]! * 1.45).map((a) => mesh.center(a));
    const cand: (HoldSpot & { score: number })[] = [];
    for (const a of mesh.areas) {
      if (dz[a.id]! > zn.r) continue;
      for (let x = a.x0 + 12; x < a.x1; x += 40) for (let y = a.y0 + 12; y < a.y1; y += 40) {
        const z = mesh.height(a, x, y), e = v3(x, y, z + eye);
        let cover = 0, sx = 0, sy = 0, range = 0, seen = 0;
        for (let k = 0; k < 12; k++) { const q = (k / 12) * Math.PI * 2; if (!world.visible(v3(x, y, z + 40), v3(x + Math.cos(q) * 64, y + Math.sin(q) * 64, z + 40), MASK.SIGHT)) cover++; }
        for (const g of gates) {
          const p = v3(g.x, g.y, g.z + eye), d = Math.hypot(g.x - x, g.y - y);
          if (d < 200 || !world.visible(e, p, MASK.SIGHT)) continue;
          const w = 1 / (60 + Math.abs(d - 700) * 0.2); sx += ((g.x - x) / d) * w; sy += ((g.y - y) / d) * w; seen++; range = Math.max(range, d);
        }
        if (seen === 0 || cover < 2 || cover > 9) continue;
        const focus = Math.hypot(sx, sy);
        cand.push({ x, y, z, yaw: (Math.atan2(sy, sx) * 180) / Math.PI, zone: zn.name, cover: cover / 12, range, score: cover * 0.16 + Math.min(seen, 8) * 0.12 + focus * 14 - dz[a.id]! * 0.0006 });
      }
    }
    cand.sort((p, q) => q.score - p.score);
    const pick: HoldSpot[] = [];
    for (const c of cand) { if (pick.every((p) => Math.hypot(p.x - c.x, p.y - c.y) > 110 || Math.abs(p.z - c.z) > 60)) { const { score: _s, ...s } = c; pick.push(s); } if (pick.length >= 14) break; }
    out.push(...pick);
  }
  return out;
}

export function generateNav(world: CollisionWorld, map: MapData): NavMesh {
  const areas = gridToMesh(walkGrid(world, map.spawns.map((s) => s.pos)));
  const mesh = new NavMesh(areas);
  ladders(world, mesh);
  mesh.spots.push(...holdSpots(world, mesh, map));
  return mesh;
}
