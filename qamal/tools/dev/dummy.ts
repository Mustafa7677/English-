/** Developer view of the practice dummies in the level: view = "x,y,z,yaw,pitch[,fov]" */
import { DummyView } from '../../src/Rendering/dummyView.ts';
import { hurtDummy, newDummy, stepDummy } from '../../src/Game/dummies.ts';
import { SPOTS } from '../../src/Game/spots.ts';
import { loadMap } from '../../src/Maps/registry.ts';
import { unpackBaked } from '../../src/Maps/lightData.ts';
import { MATERIAL_NAMES } from '../../src/Materials/library.ts';
import { v3 } from '../../src/Physics/vec.ts';
import { CollisionWorld } from '../../src/Physics/world.ts';
import { GameRenderer, QUALITY } from '../../src/Rendering/renderer.ts';
import { synthesize } from '../../src/Textures/synth.ts';
const q = new URLSearchParams(location.search), g = new GameRenderer(document.getElementById('c') as HTMLCanvasElement, { ...QUALITY.high, shadow: 2048 }), map = loadMap('sarai'), arrays = await synthesize(g.r, MATERIAL_NAMES.slice(), 512), res = await fetch('/maps/sarai.qmap');
g.setLevel(map, unpackBaked(new Uint8Array(await new Response(res.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())), arrays);
const list = SPOTS.sarai!.map((s, i) => newDummy(i + 1, s)), view = new DummyView(g, arrays.layer, list), w = new CollisionWorld(map.brushes);
if (q.has('fall')) { for (const d of list) hurtDummy(d, 500, 'chest', v3(Math.cos(d.yaw / 57.3 + Number(q.get('fall'))), Math.sin(d.yaw / 57.3 + Number(q.get('fall'))), 0)); for (let i = 0; i < 90; i++) for (const d of list) stepDummy(d, w, v3(), () => {}); }
const show = (s: string): void => { const [x = 0, y = 0, z = 0, yaw = 0, pitch = 0, fov = 60] = s.split(',').map(Number); view.update({ x, y, z }); g.post.cut(); for (let i = 0; i < 2; i++) g.render({ x, y, z, yaw, pitch, roll: 0, fov, viewFov: 54 }, 0.5, false); };
show(q.get('v') ?? '-60,-1500,56,-19,3');
(window as unknown as { __view: (s: string) => void }).__view = show; (window as unknown as { __ready: boolean }).__ready = true;
