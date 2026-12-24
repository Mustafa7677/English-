/** Bolt-action rifles, the pump shotgun and the belt-fed machine gun. Own designs. */
import { alongMinusY, alongX, alongY, buttPad, grip, guard, knobby, magazine, oct, P, PartKit, pull, rail, round, rounded, scope, side, skinAlong, trigger, turned, v3, type MeshKit, type P2, type RGB } from './parts.ts';
import { WEAPON_MARKS } from './marks.ts';

/** Bolt body with its handle on the right; the pivot is on the bore line so the part can turn and slide. */
function boltPart(g: PartKit, z: number, x: number, len: number, knob: number): void {
  g.part('bolt', (k) => k.with(P.steel(0.95), () => {
    turned(k, 0, z, [[x - 0.7, 0.3], [x - 0.6, 0.4], [x + 0.6, 0.4], [x + 0.62, 0.33], [x + len, 0.33]], g.seg);
    if (!g.lod) for (let i = 0; i < 6; i++) k.at(0, 0, z, () => k.rot('x', i * 60, () => k.with(P.gun(0.4), () => k.cbox(x + len * 0.55, 0, 0.325, len * 0.72, 0.09, 0.03, 0.01))));
    k.at(x + 0.15, 0, z, () => k.rot('x', 62, () => k.sweep([v3(0, 0, 0.2), v3(0, 0, 0.75), v3(-0.12, 0, 1.2), v3(-0.35, 0, 1.75)], 0.13, g.lod ? 6 : 10)));
    k.at(x + 0.15, 0, z, () => k.rot('x', 62, () => k.with(P.poly([0.8, 0.8, 0.85]), () => k.ball(-0.42, 0, 2.0, knob, knob, knob * 1.15, g.lod ? 8 : 16, g.lod ? 5 : 10))));
  }), [0, 0, z]);
}

/** NAIZAGAI: heavy precision rifle on an alloy chassis, long fluted barrel and a tank-style brake. */
export function naizagai(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.44, 0.43, 0.3], dark: RGB = [0.13, 0.135, 0.13];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => {
      // chassis: forend, action bed, magazine well, tail
      side(k, rounded([[-2.2, 1.05, 0.1], [-2.6, 0.2, 0.3], [-0.9, -0.12, 0.3], [3.5, -0.16, 0.1], [3.8, -1.15, 0.15], [7.6, -1.15, 0.15], [7.9, -0.2, 0.4], [9.4, 0.12, 0.4], [20.4, 0.3, 0.5], [20.9, 0.9, 0.3], [20.6, 1.12, 0.1]], 5), 1.5, 0.22);
      if (fine) for (const y of [-1, 1]) for (let i = 0; i < 5; i++) side(k, rounded([[10.4 + i * 1.9, 0.42, 0.14], [11.7 + i * 1.9, 0.45, 0.14], [11.9 + i * 1.9, 0.92, 0.14], [10.6 + i * 1.9, 0.92, 0.14]], 3), 0.05, 0.02, [], y * 0.755);
      // skeleton stock with thumbhole
      side(k, rounded([[-2.0, 1.0, 0.2], [-2.0, -0.1, 0.5], [-4.4, -0.9, 0.9], [-6.4, -2.9, 0.4], [-12.6, -3.1, 0.4], [-12.8, 1.55, 0.3], [-7.4, 1.7, 0.4], [-4.0, 1.25, 0.8]], 5), 1.3, 0.26, [rounded([[-4.9, 0.45, 0.3], [-6.1, -1.1, 0.4], [-7.6, -1.9, 0.4], [-11.0, -1.95, 0.4], [-11.0, 0.35, 0.3]], 5)]);
      grip(k, { x: 0.2, z1: 0.1, z0: -3.9, lean: 0.95, depth: 1.62, width: 1.16, swell: 0.1, flare: 0.1, e: 2.7, fingers: 0.04 }, g.lod);
      guard(k, 0.9, 3.7, -0.08, -1.42, 0.5, 0.12, true);
    });
    // cheek riser with leather, monopod wheel, butt pad
    k.with(P.leather([0.5, 0.37, 0.26]), () => skinAlong(k, [[-10.9, 2.2, 1.5, 0.5], [-10.6, 2.45, 1.4, 0.66], [-6.4, 2.5, 1.4, 0.68], [-6.0, 2.25, 1.5, 0.5]], fine ? 22 : 10));
    k.with(P.gun(0.9), () => { for (const x of [-9.8, -7.0]) k.at(x, 0, 1.1, () => k.cyl(0.16, 0, 0.6, 10, 0.02)); alongY(k, -8.4, 0.64, 0.95, () => knobby(k, g.lod)); });
    k.with(P.poly([0.6, 0.6, 0.6]), () => buttPad(k, -12.7, -13.5, 1.65, -3.15, 0.7));
    // ---- action and barrel
    k.with(P.coat(dark), () => {
      pull(k, oct(0.66, 0.66, 0.26, 1.72), -2.0, 8.6, 0.06); turned(k, 0, 1.72, [[8.5, 0.62], [8.8, 0.62], [9.6, 0.52], [12, 0.47], [29.6, 0.4]], s);
      if (fine) for (let i = 0; i < 6; i++) k.at(0, 0, 1.72, () => k.rot('x', i * 60 + 30, () => k.with(P.coat([0.07, 0.07, 0.07]), () => k.cbox(20.6, 0, 0.415, 15.4, 0.17, 0.05, 0.02))));
    });
    k.with(P.gun(), () => {
      turned(k, 0, 1.72, [[29.2, 0.48], [29.5, 0.5], [30.0, 0.5]], s); side(k, rounded([[29.9, 1.12, 0.15], [34.2, 1.02, 0.15], [34.4, 1.3, 0.1], [34.4, 2.14, 0.1], [34.2, 2.42, 0.15], [29.9, 2.32, 0.15]], 3), 1.1, 0.12);
      for (let i = 0; i < 3; i++) for (const y of [-1, 1]) k.with(P.gun(0.12), () => k.push(slant(30.9 + i * 1.12, y), () => k.cbox(0, 0, 0, 0.5, 0.1, 0.85, 0.03)));
      k.with(P.gun(0.08), () => alongX(k, 34.4, 0, 1.72, () => k.cyl(0.24, -0.05, 0.012, 16)));
    });
    k.with(P.gun(0.35), () => k.cbox(4.9, -0.67, 1.85, 3.0, 0.05, 0.62, 0.02));
    k.with(P.gun(0.9), () => rail(k, -1.8, 8.8, 0, 2.66, 0, g.lod));
    // rings and scope
    k.with(P.gun(0.85), () => { for (const x of [0.4, 6.4]) { k.cbox(x, 0, 2.86, 0.9, 1.0, 0.42, 0.07); alongX(k, x, 0, 3.85, () => k.tube(0.76, 0.6, -0.42, 0.42, s, 0.05)); if (fine) for (const y of [-1, 1]) for (const dx of [-0.22, 0.22]) k.at(x + dx, y * 0.72, 3.75, () => k.cyl(0.1, 0, 0.34, 8, 0.02)); } });
    scope(k, -3.6, 11.6, 3.85, { r: 0.6, bell: 1.12, eye: 0.86, lod: g.lod, coat: P.coat([0.12, 0.125, 0.12]) });
    // folded bipod
    k.with(P.gun(0.9), () => { k.cbox(19.6, 0, 0.2, 0.9, 1.2, 0.36, 0.07); for (const y of [-0.55, 0.55]) { alongX(k, 0, y, -0.08, () => { k.cyl(0.17, 12.6, 19.4, 10, 0.03); k.cyl(0.24, 15.6, 16.2, 10, 0.03); }); k.with(P.poly([0.6, 0.6, 0.6]), () => k.ball(12.5, y, -0.08, 0.3, 0.24, 0.24, 10, 6)); } });
    if (fine) { for (const y of [-1, 1] as const) k.with(P.steel(0.6), () => { for (const [x, z] of [[-1.4, 0.55], [2.9, 0.3], [8.8, 0.45]] as const) alongY(k, x, y * 0.75, z, () => k.cyl(0.15, -0.04, 0.05, 12, 0.02)); }); ornamentBand(k, -12.2, -11.5, -2.4, 1.0, 0.655); WEAPON_MARKS.wolf(k, 5.7, 0.76, -0.45, 0.5); }
  });
  boltPart(g, 1.72, -1.0, 7.2, 0.4);
  g.part('trigger', (k) => k.with(P.steel(0.7), () => trigger(k, 2.3, -0.05, 0.98)), [2.3, 0, 0.1]);
  g.part('mag', (k) => { k.with(P.gun(0.75), () => magazine(k, { x: 5.7, z: 0.2, depth: 3.4, width: 1.12, len: 3.7, bend: 3, tilt: 2, ribs: 2, plate: 0.2 }, g.lod)); if (fine) round(k, 4.2, 0, 0.62, 0.29, 3.2, 0.34); }, [5.7, 0, 0.2]);
}
const slant = (x: number, y: number): Float64Array => { const m = new Float64Array(12), a = (y * -24 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); m.set([c, -s, 0, x, s, c, 0, y * 0.53, 0, 0, 1, 1.72]); return m; };
/** Inlaid row of small rhombi between two thin lines. */
function ornamentBand(k: MeshKit, x0: number, x1: number, z0: number, z1: number, y: number): void {
  k.with(P.brass, () => { for (const s of [-1, 1]) { const n = 7, h = (z1 - z0) / n, cx = (x0 + x1) / 2, w = (x1 - x0) * 0.36; for (let i = 0; i < n; i++) { const cz = z0 + h * (i + 0.5); k.extrude([[cx - w, cz], [cx, cz - h * 0.38], [cx + w, cz], [cx, cz + h * 0.38]] as P2[], s * y - 0.012, s * y + 0.012, { bevel: 0.006 }); } } });
}

/** JEBE: light scout rifle, walnut stock, small scope. */
export function jebe(g: PartKit): void {
  const s = g.seg, fine = !g.lod;
  g.part('body', (k) => {
    k.with(P.wood([0.86, 0.86, 0.86]), () => {
      // sculpted one-piece stock: rows of x, top, bottom, half width
      skinAlong(k, [[-13.2, 0.95, -3.35, 0.62, 3], [-12.8, 1.0, -3.4, 0.74, 3], [-9.5, 1.12, -2.7, 0.76, 2.6], [-6.2, 1.12, -1.75, 0.7, 2.4], [-3.4, 0.86, -1.25, 0.62, 2.2], [-1.6, 0.55, -1.35, 0.6, 2.2], [-0.4, 0.72, -0.9, 0.62, 2.4], [1.0, 1.15, -0.42, 0.72, 3], [3.0, 1.25, -0.36, 0.78, 3.4], [8.6, 1.25, -0.3, 0.8, 3.2], [12, 1.22, 0.02, 0.76, 2.6], [17.4, 1.18, 0.34, 0.64, 2.4], [18.2, 1.12, 0.52, 0.5, 2.2], [18.35, 1.0, 0.65, 0.34, 2.2]], fine ? 28 : 12, 60);
      grip(k, { x: -0.5, z1: 0.4, z0: -3.3, lean: 2.1, depth: 1.75, width: 1.16, swell: 0.12, flare: 0.05, e: 2.3 }, g.lod);
    });
    if (fine) k.with(P.wood([0.4, 0.4, 0.42]), () => { for (const y of [-1, 1]) for (let i = 0; i < 9; i++) for (const d of [-1, 1]) k.at(10.2 + i * 0.55, y * 0.755, 0.62, () => k.rot('y', d * 38, () => k.cbox(0, 0, 0, 0.05, 0.03, 0.9, 0.01))); });
    k.with(P.poly([0.6, 0.6, 0.6]), () => buttPad(k, -13.1, -13.75, 0.92, -3.4, 0.66));
    k.with(P.leather([0.62, 0.42, 0.28]), () => skinAlong(k, [[-9.9, 1.5, -0.2, 0.7], [-9.7, 1.72, -0.4, 0.86], [-5.9, 1.68, -0.4, 0.82], [-5.7, 1.45, -0.2, 0.68]], fine ? 22 : 10));
    k.with(P.gun(), () => {
      turned(k, 0, 1.56, [[-1.2, 0.56], [7.6, 0.56], [7.9, 0.52], [9.4, 0.42], [28.4, 0.33], [28.5, 0.42], [28.8, 0.44], [30.2, 0.44], [30.35, 0.38]], s); side(k, rounded([[-1.4, 0.95, 0.1], [7.8, 0.95, 0.1], [7.8, 1.5], [-1.4, 1.5]], 2), 1.16, 0.08);
      k.with(P.gun(0.08), () => alongX(k, 30.35, 0, 1.56, () => k.cyl(0.19, -0.05, 0.012, 14))); guard(k, 0.9, 3.7, -0.3, -1.55, 0.42, 0.11);
      k.cbox(18.0, 0, 0.8, 0.5, 1.12, 0.72, 0.1); side(k, rounded([[27.3, 1.8], [28.2, 1.8], [28.0, 2.5, 0.08], [27.6, 2.5, 0.08]], 2), 0.16, 0.03);
    });
    k.with(P.gun(0.35), () => k.cbox(4.4, -0.55, 1.75, 2.6, 0.1, 0.5, 0.03));
    k.with(P.gun(0.85), () => { for (const x of [0.2, 6.0]) { k.cbox(x, 0, 2.3, 0.7, 0.72, 0.5, 0.07); alongX(k, x, 0, 3.1, () => k.tube(0.62, 0.5, -0.32, 0.32, s, 0.04)); } });
    scope(k, -2.8, 9.6, 3.1, { r: 0.5, bell: 0.84, eye: 0.72, lod: g.lod, coat: P.gun(0.9) });
    if (fine) { k.with(P.brass, () => { for (const y of [-1, 1]) { alongY(k, -8.0, y * 0.78, -1.3, () => k.cyl(0.36, -0.03, 0.03, 20, 0.02)); } }); k.with(P.gun(0.9), () => { k.sweep([v3(-10.5, 0, -3.0), v3(-10.5, 0.36, -3.3), v3(-9.8, 0.36, -3.25), v3(-9.8, 0, -2.85)], 0.07, 6); }); }
  });
  boltPart(g, 1.56, -0.8, 6.2, 0.34);
  g.part('trigger', (k) => k.with(P.steel(0.7), () => trigger(k, 2.3, -0.25, 0.95)), [2.3, 0, 0]);
  g.part('mag', (k) => { k.with(P.gun(0.75), () => magazine(k, { x: 5.4, z: 0.1, depth: 2.9, width: 0.98, len: 2.5, bend: 5, tilt: 3, ribs: 2, plate: 0.14 }, g.lod)); if (fine) round(k, 4.1, 0, 0.45, 0.23, 2.7, 0.34); }, [5.4, 0, 0.1]);
}

/** AYU-12: pump shotgun with a heat shield and walnut furniture. */
export function ayu(g: PartKit): void {
  const s = g.seg, fine = !g.lod;
  g.part('body', (k) => {
    k.with(P.coat([0.15, 0.15, 0.155]), () => {
      side(k, rounded([[-1.7, 0.3, 0.3], [-1.2, -0.25, 0.4], [6.9, -0.3, 0.2], [7.3, 0.2, 0.3], [7.3, 2.2, 0.1], [0.4, 2.3, 0.3], [-1.6, 1.75, 0.6]], 4), 1.3, 0.16);
    });
    k.with(P.gun(0.3), () => { k.cbox(3.9, -0.66, 1.45, 2.8, 0.05, 0.78, 0.02); k.cbox(4.2, 0, -0.33, 3.2, 0.7, 0.08, 0.02); });
    k.with(P.gun(), () => {
      turned(k, 0, 1.62, [[7.2, 0.52], [26.2, 0.5], [26.3, 0.46]], s); turned(k, 0, 0.5, [[7.2, 0.54], [23.2, 0.54], [23.3, 0.6], [24.2, 0.6], [24.4, 0.5]], s);
      side(k, rounded([[22.2, 0.1, 0.1], [23.0, 0.1, 0.1], [23.0, 2.15, 0.1], [22.2, 2.15, 0.1]], 2), 0.5, 0.08); k.with(P.gun(0.08), () => alongX(k, 26.3, 0, 1.62, () => k.cyl(0.38, -0.05, 0.012, 16)));
      guard(k, 0.95, 3.6, -0.25, -1.5, 0.46, 0.11);
      // ventilated heat shield
      k.with(P.gun(0.7), () => k.push(new Float64Array([0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 1.62]), () => k.lathe([[0.72, 8.2], [0.72, 20.4]], fine ? 18 : 8, { arc: 200, start: 80 })));
      if (fine) for (let i = 0; i < 6; i++) for (const a of [-52, 0, 52]) k.at(9.4 + i * 1.95, 0, 1.62, () => k.rot('x', a, () => k.with(P.gun(0.15), () => k.cbox(0, 0, 0.72, 1.15, 0.24, 0.03, 0.01))));
    });
    k.with(P.brass, () => k.ball(25.6, 0, 2.22, 0.13, 0.13, 0.13, 10, 6)); k.with(P.gun(0.9), () => { k.cbox(0.6, 0, 2.42, 0.7, 0.56, 0.24, 0.05); alongX(k, 0.5, 0, 2.86, () => k.tube(0.32, 0.17, -0.07, 0.07, fine ? 18 : 8, 0.02)); });
    k.with(P.wood([0.8, 0.78, 0.78]), () => {
      skinAlong(k, [[-13.6, 0.9, -3.6, 0.64, 3], [-13.2, 0.95, -3.62, 0.74, 3], [-9.0, 1.05, -2.5, 0.74, 2.6], [-5.4, 1.12, -1.4, 0.66, 2.4], [-2.8, 1.3, -0.45, 0.62, 2.6], [-1.3, 1.5, -0.1, 0.6, 3]], fine ? 28 : 12, 60);
      grip(k, { x: -0.6, z1: 0.35, z0: -3.4, lean: 1.8, depth: 1.72, width: 1.16, swell: 0.1, flare: 0.08, e: 2.4 }, g.lod);
    });
    k.with(P.poly([0.55, 0.55, 0.55]), () => buttPad(k, -13.5, -14.3, 0.95, -3.65, 0.68));
    // shell carrier on the left side of the receiver
    if (fine) { k.with(P.nylon([0.3, 0.27, 0.22]), () => { k.cbox(3.3, 0.72, 1.0, 5.0, 0.1, 1.6, 0.04); k.cbox(3.3, 0.98, 0.95, 5.0, 0.56, 0.5, 0.14); }); for (let i = 0; i < 5; i++) shell(k, 1.35 + i * 0.97, 1.0, -0.2); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.25, -0.22, 0.95)), [2.25, 0, 0]);
  g.part('pump', (k) => { k.with(P.wood([0.8, 0.78, 0.78]), () => { skinAlong(k, [[10.2, 1.0, 0.0, 0.62], [10.5, 1.12, -0.32, 0.86], [11.4, 1.14, -0.42, 0.92], [15.6, 1.14, -0.42, 0.92], [16.6, 1.12, -0.32, 0.86], [16.9, 1.0, 0.0, 0.62]], fine ? 26 : 12); if (fine) for (let i = 0; i < 9; i++) k.with(P.wood([0.5, 0.48, 0.48]), () => skinAlong(k, [[11.5 + i * 0.5, 1.12, -0.46, 0.95], [11.68 + i * 0.5, 1.12, -0.46, 0.95]], 22)); }); k.with(P.steel(0.6), () => { for (const y of [-0.42, 0.42]) k.cbox(8.6, y, 0.75, 4.2, 0.09, 0.26, 0.02); }); });
  g.part('bolt', (k) => k.with(P.steel(0.9), () => k.cbox(3.9, -0.28, 1.45, 2.7, 0.7, 0.72, 0.08)));
  g.part('shell', (k) => shell(k, 0, 0, 0), [0, 0, 0]);
}
/** Shotgun shell standing upright. */
export function shell(k: MeshKit, x: number, y: number, z: number): void {
  k.at(x, y, z, () => { k.with(P.brass, () => k.lathe([[0, 0], [0.42, 0], [0.42, 0.1], [0.36, 0.13], [0.36, 0.62], [0, 0.62]], 14)); k.with(P.paint([0.33, 0.045, 0.035]), () => k.lathe([[0.36, 0.6], [0.36, 2.2], [0.28, 2.32], [0.1, 2.26], [0, 2.26]], 14)); });
}

/** BURA: belt-fed machine gun with a side box. */
export function bura(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.16, 0.165, 0.15];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => {
      side(k, rounded([[-2.4, 0.2, 0.2], [-0.5, -0.12, 0.3], [3.4, -0.2, 0.1], [3.9, -0.7, 0.2], [9.2, -0.7, 0.2], [9.8, 0.1, 0.4], [10.4, 0.3, 0.2], [10.4, 2.0, 0.1], [-2.4, 1.9, 0.1]], 4), 1.7, 0.14);
      if (fine) for (const y of [-1, 1]) side(k, rounded([[-1.6, 0.8, 0.12], [3.0, 0.8, 0.12], [3.0, 1.5, 0.12], [-1.6, 1.5, 0.12]], 3), 0.07, 0.03, [], y * 0.86);
      side(k, rounded([[9.8, 0.35, 0.2], [18.6, 0.5, 0.2], [18.8, 1.0, 0.2], [18.8, 1.4, 0.1], [9.8, 1.4, 0.1]], 3), 1.5, 0.24);
    });
    k.with(P.gun(), () => {
      turned(k, 0, 1.66, [[10.2, 0.62], [10.6, 0.62], [10.9, 0.5], [26.8, 0.44], [26.8, 0.4], [28.2, 0.4]], s); turned(k, 0, 0.75, [[17.6, 0.34], [23.6, 0.34], [23.8, 0.42], [24.8, 0.42], [24.9, 0.3]], s); side(k, rounded([[23.4, 0.5, 0.1], [24.8, 0.5, 0.1], [24.8, 2.05, 0.1], [23.4, 2.05, 0.1]], 2), 0.66, 0.09);
      if (fine) for (let i = 0; i < 13; i++) turned(k, 0, 1.66, [[11.6 + i * 0.86, 0.46], [11.7 + i * 0.86, 0.6], [11.86 + i * 0.86, 0.6], [11.96 + i * 0.86, 0.46]], s);
      turned(k, 0, 1.66, [[27.6, 0.46], [27.9, 0.54], [30.6, 0.54], [30.9, 0.42]], s); if (fine) for (let i = 0; i < 3; i++) for (const y of [-1, 1]) k.with(P.gun(0.14), () => k.cbox(28.5 + i * 0.72, y * 0.44, 1.76, 0.34, 0.26, 0.42, 0.05)); k.with(P.gun(0.08), () => alongX(k, 30.9, 0, 1.66, () => k.cyl(0.2, -0.05, 0.012, 14)));
      side(k, rounded([[25.6, 2.0], [26.6, 2.0], [26.4, 3.5, 0.08], [25.9, 3.5, 0.08]], 2), 0.22, 0.04); for (const y of [-1, 1]) side(k, [[25.7, 2.9], [26.5, 2.9], [26.35, 3.7], [25.95, 3.7]], 0.08, 0.02, [], y * 0.3); k.cbox(26.1, 0, 2.95, 0.5, 0.7, 0.14, 0.03);
      k.cbox(-0.9, 0, 2.35, 1.5, 0.86, 1.1, 0.12); k.cbox(-0.9, 0, 3.02, 0.9, 0.7, 0.4, 0.07); for (const y of [-1, 1]) k.cbox(-0.9, y * 0.22, 3.36, 0.14, 0.22, 0.36, 0.03);
      // carrying handle and folded bipod
      k.sweep([v3(12.6, 0, 2.0), v3(12.6, 0.3, 2.9), v3(12.7, 0.55, 3.35)], 0.15, 8); for (const y of [-0.62, 0.62]) { alongX(k, 0, y, 0.2, () => { k.cyl(0.18, 14.2, 22.6, 10, 0.03); }); k.cbox(14.1, y, 0.12, 0.5, 0.3, 0.66, 0.06); } k.cbox(22.8, 0, 0.45, 0.8, 1.5, 0.42, 0.08);
      guard(k, 1.0, 3.6, -0.1, -1.42, 0.52, 0.12); k.at(0.7, 0.9, 0.5, () => alongY(k, 0, 0, 0, () => k.cyl(0.22, -0.05, 0.1, 12, 0.02)));
    });
    k.with(P.poly([0.95, 1, 0.85]), () => { alongX(k, 0, 0.62, 3.45, () => k.cyl(0.34, 10.6, 14.8, fine ? 16 : 8, 0.1)); grip(k, { x: 0.45, z1: 0, z0: -3.8, lean: 1.2, depth: 1.62, width: 1.18, swell: 0.1, flare: 0.12, e: 2.7, fingers: 0.05 }, g.lod); if (fine) for (const y of [-1, 1]) for (let i = 0; i < 7; i++) k.cbox(11 + i * 0.98, y * 0.77, 0.95, 0.34, 0.06, 0.55, 0.02); });
    k.with(P.poly([1.25, 1.3, 1.05]), () => { side(k, rounded([[-2.3, 0.35, 0.2], [-4.2, -0.1, 0.8], [-10.6, -2.9, 0.5], [-12.6, -3.0, 0.4], [-12.8, 1.7, 0.4], [-2.3, 1.85, 0.2]], 5), 1.44, 0.34, fine ? [rounded([[-6.6, -0.2, 0.3], [-10.6, -1.8, 0.3], [-10.8, 0.4, 0.3], [-6.8, 0.6, 0.3]], 4)] : []); });
    k.with(P.poly([0.55, 0.55, 0.55]), () => buttPad(k, -12.7, -13.4, 1.75, -3.0, 0.74));
    k.with(P.gun(0.3), () => k.cbox(6.3, -0.87, 1.2, 2.8, 0.05, 0.9, 0.02));
    if (fine) { k.with(P.steel(0.55), () => { for (const [x, z] of [[-1.9, 0.6], [-1.9, 1.4], [9.6, 0.8], [9.6, 1.5], [4.0, 0.1]] as const) for (const y of [-1, 1] as const) alongY(k, x, y * 0.85, z, () => k.ball(0, 0, 0, 0.14, 0.14, 0.06, 10, 6)); }); }
  });
  // feed cover hinged at the front
  g.part('cover', (k) => { k.with(P.coat(coat), () => { side(k, rounded([[1.4, 1.98, 0.05], [9.9, 1.98, 0.05], [9.9, 2.5, 0.2], [8.8, 2.86, 0.3], [2.2, 2.86, 0.3], [1.4, 2.5, 0.2]], 4), 1.76, 0.16); if (fine) for (let i = 0; i < 4; i++) k.cbox(3.2 + i * 1.5, 0, 2.88, 0.5, 1.3, 0.08, 0.03); }); k.with(P.gun(0.85), () => { k.cbox(1.5, 0, 2.6, 0.36, 0.9, 0.3, 0.07); rail(k, 2.4, 8.6, 0, 3.12, 0, g.lod); }); }, [9.9, 0, 2.1]);
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.25, -0.08, 0.98)), [2.25, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => { k.cbox(5.6, -0.5, 1.2, 2.6, 0.7, 0.8, 0.08); alongMinusY(k, 6.4, -0.85, 0.85, () => { k.cyl(0.16, 0, 0.9, 10, 0.03); k.cyl(0.26, 0.6, 1.3, 12, 0.08); }); }));
  g.part('mag', (k) => { k.with(P.coat([0.2, 0.21, 0.17]), () => { side(k, rounded([[3.9, -5.6, 0.5], [9.2, -5.6, 0.5], [9.2, -0.75, 0.2], [3.9, -0.75, 0.2]], 5), 3.0, 0.22, [], 0.55); }); if (fine) { k.with(P.gun(0.8), () => { for (const x of [4.9, 6.55, 8.2]) k.cbox(x, 0.55, -3.2, 0.22, 3.08, 4.4, 0.05); k.sweep([v3(5.2, 0.55, -5.6), v3(5.2, 0.55, -6.1), v3(7.9, 0.55, -6.1), v3(7.9, 0.55, -5.6)], 0.1, 6); }); } }, [6.5, 0, -0.7]);
  g.part('belt', (k) => { for (let i = 0; i < 6; i++) { const a = i / 5, y = 1.05 + Math.sin(a * 1.5) * 0.75, z = 1.75 - a * 2.4; round(k, 5.0, y, z, 0.22, 2.6, 0.36, fine ? 8 : 5); k.with(P.gun(0.6), () => k.cbox(5.8, y, z, 0.5, 0.5, 0.46, 0.08)); } });
}
