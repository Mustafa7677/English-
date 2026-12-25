/** The crosshair as the player has made it: what it may look like, and where its lines begin. */
import { clamp } from '../Physics/vec.ts';
import { coneOf, coolDown, type Stance } from '../Weapons/accuracy.ts';
import type { WeaponDef } from '../Weapons/defs.ts';

export const COLOURS = { mint: '#7dffb4', white: '#ffffff', yellow: '#ffe14d', cyan: '#4df0ff', pink: '#ff6ad5', red: '#ff5a4d' } as const;
export type Colour = keyof typeof COLOURS;
export interface Cross { colour: Colour; /** Length of the lines, in the unit of the display; 0 leaves only the dot. */ size: number; /** Pixels. */ thick: number; /** Pixels between a line and the place up to which shots may stray. */ gap: number; dot: boolean; /** A dark edge, for bright walls. */ rim: boolean; /** Opens as far as shots may stray. */ moves: boolean }
/** Lowest and highest value of each number. */
export const CROSS_RANGE = { size: [0, 3], thick: [1, 6], gap: [-4, 12] } as const;
export const USUAL_CROSS: Readonly<Cross> = { colour: 'mint', size: 1.1, thick: 2, gap: 2, dot: true, rim: true, moves: true };
/** Some that one can take as they are: the usual one, a small one that stands still, a dot, a wide one, a bold one. */
export const CROSSES: readonly Cross[] = [
  { ...USUAL_CROSS },
  { colour: 'cyan', size: 0.7, thick: 2, gap: -3, dot: false, rim: true, moves: false },
  { colour: 'white', size: 0, thick: 4, gap: 0, dot: true, rim: true, moves: false },
  { colour: 'yellow', size: 2, thick: 2, gap: 4, dot: false, rim: true, moves: true },
  { colour: 'pink', size: 0.9, thick: 4, gap: 0, dot: false, rim: true, moves: true },
];
/** Lines that do not move begin so many pixels from the middle, if they have no other gap. */
const STILL = 5;

/** Makes a valid crosshair of whatever was stored; there is always something to see. */
export function mendCross(raw: unknown): Cross {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Cross, unknown>>, c: Cross = { ...USUAL_CROSS }; if (typeof r.colour === 'string' && Object.hasOwn(COLOURS, r.colour)) c.colour = r.colour as Colour;
  for (const k of ['size', 'thick', 'gap'] as const) { const v = r[k], step = k === 'size' ? 10 : 1; if (typeof v === 'number' && Number.isFinite(v)) c[k] = clamp(Math.round(v * step) / step, CROSS_RANGE[k][0], CROSS_RANGE[k][1]); }
  for (const k of ['dot', 'rim', 'moves'] as const) if (typeof r[k] === 'boolean') c[k] = r[k]; if (!c.size) c.dot = true; return c;
}
/** Pixels between the middle and the beginning of a line, when shots may stray by `spread` pixels. */
export const linesFrom = (c: Cross, spread: number): number => Math.max(0, (c.moves ? Math.round(spread) : STILL) + c.gap);

/** Rounds of the burst with which one tries a crosshair, and how one stands while firing it. */
const BURST = 8, STAND: Stance = { speed: 0, maxSpeed: 250, grounded: true, ladder: false, duck: 0, sinceLand: 9, landSpeed: 0, scoped: false };
/** How far shots of `w` may stray `t` seconds after such a burst has begun, degrees. */
export function trial(w: WeaponDef, t: number): number { let heat = 0; for (let n = 0; n < BURST && n * w.interval < t; n++) heat = coolDown(heat + w.spread.shot, w, (n + 1 < BURST ? Math.min(t, (n + 1) * w.interval) : t) - n * w.interval); return coneOf(w, STAND, heat); }
