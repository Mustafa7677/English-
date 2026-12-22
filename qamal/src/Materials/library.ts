import data from '../Config/materials.json' with { type: 'json' };
import { surfaceId, type SurfaceName } from '../Physics/surfaces.ts';

export interface WorldMaterial {
  name: string;
  surface: number;
  tile: number;
  albedo: readonly [number, number, number];
  pen: number;
  relief: number;
}

export type MaterialName = keyof typeof data.world;
export const MATERIAL_NAMES = Object.keys(data.world) as MaterialName[];

const table = new Map<string, WorldMaterial>();
for (const name of MATERIAL_NAMES) {
  const m = data.world[name];
  table.set(name, {
    name, surface: surfaceId(m.surface as SurfaceName), tile: m.tile,
    albedo: m.albedo as unknown as [number, number, number], pen: m.pen, relief: m.relief,
  });
}
export function material(name: string): WorldMaterial {
  const m = table.get(name);
  if (!m) throw new Error(`Unknown material "${name}"`);
  return m;
}
/** Average penetration modifier of a surface class. */
export function penetrationOf(surface: number): number {
  let sum = 0, n = 0;
  for (const m of table.values()) if (m.surface === surface) { sum += m.pen; n++; }
  return n ? sum / n : 0.4;
}
