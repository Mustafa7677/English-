/** Navigation mesh: walkable rectangles joined by portals. Produced by navgen.ts, used by bots, spawns and the radar. */
import type { V3 } from '../Physics/vec.ts';
import { v3 } from '../Physics/vec.ts';

export const LINK = { WALK: 0, JUMP: 1, DROP: 2, LADDER: 3 } as const;
export type LinkKind = 0 | 1 | 2 | 3;

export interface NavLink { to: number; kind: LinkKind; /** Portal ends on the shared border. */ ax: number; ay: number; bx: number; by: number }
export interface NavArea {
  id: number; x0: number; y0: number; x1: number; y1: number;
  /** Floor height at the four corners: x0y0, x1y0, x1y1, x0y1. */
  z: [number, number, number, number];
  crouch: boolean; links: NavLink[];
}
export interface HoldSpot { x: number; y: number; z: number; yaw: number; zone: string; /** 0 open .. 1 well covered. */ cover: number; /** Longest useful line of sight, HU. */ range: number }

/** Throws that have been tried out beforehand, for each way of the attackers and for each place to hold; see throws.ts. */
export interface Drills { ways: Record<string, number[][]>; places: Record<string, number[][]> }
export interface NavFile { version: number; areas: (number | number[][])[][]; spots: (number | string)[][]; drills?: Drills }
export interface PathStep { x: number; y: number; z: number; kind: LinkKind; area: number }

export class NavMesh {
  readonly areas: NavArea[];
  readonly spots: HoldSpot[];
  drills: Drills | null = null;
  private grid = new Map<number, number[]>();
  private g: Float64Array; private f: Float64Array; private from: Int32Array; private via: Int32Array; private stamp: Int32Array; private closed: Int32Array;
  private epoch = 0;

  constructor(areas: NavArea[], spots: HoldSpot[] = []) {
    this.areas = areas; this.spots = spots;
    const n = areas.length;
    this.g = new Float64Array(n); this.f = new Float64Array(n); this.from = new Int32Array(n); this.via = new Int32Array(n); this.stamp = new Int32Array(n); this.closed = new Int32Array(n);
    for (const a of areas) {
      for (let i = Math.floor(a.x0 / 256); i <= Math.floor(a.x1 / 256); i++) for (let j = Math.floor(a.y0 / 256); j <= Math.floor(a.y1 / 256); j++) {
        const k = i * 4096 + j, l = this.grid.get(k);
        if (l) l.push(a.id); else this.grid.set(k, [a.id]);
      }
    }
  }

  static fromFile(d: NavFile): NavMesh {
    const areas = d.areas.map((r, id): NavArea => {
      const [x0, y0, x1, y1, z0, z1, z2, z3, c, links] = r as [number, number, number, number, number, number, number, number, number, number[][]];
      return { id, x0, y0, x1, y1, z: [z0, z1, z2, z3], crouch: !!c, links: links.map((l) => ({ to: l[0]!, kind: l[1]! as LinkKind, ax: l[2]!, ay: l[3]!, bx: l[4]!, by: l[5]! })) };
    });
    const n = new NavMesh(areas, d.spots.map((s) => ({ x: +s[0]!, y: +s[1]!, z: +s[2]!, yaw: +s[3]!, zone: String(s[4]), cover: +s[5]!, range: +s[6]! }))); n.drills = d.drills ?? null; return n;
  }
  toFile(): NavFile {
    const r = Math.round, h = (x: number): number => Math.round(x * 10) / 10;
    return {
      version: 1,
      areas: this.areas.map((a) => [a.x0, a.y0, a.x1, a.y1, ...a.z.map(h), a.crouch ? 1 : 0, a.links.map((l) => [l.to, l.kind, l.ax, l.ay, l.bx, l.by])]),
      spots: this.spots.map((s) => [r(s.x), r(s.y), h(s.z), r(s.yaw), s.zone, h(s.cover), r(s.range)]), ...(this.drills ? { drills: this.drills } : {}),
    };
  }

  height(a: NavArea, x: number, y: number): number {
    const u = Math.min(1, Math.max(0, (x - a.x0) / (a.x1 - a.x0))), v = Math.min(1, Math.max(0, (y - a.y0) / (a.y1 - a.y0)));
    return (a.z[0] * (1 - u) + a.z[1] * u) * (1 - v) + (a.z[3] * (1 - u) + a.z[2] * u) * v;
  }
  center(a: NavArea): V3 { const x = (a.x0 + a.x1) / 2, y = (a.y0 + a.y1) / 2; return v3(x, y, this.height(a, x, y)); }

  private lots = new Map<boolean, { of: NavArea[]; sum: number[] }>();
  /** Any place at all, or (`roomy`) any with room to stand and to look around; `k` from 0 to 1 says which. Large areas are met more often than small ones. */
  anywhere(k: number, roomy = false): V3 {
    let l = this.lots.get(roomy); if (!l) { const of = this.areas.filter((a) => !roomy || (!a.crouch && a.x1 - a.x0 >= 64 && a.y1 - a.y0 >= 64)); let sum = 0; this.lots.set(roomy, (l = { of, sum: of.map((a) => (sum += (a.x1 - a.x0) * (a.y1 - a.y0))) })); }
    const want = k * (l.sum[l.sum.length - 1] ?? 0); let lo = 0, hi = l.of.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (l.sum[m]! > want) hi = m; else lo = m + 1; } return this.center(l.of[lo] ?? this.areas[0]!);
  }

  /** Area under (or nearest to) a feet position. */
  find(p: V3, reach = 160): NavArea | null {
    let best: NavArea | null = null, bd = Infinity;
    const r = Math.max(1, Math.ceil(reach / 256)), ci = Math.floor(p.x / 256), cj = Math.floor(p.y / 256);
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      for (const id of this.grid.get(i * 4096 + j) ?? []) {
        const a = this.areas[id]!;
        const dx = Math.max(a.x0 - p.x, 0, p.x - a.x1), dy = Math.max(a.y0 - p.y, 0, p.y - a.y1), dz = p.z - this.height(a, p.x, p.y);
        // being above an area is normal while jumping, being below one is not
        const d = Math.hypot(dx, dy) + (dz > 0 ? dz * 0.35 : -dz * 1.6);
        if (d < bd) { bd = d; best = a; }
      }
    }
    return bd <= reach ? best : null;
  }

  /**
   * A* over areas followed by corner cutting through the portals. `danger` adds a per-area cost so bots
   * can avoid smoke, fire and places where team-mates died; `taste` (1 or more) makes the ways through an area
   * seem longer than they are, so that not everybody takes the shortest one.
   */
  path(from: V3, to: V3, o: { danger?: (area: number) => number; taste?: (a: NavArea) => number; jump?: boolean } = {}): PathStep[] | null {
    const A = this.find(from, 320), B = this.find(to, 320);
    if (!A || !B) return null;
    if (A === B) return [{ x: to.x, y: to.y, z: this.height(B, to.x, to.y), kind: LINK.WALK, area: B.id }];
    const e = ++this.epoch, heap: number[] = [];
    const { g, f, from: par, via, stamp, closed } = this;
    const push = (id: number): void => { heap.push(id); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]!]! <= f[heap[i]!]!) break; const t = heap[p]!; heap[p] = heap[i]!; heap[i] = t; i = p; } };
    const pop = (): number => {
      const top = heap[0]!, last = heap.pop()!;
      if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && f[heap[l]!]! < f[heap[m]!]!) m = l; if (r < heap.length && f[heap[r]!]! < f[heap[m]!]!) m = r; if (m === i) break; const t = heap[m]!; heap[m] = heap[i]!; heap[i] = t; i = m; } }
      return top;
    };
    const px = new Map<number, V3>();
    px.set(A.id, from); g[A.id] = 0; f[A.id] = 0; stamp[A.id] = e; par[A.id] = -1; push(A.id);
    while (heap.length) {
      const id = pop();
      if (closed[id] === e) continue;
      closed[id] = e;
      if (id === B.id) break;
      const a = this.areas[id]!, p = px.get(id)!;
      for (let i = 0; i < a.links.length; i++) {
        const l = a.links[i]!;
        if (closed[l.to] === e || (l.kind === LINK.JUMP && o.jump === false)) continue;
        // enter the next area at the closest point of the portal
        const dx = l.bx - l.ax, dy = l.by - l.ay, L = dx * dx + dy * dy, t = L > 0 ? Math.min(1, Math.max(0, ((p.x - l.ax) * dx + (p.y - l.ay) * dy) / L)) : 0;
        const t2 = L > 0 ? Math.min(1, Math.max(0, ((to.x - l.ax) * dx + (to.y - l.ay) * dy) / L)) : 0, tt = (t + t2) / 2;
        const qx = l.ax + dx * tt, qy = l.ay + dy * tt, b = this.areas[l.to]!, qz = this.height(b, qx, qy);
        let c = Math.hypot(qx - p.x, qy - p.y, qz - p.z);
        if (l.kind === LINK.JUMP) c += 110; else if (l.kind === LINK.DROP) c += 60 + Math.max(0, p.z - qz - 120) * 2; else if (l.kind === LINK.LADDER) c += 160;
        if (b.crouch) c *= 2.4;
        if (o.taste) c *= o.taste(b); if (o.danger) c += o.danger(l.to);
        const ng = g[id]! + c;
        if (stamp[l.to] !== e || ng < g[l.to]!) {
          stamp[l.to] = e; g[l.to] = ng; f[l.to] = ng + Math.hypot(to.x - qx, to.y - qy, to.z - qz); par[l.to] = id; via[l.to] = i; px.set(l.to, v3(qx, qy, qz)); push(l.to);
        }
      }
    }
    if (closed[B.id] !== e) return null;
    const chain: number[] = [];
    for (let id = B.id; id !== -1; id = par[id]!) chain.push(id);
    chain.reverse();
    return this.funnel(from, to, chain);
  }

  /** Pulls the string tight through a chain of portals. */
  private funnel(from: V3, to: V3, chain: number[]): PathStep[] {
    const out: PathStep[] = [];
    interface Gate { lx: number; ly: number; rx: number; ry: number; kind: LinkKind; area: number; z: number }
    // borders lie half a cell beyond the places that were tried out, so every turn is taken on both sides of a border and not on it
    const put = (a: NavArea, x: number, y: number, kind: LinkKind): void => { const px = Math.min(a.x1 - 8, Math.max(a.x0 + 8, x)), py = Math.min(a.y1 - 8, Math.max(a.y0 + 8, y)), o = out[out.length - 1]; if (!o || kind !== LINK.WALK || Math.hypot(o.x - px, o.y - py) > 1) out.push({ x: px, y: py, z: this.height(a, px, py), kind, area: a.id }); };
    const gates: Gate[] = [];
    for (let i = 1; i < chain.length; i++) {
      const l = this.areas[chain[i - 1]!]!.links[this.via[chain[i]!]!]!, a = this.areas[chain[i - 1]!]!, b = this.areas[chain[i]!]!;
      const cx = (a.x0 + a.x1) / 2, cy = (a.y0 + a.y1) / 2, mx = (l.ax + l.bx) / 2, my = (l.ay + l.by) / 2;
      const left = (mx - cx) * (l.ay - my) - (my - cy) * (l.ax - mx) >= 0;
      const g: Gate = left ? { lx: l.ax, ly: l.ay, rx: l.bx, ry: l.by, kind: l.kind, area: b.id, z: 0 } : { lx: l.bx, ly: l.by, rx: l.ax, ry: l.ay, kind: l.kind, area: b.id, z: 0 };
      g.z = this.height(b, mx, my);
      gates.push(g);
    }
    gates.push({ lx: to.x, ly: to.y, rx: to.x, ry: to.y, kind: LINK.WALK, area: chain[chain.length - 1]!, z: to.z });
    let ax = from.x, ay = from.y, i = 0;
    const side = (px: number, py: number, qx: number, qy: number): number => (px - ax) * (qy - ay) - (py - ay) * (qx - ax);
    while (i < gates.length) {
      let li = i, ri = i, lx = gates[i]!.lx, ly = gates[i]!.ly, rx = gates[i]!.rx, ry = gates[i]!.ry, turn = -1, tx = 0, ty = 0;
      let j = i;
      for (; j < gates.length; j++) {
        const g = gates[j]!;
        // a jump, drop or ladder must be approached exactly, so the string is pinned there
        if (g.kind !== LINK.WALK) {
          const mx = (g.lx + g.rx) / 2, my = (g.ly + g.ry) / 2;
          if (side(rx, ry, mx, my) >= 0 && side(lx, ly, mx, my) <= 0) { turn = j; tx = mx; ty = my; } else if (side(lx, ly, mx, my) > 0) { turn = li; tx = lx; ty = ly; } else { turn = ri; tx = rx; ty = ry; }
          break;
        }
        if (side(rx, ry, g.rx, g.ry) >= 0) { if (side(lx, ly, g.rx, g.ry) <= 0) { rx = g.rx; ry = g.ry; ri = j; } else { turn = li; tx = lx; ty = ly; break; } }
        if (side(lx, ly, g.lx, g.ly) <= 0) { if (side(rx, ry, g.lx, g.ly) >= 0) { lx = g.lx; ly = g.ly; li = j; } else { turn = ri; tx = rx; ty = ry; break; } }
      }
      if (turn < 0) break;
      const g = gates[turn]!;
      put(this.areas[chain[turn]!]!, tx, ty, LINK.WALK); put(this.areas[g.area]!, tx, ty, g.kind);
      ax = tx; ay = ty; i = turn + 1;
    }
    out.push({ x: to.x, y: to.y, z: this.height(this.areas[chain[chain.length - 1]!]!, to.x, to.y), kind: LINK.WALK, area: chain[chain.length - 1]! });
    return out;
  }

  /** Walking distance to every area from a point, HU. Unreachable areas are Infinity. */
  distances(from: V3): Float64Array {
    const d = new Float64Array(this.areas.length).fill(Infinity), A = this.find(from, 400);
    if (!A) return d;
    const q: [number, number][] = [[0, A.id]]; d[A.id] = 0;
    while (q.length) {
      let m = 0; for (let i = 1; i < q.length; i++) if (q[i]![0] < q[m]![0]) m = i;
      const [c, id] = q.splice(m, 1)[0]!;
      if (c > d[id]!) continue;
      const p = id === A.id ? from : this.center(this.areas[id]!); // the first leg begins where one stands, not in the middle of a large area
      for (const l of this.areas[id]!.links) { const n = this.center(this.areas[l.to]!), nd = c + Math.hypot(n.x - p.x, n.y - p.y, n.z - p.z) + (l.kind ? 80 : 0); if (nd < d[l.to]!) { d[l.to] = nd; q.push([nd, l.to]); } }
    }
    return d;
  }
}
