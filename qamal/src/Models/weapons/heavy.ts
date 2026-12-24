/** Three shotguns, the light machine gun, the scoped rifles and the self-loading sniper rifle, each with the marks of its animal. Own designs. */
import { alongMinusY, alongX, alongY, buttPad, grip, guard, magazine, P, PartKit, pull, rail, round, rounded, scope, side, skinAlong, smoothPath, trigger, turned, v3, type MeshKit, type P2, type RGB } from './parts.ts';
import { WEAPON_MARKS } from './marks.ts';
import { shell } from './longguns.ts';

const BONE: RGB = [0.56, 0.5, 0.39], BLACK: RGB = [0.55, 0.55, 0.55];
/** Handle of a bolt on the right side: a stalk with a rounded knob. */
const stalk = (k: MeshKit, x: number, y: number, z: number, len: number, fine: boolean): void => alongMinusY(k, x, y, z, () => { k.cyl(0.15, 0, len, 10, 0.03); k.cyl(0.25, len * 0.62, len + 0.34, fine ? 14 : 8, 0.08); });
const rivets = (k: MeshKit, y: number, at: readonly (readonly [number, number])[], r = 0.14): void => { k.with(P.steel(0.55), () => { for (const [x, z] of at) for (const s of [-1, 1] as const) alongY(k, x, s * y, z, () => k.cyl(r, -0.04, 0.05, 12, 0.02)); }); };
/** Selector on the left side. */
const selector = (k: MeshKit, x: number, y: number, z: number, turn: number): void => { k.with(P.gun(), () => { alongY(k, x, y, z, () => k.cyl(0.19, -0.02, 0.12, 12, 0.02)); k.at(x, y + 0.1, z, () => k.rot('y', turn, () => k.cbox(0.36, 0, 0, 0.8, 0.08, 0.18, 0.03))); }); };

/** QABAN-12: pump shotgun of the Qalqan with a box below. Low brow, blunt snout between two tusks, bristles along the back. */
export function qaban(g: PartKit): void {
  const s = g.seg, fine = !g.lod, hide: RGB = [0.135, 0.13, 0.135], skin: RGB = [1.5, 2.05, 2.15];
  g.part('body', (k) => {
    k.with(P.coat(hide), () => side(k, rounded([[-2.2, 0.35, 0.3], [-2.4, 1.7, 0.4], [-0.7, 2.4, 0.8], [6, 2.52, 0.5], [7.7, 2.24, 0.4], [7.7, 0.3, 0.2], [7, -0.95, 0.3], [3.8, -0.95, 0.2], [3.6, -0.15, 0.2], [-1.2, -0.12, 0.5]], 5), 1.5, 0.24));
    k.with(P.gun(0.4), () => k.cbox(4.4, -0.745, 1.62, 2.8, 0.05, 0.76, 0.02));
    k.with(P.gun(), () => {
      turned(k, 0, 1.62, [[7.5, 0.5], [17.8, 0.48], [17.9, 0.44]], s); turned(k, 0, 0.62, [[7.5, 0.36], [16, 0.36]], s); guard(k, 0.95, 3.6, -0.08, -1.4, 0.5, 0.13, true);
      // snout with two nostrils below the bore
      side(k, rounded([[15.9, 0.12, 0.2], [17.5, 0.18, 0.4], [18, 0.85, 0.3], [18, 2.16, 0.2], [17.2, 2.34, 0.3], [15.9, 2.24, 0.2]], 5), 1.18, 0.2);
      k.with(P.gun(0.08), () => { alongX(k, 18.01, 0, 1.6, () => k.cyl(0.37, -0.05, 0.012, 16)); if (fine) for (const y of [-1, 1]) alongX(k, 17.94, y * 0.24, 0.78, () => k.cyl(0.13, -0.08, 0.04, 10)); });
      // bristles to look along
      for (let i = 0; i < (fine ? 13 : 5); i++) { const x = 0.3 + i * (fine ? 0.5 : 1.3); side(k, [[x, 2.38], [x + (fine ? 0.44 : 1.1), 2.42], [x + 0.14, 2.92], [x - 0.04, 2.86]], 0.22, 0.03); }
    });
    k.with(P.paint(BONE), () => { for (const y of [-1, 1]) k.sweep(smoothPath([v3(16.1, y * 0.5, 0.5), v3(16.9, y * 0.9, 0.36), v3(17.8, y * 1.08, 0.66), v3(18.35, y * 1.02, 1.34), v3(18.3, y * 0.86, 2.1)], fine ? 5 : 2), (t) => 0.19 * (1 - 0.82 * t * t), fine ? 10 : 6); });
    k.with(P.brass, () => k.ball(17.3, 0, 2.5, 0.14, 0.14, 0.14, 10, 6));
    k.with(P.poly(skin), () => {
      grip(k, { x: 0.35, z1: 0.02, z0: -3.75, lean: 1.1, depth: 1.6, width: 1.18, swell: 0.08, flare: 0.12, e: 2.9, fingers: 0.05 }, g.lod);
      side(k, rounded([[-2.2, 1.95, 0.2], [-9.4, 1.98, 0.3], [-9.7, -2.8, 0.3], [-8.4, -2.95, 0.4], [-5.4, -0.75, 1.3], [-2.2, 0.4, 0.3]], 6), 1.34, 0.32);
      if (fine) for (const y of [-1, 1]) for (let i = 0; i < 3; i++) k.at(-7.9 + i * 0.75, y * 0.67, -0.35 + i * 0.32, () => k.rot('y', -36, () => k.cbox(0, 0, 0, 0.18, 0.06, 1.9 - i * 0.35, 0.025)));
    });
    k.with(P.poly(BLACK), () => buttPad(k, -9.5, -10.3, 2.02, -2.9, 0.7)); rivets(k, 0.75, [[-1.5, 0.45], [3, 0.3], [7.1, 1.9]]);
    if (fine) { selector(k, 0.7, 0.75, 0.55, 22); WEAPON_MARKS.shield(k, 5.5, 0.76, 0.62, 0.42); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.15, -0.04, 0.96)), [2.15, 0, 0.1]);
  g.part('pump', (k) => {
    k.with(P.poly(skin), () => { skinAlong(k, [[10.1, 1, 0.05, 0.6], [10.4, 1.12, -0.3, 0.84], [11.2, 1.14, -0.42, 0.92], [14.4, 1.14, -0.42, 0.92], [15.1, 1.12, -0.3, 0.84], [15.4, 1, 0.05, 0.6]], fine ? 26 : 12); });
    if (fine) k.with(P.poly([0.9, 1.2, 1.3]), () => { for (let i = 0; i < 7; i++) skinAlong(k, [[11.25 + i * 0.48, 1.12, -0.46, 0.95], [11.44 + i * 0.48, 1.12, -0.46, 0.95]], 22); }); k.with(P.steel(0.6), () => { for (const y of [-0.42, 0.42]) k.cbox(8.7, y, 0.7, 3.6, 0.09, 0.24, 0.02); });
  });
  g.part('bolt', (k) => k.with(P.steel(0.9), () => k.cbox(4.4, -0.36, 1.62, 2.7, 0.72, 0.72, 0.08)));
  g.part('mag', (k) => { k.with(P.poly([0.95, 1.2, 1.25]), () => magazine(k, { x: 5.4, z: -0.35, depth: 2.74, width: 1.06, len: 4.7, bend: 0, tilt: 3, ribs: 3, plate: 0.22 }, g.lod)); if (fine) shell(k, 4.15, 0, -0.18); }, [5.4, 0, -0.4]);
}

/** KIRPI-12: short pump shotgun of the Böri without a shoulder stock. Spines stand all over the barrel, and the grip is bound in leather. */
export function kirpi(g: PartKit): void {
  const s = g.seg, fine = !g.lod;
  g.part('body', (k) => {
    k.with(P.coat([0.17, 0.155, 0.14]), () => side(k, rounded([[-1.8, 0.5, 0.4], [-1.9, 1.5, 0.5], [-0.5, 2.28, 0.9], [6.9, 2.28, 0.2], [7.1, 2, 0.1], [7.1, -0.1, 0.2], [6.7, -0.32, 0.2], [-0.6, -0.26, 0.5]], 5), 1.28, 0.18));
    k.with(P.gun(0.3), () => { k.cbox(3.9, -0.65, 1.45, 2.7, 0.05, 0.76, 0.02); k.cbox(4.2, 0, -0.34, 3.2, 0.7, 0.08, 0.02); });
    k.with(P.gun(), () => {
      turned(k, 0, 1.6, [[7, 0.5], [16.2, 0.48], [16.3, 0.43]], s); turned(k, 0, 0.5, [[7, 0.53], [14.7, 0.53], [14.8, 0.6], [15.5, 0.6], [15.7, 0.46]], s); side(k, rounded([[14.8, 0.1, 0.1], [15.5, 0.1, 0.1], [15.5, 2.12, 0.1], [14.8, 2.12, 0.1]], 2), 0.5, 0.08);
      k.with(P.gun(0.08), () => alongX(k, 16.3, 0, 1.6, () => k.cyl(0.37, -0.05, 0.012, 16))); guard(k, 0.95, 3.6, -0.24, -1.48, 0.46, 0.11);
    });
    // spines
    k.with(P.steel(0.85), () => { for (let i = 0; i < (fine ? 8 : 4); i++) for (const a of i % 2 ? [-56, -19, 19, 56] : [-38, 0, 38]) k.at((fine ? 8 + i * 0.86 : 8.4 + i * 1.7), 0, 1.6, () => k.rot('x', a, () => k.rot('y', -14, () => k.lathe([[0, 0.4], [0.15, 0.4], [0.12, 0.62], [0.018, 1.06], [0, 1.06]], fine ? 8 : 4)))); });
    k.with(P.brass, () => k.ball(15.2, 0, 2.3, 0.15, 0.15, 0.15, 10, 6));
    k.with(P.wood([1.15, 0.8, 0.6]), () => grip(k, { x: 0.7, z1: 0.6, z0: -3.4, lean: 1.95, depth: 1.62, width: 1.12, swell: 0.1, flare: 0.16, e: 2.4 }, g.lod));
    if (fine) k.with(P.leather([0.75, 0.42, 0.26]), () => { for (let i = 0; i < 7; i++) { const t = 0.3 + i * 0.075; k.at(0.7 - 1.95 * t - 0.05, 0, 0.6 - 4 * t, () => k.rot('y', 24, () => k.cbox(0, 0, 0, 1.86, 1.24, 0.2, 0.09))); } });
    rivets(k, 0.64, [[-0.9, 0.5], [1.9, 1.55], [6.4, 0.3]]); if (fine) WEAPON_MARKS.wolf(k, 4.3, 0.65, 1.05, 0.62);
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.25, -0.2, 0.95)), [2.25, 0, 0]);
  g.part('pump', (k) => {
    k.with(P.wood([1.15, 0.8, 0.6]), () => skinAlong(k, [[9.8, 1, 0, 0.62], [10.1, 1.1, -0.32, 0.86], [10.7, 1.12, -0.42, 0.93], [13.5, 1.12, -0.42, 0.93], [14, 1.1, -0.32, 0.86], [14.3, 1, 0, 0.62]], fine ? 26 : 12)); if (fine) k.with(P.leather([0.75, 0.42, 0.26]), () => { for (let i = 0; i < 4; i++) skinAlong(k, [[10.95 + i * 0.66, 1.1, -0.48, 0.98], [11.05 + i * 0.66, 1.12, -0.5, 1], [11.3 + i * 0.66, 1.12, -0.5, 1], [11.4 + i * 0.66, 1.1, -0.48, 0.98]], 22); });
    k.with(P.steel(0.6), () => { for (const y of [-0.42, 0.42]) k.cbox(8.4, y, 0.75, 3.4, 0.09, 0.26, 0.02); });
  });
  g.part('bolt', (k) => k.with(P.steel(0.9), () => k.cbox(3.9, -0.27, 1.45, 2.6, 0.7, 0.72, 0.08))); g.part('shell', (k) => shell(k, 0, 0, 0), [0, 0, 0]);
}

/** QODAS-12: self-loading shotgun, broad as a yak: two horns sweep forward beside the barrel, and long wool hangs below the stock. */
export function qodas(g: PartKit): void {
  const s = g.seg, fine = !g.lod, wood: RGB = [0.85, 0.72, 0.68];
  g.part('body', (k) => {
    k.with(P.coat([0.16, 0.13, 0.115]), () => side(k, rounded([[-1.9, 0.4, 0.3], [-2, 1.7, 0.4], [-0.6, 2.55, 0.8], [6.6, 2.55, 0.4], [7.6, 2.2, 0.2], [7.6, -0.05, 0.2], [6.9, -0.35, 0.2], [-0.8, -0.28, 0.5]], 5), 1.54, 0.24));
    k.with(P.gun(0.3), () => { k.cbox(4.2, -0.765, 1.62, 3, 0.05, 0.86, 0.02); k.cbox(4.2, 0, -0.37, 3.2, 0.74, 0.08, 0.02); });
    k.with(P.gun(), () => {
      turned(k, 0, 1.72, [[7.4, 0.56], [23.4, 0.5], [23.5, 0.62], [24.8, 0.62], [24.9, 0.54]], s); turned(k, 0, 0.55, [[15, 0.52], [21, 0.52]], s); side(k, rounded([[19.6, 0.1, 0.1], [20.5, 0.1, 0.1], [20.5, 2.2, 0.1], [19.6, 2.2, 0.1]], 2), 0.54, 0.08); k.with(P.gun(0.08), () => alongX(k, 24.9, 0, 1.72, () => k.cyl(0.38, -0.05, 0.012, 16)));
      guard(k, 0.95, 3.6, -0.25, -1.52, 0.5, 0.12); pull(k, [[-0.2, 2.2], [0.2, 2.2], [0.14, 2.46], [-0.14, 2.46]], 7.6, 23.2, 0.03); if (fine) k.with(P.gun(0.15), () => { for (let i = 0; i < 9; i++) k.cbox(8.6 + i * 1.66, 0, 2.3, 0.9, 0.46, 0.12, 0.03); });
    });
    k.with(P.brass, () => { turned(k, 0, 0.55, [[21, 0.58], [21.7, 0.58], [21.9, 0.42]], s); k.ball(24.2, 0, 2.42, 0.15, 0.15, 0.15, 10, 6); });
    // horns, dark at the root and pale at the tip
    for (const y of [-1, 1]) { const horn = smoothPath([v3(7.1, y * 0.66, 2.1), v3(8.5, y * 1.3, 2.02), v3(10.9, y * 1.72, 2.02), v3(13, y * 1.66, 2.5), v3(14.3, y * 1.28, 3.34)], fine ? 7 : 2), cut = Math.round(horn.length * 0.62); k.with(P.poly([1.15, 1, 0.9]), () => k.sweep(horn.slice(0, cut + 1), (t) => 0.4 - 0.16 * t, fine ? 14 : 6)); k.with(P.paint([0.38, 0.31, 0.21]), () => k.sweep(horn.slice(cut), (t) => 0.24 * (1 - 0.88 * t), fine ? 14 : 6)); }
    k.with(P.wood(wood), () => {
      skinAlong(k, [[7.5, 1.3, -0.15, 0.7, 3.2], [7.9, 1.5, -0.5, 1, 3.2], [10.4, 1.52, -0.58, 1.08, 3], [14.8, 1.42, -0.42, 0.98, 3], [15.5, 1.2, -0.1, 0.7, 3]], fine ? 28 : 12);
      grip(k, { x: 0.3, z1: 0.02, z0: -3.8, lean: 1.3, depth: 1.66, width: 1.2, swell: 0.1, flare: 0.12, e: 2.5, fingers: 0.04 }, g.lod);
      skinAlong(k, [[-13, 1.15, -3.3, 0.68, 3], [-12.6, 1.2, -3.35, 0.8, 3], [-8.4, 1.35, -1.9, 0.78, 2.7], [-4.6, 1.6, -0.5, 0.72, 2.6], [-1.8, 1.85, 0.3, 0.68, 3]], fine ? 28 : 12, 60);
    });
    if (fine) k.with(P.wood([0.55, 0.46, 0.44]), () => { for (let i = 0; i < 8; i++) for (const y of [-1, 1]) k.at(9.1 + i * 0.7, y * 1.05, 0.35, () => k.rot('y', 24, () => k.cbox(0, 0, 0, 0.14, 0.09, 1.1, 0.03))); });
    // wool
    k.with(P.nylon([0.3, 0.2, 0.14]), () => { const n = fine ? 26 : 7; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = -4.7 - t * 7.3, z = -0.5 - t * 2.55, l = 1.25 + 0.5 * Math.sin(i * 2.3) + 0.45 * Math.sin(t * Math.PI); for (const y of fine ? [-0.24, 0.24] : [0]) k.at(x + y * 0.3, y, z + 0.25, () => k.rot('y', 5 * Math.sin(i * 1.7), () => k.cbox(0, 0, -l / 2, fine ? 0.24 : 1, fine ? 0.2 : 0.4, l, 0.05))); } }); k.with(P.leather([0.9, 0.3, 0.2]), () => { for (let i = 0; i < (fine ? 10 : 1); i++) { const t = fine ? (i + 0.5) / 10 : 0.5; k.at(-4.7 - t * 7.3, 0, -0.42 - t * 2.55, () => k.rot('y', -19, () => k.cbox(0, 0, 0, fine ? 0.6 : 7.4, 1.02, 0.24, 0.06))); } });
    k.with(P.poly(BLACK), () => buttPad(k, -12.9, -13.7, 1.2, -3.38, 0.74)); rivets(k, 0.77, [[-1.1, 0.5], [1.9, 0.35], [6.9, 0.4], [6.7, 2.05]]);
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.2, -0.22, 0.95)), [2.2, 0, 0]);
  g.part('bolt', (k) => k.with(P.steel(0.9), () => { k.cbox(4.2, -0.36, 1.62, 2.8, 0.74, 0.8, 0.08); stalk(k, 5.1, -0.7, 1.66, 0.72, fine); })); g.part('shell', (k) => shell(k, 0, 0, 0), [0, 0, 0]);
}

/** NAR-150: light machine gun with the two humps of a camel: the feed cover and the handle over the barrel. The belt lies in a woven saddle bag. */
export function nar(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.36, 0.28, 0.18], felt: RGB = [0.21, 0.145, 0.075];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => { side(k, rounded([[-2.2, 0.2, 0.2], [-0.6, -0.12, 0.3], [3.4, -0.2, 0.1], [3.8, -0.62, 0.2], [8.2, -0.62, 0.2], [8.8, 0.15, 0.4], [9.2, 0.3, 0.2], [9.2, 1.94, 0.1], [-2.2, 1.86, 0.1]], 4), 1.6, 0.16); if (fine) for (const y of [-1, 1]) side(k, rounded([[-1.5, 0.75, 0.14], [2.7, 0.75, 0.14], [2.7, 1.42, 0.14], [-1.5, 1.42, 0.14]], 3), 0.07, 0.03, [], y * 0.81); });
    k.with(P.gun(), () => {
      turned(k, 0, 1.5, [[9, 0.56], [17.4, 0.5], [17.5, 0.4], [26.2, 0.38], [26.3, 0.5], [28, 0.62], [28.1, 0.52]], s); if (fine) for (let i = 0; i < 6; i++) k.at(27.2, 0, 1.5, () => k.rot('x', i * 60 + 30, () => k.with(P.gun(0.14), () => k.cbox(0, 0, 0.55, 0.9, 0.2, 0.08, 0.02)))); k.with(P.gun(0.08), () => alongX(k, 28.1, 0, 1.5, () => k.cyl(0.24, -0.05, 0.012, 14)));
      turned(k, 0, 0.62, [[17, 0.3], [23, 0.3], [23.1, 0.38], [24, 0.38], [24.1, 0.26]], s); side(k, rounded([[22.7, 0.4, 0.1], [24, 0.4, 0.1], [24, 1.95, 0.1], [22.7, 1.95, 0.1]], 2), 0.6, 0.09); side(k, rounded([[23, 1.9], [23.9, 1.9], [23.7, 3.1, 0.08], [23.2, 3.1, 0.08]], 2), 0.18, 0.04); for (const y of [-1, 1]) side(k, [[23.05, 2.7], [23.85, 2.7], [23.7, 3.4], [23.2, 3.4]], 0.08, 0.02, [], y * 0.27); k.cbox(23.45, 0, 2.74, 0.5, 0.62, 0.12, 0.03);
      k.cbox(-0.9, 0, 2.2, 1.3, 0.8, 0.8, 0.12); for (const y of [-1, 1]) k.cbox(-0.9, y * 0.21, 2.76, 0.14, 0.2, 0.36, 0.03); guard(k, 1, 3.6, -0.1, -1.42, 0.5, 0.12);
      for (const y of [-0.56, 0.56]) { alongX(k, 0, y, 0.06, () => k.cyl(0.16, 13.4, 21.6, 10, 0.03)); k.cbox(13.4, y, 0.02, 0.5, 0.28, 0.56, 0.06); } k.cbox(21.6, 0, 0.3, 0.7, 1.36, 0.36, 0.08);
    });
    k.with(P.paint(felt), () => {
      side(k, rounded([[9.1, 0.3, 0.2], [17, 0.42, 0.3], [17.4, 1.2, 0.3], [17, 1.96, 0.2], [9.1, 1.96, 0.1]], 4), 1.46, 0.24, fine ? [0, 1, 2, 3].map((i) => rounded([[10.3 + i * 1.72, 0.86, 0.2], [11.6 + i * 1.72, 0.86, 0.2], [11.6 + i * 1.72, 1.5, 0.2], [10.3 + i * 1.72, 1.5, 0.2]], 3)) : []);
      grip(k, { x: 0.45, z1: 0, z0: -3.75, lean: 1.2, depth: 1.6, width: 1.16, swell: 0.1, flare: 0.12, e: 2.7, fingers: 0.05 }, g.lod);
      side(k, rounded([[-2.1, 0.3, 0.2], [-4, -0.05, 0.8], [-9.6, -2.7, 0.5], [-11.2, -2.8, 0.4], [-11.4, 1.75, 0.4], [-2.1, 1.84, 0.2]], 5), 1.34, 0.32, fine ? [rounded([[-5.8, -0.1, 0.3], [-9.6, -1.7, 0.3], [-9.8, 0.6, 0.3], [-6, 0.75, 0.3]], 4)] : []);
    });
    // second hump
    k.with(P.leather([0.8, 0.5, 0.32]), () => side(k, rounded([[9.7, 1.9, 0.1], [10.6, 2.3, 0.5], [11.7, 3.34, 1], [13.5, 3.34, 1], [14.7, 2.3, 0.5], [15.6, 1.9, 0.1]], 6), 0.74, 0.2, [rounded([[11.2, 2.02, 0.15], [12, 2.86, 0.4], [13.2, 2.86, 0.4], [14, 2.02, 0.15]], 5)]));
    k.with(P.poly(BLACK), () => buttPad(k, -11.3, -12, 1.8, -2.82, 0.7)); k.with(P.gun(0.3), () => k.cbox(5.6, -0.82, 1.15, 2.6, 0.05, 0.86, 0.02)); rivets(k, 0.8, [[-1.8, 0.5], [-1.8, 1.62], [8.5, 0.7], [8.5, 1.5], [3.4, 0.1]]);
    if (fine) selector(k, 0.75, 0.8, 0.4, 18);
  });
  // first hump, hinged at the front
  g.part('cover', (k) => { k.with(P.coat(coat), () => side(k, rounded([[1.4, 1.9, 0.05], [8.5, 1.9, 0.05], [8.5, 2.3, 0.2], [7.3, 2.5, 0.6], [6, 3.36, 1], [4.3, 3.36, 1], [2.8, 2.5, 0.6], [1.4, 2.32, 0.2]], 6), 1.66, 0.18)); if (fine) k.with(P.leather([0.8, 0.5, 0.32]), () => side(k, rounded([[2.9, 2.42, 0.2], [4.3, 3.24, 0.9], [6, 3.24, 0.9], [7.2, 2.42, 0.2], [6.6, 2.42, 0.2], [5.9, 2.9, 0.6], [4.5, 2.9, 0.6], [3.5, 2.42, 0.2]], 5), 1.72, 0.03)); k.with(P.gun(0.85), () => k.cbox(1.5, 0, 2.38, 0.36, 0.86, 0.28, 0.07)); }, [8.5, 0, 2]);
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.2, -0.08, 0.96)), [2.2, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => { k.cbox(5.2, -0.46, 1.15, 2.4, 0.7, 0.76, 0.08); stalk(k, 5.9, -0.8, 0.8, 0.86, fine); }));
  // qorzhyn: the saddle bag
  g.part('mag', (k) => {
    k.with(P.nylon([1.5, 0.3, 0.2]), () => side(k, rounded([[3.4, -5.2, 0.9], [8.5, -5.2, 0.9], [8.7, -0.68, 0.3], [3.2, -0.68, 0.3]], 6), 2.7, 0.42, [], 0.5));
    k.with(P.nylon([2.3, 1.85, 1.1]), () => { for (const z of [-1.5, -4.2]) side(k, rounded([[3.3, z - 0.16, 0.05], [8.6, z - 0.16, 0.05], [8.6, z + 0.16, 0.05], [3.3, z + 0.16, 0.05]], 2), 2.76, 0.42, [], 0.5); if (fine) for (const y of [-0.87, 1.87]) for (let i = 0; i < 4; i++) k.at(4.2 + i * 1.18, y, -2.85, () => k.rot('y', 45, () => k.cbox(0, 0, 0, 0.62, 0.06, 0.62, 0.02))); }); if (fine) k.with(P.nylon([0.2, 0.2, 0.32]), () => { for (const y of [-0.89, 1.89]) for (let i = 0; i < 4; i++) k.at(4.2 + i * 1.18, y, -2.85, () => k.rot('y', 45, () => k.cbox(0, 0, 0, 0.3, 0.06, 0.3, 0.02))); });
    k.with(P.nylon([2.3, 1.85, 1.1]), () => { for (const x of [3.9, 5.95, 8]) { k.ball(x, 0.5, -5.36, 0.16, 0.16, 0.16, fine ? 10 : 6, fine ? 6 : 4); k.at(x, 0.5, -6.2, () => k.lathe([[0, 0], [0.2, 0], [0.1, 0.78], [0, 0.78]], fine ? 10 : 5)); } }); k.with(P.gun(0.9), () => k.cbox(5.95, 0.5, -0.66, 4.4, 1.5, 0.16, 0.05));
  }, [5.95, 0, -0.65]);
  g.part('belt', (k) => { for (let i = 0; i < 7; i++) { const a = i / 6, y = 1 + Math.sin(a * 1.5) * 0.72, z = 1.7 - a * 2.36; round(k, 4.7, y, z, 0.18, 2.1, 0.36, fine ? 8 : 5); k.with(P.gun(0.6), () => k.cbox(5.35, y, z, 0.42, 0.42, 0.38, 0.07)); } });
}

/** One feather, root behind and tip in front. */
const feather = (l: number, w: number): P2[] => rounded([[0, -w * 0.7, 0.06], [l * 0.72, -w, 0.3], [l, 0, 0.12], [l * 0.72, w, 0.3], [0, w * 0.7, 0.06]], 4);

/** BURKIT-545: scoped rifle of the Böri. Feathers lie over the fore-end, the brake is a hooked beak, and the glass has the yellow rim of an eagle's eye. */
export function burkit(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.15, 0.14, 0.13], brown: RGB = [1.25, 0.72, 0.42], nape: RGB = [0.34, 0.16, 0.04];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => { side(k, rounded([[-2.2, 0.2, 0.2], [-2.3, 1.7, 0.3], [-0.8, 2.3, 0.5], [6.8, 2.3, 0.4], [7.7, 1.9, 0.2], [7.7, -0.1, 0.2], [3.4, -0.16, 0.1], [-1.2, -0.12, 0.4]], 5), 1.36, 0.18); });
    k.with(P.gun(0.4), () => k.cbox(4.7, -0.685, 1.72, 2.9, 0.05, 0.5, 0.02));
    k.with(P.gun(), () => {
      turned(k, 0, 1.46, [[7.5, 0.44], [24.6, 0.34], [24.7, 0.5], [27.2, 0.5], [27.3, 0.42]], s); k.with(P.gun(0.08), () => alongX(k, 27.3, 0, 1.46, () => k.cyl(0.18, -0.05, 0.012, 14))); if (fine) for (let i = 0; i < 3; i++) k.with(P.gun(0.14), () => k.cbox(25.3 + i * 0.6, 0, 1.92, 0.24, 0.5, 0.14, 0.03));
      turned(k, 0, 2.1, [[7.6, 0.36], [17.4, 0.32]], s); side(k, rounded([[16.7, 1, 0.1], [17.9, 1, 0.1], [17.9, 2.3, 0.3], [17.3, 2.5, 0.2], [16.7, 2.4, 0.1]], 3), 0.62, 0.09); side(k, rounded([[22.6, 1.6], [23.6, 1.6], [23.3, 2.9, 0.08], [22.9, 2.9, 0.08]], 2), 0.2, 0.04); guard(k, 0.95, 3.5, -0.06, -1.32, 0.46, 0.11);
      // mount of the glass on the left side
      side(k, rounded([[0.2, 1.1, 0.2], [4.4, 1.1, 0.2], [3.9, 2.5, 0.3], [0.7, 2.5, 0.3]], 3), 0.22, 0.05, [], 0.78); for (const x of [0.4, 3.9]) { k.cbox(x, 0.34, 2.72, 0.7, 1.16, 0.3, 0.08); alongX(k, x, 0, 3.52, () => k.tube(0.66, 0.5, -0.32, 0.32, s, 0.05)); }
    });
    scope(k, -2, 5.6, 3.52, { r: 0.5, bell: 0.76, eye: 0.64, lod: g.lod, coat: P.coat([0.12, 0.12, 0.125]) }); k.with(P.paint([0.78, 0.36, 0.015]), () => alongX(k, 5.6, 0, 3.52, () => k.tube(0.86, 0.68, -0.32, 0.1, s, 0.04))); k.with(P.poly(BLACK), () => turned(k, 0, 3.52, [[-2.5, 0.56], [-2.45, 0.68], [-1.9, 0.66]], s));
    // beak on both sides of the brake
    k.with(P.paint([0.72, 0.36, 0.03]), () => { for (const y of [-1, 1]) side(k, rounded([[24.7, 1.94, 0.1], [26.2, 2.12, 0.5], [27.8, 1.72, 0.5], [28.35, 0.86, 0.06], [27.6, 1.16, 0.3], [26.5, 1.02, 0.3], [24.7, 1.04, 0.1]], 5), 0.16, 0.06, [], y * 0.5); });
    k.with(P.poly(brown), () => {
      skinAlong(k, [[7.6, 1.2, -0.1, 0.6], [8, 1.3, -0.32, 0.76], [15.8, 1.24, -0.12, 0.7], [16.6, 1.14, 0.1, 0.5]], fine ? 24 : 10); turned(k, 0, 2.1, [[7.9, 0.4], [8.1, 0.52], [15.6, 0.48], [15.8, 0.36]], s);
      grip(k, { x: 0.35, z1: 0, z0: -3.7, lean: 1.2, depth: 1.52, width: 1.1, swell: 0.1, flare: 0.12, e: 2.6, fingers: 0.05 }, g.lod);
      side(k, rounded([[-2.1, 1.6, 0.2], [-11.4, 1.3, 0.3], [-12, -2.7, 0.3], [-10.7, -2.9, 0.3], [-6.2, -0.6, 1.3], [-2.1, 0.2, 0.3]], 5), 1.22, 0.3, fine ? [rounded([[-4.4, 0.75, 0.3], [-9.4, 0.4, 0.4], [-9.8, -1.3, 0.5], [-6.8, -0.1, 0.8]], 5)] : []);
    });
    // plumage: every row covers the roots of the one before it, golden at the nape
    for (const y of [-1, 1]) for (let r = 0; r < (fine ? 3 : 1); r++) for (let i = 0; i < (fine ? 6 : 3); i++) k.with(i < 2 ? P.paint(nape) : P.poly(r % 2 ? [1.7, 1, 0.55] : [1, 0.58, 0.36]), () => k.at((fine ? 14.2 - i * 1.22 - (r % 2) * 0.6 : 13.2 - i * 2.4), y * (0.77 + i * 0.006 - Math.abs(r - 1) * 0.035), fine ? 1.02 - r * 0.42 : 0.6, () => k.rot('y', 7, () => side(k, feather(fine ? 1.75 : 3, fine ? 0.27 : 0.6), 0.07, 0.02))));
    k.with(P.leather([0.62, 0.36, 0.24]), () => skinAlong(k, [[-9.6, 1.9, 1, 0.44], [-9.3, 2.12, 0.95, 0.58], [-5, 2.2, 1.1, 0.58], [-4.6, 2, 1.2, 0.44]], fine ? 22 : 10)); k.with(P.poly(BLACK), () => buttPad(k, -11.5, -12.2, 1.36, -2.8, 0.64)); rivets(k, 0.68, [[-1.6, 0.6], [2.8, 0.35], [7.1, 0.4]]); if (fine) WEAPON_MARKS.wolf(k, 5.8, 0.69, 0.75, 0.5);
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.1, -0.04, 0.94)), [2.1, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => { alongX(k, 3.3, -0.22, 1.74, () => k.cyl(0.42, 0, 2.8, s, 0.04)); stalk(k, 5.5, -0.6, 1.8, 0.6, fine); }));
  g.part('mag', (k) => { k.with(P.poly([0.95, 0.62, 0.42]), () => magazine(k, { x: 4.75, z: 0, depth: 2, width: 1, len: 7.5, bend: 34, tilt: 7, ribs: 3, plate: 0.2 }, g.lod)); if (fine) round(k, 3.95, 0, 0.12, 0.2, 1.6, 0.42); }, [4.75, 0, 0]);
}

/** LASHYN-556: scoped rifle of the Qalqan, narrow as a falcon: dark back, pale breast with bars, and the dark drop below the eye. */
export function lashyn(g: PartKit): void {
  const s = g.seg, fine = !g.lod, back: RGB = [0.115, 0.135, 0.165], pale: RGB = [0.44, 0.44, 0.41];
  g.part('body', (k) => {
    k.with(P.coat(back), () => { side(k, rounded([[-1.9, 0.35, 0.3], [-2.1, 1.85, 0.3], [-1.2, 2.1, 0.3], [8, 2.1, 0.2], [8.2, 1.7, 0.1], [8.2, 0.35, 0.2], [6.7, 0.1, 0.3], [6.5, -0.95, 0.2], [3.75, -0.95, 0.2], [3.5, -0.1, 0.2], [-1, -0.1, 0.5]], 5), 1.3, 0.18); pull(k, rounded([[-0.72, 1.3, 0.05], [0.72, 1.3, 0.05], [0.72, 1.9, 0.3], [0.4, 2.2, 0.1], [-0.4, 2.2, 0.1], [-0.72, 1.9, 0.3]], 3), 8, 17.6, 0.06); });
    k.with(P.gun(0.4), () => k.cbox(4.6, -0.655, 1.5, 2.2, 0.05, 0.56, 0.02));
    k.with(P.paint(pale), () => pull(k, rounded([[-0.72, 1.3, 0.05], [-0.72, 0.62, 0.3], [-0.36, 0.3, 0.15], [0.36, 0.3, 0.15], [0.72, 0.62, 0.3], [0.72, 1.3, 0.05]], 3), 8.1, 17.4, 0.06));
    // bars across the breast
    k.with(P.poly([0.75, 0.85, 1]), () => { for (let i = 0; i < (fine ? 9 : 4); i++) { const x = 8.9 + i * (fine ? 1 : 2.3); for (const y of [-1, 1]) for (const d of [-1, 1]) k.at(x + d * 0.17, y * 0.725, 0.94, () => k.rot('y', d * 38, () => k.cbox(0, 0, 0, fine ? 0.13 : 0.24, 0.05, 0.56, 0.015))); } });
    k.with(P.gun(), () => {
      turned(k, 0, 1.36, [[17.3, 0.46], [17.7, 0.46], [17.8, 0.34], [23.2, 0.32], [23.3, 0.42], [25.6, 0.42], [25.7, 0.34]], s); if (fine) for (let i = 0; i < 5; i++) k.at(24.4, 0, 1.36, () => k.rot('x', i * 72, () => k.with(P.gun(0.14), () => k.cbox(0, 0, 0.4, 1.5, 0.13, 0.08, 0.02)))); k.with(P.gun(0.08), () => alongX(k, 25.7, 0, 1.36, () => k.cyl(0.17, -0.05, 0.012, 14)));
      guard(k, 0.95, 3.6, -0.05, -1.32, 0.46, 0.12); turned(k, 0, 1.3, [[-8.6, 0.42], [-2, 0.42]], s);
      side(k, rounded([[16, 2.1], [17.2, 2.1], [17, 2.62, 0.08], [16.2, 2.62, 0.08]], 2), 0.3, 0.05);
    });
    // the glass sits on a low arch
    k.with(P.coat(back), () => side(k, rounded([[-1, 2, 0.1], [-0.3, 2.76, 0.4], [6, 2.76, 0.4], [7.2, 2, 0.1]], 4), 0.62, 0.12, [rounded([[0.7, 2.12, 0.1], [1.1, 2.56, 0.2], [2.7, 2.56, 0.2], [2.7, 2.12, 0.1]], 3), rounded([[3.4, 2.12, 0.1], [3.4, 2.56, 0.2], [5, 2.56, 0.2], [5.6, 2.12, 0.1]], 3)]));
    scope(k, -1.7, 6.6, 3.24, { r: 0.46, bell: 0.62, eye: 0.6, lod: g.lod, coat: P.coat(back) }); k.with(P.paint([0.8, 0.44, 0.02]), () => alongX(k, 6.6, 0, 3.24, () => k.tube(0.7, 0.555, -0.24, 0.08, s, 0.03)));
    k.with(P.poly([0.45, 0.5, 0.6]), () => { for (const y of [-1, 1]) side(k, rounded([[6.95, 1.95, 0.1], [8.05, 1.95, 0.1], [7.75, 0.75, 0.4], [7.3, 0.28, 0.2]], 5), 0.05, 0.02, [], y * 0.66); });
    k.with(P.poly([1.3, 1.65, 1.8]), () => {
      grip(k, { x: 0.35, z1: 0.02, z0: -3.6, lean: 1.15, depth: 1.52, width: 1.08, swell: 0.09, flare: 0.1, e: 2.8, fingers: 0.05 }, g.lod);
      side(k, rounded([[-4.4, 1.95, 0.3], [-10.8, 2.2, 0.3], [-11.1, -2.2, 0.3], [-9.9, -2.35, 0.4], [-6.4, 0.15, 1.1], [-4.4, 0.65, 0.3]], 5), 1.16, 0.28, fine ? [rounded([[-7.4, 0.55, 0.3], [-9.9, 0.55, 0.3], [-9.9, -1.3, 0.4]], 4)] : []);
    });
    k.with(P.poly(BLACK), () => buttPad(k, -10.9, -11.6, 2.22, -2.26, 0.62)); rivets(k, 0.65, [[-1.3, 0.6], [2.9, 0.35], [6, 0.4]], 0.12); if (fine) { selector(k, 0.7, 0.65, 0.6, 20); WEAPON_MARKS.shield(k, 5.1, 0.66, -0.35, 0.38); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.1, -0.02, 0.92)), [2.1, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => alongX(k, 3.5, -0.2, 1.5, () => k.cyl(0.4, 0, 2.2, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.cbox(7.1, 0.66, 1.84, 0.8, 0.2, 0.28, 0.05); k.cbox(7.25, 1.04, 1.86, 0.36, 0.82, 0.26, 0.09); }));
  g.part('mag', (k) => { k.with(P.poly([0.8, 0.95, 1.1]), () => magazine(k, { x: 5.1, z: -0.3, depth: 2.1, width: 0.94, len: 6.7, bend: 13, tilt: 4, ribs: 2, plate: 0.18 }, g.lod)); if (fine) round(k, 4.25, 0, -0.1, 0.18, 1.6, 0.42); }, [5.1, 0, -0.3]);
}

/** DAUYL-762: self-loading sniper rifle. The wind turns around its barrel, and a stroke of lightning crosses the receiver. */
export function dauyl(g: PartKit): void {
  const s = g.seg, fine = !g.lod, cloud: RGB = [0.19, 0.215, 0.255], wind: RGB = [1.5, 1.85, 2.3];
  g.part('body', (k) => {
    k.with(P.coat(cloud), () => { side(k, rounded([[-2.2, 0.3, 0.3], [-2.4, 2, 0.3], [-1.2, 2.34, 0.3], [9, 2.34, 0.2], [9.3, 1.9, 0.1], [9.3, 0.35, 0.2], [8, 0.1, 0.3], [7.7, -0.9, 0.2], [3.85, -0.9, 0.2], [3.6, -0.1, 0.2], [-1.1, -0.1, 0.5]], 5), 1.5, 0.2); turned(k, 0, 1.6, [[9.1, 0.66], [9.3, 0.76], [20.2, 0.72], [20.6, 0.6]], s); });
    k.with(P.gun(0.4), () => k.cbox(5.7, -0.755, 1.72, 3.2, 0.05, 0.66, 0.02)); k.with(P.gun(0.85), () => rail(k, -1.8, 8.6, 0, 2.62, 0, g.lod));
    // three gusts around the barrel
    k.with(P.poly(wind), () => { for (let a = 0; a < 3; a++) k.sweep(Array.from({ length: fine ? 40 : 12 }, (_, i) => { const t = i / (fine ? 39 : 11), w = (a / 3 + t * 1.75) * Math.PI * 2, r = 0.76 + 0.05 * Math.sin(t * Math.PI); return v3(9.6 + t * 10.4, Math.cos(w) * r, 1.6 + Math.sin(w) * r); }), (t) => 0.05 + 0.1 * Math.sin(t * Math.PI), fine ? 8 : 4); });
    k.with(P.gun(), () => {
      turned(k, 0, 1.6, [[20.4, 0.42], [28.2, 0.38], [28.3, 0.52], [28.9, 0.52], [29, 0.4], [29.3, 0.4], [29.4, 0.56], [30, 0.56], [30.1, 0.4], [30.4, 0.4], [30.5, 0.6], [31.2, 0.6], [31.3, 0.5]], s); k.with(P.gun(0.08), () => alongX(k, 31.3, 0, 1.6, () => k.cyl(0.22, -0.05, 0.012, 14)));
      if (fine) for (let i = 0; i < 6; i++) k.at(0, 0, 1.6, () => k.rot('x', i * 60, () => k.with(P.gun(0.4), () => k.cbox(24.2, 0, 0.395, 6.6, 0.12, 0.05, 0.02)))); guard(k, 0.95, 3.7, -0.08, -1.42, 0.5, 0.12, true);
      for (const x of [0.4, 5.9]) { k.cbox(x, 0, 2.86, 0.9, 0.9, 0.4, 0.08); alongX(k, x, 0, 3.72, () => k.tube(0.74, 0.55, -0.36, 0.36, s, 0.05)); k.cbox(x, 0, 3.14, 0.72, 0.5, 0.3, 0.05); }
      for (const y of [-0.5, 0.5]) { alongX(k, 0, y, 0.52, () => k.cyl(0.15, 12.6, 20.4, 10, 0.03)); } k.cbox(20.2, 0, 0.66, 0.8, 1.3, 0.4, 0.08); k.cbox(12.5, 0, 0.56, 0.6, 1.3, 0.3, 0.06);
    });
    scope(k, -2.6, 9, 3.72, { r: 0.55, bell: 0.98, eye: 0.78, lod: g.lod, coat: P.coat([0.13, 0.135, 0.145]) });
    // lightning
    k.with(P.brass, () => { for (const y of [-1, 1]) side(k, [[1.3, 2.06], [2.9, 2.06], [2.25, 1.38], [3.25, 1.38], [0.55, 0.16], [1.35, 1.02], [0.45, 1.02]], 0.05, 0.015, [], y * 0.752); });
    k.with(P.poly(wind), () => {
      grip(k, { x: 0.3, z1: 0.05, z0: -3.85, lean: 1, depth: 1.62, width: 1.16, swell: 0.1, flare: 0.1, e: 2.7, fingers: 0.04 }, g.lod);
      side(k, rounded([[-2, 1.5, 0.2], [-2, 0.1, 0.4], [-4.6, -0.7, 0.9], [-6.8, -2.8, 0.5], [-12.2, -3.1, 0.4], [-12.5, 1.5, 0.3], [-7, 1.7, 0.4]], 5), 1.26, 0.28, [rounded([[-4.7, 0.65, 0.3], [-6.4, -0.8, 0.5], [-7.7, -1.8, 0.4], [-10.8, -1.9, 0.4], [-10.8, 0.4, 0.3]], 5)]);
    });
    k.with(P.leather([0.34, 0.36, 0.42]), () => skinAlong(k, [[-10.6, 2.1, 1.4, 0.48], [-10.3, 2.4, 1.3, 0.64], [-5.8, 2.5, 1.3, 0.66], [-5.4, 2.2, 1.4, 0.5]], fine ? 22 : 10)); k.with(P.poly(BLACK), () => buttPad(k, -12.3, -13.2, 1.55, -3.12, 0.7)); rivets(k, 0.75, [[-1.6, 0.6], [4.4, 0.3], [8.6, 0.7]]); if (fine) selector(k, 0.7, 0.75, 0.42, 20);
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.2, -0.04, 0.96)), [2.2, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.88), () => alongX(k, 4.2, -0.28, 1.72, () => k.cyl(0.46, 0, 3, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.cbox(8, 0.76, 2.02, 0.9, 0.2, 0.3, 0.05); k.cbox(8.15, 1.16, 2.04, 0.4, 0.86, 0.28, 0.1); }));
  g.part('mag', (k) => { k.with(P.poly([0.95, 1.1, 1.3]), () => magazine(k, { x: 5.8, z: -0.25, depth: 3.1, width: 1.14, len: 5.2, bend: 5, tilt: 3, ribs: 3, plate: 0.22 }, g.lod)); if (fine) round(k, 4.5, 0, -0.06, 0.22, 2.5, 0.42); }, [5.8, 0, -0.3]);
}
