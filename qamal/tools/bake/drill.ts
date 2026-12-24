/**
 * Tries out throws for a town beforehand, the way people learn them by heart: smoke that hides those who go in, flashes that
 * reach the eyes of those who wait, fire and blasts to where somebody stands, and for every place to hold what closes the way.
 */
import { groundOf, SITE_IDS, type Ground, type Lane, type SiteId } from '../../src/Bots/ground.ts';
import type { Drills, NavMesh } from '../../src/Bots/navmesh.ts';
import { Book, coversSight, KINDS, placeKey, sightsOf, wayKey, type Kind, type Line } from '../../src/Bots/throws.ts';
import { Rng } from '../../src/Engine/random.ts';
import type { MapData } from '../../src/Maps/types.ts';
import { dist, v3, type V3 } from '../../src/Physics/vec.ts';
import type { CollisionWorld } from '../../src/Physics/world.ts';

const flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y), r1 = (x: number): number => Math.round(x * 10) / 10;
/** As it is written into the file, see `Book.of`. */
const row = (l: Line): number[] => [KINDS.indexOf(l.kind), Math.round(l.from.x), Math.round(l.from.y), Math.round(l.from.z), r1(l.yaw), r1(l.pitch), l.power, Math.round(l.to.x), Math.round(l.to.y), Math.round(l.to.z)];
/** So many throws of a kind are tried for each way, and for each place to hold. */
const TRIES: Readonly<Record<Kind, number>> = { smoke: 3600, flash: 1400, blast: 1400, fire: 1400 }, HOLD = 150;

/** The throws that together do most: each next one is chosen for what the ones before have left. `parts`: what a throw does, by number. */
function chosen(all: readonly Line[], parts: (l: Line) => readonly number[], weight: readonly number[], most: number, least: number): Line[] {
  const what = all.map((l) => parts(l)), left = [...weight], sum = weight.reduce((a, b) => a + b, 0), out: Line[] = []; for (let n = 0; n < most; n++) { let best = -1, top = sum * least; all.forEach((l, i) => { let k = 0; for (const p of what[i]!) k += left[p]!; if (k > top && !out.includes(l)) { top = k; best = i; } }); if (best < 0) break; out.push(all[best]!); for (const p of what[best]!) left[p]! *= 0.15; } return out;
}
/** For each of them up to two more that end at about the same place but begin elsewhere, because another one may stand there. */
const others = (l: readonly Line[], all: readonly Line[], near: number): Line[] => l.flatMap((x) => { const out: Line[] = []; for (const y of [...all].sort((a, b) => dist(a.to, x.to) - dist(b.to, x.to))) { if (dist(y.to, x.to) > near || out.length > 1) break; if (flat(y.from, x.from) > 40 && out.every((o) => flat(o.from, y.from) > 40)) out.push(y); } return out; });

function forWay(w: CollisionWorld, g: Ground, id: SiteId, lane: Lane, rng: Rng): Line[] {
  const rnd = (): number => rng.next(), end = lane.way.at(-1)!, sights = sightsOf(w, g, id, lane), eyes = [...new Map(sights.map((q) => [q.a, 0])).keys()], out: Line[] = [], tried = (k: Kind, to: () => [V3, number]): Line[] => { const b = new Book(Infinity); for (let i = 0; i < TRIES[k]; i++) { const [p, wide] = to(); b.think(w, rng.pick(lane.camps), p, k, rnd, wide); } return [...b.of(k)]; }; if (!sights.length) return out;
  // smoke: about towards the site, or to between two who would see each other; the best are made better by small changes
  const between = (): [V3, number] => { const q = rng.pick(sights), u = rng.range(0.15, 0.85); return [v3(q.a.x + (q.b.x - q.a.x) * u, q.a.y + (q.b.y - q.a.y) * u, q.b.z), 8]; }, hides = (l: Line): number[] => sights.flatMap((q, i) => (coversSight(l.to, q.a, q.b) ? [i] : [])), k = sights.map((q) => q.k); let smoke = tried('smoke', () => (rng.chance(0.5) ? between() : [end, 42]));
  for (let n = 0; n < 4; n++) { const b = new Book(Infinity); for (const l of chosen(smoke, hides, k, 6, 0.03)) for (let i = 0; i < 40; i++) b.mend(w, l, rnd); smoke = [...smoke, ...b.of('smoke')]; } const best = chosen(smoke, hides, k, 5, 0.06); out.push(...best, ...others(best, smoke, 90));
  // flashes: before as many eyes as possible
  const blinds = (l: Line): number[] => eyes.flatMap((e, i) => { const d = dist(e, l.to); return d < 1200 && w.visible(e, v3(l.to.x, l.to.y, l.to.z + 4)) ? [i] : []; }), flash = tried('flash', () => [end, 42]), bright = chosen(flash, blinds, eyes.map(() => 1), 4, 0.1); out.push(...bright, ...others(bright, flash, 160));
  // fire and blasts: onto the places from which the way is watched
  for (const [kind, wide, most] of [['fire', 110, 7], ['blast', 170, 6]] as const) { const hot = tried(kind, () => { const e = rng.pick(eyes); return rng.chance(0.7) ? [e, 14] : [end, 42]; }); out.push(...chosen(hot, (l) => eyes.flatMap((e, i) => (flat(e, l.to) < wide && Math.abs(e.z - 60 - l.to.z) < 70 ? [i] : [])), eyes.map(() => 1), most, 0.01)); } return out;
}
/** What closes a way from a place at which somebody holds the site. */
function forPost(w: CollisionWorld, at: V3, lane: Lane, rng: Rng): Line[] {
  const rnd = (): number => rng.next(), goals = [lane.gate, ...lane.camps.slice(0, 2)], out: Line[] = []; for (const k of ['smoke', 'fire', 'blast'] as const) { const b = new Book(Infinity); for (let i = 0; i < HOLD; i++) b.think(w, at, rng.chance(0.6) ? lane.gate : lane.camps[0]!, k, rnd, 16); let best: Line | null = null, near = k === 'smoke' ? 130 : 160; for (const l of b.of(k)) { const d = Math.min(...goals.map((p) => flat(p, l.to))); if (d < near) { near = d; best = l; } } if (best) out.push(best); } return out;
}

/** All of them for one town. */
export function drill(map: MapData, n: NavMesh, w: CollisionWorld, seed = 1): Drills {
  const g = groundOf(map, n, w), rng = new Rng(seed), out: Drills = { ways: {}, places: {} }; for (const id of SITE_IDS) {
    g.lanes[id].forEach((l, i) => { out.ways[wayKey(id, i)] = forWay(w, g, id, l, rng).map(row); }); for (const q of g.stands[id]) { const l = g.lanes[id].flatMap((x) => forPost(w, q.p, x, rng)); if (l.length) (out.places[placeKey(q.p)] ??= []).push(...l.map(row)); }
  } return out;
}
