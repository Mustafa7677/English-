/** Two fighters, one of each side, who stand in the town behind the menu and hold what was chosen. */
import { shiftOf, wayOf } from '../Animation/carry.ts';
import { drawClip, guardClip, inspectClip } from '../Animation/clips.ts';
import { BONE } from '../Animation/figure.ts';
import { twoHands, ViewModel } from '../Animation/viewmodel.ts';
import { euler, Xf } from '../Animation/xf.ts';
import { CAM } from '../Config/index.ts';
import type { Look } from '../Models/person.ts';
import { DEG, forwardVec, type V3 } from '../Physics/vec.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import type { Doll } from '../Rendering/peopleView.ts';
import { weapon } from '../Weapons/defs.ts';
import type { Dolls } from './crowd.ts';

/** A sunlit spot of every town with a far view behind it: the middle between the two, the ground, and where the camera looks. */
const SPOTS: Record<string, readonly [number, number, number, number]> = {
  // up silk street, where the palms are
  sarai: [-640, -1720, 122.03, 366],
  // along the street under the brick tower
  otyrar: [-304, -1680, 64.03, 74],
  // over the yard to the blue portal
  taraz: [-416, -528, 64.03, 353],
  // before the steps of site A
  tortbaq: [-240, -56, 0.03, 174],
  // past the museum to the snow on the mountains
  almaty: [0, 1016, 224.03, 361],
  // from the yard of the Horde to its street
  syganaq: [200, 1620, 32.03, 290],
};
/** How far each of them stands beside the middle, and how far they turn away from the camera, HU and degrees. */
const STAND = [[-20, 22], [22, -26]] as const;
/** Distance of the camera and its height over the ground; its angle; half the width that has to be in the picture; the height of a helmet, and where in the picture it ends. */
const FAR = 118, HIGH = 50, ANGLE = 34, HALF = 40, TALL = 74, TOP = 0.72;
/** Seconds between two looks at the weapon, at least and at most. */
const LOOKS = [9, 17] as const;

export type Shot = Pick<CameraState, 'x' | 'y' | 'z' | 'yaw' | 'pitch' | 'roll' | 'fov'> & { /** Middle of the picture, -1 at the left edge of the screen to 1 at the right one. */ mid: number };
const spot = (town: string): readonly [number, number, number, number] => SPOTS[town] ?? SPOTS.sarai!;
/** Where the camera is `t` seconds after it came, for a window of this shape (width by height). In a wide one the left side is left to the words, in a tall one the lower half; `both`: the words stand on both sides of the two. */
export function shotOf(town: string, aspect: number, t: number, both = false): Shot {
  const [x, y, z, way] = spot(town), yaw = way + 3 * Math.sin(t * 0.16), d = forwardVec(0, yaw), fov = Math.max(ANGLE, (2 * Math.atan(HALF / aspect / FAR)) / DEG), pitch = (Math.atan(TOP * Math.tan((fov / 2) * DEG)) - Math.atan((TALL - HIGH) / FAR)) / DEG;
  return { x: x - d.x * FAR, y: y - d.y * FAR, z: z + HIGH, yaw, pitch, roll: 0, fov, mid: aspect > 1.5 && !both ? 0.16 : 0 };
}
/** Where the lens has to look so that one of the two, 0 or 1, stands at this place of the screen: -1 at its left edge to 1 at the right one, as `mid` is. */
export const midFor = (who: number, x: number, s: Pick<Shot, 'fov'>, aspect: number): number => x - STAND[who]![0] / (FAR * Math.tan((s.fov / 2) * DEG) * aspect);
/** Where the two stand and which way they face. */
export function standsOf(town: string): (V3 & { yaw: number })[] { const [x, y, z, way] = spot(town), d = forwardVec(0, way); return STAND.map(([side, turn]) => ({ x: x + d.y * side, y: y - d.x * side, z, yaw: way + 180 + turn })); }

interface Poser { look: Look; vm: ViewModel; id: string; doll: Doll | null; gun: Xf; /** Seconds until the next look at the weapon. */ due: number }
export class Parade {
  private dolls: Dolls; private two: Poser[]; private t = 0; private turned = new Xf();
  constructor(dolls: Dolls) { this.dolls = dolls; this.two = (['att', 'def'] as const).map((look, i) => ({ look, vm: new ViewModel(), id: '', doll: null, gun: new Xf(), due: LOOKS[0] * (1 + i * 0.7) })); ['qasqyr', 'sunqar'].forEach((id, i) => { this.hold(i, id); this.rest(i, 0.001); }); }
  /** One of them takes another weapon; nothing happens if it is there already. */
  hold(i: number, id: string): void { const p = this.two[i]!, w = weapon(id); if (p.id === id) return; p.id = id; p.vm.offset = shiftOf(id); p.vm.setWeapon(id, drawClip(w.anim, w.time.draw, twoHands(id))); p.vm.onDone = () => this.rest(i, 0.35); p.due = LOOKS[1]; }
  private rest(i: number, blend: number): void { const { vm, id } = this.two[i]!; vm.onDone = null; vm.play(guardClip(wayOf(id), twoHands(id), i), blend, true); }
  /** Call for every picture. */
  draw(town: string, cam: V3, dt: number): void {
    this.t += dt; const { t } = this, stands = standsOf(town);
    this.two.forEach((p, i) => {
      const s = stands[i]!, { vm } = p, w = weapon(p.id), n = i * 2.1, yaw = s.yaw + 1.6 * Math.sin(t * 0.43 + n), pitch = 1.1 * Math.sin(t * 0.61 + n * 1.7), d = (p.doll ??= this.dolls.add(p.look)); if (!d) return;
      if ((p.due -= dt) < 0) { p.due = LOOKS[0] + (LOOKS[1] - LOOKS[0]) * (0.5 + 0.5 * Math.sin(t * 7.3 + n)); vm.play(inspectClip(w.anim, w.time.inspect), 0.4); vm.onDone = () => this.rest(i, 0.5); }
      vm.update({ yaw, pitch, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt }); d.root.pos(s.x, s.y, s.z).rot(euler(0, 0, yaw)); d.figure.solve({ pitch, eye: CAM.standEye + 0.25 * Math.sin(t * 1.35 + n), duck: 0, vf: 0, vl: 0, gait: 0, ground: true, way: wayOf(p.id) }, vm);
      // the head looks to the camera
      const h = d.figure.bones[BONE.head]!; h.mul(h, this.turned.pos(0, 0, 0).rot(euler(0, 0, -STAND[i]![1] * 0.75))); p.gun.mul(d.root, d.figure.gun); this.dolls.place(d, vm.parts.get('body')?.show === false ? '' : p.id, p.gun, (name, o) => { const q = vm.parts.get(name); if (!q?.show) return false; o.copy(q.xf); return true; }, cam);
    });
    this.dolls.shade(this.two.flatMap((p, i) => (p.doll ? [{ x: stands[i]!.x, y: stands[i]!.y, z: stands[i]!.z, r: 19, k: 1 }] : [])));
  }
  /** Takes them away. */
  clear(): void { for (const p of this.two) { if (p.doll) this.dolls.remove(p.doll); p.doll = null; } this.dolls.shade([]); }
}
