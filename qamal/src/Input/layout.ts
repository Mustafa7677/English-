/** Where the player has put the buttons for fingers, and how large they are: the arithmetic, without the page. */
import { clamp } from '../Physics/vec.ts';

/** Everything that can be moved. The button that lays the bomb down is never there together with the one that plants it, so it goes along with that. */
export const PARTS = ['stick', 'fire', 'aim', 'jump', 'duck', 'reload', 'swap', 'nade', 'use', 'inspect', 'pause', 'rack', 'talk'] as const;
export type Part = (typeof PARTS)[number];
/** Middle and size of a button. The middle is told by its distance from the nearer sides in hundredths of the shorter side of the window: above zero from the left and from the top, below zero from the right and from the bottom. */
export type Spot = [x: number, y: number, size: number];
/** A phone that lies and one that stands have an arrangement each. */
export type Shape = 'wide' | 'tall';
export interface Layout extends Record<Shape, Partial<Record<Part, Spot>>> { /** All of them together, with the gaps between them. */ size: number }
/** The window, and how much a notch or a bar covers on each side of it. */
export interface Area { w: number; h: number; l: number; t: number; r: number; b: number }
/** A button on the glass: its middle, half its width and half its height. */
export interface Box { x: number; y: number; hw: number; hh: number; round: boolean }

export const PLAIN: Readonly<Layout> = { size: 1, wide: {}, tall: {} };
/** Smallest and largest size: of all together, and of one. */
export const ALL = [0.7, 1.4] as const, ONE = [0.6, 2] as const;
/** Pixels: to the edge of the screen; by which two may lie in each other unnoticed; by which a finger may miss; between two places that are tried for the sheet. */
const GAP = 2, SLACK = 0.5, MISS = 14, STEP = 8;
/** Share of the window in which one walks. */
const WALK = 0.42, FAR = 400;

/** The same shapes as in the style sheet. */
export const shapeOf = (a: Area): Shape => (a.w / a.h <= 1.3 ? 'tall' : 'wide');
const unit = (a: Area, all: number): number => (Math.min(a.w, a.h) / 100) * all, tenth = (v: number): number => Math.round(v * 10) / 10;
export function toSpot(x: number, y: number, size: number, a: Area, all = 1): Spot { const u = unit(a, all), from = (v: number, low: number, high: number): number => (v * 2 < low + high ? Math.max(0, tenth((v - low) / u)) : Math.min(-0.1, tenth((v - high) / u))); return [from(x, a.l, a.w - a.r), from(y, a.t, a.h - a.b), size]; }
export function toPixels(s: Spot, a: Area, all = 1): [x: number, y: number] { const u = unit(a, all); return [s[0] < 0 ? a.w - a.r + s[0] * u : a.l + s[0] * u, s[1] < 0 ? a.h - a.b + s[1] * u : a.t + s[1] * u]; }
/** The nearest place at which all of the button is on the screen. */
export function inside(x: number, y: number, hw: number, hh: number, a: Area): [x: number, y: number] { const fit = (v: number, half: number, low: number, high: number): number => (high - low < (half + GAP) * 2 ? (low + high) / 2 : clamp(v, low + half + GAP, high - half - GAP)); return [fit(x, hw, a.l, a.w - a.r), fit(y, hh, a.t, a.h - a.b)]; }
/** On which side of a window one walks, and how much of it that takes; the rest is for looking around. `x` and `half` are of the stick. */
export function border(x: number, half: number, w: number): { left: boolean; width: number } { const left = x * 2 <= w; return { left, width: Math.max(w * WALK, (left ? x : w - x) + half) }; }

/** Makes a valid arrangement of whatever was stored. */
export function mend(raw: unknown): Layout {
  const all = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Layout, unknown>>, sound = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const side = (v: unknown): Layout[Shape] => { const from = (v && typeof v === 'object' ? v : {}) as Partial<Record<Part, unknown>>, to: Layout[Shape] = {}; for (const p of PARTS) { const s = from[p]; if (Array.isArray(s) && s.length === 3 && s.every(sound)) to[p] = [clamp(s[0], -FAR, FAR), clamp(s[1], -FAR, FAR), clamp(s[2], ...ONE)]; } return to; };
  return { size: sound(all.size) ? clamp(all.size, ...ALL) : 1, wide: side(all.wide), tall: side(all.tall) };
}

/** How far a point is from a button, 0 inside of it. */
const off = (x: number, y: number, b: Box): number => (b.round ? Math.max(0, Math.hypot(x - b.x, y - b.y) - b.hw) : Math.hypot(Math.max(0, Math.abs(x - b.x) - b.hw), Math.max(0, Math.abs(y - b.y) - b.hh)));
/** The button that a finger at this place means, -1 if none. Of two it is the nearer one, and the smaller one if one lies on the other. */
export function pick(x: number, y: number, bs: readonly Box[]): number { let best = -1, least = MISS, size = Infinity; bs.forEach((b, i) => { const d = off(x, y, b), s = b.hw * b.hh; if (d < least || (d === least && s < size)) { best = i; least = d; size = s; } }); return best; }
/** Whether two buttons lie on each other. */
export function clash(a: Box, b: Box): boolean {
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.y - b.y) < a.hw + b.hw - SLACK; if (b.round) return clash(b, a); if (a.round) return off(a.x, a.y, b) < a.hw - SLACK;
  return a.hw + b.hw - Math.abs(a.x - b.x) > SLACK && a.hh + b.hh - Math.abs(a.y - b.y) > SLACK;
}
/** Left upper corner at which a sheet of this size covers as little of the buttons as possible, near the middle if there is a choice. */
export function clearest(w: number, h: number, a: Area, bs: readonly Box[]): [x: number, y: number] {
  const places = (low: number, span: number): number[] => { if (span <= 0) return [low + span / 2]; const n = 2 * Math.ceil(span / STEP / 2); return Array.from({ length: n + 1 }, (_, i) => low + (span * i) / n); }, xs = places(a.l, a.w - a.l - a.r - w), ys = places(a.t, a.h - a.t - a.b - h), mx = xs[xs.length >> 1]!, my = ys[ys.length >> 1]!, both = (from: number, size: number, m: number, half: number): number => Math.max(0, Math.min(from + size, m + half) - Math.max(from, m - half));
  let best: [number, number] = [mx, my], least = Infinity; for (const x of xs) for (const y of ys) { const cost = bs.reduce((n, b) => n + both(x, w, b.x, b.hw) * both(y, h, b.y, b.hh), 0) + Math.hypot(x - mx, y - my) * 1e-3; if (cost < least) { least = cost; best = [x, y]; } } return best;
}
