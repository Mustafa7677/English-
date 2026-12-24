/**
 * Where hands go on every weapon, and where shots, cases and moving parts are. Weapon space, HU and degrees.
 * Finger joints are not listed here: tools/bake/grasp.ts closes the fingers on the real mesh and stores them.
 */
import { basis, euler, Xf, type N3, type N4 } from '../../Animation/xf.ts';

type Pose = 'open' | 'relax' | 'point' | 'pinch' | 'fist';
export type HandAt = { /** Part the hand rides on. */ on: string; p: readonly [number, number, number]; /** Orientation of the hand frame. */ q: N4; /** Fingers that stay as given instead of closing on the mesh (thumb first). */ set?: Partial<Record<0 | 1 | 2 | 3 | 4, readonly [number, number, number, number]>>; /** Named open pose used as is. */ pose?: Pose };
export interface Hold {
  /** Resting place of the weapon in view space (forward, left, up) with roll, pitch, yaw. */
  rest: readonly [number, number, number, number, number, number];
  main: HandAt; fore: HandAt | null; mag?: HandAt; bolt?: HandAt; cover?: HandAt;
  muzzle: readonly [number, number, number]; /** Ejection port and the direction cases leave in. */ eject?: readonly [number, number, number, number, number, number];
  /** Travel of the bolt or slide while cycling. */ travel: number;
  /** Direction in which the magazine leaves the well (unit-ish, weapon space). */ magDir?: readonly [number, number, number];
}
/**
 * Right hand on a pistol grip. x: front face of the grip where the middle finger passes; z: height of that finger
 * (just under the trigger guard); lean: tilt of the hand; width of the grip.
 */
const onGrip = (x: number, z: number, lean: number, width: number, trig?: readonly [number, number, number, number]): HandAt => {
  const a = (lean * Math.PI) / 180, w = (14 * Math.PI) / 180, X = [Math.cos(a) * Math.cos(w), Math.cos(a) * Math.sin(w), -Math.sin(a)] as const, kx = 3.88, up = 0.4;
  return { on: 'body', p: [x + 0.12 - X[0] * kx - Math.sin(a) * up, -(width / 2 + 0.36) - X[1] * kx, z - X[2] * kx - Math.cos(a) * up], q: euler(90, lean, 14), set: { 1: trig ?? [20, 34, 20, 9], 0: [22, 14, 12, -6] } };
};
/** Points of the open hand that do the touching: where thumb and forefinger meet, and the middle of the palm. */
const PINCH_POINT = [4.15, 1.0, -2.9] as const, PALM_POINT = [3.1, 0, -0.85] as const;
/** Hand placed by a contact point. side: 1 right, -1 left; x: where the fingers point; z: where the back of the hand faces. */
const touch = (c: N3, on: string, side: 1 | -1, p: N3, x: N3, z: N3, pose: Pose): HandAt => {
  const q = basis(x, z), d = new Xf().rot(q).dir(c[0], c[1] * side, c[2]); return { on, p: [p[0] - d[0]!, p[1] - d[1]!, p[2] - d[2]!], q, pose };
};
const pinchAt = (on: string, side: 1 | -1, p: N3, x: N3, z: N3): HandAt => touch(PINCH_POINT, on, side, p, x, z, 'pinch');
const palmAt = (on: string, side: 1 | -1, p: N3, x: N3, z: N3, pose: Pose = 'relax'): HandAt => touch(PALM_POINT, on, side, p, x, z, pose);
/** Left hand reaching over the top to a handle on the right side. */
const over = (p: N3): HandAt => pinchAt('bolt', -1, p, [0.32, -0.8, -0.5], [0.15, -0.45, 0.88]);
const leftHandle = (p: N3): HandAt => pinchAt('handle', -1, p, [0.5, -0.66, -0.55], [-0.1, 0.5, 0.86]);
/** Right hand on the knob of a turning bolt. */
const knob = (p: N3): HandAt => pinchAt('bolt', 1, p, [0.62, 0.72, 0.32], [0.55, -0.7, 0.45]);
const rack = (z: number): HandAt => pinchAt('slide', -1, [-0.9, -0.1, z], [0.22, -0.88, -0.42], [0.05, -0.4, 0.9]);
/** Left hand closed over the right one on a pistol. */
const support = (dx = 0, w = 0): HandAt => ({ on: 'body', p: [-2.35 + dx, 2.55 + w, -1.15], q: euler(-80, 16, -29), set: { 0: [2, 8, 10, 10] } });
/** Left hand under a fore-end: x is the middle of the palm, z the bottom of the wood. */
const under = (x: number, z: number, yaw = -38): HandAt => { const a = (yaw * Math.PI) / 180; return { on: 'body', p: [x - Math.cos(a) * 2.5, -Math.sin(a) * 2.5 + 0.15, z - 0.72], q: euler(174, -4, yaw), set: { 0: [8, 16, 14, -2] } }; };
/** Left hand around a magazine, thumb on its rear edge. */
const onMag = (x: number, y: number, z: number, roll: number, pitch: number): HandAt => ({ on: 'mag', p: [x, y, z], q: euler(roll, pitch, -8), set: { 0: [16, 18, 16, 0] } });
const pistolMag = (z: number, pitch: number, y = 1.35): HandAt => ({ on: 'mag', p: [-3.0, y, z], q: euler(-90, pitch, -8), pose: 'relax' });

const rifleRest = [11.6, -5.0, -6.2, 0, -0.6, 2.4] as const, longRest = [10.8, -4.9, -6.3, 0, -0.6, 2.2] as const, pistolRest = [15.0, -4.2, -4.5, 0, -0.5, 2.4] as const, smgRest = [13.0, -4.9, -6.0, 0, -0.6, 2.4] as const;
export const HOLDS: Record<string, Hold> = {
  qasqyr: { rest: rifleRest, main: onGrip(0.75, -1.8, 15, 1.16), fore: under(11.8, 0.6), mag: onMag(3.7, 1.35, -4.9, -86, 38), bolt: over([5.86, -1.45, 1.86]), muzzle: [26.7, 0, 1.42], eject: [4.9, -0.8, 2.0, 0.25, -1, 0.5], travel: 3.0, magDir: [0.16, 0, -1] },
  sunqar: { rest: rifleRest, main: onGrip(0.6, -1.78, 14, 1.08), fore: under(12.6, 0.4), mag: onMag(3.5, 1.25, -4.4, -88, 28), bolt: leftHandle([7.6, 1.45, 1.74]), muzzle: [25.5, 0, 1.32], eject: [5.1, -0.8, 1.5, 0.1, -1, 0.45], travel: 2.8, magDir: [0.05, 0, -1] },
  tarlan: { rest: smgRest, main: onGrip(0.75, -1.74, 14.5, 1.1), fore: under(10.4, 0.26), mag: onMag(3.2, 1.3, -4.5, -86, 36), bolt: over([5.41, -1.4, 1.76]), muzzle: [21.2, 0, 1.36], eject: [4.6, -0.8, 1.9, 0.25, -1, 0.5], travel: 2.7, magDir: [0.14, 0, -1] },
  tarpan: { rest: [13.6, -4.8, -6.7, 0, 0, 1.5], main: onGrip(0.75, -1.95, 11, 1.14), fore: under(7.6, 0.25), mag: onMag(-8.4, 1.3, -4.4, -88, 26), bolt: leftHandle([6.85, 1.35, 1.74]), muzzle: [16.4, 0, 1.4], eject: [-6.6, -0.9, 1.5, -0.1, -1, 0.4], travel: 2.8, magDir: [0.05, 0, -1] },
  naizagai: { rest: longRest, main: onGrip(0.62, -1.86, 11, 1.16), fore: under(12.4, 0.16), mag: onMag(3.9, 1.5, -2.5, -88, 20), bolt: knob([-1.23, -2.0, 2.7]), muzzle: [34.5, 0, 1.72], eject: [4.9, -0.9, 2.0, 0.1, -1, 0.6], travel: 4.2, magDir: [0, 0, -1] },
  jebe: { rest: longRest, main: { on: 'body', p: [-3.6, -1.22, -0.55], q: euler(90, 27, 5), set: { 1: [16, 30, 20, 4], 0: [20, 20, 20, -4] } }, fore: under(11.6, -0.1), mag: onMag(3.7, 1.4, -1.6, -88, 20), bolt: knob([-1.03, -1.9, 2.5]), muzzle: [30.4, 0, 1.56], eject: [4.4, -0.8, 1.9, 0.1, -1, 0.6], travel: 3.6, magDir: [0.04, 0, -1] },
  ayu: { rest: longRest, main: { on: 'body', p: [-3.6, -1.22, -0.5], q: euler(90, 25, 5), set: { 1: [16, 30, 20, 4], 0: [20, 20, 20, -4] } }, fore: { ...under(13.6, -0.42), on: 'pump' }, mag: pinchAt('shell', -1, [0, 0, 1.0], [0.3, 0, 0.95], [0.95, 0, -0.3]), muzzle: [26.4, 0, 1.62], eject: [3.9, -0.9, 1.5, 0.05, -1, 0.35], travel: 3.4 },
  bura: { rest: [9.6, -5.2, -7.5, 0, 0, 1.6], main: onGrip(0.7, -1.86, 14, 1.18), fore: under(14.0, 0.42), mag: palmAt('mag', -1, [6.2, 2.1, -3.6], [0.72, -0.1, -0.68], [0, 1, 0]), bolt: over([6.4, -1.95, 0.85]), cover: pinchAt('cover', -1, [1.5, 0.3, 2.75], [0.45, -0.78, -0.42], [-0.2, -0.3, 0.92]), muzzle: [31, 0, 1.66], eject: [6.3, -1.0, 0.8, 0, -1, -0.2], travel: 2.6, magDir: [0, 0.2, -1] },
  saryshaian: { rest: smgRest, main: onGrip(0.7, -1.7, 13, 1.08), fore: under(8.8, -0.1), mag: onMag(3.4, 1.2, -3.9, -88, 26), bolt: leftHandle([10.6, 1.4, 1.7]), muzzle: [14.4, 0, 1.38], eject: [4.2, -0.8, 1.6, 0.05, -1, 0.5], travel: 2.2, magDir: [0.1, 0, -1] },
  ara: { rest: [14.6, -4.6, -6.0, 0, 0, 1.4], main: onGrip(0.88, -1.6, 6, 1.3), fore: { on: 'body', p: [3.6, 1.0, -2.7], q: euler(-100, -4, -10), set: { 0: [14, 18, 16, 0] } }, mag: onMag(-2.2, 1.5, -5.7, -88, 8), bolt: pinchAt('handle', -1, [2.4, 0.1, 2.75], [0.45, -0.7, -0.55], [0.1, -0.42, 0.9]), muzzle: [10, 0, 1.42], eject: [3.4, -0.9, 1.6, 0.05, -1, 0.5], travel: 2.0, magDir: [-0.1, 0, -1] },
  torgai: { rest: pistolRest, main: onGrip(0.42, -1.28, 13, 1.16), fore: support(), mag: pistolMag(-4.0, 18), bolt: rack(1.75), muzzle: [5.3, 0, 1.5], eject: [1.9, -0.6, 1.9, -0.2, -1, 0.9], travel: 1.7, magDir: [-0.3, 0, -1] },
  tulki: { rest: pistolRest, main: onGrip(0.4, -1.28, 12, 1.06), fore: support(0, -0.05), mag: pistolMag(-4.0, 16), bolt: rack(1.66), muzzle: [5.7, 0, 1.44], eject: [1.9, -0.6, 1.8, -0.2, -1, 0.9], travel: 1.7, magDir: [-0.27, 0, -1] },
  susar: { rest: pistolRest, main: onGrip(0.4, -1.28, 13, 1.12), fore: support(), mag: pistolMag(-4.2, 17), bolt: rack(1.7), muzzle: [6.7, 0, 1.46], eject: [1.9, -0.6, 1.85, -0.2, -1, 0.9], travel: 1.65, magDir: [-0.3, 0, -1] },
  aibalta: { rest: [15.2, -4.4, -5.3, 0, -0.5, 2.4], main: onGrip(0.5, -1.24, 11, 1.26), fore: support(0.1, 0.08), mag: pistolMag(-4.2, 15, 1.4), bolt: rack(2.1), muzzle: [7.1, 0, 1.75], eject: [1.9, -0.75, 2.3, -0.25, -1, 0.9], travel: 1.9, magDir: [-0.25, 0, -1] },
  bodene: { rest: pistolRest, main: onGrip(0.42, -1.26, 12, 1.2), fore: support(), mag: pistolMag(-3.8, 17), bolt: rack(1.78), muzzle: [4.95, 0, 1.5], eject: [1.8, -0.6, 1.9, -0.2, -1, 0.9], travel: 1.55, magDir: [-0.29, 0, -1] },
  qarsaq: { rest: pistolRest, main: onGrip(0.36, -1.66, 14, 1.1), fore: { ...support(), p: [-2.45, 2.5, -1.55] }, mag: onMag(2.5, 1.15, -3.7, -88, 14), bolt: leftHandle([4.2, 1.2, 1.55]), muzzle: [11.1, 0, 1.35], eject: [2.3, -0.7, 1.5, 0.05, -1, 0.5], travel: 1.8, magDir: [0.05, 0, -1] },
  qarlygash: { rest: [14, -4.7, -6, 0, -0.3, 1.8], main: onGrip(0.88, -1.64, 9, 1.2), fore: { on: 'body', p: [4, 1.05, -2.5], q: euler(-100, -4, -10), set: { 0: [14, 18, 16, 0] } }, mag: onMag(-2.3, 1.5, -5.9, -88, 10), bolt: leftHandle([5.7, 1.35, 1.75]), muzzle: [11.2, 0, 1.35], eject: [3.1, -0.8, 1.6, 0.05, -1, 0.5], travel: 2.1, magDir: [-0.16, 0, -1] },
  borsyq: { rest: smgRest, main: onGrip(0.72, -1.78, 14, 1.18), fore: under(9.1, 0.3), mag: onMag(3.4, 1.35, -4.2, -88, 12), bolt: leftHandle([8.1, 1.45, 1.78]), muzzle: [15.3, 0, 1.4], eject: [4.9, -0.9, 1.7, 0.05, -1, 0.5], travel: 2.3, magDir: [0.07, 0, -1] },
  shegirtke: { rest: smgRest, main: onGrip(0.68, -1.86, 14, 1.1), fore: under(10.6, -0.42), mag: { ...under(9.6, -0.42), on: 'mag' }, bolt: leftHandle([7.5, 1.35, 1.88]), muzzle: [16.8, 0, 1.72], eject: [3.8, -0.8, 1.7, 0.05, -1, 0.5], travel: 2.2, magDir: [0.12, 0, -1] },
  qaban: { rest: smgRest, main: onGrip(0.72, -1.8, 14, 1.18), fore: { ...under(12.6, -0.42), on: 'pump' }, mag: onMag(3.2, 1.45, -3, -88, 8), muzzle: [18.1, 0, 1.62], eject: [4.4, -0.9, 1.7, 0.05, -1, 0.35], travel: 2.7, magDir: [0.05, 0, -1] },
  kirpi: { rest: [14, -4.8, -6, 0, 0, 1.6], main: onGrip(0.5, -1.86, 23, 1.14), fore: { ...under(12, -0.46), on: 'pump' }, mag: pinchAt('shell', -1, [0, 0, 1.0], [0.3, 0, 0.95], [0.95, 0, -0.3]), muzzle: [16.4, 0, 1.6], eject: [3.9, -0.9, 1.5, 0.05, -1, 0.35], travel: 2.8 },
  qodas: { rest: longRest, main: onGrip(0.68, -1.92, 16, 1.2), fore: under(12.2, -0.5), mag: pinchAt('shell', -1, [0, 0, 1.0], [0.3, 0, 0.95], [0.95, 0, -0.3]), muzzle: [25, 0, 1.72], eject: [4.2, -1, 1.7, 0.05, -1, 0.4], travel: 2.4 },
  nar: { rest: [10.2, -5.1, -7, 0, 0, 1.7], main: onGrip(0.72, -1.84, 14, 1.16), fore: under(13, 0.32), mag: palmAt('mag', -1, [5.9, 1.86, -3.3], [0.72, -0.1, -0.68], [0, 1, 0]), bolt: over([5.9, -1.85, 0.8]), cover: pinchAt('cover', -1, [1.5, 0.3, 2.5], [0.45, -0.78, -0.42], [-0.2, -0.3, 0.92]), muzzle: [28.2, 0, 1.5], eject: [5.6, -1, 0.7, 0, -1, -0.2], travel: 2.4, magDir: [0, 0.2, -1] },
  burkit: { rest: rifleRest, main: onGrip(0.68, -1.74, 15, 1.1), fore: under(11.8, -0.2), mag: onMag(3.6, 1.3, -4.6, -86, 34), bolt: over([5.5, -1.42, 1.8]), muzzle: [27.5, 0, 1.46], eject: [4.7, -0.8, 1.9, 0.25, -1, 0.5], travel: 2.9, magDir: [0.14, 0, -1] },
  lashyn: { rest: rifleRest, main: onGrip(0.68, -1.74, 14, 1.08), fore: under(12.4, 0.26), mag: onMag(3.2, 1.25, -4.4, -88, 22), bolt: leftHandle([7.25, 1.42, 1.86]), muzzle: [25.8, 0, 1.36], eject: [4.6, -0.8, 1.6, 0.1, -1, 0.45], travel: 2.7, magDir: [0.05, 0, -1] },
  dauyl: { rest: longRest, main: onGrip(0.68, -1.84, 12, 1.16), fore: under(12.8, 0.55), mag: onMag(3.6, 1.45, -3.2, -88, 16), bolt: leftHandle([8.15, 1.55, 2.04]), muzzle: [31.4, 0, 1.6], eject: [5.7, -0.9, 1.9, 0.1, -1, 0.5], travel: 3, magDir: [0.04, 0, -1] },
  jasyn: { rest: [15.2, -4.2, -4.4, 0, 0, 2.2], main: onGrip(0.3, -1.26, 13, 1.18), fore: null, muzzle: [7.5, 0, 1.46], travel: 0 },
  qanjar: { rest: [14.6, -5.6, -5.2, 24, -42, 10], main: { on: 'body', p: [-3.7, -1.25, 0.1], q: euler(96, 4, 4), set: { 0: [22, 30, 30, -8] } }, fore: null, muzzle: [9, 0, 1], travel: 0 },
};
/** Throwables share one way of being held; only the height of the pin differs. */
const throwable = (pin: number): Hold => ({ rest: [13.6, -5.4, -4.6, 0, -12, 8], main: { on: 'body', p: [-2.9, -1.35, -0.45], q: euler(82, -6, 16), set: { 0: [10, 30, 26, 4] } }, fore: pinchAt('ring', -1, [0.05, 1.15, pin], [0.35, -0.75, -0.5], [-0.35, 0.35, 0.87]), muzzle: [2, 0, 1], travel: 0 });
for (const [id, z] of [['smoke', 2.18], ['flash', 2.06], ['he', 1.76], ['incendiary', 2.03], ['decoy', 1.73]] as const) HOLDS[id] = throwable(z);
HOLDS.molotov = { ...throwable(0), main: { ...throwable(0).main, p: [-2.9, -1.5, -0.9] }, fore: pinchAt('body', -1, [0.5, 1.0, 3.9], [0.35, -0.8, -0.3], [-0.4, 0.2, 0.88]) };
HOLDS.resonator = { rest: [15.5, 0, -8.6, 0, 22, -90], main: palmAt('body', 1, [5.9, -0.6, 0.7], [-0.3, 0.92, -0.1], [0.86, 0.2, -0.42]), fore: palmAt('body', -1, [-5.9, -0.6, 0.7], [0.3, 0.92, -0.1], [-0.86, 0.2, -0.42]), muzzle: [0, 0, 4], travel: 0 };
HOLDS.kit = { rest: [13, -4, -6, 0, -10, 6], main: { on: 'body', p: [-3.6, -1.1, -0.2], q: euler(92, 0, 4), set: { 0: [18, 26, 24, -6] } }, fore: null, muzzle: [4, 0, 0], travel: 0 };
/** Places used only by one weapon. */
export const EXTRA_HOLDS: Record<string, Record<string, HandAt>> = {
  bura: { belt: pinchAt('belt', -1, [5.8, 1.9, 0.7], [0.45, -0.75, -0.48], [-0.2, 0.5, 0.84]) },
  nar: { belt: pinchAt('belt', -1, [5.3, 1.8, 0.7], [0.45, -0.75, -0.48], [-0.2, 0.5, 0.84]) },
  resonator: { keys: { on: 'body', p: [1.5, -9.6, 3.4], q: euler(6, 16, 96), pose: 'point' } },
};
