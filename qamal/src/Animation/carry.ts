/** How other people hold a weapon: the same motions as in the player's own hands, only drawn closer to the shoulder. */
import { HOLDS } from '../Models/weapons/holds.ts';
import { weapon, isWeapon, type WeaponDef } from '../Weapons/defs.ts';
import { idleClip } from './clips.ts';
import { ViewModel } from './viewmodel.ts';

/** How the body stands behind a weapon: turned sideways with a long one, square with a pistol. */
export type Way = 'long' | 'short' | 'blade';
export const wayOf = (id: string): Way => { const w: WeaponDef | null = isWeapon(id) ? weapon(id) : null; return !w || (w.slot > 2 && w.class !== 'taser') ? 'blade' : w.slot === 1 ? 'long' : 'short'; };
/** Where the weapon lies against the player's own view of it: forward, left, up. */
export function shiftOf(id: string): [number, number, number] {
  const way = wayOf(id), r = HOLDS[id]?.rest ?? [12, -5, -6, 0, 0, 0];
  if (way === 'long') return [6.6 - r[0], -4.3 - r[1], -4.6 - r[2]]; return way === 'short' ? [17.4 - r[0], -0.6 - r[1], -3.6 - r[2]] : [-1.5, 0.4, -1];
}
const still = new Map<string, ViewModel>();
/** The weapon at rest in the hands, in the space of the eyes: forward, left, up. */
export function carry(id: string): ViewModel {
  let v = still.get(id); if (v) return v; v = new ViewModel(); v.setWeapon(id, idleClip(!!HOLDS[id]?.fore)); v.offset = shiftOf(id);
  v.update({ yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: 0 }); still.set(id, v); return v;
}
