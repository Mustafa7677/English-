/**
 * Throws that bots know by heart: from where they wait or hold a site, how to hold and how strongly, and where it ends. They have
 * been tried out beforehand for every town (tools/bake/drill.ts); which of them helps depends on where the others stand.
 */
import { LOB } from '../Config/index.ts';
import { clamp, DEG, dist, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { foresee, launchOf } from '../Weapons/lob.ts';
import type { Ground, Lane, SiteId } from './ground.ts';

export type Kind = 'smoke' | 'flash' | 'blast' | 'fire';
export const KINDS: readonly Kind[] = ['smoke', 'flash', 'blast', 'fire'];
export const kindOf = (w: WeaponDef): Kind | null => { const g = w.grenade; return !g || w.class !== 'utility' || w.id === 'decoy' ? null : g.trigger === 'impact' ? 'fire' : g.trigger === 'rest' ? 'smoke' : w.damage ? 'blast' : 'flash'; };
const SAMPLE: Record<Kind, string> = { smoke: 'smoke', flash: 'flash', blast: 'he', fire: 'molotov' };
/** One of them. `from`: where the feet are; `to`: where it goes off. */
export interface Line { readonly kind: Kind; readonly from: V3; readonly yaw: number; readonly pitch: number; readonly power: number; readonly to: V3 }

/** Nearest place where one of them may go off, HU; eyes above the feet; so many of each kind are kept. */
const NEAR: Record<Kind, number> = { smoke: 170, flash: 260, blast: 380, fire: 260 }, EYE = 64, MOST = 60;
/** Under these names they stand in the file of a town: the way to a site, and a place. */
export const wayKey = (id: SiteId, i: number): string => `${id}${i}`, placeKey = (p: V3): string => `${Math.round(p.x)} ${Math.round(p.y)}`;
/** Two throws are the same when they begin and end so near to each other, HU. */
const SAME = 24;

/** What has been found for one way, or for one place to hold. */
export class Book {
  private lines = new Map<Kind, Line[]>(); private most: number;
  constructor(most = MOST) { this.most = most; }
  /** What has been written down in a file. */
  static read(rows: readonly number[][]): Book { const b = new Book(Infinity); for (const [k, x, y, z, yaw, pitch, power, a, c, d] of rows as [number, number, number, number, number, number, number, number, number, number][]) { const kind = KINDS[k]!, l = b.lines.get(kind), line: Line = { kind, from: v3(x, y, z), yaw, pitch, power, to: v3(a, c, d) }; if (l) l.push(line); else b.lines.set(kind, [line]); } return b; }
  of(k: Kind): readonly Line[] { return this.lines.get(k) ?? []; }
  /** One more throw in the mind, about towards a place. `rnd`: numbers from 0 to 1; `wide`: so many degrees beside it at most. */
  think(w: CollisionWorld, from: V3, toward: V3, kind: Kind, rnd: () => number, wide = 42): Line | null {
    const side = rnd() * 2 - 1; return this.rehearse(w, from, Math.atan2(toward.y - from.y, toward.x - from.x) / DEG + wide * side * Math.abs(side) ** 0.4, -72 + 84 * rnd(), rnd() < 0.8 ? 1 : 0.5, kind, rnd);
  }
  /** Nearly the same throw as one that is known, for perhaps it can be made better. */
  mend(w: CollisionWorld, l: Line, rnd: () => number): Line | null { return this.rehearse(w, l.from, l.yaw + (rnd() - 0.5) * 9, l.pitch + (rnd() - 0.5) * 12, l.power, l.kind, rnd); }
  private rehearse(w: CollisionWorld, from: V3, yaw: number, pitch: number, power: number, kind: Kind, rnd: () => number): Line | null {
    const g = weapon(SAMPLE[kind]).grenade!, b = foresee(launchOf(w, v3(from.x, from.y, from.z + EYE), yaw, pitch, power, v3()), w, g.trigger === 'rest' ? LOB.patience : g.fuse, g.trigger);
    if (b.wet || dist(b.pos, from) < NEAR[kind] || b.pos.z < from.z - 900) return null; const l: Line = { kind, from: { ...from }, yaw, pitch, power, to: { ...b.pos } }; let all = this.lines.get(kind); if (!all) this.lines.set(kind, (all = [])); if (all.some((o) => dist(o.to, l.to) < SAME && dist(o.from, l.from) < SAME)) return null;
    if (all.length < this.most) all.push(l); else { const i = Math.floor(rnd() * all.length); all[i] = l; } return l;
  }
}
/** The throw of which most comes, if it is worth it. */
export function bestOf(lines: readonly Line[], worth: (to: V3) => number, least: number): Line | null { let best: Line | null = null, most = least; for (const l of lines) { const k = worth(l.to); if (k >= most) { most = k; best = l; } } return best; }

/** Half the width and the height of the smoke that hides somebody for certain, HU. */
const WIDE = 105, TALL = 100;
/** Does smoke at `p` keep two people from seeing each other? */
export function coversSight(p: V3, a: V3, b: V3): boolean { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 > 0 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0; return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < WIDE && Math.abs(a.z + (b.z - a.z) * t - p.z - 55) < TALL; }

/** Somebody who stands at `a` sees whoever comes along at `b`. */
export interface Sight { a: V3; b: V3; /** How much it matters. */ k: number }
/** Who sees whom on the last part of a way to a site. `haunts`: where the others have usually stood; they count more. */
export function sightsOf(w: CollisionWorld, g: Ground, site: SiteId, l: Lane, haunts: readonly V3[] = []): Sight[] {
  const eyes: { p: V3; k: number }[] = g.stands[site].map((q) => ({ p: q.p, k: 1 })), out: Sight[] = [], steps: V3[] = []; for (const h of haunts) if (g.places[site].some((p) => dist(p, h) < 1100)) eyes.push({ p: h, k: 3 });
  let next = l.gateAt - 60; l.way.forEach((p, i) => { if (l.at[i]! >= next && steps.length < 9) { steps.push(v3(p.x, p.y, p.z + 56)); next = l.at[i]! + Math.max(120, (l.len - l.gateAt) / 8); } }); for (const e of eyes) { const a = v3(e.p.x, e.p.y, e.p.z + 60); for (const b of steps) if (dist(a, b) > 220 && w.visible(a, b)) out.push({ a, b, k: e.k }); } return out;
}
