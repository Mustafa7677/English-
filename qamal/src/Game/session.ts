/** What every kind of play has in common: practice alone, a match with bots, a match with friends. The screen and the loudspeakers know only this. */
import type { MapData } from '../Maps/types.ts';
import type { Look } from '../Models/wear.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { V3 } from '../Physics/vec.ts';
import type { MoveState } from '../Player/moveState.ts';
import type { MoveEvent } from '../Player/movement.ts';
import type { ArmsEvent, ArmsState } from '../Weapons/arms.ts';
import type { Flight, HitGroup } from '../Weapons/ballistics.ts';
import type { WeaponDef } from '../Weapons/defs.ts';
import type { Launch } from '../Weapons/lob.ts';
import type { Airborne, AirEvent } from './airborne.ts';
import type { Dummy, DummyEvent } from './dummies.ts';
import type { Reason } from './economy.ts';
import type { Fighter } from './fighter.ts';
import type { LootEvent } from './loot.ts';
import type { Left } from './roll.ts';
import type { SiegeEvent, SiteId } from './siege.ts';
import type { BeaconKind } from './signals.ts';

/** How somebody was brought down: through a wall, through smoke, by somebody who could not see, or with a long rifle without its scope. Bits, so that all of it fits together. */
export const HOW = { WALL: 1, SMOKE: 2, BLIND: 4, BARE: 8 } as const;

/**
 * What people of one side call out to each other. Bots: how they mean to attack, that they go in now or turn to the other site,
 * how many they have seen, or that they keep their guns for the next round. People: where to go, that others come along, stay
 * or help, where an enemy or the bomb is, what is done with the money. And what is answered to that. Pages send the places in
 * this list to each other, so new ones only come at its end.
 */
export const CALLS = ['spread', 'rush', 'storm', 'split', 'feint', 'go', 'turn', 'seen', 'bomb', 'save', 'to', 'follow', 'stay', 'help', 'foe', 'here', 'eco', 'buy', 'force', 'gun', 'take', 'thanks', 'welcome', 'yes', 'busy', 'poor'] as const;
export type Call = (typeof CALLS)[number];
/** Something that has been said; `n`: how many it is about, `p`: the place that is meant. */
export interface Word { who: Fighter; what: Call; site: SiteId | null; n: number; p: V3 }

/** What the player asks for in one tick. */
export interface Command { buttons: number; /** Went down since the last tick. */ pressed: number; yaw: number; pitch: number; /** Weapon slot. */ select: number | null; /** Where a bullet goes, wherever view and weapon point; asked only when one is fired. */ sure?: (() => Aim) | null; /** How a grenade leaves the hand, asked only when one does; null for the usual way. */ lob?: ((w: WeaponDef, power: number) => Launch | null) | null }
/** Degrees; pitch grows downward. */
export interface Aim { yaw: number; pitch: number }
/** The blade met something. */
export type CutEvent = { type: 'cut'; p: V3; n: V3; surface: number; body: boolean };
export type GameEvent = MoveEvent | ArmsEvent | DummyEvent | CutEvent | AirEvent | SiegeEvent | LootEvent
  | { type: 'shot'; w: WeaponDef; flights: Flight[]; tracer: boolean }
  /** The player hit somebody or something. */ | { type: 'hit'; id: number; group: HitGroup; damage: number; killed: boolean; p: V3; /** It was somebody of their own side. */ mate?: boolean }
  | { type: 'glass'; pane: number; p: V3; dir: V3 }
  /** `from`: where the one who did it stands. */ | { type: 'hurt'; amount: number; from?: V3 } | { type: 'died'; /** The grenade that did it; null for a fall from high up. */ w: WeaponDef | null } | { type: 'spawn' } /** All is as in the beginning. */ | { type: 'restart' }
  /** Somebody else does something. */ | { type: 'person'; who: Fighter; e: GameEvent }
  /** Somebody falls; `dir` is where the last hit pushes. */ | { type: 'kill'; who: Fighter; by: Fighter | null; w: WeaponDef | null; head: boolean; dir: V3; /** Who else has helped. */ aid: Fighter | null; /** Bits of HOW. */ how: number }
  | { type: 'revive'; who: Fighter } | { type: 'round'; phase: 'play' | 'end' } /** One side of a round with the bomb has only one left. */ | { type: 'last'; who: Left }
  /** Somebody calls something out to their own side. */ | ({ type: 'radio' } & Word)
  /** Somebody points at something for their own side. */ | { type: 'beacon'; who: Fighter; kind: BeaconKind; p: V3 }
  /** Somebody in the room has written something, to everybody or to their own side. */ | { type: 'chat'; who: Fighter; text: string; all: boolean }
  /** Somebody who is played here has bought something at the stall, or has given it back. */ | { type: 'bought'; who: Fighter; id: string; back: boolean }
  /** Somebody who is played here has got money, or has lost it; `sum`: what that has really made. */ | { type: 'paid'; who: Fighter; sum: number; why: Reason }
  /** A friend comes into the match or leaves it. */ | { type: 'visit'; who: Fighter; here: boolean };

/** Somebody whom the player may shoot at: where head, chest and feet are, and which way they look. */
export interface Mark { readonly id: number; readonly head: V3; readonly chest: V3; readonly feet: V3; readonly yaw: number }

export interface Session {
  readonly map: MapData; readonly world: CollisionWorld; readonly player: MoveState; readonly arms: ArmsState; readonly dummies: readonly Dummy[]; /** Everybody except the player. */ readonly people: readonly Fighter[];
  /** Grenades on their way, and smoke. */ readonly air: Airborne; /** Seconds until the player sees again after a flash. */ readonly blind: number; /** Share of a flash that reaches the eyes of the player. */ shade: number;
  /** The guns of those who fall lie on the ground for others. */ readonly drops?: boolean;
  /** Whose clothes the player wears. */ readonly look: Look; readonly hp: number; /** Seconds until the next life, 0 while alive. */ readonly dead: number; readonly spawnYaw: number; /** How far a shot fired now may stray, degrees. */ readonly cone: number;
  emit: (e: GameEvent) => void; /** Everybody who stands and can be hurt, but nobody of the own side. */ marks(): Mark[];
  tick(c: Command): void; /** Takes a weapon into the hands. */ give(id: string): void; /** Begins anew with the weapons at hand. */ restart(): void;
}
/** Something in the session that others look into; it can be exchanged while the town stays. */
export interface Stage<S extends Session = Session> { readonly game: S }
