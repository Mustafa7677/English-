/** Turns what happens in the session into light, dust and debris. */
import { Rng } from '../Engine/random.ts';
import { Cases, type CaseKind } from '../Effects/cases.ts';
import { MARK, Marks } from '../Effects/marks.ts';
import { KIND, Particles } from '../Effects/particles.ts';
import { bolt, breakPane, embers, erupt, explode, glare, hitDust, Loose, markOf, muzzleFire, smash, splash, trickle, wick } from '../Effects/recipes.ts';
import { Ripples } from '../Effects/ripples.ts';
import { glowOf } from '../Effects/tongues.ts';
import type { Blaze } from '../Game/flames.ts';
import type { Session, Stage } from '../Game/session.ts';
import type { Spring } from '../Maps/types.ts';
import type { RGB } from '../Models/meshKit.ts';
import { C, MASK, surfaceName } from '../Physics/surfaces.ts';
import { forwardVec, ma, sub, v3, type V3 } from '../Physics/vec.ts';
import type { DummyView } from '../Rendering/dummyView.ts';
import { EffectsView } from '../Rendering/effectsView.ts';
import { GlassView, RINGS } from '../Rendering/glassView.ts';
import type { LayerOf } from '../Rendering/meshBuffers.ts';
import type { GameRenderer, PointLight } from '../Rendering/renderer.ts';
import { SignView } from '../Rendering/signView.ts';
import type { Flight, Impact } from '../Weapons/ballistics.ts';
import { once } from '../Weapons/arms.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import type { FirstPerson } from './firstPerson.ts';

/** Speed and length of a visible bullet trail, HU/s and HU. */
const TRACER = { speed: 9000, length: 340 };
interface Glow { p: V3; power: number; /** HU. */ far: number; tint: RGB }
interface Flash extends Glow { age: number; /** Seconds. */ life: number }
const FIRE: RGB = [30, 19, 9], WHITE: RGB = [30, 29, 27], EMBER: RGB = [30, 10, 2], SPARK: RGB = [7, 14, 32];
/** A stun gun: seconds for which its spark is seen, and between two of its shapes. */
const ARC = 0.17, NEW = 0.028;
/** Largest and smallest spot of soot under a blast, HU. */
const SOOT = [52, 14] as const, PIT = 130;
/** Whose shot it is, if not the player's: where the muzzle is and how the body moves. */
export interface Muzzle { p: V3; v: V3 }
/** Beyond this distance a hit is a few pixels, HU. */
const FAINT = 1400, MOST_LIGHTS = 4;
/** Drops that run over the rim of a fountain in a second, and seconds between the rings that they make in its basin. */
const DROPS = 110, RING = 1.1;
/** Embers and smoke that a fire sends up in a second while all of it burns; sparks of a rag; how large the ground is scorched under one flame, HU, and under every which. */
const EMBERS = 26, WICK = 34, SCORCH = 34, SPARSE = 3;
/** The water of a fountain: drops and seconds that are still due. */
interface Run { s: Spring; drops: number; ring: number; light?: RGB }

export class Effects {
  readonly parts: Particles; readonly marks: Marks; readonly cases: Cases; private view: EffectsView; private glass: GlassView; private signs: SignView; private g: GameRenderer; private stage: Stage; private first: FirstPerson; private dummies: DummyView; private r = new Rng(77); private loose = new Loose(); private ripples = new Ripples(RINGS); private t = 0; private much: number; private flashes: Flash[] = []; private runs: Run[]; private lights: PointLight[] = []; private sun: V3; private sunLight: RGB; /** Fires that are seen: embers that are due, and how many flames have left their mark. */ private burning = new Map<Blaze, { due: number; done: Set<number>; light: RGB }>(); private rag = 0;
  constructor(g: GameRenderer, layer: LayerOf, stage: Stage, first: FirstPerson, dummies: DummyView, ring: (k: CaseKind, p: V3, speed: number, surface: number) => void) {
    const { game } = stage; this.g = g; this.stage = stage; this.first = first; this.dummies = dummies; this.much = g.q.particles; this.parts = new Particles(Math.round(900 * this.much)); this.marks = new Marks(Math.round(320 * Math.max(0.5, this.much))); this.cases = new Cases(game.world, Math.round(36 * Math.max(0.4, this.much)), ring);
    this.view = new EffectsView(g, layer, this.parts, this.marks, this.cases); this.runs = game.map.springs.map((s) => ({ s, drops: 0, ring: 0 })); this.glass = new GlassView(g, game.map, this.ripples.data); this.signs = new SignView(g, game.map); const s = g.shared.uSunDir!.value as V3, e = game.map.meta.env; this.sun = v3(s.x, s.y, s.z); this.sunLight = [e.sunColor[0] * e.sunPower, e.sunColor[1] * e.sunPower, e.sunColor[2] * e.sunPower];
  }
  private get game(): Session { return this.stage.game; }
  /** How much of something is worth showing at a distance from the eyes. */
  private share(p: V3): number { const d = this.off(p); return d < FAINT / 2 ? 1 : d < FAINT ? 0.5 : 0.2; }
  /** Radiance of a white cloud at a point: light from all sides and, in the open, the sun. */
  private light(p: V3): RGB { const s = this.g.irradiance(p.x, p.y, p.z), k = this.game.world.visible(p, ma(p, this.sun, 3000)) ? 0.2 : 0; return [s[0]! / Math.PI + this.sunLight[0] * k, s[4]! / Math.PI + this.sunLight[1] * k, s[8]! / Math.PI + this.sunLight[2] * k]; }
  private ground(p: V3): number { const t = this.game.world.ray(p, v3(p.x, p.y, p.z - 400), MASK.SHOT); return t.hit ? t.end.z : p.z - 400; }

  /** `by` tells about the weapon when it is somebody else's. */
  shot(w: WeaponDef, flights: readonly Flight[], tracer: boolean, by: Muzzle | null = null): void {
    if (once(w)) { this.arcs.push({ from: () => by?.p ?? this.first.muzzle, to: { ...flights[0]!.end }, left: ARC, due: 0 }); return; }
    const m = by?.p ?? this.first.muzzle, s = by?.v ?? this.first.vel, d = flights[0]!.dir, scoped = !by && this.first.scope > 0.5; if (!scoped) { muzzleFire(m, d, s, w.fx.flash, w.fx.smoke, this.light(m), this.r, this.much * (by ? this.share(m) : 1), this.parts.add); if (w.fx.flash > 0) this.flashes.push({ p: ma(m, d, 10), power: w.fx.flash, age: 0, life: 0.05, far: 330, tint: FIRE }); }
    if (tracer) { const f = flights[0]!, a = by?.p ?? this.first.tracerFrom, l = sub(f.end, a), len = Math.hypot(l.x, l.y, l.z); if (len > 250) { const k = TRACER.speed / len; this.parts.add({ kind: KIND.STREAK, p: ma(a, l, 30 / len), v: v3(l.x * k, l.y * k, l.z * k), size: 0.42, life: Math.max(0.02, (len - 30) / TRACER.speed), color: [15, 9.5, 4], alpha: 0, trail: TRACER.length / TRACER.speed, rise: 0 }); } }
    let budget = 26; for (const f of flights) for (const i of f.impacts) if (budget-- > 0) this.impact(i.p, i.n, f.dir, i.surface, i.kind === 'body' ? i.body! : 0, flights.length > 1 ? 0.45 : i.kind === 'exit' ? 0.7 : 1, i.kind, w, i.wet);
  }
  /** A bolt or pump throws its case only when it is worked. */
  eject(w: WeaponDef): void { if (this.first.scope > 0.5) return; const o = this.first.port; this.cases.eject(w.fx.case, o.p, o.d, this.first.vel, this.r); }
  /** The same for somebody else. */
  ejectAt(w: WeaponDef, o: { p: V3; d: V3 }, v: V3): void { this.cases.eject(w.fx.case, o.p, o.d, v, this.r); }

  private impact(p: V3, n: V3, dir: V3, surface: number, body: number, much: number, kind: Impact['kind'], w: WeaponDef, wet = false): void {
    much *= this.share(p); if (kind === 'water') { this.splash(p, much * (0.6 + 0.25 * Math.min(2, w.penetration))); return; } // under water no dust rises
    if (!wet) hitDust(surface, p, n, kind === 'exit' ? v3(-dir.x, -dir.y, -dir.z) : dir, this.light(ma(p, n, 4)), this.r, this.much * much, this.parts.add, this.ground(ma(p, n, 2)), this.loose.take(p, this.t));
    if (body) { this.dummies.hole(body, p, dir, 0.42 + 0.1 * Math.min(2, w.penetration)); return; } const m = markOf(surface); if (m !== null && kind !== 'glass') this.marks.add(p, n, m, (surfaceName(surface) === 'metal' ? 1.5 : 2.1) * (0.8 + 0.18 * w.penetration) * this.r.range(0.85, 1.2) * (kind === 'exit' ? 1.25 : 1) * (w.pellets > 1 ? 0.75 : 1), m === MARK.WOOD ? this.r.range(-0.15, 0.15) : this.r.range(0, 6.28));
  }
  /** Something goes into a pool at `p`; `power` 1 is a rifle bullet. */
  splash(p: V3, power: number): void { splash(p, this.light(v3(p.x, p.y, p.z + 6)), this.r, this.much, power, this.parts.add); this.ripples.add(p.x, p.y, Math.min(1.4, 0.35 + power * 0.65)); }
  /** Somebody moves through a pool. */
  wade(power: number, p: V3 = this.game.player.pos): void { const w = this.game.map.waters.find((q) => p.x > q.x0 && p.x < q.x1 && p.y > q.y0 && p.y < q.y1); if (w) this.splash(v3(p.x, p.y, w.z), power); }
  /** The blade meets a wall or a dummy. */
  cut(p: V3, n: V3, surface: number, body: boolean): void { hitDust(surface, p, n, v3(-n.x, -n.y, -n.z), this.light(ma(p, n, 4)), this.r, this.much * 0.6, this.parts.add, this.ground(ma(p, n, 2))); if (!body && markOf(surface) !== null) this.marks.add(p, n, MARK.CUT, 3.4, this.r.range(-0.7, 0.7)); }
  pane(i: number, p: V3, dir: V3): void { this.glass.open(i); const c = this.game.map.glass[i]!.corners; breakPane(c, dir, p, this.light(ma(p, dir, -6)), this.r, this.much, this.ground(ma(p, dir, 12)), this.parts.add); }
  /** A grenade goes off. */
  burst(w: WeaponDef, p: V3): void {
    const { world, map } = this.game, blinds = w.grenade!.trigger === 'time', up = v3(p.x, p.y, p.z + 4), l = this.light(v3(p.x, p.y, p.z + 14)), floor = this.ground(up), k = Math.max(0.7, this.much) * Math.max(0.6, this.share(p)), pool = world.contentsAt(p) & C.WATER ? map.waters.find((q) => p.x > q.x0 && p.x < q.x1 && p.y > q.y0 && p.y < q.y1) : undefined; if (pool) this.splash(v3(p.x, p.y, pool.z), w.damage ? 6 : 2);
    if (w.grenade!.trigger === 'lure') { if (!pool) this.puff(p, 0, 1.1); this.pretend(p, 0.55); }
    else if (w.grenade!.trigger === 'impact') { if (!pool) smash(p, l, this.r, k, floor, this.parts.add); this.flashes.push({ p: v3(p.x, p.y, p.z + 20), power: 2.6, age: 0, life: 0.3, far: 520, tint: FIRE }); }
    else if (w.damage) { if (!pool) { explode(p, l, this.r, k, floor, this.parts.add); this.soot(up); } this.flashes.push({ p: v3(p.x, p.y, p.z + 24), power: 9, age: 0, life: 0.17, far: 950, tint: FIRE }); }
    else if (blinds) { glare(p, l, this.r, k, floor, this.parts.add); this.flashes.push({ p: v3(p.x, p.y, p.z + 24), power: 22, age: 0, life: 0.13, far: 1500, tint: WHITE }); } else if (!pool) this.puff(p, 0, 0.9);
  }
  /** A decoy fires: a small flame leaps out of the thing that lies there. */
  pretend(p: V3, power = 0.24): void { const a = this.r.range(0, 6.283), up = v3(p.x, p.y, p.z + 3); muzzleFire(up, v3(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.8), v3(), power, power, this.light(v3(p.x, p.y, p.z + 10)), this.r, this.much * this.share(p), this.parts.add); this.flashes.push({ p: v3(p.x, p.y, p.z + 12), power: power * 3, age: 0, life: 0.05, far: 210, tint: FIRE }); }
  /** The bomb goes off. */
  erupt(p: V3): void { const up = v3(p.x, p.y, p.z + 6), l = this.light(v3(p.x, p.y, p.z + 40)); erupt(p, l, this.r, Math.max(0.6, this.much), this.ground(up), this.parts.add); this.soot(up, PIT); this.flashes.push({ p: v3(p.x, p.y, p.z + 70), power: 30, age: 0, life: 0.55, far: 2800, tint: FIRE }); }
  /** It lights up its surroundings with every beep. */
  blink(p: V3): void { this.flashes.push({ p: v3(p.x, p.y, p.z + 12), power: 0.9, age: 0, life: 0.13, far: 190, tint: EMBER }); }
  /** Soot on the ground, only as large as the ground is even and free around it. */
  private soot(p: V3, most: number = SOOT[0]): void {
    const { world } = this.game, t = world.ray(p, v3(p.x, p.y, p.z - 60), MASK.SHOT); if (!t.hit || t.normal.z < 0.7 || t.contents & C.WATER) return; const n = { ...t.normal }, at = { ...t.end }, over = ma(at, n, 4); let size = most;
    const holds = (a: number): boolean => { const q = v3(over.x + Math.cos(a) * size * 0.85, over.y + Math.sin(a) * size * 0.85, over.z), h = world.visible(over, q) && world.ray(q, v3(q.x, q.y, q.z - 9), MASK.SHOT); return !!h && h.hit; }; while (size > SOOT[1] && ![0, 1, 2, 3, 4, 5, 6, 7].every((i) => holds((i * Math.PI) / 4))) size *= 0.72; this.marks.add(at, n, MARK.SOOT, size, this.r.range(0, 6.28));
  }
  /** Puts one of everything in front of the eyes. */
  rehearse(): void { const c = this.first.cam, f = forwardVec(c.pitch, c.yaw), p = ma(c, f, 60), n = v3(-f.x, -f.y, -f.z); for (const kind of Object.values(KIND)) this.parts.add({ kind, p, v: v3(), size: 1, life: 9, color: [1, 1, 1] }); for (const m of Object.values(MARK)) this.marks.add(p, n, m, 2, 0); for (const k of ['pistol', 'magnum', 'rifle', 'long', 'shell'] as const) this.cases.eject(k, p, n, v3(), this.r); }
  /** Takes away every trace of what happened. */
  clear(): void { this.ripples.clear(); this.parts.clear(); this.marks.clear(); this.cases.clear(); this.glass.close(); this.dummies.clear(); this.flashes.length = this.arcs.length = 0; this.burning.clear(); }
  /** Dust from under something that falls or lands. */
  puff(p: V3, surface: number, power: number): void { const l = this.light(v3(p.x, p.y, p.z + 6)), c: RGB = ['sand', 'dirt', 'grass'].includes(surfaceName(surface)) ? [0.6, 0.48, 0.32] : [0.52, 0.47, 0.4]; for (let i = Math.round(9 * this.much * Math.min(1.6, power)); i > 0; i--) { const a = this.r.range(0, 6.283), s = this.r.range(25, 85) * power; this.parts.add({ p: v3(p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5, p.z + 1), v: v3(Math.cos(a) * s, Math.sin(a) * s, this.r.range(4, 22)), size: this.r.range(2, 4), grow: this.r.range(9, 18), life: this.r.range(0.5, 1.1), color: [c[0] * l[0], c[1] * l[1], c[2] * l[2]], alpha: this.r.range(0.12, 0.26), drag: 3.4, spin: this.r.range(-1, 1), rise: 0.12 }); } }

  /** Fountains run as long as somebody is near enough to see it. */
  private run(dt: number): void {
    for (const q of this.runs) {
      const { p, r, low } = q.s; if (this.off(p) > FAINT) continue; const light = (q.light ??= this.light(v3(p.x + r + 6, p.y, p.z + 4))); q.drops += dt * DROPS * this.much * this.share(p); for (; q.drops > 1; q.drops--) trickle(q.s, light, this.r, this.parts.add);
      if ((q.ring -= dt) > 0) continue; q.ring = RING; const a = this.r.range(0, 6.283), x = p.x + Math.cos(a) * (r + 5), y = p.y + Math.sin(a) * (r + 5); if (this.game.world.contentsAt(v3(x, y, low - 1)) & C.WATER) this.ripples.add(x, y, 0.2);
    }
  }
  /** Fires send up embers and scorch the ground; bottles on their way and in the hand burn with a little flame. */
  private burn(dt: number): void {
    const { air } = this.game; for (const f of this.burning.keys()) if (!air.fires.includes(f)) this.burning.delete(f);
    for (const f of air.fires) {
      const b = this.burning.get(f) ?? { due: 0, done: new Set<number>(), light: this.light(v3(f.pos.x, f.pos.y, f.pos.z + 40)) }; this.burning.set(f, b); f.cells.forEach((c, i) => { if (i % SPARSE || b.done.has(i) || f.tall(c) < 0.4) return; b.done.add(i); this.soot(v3(c.p.x, c.p.y, c.p.z + 6), SCORCH * this.r.range(0.8, 1.25)); });
      if (this.off(f.pos) > FAINT * 1.4) continue; b.due += dt * EMBERS * f.heat * this.much * this.share(f.pos); for (; b.due > 1; b.due--) { const c = this.r.pick(f.cells); if (f.tall(c) > 0.3) embers(c.p, b.light, this.r, this.much, c.p.z, this.parts.add); }
    }
    const hand = this.first.flame, lit = air.shells.filter((s) => s.w.id === 'molotov'); if (!hand && !lit.length) { this.rag = 0; return; } this.rag += dt * WICK; for (; this.rag > 1; this.rag--) for (const s of lit) wick(s.body.pos, WHITE, this.r, 1, -Infinity, (g) => this.parts.add({ ...g, size: g.size! * 3, life: g.life! * 1.6 }));
    const wave = 1 + 0.18 * Math.sin(this.t * 19) + 0.1 * Math.sin(this.t * 43); if (hand) this.little.push({ p: hand, power: 0.05 * wave, far: 130, tint: FIRE }); for (const s of lit) this.little.push({ p: { ...s.body.pos }, power: 0.35 * wave, far: 260, tint: FIRE });
  }
  private little: Glow[] = []; private arcs: { from: () => V3; to: V3; left: number; due: number }[] = [];
  /** The spark of a stun gun, which looks for a new way all the time. */
  private crackle(dt: number): void { for (const a of this.arcs) { a.left -= dt; if ((a.due -= dt) > 0) continue; a.due = NEW; const p = a.from(); bolt(p, a.to, this.r, this.much * this.share(p), this.parts.add); this.little.push({ p: v3((p.x + a.to.x) / 2, (p.y + a.to.y) / 2, (p.z + a.to.z) / 2 + 4), power: this.r.range(0.5, 1), far: 300, tint: SPARK }); } this.arcs = this.arcs.filter((a) => a.left > 0); }
  frame(dt: number): void {
    this.t += dt; this.run(dt); this.little.length = 0; this.burn(dt); this.parts.step(dt); this.crackle(dt); this.ripples.step(dt); for (let t = dt; t > 1e-6; t -= 1 / 60) this.cases.step(Math.min(t, 1 / 60)); this.lights.length = 0;
    // the graphics card takes few lights, so the nearest count
    this.flashes = this.flashes.filter((f) => f.age <= f.life); const all: Glow[] = [...this.flashes.map((f) => ({ ...f, power: (1 - f.age / (f.life * 1.2)) * f.power })), ...this.game.air.fires.flatMap((f) => { const g = glowOf(f, this.t); return g ? [{ ...g, tint: FIRE }] : []; }), ...this.little]; for (const f of this.flashes) f.age += dt;
    if (all.length > MOST_LIGHTS) all.sort((a, b) => this.off(a.p) / a.far - this.off(b.p) / b.far).splice(MOST_LIGHTS); for (const { p, power: k, far, tint: [r, g, b] } of all) this.lights.push({ x: p.x, y: p.y, z: p.z, radius: far, r: r * k, g: g * k, b: b * k }); this.g.setLights(this.lights);
  }
  private off(p: V3): number { const c = this.first.cam; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); }
  draw(veil?: (p: V3) => number): void { this.view.update(this.first.cam, veil); }
  dispose(): void { this.view.dispose(); this.glass.dispose(); this.signs.dispose(); }
}
