/**
 * What is always the same in a town for those who play with the bomb: where one can hold out, the different ways to each site,
 * where a group waits before it goes in, and where smoke keeps the others out. It is looked through once.
 */
import type { MapData, Site } from '../Maps/types.ts';
import { TEAM } from '../Maps/types.ts';
import { C } from '../Physics/surfaces.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import { LINK, type HoldSpot, type NavMesh, type PathStep } from './navmesh.ts';
import { quartersOf } from './quarters.ts';

export type SiteId = Site['id'];
export const SITE_IDS: readonly SiteId[] = ['A', 'B'];
export const otherSite = (id: SiteId): SiteId => (id === 'A' ? 'B' : 'A');
export interface Post { spot: HoldSpot; p: V3; /** Way to it from each site and from the home of each side. */ a: number; b: number; att: number; def: number; /** By how many of their ways the attackers can have come into view before a defender gets there, and how many ways one sees from it. */ risk: number; sees: number }
/** One of the ways to a site. */
export interface Lane {
  /** Points on it, close together, and how far along each of them is. */ way: V3[]; at: number[]; len: number;
  /** Where somebody who comes this way is seen from the site first, and how far along that is. */ gate: V3; gateAt: number; /** Where a group waits before that, the first place nearest to the site. */ camps: V3[]; /** Where it stays at first, about halfway and out of sight of those who hold the town. */ rests: V3[];
}
export interface Ground {
  posts: Post[]; /** Where a bomb is planted: nobody climbs anything for that. */ places: Record<SiteId, V3[]>; /** Where each side comes from. */ home: { att: V3; def: V3 }; /** From the home of the attackers to each site. */ far: Record<SiteId, number>;
  /** Where defenders are needed, the most urgent place first; null when both sites are alike. */ need: (SiteId | 'M')[] | null;
  /** The ways of the attackers, the shortest first, and those of the defenders. */ lanes: Record<SiteId, Lane[]>; guards: Record<SiteId, Lane[]>;
  /** Where smoke hides those on a site from the defenders who come. */ veils: Record<SiteId, V3[]>; /** Posts near a site on the side of the defenders, from which it is held. */ stands: Record<SiteId, Post[]>;
}
const KNOWN = new WeakMap<NavMesh, Ground>();
/** The areas that one gets to from a place without climbing onto anything. */
function afoot(n: NavMesh, from: V3): Set<number> { const a = n.find(from), seen = new Set(a ? [a.id] : []), next = [...seen]; for (let i; (i = next.pop()) !== undefined;) for (const l of n.areas[i]!.links) if (l.kind !== LINK.JUMP && !seen.has(l.to)) { seen.add(l.to); next.push(l.to); } return seen; }
/** Eyes above the feet of somebody who stands. */
const EYE = 60, eye = (p: V3): V3 => v3(p.x, p.y, p.z + EYE), flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);
/** Distance between two points of a way, HU. */
const STEP = 60;
/** Another way counts as one when it is at most so much longer than the shortest, and for so long goes elsewhere, at least so far from it. */
const LONGER = 1.75, SLACK = 400, ELSEWHERE = 420, ASIDE = 250;

/** The points of a way close together, on the ground. */
function dense(n: NavMesh, from: V3, way: readonly PathStep[]): Pick<Lane, 'way' | 'at' | 'len'> {
  const out: V3[] = [{ ...from }], at = [0]; let a: V3 = from, sum = 0; for (const b of way) {
    const d = flat(a, b), m = Math.max(1, Math.ceil(d / STEP)); for (let i = 1; i <= m; i++) { const k = i / m, p = v3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k), area = n.find(p, 120); if (area) { const z = n.height(area, p.x, p.y); if (Math.abs(z - p.z) < 90) p.z = z; } if (d > 1) { out.push(p); at.push(sum + d * k); } } sum += d; a = b;
  } return { way: out, at, len: sum };
}
/** Different ways from one place to another: after each of them the same one costs more, so the next goes elsewhere. None goes over the other site, if that can be helped. */
function waysOf(n: NavMesh, from: V3, to: V3, not: Site): Pick<Lane, 'way' | 'at' | 'len'>[] {
  const out: Pick<Lane, 'way' | 'at' | 'len'>[] = [], toll = new Map<number, number>(), over = (c: V3): boolean => c.x > not.x0 && c.x < not.x1 && c.y > not.y0 && c.y < not.y1 && c.z > not.z0 - 8 && c.z < not.z1; const mids = n.areas.map((a) => n.center(a)); for (const a of n.areas) if (over(mids[a.id]!)) toll.set(a.id, 2500);
  for (let k = 0; k < 6 && out.length < 3; k++) {
    const way = n.path(from, to, { danger: (a) => toll.get(a) ?? 0 }); if (!way) break; const l = dense(n, from, way), far = out.length > 0 && l.len > out[0]!.len * LONGER + SLACK; /* too long: there may still be another one */
    const own = l.way.filter((p, i) => l.at[i]! > 250 && l.at[i]! < l.len - 250 && out.every((o) => o.way.every((q) => dist(p, q) > ASIDE))).length; if (!out.length || (!far && own * STEP > ELSEWHERE && !l.way.some(over))) out.push(l);
    const mid = l.way.filter((_, i) => l.at[i]! > 350 && l.at[i]! < l.len - 350); for (const p of mid) { const a = n.find(p, 60); if (a) toll.set(a.id, (toll.get(a.id) ?? 0) + 40); } for (const a of n.areas) { const c = mids[a.id]!; for (const p of mid) { const dx = p.x - c.x, dy = p.y - c.y; if (dx * dx + dy * dy < 260 * 260 && Math.abs(p.z - c.z) < 120) { toll.set(a.id, (toll.get(a.id) ?? 0) + 900); break; } } }
  } return out;
}

export function groundOf(map: MapData, n: NavMesh, w: CollisionWorld): Ground {
  let g = KNOWN.get(n); if (g) return g; const room = { A: [], B: [] } as Record<SiteId, V3[]>, places = { A: [], B: [] } as Record<SiteId, V3[]>, mid = {} as Record<SiteId, V3>, homeOf = (t: number): V3 => map.spawns.find((s) => s.team === t)?.pos ?? v3(), dry = afoot(n, homeOf(TEAM.ATT));
  for (const s of map.sites) {
    const c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0), all = n.areas.filter((a) => !a.crouch).map((a) => ({ p: n.center(a), size: Math.min(a.x1 - a.x0, a.y1 - a.y0) })).filter(({ p }) => p.x > s.x0 + 14 && p.x < s.x1 - 14 && p.y > s.y0 + 14 && p.y < s.y1 - 14 && p.z > s.z0 - 8 && p.z < s.z1), wide = all.filter((x) => x.size >= 40);
    room[s.id] = (wide.length ? wide : all).map((x) => x.p); const low = room[s.id].filter((p) => dry.has(n.find(p)?.id ?? -1)); places[s.id] = low.length ? low : room[s.id]; mid[s.id] = [...room[s.id]].sort((p, q) => flat(p, c) - flat(q, c))[0] ?? c;
  }
  const home = { att: homeOf(TEAM.ATT), def: homeOf(TEAM.DEF) }, from = [mid.A, mid.B, home.att, home.def].map((p) => n.distances(p)), at = (i: number, p: V3): number => { const a = n.find(p); return a ? from[i]![a.id]! : Infinity; };
  const early = (p: V3): number => at(3, p) - at(2, p), gap = early(mid.A) - early(mid.B), weak: SiteId = gap > 0 ? 'A' : 'B', other = otherSite(weak);
  const posts = quartersOf(map, n, w).posts.map((spot) => { const p = v3(spot.x, spot.y, spot.z); return { spot, p, a: at(0, p), b: at(1, p), att: at(2, p), def: at(3, p), risk: 0, sees: 0 }; }).filter((q) => Number.isFinite(q.a + q.b + q.att + q.def));
  const lanes = {} as Ground['lanes'], guards = {} as Ground['guards'], veils = {} as Ground['veils']; for (const id of SITE_IDS) {
    const all = room[id], some = (most: number): V3[] => all.filter((_, i) => i % Math.max(1, Math.ceil(all.length / most)) === 0).map(eye), samples = some(12), more = some(40), key = id === 'A' ? 'a' : 'b', watch = posts.filter((q) => q[key] < 850 && q.def < q.att).map((q) => eye(q.p)), theirs = posts.filter((q) => q.def < q.att).map((q) => eye(q.p)), on = (p: V3): boolean => map.sites.some((s) => p.x > s.x0 - 16 && p.x < s.x1 + 16 && p.y > s.y0 - 16 && p.y < s.y1 + 16 && p.z > s.z0 - 8 && p.z < s.z1), finish = (l: Pick<Lane, 'way' | 'at' | 'len'>[]): Lane[] => l.map((r) => laneOf(n, w, r, samples, more, watch, theirs, on)).filter((x, i, o) => o.slice(0, i).every((q) => dist(q.gate, x.gate) > 300)); /* two that come out at the same corner are one */
    const not = map.sites.find((s) => s.id !== id)!; lanes[id] = finish(waysOf(n, home.att, mid[id], not)); guards[id] = finish(waysOf(n, home.def, mid[id], not)); veils[id] = guards[id].slice(0, 2).map((l) => veilOf(l, all)).filter((p, i, o) => o.findIndex((q) => dist(p, q) < 260) === i);
  }
  for (const id of SITE_IDS) for (const l of lanes[id]) posts.push(...lookouts(n, w, id, l, [...lanes.A, ...lanes.B].filter((o) => o !== l), posts, from));
  const stands = {} as Ground['stands']; for (const id of SITE_IDS) { const k = id === 'A' ? 'a' : 'b', near = posts.filter((q) => q[k] < 950).sort((p, q) => p.def - p.att - (q.def - q.att)), own = near.filter((q) => q.def < q.att * 1.05); stands[id] = own.length >= 8 ? own : near.slice(0, 8); /* where the attackers are nearer, at least the farthest places from them */ }
  // every second point of a way is enough to know who sees whom
  const ways = [...lanes.A, ...lanes.B]; for (const q of posts) { if (q.def > q.att * 1.25) continue; const e = eye(q.p); for (const l of ways) { let risk = false, sees = false; for (let i = 0; i < l.way.length && !(risk && sees); i += 2) { const s = l.at[i]!, p = l.way[i]!, d = flat(p, q.p); if (s < 700 || s > l.gateAt + 200 || d > 2600 || (s > q.def && (sees || d < 250 || d > 1500)) || !w.visible(e, eye(p))) continue; if (s < q.def) risk = true; if (d > 250 && d < 1500) sees = true; } if (risk) q.risk++; if (sees) q.sees++; } }
  g = { posts, places, home, far: { A: at(2, mid.A), B: at(2, mid.B) }, need: Math.abs(gap) > 300 ? [weak, other, weak, other, weak, 'M'] : null, lanes, guards, veils, stands }; KNOWN.set(n, g); return g;
}

/** From so many places at a site one has to see where a way comes out; so far from there they are, and from the site at most, HU; so far apart. */
const LOOKOUTS = 4, OVER = [360, 1250] as const, NEAR = 900, SPREAD = 120, LATE = 450;
/** Where too few of the places to hold look at a way, the best others: behind something if there is anything, open to few other ways, and reached before anybody who runs at once is much farther than the gate. */
function lookouts(n: NavMesh, w: CollisionWorld, id: SiteId, l: Lane, others: readonly Lane[], have: readonly Post[], from: readonly Float64Array[]): Post[] {
  const k = id === 'A' ? 'a' : 'b', goal = v3(l.gate.x, l.gate.y, l.gate.z + 56), sees = (p: V3): number => { const d = flat(p, l.gate); return d > OVER[0] && d < OVER[1] && w.visible(eye(p), goal) ? d : 0; }, fit = (q: Pick<Post, 'a' | 'b' | 'att' | 'def'>): boolean => q[k] < NEAR && q.def < q.att * 0.95 && q.def < l.gateAt + LATE;
  const out: Post[] = [], left = LOOKOUTS - have.filter((q) => fit(q) && sees(q.p)).length, found: { q: Post; k: number }[] = []; if (left <= 0) return out;
  for (const a of n.areas) {
    if (a.crouch) continue; const [q0, q1, q2, q3] = from.map((d) => d[a.id]!) as [number, number, number, number], way = { a: q0, b: q1, att: q2, def: q3 }; if (!fit(way) || flat(n.center(a), l.gate) > OVER[1] + 200) continue; const wide = a.x1 - a.x0, deep = a.y1 - a.y0, nx = Math.max(1, Math.floor(wide / 48)), ny = Math.max(1, Math.floor(deep / 48));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const x = a.x0 + (wide * (i + 0.5)) / nx, y = a.y0 + (deep * (j + 0.5)) / ny, p = v3(x, y, n.height(a, x, y)), d = sees(p); if (!d || w.overlaps(v3(x, y, p.z + 38), 16, 16, 35, C.SOLID)) continue;
      let cover = 0; for (let c = 0; c < 12; c++) { const r = (c / 12) * Math.PI * 2; if (!w.visible(v3(x, y, p.z + 40), v3(x + Math.cos(r) * 64, y + Math.sin(r) * 64, p.z + 40))) cover++; } if (cover > 9) continue;
      const open = others.filter((o) => flat(o.gate, p) < 1500 && w.visible(eye(p), eye(o.gate))).length; found.push({ q: { spot: { x, y, z: p.z, yaw: (Math.atan2(l.gate.y - y, l.gate.x - x) * 180) / Math.PI, zone: id, cover: cover / 12, range: d }, p, ...way, risk: 0, sees: 0 }, k: Math.min(cover, 6) * 0.16 - (cover < 2 ? 0.6 : 0) - open * 0.3 - Math.abs(d - 750) / 1500 - way[k] / 2500 });
    }
  }
  for (const { q } of found.sort((x, y) => y.k - x.k)) { if (out.length >= left) break; if ([...have, ...out].every((o) => flat(o.p, q.p) > SPREAD || Math.abs(o.p.z - q.p.z) > 60)) out.push(q); } return out;
}

/** So long a piece of the way has to be hidden from the site to wait there, and so far from the site it is at least and at most, HU. */
const HIDDEN = 130, CLOSE = 260, DISTANT = 2000;
/** Between these shares of the way to the gate a group stays at first. */
const HALF = [0.32, 0.62] as const;
function laneOf(n: NavMesh, w: CollisionWorld, r: Pick<Lane, 'way' | 'at' | 'len'>, samples: readonly V3[], more: readonly V3[], watch: readonly V3[], theirs: readonly V3[], on: (p: V3) => boolean): Lane {
  const seen = (p: V3): boolean => samples.some((s) => w.visible(eye(p), s)), { way, at, len } = r; let i = way.length - 1, gate = -1, from = -1;
  for (; i > 0 && len - at[i]! < DISTANT; i--) { if (len - at[i]! < CLOSE || seen(way[i]!) || on(way[i]!)) { from = -1; continue; } if (from < 0) from = i; if (at[from]! - at[i]! >= HIDDEN) { gate = Math.min(way.length - 1, from + 1); break; } }
  if (gate < 0) gate = Math.max(1, at.findIndex((x) => x >= Math.max(len * 0.4, len - 900))); const camps: V3[] = [], rest: V3[] = [];
  /** Is there room to stand, beside the way? */
  const room = (k: number, off: number): V3 | null => { const p = way[k]!, q = way[k - 1]!, l = Math.max(1, flat(p, q)), c = v3(p.x - ((p.y - q.y) / l) * off, p.y + ((p.x - q.x) / l) * off, p.z), a = n.find(c, 18); if (!a || a.crouch) return null; c.z = n.height(a, c.x, c.y); return Math.abs(c.z - p.z) > 40 || on(c) || w.overlaps(v3(c.x, c.y, c.z + 38), 16, 16, 35, C.SOLID) || !w.visible(eye(c), eye(p)) ? null : c; };
  for (let k = gate - 1; k > 0 && at[gate]! - at[k]! < 620 && camps.length < 6; k--) {
    for (const off of [0, 54, -54, 108, -108]) {
      const c = room(k, off); if (!c || [...camps, ...rest].some((o) => flat(o, c) < 50)) continue;
      if (seen(c) || more.some((s) => w.visible(eye(c), s))) { if (rest.length < 6) rest.push(c); } else if (camps.length < 6) camps.push(c);
    }
  }
  // out of the way of those who watch over the site comes first
  camps.sort((p, q) => Number(watch.some((x) => w.visible(eye(p), x))) - Number(watch.some((x) => w.visible(eye(q), x)))); while (camps.length < 3 && rest.length) camps.push(rest.shift()!); if (!camps.length) camps.push({ ...way[Math.max(0, gate - 1)]! });
  // halfway: the piece of the way that the fewest places of the others look at
  let best = -1, least = Infinity; for (let k = 2; k < gate; k++) { if (at[k]! < at[gate]! * HALF[0] || at[k]! > at[gate]! * HALF[1]) continue; const e = eye(way[k]!), eyes = theirs.filter((x) => flat(x, e) < 2400 && w.visible(e, x)).length + Math.abs(at[k]! / at[gate]! - (HALF[0] + HALF[1]) / 2); if (eyes < least) { least = eyes; best = k; } }
  const rests: V3[] = []; for (let k = best; k > 1 && at[best]! - at[k]! < 420 && rests.length < 6; k--) for (const off of [0, 60, -60]) { const c = room(k, off); if (c && rests.length < 6 && !rests.some((o) => flat(o, c) < 56)) rests.push(c); } if (!rests.length) rests.push(...camps);
  return { way, at, len, gate: { ...way[gate]! }, gateAt: at[gate]!, camps, rests };
}
/** Smoke closes the way there where the defenders come out, but not over those who plant. */
function veilOf(l: Lane, places: readonly V3[]): V3 { let i = l.way.indexOf(l.way.find((_, k) => l.at[k]! >= l.gateAt)!); while (i > 1 && places.some((p) => flat(p, l.way[i]!) < 170)) i--; return { ...l.way[i]! }; }
