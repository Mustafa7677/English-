/** All maps known to the game. Building one is lazy because it costs a few hundred milliseconds. */
import { ALMATY_META, buildAlmaty } from './almaty.ts';
import { buildOtyrar, OTYRAR_META } from './otyrar.ts';
import { buildSarai, SARAI_META } from './sarai.ts';
import { buildSyganaq, SYGANAQ_META } from './syganaq.ts';
import { buildTaraz, TARAZ_META } from './taraz.ts';
import { buildTortbaq, TORTBAQ_META } from './tortbaq.ts';
import type { MapData, MapMeta } from './types.ts';

/** Where a camera stands and looks. */
export interface Look { x: number; y: number; z: number; yaw: number; pitch: number; fov: number }
export interface MapEntry { meta: MapMeta; build: () => MapData; /** What the first page shows beside the wall, and the picture by which one chooses the town (made by tools/picture.ts). */ view: Look }
export const MAPS: Record<string, MapEntry> = {
  // up silk street to the gate of the bazaar
  sarai: { meta: SARAI_META, build: buildSarai, view: { x: -350, y: -1500, z: 84, yaw: 93, pitch: -3, fov: 46 } },
  // from the square of site A to the mausoleum
  otyrar: { meta: OTYRAR_META, build: buildOtyrar, view: { x: 700, y: 600, z: 172, yaw: 67, pitch: -6, fov: 50 } },
  // over site A to the tomb with its tent of brick
  taraz: { meta: TARAZ_META, build: buildTaraz, view: { x: 330, y: -560, z: 150, yaw: 250, pitch: -8, fov: 50 } },
  // past an apple tree over the fountain to the timber houses and the snow behind them
  almaty: { meta: ALMATY_META, build: buildAlmaty, view: { x: 500, y: 1016, z: 240, yaw: -134, pitch: 3, fov: 62 } },
  // over the crates to the fountain and the gate of the palace
  tortbaq: { meta: TORTBAQ_META, build: buildTortbaq, view: { x: -150, y: -640, z: 130, yaw: 80, pitch: -2, fov: 56 } },
  // up the street of the bazaar to the dome where the ways cross
  syganaq: { meta: SYGANAQ_META, build: buildSyganaq, view: { x: 20, y: -1130, z: 110, yaw: 91, pitch: 2, fov: 52 } },
};
export const MAP_IDS = Object.keys(MAPS);
/** A town of one's own: whoever draws it throws its walls away, because a phone has no room for them twice. */
export function freshMap(id: string): MapData { const e = MAPS[id]; if (!e) throw new Error(`Unknown map "${id}"`); return e.build(); }
const cache = new Map<string, MapData>();
/** The same town for everybody who only looks at it. */
export function loadMap(id: string): MapData { let d = cache.get(id); if (!d) { d = freshMap(id); cache.set(id, d); } return d; }
