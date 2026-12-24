/** Every sound of the game, computed from scratch: no recordings are shipped. Pure functions, mono, 44.1 kHz. */
import type { CaseKind } from '../Effects/cases.ts';
import type { Rng } from '../Engine/random.ts';
import type { SurfaceName } from '../Physics/surfaces.ts';
import type { SoundDef } from '../Weapons/defs.ts';

export const RATE = 44100;
export type Wave = Float32Array<ArrayBuffer>;
type Env = (t: number) => number;
/** Frequency, seconds to fade to a third, loudness. */
type Tone = readonly [number, number, number];
const TAU = Math.PI * 2, blank = (sec: number): Wave => new Float32Array(Math.ceil(sec * RATE)), fade = (d: number): Env => (t) => Math.exp(-t / d), bell = (d: number): Env => (t) => (t < d ? Math.sin((Math.PI * t) / d) ** 2 : 0);

/** Filter whose pitch may move while it runs. */
class Filter {
  low = 0; band = 0; high = 0; private a = 0; private b = 0;
  run(x: number, f: number, q: number): void { const g = Math.tan((Math.PI * Math.min(f, 18000)) / RATE), k = 1 / q, h = 1 / (1 + g * (g + k)), v = x - this.b, m = h * (this.a + g * v), l = this.b + g * m; this.a = 2 * m - this.a; this.b = 2 * l - this.b; this.low = l; this.band = m * k; this.high = x - k * m - l; }
}
/** Noise through a filter: breath, dust, blast. */
function hiss(o: Wave, at: number, dur: number, r: Rng, kind: 'low' | 'band' | 'high', f: number | Env, q: number, env: Env): void { const F = new Filter(), a = Math.round(at * RATE), n = Math.min(o.length - a, Math.round(dur * RATE)); for (let i = 0; i < n; i++) { const t = i / RATE; F.run(r.next() * 2 - 1, typeof f === 'number' ? f : f(t), q); o[a + i]! += F[kind] * env(t) * Math.min(1, (n - i) / 350); } }
/** A stiff body that rings after a blow. */
function ring(o: Wave, at: number, tones: readonly Tone[], amp: number, r: Rng): void { const a = Math.round(at * RATE); for (const [f0, d, g] of tones) { const f = f0 * r.range(0.985, 1.015), n = Math.min(o.length - a, Math.round(d * 7 * RATE)), w = (TAU * f) / RATE, k = Math.exp(-1 / (d * RATE)); let e = amp * g; for (let i = 0; i < n; i++) { o[a + i]! += Math.sin(w * i) * e * Math.min(1, i / 12); e *= k; } } }
/** A dull blow: a tone that falls. */
function thump(o: Wave, at: number, dur: number, f0: number, f1: number, fall: number, env: Env): void { const a = Math.round(at * RATE), n = Math.min(o.length - a, Math.round(dur * RATE)); let p = 0; for (let i = 0; i < n; i++) { const t = i / RATE; p += (TAU * (f1 + (f0 - f1) * Math.exp(-t / fall))) / RATE; o[a + i]! += Math.sin(p) * env(t) * Math.min(1, (n - i) / (n * 0.35)); } }
const tap = (o: Wave, at: number, amp: number, r: Rng, f = 3200): void => hiss(o, at, 0.012, r, 'band', f, 0.8, (t) => amp * 2.4 * Math.exp(-t / 0.0014));
/** Loudness that jumps about, as when grains crunch. */
function grains(r: Rng, every: number, power: number): Env { let next = 0, v = 0, s = 0; return (t) => { if (t >= next) { next = t + every * r.range(0.4, 1.6); v = r.next() ** power; } s += (v - s) * 0.03; return s; }; }
const steel = (f: number, d: number): Tone[] => [[f, d, 0.5], [f * 2.17, d * 0.7, 0.34], [f * 3.41, d * 0.45, 0.2], [f * 5.27, d * 0.3, 0.11]];
/** No offset, the wanted loudness, soft ends. */
function finish(o: Wave, level: number, out = 0.012): Wave {
  let l = 0, m = 1e-9; for (let i = 0; i < o.length; i++) { l += (o[i]! - l) * 0.0028; o[i]! -= l; m = Math.max(m, Math.abs(o[i]!)); }
  const g = level / m, n = o.length, e = Math.round(out * RATE); for (let i = 0; i < n; i++) o[i]! *= g * Math.min(1, i / 14, (n - 1 - i) / e); return o;
}

/** What the machine of a self-loading weapon adds to its shot. */
const MECH: Record<string, readonly [number, Tone[], number]> = { pistol: [0.027, steel(2350, 0.018), 0.1], smg: [0.03, steel(1750, 0.02), 0.13], rifle: [0.036, steel(1240, 0.03), 0.14] };
export function shot(s: SoundDef, r: Rng): Wave {
  if (s.mech === 'arc') return arc(s, r); const dur = 0.42 + s.tail * 1.05, o = blank(dur), k = s.size, b = s.bright;
  hiss(o, 0, 0.014, r, 'high', 2400, 0.7, (t) => 1.5 * b * Math.exp(-t / 0.0017)); // the crack
  hiss(o, 0, 0.18 + 0.22 * k, r, 'low', (t) => 400 + (2400 + 8400 * b) * Math.exp(-t / (0.01 + 0.016 * k)), 0.8, (t) => 2.2 * Math.exp(-t / (0.026 + 0.044 * k))); // the gas
  thump(o, 0, 0.34, s.body * 2.2, s.body * 0.5, 0.02 + 0.012 * k, (t) => 1.7 * k * Math.exp(-t / (0.036 + 0.052 * k)));
  for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * 1.7);
  // the streets answer
  const dry = o.slice(0, Math.round(0.09 * RATE)); for (const [d, g] of [[r.range(0.052, 0.066), 0.17], [r.range(0.096, 0.12), 0.11], [r.range(0.16, 0.2), 0.08]] as const) { const F = new Filter(), a = Math.round(d * RATE); for (let i = 0; i < dry.length && a + i < o.length; i++) { F.run(dry[i]!, 1500, 0.7); o[a + i]! += F.low * g * s.tail; } }
  hiss(o, 0.016, dur - 0.02, r, 'low', (t) => 300 + 1500 * b * Math.exp(-t / 0.2), 0.6, (t) => 0.36 * s.tail * (1 - Math.exp(-t / 0.012)) * Math.exp(-t / (0.08 + 0.19 * s.tail)));
  const m = MECH[s.mech]; if (m) { tap(o, m[0], m[2] * 1.4, r, 4200); ring(o, m[0], m[1], m[2], r); }
  return finish(o, 0.55 + 0.42 * s.loud, 0.05);
}
/** A spark jumps over: the cap bursts off, and then it cracks on, some seventy times in a second, over a low hum. */
function arc(s: SoundDef, r: Rng): Wave {
  const go = 0.24 + s.tail, o = blank(go + 0.24), low = 68; hiss(o, 0, 0.02, r, 'high', 2600, 0.7, (t) => 1.3 * Math.exp(-t / 0.002)); hiss(o, 0, 0.09, r, 'band', (t) => s.body * 1.4 + 2600 * Math.exp(-t / 0.012), 0.7, (t) => 1.5 * Math.exp(-t / 0.018)); thump(o, 0, 0.12, s.body, s.body * 0.34, 0.016, (t) => 0.6 * Math.exp(-t / 0.024));
  const loud = (t: number): number => (1 - Math.exp(-t / 0.012)) * (t < go ? 1 - 0.45 * (t / go) : 0.55 * Math.exp(-(t - go) / 0.02)); for (let t = 0.03; t < go; t += r.range(0.75, 1.35) / low) { const a = r.range(0.5, 1) * loud(t); hiss(o, t, 0.007, r, 'high', r.range(1900, 4200) * s.bright, 0.8, (x) => 2.4 * a * Math.exp(-x / 0.0013)); ring(o, t, [[r.range(2300, 4700), 0.002, 1], [r.range(780, 1300), 0.0017, 0.8]], a * 0.7, r); }
  for (let i = 0; i < o.length; i++) { const t = i / RATE; o[i] = Math.tanh(1.8 * (o[i]! + 0.13 * loud(t) * Math.tanh(3 * Math.sin(TAU * low * 2 * t)))); } return finish(o, 0.55 + 0.3 * s.loud, 0.06);
}
export function dryClick(r: Rng): Wave { const o = blank(0.12); tap(o, 0.001, 0.5, r, 4600); ring(o, 0.001, steel(2300, 0.014), 0.6, r); return finish(o, 0.4); }

export const HANDLING = ['cloth', 'grab', 'rattle', 'magOut', 'magIn', 'boltBack', 'boltForward', 'boltUp', 'boltDown', 'pumpBack', 'pumpForward', 'shellIn', 'coverOpen', 'coverClose', 'belt', 'knifeSpin', 'swing', 'pin', 'throw', 'key', 'tool'] as const;
export type HandlingSound = (typeof HANDLING)[number];
export function handling(name: HandlingSound, r: Rng): Wave {
  const o = blank(name === 'belt' ? 0.5 : name === 'coverOpen' ? 0.5 : name === 'knifeSpin' ? 0.5 : 0.34), slide = (at: number, d: number, f: number, a: number): void => hiss(o, at, d, r, 'band', (t) => f * (1 + (0.25 * t) / d), 1.6, (t) => a * bell(d * 1.02)(t)), clack = (at: number, f: number, d: number, a: number): void => { tap(o, at, a * 0.7, r, f * 2.6); ring(o, at, steel(f, d), a, r); }, knock = (at: number, a: number): void => thump(o, at, 0.12, 280, 140, 0.02, (t) => 0.7 * a * Math.exp(-t / 0.022));
  switch (name) {
    case 'cloth': hiss(o, 0, 0.24, r, 'band', (t) => 1300 + 1500 * bell(0.24)(t), 0.6, bell(0.24)); return finish(o, 0.24);
    case 'grab': thump(o, 0, 0.12, 170, 90, 0.02, fade(0.028)); hiss(o, 0, 0.09, r, 'band', 950, 0.7, (t) => 0.5 * bell(0.09)(t)); return finish(o, 0.34);
    case 'rattle': for (const t of [0.002, r.range(0.03, 0.045), r.range(0.07, 0.1)]) clack(t, r.range(1700, 2900), 0.014, r.range(0.25, 0.6)); return finish(o, 0.3);
    case 'magOut': clack(0.002, 1500, 0.02, 0.8); slide(0.014, 0.1, 2500, 0.34); clack(0.105, 880, 0.03, 0.4); return finish(o, 0.52);
    case 'magIn': slide(0, 0.075, 2200, 0.3); clack(0.074, 1060, 0.034, 1); knock(0.074, 0.8); return finish(o, 0.66);
    case 'boltBack': slide(0, 0.085, 3000, 0.42); clack(0.08, 1480, 0.028, 0.8); return finish(o, 0.6);
    case 'boltForward': slide(0, 0.045, 3400, 0.4); clack(0.043, 1240, 0.04, 1); knock(0.043, 0.6); return finish(o, 0.7);
    case 'boltUp': clack(0.002, 2050, 0.015, 0.8); slide(0.01, 0.05, 2900, 0.15); return finish(o, 0.42);
    case 'boltDown': clack(0.002, 1650, 0.02, 1); knock(0.002, 0.3); return finish(o, 0.5);
    case 'pumpBack': slide(0, 0.12, 1500, 0.5); clack(0.112, 830, 0.036, 0.9); knock(0.112, 0.6); return finish(o, 0.7);
    case 'pumpForward': slide(0, 0.09, 1700, 0.45); clack(0.088, 970, 0.042, 1); knock(0.088, 0.8); return finish(o, 0.74);
    case 'shellIn': clack(0.002, 1250, 0.012, 0.4); slide(0.006, 0.07, 1700, 0.35); clack(0.075, 1900, 0.02, 0.8); return finish(o, 0.5);
    case 'coverOpen': { const g = grains(r, 0.006, 2); hiss(o, 0.01, 0.2, r, 'band', 1100, 6, (t) => 0.9 * g(t) * bell(0.2)(t)); clack(0.002, 1500, 0.02, 0.5); clack(0.21, 700, 0.06, 0.8); return finish(o, 0.52); }
    case 'coverClose': clack(0.002, 620, 0.06, 1); knock(0.002, 1); clack(0.03, 1800, 0.02, 0.4); return finish(o, 0.7);
    case 'belt': for (let i = 0; i < 9; i++) clack(0.004 + i * 0.045 + r.range(0, 0.02), r.range(2300, 3600), 0.012, r.range(0.25, 0.7)); return finish(o, 0.36);
    case 'knifeSpin': for (let i = 0; i < 3; i++) hiss(o, i * 0.13, 0.13, r, 'band', (t) => 900 + 2100 * bell(0.13)(t), 1.4, (t) => (0.6 + i * 0.2) * bell(0.13)(t)); return finish(o, 0.3);
    case 'pin': clack(0.002, 3100, 0.012, 0.5); slide(0.01, 0.05, 4200, 0.4); clack(0.062, 2450, 0.05, 1); ring(o, 0.064, [[5150, 0.06, 0.3], [6900, 0.04, 0.16]], 0.6, r); return finish(o, 0.46);
    case 'throw': clack(0.002, 2700, 0.03, 0.8); ring(o, 0.012, [[4300, 0.07, 0.5], [6480, 0.05, 0.3]], 0.6, r); hiss(o, 0.01, 0.16, r, 'band', (t) => 700 + 1300 * bell(0.16)(t), 1.2, (t) => 0.5 * bell(0.16)(t)); return finish(o, 0.44); // the lever springs off
    case 'key': tap(o, 0.001, 0.4, r, 2900); ring(o, 0.004, [[1318 * r.range(0.99, 1.01), 0.022, 0.8], [2637, 0.012, 0.25]], 0.7, r); return finish(o, 0.42);
    case 'tool': slide(0, 0.05, 2600, 0.4); clack(0.045, r.range(1900, 2500), 0.03, 0.9); slide(0.09, 0.07, 3300, 0.35); clack(0.15, r.range(1500, 2100), 0.024, 0.6); return finish(o, 0.5);
    case 'swing': hiss(o, 0, 0.26, r, 'band', (t) => 380 + 1500 * bell(0.24)(t), 1.3, (t) => bell(0.26)(t) ** 1.4); return finish(o, 0.46);
  }
}

const HARD: readonly SurfaceName[] = ['stone', 'concrete', 'tile', 'plaster', 'glass'];
/** A boot comes down. */
export function step(surface: SurfaceName, r: Rng): Wave {
  const o = blank(surface === 'metal' ? 0.62 : surface === 'water' ? 0.5 : 0.32), k = r.range(0.92, 1.08), soft = (f: number, a: number): void => thump(o, 0, 0.14, f * k * 1.7, f * k, 0.016, (t) => a * Math.exp(-t / 0.026)), sole = r.range(0.055, 0.08);
  if (HARD.includes(surface)) { soft(128, 0.7); tap(o, 0.001, 0.75, r, 1500 * k); tap(o, sole, 0.36, r, 2100 * k); const g = grains(r, 0.004, 3); hiss(o, 0.004, 0.13, r, 'band', 3300, 0.8, (t) => 0.6 * g(t) * Math.exp(-t / 0.05)); if (surface === 'tile' || surface === 'glass') ring(o, 0.001, [[1850 * k, 0.016, 0.3], [2930 * k, 0.012, 0.2]], 0.6, r); return finish(o, 0.52); }
  switch (surface) {
    case 'wood': ring(o, 0, [[112 * k, 0.05, 1], [236 * k, 0.036, 0.62], [402 * k, 0.026, 0.4], [690 * k, 0.018, 0.22]], 0.9, r); tap(o, 0.001, 0.2, r, 950); ring(o, sole, [[190 * k, 0.03, 0.5], [420 * k, 0.02, 0.3]], 0.45, r); return finish(o, 0.56);
    case 'metal': soft(80, 0.5); ring(o, 0, [[305 * k, 0.085, 0.5], [742 * k, 0.07, 0.4], [1184 * k, 0.06, 0.3], [2215 * k, 0.045, 0.2], [3480 * k, 0.03, 0.12]], 0.8, r); tap(o, sole, 0.16, r, 2700); return finish(o, 0.52);
    case 'sand': case 'dirt': { const g = grains(r, 0.0035, 2.2), h = grains(r, 0.004, 2.6), f = surface === 'sand' ? 3100 : 2100; soft(64, 0.5); hiss(o, 0, 0.12, r, 'band', f * k, 0.7, (t) => 1.7 * g(t) * bell(0.12)(t)); hiss(o, 0.085, 0.16, r, 'band', f * 1.25 * k, 0.7, (t) => 1.2 * h(t) * bell(0.16)(t)); return finish(o, 0.42); }
    case 'grass': { const g = grains(r, 0.005, 1.6); soft(66, 0.3); hiss(o, 0, 0.2, r, 'high', 3400, 0.7, (t) => g(t) * bell(0.2)(t)); return finish(o, 0.34); }
    case 'water': hiss(o, 0, 0.34, r, 'band', (t) => 1900 * Math.exp(-t / 0.12) + 500, 0.7, (t) => 1.2 * (1 - Math.exp(-t / 0.008)) * Math.exp(-t / 0.075)); for (let i = 0; i < 6; i++) bubble(o, r.range(0.05, 0.3), r.range(420, 1000), r.range(0.12, 0.35), r); return finish(o, 0.5);
    default: soft(70, 0.9); hiss(o, 0, 0.11, r, 'low', 620, 0.7, (t) => 0.9 * bell(0.11)(t)); return finish(o, 0.36);
  }
}
/** Air rising through water: a short tone that climbs. */
function bubble(o: Wave, at: number, f: number, amp: number, r: Rng): void { const d = r.range(0.012, 0.035), a = Math.round(at * RATE), n = Math.min(o.length - a, Math.round(d * 6 * RATE)); let p = 0; for (let i = 0; i < n; i++) { const t = i / RATE; p += (TAU * f * (1 + 1.6 * t / (d * 6))) / RATE; o[a + i]! += Math.sin(p) * amp * Math.min(1, i / 40) * Math.exp(-t / d); } }
/** A bullet glances off and tumbles away. */
function whine(o: Wave, at: number, r: Rng, amp: number): void { const f0 = r.range(2600, 4300), d = r.range(0.3, 0.5), a = Math.round(at * RATE), n = Math.min(o.length - a, Math.round(d * RATE)), w = r.range(24, 44); let p = 0; for (let i = 0; i < n; i++) { const t = i / RATE; p += (TAU * f0 * (1 - 0.5 * (t / d))) / RATE; o[a + i]! += Math.sin(p + 0.7 * Math.sin(p * 1.51)) * amp * bell(d)(t) ** 0.6 * (0.65 + 0.35 * Math.sin(TAU * w * t)) * Math.exp((-2.2 * t) / d); } }

/** A bullet goes in. */
export function strike(surface: SurfaceName, r: Rng): Wave {
  const o = blank(surface === 'metal' ? 1.1 : surface === 'glass' ? 0.9 : 0.62), k = r.range(0.9, 1.1), blow = (f: number, a: number, d = 0.03): void => thump(o, 0, 0.2, f * k * 1.9, f * k, 0.016, (t) => a * Math.exp(-t / d)), rain = (at: number, d: number, f: number, a: number): void => { const g = grains(r, 0.006, 4); hiss(o, at, d, r, 'band', f, 1, (t) => a * g(t) * Math.exp((-2.6 * t) / d)); };
  switch (surface) {
    case 'metal': tap(o, 0, 1, r, 4200); ring(o, 0, [[930 * k, 0.1, 0.5], [1730 * k, 0.09, 0.42], [2870 * k, 0.075, 0.34], [4310 * k, 0.055, 0.22], [6150 * k, 0.035, 0.12]], 0.9, r); if (r.chance(0.4)) whine(o, 0.02, r, 0.4); return finish(o, 0.7);
    case 'wood': tap(o, 0, 0.8, r, 1700); blow(120, 0.9); ring(o, 0, [[196 * k, 0.034, 0.8], [432 * k, 0.026, 0.55], [815 * k, 0.018, 0.34]], 1, r); rain(0.02, 0.2, 1900, 0.8); return finish(o, 0.66);
    case 'sand': case 'dirt': case 'grass': blow(78, 1, 0.04); hiss(o, 0, 0.13, r, 'low', (t) => 700 + 2600 * Math.exp(-t / 0.02), 0.7, (t) => 1.1 * Math.exp(-t / 0.028)); rain(0.03, 0.24, 2700, 0.6); return finish(o, 0.6);
    case 'glass': pings(o, 0, 16, 0.25, r); hiss(o, 0, 0.05, r, 'high', 3000, 0.7, fade(0.012)); return finish(o, 0.6);
    case 'water': blow(150, 0.5, 0.03); hiss(o, 0, 0.3, r, 'band', (t) => 500 + 2300 * Math.exp(-t / 0.07), 0.7, (t) => 1.2 * Math.exp(-t / 0.06)); for (let i = 0; i < 9; i++) bubble(o, r.range(0.02, 0.35), r.range(350, 900), r.range(0.15, 0.5), r); return finish(o, 0.6);
    case 'fabric': case 'flesh': blow(112, 1, 0.03); hiss(o, 0, 0.07, r, 'low', 1900, 0.8, (t) => 2.2 * Math.exp(-t / 0.013)); rain(0.012, 0.2, 4200, 0.9); return finish(o, 0.66);
    default: tap(o, 0, 1.4, r, 2600); blow(130, 0.6); hiss(o, 0, 0.09, r, 'band', (t) => 900 + 2400 * Math.exp(-t / 0.014), 0.8, (t) => 1.5 * Math.exp(-t / 0.017)); rain(0.04, 0.42, 2900, 1); if (r.chance(0.22)) whine(o, 0.02, r, 0.3); return finish(o, 0.68);
  }
}
function pings(o: Wave, at: number, n: number, spread: number, r: Rng): void { for (let i = 0; i < n; i++) { const t = at + spread * r.next() ** 2.2; ring(o, t, [[r.range(2100, 7600), r.range(0.012, 0.06), 1]], r.range(0.1, 0.5) * (1 - 0.6 * (t - at) / spread), r); } }
export function shatter(r: Rng): Wave { const o = blank(1.5); hiss(o, 0, 0.12, r, 'high', 2300, 0.7, fade(0.026)); thump(o, 0, 0.1, 260, 140, 0.02, (t) => 0.5 * Math.exp(-t / 0.02)); pings(o, 0, 60, 0.5, r); pings(o, 0.32, 34, 0.85, r); return finish(o, 0.8, 0.05); }
/** One bounce of a spent case. */
export function brass(kind: CaseKind, hard: boolean, r: Rng): Wave {
  const o = blank(0.4), f = { pistol: 4700, magnum: 3600, rifle: 3950, long: 2600, shell: 1900 }[kind] * r.range(0.93, 1.07), d = (hard ? 0.034 : 0.01) * (kind === 'long' ? 1.5 : 1), tink = (at: number, a: number): void => ring(o, at, [[f, d, 0.6], [f * 1.53, d * 0.8, 0.4], [f * 2.31, d * 0.5, 0.24]], a, r);
  if (kind === 'shell') { ring(o, 0, [[540, 0.016, 0.8], [1180, 0.011, 0.5]], 1, r); tink(0, 0.35); ring(o, r.range(0.07, 0.1), [[610, 0.012, 0.5]], 0.5, r); } else { tink(0, 1); tink(r.range(0.05, 0.085), 0.4); tink(r.range(0.1, 0.15), 0.2); } if (!hard) hiss(o, 0, 0.05, r, 'band', 1500, 0.8, fade(0.012)); return finish(o, hard ? 0.4 : 0.26);
}
/** A dummy falls on its back. */
export function thud(r: Rng): Wave { const o = blank(0.6); thump(o, 0, 0.3, 118, 50, 0.03, (t) => 1.3 * Math.exp(-t / 0.06)); hiss(o, 0, 0.16, r, 'low', 520, 0.7, (t) => 1.4 * Math.exp(-t / 0.035)); ring(o, 0.004, [[142, 0.04, 0.5], [338, 0.03, 0.34], [610, 0.02, 0.2]], 0.8, r); const g = grains(r, 0.006, 2); hiss(o, 0.02, 0.34, r, 'band', 3300, 0.7, (t) => 0.55 * g(t) * Math.exp(-t / 0.09)); return finish(o, 0.7); }
/** A grenade hits the ground or a wall. */
export function clink(hard: boolean, r: Rng): Wave {
  const o = blank(0.42), k = r.range(0.92, 1.08); if (hard) { tap(o, 0, 0.8, r, 2600); thump(o, 0, 0.1, 300, 150, 0.015, (t) => 0.6 * Math.exp(-t / 0.018)); ring(o, 0, [[870 * k, 0.03, 0.7], [1730 * k, 0.045, 0.5], [2890 * k, 0.034, 0.34], [4420 * k, 0.02, 0.2]], 0.9, r); return finish(o, 0.6); }
  thump(o, 0, 0.16, 190 * k, 84, 0.02, (t) => Math.exp(-t / 0.03)); hiss(o, 0, 0.12, r, 'low', 1500, 0.7, (t) => 1.3 * Math.exp(-t / 0.02)); ring(o, 0, [[880 * k, 0.012, 0.3]], 0.4, r); return finish(o, 0.5);
}
/** The bomb says that it is awake: two short tones over a small hollow body. */
export function beep(r: Rng): Wave { const o = blank(0.2); ring(o, 0, [[1865, 0.03, 0.8], [3730, 0.014, 0.22], [466, 0.018, 0.4]], 1, r); ring(o, 0.055, [[1865, 0.026, 0.45]], 0.7, r); return finish(o, 0.6, 0.02); }
/** The bomb goes off: a front that takes the breath, a roar that rolls through the streets, and walls that come down. */
function roar(r: Rng): Wave {
  const o = blank(5.2), g = grains(r, 0.02, 2.4), sway = grains(r, 0.16, 1); hiss(o, 0, 0.05, r, 'high', 1300, 0.7, (t) => 1.6 * Math.exp(-t / 0.006)); hiss(o, 0, 2.2, r, 'low', (t) => 110 + 5600 * Math.exp(-t / 0.09), 0.8, (t) => 2.8 * Math.exp(-t / 0.3));
  thump(o, 0, 2.4, 120, 24, 0.09, (t) => 2.8 * Math.exp(-t / 0.55)); thump(o, 0.1, 1.6, 74, 31, 0.2, (t) => 1.2 * Math.exp(-t / 0.4)); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * 1.7);
  hiss(o, 0.06, 5.1, r, 'low', (t) => 90 + 700 * Math.exp(-t / 0.7), 0.6, (t) => (0.5 + 0.5 * sway(t)) * (1 - Math.exp(-t / 0.05)) * Math.exp(-t / 1.15)); hiss(o, 0.4, 4.2, r, 'band', 1700, 0.8, (t) => 0.42 * g(t) * (1 - Math.exp(-t / 0.3)) * Math.exp(-t / 0.9)); return finish(o, 1, 0.3);
}
/** A grenade goes off: a boom with stones that come down, a crack, or smoke that streams out. The bomb is another matter. */
export function blast(kind: 'he' | 'flash' | 'smoke' | 'pop' | 'bomb', r: Rng): Wave {
  if (kind === 'bomb') return roar(r);
  if (kind === 'pop') { const o = blank(0.7); tap(o, 0.001, 1, r, 1900); thump(o, 0, 0.2, 300, 96, 0.02, (t) => 1.1 * Math.exp(-t / 0.04)); hiss(o, 0, 0.6, r, 'band', (t) => 1500 + 3200 * Math.exp(-t / 0.08), 0.7, (t) => 0.9 * Math.exp(-t / 0.12)); return finish(o, 0.75, 0.1); }
  if (kind === 'smoke') { const o = blank(3.2); thump(o, 0, 0.16, 330, 110, 0.02, (t) => 0.9 * Math.exp(-t / 0.03)); tap(o, 0.001, 0.6, r, 2100); hiss(o, 0.02, 3.1, r, 'band', (t) => 2600 + 2200 * Math.exp(-t / 0.5), 0.7, (t) => 0.75 * (1 - Math.exp(-t / 0.05)) * Math.exp(-t / 1.05)); return finish(o, 0.7, 0.3); }
  const he = kind === 'he', o = blank(he ? 2.4 : 1.3);
  hiss(o, 0, 0.03, r, 'high', he ? 1700 : 2900, 0.7, (t) => (he ? 1.2 : 2.6) * Math.exp(-t / (he ? 0.003 : 0.006))); // the front
  hiss(o, 0, he ? 1 : 0.5, r, 'low', he ? (t) => 150 + 5200 * Math.exp(-t / 0.05) : (t) => 900 + 12000 * Math.exp(-t / 0.05), 0.8, (t) => 2.4 * Math.exp(-t / (he ? 0.12 : 0.05)));
  thump(o, 0, he ? 1 : 0.3, he ? 140 : 260, he ? 33 : 90, he ? 0.05 : 0.02, (t) => (he ? 2.4 : 0.9) * Math.exp(-t / (he ? 0.21 : 0.05))); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i]! * 1.5);
  if (he) { const g = grains(r, 0.014, 3); hiss(o, 0.03, 2.3, r, 'low', (t) => 150 + 900 * Math.exp(-t / 0.35), 0.6, (t) => 0.4 * (1 - Math.exp(-t / 0.03)) * Math.exp(-t / 0.42)); hiss(o, 0.22, 1.9, r, 'band', 2300, 0.8, (t) => 0.34 * g(t) * (1 - Math.exp(-t / 0.12)) * Math.exp(-t / 0.42)); } else hiss(o, 0.02, 1.2, r, 'band', 3400, 0.6, (t) => 0.3 * Math.exp(-t / 0.18));
  return finish(o, he ? 1 : 0.95, 0.12);
}
/** Fire takes hold: a soft blow, and a rush of air that goes over into crackling. */
export function flare(r: Rng): Wave {
  const o = blank(2.3); thump(o, 0, 0.6, 92, 40, 0.07, (t) => 1.5 * (1 - Math.exp(-t / 0.012)) * Math.exp(-t / 0.13)); hiss(o, 0, 1.6, r, 'low', (t) => 240 + 2100 * Math.exp(-t / 0.17), 0.7, (t) => 2 * (1 - Math.exp(-t / 0.035)) * Math.exp(-t / 0.3)); hiss(o, 0.02, 2.2, r, 'band', (t) => 620 + 1100 * Math.exp(-t / 0.3), 0.6, (t) => 0.7 * (1 - Math.exp(-t / 0.06)) * Math.exp(-t / 0.9));
  for (let t = 0.12; t < 2; t += r.range(0.02, 0.11)) tap(o, t, r.next() ** 2 * 1.4 * Math.exp(-t / 2), r, r.range(1300, 4800)); return finish(o, 0.85, 0.25);
}
/** Ears that have heard too much. */
export function ringing(r: Rng): Wave { const o = blank(3.4), f = r.range(4050, 4250); for (const [k, a] of [[1, 0.6], [1.006, 0.5], [1.51, 0.2]] as const) for (let i = 0; i < o.length; i++) { const t = i / RATE; o[i]! += Math.sin(TAU * f * k * t) * a * (1 - Math.exp(-t / 0.06)) * Math.exp(-t / 0.95); } return finish(o, 0.6, 0.4); }
export function hurt(r: Rng): Wave { const o = blank(0.4); thump(o, 0, 0.3, 150, 62, 0.03, fade(0.055)); hiss(o, 0, 0.12, r, 'low', 800, 0.8, (t) => 0.9 * Math.exp(-t / 0.026)); return finish(o, 0.6); }

/** Tells the shooter that a bullet has met a dummy. */
export function tick(head: boolean, r: Rng): Wave { const o = blank(head ? 0.24 : 0.09); ring(o, 0, head ? [[2640, 0.03, 0.6], [3960, 0.022, 0.4], [5310, 0.014, 0.2]] : [[1480, 0.008, 0.7], [2230, 0.006, 0.5]], 1, r); return finish(o, 0.5, 0.004); }

/** A plucked gut string over a small wooden body: the voice of the dombra, used for signals and menus. */
export function pluck(freq: number, dur: number, brightness: number, r: Rng): Wave {
  const n = Math.ceil(dur * RATE), o = new Float32Array(n), blend = 0.5, span = RATE / freq - blend, N = Math.floor(span - 0.2), d = span - N, c = (1 - d) / (1 + d), line = new Float32Array(N), loss = Math.pow(10, -3 / (freq * dur * 1.1)), raw = new Float32Array(N); let s = 0;
  for (let i = 0; i < N; i++) { s += (r.next() * 2 - 1 - s) * (0.25 + 0.75 * brightness); raw[i] = s; } const pick = Math.round(N * 0.19); for (let i = 0; i < N; i++) line[i] = raw[i]! - 0.9 * raw[(i + N - pick) % N]!;
  let at = 0, last = 0, ax = 0, ay = 0; const A = new Filter(), B = new Filter(); for (let i = 0; i < n; i++) { const x = line[at]!, y = (x * (1 - blend) + last * blend) * loss; last = x; const z = c * y + ax - c * ay; ax = y; ay = z; line[at] = z; at = (at + 1) % N; A.run(x, 245, 3); B.run(x, 520, 3); o[i] = x * 0.55 + A.band * 0.8 + B.band * 0.6; }
  return finish(o, 0.6, 0.06);
}

export const AMBIENCE = ['wind', 'fire', 'water', 'birds', 'flies', 'drip'] as const;
export type AmbienceKind = (typeof AMBIENCE)[number];
/** Endless sounds of a place. What runs over the end is laid over the beginning, so the loop has no seam. */
export function ambience(kind: AmbienceKind, r: Rng): Wave {
  const sec = { wind: 9, fire: 6, water: 5, birds: 13, flies: 5, drip: 8 }[kind], over = 1, o = blank(sec + over), T = sec + over, sway = (p: number, a: number): Env => { const x = r.range(0, TAU), y = r.range(0, TAU); return (t) => 1 + a * (0.6 * Math.sin((TAU * t) / p + x) + 0.4 * Math.sin((TAU * t) / (p * 0.37) + y)); }; let level = 0.5;
  switch (kind) {
    case 'wind': { const a = sway(4.3, 0.6), f = sway(5.1, 0.45), g = sway(3.1, 0.8), h = sway(2.7, 0.12); hiss(o, 0, T, r, 'low', (t) => 330 * f(t), 0.9, a); hiss(o, 0, T, r, 'band', (t) => 760 * h(t), 9, (t) => 0.8 * Math.max(0, g(t) - 0.7)); break; }
    case 'fire': { hiss(o, 0, T, r, 'low', 210, 0.7, sway(0.9, 0.35)); for (let t = 0; t < T - 0.1; t += r.range(0.012, 0.12)) { const big = r.chance(0.09), a = big ? r.range(0.9, 1.6) : r.next() ** 3; tap(o, t, a, r, r.range(1200, 5200)); if (big) thump(o, t, 0.05, 300, 130, 0.01, (x) => 0.7 * Math.exp(-x / 0.01)); } break; }
    case 'water': { hiss(o, 0, T, r, 'band', 1500, 0.5, sway(1.7, 0.2)); for (let i = o.length - 1; i >= 0; i--) o[i]! *= 0.16; for (let t = 0; t < T - 0.2; t += r.range(0.004, 0.05)) bubble(o, t, r.range(380, 1700), r.next() ** 2 * 0.6, r); break; }
    case 'birds': { for (let c = 0.3; c < sec - 1.2; c += r.range(0.8, 2.3)) { const far = r.range(0.25, 1), base = r.range(2500, 4600), up = r.sign(), n = r.int(2, 6), gap = r.range(0.09, 0.2); for (let i = 0; i < n; i++) { const d = r.range(0.045, 0.1), a = Math.round((c + i * gap) * RATE), f = base * r.range(0.94, 1.06), sw = up * r.range(0.12, 0.35), tr = r.range(20, 46); let p = 0; for (let j = 0; j < d * RATE && a + j < o.length; j++) { const t = j / RATE; p += (TAU * f * (1 + sw * (t / d - 0.5) + 0.05 * Math.sin(TAU * tr * t))) / RATE; o[a + j]! += (Math.sin(p) + 0.14 * Math.sin(2 * p)) * far * bell(d)(t); } } } level = 0.42; break; }
    case 'flies': { for (let v = 0; v < 3; v++) { const f = sway(r.range(0.7, 1.4), 0.09), a = sway(r.range(0.8, 1.9), 0.95), b = r.range(176, 232), F = new Filter(); let p = r.next(); for (let i = 0; i < o.length; i++) { const t = i / RATE; p += (b * f(t)) / RATE; p -= Math.floor(p); F.run(p * 2 - 1, 1500, 0.8); o[i]! += (F.low - 0.5 * F.band) * Math.max(0, a(t)) * 0.4; } } level = 0.36; break; }
    case 'drip': { for (let t = 0.4; t < sec - 1; t += r.range(0.7, 2.1)) { const f = r.range(620, 1250), a = r.range(0.4, 1); bubble(o, t, f, a, r); bubble(o, t + r.range(0.05, 0.11), f * 1.3, a * 0.35, r); tap(o, t, a * 0.12, r, 3600); } break; }
  }
  const n = sec * RATE, k = over * RATE, w = o.slice(0, n); for (let i = 0; i < k; i++) { const x = i / k; w[i] = o[i]! * Math.sin((x * Math.PI) / 2) + o[n + i]! * Math.cos((x * Math.PI) / 2); }
  let m = 1e-9, mean = 0; for (const x of w) mean += x / n; for (let i = 0; i < n; i++) { w[i]! -= mean; m = Math.max(m, Math.abs(w[i]!)); } for (let i = 0; i < n; i++) w[i]! *= level / m; return w;
}

export const ROOMS = ['court', 'room', 'hall', 'tunnel'] as const;
export type RoomKind = (typeof ROOMS)[number];
/** Length of the answer (s), brightness at the start (Hz), first walls (s), share of single echoes. */
const ROOM: Record<RoomKind, readonly [number, number, readonly number[], number]> = { court: [0.95, 3600, [0.031, 0.052, 0.083, 0.121], 0.75], room: [0.5, 4200, [0.006, 0.011, 0.017], 0.4], hall: [2.1, 5200, [0.019, 0.033, 0.048, 0.071], 0.35], tunnel: [1.5, 2400, [0.009, 0.016, 0.034, 0.068], 0.6] };
/** How a place answers a sound, for the left and the right ear. */
export function room(kind: RoomKind, r: Rng): [Wave, Wave] {
  const [T, f, walls, lone] = ROOM[kind], ear = (): Wave => { const o = blank(T * 1.15); hiss(o, walls[0]!, T * 1.15 - walls[0]!, r, 'low', (t) => 350 + f * Math.exp((-3.2 * t) / T), 0.6, (t) => (1 - Math.exp(-t / 0.01)) * Math.exp((-6.9 * t) / T)); for (const w of walls) hiss(o, w * r.range(0.93, 1.07), 0.004, r, 'low', f * 1.3, 0.6, () => lone * 3 * Math.exp(-w * 9)); return finish(o, 0.8, 0.05); }; return [ear(), ear()];
}
