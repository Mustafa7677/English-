/**
 * Finds out how a grenade has to leave the hand to go off where it does most: a blast at somebody's feet, a flash before
 * their eyes, smoke where the player looks. While one is held a few throws are thought through in every tick, some anywhere,
 * most of them close to the best that is known. When nothing is worth it the grenade flies as the player aims.
 */
import { LOB } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import { MASK } from '../Physics/surfaces.ts';
import { angleDelta, clamp, dist, dot, forwardVec, ma, norm, sub, v3, type V3 } from '../Physics/vec.ts';
import { eyePos, hullHeight } from '../Player/moveState.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import { foresee, launchOf, type Launch } from '../Weapons/lob.ts';
import { towards } from './aim.ts';
import { blastOn } from './airborne.ts';
import type { Aim, Mark, Session } from './session.ts';

/** Throws that are thought through in a tick; share of them that are not near the best. */
const MANY = 4, WILD = 0.4;
/** Somebody is meant if they are so near, HU, and so many degrees beside the middle of the picture at most. */
const NEAR = 90, FAR = 1500, WIDE = 30;
/** Seconds from now until the grenade is out of the hand, about, and the longest time for which a way is thought on. */
const HAND = 0.25, AHEAD = 1.3;
/** A throw is only taken when it does so much, or comes so near to where the player looks, HU. */
const WORTH = 10, CLOSE = 60;

interface Throw { yaw: number; pitch: number; power: number; /** What it is good for; the more the better. */ worth: number; /** It does what it is meant to do. */ good: boolean }
/** Somebody where they will be when it goes off, and which way they look then. */
interface Target { feet: V3; head: V3; face: V3; yaw: number; pitch: number; off: number }

export class Lineup {
  private rng: Rng; private w: WeaponDef | null = null; private best: Throw | null = null; private was = new Map<number, V3>(); private vel = new Map<number, V3>();
  constructor(rng: Rng) { this.rng = rng; }
  rest(): void { this.w = null; this.best = null; this.was.clear(); this.vel.clear(); }

  /** One tick with the grenade `w` in hand. */
  think(g: Session, w: WeaponDef, view: Aim, all: readonly Mark[], dt: number): void {
    if (this.w !== w) { this.w = w; this.best = null; } this.follow(all, dt); if (w.grenade!.trigger === 'lure') return; const e = eyePos(g.player), smoke = w.grenade!.trigger === 'rest', aim = smoke ? this.spot(g, e, view) : null, of = smoke ? [] : this.targets(g, w, e, view, all); if (!aim && !of.length) { this.best = null; return; }
    const judge = (t: Throw): Throw => this.judge(g, w, e, view, t, aim, of), at = aim && towards(e, aim.x, aim.y, aim.z), r = this.rng; if (this.best) this.best = judge(this.best);
    for (let i = 0; i < MANY; i++) {
      const b = this.best, o = at ?? of[Math.min(of.length - 1, Math.floor(Math.abs(r.gauss()) * 0.8))]!; let t: Throw; if (!b || r.chance(WILD)) t = { yaw: o.yaw + r.gauss() * 7, pitch: r.range(-76, 26), power: r.chance(0.5) ? 1 : r.range(0.1, 1), worth: 0, good: false }; else { const k = r.range(0.2, 3.5); t = { yaw: b.yaw + r.gauss() * k, pitch: clamp(b.pitch + r.gauss() * k * 1.5, -84, 60), power: clamp(b.power + r.gauss() * k * 0.04, 0, 1), worth: 0, good: false }; }
      judge(t); if (!b || t.worth > b.worth) this.best = t;
    }
  }
  /** How it leaves the hand now, or null for the way the player aims. */
  launch(g: Session, w: WeaponDef): Launch | null { const b = this.w === w ? this.best : null; return b?.good ? launchOf(g.world, eyePos(g.player), b.yaw, b.pitch, b.power, g.player.vel) : null; }

  private follow(all: readonly Mark[], dt: number): void {
    for (const id of this.was.keys()) if (!all.some((m) => m.id === id)) { this.was.delete(id); this.vel.delete(id); } for (const m of all) { const p = this.was.get(m.id), v = this.vel.get(m.id); this.was.set(m.id, { ...m.feet }); if (!p) continue; const n = v3((m.feet.x - p.x) / dt, (m.feet.y - p.y) / dt, 0); this.vel.set(m.id, v && Math.hypot(n.x, n.y) < 600 ? ma(v, sub(n, v), 0.15) : v3()); }
  }
  /** Those who may be meant, the ones nearest to the middle of the picture first. */
  private targets(g: Session, w: WeaponDef, e: V3, view: Aim, all: readonly Mark[]): Target[] {
    const out: Target[] = [], t = Math.min(AHEAD, w.grenade!.fuse + HAND); for (const m of all) {
      const v = this.vel.get(m.id) ?? v3(), pace = Math.hypot(v.x, v.y), from = v3(m.feet.x, m.feet.y, m.feet.z + 30), way = pace > 40 ? g.world.ray(from, ma(from, v, t), MASK.PLAYER) : null, k = way ? Math.max(0, way.fraction * pace * t - 18) / pace : 0, feet = v3(m.feet.x + v.x * k, m.feet.y + v.y * k, m.feet.z), head = v3(feet.x, feet.y, m.head.z), at = towards(e, feet.x, feet.y, feet.z + 36), off = Math.abs(angleDelta(view.yaw, at.yaw)); if (at.d < NEAR || at.d > FAR || off > WIDE) continue; out.push({ feet, head, face: forwardVec(0, m.yaw), yaw: at.yaw, pitch: at.pitch, off: off + at.d / 60 });
    } return out.sort((a, b) => a.off - b.off);
  }
  /** Where the player looks: a place on the ground, before a wall the place at its foot; nothing when it is the sky or high up. */
  private spot(g: Session, e: V3, view: Aim): V3 | null {
    const to = ma(e, forwardVec(view.pitch, view.yaw), FAR), t = g.world.ray(e, to, MASK.SIGHT); if (!t.hit) return null; const p = { ...t.end }; if (t.normal.z > 0.7) return p; if (view.pitch < -10) return null; p.x += t.normal.x * 20; p.y += t.normal.y * 20; const f = g.world.ray(p, v3(p.x, p.y, p.z - 500), MASK.SIGHT); return f.hit ? { ...f.end } : null;
  }
  private judge(g: Session, w: WeaponDef, e: V3, view: Aim, t: Throw, aim: V3 | null, of: readonly Target[]): Throw {
    const d = w.grenade!, rest = d.trigger === 'rest', p = foresee(launchOf(g.world, e, t.yaw, t.pitch, t.power, g.player.vel), g.world, rest ? LOB.patience : d.fuse, rest).pos; if (aim) { const n = dist(p, aim); t.worth = -n; t.good = n < CLOSE; return t; }
    let sum = 0, near = 0; for (const o of of) { const n = dist(p, v3(o.feet.x, o.feet.y, o.feet.z + 30)); near = Math.max(near, 14 * Math.exp(-n / 260)); if (w.damage) sum += Math.min(100, blastOn(g.world, p, w, o.feet, 72)?.damage ?? 0); else if (n < 1100 && g.air.sees(v3(p.x, p.y, p.z + 4), o.head)) sum += 60 * (0.35 + 0.65 * clamp(dot(norm(sub(p, o.head)), o.face) * 1.6, 0, 1)) * (1 - n / 1400); }
    // nobody throws one at their own feet
    const own = w.damage ? blastOn(g.world, p, w, g.player.pos, hullHeight(g.player))?.damage ?? 0 : 0; t.worth = sum + near - own * 2.5 - Math.abs(angleDelta(view.yaw, t.yaw)) * 0.05; t.good = sum - own * 2.5 >= WORTH; return t;
  }
}
