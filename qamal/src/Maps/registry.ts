/** All maps known to the game. Building one is lazy because it costs a few hundred milliseconds. */
import { buildOtyrar, OTYRAR_META } from './otyrar.ts';
import { buildSarai, SARAI_META } from './sarai.ts';
import type { MapData, MapMeta } from './types.ts';

export interface MapEntry { meta: MapMeta; build: () => MapData }
export const MAPS: Record<string, MapEntry> = {
  sarai: { meta: SARAI_META, build: buildSarai },
  otyrar: { meta: OTYRAR_META, build: buildOtyrar },
};
export const MAP_IDS = Object.keys(MAPS);
const cache = new Map<string, MapData>();
export function loadMap(id: string): MapData {
  const e = MAPS[id];
  if (!e) throw new Error(`Unknown map "${id}"`);
  let d = cache.get(id);
  if (!d) { d = e.build(); cache.set(id, d); }
  return d;
}
