/** Weapon in hands, from the eye ("id,team") or orbited ("id,team,turn,tilt,distance,x,y,z,hold") */
import { loadMap } from '../../src/Maps/registry.ts';
import { unpackBaked } from '../../src/Maps/lightData.ts';
import { MATERIAL_NAMES } from '../../src/Materials/library.ts';
import { GameRenderer, QUALITY } from '../../src/Rendering/renderer.ts';
import { synthesize } from '../../src/Textures/synth.ts';
import { ViewRig } from '../../src/Rendering/viewRig.ts';
import { unpackModel } from '../../src/Models/modelFile.ts';
import { HOLDS, type HandAt } from '../../src/Models/weapons/holds.ts';
import { euler, Xf } from '../../src/Animation/xf.ts';
import { newPose, type HandPose } from '../../src/Models/hand.ts';
import grasp from '../../src/Config/grasp.json' with { type: 'json' };
import * as CL from '../../src/Animation/clips.ts';
import { ViewModel } from '../../src/Animation/viewmodel.ts';
import { weapon } from '../../src/Weapons/defs.ts';
const q = new URLSearchParams(location.search), at = (q.get('at') ?? '-268,-1500,64,150,0').split(',').map(Number) as [number, number, number, number, number];
const gz = async (u: string): Promise<Uint8Array> => new Uint8Array(await new Response((await fetch(u)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const Q = { ...QUALITY.high, texture: 512, shadow: 2048 }, g = new GameRenderer(document.getElementById('c') as HTMLCanvasElement, Q), map = loadMap('sarai'), arrays = await synthesize(g.r, MATERIAL_NAMES.slice(), Q.texture);
g.setLevel(map, unpackBaked(await gz('/maps/sarai.qmap')), arrays);
const files = { att: unpackModel(await gz('/models/arms-att.bin')), def: unpackModel(await gz('/models/arms-def.bin')) }, rig = new ViewRig(g.mats, arrays.layer); g.viewScene.add(rig.group); let team = '';
/** "clip:id,team,name,fraction[,turn,tilt,dist]" */
const clipOf = (id: string, name: string): CL.Clip => { const w = weapon(id), st = w.anim; switch (name) { case 'draw': return CL.drawClip(st, w.time.draw); case 'reload': return CL.reloadClip(id, st, w.time.reload, false); case 'empty': return CL.reloadClip(id, st, w.time.reloadEmpty, true); case 'inspect': return CL.inspectClip(st, w.time.inspect); case 'cycle': return id === 'ayu' ? CL.pumpClip(id, w.time.cycle!) : CL.boltCycleClip(id, st, w.time.cycle!); case 'insert': return CL.shellInsert(w.time.reload); case 'pin': return CL.pinClip(0.42, id === 'molotov'); case 'held': return CL.heldClip(id === 'molotov'); case 'throw': return CL.throwClip(0.62, false); case 'slash0': return CL.slashClip(0.44, 0); case 'slash1': return CL.slashClip(0.44, 1); case 'stab': return CL.stabClip(1); case 'plant': return CL.plantClip(3.2); case 'defuse': return CL.defuseClip(5); default: return CL.idleClip(true); } };
const vm = new ViewModel();
const showClip = (s: string): void => {
  const [id = 'qasqyr', tm = 'att', name = 'idle', t = '0', turn, tilt, dist] = s.split(','); if (tm !== team) { rig.setArms(files[tm as 'att']); team = tm; } rig.setWeapon(id); const c = clipOf(id, name); vm.setWeapon(id, c); vm.auto = id !== 'naizagai' && id !== 'jebe'; vm.offset = [1, 0, 0]; vm.time = Number(t) * c.dur - 1e-4; if (vm.time < 0) vm.time = 0;
  vm.update({ yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: 1e-4 });
  g.lightObject(rig.gloveMat, at[0], at[1], at[2]); g.lightObject(rig.gunMat, at[0], at[1], at[2]); const cam = new Xf(at[0], at[1], at[2]).rot(euler(0, at[4], at[3]));
  if (turn !== undefined) cam.mul(cam, new Xf().mul(new Xf(Number(dist), 0, 0).rot(euler(0, Number(tilt), Number(turn))), new Xf(-13, 2, 6)));
  rig.draw(cam, vm.hands, vm.partAt); g.post.cut(); for (let i = 0; i < 2; i++) g.render({ x: at[0], y: at[1], z: at[2], yaw: at[3], pitch: at[4], roll: 0, fov: 73.74, viewFov: Number(q.get('vf') ?? 54) }, 0.5, true);
};
const show = (s: string): void => {
  if (s.startsWith('clip:')) { showClip(s.slice(5)); return; }
  const [id = 'qasqyr', tm = 'att', turn, tilt, dist, ox = '0', oy = '0', oz = '0', hold = 'fore'] = s.split(','), H = HOLDS[id]!, P = (grasp as unknown as Record<string, Record<string, HandPose>>)[id]!; if (tm !== team) { rig.setArms(files[tm as 'att']); team = tm; } rig.setWeapon(id);
  const W = turn === undefined ? new Xf(H.rest[0], H.rest[1], H.rest[2]).rot(euler(H.rest[3], H.rest[4], H.rest[5])) : new Xf().mul(new Xf(Number(dist), 0, 0).rot(euler(0, Number(tilt), Number(turn))), new Xf(-Number(ox), -Number(oy), -Number(oz)));
  const place = (h: HandAt): Xf => new Xf().mul(W, new Xf(...h.p).rot(euler(...h.r))), l = H[hold as 'fore'];
  g.lightObject(rig.gloveMat, at[0], at[1], at[2]); g.lightObject(rig.gunMat, at[0], at[1], at[2]);
  rig.draw(new Xf(at[0], at[1], at[2]).rot(euler(0, at[4], at[3])), { r: { xf: place(H.main), pose: newPose(P.main), show: true }, l: { xf: l ? place(l) : new Xf(), pose: newPose(P[hold]), show: !!l } }, (_n, o) => { o.copy(W); return true; });
  g.post.cut(); for (let i = 0; i < 2; i++) g.render({ x: at[0], y: at[1], z: at[2], yaw: at[3], pitch: at[4], roll: 0, fov: 73.74, viewFov: turn === undefined ? Number(q.get('vf') ?? 54) : 40 }, 0.5, true);
};
show(q.get('v') ?? 'qasqyr,att');
(window as unknown as { __view: (s: string) => void }).__view = show; (window as unknown as { __ready: boolean }).__ready = true;
