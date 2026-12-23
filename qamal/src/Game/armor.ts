/** What vest and helmet hold back. */
import { MONEY } from '../Config/index.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import type { WeaponDef } from '../Weapons/defs.ts';

export interface Shield { /** 0..100; also what the helmet lives on. */ armor: number; helmet: boolean }
/** Does it cover this part of the body? */
export const covers = (s: Shield, group: HitGroup): boolean => s.armor > 0 && (group === 'head' ? s.helmet : group !== 'leg');
/** Health and armor that a hit takes. Without a weapon it was a fall. */
export function absorb(s: Shield, damage: number, group: HitGroup, w: WeaponDef | null): { health: number; armor: number } {
  if (!w || w.armor >= 1 || !covers(s, group)) return { health: Math.round(damage), armor: 0 }; const wears = (damage * (1 - w.armor)) * MONEY.wear;
  return wears > s.armor ? { health: Math.round(damage - s.armor / MONEY.wear), armor: s.armor } : { health: Math.round(damage * w.armor), armor: Math.round(wears) };
}
