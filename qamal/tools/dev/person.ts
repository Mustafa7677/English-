/** Developer view of people in a town (?map=sarai&q=high): __view("x,y,z,yaw,pitch[,fov]"), __pose([{ x, y, z, yaw, look, id, ...posture }]). */
import { carry, wayOf } from '../../src/Animation/carry.ts';
import { axisAngle, Xf } from '../../src/Animation/xf.ts';
import type { Posture } from '../../src/Animation/figure.ts';
import { loadMap } from '../../src/Maps/registry.ts';
import { unpackBaked } from '../../src/Maps/lightData.ts';
import { MATERIAL_NAMES } from '../../src/Materials/library.ts';
import { unpackModel } from '../../src/Models/modelFile.ts';
import type { Look } from '../../src/Models/person.ts';
import { PeopleView } from '../../src/Rendering/peopleView.ts';
import { GameRenderer, QUALITY, type QualityName } from '../../src/Rendering/renderer.ts';
import { synthesize } from '../../src/Textures/synth.ts';
interface Stand extends Partial<Posture> { x: number; y: number; z: number; yaw: number; look: Look; id: string }
const ask = new URLSearchParams(location.search), town = ask.get('map') ?? 'sarai', Q = (ask.get('q') ?? 'high') as QualityName;
const gz = async (url: string): Promise<Uint8Array> => new Uint8Array(await new Response((await fetch(url)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), g = new GameRenderer(document.getElementById('c') as HTMLCanvasElement, { ...QUALITY[Q], shadow: 2048 }), map = loadMap(town), arrays = await synthesize(g.r, MATERIAL_NAMES.slice(), QUALITY[Q].texture);
g.setLevel(map, unpackBaked(await gz(`/maps/${town}.qmap`)), arrays); const people = new PeopleView(g, arrays.layer, unpackModel(await gz('/models/people.bin'))); let cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 60, viewFov: 54 }, all: Stand[] = [];
const draw = (): void => { for (const d of [...people.dolls]) people.remove(d); for (const s of all) { const d = people.add(s.look)!, vm = carry(s.id); d.figure.solve({ pitch: 0, eye: 64, duck: 0, vf: 0, vl: 0, gait: 0, ground: true, way: wayOf(s.id), ...s }, vm); d.root.pos(s.x, s.y, s.z).rot(axisAngle(0, 0, 1, s.yaw)); people.place(d, s.id, new Xf().mul(d.root, d.figure.gun), (_n, o) => { o.pos(0, 0, 0).rot([0, 0, 0, 1]); return true; }, cam); } g.post.cut(); for (let i = 0; i < 2; i++) g.render(cam, 0.5, false); };
Object.assign(window, { __view: (v: string) => { const [x = 0, y = 0, z = 0, yaw = 0, pitch = 0, fov = 60] = v.split(',').map(Number); cam = { ...cam, x, y, z, yaw, pitch, fov }; draw(); }, __pose: (s: Stand[]) => { all = s; draw(); }, __ready: true });
