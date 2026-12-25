/**
 * What the bots of one group remember of the other group, from round to round and over the change of sides: to which site it
 * likes to come and how soon, where it stands, what has worked against it. What is long ago counts less and less.
 */
import { clamp, v3, type V3 } from '../Physics/vec.ts';
import { otherSite, type SiteId } from './ground.ts';

interface Mark { p: V3; k: number }
/** What is left of everything after one more round. */
const FADES = 0.75;
/** Two places so near to each other are one, HU; so many places are kept. */
const SAME = 170, MOST = 24;
/** Seconds beyond what the way takes at a run: whoever comes before the first has come at once, whoever comes after the second has not. RUN: what the way takes in a town of the usual size. */
const AT_ONCE = 4, LATER = 22, RUN = 10;

export class Memory {
  private hits: Record<SiteId, number> = { A: 0, B: 0 }; private early = 0; private times = 0; private guard: Record<SiteId, number> = { A: 1.7, B: 1.7 }; private own = new Map<string, number>(); private spots: Mark[] = []; private graves: Mark[] = [];

  // ---------------------------------------------------------------- the others as attackers
  /** They have come to this site, so many seconds after the start; `run`: how long the way there takes at the least. */
  came(site: SiteId, at: number, run = RUN): void { this.hits.A *= FADES; this.hits.B *= FADES; this.hits[site]++; this.times = this.times * FADES + 1; this.early = this.early * FADES + clamp((LATER - at + run) / (LATER - AT_ONCE), 0, 1); }
  /** To which site they like to come: 1 always to A, -1 always to B, 0 nobody knows. */
  get lean(): number { return (this.hits.A - this.hits.B) / (this.hits.A + this.hits.B + 2); }
  /** How sure it is that they come at once, 0..1. */
  get soon(): number { return this.early / (this.times + 0.6); }
  // ---------------------------------------------------------------- the others as defenders
  /** So many of them have been met there. */
  stood(site: SiteId, n: number): void { this.guard[site] += (n - this.guard[site]) * 0.5; }
  held(site: SiteId): number { return this.guard[site]; }
  // ---------------------------------------------------------------- what the own side has tried
  tried(what: string, won: boolean): void { for (const [k, v] of this.own) this.own.set(k, v * 0.8); this.own.set(what, clamp((this.own.get(what) ?? 0) + (won ? 0.5 : -0.35), -1, 1)); }
  /** -1..1: how well that has worked. */
  luck(what: string): number { return this.own.get(what) ?? 0; }
  // ---------------------------------------------------------------- places
  /** One of them has stood there. */
  saw(p: V3): void { mark(this.spots, p); }
  /** One of the own side has fallen there. */
  fell(p: V3): void { mark(this.graves, p); }
  /** Where they usually stand, the most usual place first. */
  haunts(n: number): V3[] { return [...this.spots].sort((a, b) => b.k - a.k).slice(0, n).map((m) => m.p); }
  /** How dangerous a place has been for the own side, 0 not at all. */
  grave(p: V3): number { let s = 0; for (const m of this.graves) { const d = Math.hypot(m.p.x - p.x, m.p.y - p.y) + Math.abs(m.p.z - p.z); if (d < 220) s += m.k * (1 - d / 220); } return s; }
  /** One more round is over. */
  fade(): void { for (const l of [this.spots, this.graves]) { for (const m of l) m.k *= FADES; for (let i = l.length - 1; i >= 0; i--) if (l[i]!.k < 0.1) l.splice(i, 1); } }
}
function mark(l: Mark[], p: V3): void {
  const o = l.find((m) => Math.hypot(m.p.x - p.x, m.p.y - p.y) < SAME && Math.abs(m.p.z - p.z) < 70); if (o) { const w = 1 / (o.k + 1); o.p = v3(o.p.x + (p.x - o.p.x) * w, o.p.y + (p.y - o.p.y) * w, o.p.z + (p.z - o.p.z) * w); o.k++; return; }
  if (l.length >= MOST) { let i = 0; l.forEach((m, j) => { if (m.k < l[i]!.k) i = j; }); l.splice(i, 1); } l.push({ p: { ...p }, k: 1 });
}

export type Zone = SiteId | 'M';
/** How often clever ones do it in the usual way all the same, so that nobody can count on it. */
const PLAIN = 0.2;
/** How often one of those who have only one site to hold goes to meet the others before it. */
const AHEAD = 0.3;
/** Where so many defenders stand: at both sites, and between them; `lone`: at the only one. `lean`: to where the others usually come; `need`: the site that is harder to hold comes first; `rnd`: numbers from 0 to 1. */
export function zonesFor(n: number, lean: number, wits: number, need: readonly Zone[] | null, rnd: () => number, lone: SiteId | null = null): Zone[] {
  if (n <= 0) return []; if (lone) { const goes = n > 1 && rnd() < AHEAD; return Array.from({ length: n }, (_, i) => (goes && i === n - 1 ? 'M' : lone)); } const k = rnd() < PLAIN ? 0 : lean * wits, weak = need?.[0] === 'A' ? 0.12 : need?.[0] === 'B' ? -0.12 : 0, share = clamp(0.5 + k * 0.45 + weak, 0.05, 0.95), odd = rnd(); if (n === 1) return [Math.abs(k) > 0.3 ? (k > 0 ? 'A' : 'B') : 'M'];
  const mid = n >= 5 ? (odd < 0.75 ? 1 : 0) : n === 4 ? (odd < 0.25 ? 1 : 0) : n === 3 ? (odd < 0.7 ? 1 : 0) : 0, rest = n - mid, a = clamp(Math.round(rest * share + (rnd() - 0.5) * 0.7), 1, rest - 1), out: Zone[] = []; let A = a, B = rest - a; const first: SiteId = share > 0.5 || (share === 0.5 && rnd() < 0.5) ? 'A' : 'B';
  // both sites first, whoever is too many comes last
  for (let id = first; A + B > 0; id = otherSite(id)) { if (id === 'A' ? A > 0 : B > 0) { out.push(id); if (id === 'A') A--; else B--; } } if (mid) out.splice(2, 0, 'M'); return out;
}
