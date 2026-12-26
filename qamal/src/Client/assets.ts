/** Loads everything a session needs and reports how far it is. */
import { NavMesh } from '../Bots/navmesh.ts';
import { drop } from '../Engine/memory.ts';
import { unpackBaked, type BakedMap } from '../Maps/lightData.ts';
import { freshMap } from '../Maps/registry.ts';
import type { MapData } from '../Maps/types.ts';
import { MATERIAL_NAMES } from '../Materials/library.ts';
import { unpackModel, type ModelFile } from '../Models/modelFile.ts';
import type { Look } from '../Models/wear.ts';
import type { GameRenderer } from '../Rendering/renderer.ts';
import { synthesize, type MaterialArrays } from '../Textures/synth.ts';

export type LoadStep = 'files' | 'map' | 'textures';
/** One town with its light and the places where bots can walk. */
export interface Town { map: MapData; baked: BakedMap; nav: NavMesh }
export interface Assets extends Town { arms: Record<Look, ModelFile>; people: ModelFile; arrays: MaterialArrays }
type Tell = (step: LoadStep, share: number) => void;

/** Lets the browser draw the progress before the next long step. */
export const breathe = (): Promise<void> => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); })); });

async function unzip(url: string, onBytes: (n: number) => void): Promise<Uint8Array> {
  const res = await fetch(url); if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  const count = new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({ transform(c, out) { onBytes(c.byteLength); out.enqueue(c); } });
  // some servers unpack the files on the way because they look compressed
  const [a, b] = res.body.pipeThrough(count).tee(), head = await first(a); return new Uint8Array(await new Response(head[0] === 0x1f && head[1] === 0x8b ? b.pipeThrough(new DecompressionStream('gzip')) : b).arrayBuffer());
}
async function first(s: ReadableStream<Uint8Array<ArrayBuffer>>): Promise<Uint8Array> { const r = s.getReader(), { value } = await r.read(); void r.cancel(); return value ?? new Uint8Array(); }

/** Sizes in bytes, only for the progress bar: a big town, and people with their arms. */
const TOWN = 4_000_000, PEOPLE = 1_180_000;
/** What is known only once the file is there. */
const settle = (id: string, file: Uint8Array): Town => { const map = freshMap(id), baked = unpackBaked(file); drop(file); return { map, baked, nav: NavMesh.fromFile(baked.nav) }; };

/** Everything that a town needs, once people, weapons and materials are there. */
export async function loadTown(id: string, base: string, tell: Tell): Promise<Town> {
  let got = 0; tell('files', 0); const file = await unzip(`${base}maps/${id}.qmap`, (n) => tell('files', Math.min(1, (got += n) / TOWN) * 0.5)); tell('map', 0.5); await breathe(); return settle(id, file);
}
export async function loadAssets(g: GameRenderer, id: string, base: string, tell: Tell): Promise<Assets> {
  let got = 0; const seen = (n: number): void => tell('files', Math.min(1, (got += n) / (TOWN + PEOPLE)) * 0.3); tell('files', 0);
  const [town, attRaw, defRaw, peopleRaw] = await Promise.all([`maps/${id}.qmap`, 'models/arms-att.bin', 'models/arms-def.bin', 'models/people.bin'].map((f) => unzip(base + f, seen))) as [Uint8Array, Uint8Array, Uint8Array, Uint8Array];
  tell('map', 0.3); await breathe(); const t = settle(id, town), arms = { att: unpackModel(attRaw), def: unpackModel(defRaw) }, people = unpackModel(peopleRaw);
  tell('textures', 0.36); await breathe(); return { ...t, arms, people, arrays: await synthesize(g.r, MATERIAL_NAMES.slice(), g.q.texture, (n, all) => tell('textures', 0.36 + (n / all) * 0.44)) };
}
