/** What the two sides wear: one can tell at once who it is, in every part of every town, in the sun and in the shade. */
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { sampleProbes, unpackBaked } from '../Maps/lightData.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import { unpackModel } from '../Models/modelFile.ts';
import { WEAR, type Look } from '../Models/wear.ts';
import { kinder } from '../Rendering/kinder.ts';
import { navOf } from './helpers.ts';

const file = (name: string): Uint8Array => new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/${name}`, import.meta.url))));
const lum = (c: readonly number[]): number => c[0]! * 0.2126 + c[1]! * 0.7152 + c[2]! * 0.0722;
/** A colour as the eye tells it from others: lightness 0..100, red against green, yellow against blue. */
const lab = (c: readonly number[]): [number, number, number] => { const [r, g, b] = c as [number, number, number], f = (v: number): number => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116), x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(lum(c)), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
/** The cloth of one side as it melts together far away, in such a light; a white wall in the open shade is nearly white. */
const seen = (look: Look, light: readonly number[]): [number, number, number] => { const { coat, sleeve, legs } = WEAR[look]; return lab([0, 1, 2].map((i) => ((coat[i]! * 0.4 + sleeve[i]! * 0.2 + legs[i]! * 0.4) * light[i]!) / 2)); };
const light = (...rgb: number[]): Float32Array => Float32Array.from(rgb.flatMap((v) => [v, 0, 0, v * 0.3]));
const at = (sh: Float32Array): number[] => [sh[0]!, sh[4]!, sh[8]!];

describe('the light on people', () => {
  it('is as it falls where there is enough of it and it has no colour', () => { const s = light(1.5, 1.5, 1.5); expect([...kinder(light(1.5, 1.5, 1.5))].map((v) => +v.toFixed(3))).toEqual([...s].map((v) => +v.toFixed(3))); });
  it('has less colour than on the walls, but as much strength', () => { const s = light(1.8, 0.83, 0.37), k = kinder(light(1.8, 0.83, 0.37)); expect(lum(at(k))).toBeCloseTo(lum(at(s)), 3); expect(k[0]! / k[8]!, 'red against blue').toBeLessThan((s[0]! / s[8]!) * 0.6); expect(k[0]!, 'still a warm one').toBeGreaterThan(k[8]!); });
  it('is never quite dark, and what is darker stays darker', () => { const of = (v: number): number => lum(at(kinder(light(v, v, v)))); expect(of(0.2)).toBeGreaterThan(0.4); expect(of(0.1)).toBeLessThan(of(0.3)); expect(of(0.3)).toBeLessThan(of(0.6)); expect(of(0)).toBeGreaterThanOrEqual(0); expect(Number.isFinite(of(0))).toBe(true); });
  it('comes from the same side as before', () => { const s = light(0.3, 0.2, 0.1); s[1] = s[5] = s[9] = 0.05; const k = kinder(Float32Array.from(s)); expect(k[1]! / k[0]!).toBeGreaterThan(0.1); expect(k[3]!).toBeGreaterThan(0); });
});

describe('the clothes of the two sides', () => {
  for (const id of MAP_IDS) it(`can be told apart everywhere in ${id}`, () => {
    const { probes } = unpackBaked(file(`maps/${id}.qmap`)), n = navOf(id), sh = new Float32Array(12); let all = 0; const alike: string[] = [];
    for (const a of n.areas) { if (Math.min(a.x1 - a.x0, a.y1 - a.y0) < 40) continue; const p = n.center(a), l = at(kinder(sampleProbes(probes, p.x, p.y, p.z + 44, sh))), A = seen('att', l), D = seen('def', l), d = Math.hypot(A[1] - D[1], A[2] - D[2]); all++; if (d < 34 || A[1] < 10 || D[2] > -4) alike.push(`${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}: ${d.toFixed(0)} apart, red ${A[1].toFixed(0)}, blue ${(-D[2]).toFixed(0)}`); }
    expect(all).toBeGreaterThan(60); expect(alike.length / all, alike.slice(0, 5).join('; ')).toBeLessThan(0.01);
  });
  it('are baked into the files of people and of arms', () => {
    const has = (tm: ArrayLike<number>, c: readonly number[]): boolean => { const [r, g, b] = c.map((v) => Math.round(v * 102)) as [number, number, number]; for (let i = 0; i < tm.length; i += 4) if (tm[i] === r && tm[i + 1] === g && tm[i + 2] === b) return true; return false; }, people = unpackModel(file('models/people.bin')).arrays;
    for (const look of ['att', 'def'] as const) {
      for (const [part, c] of Object.entries(WEAR[look])) for (const far of ['', 'Far']) if (!(far && (part === 'pad' || part === 'glove'))) expect(has(people[`${look}${far}tm`]!, c), `${look}${far} ${part}`).toBe(true);
      const arms = unpackModel(file(`models/arms-${look}.bin`)).arrays; for (const s of ['r', 'l']) for (const part of ['sleeve', 'glove', 'pad'] as const) expect(has(arms[`${s}tm`]!, WEAR[look][part]), `arm ${look} ${s} ${part}`).toBe(true);
    }
  });
});
