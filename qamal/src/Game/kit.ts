/** What everybody has at the beginning of a life: a main weapon and a sidearm of their choice, the blade, and grenades. In some modes the rules choose. */
import { clamp } from '../Physics/vec.ts';
import type { Mode } from './match.ts';

export const GRENADES: readonly string[] = ['he', 'flash', 'smoke'];
export const kitOf = (primary: string, sidearm: string): string[] => [primary, sidearm, 'qanjar', ...GRENADES];

/** The weapons of the arms race in the order in which one gets them; the blade comes last. */
export const LADDER: readonly string[] = ['qarlygash', 'shegirtke', 'borsyq', 'qasqyr', 'sunqar', 'burkit', 'nar', 'qodas', 'ayu', 'jebe', 'naizagai', 'aibalta', 'bodene', 'tulki', 'qanjar'];
/** What the rules give to somebody who has got so far; null in the modes in which everybody takes what they like. */
export function kitFor(mode: Mode, kills: number): string[] | null { if (mode === 'snipers') return ['jebe', 'qanjar']; if (mode !== 'race') return null; const id = LADDER[clamp(kills, 0, LADDER.length - 1)]!; return id === 'qanjar' ? [id] : [id, 'qanjar']; }
/** Everything that the rules may put into somebody's hands in this mode. */
export const issues = (mode: Mode): readonly string[] => (mode === 'race' ? LADDER : kitFor(mode, 0) ?? []);
