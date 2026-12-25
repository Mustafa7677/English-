/** Names for sounds, such as "step:stone", and how each is made. */
import type { CaseKind } from '../Effects/cases.ts';
import { hashString, Rng } from '../Engine/random.ts';
import { SURFACES, type SurfaceName } from '../Physics/surfaces.ts';
import { weapon } from '../Weapons/defs.ts';
import { STRINGS, TUNE_KEYS } from './tune.ts';
import { beep, blast, brass, clink, dryClick, flare, handling, HANDLING, hurt, pluck, RATE, ringing, shatter, shot, step, strike, thud, tick, type HandlingSound, type Wave } from './synth.ts';

/** Several recordings of one sound keep repetition from being noticed. */
const COUNT: Record<string, number> = { shot: 3, step: 5, strike: 4, hand: 2, brass: 4, shatter: 2, thud: 2, clink: 3, blast: 2, flare: 2 };
export const variants = (key: string): number => COUNT[key.split(':')[0]!] ?? 1;

/** Strings of the dombra struck one after another: pitch (Hz), start (s), length (s), loudness. */
function strum(r: Rng, level: number, ...notes: readonly (readonly [number, number, number, number])[]): Wave { const o: Wave = new Float32Array(Math.ceil(Math.max(...notes.map((n) => n[1] + n[2])) * RATE)); for (const [f, at, d, a] of notes) { const w = pluck(f, d, 0.55, r), s = Math.round(at * RATE); for (let i = 0; i < w.length && s + i < o.length; i++) o[s + i]! += w[i]! * a; } let m = 1e-9; for (const x of o) m = Math.max(m, Math.abs(x)); for (let i = 0; i < o.length; i++) o[i]! *= level / m; return o; }
const D = 146.83, G = 196;

export function compose(key: string, n: number): Wave {
  const [kind, a = '', b = ''] = key.split(':') as [string, string?, string?], r = new Rng(hashString(key) + n * 7919);
  switch (kind) {
    case 'shot': return shot(weapon(a).sound, r);
    case 'step': return step(a as SurfaceName, r);
    case 'strike': return strike(a as SurfaceName, r);
    case 'hand': return handling(a as HandlingSound, r);
    case 'brass': return brass(a as CaseKind, b === 'hard', r);
    case 'shatter': return shatter(r);
    case 'thud': return thud(r);
    case 'clink': return clink(a === 'hard', r);
    case 'blast': return blast(a === 'he' ? 'he' : a === 'flash' ? 'flash' : a === 'resonator' ? 'bomb' : a === 'incendiary' || a === 'decoy' ? 'pop' : 'smoke', r);
    case 'flare': return flare(r);
    case 'beep': return beep(r);
    case 'go': return strum(r, 0.5, [D * 2, 0, 0.35, 0.9], [D * 3, 0.09, 0.6, 1]);
    case 'planted': return strum(r, 0.6, [D, 0, 0.6, 1], [D * 1.189, 0.16, 0.6, 1], [D, 0.32, 1.1, 1], [D / 2, 0.33, 1.3, 0.8]);
    case 'round': return a === 'ours' ? strum(r, 0.62, [G, 0, 0.6, 0.9], [D * 2, 0.13, 0.6, 1], [G * 2, 0.26, 1.2, 1], [D * 4, 0.3, 1.2, 0.6]) : strum(r, 0.56, [G * 0.944, 0, 0.7, 0.9], [D, 0.2, 0.8, 1], [G / 2, 0.42, 1.4, 1]);
    case 'ringing': return ringing(r);
    case 'dry': return dryClick(r);
    case 'hurt': return hurt(r);
    case 'hit': return tick(a === 'head', r);
    case 'kill': return a === 'head' ? strum(r, 0.7, [G * 2, 0, 0.5, 0.8], [D * 4, 0.055, 0.6, 1], [G * 4, 0.11, 0.7, 0.7]) : strum(r, 0.62, [D * 2, 0, 0.4, 0.9], [G * 2, 0.055, 0.55, 1]);
    case 'spawn': return strum(r, 0.55, [D, 0, 1.1, 1], [G, 0.03, 1.1, 1], [D * 2, 0.062, 1.2, 0.8], [G * 2, 0.095, 1.2, 0.7]);
    case 'died': return strum(r, 0.6, [G / 2, 0, 1.4, 1], [D / 2, 0.22, 1.6, 1]);
    case 'mark': return a === 'foe' ? strum(r, 0.5, [G * 3, 0, 0.22, 1], [G * 3, 0.1, 0.4, 0.9]) : strum(r, 0.45, [D * 4, 0, 0.45, 1], [D * 6, 0.012, 0.3, 0.35]);
    case 'word': return strum(r, 0.35, [G * 2, 0, 0.09, 1], [D * 4, 0.045, 0.14, 0.8]);
    case 'string': return pluck(STRINGS[+a]!, 1.9, 0.4, r);
    case 'press': return strum(r, 0.5, [D * 2, 0, 0.3, 1]);
    case 'hover': return strum(r, 0.3, [G * 4, 0, 0.08, 1]);
    default: throw new Error(`Unknown sound "${key}"`);
  }
}
/** What a session will need soon: made before it begins, so nothing has to be computed at the first shot. */
export const STARTERS = (loadout: readonly string[]): string[] => [
  ...loadout.filter((id) => weapon(id).slot < 3).map((id) => `shot:${id}`), 'dry', 'hurt', 'hit:body', 'hit:head', 'kill:body', 'kill:head', 'spawn', 'died', 'press', 'hover', ...TUNE_KEYS, 'shatter', 'thud', 'beep', 'go', 'mark:place', 'mark:foe', 'word', 'planted', 'round:ours', 'round:theirs', 'blast:resonator', 'flare', 'blast:incendiary', ...loadout.filter((id) => weapon(id).grenade && id !== 'molotov').map((id) => `blast:${id}`), 'clink:hard', 'clink:soft', 'ringing',
  ...SURFACES.flatMap((s) => [`step:${s}`, `strike:${s}`]), ...HANDLING.map((h) => `hand:${h}`), ...['pistol', 'magnum', 'rifle', 'long', 'shell'].flatMap((k) => [`brass:${k}:hard`, `brass:${k}:soft`]),
];
