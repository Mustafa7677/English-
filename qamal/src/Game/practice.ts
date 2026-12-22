/**
 * A practice session on one map: the player, the weapons in hand and dummies to shoot at. Knows nothing about screens
 * or sound; everything worth seeing or hearing leaves through `emit`.
 */
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { TEAM, type MapData } from '../Maps/types.ts';
import type { CollisionWorld, HullBody } from '../Physics/world.ts';
import { len2D, v3, type V3 } from '../Physics/vec.ts';
import { eyePos, newMoveState, type MoveState } from '../Player/moveState.ts';
import { stepPlayer } from '../Player/movement.ts';
import { coneOf, type Stance } from '../Weapons/accuracy.ts';
import { inHand, newArms, speedOf, stepArms, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import type { Flight, HitGroup } from '../Weapons/ballistics.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { Arena, equip } from './arena.ts';
import { bodyOf, hurtDummy, newDummy, resetDummy, stepDummy, type Dummy } from './dummies.ts';
import type { Command, GameEvent, Mark, Session } from './session.ts';
import { SPOTS } from './spots.ts';

export type { Command, GameEvent } from './session.ts';
export interface Stats { shots: number; hits: number; heads: number; kills: number }

/** Rest of the session rules: seconds until a new start, seconds until healing begins, health per second. */
const AGAIN = 1.4, HEAL_AFTER = 4, HEAL = 18;

export class Practice implements Session {
  readonly map: MapData; readonly world: CollisionWorld; readonly arena: Arena; readonly people = []; player: MoveState; arms: ArmsState; readonly dummies: Dummy[]; readonly stats: Stats = { shots: 0, hits: 0, heads: 0, kills: 0 };
  hp = 100; time = 0; spawnYaw = 90; /** Seconds until the next life, 0 while alive. */ dead = 0; emit: (e: GameEvent) => void = () => {};
  /** The reserve never runs out. */ infinite = true;
  private rng: Rng; private hurtAt = -99; private cmd: Command = { buttons: 0, pressed: 0, yaw: 0, pitch: 0, select: null };

  constructor(place: MapData | Arena, loadout: readonly string[], seed = 1) {
    this.arena = place instanceof Arena ? place : new Arena(place); this.map = this.arena.map; this.rng = new Rng(seed); this.world = this.arena.world; this.arena.onGlass = (pane, p, dir) => this.emit({ type: 'glass', pane, p, dir });
    this.dummies = (SPOTS[this.map.meta.id] ?? []).map((s, i) => newDummy(i + 1, s)); this.arms = newArms(loadout.map(weapon)); this.player = newMoveState(); this.spawn();
  }

  private spawn(): void { const all = this.map.spawns.filter((s) => s.team === TEAM.ATT), s = all[this.rng.int(0, all.length - 1)] ?? this.map.spawns[0]!; this.player = newMoveState(v3(s.pos.x, s.pos.y, s.pos.z + 0.05)); this.spawnYaw = s.yaw; this.hp = 100; this.dead = 0; this.emit({ type: 'spawn' }); }
  /** Begins anew with the weapons at hand. */
  restart(): void { Object.assign(this.stats, { shots: 0, hits: 0, heads: 0, kills: 0 }); this.dummies.forEach(resetDummy); this.arena.mend(); this.arms = newArms(this.arms.items.map((i) => i.w)); this.emit({ type: 'restart' }); this.spawn(); }
  give(id: string): void { equip(this.arms, id); }
  marks(): Mark[] { return this.dummies.filter((d) => d.state === 'up').map(({ id, pos: p }) => ({ id, head: v3(p.x, p.y, p.z + 64.7), chest: v3(p.x, p.y, p.z + 49.5) })); }

  tick(c: Command): void {
    this.time += DT; this.cmd = c; for (const d of this.dummies) stepDummy(d, this.world, this.player.pos, this.emit);
    if (this.dead > 0) { this.dead -= DT; if (this.dead <= 0) this.spawn(); return; }
    const s = this.player, near: HullBody[] = []; for (const d of this.dummies) if (Math.abs(d.pos.x - s.pos.x) < 160 && Math.abs(d.pos.y - s.pos.y) < 160) { const b = bodyOf(d); if (b) near.push(b); }
    stepPlayer(s, { world: this.world, bodies: near, maxSpeed: speedOf(this.arms), buttons: c.buttons, pressed: c.pressed, yaw: c.yaw, pitch: c.pitch, autoBhop: false, noclip: false, frozen: false, emit: (e) => { this.emit(e); if (e.type === 'falldamage') this.hurt(e.amount); } });
    if (s.pos.z < this.map.bounds.z0) this.hurt(1000); if (this.dead > 0) return;
    stepArms(this.arms, {
      buttons: c.buttons, pressed: c.pressed, select: c.select, yaw: c.yaw, pitch: c.pitch, sure: c.sure ?? null, rng: this.rng, infinite: this.infinite, emit: (e) => this.onArms(e),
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
    if (e.type === 'fire') { const flights = this.arena.volley(eyePos(this.player), e.dirs, e.w, this.dummies); this.stats.shots++; this.emit({ type: 'shot', w: e.w, flights, tracer: e.tracer }); this.land(flights); } else if (e.type === 'strike') this.strike(e.w, e.stab);
  }
  /** Sends one bullet of the weapon in hand from any point. */
  shoot(from: V3, dir: V3): Flight { const w = inHand(this.arms).w, f = this.arena.volley(from, [dir], w, this.dummies)[0]!; this.emit({ type: 'shot', w, flights: [f], tracer: false }); this.land([f]); return f; }

  /** Consequences of all bullets of one shot: panes break, dummies take the sum of their pellets. */
  private land(flights: readonly Flight[]): void {
    const sum = new Map<number, { damage: number; head: boolean; group: HitGroup; killed: boolean; p: V3 }>();
    this.arena.spend(flights, (id, damage, group, dir, p) => {
      const d = this.dummies.find((x) => x.id === id)!; if (d.state !== 'up' && !sum.has(id)) return; const killed = hurtDummy(d, damage, group, dir), o = sum.get(id); if (o) { o.damage += damage; o.killed ||= killed; o.head ||= group === 'head'; } else sum.set(id, { damage, head: group === 'head', group, killed, p });
    });
    if (sum.size) this.stats.hits++; for (const [id, o] of sum) this.score(id, o.head ? 'head' : o.group, o.damage, o.killed, o.p);
  }
  private score(id: number, group: HitGroup, damage: number, killed: boolean, p: V3): void { if (killed) this.stats.kills++; if (group === 'head') this.stats.heads++; this.emit({ type: 'hit', id, group, damage, killed, p }); }

  private strike(w: WeaponDef, stab: boolean): void {
    const b = this.arena.slash(eyePos(this.player), this.cmd.yaw, this.cmd.pitch, w, stab, this.dummies.filter((d) => d.state === 'up'), this.emit); if (b) this.score(b.body.id, 'chest', b.damage, hurtDummy(b.body, b.damage, 'chest', b.dir), b.p);
  }
}
