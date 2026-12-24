/** Developer view of a level from a fixed point: ?map=sarai&at=x,y,z,yaw,pitch&q=high&fov=73.74 */
import { Ripples } from '../../src/Effects/ripples.ts';
import { loadMap } from '../../src/Maps/registry.ts';
import { unpackBaked, type BakedMap } from '../../src/Maps/lightData.ts';
import { MATERIAL_NAMES } from '../../src/Materials/library.ts';
import { GlassView, RINGS } from '../../src/Rendering/glassView.ts';
import { GameRenderer, QUALITY, type QualityName } from '../../src/Rendering/renderer.ts';
import { SignView } from '../../src/Rendering/signView.ts';
import { synthesize } from '../../src/Textures/synth.ts';
const q = new URLSearchParams(location.search), id = q.get('map') ?? 'sarai', [x, y, z, yaw, pitch] = (q.get('at') ?? '0,0,64,0,0').split(',').map(Number) as [number, number, number, number, number];
const t0 = performance.now(), log = (s: string): void => console.log(`${(performance.now() - t0).toFixed(0)} ms: ${s}`);
const Q = { ...QUALITY[(q.get('q') ?? 'high') as QualityName] }; if (q.has('tex')) Q.texture = Number(q.get('tex')); if (q.has('shadow')) Q.shadow = Number(q.get('shadow'));
const g = new GameRenderer(document.getElementById('c') as HTMLCanvasElement, Q);
log('renderer'); const map = loadMap(id); log('map');
const arrays = await synthesize(g.r, MATERIAL_NAMES.slice(), Q.texture); log('textures');
let baked: BakedMap | null = null;
if (!q.has('nobake')) try { const res = await fetch(`/maps/${id}.qmap`); if (res.ok && res.body && !(res.headers.get('content-type') ?? '').includes('html')) baked = unpackBaked(new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); } catch (e) { console.log(String(e)); }
log(baked ? 'baked light' : 'no baked light');
g.setLevel(map, baked, arrays); new GlassView(g, map, new Ripples(RINGS).data); new SignView(g, map); log('level');
const show = (v: number[]): void => { g.post.cut(); for (let i = 0; i < Number(q.get('frames') ?? 2); i++) g.render({ x: v[0]!, y: v[1]!, z: v[2]!, yaw: v[3] ?? 0, pitch: v[4] ?? 0, roll: 0, fov: v[5] ?? Number(q.get('fov') ?? 73.74), viewFov: 54 }, 0.5, false); };
show([x, y, z, yaw, pitch ?? 0]);
(window as unknown as { __view: (s: string) => void }).__view = (s) => show(s.split(',').map(Number));
log(`frame, ${g.info.calls} calls, ${g.info.triangles} triangles, chunks ${g.world!.stats.chunks}, props ${g.world!.stats.props}`);
(window as unknown as { __ready: boolean }).__ready = true;
