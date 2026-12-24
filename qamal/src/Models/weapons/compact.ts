/** Submachine guns with the marks of small animals, two more pistols and the stun gun. Own designs. */
import { alongX, alongY, buttPad, grip, guard, magazine, P, PartKit, pin, pull, rail, round, rounded, side, skinDown, smoothPath, trigger, turned, v3, type RGB } from './parts.ts';
import { WEAPON_MARKS } from './marks.ts';
import { pistol } from './sidearms.ts';

/** QARLYGASH-9: light submachine gun of the Qalqan, drawn like a swallow: dark back, pale belly, a red throat to hold it by and a forked tail for the shoulder. */
export function qarlygash(g: PartKit): void {
  const s = g.seg, fine = !g.lod, back: RGB = [0.1, 0.135, 0.2], belly: RGB = [0.5, 0.47, 0.41];
  g.part('body', (k) => {
    // the back is one sweep from the tail to the beak
    k.with(P.coat(back), () => side(k, rounded([[-3, 0.95, 0.15], [-3.3, 1.7, 0.3], [-2.4, 2.25, 0.4], [4.9, 2.25, 1.2], [8.2, 1.76, 0.5], [8.5, 1.2, 0.2], [8.2, 0.92, 0.15]], 5), 1.18, 0.22));
    k.with(P.paint(belly), () => { side(k, rounded([[-2.7, 1.05, 0.1], [-2.5, 0.4, 0.3], [-1, 0.02, 0.5], [3.7, -0.1, 0.3], [4.6, 0.3, 0.6], [7.9, 0.62, 0.4], [8.1, 1.05, 0.1]], 5), 1.08, 0.18); guard(k, 0.95, 3.65, 0, -1.3, 0.5, 0.15); });
    k.with(P.gun(0.4), () => k.cbox(3.1, -0.585, 1.56, 1.9, 0.05, 0.52, 0.02)); k.with(P.gun(0.85), () => rail(k, -1.7, 4.9, 0, 2.56, 0, g.lod));
    k.with(P.gun(), () => {
      turned(k, 0, 1.35, [[8.1, 0.46], [8.7, 0.46], [8.8, 0.34], [9.9, 0.34], [10, 0.42], [11, 0.42], [11.1, 0.36]], s); if (fine) for (let i = 0; i < 3; i++) k.with(P.gun(0.15), () => k.cbox(10.22 + i * 0.28, 0, 1.74, 0.13, 0.4, 0.06, 0.01)); k.with(P.gun(0.08), () => alongX(k, 11.1, 0, 1.35, () => k.cyl(0.18, -0.05, 0.012, 14)));
      // an opening to look through and a post between two wings
      k.cbox(-1.1, 0, 2.68, 0.42, 0.52, 0.22, 0.04); alongX(k, -1.1, 0, 3, () => k.tube(0.34, 0.14, -0.08, 0.1, fine ? 18 : 8, 0.03)); k.cbox(4.5, 0, 2.66, 0.62, 0.56, 0.2, 0.04); k.cbox(4.5, 0, 2.9, 0.09, 0.08, 0.46, 0.012); for (const y of [-1, 1]) side(k, [[4.22, 2.7], [4.78, 2.7], [4.62, 3.14], [4.42, 3.14]], 0.08, 0.02, [], y * 0.23);
    });
    k.with(P.poly([1.05, 1.25, 1.5]), () => grip(k, { x: 0.15, z1: 0.15, z0: -3.6, lean: 0.62, depth: 1.72, width: 1.2, swell: 0.06, flare: 0.1, e: 3.2 }, g.lod));
    // throat
    k.with(P.paint([0.3, 0.036, 0.02]), () => { skinDown(k, [[7.4, 5.45, 0.62, 0.42, 3], [7.3, 5.62, -0.3, 0.46, 3], [7.5, 5.92, -1.3, 0.48, 3], [7.74, 6.16, -2.2, 0.46, 3], [7.5, 6.34, -2.5, 0.33, 3]], fine ? 20 : 9); }); if (fine) k.with(P.paint([0.17, 0.024, 0.014]), () => { for (const y of [-1, 1]) for (let i = 0; i < 5; i++) k.cbox(6.5 + i * 0.07, y * 0.47, -0.4 - i * 0.4, 0.9, 0.05, 0.14, 0.02); });
    // tail
    k.with(P.gun(0.9), () => { k.cbox(-3.35, 0, 1.45, 0.5, 0.96, 1.16, 0.1); pin(k, -3.35, 1.45, 0.17, 0.54); });
    k.with(P.coat(back), () => { side(k, rounded([[-3.4, 2, 0.1], [-9.6, 2.5, 0.15], [-9.6, 2.06, 0.1], [-3.4, 1.4, 0.1]], 3), 0.52, 0.12); side(k, rounded([[-3.4, 1.55, 0.1], [-9.5, -1.3, 0.1], [-9.4, -1.85, 0.1], [-3.4, 0.85, 0.1]], 3), 0.52, 0.12); });
    k.with(P.poly([0.6, 0.6, 0.62]), () => side(k, rounded([[-9.4, 2.62, 0.1], [-9.95, 2.5, 0.25], [-9.75, 0.4, 2], [-10.05, -1.85, 0.25], [-9.25, -2.02, 0.15]], 4), 1.02, 0.15));
    if (fine) { k.with(P.steel(0.5), () => { for (const [x, z] of [[-1.7, 0.7], [2.8, 0.35], [7.4, 0.85]] as const) for (const y of [-1, 1] as const) alongY(k, x, y * 0.53, z, () => k.cyl(0.12, -0.04, 0.05, 12, 0.02)); }); k.with(P.gun(), () => { alongY(k, 0.7, 0.54, 0.62, () => k.cyl(0.17, -0.02, 0.12, 12, 0.02)); k.at(0.7, 0.64, 0.62, () => k.rot('y', 20, () => k.cbox(0.34, 0, 0, 0.76, 0.08, 0.17, 0.03))); }); WEAPON_MARKS.shield(k, 6, 0.59, 1.45, 0.36); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.15, -0.04, 0.92)), [2.15, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => alongX(k, 2.2, -0.16, 1.54, () => k.cyl(0.38, 0, 2, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.cbox(5.7, 0.56, 1.82, 0.7, 0.2, 0.28, 0.05); k.at(5.7, 0.62, 1.84, () => k.rot('x', -14, () => k.cbox(0, 0.42, 0, 0.34, 0.86, 0.24, 0.08))); }));
  g.part('mag', (k) => k.at(-0.02, 0, 0.2, () => k.rot('y', 9.4, () => { k.with(P.poly([0.9, 1.05, 1.2]), () => { k.cbox(0, 0, -3.6, 1.22, 0.84, 7.2, 0.1); if (fine) for (const y of [-1, 1]) k.cbox(0, y * 0.42, -4.9, 0.34, 0.06, 3.4, 0.02); }); k.with(P.paint(belly), () => k.cbox(0.02, 0, -7.26, 1.52, 1.06, 0.3, 0.1)); if (fine) round(k, -0.5, 0, 0.1, 0.18, 1.15, 0.4); })), [-0.02, 0, 0.2]);
}

/** BORSYQ-45: sturdy submachine gun for heavy bullets. A pale stripe runs from its nose to its shoulder as on the face of a badger, and three claws have marked the well. */
export function borsyq(g: PartKit): void {
  const s = g.seg, fine = !g.lod, fur: RGB = [1.55, 1.52, 1.5], dark: RGB = [0.85, 0.85, 0.88];
  g.part('body', (k) => {
    k.with(P.poly(fur), () => side(k, rounded([[-2.4, 0.4, 0.3], [-2.4, 2, 0.25], [9.8, 2.1, 0.3], [10.6, 1.72, 0.3], [10.6, 0.5, 0.4], [7.6, 0.12, 0.5], [7, -1, 0.2], [3.8, -1, 0.2], [3.6, -0.15, 0.2], [-1.2, -0.1, 0.5]], 5), 1.42, 0.2));
    k.with(P.paint([0.52, 0.5, 0.45]), () => { for (const y of [-1, 1]) side(k, rounded([[-2.2, 0.98, 0.08], [10.4, 0.9, 0.15], [10.4, 1.32, 0.15], [-2.2, 1.16, 0.08]], 3), 0.05, 0.02, [], y * 0.708); });
    k.with(P.gun(0.4), () => k.cbox(4.9, -0.7, 1.68, 2.3, 0.05, 0.5, 0.02)); k.with(P.gun(0.85), () => rail(k, -1.6, 9.4, 0, 2.44, 0, g.lod));
    k.with(P.gun(), () => {
      turned(k, 0, 1.4, [[10.5, 0.6], [11.6, 0.6], [11.7, 0.5], [14.2, 0.5], [14.3, 0.56], [15.1, 0.56], [15.2, 0.48]], s); if (fine) for (let i = 0; i < 4; i++) for (const a of [40, -40, 140, -140]) k.at(12.1 + i * 0.52, 0, 1.4, () => k.rot('x', a, () => k.with(P.gun(0.15), () => k.cbox(0, 0, 0.49, 0.26, 0.24, 0.05, 0.01))));
      k.with(P.gun(0.08), () => alongX(k, 15.2, 0, 1.4, () => k.cyl(0.26, -0.05, 0.012, 14)));
      k.cbox(-0.9, 0, 2.6, 0.74, 0.7, 0.28, 0.05); for (const y of [-1, 1]) k.cbox(-0.9, y * 0.22, 2.88, 0.2, 0.2, 0.32, 0.03); k.cbox(8.7, 0, 2.6, 0.7, 0.62, 0.26, 0.05); k.cbox(8.7, 0, 2.88, 0.1, 0.09, 0.4, 0.012); for (const y of [-1, 1]) side(k, [[8.4, 2.66], [9, 2.66], [8.85, 3.12], [8.55, 3.12]], 0.09, 0.025, [], y * 0.26);
    });
    k.with(P.poly(dark), () => {
      grip(k, { x: 0.35, z1: 0.02, z0: -3.7, lean: 1.1, depth: 1.58, width: 1.18, swell: 0.08, flare: 0.12, e: 2.9, fingers: 0.05 }, g.lod); guard(k, 0.95, 3.7, -0.08, -1.38, 0.52, 0.14, true);
      side(k, rounded([[-2.3, 1.9, 0.2], [-10, 2, 0.3], [-10.3, -2.5, 0.3], [-9, -2.6, 0.3], [-6, -0.5, 1], [-2.3, 0.5, 0.3]], 5), 1.18, 0.24, fine ? [rounded([[-4, 1.2, 0.2], [-9, 1.2, 0.3], [-9, -1.3, 0.4], [-6.6, 0.1, 0.6]], 4)] : []);
      if (fine) for (const y of [-1, 1]) for (let i = 0; i < 7; i++) k.cbox(8 + i * 0.36, y * 0.71, 0.56, 0.16, 0.07, 0.42, 0.02);
    });
    k.with(P.poly([0.55, 0.55, 0.55]), () => buttPad(k, -10.15, -10.75, 2.06, -2.52, 0.6)); k.with(P.steel(0.55), () => { pin(k, -2.35, 1.5, 0.2, 0.74); if (fine) for (const [x, z] of [[-1.4, 0.35], [3.3, 0.3], [7.9, 0.45]] as const) for (const y of [-1, 1] as const) alongY(k, x, y * 0.7, z, () => k.cyl(0.14, -0.04, 0.05, 12, 0.02)); });
    // claws
    if (fine) k.with(P.gun(0.22), () => { for (const y of [-1, 1]) for (let i = 0; i < 3; i++) k.at(4.66 + i * 0.76, y * 0.706, -0.4, () => k.rot('y', 20, () => side(k, rounded([[-0.03, -0.52, 0.02], [0.03, -0.52, 0.02], [0.13, 0.46, 0.05], [-0.13, 0.46, 0.05]], 2), 0.03, 0.01))); });
    if (fine) k.with(P.gun(), () => { alongY(k, 0.7, 0.71, 0.5, () => k.cyl(0.19, -0.02, 0.12, 12, 0.02)); k.at(0.7, 0.82, 0.5, () => k.rot('y', 24, () => k.cbox(0.36, 0, 0, 0.8, 0.08, 0.18, 0.03))); });
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.15, -0.06, 0.96)), [2.15, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => alongX(k, 3.9, -0.24, 1.66, () => k.cyl(0.42, 0, 2.2, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.cbox(8, 0.72, 1.76, 0.8, 0.2, 0.28, 0.05); k.cbox(8.1, 1.12, 1.78, 0.36, 0.84, 0.26, 0.09); }));
  g.part('mag', (k) => { k.with(P.poly([1, 1, 1.05]), () => magazine(k, { x: 5.35, z: -0.2, depth: 1.94, width: 0.98, len: 7.3, bend: 0, tilt: 4, ribs: 2, plate: 0.18 }, g.lod)); if (fine) round(k, 4.6, 0, 0.06, 0.23, 1.25, 0.42); }, [5.3, 0, 0]);
}

/** SHEGIRTKE-50: fifty rounds lie in a long tube below the barrel, and the stock is folded like the hind leg of a grasshopper. */
export function shegirtke(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.15, 0.17, 0.12], green: RGB = [0.1, 0.16, 0.04];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => { side(k, rounded([[-2.2, 0.5, 0.3], [-2.3, 1.95, 0.3], [-1.2, 2.35, 0.4], [9, 2.35, 0.5], [9.8, 1.95, 0.3], [9.8, 1.3, 0.2], [4.3, 1.2, 0.2], [4.1, -0.32, 0.3], [3.4, -0.32, 0.2], [-0.9, -0.1, 0.5]], 5), 1.24, 0.2); });
    k.with(P.gun(0.4), () => k.cbox(3.8, -0.62, 1.72, 2, 0.05, 0.5, 0.02)); k.with(P.gun(0.85), () => rail(k, -1.2, 8.4, 0, 2.66, 0, g.lod));
    k.with(P.gun(), () => {
      turned(k, 0, 1.72, [[9.7, 0.44], [10.4, 0.44], [10.5, 0.33], [15.2, 0.33], [15.3, 0.42], [16.6, 0.42], [16.7, 0.36]], s); k.with(P.gun(0.08), () => alongX(k, 16.7, 0, 1.72, () => k.cyl(0.18, -0.05, 0.012, 14)));
      // the ring that carries the front end of the tube
      side(k, rounded([[14.35, 0.9, 0.12], [15.1, 0.9, 0.12], [15.1, 2.3, 0.2], [14.35, 2.3, 0.2]], 3), 0.66, 0.1); alongX(k, 14.7, 0, 0.3, () => k.tube(0.66, 0.5, -0.36, 0.36, s, 0.05)); side(k, [[14.4, 2.2], [15, 2.2], [14.86, 3.1], [14.54, 3.1]], 0.12, 0.03); alongX(k, 14.7, 0, 3.12, () => k.tube(0.3, 0.2, -0.12, 0.12, fine ? 16 : 8, 0.02));
      k.cbox(-0.4, 0, 2.86, 0.5, 0.56, 0.24, 0.04); alongX(k, -0.4, 0, 3.12, () => k.tube(0.3, 0.13, -0.08, 0.1, fine ? 16 : 8, 0.03)); guard(k, 0.95, 3.6, -0.22, -1.46, 0.48, 0.12);
    });
    k.with(P.paint(green), () => {
      // thigh, shin and foot
      side(k, rounded([[-2.15, 0.75, 0.2], [-2.15, 1.95, 0.2], [-6.5, 2.72, 0.5], [-7.5, 2.6, 0.35], [-7.35, 1.95, 0.3], [-4.6, 1.05, 0.7]], 5), 1.02, 0.28); side(k, rounded([[-6.75, 2.5, 0.2], [-7.5, 2.5, 0.2], [-10.35, -1.75, 0.2], [-9.65, -2.15, 0.2]], 4), 0.62, 0.17); side(k, rounded([[-7.2, 2.55, 0.1], [-10.3, 1.75, 0.1], [-10.3, 1.4, 0.1], [-7.2, 2.1, 0.1]], 3), 0.4, 0.1);
      side(k, rounded([[4.4, 1.25, 0.1], [9.7, 1.3, 0.1], [9.5, 0.78, 0.2], [4.6, 0.72, 0.2]], 3), 1.3, 0.12);
    });
    if (fine) k.with(P.poly([1.3, 1.9, 0.55]), () => { for (let i = 0; i < 6; i++) k.at(-7.62 - i * 0.47, 0, 2.05 - i * 0.71, () => k.rot('y', -56, () => k.cbox(0, 0, 0.06, 0.1, 0.2, 0.3, 0.03))); for (const y of [-1, 1]) for (let i = 0; i < 4; i++) k.at(-3 - i * 0.95, y * 0.52, 1.62 + i * 0.17, () => k.rot('y', 58, () => k.cbox(0, 0, 0, 0.1, 0.05, 0.8 - i * 0.08, 0.02))); });
    k.with(P.poly([0.6, 0.6, 0.6]), () => side(k, rounded([[-10.05, 1.95, 0.1], [-10.6, 1.85, 0.25], [-10.75, -2.1, 0.25], [-9.95, -2.3, 0.15]], 4), 1.02, 0.15));
    k.with(P.poly([0.85, 0.95, 0.75]), () => grip(k, { x: 0.3, z1: 0.02, z0: -3.6, lean: 1.15, depth: 1.54, width: 1.1, swell: 0.1, flare: 0.12, e: 2.7, fingers: 0.05 }, g.lod));
    if (fine) { k.with(P.steel(0.5), () => { for (const [x, z] of [[-1.5, 1.2], [3, 0.35], [8.8, 1.75]] as const) for (const y of [-1, 1] as const) alongY(k, x, y * 0.61, z, () => k.cyl(0.13, -0.04, 0.05, 12, 0.02)); }); k.with(P.gun(), () => { alongY(k, 0.7, 0.62, 0.6, () => k.cyl(0.18, -0.02, 0.12, 12, 0.02)); k.at(0.7, 0.72, 0.6, () => k.rot('y', 20, () => k.cbox(0.34, 0, 0, 0.76, 0.08, 0.17, 0.03))); }); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.15, -0.16, 0.92)), [2.15, 0, 0]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => alongX(k, 2.8, -0.2, 1.7, () => k.cyl(0.38, 0, 2, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.cbox(7.4, 0.62, 1.86, 0.8, 0.2, 0.28, 0.05); k.cbox(7.5, 1, 1.88, 0.36, 0.8, 0.26, 0.09); }));
  g.part('mag', (k) => {
    k.with(P.poly([1.25, 1.75, 0.6]), () => { turned(k, 0, 0.3, [[4.5, 0.52], [4.6, 0.7], [13.9, 0.7], [14, 0.58], [14.2, 0.58], [14.25, 0.44], [15.1, 0.44], [15.2, 0.34]], s); }); k.with(P.paint(green), () => { for (let i = 0; i < (fine ? 7 : 3); i++) turned(k, 0, 0.3, fine ? [[5.4 + i * 1.2, 0.71], [5.46 + i * 1.2, 0.76], [5.74 + i * 1.2, 0.76], [5.8 + i * 1.2, 0.71]] : [[5.6 + i * 3, 0.76], [6 + i * 3, 0.76]], s); });
    if (fine) round(k, 3.9, 0, 0.62, 0.18, 1.15, 0.4);
  }, [4.6, 0, 0.3]);
}

/** BODENE-40: small round pistol with the speckles of a quail. */
export function bodene(g: PartKit): void {
  pistol(g, { x0: -1.7, x1: 4.75, w: 0.53, zb: 0.94, zt: 2.04, ch: 0.3, slide: P.coat([0.4, 0.3, 0.19]), frame: P.poly([1.5, 1.25, 0.9]), panel: P.paint([0.24, 0.17, 0.1]), lean: 1, gripLen: 3.3, depth: 1.6, width: 1.2, bore: 1.5, r: 0.33, barrelOut: 0.05, serr: 5, rail: true, hammer: true, magLen: 3.5 });
  if (!g.lod) g.part('slide', (k) => k.with(P.paint([0.5, 0.41, 0.28]), () => { for (const y of [-1, 1]) for (const [x, z, r] of [[-0.35, 1.72, 0.09], [0.1, 1.3, 0.07], [0.45, 1.62, 0.1], [0.8, 1.2, 0.08], [3.05, 1.26, 0.09], [3.4, 1.62, 0.07], [3.75, 1.3, 0.1], [4.15, 1.58, 0.08], [4.4, 1.2, 0.07]] as const) alongY(k, x, y * 0.53, z, () => k.ball(0, 0, 0, r * 1.25, r * 0.8, 0.022, 8, 5)); }));
}

/** QARSAQ-9: long quick pistol of the Böri: magazine before the trigger, a barrel in a pierced jacket, and two pointed ears to aim between. */
export function qarsaq(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.17, 0.16, 0.15], fox: RGB = [0.3, 0.115, 0.035];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => { pull(k, rounded([[-0.5, 0.7, 0.1], [0.5, 0.7, 0.1], [0.56, 1.3, 0.2], [0.42, 1.94, 0.2], [-0.42, 1.94, 0.2], [-0.56, 1.3, 0.2]], 4), -2.4, 5.6, 0.07); turned(k, 0, 1.32, [[-2.95, 0.3], [-2.85, 0.42], [-2.35, 0.5]], s); });
    k.with(P.gun(0.4), () => k.cbox(2.3, -0.545, 1.5, 1.6, 0.05, 0.5, 0.02));
    k.with(P.gun(), () => {
      turned(k, 0, 1.35, [[5.4, 0.5], [5.6, 0.56], [9.7, 0.56], [9.8, 0.48]], s); for (let i = 0; i < 4; i++) for (const a of fine ? [0, 60, 120, 180, 240, 300] : [90, 270]) k.at(6.3 + i * 0.9, 0, 1.35, () => k.rot('x', a + (i % 2) * 30 * (fine ? 1 : 0), () => k.with(P.gun(0.1), () => k.cyl(0.17, 0.53, 0.566, fine ? 10 : 6))));
      turned(k, 0, 1.35, [[9.7, 0.3], [10.9, 0.3], [11, 0.25]], s); k.with(P.gun(0.08), () => alongX(k, 11, 0, 1.35, () => k.cyl(0.17, -0.05, 0.012, 14)));
      // ears behind, a tooth in front
      for (const y of [-1, 1]) side(k, rounded([[-2.05, 1.88], [-1.35, 1.88], [-1.62, 2.52, 0.04], [-1.86, 2.46, 0.04]], 2), 0.16, 0.04, [], y * 0.26); side(k, [[8.9, 1.85], [9.5, 1.85], [9.34, 2.44], [9.18, 2.44]], 0.13, 0.03); guard(k, 0.9, 3.4, -0.1, -1.32, 0.44, 0.12);
    });
    k.with(P.paint(fox), () => { side(k, rounded([[-2.1, 0.85, 0.1], [-2.2, 0.2, 0.3], [-0.8, -0.1, 0.3], [3.1, -0.15, 0.2], [3.3, -1.05, 0.2], [5.4, -1.05, 0.2], [5.5, 0.85, 0.1]], 4), 1.04, 0.13); });
    k.with(P.poly([2.1, 1.05, 0.5]), () => grip(k, { x: -0.05, z1: 0, z0: -3.55, lean: 1, depth: 1.56, width: 1.1, swell: 0.1, flare: 0.12, e: 2.6, fingers: 0.04 }, g.lod));
    if (fine) { k.with(P.paint([0.52, 0.45, 0.33]), () => { for (const y of [-1, 1]) side(k, rounded([[3.55, -0.9, 0.1], [5.15, -0.9, 0.1], [4.75, -0.35, 0.1], [3.9, -0.35, 0.1]], 3), 0.04, 0.015, [], y * 0.52); }); k.with(P.steel(0.5), () => { for (const [x, z] of [[-1.6, 0.45], [2.7, 0.25], [4.9, 0.45]] as const) for (const y of [-1, 1] as const) alongY(k, x, y * 0.51, z, () => k.cyl(0.12, -0.04, 0.05, 12, 0.02)); }); WEAPON_MARKS.wolf(k, 0.7, 0.53, 1.3, 0.4); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.1, -0.05, 0.9, 0.26)), [2.1, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => alongX(k, 1.5, -0.14, 1.48, () => k.cyl(0.36, 0, 1.7, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => alongY(k, 4.2, 0.5, 1.55, () => { k.cyl(0.14, 0, 0.5, 10, 0.02); k.cyl(0.24, 0.42, 0.86, fine ? 14 : 8, 0.07); })));
  g.part('mag', (k) => { k.with(P.gun(0.85), () => magazine(k, { x: 4.35, z: -0.4, depth: 1.36, width: 0.76, len: 5.8, bend: 0, tilt: 3, ribs: 2, plate: 0.16 }, g.lod)); if (fine) round(k, 3.85, 0, -0.18, 0.18, 1.1, 0.4); }, [4.3, 0, -0.3]);
}

/** JASYN: a spark between two horns. Copper is wound around a glazed core, and one charge is all it has. */
export function jasyn(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.17, 0.145, 0.12], glaze: RGB = [0.02, 0.23, 0.27];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => { side(k, rounded([[-1.75, 0.45, 0.35], [-2, 1.7, 0.5], [-0.9, 2.3, 0.6], [2.5, 2.2, 0.5], [3.4, 1.8, 0.3], [3.4, 0.7, 0.3], [1.6, 0.3, 0.4]], 6), 1.28, 0.32); });
    k.with(P.leather([0.42, 0.24, 0.17]), () => grip(k, { x: -0.15, z1: 0.62, z0: -3, lean: 1, depth: 1.6, width: 1.18, swell: 0.1, flare: 0.14, e: 2.6, fingers: 0.05 }, g.lod));
    k.with(P.paint(glaze), () => turned(k, 0, 1.3, [[3.3, 0.6], [3.45, 0.74], [3.7, 0.74], [3.85, 0.5], [5.5, 0.5], [5.62, 0.72], [5.86, 0.72], [6.05, 0.4]], s));
    k.with(P.copper, () => { for (let i = 0; i < (fine ? 8 : 3); i++) alongX(k, 3.98 + i * (fine ? 0.195 : 0.55), 0, 1.3, () => k.tube(0.62, 0.46, -0.07, fine ? 0.09 : 0.3, s, 0.04)); });
    // two horns that bend towards each other
    k.with(P.steel(1), () => { for (const y of [-1, 1]) k.sweep(smoothPath([v3(5.7, y * 0.3, 1.3), v3(6.4, y * 0.62, 1.34), v3(7, y * 0.6, 1.4), v3(7.4, y * 0.26, 1.46)], fine ? 5 : 2), (t) => 0.13 * (1 - 0.6 * t), fine ? 10 : 5); });
    k.with(P.glow([0.55, 1.3, 1.9]), () => { for (const y of [-1, 1]) k.ball(7.42, y * 0.23, 1.465, 0.07, 0.07, 0.07, 8, 6); for (let i = 0; i < 3; i++) k.cbox(-1.93 + i * 0.09, 0, 1.2 + i * 0.26, 0.05, 0.5, 0.15, 0.02); });
    k.with(P.gun(0.9), () => guard(k, 0.85, 3.2, 0.4, -0.95, 0.42, 0.13)); k.with(P.brass, () => { for (const y of [-1, 1]) { alongY(k, -0.7, y * 0.63, 1.35, () => k.tube(0.42, 0.33, -0.03, 0.04, fine ? 20 : 10, 0.015)); if (fine) for (const d of [-1, 1]) k.sweep(smoothPath([v3(1.3, y * 0.645, 1.3 - 0.42 * d), v3(1.55, y * 0.645, 1.3 - 0.1 * d), v3(1.52, y * 0.645, 1.3 + 0.24 * d), v3(1.28, y * 0.645, 1.3 + 0.2 * d), v3(1.36, y * 0.645, 1.3 + 0.03 * d)], 4), 0.035, 6); } });
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2, 0.36, 0.84, 0.26)), [2, 0, 0.45]);
}
