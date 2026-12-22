/** Names of the parts of a map, for the HUD and the radar. */
import type { MapData, Text3 } from '../Maps/types.ts';
import type { V3 } from '../Physics/vec.ts';

/** Name of the smallest named area around a point. */
export function placeAt(map: MapData, p: V3): Text3 | null {
  let best: Text3 | null = null, size = Infinity;
  for (const c of map.callouts) { if (p.x < c.x0 || p.x > c.x1 || p.y < c.y0 || p.y > c.y1 || p.z < c.z0 - 4 || p.z > c.z1) continue; const a = (c.x1 - c.x0) * (c.y1 - c.y0); if (a < size) { size = a; best = c.name; } }
  return best;
}
