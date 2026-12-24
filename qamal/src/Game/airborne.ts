/** What has been thrown and still flies, the smoke that hangs in the air, and what burns on the floor. Belongs to the town, whoever plays in it. */
import { DT, LOB } from '../Config/index.ts';
import { C } from '../Physics/surfaces.ts';
import { clamp, copy, dist, dot, forwardVec, norm, smooth, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { stepBody, thrown, type Body, type Launch } from '../Weapons/lob.ts';
import type { Fighter } from './fighter.ts';
import { Blaze } from './flames.ts';
import { Lure } from './lure.ts';
import { Cloud } from './smoke.ts';

/** One grenade on its way. */
export interface Shell { readonly n: number; readonly w: WeaponDef; readonly by: Fighter | null; readonly from: Launch; readonly body: Body; /** Where it was a tick ago. */ readonly was: V3; /** The gun it sounds like, for a decoy. */ readonly gun: WeaponDef | null; /** It lies there and fires. */ lure: Lure | null }
export type AirEvent =
  | { type: 'bounce'; w: WeaponDef; p: V3; n: V3; surface: number; speed: number; /** Into water. */ wet: boolean }
  | { type: 'burst'; w: WeaponDef; p: V3; by: Fighter | null }
  | { type: 'lure'; w: WeaponDef; /** The gun that seems to be fired there. */ gun: WeaponDef; p: V3; by: Fighter | null; /** Which decoy it is. */ n: number }
  | { type: 'cloud'; cloud: Cloud; by: Fighter | null }
  | { type: 'blaze'; blaze: Blaze; by: Fighter | null };
/** Of the town only this much is needed. */
export interface Place { readonly world: CollisionWorld; readonly map: { bounds: { z0: number } }; smash(brush: number, p: V3, dir: V3): boolean }
type Hear = (e: AirEvent) => void;

/** Slower than this nothing is heard of a bounce, HU/s. */
const LOUD = 60;

export class Airborne {
  shells: Shell[] = []; clouds: Cloud[] = []; fires: Blaze[] = []; private place: Place; private count = 0;
  constructor(place: Place) { this.place = place; }
  clear(): void { this.shells = []; this.clouds = []; this.fires = []; }

  /** Something leaves a hand. A page that hears of it `late` seconds afterwards runs it ahead; what is over by then is never seen. */
  toss(w: WeaponDef, from: Launch, by: Fighter | null, hear: Hear, late = 0, gun: WeaponDef | null = null): void {
    const body = thrown(from), s: Shell = { n: ++this.count, w, by, from, body, was: { ...body.pos }, gun, lure: null }; this.shells.push(s); let t = 0; const quiet: Hear = (e) => { if (e.type === 'cloud') e.cloud.ahead(late - t); else if (e.type === 'blaze') e.blaze.ahead(late - t); };
    for (; t < late - DT / 2 && this.shells.includes(s); t += DT) this.fly(s, quiet); this.clouds = this.clouds.filter((c) => !c.over); this.fires = this.fires.filter((f) => !f.over);
  }
  tick(hear: Hear): void { for (const c of this.clouds) c.step(DT); if (this.clouds.some((c) => c.over)) this.clouds = this.clouds.filter((c) => !c.over); if (this.fires.length) { const thick = this.clouds.length ? (p: V3): number => this.clouds.reduce((k, c) => Math.max(k, c.at(p.x, p.y, p.z)), 0) : undefined; for (const f of this.fires) f.step(DT, thick); this.fires = this.fires.filter((f) => !f.over); } for (const s of [...this.shells]) this.fly(s, hear); }
  private fly(s: Shell, hear: Hear): void {
    const b = s.body, g = s.w.grenade!, { world, map } = this.place; copy(s.was, b.pos); let down = false; if (s.lure) { this.pretend(s, s.lure, hear); return; }
    stepBody(b, world, DT, (t, speed) => {
      if (t.contents & C.GLASS && t.brush && this.place.smash(t.brush.id, { ...t.end }, norm(b.vel))) return true;
      if (g.trigger === 'impact' && t.normal.z > 0.7) { down = true; return false; } if (speed > LOUD) hear({ type: 'bounce', w: s.w, p: { ...t.end }, n: { ...t.normal }, surface: t.surface, speed, wet: (t.contents & C.WATER) !== 0 }); return false;
    });
    if (b.pos.z < map.bounds.z0) { this.drop(s); return; } if (g.trigger === 'rest' || g.trigger === 'lure' ? !(b.still && b.age > 0.3) && b.age < LOB.patience : !down && b.age < g.fuse - DT / 2) return;
    if (g.trigger === 'lure') { s.lure = new Lure(s.gun ?? weapon('tulki'), s.from.pos); return; } this.drop(s); const p = { ...b.pos }; hear({ type: 'burst', w: s.w, p, by: s.by }); if (g.trigger === 'impact') { if (!b.wet) this.ignite(s, p, hear); return; } if (!g.duration || g.trigger !== 'rest') return; const cloud = new Cloud(world, p, g); this.clouds.push(cloud); hear({ type: 'cloud', cloud, by: s.by });
  }
  /** A decoy fires, and goes to pieces when its time is over. */
  private pretend(s: Shell, l: Lure, hear: Hear): void { const { w, by, n } = s, p = { ...s.body.pos }; if (l.step(DT)) hear({ type: 'lure', w, gun: l.gun, p, by, n }); if (l.t < w.grenade!.duration) return; this.drop(s); hear({ type: 'burst', w, p, by }); }
  /** The floor below catches fire, unless it is too far away. */
  private ignite(s: Shell, p: V3, hear: Hear): void { const t = this.place.world.ray(v3(p.x, p.y, p.z + 2), v3(p.x, p.y, p.z - LOB.sink), C.SOLID | C.DETAIL | C.WATER); if (!t.hit || t.startSolid || t.contents & C.WATER) return; const blaze = new Blaze(this.place.world, v3(t.end.x, t.end.y, t.end.z), s.w.grenade!); blaze.by = s.by; blaze.w = s.w; if (this.clouds.length) blaze.step(0, (q) => this.clouds.reduce((k, c) => Math.max(k, c.at(q.x, q.y, q.z)), 0)); if (blaze.over) return; this.fires.push(blaze); hear({ type: 'blaze', blaze, by: s.by }); }
  /** Is there fire at somebody's feet, or so near to them? */
  burns(feet: V3, wide?: number): boolean { return this.fires.some((f) => f.at(feet, wide) > 0.15); }
  private drop(s: Shell): void { this.shells = this.shells.filter((x) => x !== s); }

  /** How much smoke is between two points: 1 leaves a third of the light. */
  murk(a: V3, b: V3): number { let m = 0; for (const c of this.clouds) m += c.murk(a, b); return m; }
  /** Nothing hides one point from the other, neither walls nor smoke. */
  sees(a: V3, b: V3): boolean { return this.place.world.visible(a, b) && (!this.clouds.length || this.murk(a, b) <= LOB.blind); }
  /** The way of a bullet. */
  pierce(a: V3, b: V3): void { for (const c of this.clouds) c.pierce(a, b); }
  blow(p: V3, radius: number): void { for (const c of this.clouds) c.blow(p, radius); }
}

/** What a blast does to somebody at `feet` who is so tall; null if it does not reach them. */
export function blastOn(w: CollisionWorld, p: V3, def: WeaponDef, feet: V3, high: number): { damage: number; dir: V3; p: V3 } | null {
  const r = def.grenade!.radius, mid = v3(feet.x, feet.y, feet.z + high / 2), d = dist(p, mid); if (d >= r) return null; const from = v3(p.x, p.y, p.z + 4); if (![high / 2, high - 6, 8].some((z) => w.visible(from, v3(feet.x, feet.y, feet.z + z)))) return null;
  const s = r / 3, damage = Math.round(def.damage * Math.exp((-d * d) / (2 * s * s))); return damage < 1 ? null : { damage, dir: norm(v3(mid.x - p.x, mid.y - p.y, Math.max(12, mid.z - p.z))), p: mid };
}
/** Full strength up to this distance, HU. */
const DAZZLE = 500;
/** Seconds for which a flash at `p` takes the sight from whoever looks this way. */
export function dazzleOf(air: Airborne, p: V3, def: WeaponDef, eye: V3, yaw: number, pitch: number): number {
  const { radius, duration } = def.grenade!, q = v3(p.x, p.y, p.z + 4), d = dist(eye, q); if (d >= radius || !air.sees(eye, q)) return 0;
  const look = d > 1 ? dot(forwardVec(pitch, yaw), v3((q.x - eye.x) / d, (q.y - eye.y) / d, (q.z - eye.z) / d)) : 1, side = 0.09 + 0.26 * smooth((look + 0.4) / 0.6) + 0.65 * smooth((look - 0.1) / 0.5); return duration * side * (1 - clamp((d - DAZZLE) / (radius - DAZZLE), 0, 1));
}
