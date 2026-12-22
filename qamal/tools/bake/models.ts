/** Sculpts the organic models once and stores them as files: node tools/bake/models.ts [arms] [people] */
import { gzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { armWeights, sculptArm } from '../../src/Models/hand.ts';
import { packModel, SkinBuilder, skinToFile } from '../../src/Models/modelFile.ts';
import { sculptPerson } from '../../src/Models/person.ts';

const want = process.argv.slice(2), out = new URL('../../public/models/', import.meta.url); mkdirSync(out, { recursive: true });
const save = (name: string, data: Uint8Array): void => { const z = gzipSync(data, { level: 9 }); writeFileSync(new URL(name, out), z); console.log(`${name}: ${(z.length / 1024).toFixed(0)} KB`); };
if (!want.length || want.includes('arms')) for (const team of ['att', 'def'] as const) {
  const t0 = Date.now(), meta: Record<string, unknown> = {}, arrays: Record<string, never> = {};
  for (const side of ['r', 'l'] as const) {
    const b = new SkinBuilder(), pieces = sculptArm(team, side, 1); let n = 0;
    for (const p of pieces) { n += p.mesh.idx.length / 3; b.add(p.mesh, p.mat, p.tint, p.wear, armWeights, (x, y, z, _nx, ny, nz) => (x < 0.2 ? [x * p.uv, Math.atan2(y, z) * 1.6 * p.uv] : Math.abs(nz) > 0.55 ? [x * p.uv, y * p.uv] : [x * p.uv, (z + (ny > 0 ? 3 : -3)) * p.uv])); }
    const f = skinToFile(b.data(), side); meta[side] = f.meta; Object.assign(arrays, f.arrays);
    console.log(`arm ${team} ${side}: ${n} triangles, ${pieces.length} pieces, ${Date.now() - t0} ms`);
  }
  save(`arms-${team}.bin`, packModel({ meta, arrays }));
}
/** Both looks in one file, each for near and for far. */
if (!want.length || want.includes('people')) {
  const meta: Record<string, unknown> = {}, arrays: Record<string, never> = {};
  for (const look of ['att', 'def'] as const) for (const [name, share] of [['', 1], ['Far', 0.3]] as const) {
    const t0 = Date.now(), b = new SkinBuilder(), pieces = sculptPerson(look, share); let n = 0; for (const p of pieces) { n += p.mesh.idx.length / 3; b.add(p.mesh, p.mat, p.tint, p.wear, p.bones, p.skin); }
    const f = skinToFile(b.data(), `${look}${name}`); meta[`${look}${name}`] = f.meta; Object.assign(arrays, f.arrays); console.log(`person ${look}${name}: ${n} triangles, ${pieces.length} pieces, ${Date.now() - t0} ms`);
  }
  save('people.bin', packModel({ meta, arrays }));
}
