/** What has been thrown and still flies, and the smoke that hangs in the air. Belongs to the town, whoever plays in it. */
import { DT, LOB } from '../Config/index.ts';
import { C } from '../Physics/surfaces.ts';
import { clamp, copy, dist, dot, forwardVec, norm, smooth, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import { stepBody, thrown, type Body, type Launch } from '../Weapons/lob.ts';
import type { Fighter } from './fighter.ts';
import { Cloud } from './smoke.ts';

/** One grenade on its way. */
export interface Shell { readonly n: number; readonly w: WeaponDef; readonly by: Fighter | null; readonly from: Launch; readonly body: Body; /** Where it was a tick ago. */ readonly was: V3 }
export type AirEvent =
  | { type: 'bounce'; w: WeaponDef; p: V3; n: V3; surface: number; speed: number; /** Into water. */ wet: boolean }
  | { type: 'burst'; w: WeaponDef; p: V3; by: Fighter | null }
  | { type: 'cloud'; cloud: Cloud; by: Fighter | null };
/** Of the town only this much is needed. */
export interface Place { readonly world: CollisionWorld; readonly map: { bounds: { z0: number } }; smash(brush: number, p: V3, dir: V3): boolean }
type Hear = (e: AirEvent) => void;

/** Slower than this nothing is heard of a bounce, HU/s. */
const LOUD = 60;

export class Airborne {
  shells: Shell[] = []; clouds: Cloud[] = []; private place: Place; private count = 0;
  constructor(place: Place) { this.place = place; }
  clear(): void { this.shells = []; this.clouds = []; }

  /** Something leaves a hand. A page that hears of it `late` seconds afterwards runs it ahead; what is over by then is never seen. */
  toss(w: WeaponDef, from: Launch, by: Fighter | null, hear: Hear, late = 0): void {
    const body = thrown(from), s: Shell = { n: ++this.count, w, by, from, body, was: { ...body.pos } }; this.shells.push(s); let t = 0; const quiet: Hear = (e) => { if (e.type === 'cloud') e.cloud.ahead(late - t); };
    for (; t < late - DT / 2 && this.shells.includes(s); t += DT) this.fly(s, quiet); this.clouds = this.clouds.filter((c) => !c.over);
  }
  tick(hear: Hear): void { for (const c of this.clouds) c.step(DT); if (this.clouds.some((c) => c.over)) this.clouds = this.clouds.filter((c) => !c.over); for (const s of [...this.shells]) this.fly(s, hear); }
  private fly(s: Shell, hear: Hear): void {
    const b = s.body, g = s.w.grenade!, { world, map } = this.place; copy(s.was, b.pos);
    stepBody(b, world, DT, (t, speed) => {
      if (t.contents & C.GLASS && t.brush && this.place.smash(t.brush.id, { ...t.end }, norm(b.vel))) return true;
      if (speed > LOUD) hear({ type: 'bounce', w: s.w, p: { ...t.end }, n: { ...t.normal }, surface: t.surface, speed, wet: (t.contents & C.WATER) !== 0 }); return false;
    });
    if (b.pos.z < map.bounds.z0) { this.drop(s); return; } if (g.trigger === 'rest' ? !(b.still && b.age > 0.3) && b.age < LOB.patience : b.age < g.fuse - DT / 2) return;
    this.drop(s); const p = { ...b.pos }; hear({ type: 'burst', w: s.w, p, by: s.by }); if (!g.duration || g.trigger !== 'rest') return; const cloud = new Cloud(world, p, g); this.clouds.push(cloud); hear({ type: 'cloud', cloud, by: s.by });
  }
  private drop(s: Shell): void { this.shells = this.shells.filter((x) => x !== s); }

  /** How much smoke is between two points: 1 leaves a third of the light. */
  murk(a: V3, b: V3): number { let m = 0; for (const c of this.clouds) m += c.murk(a, b); return m; }
  /** Nothing hides one point from the other, neither walls nor smoke. */
  sees(a: V3, b: V3): boolean { return this.place.world.visible(a, b) && (!this.clouds.length || this.murk(a, b) <= LOB.blind); }
  /** The way of a bullet. */
  pierce(a: V3, b: V3): void { for (const c of this.clouds) c.pierce(a, b); }
  blow(p: V3, w: WeaponDef): void { for (const c of this.clouds) c.blow(p, w.grenade!.radius); }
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
