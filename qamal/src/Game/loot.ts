/** What lies about on the ground in the mode with the bomb: guns, grenades and tools of those who have fallen or have laid them down. */
import { DT, MONEY } from '../Config/index.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { TEAM, type MapData } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { angleDelta, DEG, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { Carried } from '../Weapons/arms.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import type { Fighter } from './fighter.ts';
import { pocketsOf } from './shop.ts';

export interface Thing { readonly id: number; /** Null: tools for the bomb. */ readonly w: WeaponDef | null; readonly mag: number; readonly reserve: number; readonly p: V3; readonly yaw: number; /** Where it was let go. */ readonly from: V3; /** Number of who has let it go. */ readonly by: number; /** Seconds for which it has been lying there. */ age: number }
export type LootEvent = { type: 'loot'; what: 'laid' | 'taken'; thing: Thing; who: Fighter | null };

/** Whoever comes so near takes what they have no other of, HU; how far the key reaches, and how far beside the view. */
const NEAR = 40, REACH = 84, BESIDE = 50;
/** Seconds from the hand to the ground. */
export const DOWN = 0.4;
/** Seconds until it can be taken by others, and by whoever has let it go. */
const SOON = 0.35, BACK = 1.2;

export class Loot {
  things: Thing[] = []; /** Numbers of what has been taken in this round, for messages that come late. */ private gone = new Set<number>();
  clear(): void { this.things = []; this.gone.clear(); }
  tick(): void { for (const t of this.things) t.age += DT; }
  /** False if it lies there already or has been taken meanwhile. */
  lay(t: Thing): boolean { if (this.gone.has(t.id) || this.things.some((x) => x.id === t.id)) return false; this.things.push(t); return true; }
  take(id: number): Thing | null { this.gone.add(id); const i = this.things.findIndex((t) => t.id === id); return i < 0 ? null : this.things.splice(i, 1)[0]!; }
  /** What somebody takes by standing there: only what they have no other of. */
  under(f: Fighter): Thing | null {
    if (!this.things.length) return null; const p = f.player.pos, l = this.things.filter((t) => t.age > (t.by === f.id ? BACK : SOON) && Math.hypot(t.p.x - p.x, t.p.y - p.y) < NEAR && Math.abs(t.p.z - p.z) < 50); if (!l.length) return null;
    const o = pocketsOf(f), all = Object.values(o.nades).reduce((a, b) => a + b, 0); return l.find((t) => (t.w === null ? f.team === TEAM.DEF && !f.tools : t.w.grenade ? all < MONEY.grenades && (o.nades[t.w.id] ?? 0) < t.w.max : o.guns[t.w.slot - 1] === null)) ?? null;
  }
  /** The gun that somebody means who looks there or stands on it, to exchange their own for it. */
  near(f: Fighter): Thing | null {
    if (!this.things.length) return null; const p = f.player.pos; let best: Thing | null = null, least = Infinity; for (const t of this.things) {
      if (!t.w || t.w.grenade || t.age < SOON || Math.abs(t.p.z - p.z) > 60) continue; const d = Math.hypot(t.p.x - p.x, t.p.y - p.y), off = d < 24 ? 0 : Math.abs(angleDelta(f.yaw, Math.atan2(t.p.y - p.y, t.p.x - p.x) / DEG)); if (d > REACH || off > BESIDE) continue; const k = d + off; if (k < least) { least = k; best = t; }
    } return best;
  }
}

export interface Ground { readonly world: CollisionWorld; readonly nav: NavMesh | null; readonly map: MapData }
/** A point so far from somebody, `turn` degrees to the left of where they look, but not behind a wall. */
export function before(g: Ground, f: Fighter, from: V3, far: number, turn = 0): V3 { const a = (f.yaw + turn) * DEG, x = Math.cos(a), y = Math.sin(a), t = g.world.ray(from, v3(from.x + x * far, from.y + y * far, from.z), MASK.PLAYER), d = Math.max(0, far * t.fraction - (t.hit ? 8 : 0)); return v3(from.x + x * d, from.y + y * d, from.z); }
/** The ground below a point, if there is any that others can reach. */
export function below(g: Ground, p: V3): V3 | null { const t = g.world.ray(p, v3(p.x, p.y, p.z - 640), MASK.PLAYER), q = t.hit && !t.startSolid && t.end.z > g.map.bounds.z0 + 8 ? { ...t.end } : null; return q && (!g.nav || g.nav.find(q, 28)) ? q : null; }
/** Where something comes to lie that somebody lets go. */
export function restOf(g: Ground, f: Fighter, far: number, turn = 0): V3 | null { const p = f.player.pos, to = before(g, f, v3(p.x, p.y, p.z + 24), far, turn), q = below(g, to); return q && Math.abs(q.z - p.z) < 90 ? q : below(g, v3(p.x, p.y, p.z + 4)) ?? q; }
/** What somebody leaves behind who falls: the best gun, one grenade, the tools. */
export function legacy(f: Fighter): (Carried | null)[] { const l = f.arms.items, gun = l.find((x) => x.w.slot <= 2), nade = l.filter((x) => x.w.grenade && x.mag > 0).sort((a, b) => b.w.price - a.w.price)[0]; return [...(gun ? [{ ...gun }] : []), ...(nade ? [{ ...nade, mag: 1 }] : []), ...(f.tools ? [null] : [])]; }
