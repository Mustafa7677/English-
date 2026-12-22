/** Loads everything a session needs and reports how far it is. */
import { NavMesh } from '../Bots/navmesh.ts';
import { unpackBaked, type BakedMap } from '../Maps/lightData.ts';
import { loadMap } from '../Maps/registry.ts';
import type { MapData } from '../Maps/types.ts';
import { MATERIAL_NAMES } from '../Materials/library.ts';
import { unpackModel, type ModelFile } from '../Models/modelFile.ts';
import type { GameRenderer } from '../Rendering/renderer.ts';
import { synthesize, type MaterialArrays } from '../Textures/synth.ts';

export type LoadStep = 'files' | 'map' | 'textures' | 'level' | 'ready';
export interface Assets { map: MapData; baked: BakedMap; arms: ModelFile; people: ModelFile; /** Where bots can walk. */ nav: NavMesh; arrays: MaterialArrays }

/** Lets the browser draw the progress before the next long step. */
export const breathe = (): Promise<void> => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });

async function unzip(url: string, onBytes: (n: number) => void): Promise<Uint8Array> {
  const res = await fetch(url); if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  const count = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(c, out) { onBytes(c.byteLength); out.enqueue(c); } });
  // some servers unpack the files on the way because they look compressed
  const [a, b] = res.body.pipeThrough(count).tee(), head = await first(a); return new Uint8Array(await new Response(head[0] === 0x1f && head[1] === 0x8b ? b.pipeThrough(new DecompressionStream('gzip')) : b).arrayBuffer());
}
async function first(s: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<Uint8Array> { const r = s.getReader(), { value } = await r.read(); void r.cancel(); return value ?? new Uint8Array(); }

/** Sizes in bytes, only for the progress bar. */
const SIZE = 4_880_000;

export async function loadAssets(g: GameRenderer, id: string, base: string, tell: (step: LoadStep, share: number) => void): Promise<Assets> {
  let got = 0; const seen = (n: number): void => { got += n; tell('files', Math.min(1, got / SIZE) * 0.3); }; tell('files', 0);
  const [qmap, armsRaw, peopleRaw] = await Promise.all([`maps/${id}.qmap`, 'models/arms-att.bin', 'models/people.bin'].map((f) => unzip(base + f, seen))) as [Uint8Array, Uint8Array, Uint8Array];
  tell('map', 0.3); await breathe(); const map = loadMap(id), baked = unpackBaked(qmap), arms = unpackModel(armsRaw), people = unpackModel(peopleRaw), nav = NavMesh.fromFile(baked.nav);
  tell('textures', 0.36); await breathe(); const arrays = await synthesize(g.r, MATERIAL_NAMES.slice(), g.q.texture, (n, all) => tell('textures', 0.36 + (n / all) * 0.44));
  tell('level', 0.82); await breathe(); g.setLevel(map, baked, arrays); return { map, baked, arms, people, nav, arrays };
}
