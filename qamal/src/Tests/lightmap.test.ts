import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpackBaked } from '../Maps/lightData.ts';
import { bendAt, faceFrame, faceSolve, layoutLightmap, lightFrame } from '../Maps/lightmap.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import type { Face, MapData } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { cross, dot, sub, v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';

const slantedOf = (map: MapData): Face[] => map.faces.filter((f) => Math.max(Math.abs(dot(f.n, f.u)), Math.abs(dot(f.n, f.v))) > 0.01);
/** How far the points of a face lie off its plane. */
const riseOf = (f: Face): number[] => { const D = dot(f.p[0]!, f.n); return f.p.map((p) => dot(p, f.n) - D); };
/** Slopes that people walk on, with nothing right above them. */
const rampsOf = (map: MapData): Face[] => { const world = new CollisionWorld(map.brushes); return slantedOf(map).filter((f) => { const k = 1 / f.p.length, c = f.p.reduce((a, p) => v3(a.x + p.x * k, a.y + p.y * k, a.z + p.z * k), v3()), t = world.ray(v3(c.x, c.y, c.z + 2), v3(c.x, c.y, c.z + 72), MASK.PLAYER); return f.n.z > 0.7 && !t.hit && !t.startSolid; }); };

it('the towns have bent faces and ramps to look at', () => { const all = MAP_IDS.map(loadMap); expect(all.flatMap((m) => m.faces).filter((f) => riseOf(f).some((x) => Math.abs(x) > 1)).length).toBeGreaterThan(20); expect(all.flatMap(rampsOf).length).toBeGreaterThan(10); });

describe.each(MAP_IDS)('places in the light atlas of %s', (town) => {
  const map = loadMap(town), slanted = slantedOf(map);
  it('lead back to the same point of the face, on slopes and bent faces too', () => {
    let worst = 0;
    for (const f of map.faces) {
      const { s, t, d } = faceSolve(f.n, f.u, f.v), D = dot(f.p[0]!, f.n), flat = f.p.flatMap((p) => [dot(p, f.u), dot(p, f.v)]), rise = riseOf(f);
      // the middle and the corners of the triangles that are drawn
      for (let k = 1; k < f.p.length - 1; k++) for (const w of [[1 / 3, 1 / 3, 1 / 3], [0.98, 0.01, 0.01], [0.01, 0.98, 0.01], [0.01, 0.01, 0.98], [0.1, 0.45, 0.45]] as const) { const T = [f.p[0]!, f.p[k]!, f.p[k + 1]!], mix = (c: 'x' | 'y' | 'z'): number => T[0]![c] * w[0] + T[1]![c] * w[1] + T[2]![c] * w[2], p = { x: mix('x'), y: mix('y'), z: mix('z') }, a = dot(p, f.u), b = dot(p, f.v), h = D + bendAt(flat, rise, 0, f.p.length, a, b), e = sub({ x: s.x * a + t.x * b + d.x * h, y: s.y * a + t.y * b + d.y * h, z: s.z * a + t.z * b + d.z * h }, p); worst = Math.max(worst, Math.hypot(e.x, e.y, e.z)); }
    }
    expect(worst).toBeLessThan(0.02);
  });
  it('use the same directions as the wall shader', () => {
    for (const f of map.faces) { const { t, b } = lightFrame(f), c = cross(f.n, t); expect(Math.abs(dot(t, f.n))).toBeLessThan(1e-6); expect(Math.hypot(t.x, t.y, t.z)).toBeCloseTo(1, 6); expect(Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z)).toBeLessThan(1e-6); }
    for (const f of map.faces.filter((x) => !slanted.includes(x)).slice(0, 400)) { const a = faceFrame(f), l = lightFrame(f); expect(dot(a.t, l.t)).toBeCloseTo(1, 4); expect(dot(a.b, l.b)).toBeCloseTo(1, 4); }
  });
});

describe.each(MAP_IDS)('the baked light of %s', (town) => {
  const map = loadMap(town);
  it('reaches every ramp that people walk on', () => {
    const lay = layoutLightmap(map.faces), b = unpackBaked(new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/maps/${town}.qmap`, import.meta.url))))), ramps = rampsOf(map);
    for (const f of ramps) { let sum = 0; const l = f.lm!; for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) { const e = b.lmE[(l.y + y) * lay.w + l.x + x]!; sum += ((e & 511) + ((e >> 9) & 511) + ((e >> 18) & 511)) * 2 ** ((e >>> 27) - 24); } expect(sum / (l.w * l.h), `${f.mat} at ${Object.values(f.p[0]!).join(',')}`).toBeGreaterThan(0.05); }
  });
});
