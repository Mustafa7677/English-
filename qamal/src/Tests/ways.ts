/** The ways through a town as somebody runs them who knows it: on the ground, from corner to corner, and how wide they are. */
import { generateNav } from '../Bots/navgen.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { Arena } from '../Game/arena.ts';
import type { MapData, TeamId } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';

interface Box { x0: number; y0: number; x1: number; y1: number; z0: number; z1: number }
const inside = (p: V3, c: Box): boolean => p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1 && p.z >= c.z0 - 1 && p.z < c.z1;
const far = (a: V3, b: V3): number => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

export class Ways {
  readonly map: MapData; readonly world: CollisionWorld; readonly nav: NavMesh;
  /** The ground on which somebody comes who only walks: no crate, no cart. */
  readonly floor = new Set<number>();
  private cells = new Map<string, V3>();

  constructor(map: MapData, nav?: NavMesh) {
    this.map = map; this.world = new Arena(map).world; this.nav = nav ?? generateNav(this.world, map);
    const first = this.nav.find(map.spawns.find((s) => s.team === 2)!.pos, 200)!;
    for (const l = [first.id]; l.length; ) { const id = l.pop()!; if (this.floor.has(id)) continue; this.floor.add(id); for (const q of this.nav.areas[id]!.links) if (q.kind === 0) l.push(q.to); }
    for (const id of this.floor) { const a = this.nav.areas[id]!; for (let x = Math.ceil(a.x0 / 16) * 16; x <= a.x1; x += 16) for (let y = Math.ceil(a.y0 / 16) * 16; y <= a.y1; y += 16) this.cells.set(`${x},${y},${Math.round(a.z[0] / 90)}`, v3(x, y, this.height(id, x, y))); }
  }

  /** The place on the ground that is nearest to a point, of those that a zone holds. */
  stand(p: V3, c?: Box): V3 | undefined {
    return [...this.floor].map((id) => { const a = this.nav.areas[id]!, x = Math.min(a.x1 - 1, Math.max(a.x0 + 1, p.x)), y = Math.min(a.y1 - 1, Math.max(a.y0 + 1, p.y)); return v3(x, y, this.height(id, x, y)); }).filter((q) => !c || inside(q, c)).sort((q, r) => Math.hypot(q.x - p.x, q.y - p.y, (q.z - p.z) * 2) - Math.hypot(r.x - p.x, r.y - p.y, (r.z - p.z) * 2))[0];
  }
  /** Middle of the start places of a side. */
  home(team: TeamId): V3 { const l = this.map.spawns.filter((s) => s.team === team).map((s) => s.pos), n = l.length; return v3(l.reduce((k, p) => k + p.x, 0) / n, l.reduce((k, p) => k + p.y, 0) / n, l.reduce((k, p) => k + p.z, 0) / n); }
  site(id: string): V3 { const s = this.map.sites.find((q) => q.id === id)!; return this.stand(v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0))!; }
  zone(kk: string): Box { const c = this.map.callouts.find((q) => q.name.kk === kk); if (!c) throw new Error(`no place is called ${kk}`); return c; }
  /** The middle of a place that has a name. */
  called(kk: string): V3 { const c = this.zone(kk), p = this.stand(v3((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, c.z0 < -1e3 ? 0 : c.z0), c); if (!p) throw new Error(`nobody can enter ${kk}`); return p; }

  /** The way from one place to another, from corner to corner; some places may be left out. */
  line(a: V3, b: V3, closed: readonly string[] = []): V3[] | null {
    const shut = closed.map((kk) => this.zone(kk)), way = this.nav.path(a, b, { jump: false, danger: (id: number) => (shut.some((c) => inside(this.nav.center(this.nav.areas[id]!), c)) ? 1e5 : 0) }); if (!way) return null;
    let l: V3[] = [a, ...way.map((q) => v3(q.x, q.y, q.z))];
    for (let r = 0; r < 3; r++) { const fine = parted(l); l = [fine[0]!]; for (let i = 0; i < fine.length - 1; ) { let j = Math.min(fine.length - 1, i + 90); while (j > i + 1 && !this.straight(fine[i]!, fine[j]!)) j--; l.push(fine[j]!); i = j; } }
    return l;
  }
  /** Its length. */
  length(a: V3, b: V3, closed: readonly string[] = []): number { return this.line(a, b, closed)?.reduce((n, p, i, l) => n + (i ? far(l[i - 1]!, p) : 0), 0) ?? Infinity; }

  /** The names of places that somebody of this width does not reach from the home of the defenders. */
  shut(width: number): string[] {
    const free = new Map<string, boolean>(), seen = new Set<string>(), at = new Map<string, string[]>(); for (const k of this.cells.keys()) { const xy = k.slice(0, k.lastIndexOf(',')); at.set(xy, [...(at.get(xy) ?? []), k]); }
    const ok = (k: string): boolean => { let f = free.get(k); if (f === undefined) { const p = this.cells.get(k)!; f = !this.world.overlaps(v3(p.x, p.y, p.z + 46), width / 2, width / 2, 24, MASK.PLAYER); free.set(k, f); } return f; }, from = this.home(2), l = [[...this.cells].filter(([k]) => ok(k)).sort((p, q) => far(p[1], from) - far(q[1], from))[0]![0]];
    while (l.length) { const k = l.pop()!; if (seen.has(k)) continue; seen.add(k); const p = this.cells.get(k)!; for (const [dx, dy] of [[16, 0], [-16, 0], [0, 16], [0, -16]] as const) for (const q of at.get(`${p.x + dx},${p.y + dy}`) ?? []) if (!seen.has(q) && Math.abs(this.cells.get(q)!.z - p.z) < 20 && ok(q)) l.push(q); }
    const come = [...seen].map((k) => this.cells.get(k)!); return this.map.callouts.filter((c) => !come.some((p) => inside(p, c))).map((c) => c.name.en);
  }

  /** The longest view from ground to ground, eye to eye. */
  view(): { length: number; from: V3; to: V3 } {
    const eyes = [...this.floor].map((id) => { const p = this.nav.center(this.nav.areas[id]!); return v3(p.x, p.y, p.z + 62); }), best = { length: 0, from: v3(), to: v3() };
    for (let i = 0; i < eyes.length; i++) for (let j = 0; j < i; j++) { const d = far(eyes[i]!, eyes[j]!); if (d > best.length && this.world.visible(eyes[i]!, eyes[j]!)) { best.length = d; best.from = eyes[i]!; best.to = eyes[j]!; } } return best;
  }

  private height(id: number, x: number, y: number): number { const a = this.nav.areas[id]!, u = (x - a.x0) / (a.x1 - a.x0), v = (y - a.y0) / (a.y1 - a.y0); return (a.z[0] * (1 - u) + a.z[1] * u) * (1 - v) + (a.z[3] * (1 - u) + a.z[2] * u) * v; }
  /** Can one run from here to there without a turn? */
  private straight(a: V3, b: V3): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6); let z = a.z;
    for (let i = 0; i <= n; i++) { const x = a.x + ((b.x - a.x) * i) / Math.max(1, n), y = a.y + ((b.y - a.y) * i) / Math.max(1, n); let h = NaN; for (const id of this.floor) { const q = this.nav.areas[id]!; if (x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1) continue; const g = this.height(id, x, y); if (Math.abs(g - z) < 20) { h = g; break; } } if (Number.isNaN(h)) return false; z = h; }
    return Math.abs(z - b.z) < 24;
  }
}
/** The same way with a point at least every 24 HU. */
function parted(l: readonly V3[]): V3[] { const o: V3[] = []; for (let i = 1; i < l.length; i++) { const p = l[i - 1]!, q = l[i]!, n = Math.max(1, Math.ceil(far(p, q) / 24)); for (let k = 0; k < n; k++) o.push(v3(p.x + ((q.x - p.x) * k) / n, p.y + ((q.y - p.y) * k) / n, p.z + ((q.z - p.z) * k) / n)); } o.push(l[l.length - 1]!); return o; }
