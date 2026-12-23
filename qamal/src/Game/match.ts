/**
 * A match: the player among bots, and friends if a room is open. Everybody comes back a few seconds after a fall; the first
 * to reach the goal wins the round. Knows nothing about screens or networks.
 */
import { CAM, DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { TEAM, type MapData } from '../Maps/types.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import { Brain, LEVELS } from '../Bots/brain.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { B } from '../Input/buttons.ts';
import { widest } from '../Bots/quarters.ts';
import { eyePos, hullHeight, newMoveState, type MoveState } from '../Player/moveState.ts';
import { coneOf } from '../Weapons/accuracy.ts';
import { inHand, newArms, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import type { Flight, HitGroup } from '../Weapons/ballistics.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { launchOf, type Launch } from '../Weapons/lob.ts';
import { chestOf } from './aim.ts';
import { blastOn, dazzleOf, type Airborne, type AirEvent } from './airborne.ts';
import { Arena, equip, issue } from './arena.ts';
import { foes, newFighter, roomOf, stanceOf, stepFighter, type Fighter } from './fighter.ts';
import { kitFor, kitOf } from './kit.ts';
import { BOT_NAMES } from './names.ts';
import type { Command, GameEvent, Mark, Session } from './session.ts';
import { lookOf, Siege, turn } from './siege.ts';

/**
 * Everybody for themselves, two sides, all people together against the bots, or two sides with a bomb. In a race every fall
 * of an enemy gives the next weapon, and snipers all have the same rifle; there, too, everybody is on their own.
 */
export type Mode = 'free' | 'teams' | 'together' | 'bomb' | 'race' | 'snipers';
export const MODES: readonly Mode[] = ['free', 'teams', 'together', 'bomb', 'race', 'snipers'];
/** Are there no sides in this mode? */
export const alone = (m: Mode): boolean => m === 'free' || m === 'race' || m === 'snipers';
export interface Rules { mode: Mode; bots: number; /** Strength of the bots, 0..3. */ level: number; /** Falls of enemies that win a round, in a race the number of weapons; with the bomb: rounds that win the match. */ goal: number }

/** Seconds until the next life, seconds of protection after it, seconds for which the result of a round is shown. */
export const AGAIN = 3, SAFE = 1.6, RESULT = 9;
/** Seconds for which a page repeats that somebody has put the bomb down. */
const SHED = 0.3;
/** Seconds until healing begins, health per second. */
const HEAL_AFTER = 5, HEAL = 14;
/** What bots like to carry; the more often a name stands here, the more often it is seen. */
const TASTE = ['qasqyr', 'qasqyr', 'qasqyr', 'sunqar', 'sunqar', 'sunqar', 'tarlan', 'tarpan', 'tarpan', 'saryshaian', 'saryshaian', 'ara', 'ayu', 'jebe'];
const REST: Command = { buttons: 0, pressed: 0, yaw: 0, pitch: 0, select: null };

export class Match implements Session {
  readonly arena: Arena; readonly map: MapData; readonly world: CollisionWorld; readonly dummies = []; readonly me: Fighter; people: Fighter[] = []; readonly nav: NavMesh | null; rules: Rules;
  time = 0; phase: 'play' | 'end' = 'play'; /** Seconds until the next round, while the result is shown. */ left = 0; /** Who won the round: a person, or the number of a side. */ winner: Fighter | number | null = null;
  spawnYaw = 90; shade = 1; emit: (e: GameEvent) => void = () => {}; /** Bots do nothing. */ asleep = false; /** Decides instead of the bots themselves. */ command: ((f: Fighter) => Command) | null = null; /** The rounds with the bomb, if that is what is played. */ siege: Siege | null = null;
  readonly brains = new Map<Fighter, Brain>(); /** How often bots have set out to each quarter of the town. */ readonly outings: number[] = []; readonly rng: Rng;

  constructor(place: MapData | Arena, loadout: readonly string[], rules: Rules, seed = 1, nav: NavMesh | null = null, name = '') {
    this.arena = place instanceof Arena ? place : new Arena(place); this.map = this.arena.map; this.world = this.arena.world; this.nav = nav; this.rules = { ...rules }; this.rng = new Rng(seed); this.arena.mend(); this.arena.onGlass = (pane, p, dir) => this.emit({ type: 'glass', pane, p, dir });
    this.me = newFighter({ id: this.newId(), name, team: alone(rules.mode) ? 0 : 1, look: 'att', kind: 'me' }, loadout); this.fill(); for (const f of this.all) this.place(f, true); this.arrange(); this.siege?.begin();
  }
  /** The player takes part. */
  protected get present(): boolean { return true; }
  /** This page says how a round goes; in a room only one does. */
  get decides(): boolean { return true; }
  /** Gets ready for the mode that the rules ask for. */
  protected arrange(): void { if (this.rules.mode !== 'bomb') this.siege = null; else this.siege ??= new Siege(this); }
  protected newId(): number { return this.rng.int(1, 0x3fffffff); }
  get all(): Fighter[] { return [this.me, ...this.people]; }
  get player(): MoveState { return this.me.player; } get arms(): ArmsState { return this.me.arms; } get hp(): number { return this.me.hp; } get dead(): number { return this.me.dead; } get blind(): number { return this.me.blind; } get air(): Airborne { return this.arena.air; }
  get cone(): number { const a = this.me.arms; return coneOf(inHand(a).w, { ...stanceOf(this.me), scoped: a.zoom > 0 }, a.heat); }
  /** Falls that each of the two sides has brought about, or the rounds that it has won. */
  get sides(): [number, number] { if (this.siege) return [...this.siege.wins]; const n: [number, number] = [0, 0]; for (const f of this.all) if (f.team) n[f.team - 1]! += f.kills; return n; }
  /** Best first. */
  get table(): Fighter[] { return this.all.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.id - b.id); }

  /** Brings as many bots as the rules want, on the side that has fewer people. */
  fill(): void {
    const mine = this.people.filter((f) => f.kind === 'bot'); for (const f of mine.splice(this.rules.bots)) this.drop(f);
    for (let n = mine.length; n < this.rules.bots; n++) {
      const used = new Set(this.all.map((f) => f.name)), name = this.rng.pick(BOT_NAMES.filter((x) => !used.has(x))) ?? `Бот ${n + 1}`, team = alone(this.rules.mode) ? 0 : this.rules.mode === 'together' ? 2 : this.smaller(), look = team ? lookOf(team) : n % 3 === 1 ? 'att' : 'def';
      const f = newFighter({ id: this.newId(), name, team, look, kind: 'bot' }, kitOf(this.rng.pick(TASTE), this.rng.pick(['tulki', 'torgai', 'susar', 'aibalta']))); f.dead = this.siege ? Infinity : 0.01; this.people.push(f); if (this.nav) this.brains.set(f, new Brain(f, this, this.rng.int(1, 1e9)));
    }
  }
  drop(f: Fighter): void { this.people = this.people.filter((x) => x !== f); this.brains.delete(f); }
  /** The side with fewer people. */
  smaller(): number { const n = [0, 0]; for (const f of this.all) if (f.team) n[f.team - 1]!++; return n[1]! < n[0]! ? 2 : 1; }

  /** A few more places to come back at, so that it can happen in every quarter; one looks to where the view is widest. */
  private elsewhere(): { pos: V3; yaw: number }[] {
    const n = this.nav; if (!n) return []; return Array.from({ length: 12 }, () => { const pos = n.anywhere(this.rng.next(), true); return { pos, yaw: widest(this.world, pos).yaw }; });
  }
  /** Puts somebody on their feet: far from enemies, out of their sight, not where they fell. */
  place(f: Fighter, first = false): void {
    const home = first && f.team ? this.map.spawns.filter((s) => s.team === (f.team === 1 ? TEAM.ATT : TEAM.DEF)) : null, all: { pos: V3; yaw: number }[] = home ?? [...this.map.spawns, ...(this.nav?.spots ?? []).map((s) => ({ pos: v3(s.x, s.y, s.z), yaw: s.yaw })), ...this.elsewhere()], near = this.all.filter((o) => o !== f && o.dead <= 0 && o.life > 0), foe = near.filter((o) => foes(f, o)), was = f.life ? f.player.pos : null;
    const list = all.filter((s) => near.every((o) => Math.hypot(o.player.pos.x - s.pos.x, o.player.pos.y - s.pos.y) > 56)).map((s) => { let d = 1500; for (const o of foe) d = Math.min(d, Math.hypot(o.player.pos.x - s.pos.x, o.player.pos.y - s.pos.y) + Math.abs(o.player.pos.z - s.pos.z)); return { s, k: (d < 600 ? d * 4 - 2000 : d) + this.rng.range(0, 700) - (was && Math.hypot(was.x - s.pos.x, was.y - s.pos.y) < 700 ? 900 : 0) }; }).sort((a, b) => b.k - a.k);
    // a place in sight of an enemy is only taken when everything else is far worse
    let at = list[0]?.s ?? all[0]!, best = -Infinity; if (!home) for (const { s, k } of list) { if (k <= best) break; const e = v3(s.pos.x, s.pos.y, s.pos.z + CAM.standEye), score = foe.some((o) => this.world.visible(e, eyePos(o.player))) ? k - 1800 : k; if (score > best) { best = score; at = s; } }
    f.player = newMoveState(v3(at.pos.x, at.pos.y, at.pos.z + 0.05)); f.yaw = at.yaw; f.pitch = 0; f.hp = 100; f.dead = f.blind = f.sheds = 0; f.works = false; f.safe = SAFE; f.life++; f.arms = newArms(kitFor(this.rules.mode, f.kills)?.map(weapon) ?? f.arms.items.map((i) => i.w)); this.brains.get(f)?.wake(); if (f === this.me) { this.spawnYaw = at.yaw; if (!first) this.emit({ type: 'spawn' }); } else if (!first) this.emit({ type: 'revive', who: f });
  }
  /** The rules choose the weapons, not the player. */
  get issued(): boolean { return kitFor(this.rules.mode, 0) !== null; }
  give(id: string): void { if (!this.issued) equip(this.me.arms, id); }
  marks(): Mark[] { return this.phase === 'end' ? [] : this.people.filter((f) => f.dead <= 0 && f.safe <= 0 && foes(this.me, f)).map((f) => { const p = f.player.pos; return { id: f.id, head: f.head(), chest: v3(p.x, p.y, p.z + chestOf(f)), feet: { ...p }, yaw: f.yaw }; }); }
  /** A new round with a clean table. */
  restart(): void { this.siege?.reset(); this.renew(true); }
  /** Everybody stands at home again, and everything is whole. */
  renew(clean = false): void {
    this.arena.mend(); this.phase = 'play'; this.winner = null; this.left = 0; if (this.siege) { for (const f of this.all) { if (f.wish && f.wish !== f.team) turn(f); f.wish = 0; } if (this.decides) this.siege.balance(); }
    for (const f of this.all) if (f.kind !== 'far') { if (clean) f.kills = f.deaths = 0; f.dead = 1; } this.emit({ type: 'restart' }); for (const f of this.all) if (f.kind !== 'far') { this.place(f, true); if (f === this.me && !this.present) f.dead = Infinity; this.emit(f === this.me ? { type: 'spawn' } : { type: 'revive', who: f }); } this.siege?.begin(); this.emit({ type: 'round', phase: 'play' });
  }

  /** The result has been shown long enough. */
  protected over(): void { this.restart(); }

  tick(c: Command): void {
    this.time += DT; if (this.phase === 'end' && (this.left -= DT) <= 0) this.over();
    this.air.tick(this.onAir); for (const f of this.all) { if (f.kind === 'far') continue; const want = f === this.me ? c : this.asleep ? { ...REST, yaw: f.yaw, pitch: f.pitch } : this.command ? this.command(f) : this.brains.get(f)?.think() ?? { ...REST, yaw: f.yaw, pitch: f.pitch }; this.step(f, want); }
    this.siege?.tick();
  }
  protected step(f: Fighter, c: Command): void {
    if (f.dead > 0) { f.blind = Math.max(0, f.blind - DT); f.dead -= DT; if (f.dead <= 0) { f.dead = 0; this.place(f); } return; }
    const kit = kitFor(this.rules.mode, f.kills); if (kit && kit[0] !== f.arms.items[0]!.w.id) issue(f.arms, kit); // whoever has got further has the next weapon at once
    const s = this.siege, had = f.works; f.works = !!s && s.works(f, (c.buttons & B.USE) !== 0); if (had && !f.works) f.arms.phase = 'none'; f.sheds = s && c.pressed & B.DROP ? SHED : Math.max(0, f.sheds - DT); if (f.works) c = { ...c, buttons: B.DUCK, pressed: 0, select: null };
    const p = f.player.pos, out = this.voice(f), bodies = []; for (const o of this.all) if (o.dead <= 0 && foes(f, o) && Math.abs(o.player.pos.x - p.x) < 120 && Math.abs(o.player.pos.y - p.y) < 120) bodies.push(roomOf(o));
    f.safe = Math.max(0, f.safe - DT); f.blind = Math.max(0, f.blind - DT); stepFighter(f, c, { world: this.world, bodies, rng: this.rng, frozen: this.phase === 'end' || s?.stage === 'ready', busy: f.works, emit: (e) => { out(e); if (e.type === 'falldamage') this.hurt(f, e.amount, null, 'leg', null, v3(0, 0, -1)); else if (e.type === 'fire' || e.type === 'strike') this.use(f, e); else if (e.type === 'toss') this.lob(f, e.w, e.power, c); else if (e.type === 'footstep' && e.loud) this.noise(f, 650); } });
    if (f.player.pos.z < this.map.bounds.z0) this.hurt(f, 1000, null, 'leg', null, v3(0, 0, -1)); if (!s && f.dead <= 0 && f.hp < 100 && this.time - f.hurtAt > HEAL_AFTER) f.hp = Math.min(100, f.hp + HEAL * DT);
  }
  /** Where the events of somebody go. */
  protected voice(f: Fighter): (e: GameEvent) => void { return f === this.me ? this.emit : (e) => this.emit({ type: 'person', who: f, e }); }
  /** Bots prick up their ears. */
  noise(f: Fighter, reach: number): void { for (const [o, b] of this.brains) if (foes(f, o)) b.hear(f, reach); }

  /** A weapon goes off or a blade reaches out. */
  private use(f: Fighter, e: Extract<ArmsEvent, { type: 'fire' | 'strike' }>): void {
    f.safe = 0; const others = this.all.filter((o) => o !== f && o.dead <= 0); this.noise(f, e.type === 'fire' ? 2600 : 200);
    if (e.type === 'fire') { const flights = this.arena.volley(eyePos(f.player), e.dirs, e.w, others); this.voice(f)({ type: 'shot', w: e.w, flights, tracer: e.tracer || (f !== this.me && f.arms.shots % 2 === 0) }); this.land(f, flights, e.w); return; }
    const b = this.arena.slash(eyePos(f.player), f.yaw, f.pitch, e.w, e.stab, others, this.voice(f)); if (b && foes(f, b.body)) this.strike(f, b.body, b.damage, 'chest', e.w, b.dir, b.p);
  }
  /** A grenade leaves somebody's hand. */
  private lob(f: Fighter, w: WeaponDef, power: number, c: Command): void { f.safe = 0; this.toss(f, w, c.lob?.(w, power) ?? launchOf(this.world, eyePos(f.player), f.yaw, f.pitch, power, f.player.vel)); }
  protected toss(f: Fighter, w: WeaponDef, l: Launch): void { this.air.toss(w, l, f, this.onAir); }
  protected readonly onAir = (e: AirEvent): void => { this.emit(e); if (e.type === 'burst') this.burst(e.w, e.p, e.by); };
  /** A grenade goes off: a blast wounds enemies and the thrower, a flash blinds them. Everybody who is played here is blinded here, whoever has thrown it. */
  private burst(w: WeaponDef, p: V3, by: Fighter | null): void {
    if (w.damage) this.arena.blast(p, w.grenade!.radius); if (!by) return;
    for (const o of this.all) {
      if (o.dead > 0 || (o !== by && !foes(by, o))) continue; if (!w.damage) { if (w.grenade!.trigger === 'time' && o.kind !== 'far' && o.safe <= 0) o.blind = Math.max(o.blind, dazzleOf(this.air, p, w, eyePos(o.player), o.yaw, o.pitch) * (o === this.me ? this.shade : 1)); continue; }
      const b = by.kind === 'far' ? null : blastOn(this.world, p, w, o.player.pos, hullHeight(o.player)); if (b) { if (o === by) this.hurt(o, b.damage, by, 'chest', w, b.dir, p); else this.strike(by, o, b.damage, 'chest', w, b.dir, b.p, p); }
    }
  }
  /** Sends one bullet of the weapon in somebody's hands from any point. */
  shoot(f: Fighter, from: V3, dir: V3): void { const w = inHand(f.arms).w, flights = this.arena.volley(from, [dir], w, this.all.filter((o) => o !== f && o.dead <= 0)); this.voice(f)({ type: 'shot', w, flights, tracer: false }); this.land(f, flights, w); }
  /** All pellets of one shot count together. */
  private land(f: Fighter, flights: readonly Flight[], w: WeaponDef): void {
    const sum = new Map<number, { damage: number; group: HitGroup; dir: V3; p: V3 }>(); this.arena.spend(flights, (id, damage, group, dir, p) => { const o = sum.get(id); if (o) { o.damage += damage; if (group === 'head') o.group = group; } else sum.set(id, { damage, group, dir, p }); });
    for (const [id, h] of sum) { const o = this.all.find((x) => x.id === id); if (o && foes(f, o)) this.strike(f, o, h.damage, h.group, w, h.dir, h.p); }
  }
  protected strike(f: Fighter, o: Fighter, damage: number, group: HitGroup, w: WeaponDef, dir: V3, p: V3, from?: V3): void { if (this.phase !== 'play' || o.dead > 0) return; if (f.kind === 'bot') damage = Math.max(1, Math.round(damage * (LEVELS[this.rules.level]?.harm ?? 1))); const safe = o.safe > 0, killed = this.hurt(o, damage, f, group, w, dir, from); if (f === this.me && !safe) this.emit({ type: 'hit', id: o.id, group, damage, killed, p }); }

  /** Takes health. True when that was the last of it. `from`: where it came from, if that is not where `by` stands. */
  hurt(o: Fighter, damage: number, by: Fighter | null, group: HitGroup, w: WeaponDef | null, dir: V3, from?: V3): boolean {
    if (o.dead > 0 || (o.safe > 0 && by) || this.phase !== 'play' || this.siege?.stage === 'ready') return false; o.hp = Math.max(0, o.hp - damage); o.hurtAt = this.time; if (by && by !== o) this.brains.get(o)?.feel(by); if (o === this.me) this.emit({ type: 'hurt', amount: damage, ...(by ? { from: { ...(from ?? by.player.pos) } } : {}) });
    if (o.hp > 0) return false; this.fell(o, by, w, group === 'head', dir); return true;
  }
  protected fell(o: Fighter, by: Fighter | null, w: WeaponDef | null, head: boolean, dir: V3): void {
    o.dead = this.siege ? Infinity : AGAIN; o.deaths++; if (by && by !== o && by.kind !== 'far') by.kills++; if (this.rules.mode === 'race' && by && by !== o && w?.melee && o.kills > 0) o.kills--; // the blade sets back
    this.emit({ type: 'kill', who: o, by, w, head, dir }); if (o === this.me) this.emit({ type: 'died', w }); if (by) this.judge(by);
  }
  /** Has somebody reached the goal? */
  protected judge(by: Fighter): void { if (this.siege) return; const n = by.team ? this.sides[by.team - 1]! : by.kills; if (n >= this.rules.goal && this.phase !== 'end') this.finish(by.team || by); }
  /** Somebody, or a side, has won. */
  finish(winner: Fighter | number): void { this.phase = 'end'; this.left = RESULT; this.winner = winner; this.emit({ type: 'round', phase: 'end' }); }
}
