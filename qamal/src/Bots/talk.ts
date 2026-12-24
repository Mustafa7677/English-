/** What one side knows of the other, because one of its own has seen it. It gets round after a moment. */
import type { Fighter } from '../Game/fighter.ts';
import type { V3 } from '../Physics/vec.ts';
import type { SiteId } from './ground.ts';

/** Where somebody of the other side was. */
export interface Word { p: V3; /** Since when they have been in view, and when that was last. */ from: number; at: number; /** The site near which that was. */ site: SiteId | null; /** They had the bomb. */ bomb: boolean }
/** A longer pause than this between two reports makes it something new, seconds. */
const PAUSE = 3;

export class Talk {
  private words = new Map<Fighter, Word>(); /** Where and when its own have fallen. */ falls: { p: V3; at: number; site: SiteId | null }[] = [];
  clear(): void { this.words.clear(); this.falls = []; }
  tell(o: Fighter, p: V3, t: number, site: SiteId | null, bomb: boolean): void { const w = this.words.get(o); if (w && t - w.at < PAUSE) { w.at = t; w.p = { ...p }; w.site = site; w.bomb ||= bomb; } else this.words.set(o, { p: { ...p }, from: t, at: t, site, bomb }); }
  /** What has got round after `late` seconds and is not older than `old`. Whoever has fallen since is left out. */
  heard(t: number, late: number, old: number): { who: Fighter; w: Word }[] { const out: { who: Fighter; w: Word }[] = []; for (const [who, w] of this.words) if (who.dead <= 0 && t - w.from >= late && t - w.at < old) out.push({ who, w }); return out; }
  /** How strong the others are at a site, as far as is known: how many, and whether the bomb is among them. */
  strength(site: SiteId, t: number, late: number, old = 11): { n: number; bomb: boolean } { let n = 0, bomb = false; for (const { w } of this.heard(t, late, old)) if (w.site === site) { n++; bomb ||= w.bomb; } for (const f of this.falls) if (f.site === site && t - f.at >= late && t - f.at < old) n += 0.7; return { n, bomb }; }
}
