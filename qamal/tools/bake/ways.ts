/**
 * Computes the ways and the throws of towns anew and puts them into their files. The light stays as it is, so this is only
 * for changes that light does not depend on: places to start at, rules for walking, places to hold.
 * Usage: node tools/bake/ways.ts [map ...] [--throws]   (--throws: the ways stay as well)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { generateNav } from '../../src/Bots/navgen.ts';
import { NavMesh } from '../../src/Bots/navmesh.ts';
import { mapHash, withNav } from '../../src/Maps/lightData.ts';
import { loadMap, MAP_IDS } from '../../src/Maps/registry.ts';
import { CollisionWorld } from '../../src/Physics/world.ts';
import { drill } from './drill.ts';

const args = process.argv.slice(2), only = args.includes('--throws'), ids = args.filter((a) => !a.startsWith('--')); for (const id of ids.length ? ids : MAP_IDS) {
  const t = performance.now(), path = `public/maps/${id}.qmap`, map = loadMap(id), world = new CollisionWorld(map.brushes), file = withNav(new Uint8Array(gunzipSync(readFileSync(path))), (head) => {
    if (head.hash !== mapHash(map)) throw new Error(`${id}: its walls have changed, bake it with bake.ts`); const nav = only ? NavMesh.fromFile(head.nav) : generateNav(world, map); nav.drills = drill(map, nav, world); return nav.toFile();
  }); writeFileSync(path, gzipSync(file, { level: 9 })); console.log(`${id}: ${((performance.now() - t) / 1000).toFixed(1)} s`);
}
