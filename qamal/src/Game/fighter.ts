/** Somebody in a match: body, weapons and health. The same for the player, for bots and for friends elsewhere. */
import { carry, wayOf } from '../Animation/carry.ts';
import { BONE, Figure, type Posture } from '../Animation/figure.ts';
import { DT, SHOOT } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import { B } from '../Input/buttons.ts';
import type { Look } from '../Models/person.ts';
import { surfaceId } from '../Physics/surfaces.ts';
import { DEG, len2D, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld, HullBody } from '../Physics/world.ts';
import { eyeHeight, hullHeight, newMoveState, type MoveState } from '../Player/moveState.ts';
import { stepPlayer, type MoveEvent } from '../Player/movement.ts';
import { coneOf, type Stance } from '../Weapons/accuracy.ts';
import { inHand, newArms, speedOf, stepArms, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import type { Shootable } from '../Weapons/ballistics.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import type { Command } from './session.ts';
import type { Receipt } from './shop.ts';

/** Who moves this person: the player here, this page, or another page. */
export type Kind = 'me' | 'bot' | 'far';
/** What somebody has done to another in one life: health taken, and how often they have hit. */
export interface Blows { lost: number; hits: number }
export interface Fighter extends Shootable {
  id: number; name: string; /** 0: on nobody's side. */ team: number; look: Look; kind: Kind; player: MoveState; arms: ArmsState; yaw: number; pitch: number;
  hp: number; /** Seconds until the next life, 0 while alive. */ dead: number; /** Seconds for which nothing hurts. */ safe: number; /** Seconds until they see again after a flash. */ blind: number; /** When health was lost last, seconds of the session. */ hurtAt: number; /** Share of the speed that a bullet has left them, 1 when none has hit them lately. */ slow: number;
  /** The middle of the head as everybody sees it. */ head(): V3; kills: number; /** So many of them by a hit on the head. */ heads: number; deaths: number; /** Lives so far; another number means another place. */ life: number;
  /** Plants or defuses the bomb. */ works: boolean; /** Wants to be rid of the bomb: seconds for which that is still to be said. */ sheds: number; /** The side on which they want to be from the next round on, or 0. */ wish: number;
  // ---- what counts in the mode with the bomb only
  money: number; /** 0..100, what is left of the vest. */ armor: number; helmet: boolean; /** Defuses in half the time. */ tools: boolean; /** What has been bought in this round and may be given back. */ bought: Receipt[]; /** What they have bought in the last round in which they have bought something. */ before: string[]; /** Has bought everything and wants the round to begin. */ ready: boolean; /** Wants a timeout for the own side. */ asks: boolean;
  /** Falls to which they have helped, rounds in which they were the best, health taken from enemies in this match. */ assists: number; stars: number; dealt: number; /** What others have taken from them in this life, by the number of the other. */ harmed: Map<number, Blows>; /** Number of the one whose flash has blinded them last. */ dazed: number;
  /** Rounds in the weapon in hand and beside it, as the page says that plays them; null for whoever is played here. */ rounds: [number, number] | null;
}

export function newFighter(o: Pick<Fighter, 'id' | 'name' | 'team' | 'look' | 'kind'>, loadout: readonly string[]): Fighter {
  const figure = new Figure(), body = { ...o, surface: surfaceId('flesh'), player: newMoveState(), arms: newArms(loadout.map(weapon)), yaw: 90, pitch: 0, hp: 100, dead: 0, safe: 0, blind: 0, hurtAt: -99, slow: 1, kills: 0, heads: 0, deaths: 0, life: 0, works: false, sheds: 0, wish: 0, money: 0, armor: 0, helmet: false, tools: false, bought: [], before: [], ready: false, asks: false, assists: 0, stars: 0, dealt: 0, harmed: new Map<number, Blows>(), dazed: 0, rounds: null as [number, number] | null };
  let posed = ''; const pose = (): void => { const p = f.player.pos, key = `${p.x},${p.y},${p.z},${f.yaw},${f.pitch},${f.player.duck},${f.player.gait},${inHand(f.arms).w.id}`; if (key !== posed) { posed = key; figure.solve(postureOf(f), carry(inHand(f.arms).w.id)); } };
  const f: Fighter = Object.assign(body, {
    head: (): V3 => { pose(); const p = f.player.pos, s = Math.sin(f.yaw * DEG), c = Math.cos(f.yaw * DEG), h = figure.bones[BONE.head]!.point(0.6, 0, 3.6); return v3(p.x + h[0]! * c - h[1]! * s, p.y + h[0]! * s + h[1]! * c, p.z + h[2]!); },
    hit: (a: V3, b: V3): ReturnType<Shootable['hit']> => {
      const p = f.player.pos; if (f.dead > 0 || beside(a, b, p)) return null;
      const s = Math.sin(f.yaw * DEG), c = Math.cos(f.yaw * DEG), into = (q: V3): V3 => { const x = q.x - p.x, y = q.y - p.y; return v3(x * c + y * s, -x * s + y * c, q.z - p.z); };
      pose(); const h = figure.hit(into(a), into(b)); if (h) h.n = v3(h.n.x * c - h.n.y * s, h.n.x * s + h.n.y * c, h.n.z); return h;
    },
  }); return f;
}
/** Does the segment a-b stay clear of everything a body at `p` can reach? */
function beside(a: V3, b: V3, p: V3): boolean { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz, t = l > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z + 34 - a.z) * dz) / l)) : 0, x = a.x + dx * t - p.x, y = a.y + dy * t - p.y, z = a.z + dz * t - p.z - 34; return x * x + y * y + z * z > 56 * 56; }

export function postureOf(f: Fighter): Posture { const s = f.player, y = f.yaw * DEG, c = Math.cos(y), n = Math.sin(y); return { pitch: f.pitch, eye: eyeHeight(s), duck: s.duck, vf: s.vel.x * c + s.vel.y * n, vl: -s.vel.x * n + s.vel.y * c, gait: s.gait, ground: s.onGround || s.onLadder, way: wayOf(inHand(f.arms).w.id) }; }
export const stanceOf = (f: Fighter): Omit<Stance, 'scoped'> => { const s = f.player; return { speed: len2D(s.vel), maxSpeed: speedOf(f.arms), grounded: s.onGround, ladder: s.onLadder, duck: s.duck, sinceLand: Math.max(0, (s.tick - s.landedAt) * DT), landSpeed: Math.abs(s.landedVel.z) }; };
/** How far a shot that somebody fires now may stray, degrees. */
export const strayOf = (f: Fighter): number => coneOf(inHand(f.arms).w, { ...stanceOf(f), scoped: f.arms.zoom > 0 }, f.arms.heat);
/** Rounds in the weapon in somebody's hand, and beside it. */
export const roundsOf = (f: Fighter): [number, number] => { const c = inHand(f.arms); return f.rounds ?? [c.mag, c.reserve]; };
/** Somebody takes health from `o`. A fire is one hit, however long `o` stands in it. */
export function bruise(o: Fighter, by: number, lost: number, w: WeaponDef | null): void { const b = o.harmed.get(by); o.harmed.set(by, { lost: Math.min(100, (b?.lost ?? 0) + lost), hits: (b?.hits ?? 0) + (b && w?.grenade?.trigger === 'impact' ? 0 : 1) }); }
/** Enemies: everybody without a side, and everybody of the other side. */
export const foes = (a: Fighter, b: Fighter): boolean => a !== b && (a.team === 0 || a.team !== b.team);
/** The room somebody takes from others. */
export const roomOf = (f: Fighter): HullBody => { const p = f.player.pos; return { id: f.id, mins: v3(p.x - 14, p.y - 14, p.z), maxs: v3(p.x + 14, p.y + 14, p.z + hullHeight(f.player)) }; };

export interface StepContext { world: CollisionWorld; bodies: HullBody[]; rng: Rng; /** Nobody may move or fire. */ frozen: boolean; /** The hands have something else to do than to hold a weapon. */ busy?: boolean; /** Rounds run out once the reserve is used up. */ scarce?: boolean; emit: (e: MoveEvent | ArmsEvent) => void }
/** One tick of moving and handling weapons. */
export function stepFighter(f: Fighter, c: Command, x: StepContext): void {
  const buttons = x.frozen ? 0 : c.buttons, pressed = x.frozen ? c.pressed & (B.INSPECT | B.RELOAD) : c.pressed; f.slow = Math.min(1, f.slow + (DT * (1 - SHOOT.slowTo)) / SHOOT.slowFor); f.yaw = c.yaw; f.pitch = c.pitch;
  stepPlayer(f.player, { world: x.world, bodies: x.bodies, maxSpeed: speedOf(f.arms) * f.slow, buttons, pressed, yaw: c.yaw, pitch: c.pitch, autoBhop: false, noclip: false, frozen: x.frozen, emit: x.emit });
  if (f.dead <= 0 && !x.busy) stepArms(f.arms, { buttons, pressed, select: c.select, yaw: c.yaw, pitch: c.pitch, sure: c.sure ?? null, rng: x.rng, infinite: !x.scarce, emit: x.emit, stance: stanceOf(f) });
}
