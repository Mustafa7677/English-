/** Registry of weapon models. */
import { PartKit } from './parts.ts';
import { sunqar, tarlan, tarpan } from './carbines.ts';
import { bodene, borsyq, jasyn, qarlygash, qarsaq, shegirtke } from './compact.ts';
import { decoy, flashNade, heNade, incendiary, kit, molotov, resonator, smokeNade } from './gear.ts';
import { burkit, dauyl, kirpi, lashyn, nar, qaban, qodas } from './heavy.ts';
import { ayu, bura, jebe, naizagai } from './longguns.ts';
import { qasqyr } from './rifles.ts';
import { aibalta, ara, qanjar, saryshaian, susar, torgai, tulki } from './sidearms.ts';

export const WEAPON_MODELS: Record<string, (g: PartKit) => void> = { qasqyr, sunqar, tarlan, tarpan, naizagai, jebe, ayu, bura, torgai, tulki, susar, aibalta, saryshaian, ara, qarlygash, borsyq, shegirtke, bodene, qarsaq, qaban, kirpi, qodas, nar, burkit, lashyn, dauyl, jasyn, qanjar, smoke: smokeNade, flash: flashNade, he: heNade, molotov, incendiary, decoy, resonator, kit };
/** The models that somebody asked for last. All of them together take 40 MB, and whoever draws one keeps its own copy on the graphics card. */
const cache = new Map<string, PartKit>(), KEPT = 4;
/** lod 0 for the player's own hands, 1 for other players and items on the ground. */
export function weaponModel(id: string, lod = 0): PartKit {
  const key = `${id}|${lod}`; let g = cache.get(key);
  if (g) cache.delete(key); else { const f = WEAPON_MODELS[id]; if (!f) throw new Error(`No model for weapon "${id}"`); g = new PartKit(lod); f(g); }
  cache.set(key, g); if (cache.size > KEPT) cache.delete(cache.keys().next().value!); return g;
}
