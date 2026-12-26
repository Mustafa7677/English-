/** Names for sounds, such as "step:stone", and how each is made. */
import type { CaseKind } from '../Effects/cases.ts';
import { hashString, Rng } from '../Engine/random.ts';
import { SURFACES, type SurfaceName } from '../Physics/surfaces.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { STRINGS, TUNE_KEYS } from './tune.ts';
import { ambience, beep, blast, brass, clink, dryClick, flare, handling, HANDLING, hurt, pluck, RATE, ringing, room, shatter, shot, step, strike, thud, tick, type AmbienceKind, type HandlingSound, type RoomKind, type Wave } from './synth.ts';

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
/** One side, or both ears. */
export type Made = Wave | [Wave, Wave];
/** A sound below this share of its loudest cannot be heard, and samples over which it fades out before that. */
const DEAF = 0.001, FADE = 256;
/** Cuts off the end that nobody can hear: it only takes room, and a phone closes a page that takes too much. */
function shorten(m: Made): Made {
  const l = Array.isArray(m) ? m : [m]; let top = 0; for (const w of l) for (const x of w) top = Math.max(top, Math.abs(x)); let n = 0; for (const w of l) { let i = w.length; while (i > n && Math.abs(w[i - 1]!) <= top * DEAF) i--; n = i; }
  n = Math.min(l[0]!.length, n + FADE); if (n === l[0]!.length) return m; const o = l.map((w) => { const c = w.slice(0, n); for (let i = 1; i <= FADE; i++) c[n - i]! *= (i - 1) / FADE; return c; }); return Array.isArray(m) ? (o as [Wave, Wave]) : o[0]!;
}
/** Whatever can be heard, by its name: also the endless sounds of a town ("air:wind") and the answers of its rooms ("room:hall"). */
export function make(key: string, n: number): Made { const [kind, a = ''] = key.split(':') as [string, string?]; return kind === 'air' ? ambience(a as AmbienceKind, new Rng(41)) : shorten(kind === 'room' ? room(a as RoomKind, new Rng(9)) : compose(key, n)); }
/** The voice of a weapon: a shot, or what comes out when it goes off. A blade has none of its own, and a bottle only breaks. */
export const soundsOf = (w: WeaponDef): string[] => (w.grenade ? (w.id === 'molotov' ? [] : [`blast:${w.id}`]) : w.slot < 4 && w.class !== 'melee' ? [`shot:${w.id}`] : []);
/** What a session will need soon: made before it begins, so nothing has to be computed at the first shot. The menu is heard first. */
export const STARTERS = (loadout: readonly string[]): string[] => [
  'press', 'hover', ...TUNE_KEYS, 'air:wind', 'room:court', ...loadout.flatMap((id) => soundsOf(weapon(id))), 'dry', 'hurt', 'hit:body', 'hit:head', 'kill:body', 'kill:head', 'spawn', 'died', 'shatter', 'thud', 'beep', 'go', 'mark:place', 'mark:foe', 'word', 'planted', 'round:ours', 'round:theirs', 'blast:resonator', 'flare', 'clink:hard', 'clink:soft', 'ringing',
  ...SURFACES.flatMap((s) => [`step:${s}`, `strike:${s}`]), ...HANDLING.map((h) => `hand:${h}`), ...['pistol', 'magnum', 'rifle', 'long', 'shell'].flatMap((k) => [`brass:${k}:hard`, `brass:${k}:soft`]),
];
