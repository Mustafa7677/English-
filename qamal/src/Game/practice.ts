/**
 * A practice session on one map: the player, the weapons in hand and dummies to shoot at. Knows nothing about screens
 * or sound; everything worth seeing or hearing leaves through `emit`.
 */
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { TEAM, type MapData } from '../Maps/types.ts';
import type { HullBody } from '../Physics/world.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { MASK } from '../Physics/surfaces.ts';
import { forwardVec, len2D, ma, v3, type V3 } from '../Physics/vec.ts';
import { eyePos, newMoveState, type MoveState } from '../Player/moveState.ts';
import { stepPlayer, type MoveEvent } from '../Player/movement.ts';
import { coneOf, type Stance } from '../Weapons/accuracy.ts';
import { inHand, newArms, speedOf, stepArms, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import { fly, type Flight, type HitGroup } from '../Weapons/ballistics.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { bodyOf, hurtDummy, newDummy, resetDummy, stepDummy, type Dummy, type DummyEvent } from './dummies.ts';
import { SPOTS } from './spots.ts';

/** What the player asks for in one tick. */
export interface Command { buttons: number; /** Went down since the last tick. */ pressed: number; yaw: number; pitch: number; /** Weapon slot. */ select: number | null }
export type GameEvent = MoveEvent | ArmsEvent | DummyEvent
  | { type: 'shot'; w: WeaponDef; flights: Flight[]; tracer: boolean }
  | { type: 'hit'; id: number; group: HitGroup; damage: number; killed: boolean; p: V3 }
  | { type: 'glass'; pane: number; p: V3; dir: V3 }
  /** The blade met something. */ | { type: 'cut'; p: V3; n: V3; surface: number; body: boolean }
  | { type: 'hurt'; amount: number } | { type: 'died' } | { type: 'spawn' } /** All is as in the beginning. */ | { type: 'restart' };
export interface Stats { shots: number; hits: number; heads: number; kills: number }

/** Rest of the session rules: seconds until a new start, seconds until healing begins, health per second. */
const AGAIN = 1.4, HEAL_AFTER = 4, HEAL = 18;
/** Directions in which a swinging blade looks for something, degrees sideways and down. */
const FAN = [[0, 0], [8, 0], [-8, 0], [0, 9], [16, 3], [-16, 3], [24, 5], [-24, 5]] as const;

export class Practice {
  readonly map: MapData; readonly world: CollisionWorld; player: MoveState; arms: ArmsState; readonly dummies: Dummy[]; readonly stats: Stats = { shots: 0, hits: 0, heads: 0, kills: 0 };
  hp = 100; time = 0; spawnYaw = 90; /** Seconds until the next life, 0 while alive. */ dead = 0; emit: (e: GameEvent) => void = () => {};
  /** The reserve never runs out. */ infinite = true;
  private rng: Rng; private hurtAt = -99; private cmd: Command = { buttons: 0, pressed: 0, yaw: 0, pitch: 0, select: null }; private pane = new Map<number, number>();

  constructor(map: MapData, loadout: readonly string[], seed = 1) {
    this.map = map; this.rng = new Rng(seed); map.glass.forEach((g, i) => { this.pane.set(g.brush, i); map.brushes[g.brush]!.enabled = true; }); this.world = new CollisionWorld(map.brushes);
    this.dummies = (SPOTS[map.meta.id] ?? []).map((s, i) => newDummy(i + 1, s)); this.arms = newArms(loadout.map(weapon)); this.player = newMoveState(); this.spawn();
  }

  private spawn(): void { const all = this.map.spawns.filter((s) => s.team === TEAM.ATT), s = all[this.rng.int(0, all.length - 1)] ?? this.map.spawns[0]!; this.player = newMoveState(v3(s.pos.x, s.pos.y, s.pos.z + 0.05)); this.spawnYaw = s.yaw; this.hp = 100; this.dead = 0; this.emit({ type: 'spawn' }); }
  /** Begins anew with the weapons at hand. */
  restart(): void { Object.assign(this.stats, { shots: 0, hits: 0, heads: 0, kills: 0 }); this.dummies.forEach(resetDummy); for (const g of this.map.glass) this.map.brushes[g.brush]!.enabled = true; this.arms = newArms(this.arms.items.map((i) => i.w)); this.emit({ type: 'restart' }); this.spawn(); }
  /** Takes a weapon into the hands: the one that is carried with the rounds it has left, or a new one in its slot. */
  give(id: string): void {
    const w = weapon(id), a = this.arms, at = a.items.findIndex((x) => x.w.slot === w.slot), i = at < 0 ? a.items.length : at, same = a.items[i]?.w.id === id; if (same && i === a.active) return;
    if (!same) a.items[i] = { w, mag: w.mag, reserve: w.reserve }; if (i !== a.active) a.previous = a.active; a.active = i; a.phase = 'none';
  }

  tick(c: Command): void {
    this.time += DT; this.cmd = c; for (const d of this.dummies) stepDummy(d, this.world, this.player.pos, this.emit);
    if (this.dead > 0) { this.dead -= DT; if (this.dead <= 0) this.spawn(); return; }
    const s = this.player, near: HullBody[] = []; for (const d of this.dummies) if (Math.abs(d.pos.x - s.pos.x) < 160 && Math.abs(d.pos.y - s.pos.y) < 160) { const b = bodyOf(d); if (b) near.push(b); }
    stepPlayer(s, { world: this.world, bodies: near, maxSpeed: speedOf(this.arms), buttons: c.buttons, pressed: c.pressed, yaw: c.yaw, pitch: c.pitch, autoBhop: false, noclip: false, frozen: false, emit: (e) => { this.emit(e); if (e.type === 'falldamage') this.hurt(e.amount); } });
    if (s.pos.z < this.map.bounds.z0) this.hurt(1000); if (this.dead > 0) return;
    stepArms(this.arms, {
      buttons: c.buttons, pressed: c.pressed, select: c.select, yaw: c.yaw, pitch: c.pitch, rng: this.rng, infinite: this.infinite, emit: (e) => this.onArms(e),
      stance: this.stance,
    });
    if (this.hp < 100 && this.time - this.hurtAt > HEAL_AFTER) this.hp = Math.min(100, this.hp + HEAL * DT);
  }
  private get stance(): Omit<Stance, 'scoped'> { const s = this.player; return { speed: len2D(s.vel), maxSpeed: speedOf(this.arms), grounded: s.onGround, ladder: s.onLadder, duck: s.duck, sinceLand: Math.max(0, (s.tick - s.landedAt) * DT), landSpeed: Math.abs(s.landedVel.z) }; }
  /** How far a shot fired now may stray, degrees. */
  get cone(): number { return coneOf(inHand(this.arms).w, { ...this.stance, scoped: this.arms.zoom > 0 }, this.arms.heat); }
  private hurt(amount: number): void { this.hp = Math.max(0, this.hp - amount); this.hurtAt = this.time; this.emit({ type: 'hurt', amount }); if (this.hp <= 0 && this.dead <= 0) { this.dead = AGAIN; this.emit({ type: 'died' }); } }

  private onArms(e: ArmsEvent): void {
    this.emit(e);
    if (e.type === 'fire') { const eye = eyePos(this.player), flights = e.dirs.map((d) => fly(this.world, this.dummies, eye, d, e.w)); this.stats.shots++; this.emit({ type: 'shot', w: e.w, flights, tracer: e.tracer }); this.land(flights); } else if (e.type === 'strike') this.strike(e.w, e.stab);
  }
  /** Sends one bullet of the weapon in hand from any point. */
  shoot(from: V3, dir: V3): Flight { const w = inHand(this.arms).w, f = fly(this.world, this.dummies, from, dir, w); this.emit({ type: 'shot', w, flights: [f], tracer: false }); this.land([f]); return f; }

  /** Consequences of all bullets of one shot: panes break, dummies take the sum of their pellets. */
  private land(flights: readonly Flight[]): void {
    const sum = new Map<number, { damage: number; head: boolean; group: HitGroup; killed: boolean; p: V3 }>();
    for (const f of flights) for (const i of f.impacts) {
      if (i.kind === 'glass') this.smash(i.brush!.id, i.p, f.dir);
      else if (i.kind === 'body') { const d = this.dummies.find((x) => x.id === i.body)!; if (d.state !== 'up' && !sum.has(d.id)) continue; const killed = hurtDummy(d, i.damage, i.group!, f.dir), o = sum.get(d.id); if (o) { o.damage += i.damage; o.killed ||= killed; o.head ||= i.group === 'head'; } else sum.set(d.id, { damage: i.damage, head: i.group === 'head', group: i.group!, killed, p: i.p }); }
    }
    if (sum.size) this.stats.hits++; for (const [id, o] of sum) this.score(id, o.head ? 'head' : o.group, o.damage, o.killed, o.p);
  }
  private score(id: number, group: HitGroup, damage: number, killed: boolean, p: V3): void { if (killed) this.stats.kills++; if (group === 'head') this.stats.heads++; this.emit({ type: 'hit', id, group, damage, killed, p }); }
  private smash(brush: number, p: V3, dir: V3): void { const i = this.pane.get(brush), b = this.world.brushes[brush]!; if (i === undefined || !b.enabled || !this.map.glass[i]!.breakable) return; b.enabled = false; this.emit({ type: 'glass', pane: i, p, dir }); }

  private strike(w: WeaponDef, stab: boolean): void {
    const m = w.melee!, reach = stab ? m.stabRange : m.slashRange, eye = eyePos(this.player); let wall: GameEvent | null = null;
    for (const [y, x] of FAN) {
      const dir = forwardVec(this.cmd.pitch + x, this.cmd.yaw + y), end = ma(eye, dir, reach), t = this.world.ray(eye, end, MASK.SHOT); let near = t.fraction, best: { d: Dummy; n: V3; group: HitGroup } | null = null;
      for (const d of this.dummies) if (d.state === 'up') { const h = d.hit(eye, end); if (h && h.fraction < near) { near = h.fraction; best = { d, n: h.n, group: h.group }; } }
      const p = ma(eye, dir, reach * near);
      if (best) {
        const a = (best.d.yaw * Math.PI) / 180, back = Math.cos(a) * dir.x + Math.sin(a) * dir.y > 0.5, dmg = stab ? (back ? m.stabBack : m.stab) : back ? m.slashBack : m.slash;
        this.emit({ type: 'cut', p, n: best.n, surface: best.d.surface, body: true }); const killed = hurtDummy(best.d, dmg, 'chest', dir); this.score(best.d.id, 'chest', dmg, killed, p); return;
      }
      if (t.hit && !wall) { wall = { type: 'cut', p, n: { ...t.normal }, surface: t.surface, body: false }; if (t.brush) this.smash(t.brush.id, p, dir); }
    }
    if (wall) this.emit(wall);
  }
}
