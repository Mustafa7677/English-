/** Pistols, submachine guns and the dagger. Own designs. */
import { alongMinusY, alongX, alongY, grip, guard, magazine, oct, P, PartKit, pull, rail, round, rounded, side, skinAlong, smoothPath, trigger, turned, v3, type MeshKit, type P2, type Paint, type RGB } from './parts.ts';
import { WEAPON_MARKS } from './marks.ts';

interface PistolShape {
  /** Slide: length back and front, half width, bottom, top, chamfer. */
  x0: number; x1: number; w: number; zb: number; zt: number; ch: number;
  slide: Paint; frame: Paint; panel: Paint; lean: number; gripLen: number; depth: number; width: number; bore: number; r: number; barrelOut: number; serr: number; rail: boolean; hammer: boolean; magLen: number; ornate?: boolean;
}
export function pistol(g: PartKit, o: PistolShape): void {
  const s = g.seg, fine = !g.lod, zg = o.zb - 0.12;
  g.part('body', (k) => {
    // frame with dust cover, grip with panels, trigger guard
    k.with(o.frame, () => {
      side(k, rounded([[o.x0 + 0.25, o.zb + 0.05], [o.x0 - 0.1, o.zb - 0.15, 0.15], [o.x0 + 0.5, zg - 0.45, 0.4], [1.5, zg - 0.5, 0.3], [3.6, zg - 0.42, 0.2], [o.x1 - 0.5, zg - 0.36, 0.2], [o.x1 - 0.35, o.zb + 0.05]], 4), o.w * 1.72, 0.09);
      grip(k, { x: -0.15, z1: zg - 0.2, z0: zg - 0.2 - o.gripLen, lean: o.lean, depth: o.depth, width: o.width, swell: 0.05, flare: 0.1, e: 3.2 }, g.lod);
      // beavertail
      side(k, rounded([[o.x0 + 0.5, zg + 0.05], [o.x0 - 0.42, zg - 0.02, 0.1], [o.x0 - 0.3, zg - 0.22, 0.1], [o.x0 + 0.6, zg - 0.7, 0.4]], 3), o.w * 1.3, 0.1);
      guard(k, 0.95, 3.35, zg - 0.35, zg - 1.62, 0.44, 0.13, true);
      if (o.rail) rail(k, 3.7, o.x1 - 0.7, 0, zg - 0.72, 180, g.lod);
    });
    k.with(o.panel, () => {
      const ang = (Math.atan2(o.lean, o.gripLen) * 180) / Math.PI;
      for (const y of [-1, 1]) k.at(-0.15 - o.lean * 0.5, y * (o.width / 2 - 0.03), zg - 0.2 - o.gripLen * 0.5, () => k.rot('y', ang, () => { side(k, rounded([[-o.depth * 0.36, -o.gripLen * 0.4, 0.25], [o.depth * 0.34, -o.gripLen * 0.4, 0.25], [o.depth * 0.34, o.gripLen * 0.36, 0.25], [-o.depth * 0.3, o.gripLen * 0.36, 0.25]], 4), 0.14, 0.05); if (fine) { for (let i = 0; i < 9; i++) k.cbox(0, y * 0.075, -o.gripLen * 0.3 + i * o.gripLen * 0.07, o.depth * 0.6, 0.035, o.gripLen * 0.028, 0.01); } }));
    });
    // barrel visible through the port and at the muzzle
    k.with(P.steel(0.9), () => { turned(k, 0, o.bore, [[1.2, o.r], [o.x1 + o.barrelOut, o.r], [o.x1 + o.barrelOut + 0.05, o.r - 0.05]], s); k.with(P.gun(0.08), () => alongX(k, o.x1 + o.barrelOut + 0.05, 0, o.bore, () => k.cyl(o.r * 0.6, -0.05, 0.012, 14))); k.cbox(1.9, 0, o.bore + o.r * 0.55, 1.5, o.r * 1.7, o.r * 1.1, 0.05); });
    if (fine) k.with(P.steel(0.55), () => { for (const y of [-1, 1] as const) { alongY(k, 1.3, y * o.w * 0.86, zg - 0.18, () => k.cyl(0.1, -0.03, 0.03, 10, 0.01)); alongY(k, 0.1, y * o.w * 0.86, zg - 0.2, () => k.cyl(0.08, -0.03, 0.03, 10, 0.01)); } });
    if (fine) k.with(P.gun(), () => { side(k, rounded([[1.2, zg - 0.05, 0.05], [2.7, zg - 0.05, 0.05], [2.5, zg + 0.12, 0.05], [1.2, zg + 0.14, 0.05]], 2), 0.1, 0.03, [], o.w * 0.9); alongY(k, 0.75, o.w * 0.86, zg - 0.75, () => k.cyl(0.13, -0.02, 0.1, 12, 0.02)); });
  });
  g.part('slide', (k) => {
    k.with(o.slide, () => {
      // the left half is one piece, the right half leaves the ejection port open
      const w = o.w, c = o.ch, i = 0.04, L: P2[] = [[-i, o.zb], [w, o.zb], [w, o.zt - c], [w - c, o.zt], [-i, o.zt]], R: P2[] = L.map(([y, z]) => [-y, z] as P2).reverse();
      pull(k, L, o.x0, o.x1, 0.05); pull(k, R, o.x0, 1.05, 0.045); pull(k, R, 2.75, o.x1, 0.05); k.cbox(1.9, -w / 2, o.zb + 0.13, 1.8, w * 0.98, 0.26, 0.03);
    });
    if (fine) { k.with(P.gun(0.4), () => { for (let i = 0; i < o.serr; i++) for (const y of [-1, 1]) k.at(o.x0 + 0.32 + i * 0.2, y * (o.w + 0.004), (o.zb + o.zt) / 2 - 0.02, () => k.rot('y', 14, () => k.cbox(0, 0, 0, 0.075, 0.02, (o.zt - o.zb) * 0.66, 0.006))); for (let i = 0; i < 5; i++) for (const y of [-1, 1]) k.at(o.x1 - 1.55 + i * 0.2, y * (o.w + 0.004), (o.zb + o.zt) / 2 - 0.02, () => k.rot('y', 14, () => k.cbox(0, 0, 0, 0.07, 0.02, (o.zt - o.zb) * 0.6, 0.006))); }); if (o.ornate) band(k, 3.1, o.x1 - 1.9, (o.zb + o.zt) / 2 - 0.05, o.w + 0.006); }
    // sights with pale dots
    k.with(P.gun(0.8), () => { for (const y of [-1, 1]) k.cbox(o.x0 + 0.42, y * 0.18, o.zt + 0.09, 0.3, 0.17, 0.2, 0.03); k.cbox(o.x0 + 0.42, 0, o.zt + 0.02, 0.36, 0.52, 0.1, 0.02); side(k, [[o.x1 - 0.62, o.zt - 0.02], [o.x1 - 0.26, o.zt - 0.02], [o.x1 - 0.34, o.zt + 0.2], [o.x1 - 0.5, o.zt + 0.2]], 0.13, 0.02); });
    k.with(P.glow([0.5, 0.9, 0.55]), () => { for (const y of [-0.18, 0.18]) k.cbox(o.x0 + 0.265, y, o.zt + 0.1, 0.012, 0.06, 0.06, 0.002); k.cbox(o.x1 - 0.51, 0, o.zt + 0.12, 0.012, 0.06, 0.06, 0.002); });
    k.with(P.gun(0.85), () => { k.cbox(2.95, -o.w - 0.01, o.zt - 0.42, 0.8, 0.05, 0.16, 0.02); });
  });
  if (o.hammer) g.part('hammer', (k) => k.with(P.gun(0.9), () => side(k, rounded([[o.x0 - 0.02, o.zb - 0.1, 0.05], [o.x0 + 0.24, o.zb - 0.1, 0.05], [o.x0 + 0.18, o.zb + 0.5, 0.08], [o.x0 - 0.34, o.zb + 0.72, 0.1], [o.x0 - 0.42, o.zb + 0.5, 0.08], [o.x0 - 0.06, o.zb + 0.36, 0.1]], 3), 0.24, 0.05)), [o.x0 + 0.1, 0, o.zb - 0.05]);
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.15, zg - 0.42, 0.82, 0.26)), [2.15, 0, zg - 0.3]);
  g.part('mag', (k) => { const a = Math.atan2(o.lean, o.gripLen); k.at(-0.12, 0, zg - 0.3, () => k.rot('y', (a * 180) / Math.PI, () => { k.with(P.gun(0.9), () => k.cbox(0, 0, -o.magLen / 2, o.depth * 0.62, o.width * 0.6, o.magLen, 0.08)); k.with(o.frame, () => k.cbox(0.02, 0, -o.magLen - 0.06, o.depth * 0.94, o.width * 0.86, 0.26, 0.08)); if (fine) round(k, -0.42, 0, 0.12, 0.18, 1.15, 0.4, 10); })); }, [-0.12, 0, zg - 0.3]);
}
/** Engraved running-horn band on both sides of a slide. */
function band(k: MeshKit, x0: number, x1: number, z: number, y: number): void {
  k.with(P.brass, () => { const n = Math.max(2, Math.round((x1 - x0) / 0.5)); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const c = x0 + ((i + 0.5) * (x1 - x0)) / n; for (const d of [-1, 1]) k.sweep(smoothPath([v3(c, s * y, z - 0.18 * d), v3(c + 0.13, s * y, z - 0.05 * d), v3(c + 0.12, s * y, z + 0.1 * d), v3(c + 0.02, s * y, z + 0.09 * d), v3(c + 0.05, s * y, z + 0.02 * d)], 3), 0.018, 5); } });
}
/** TORGAI-9: service pistol of the Qalqan. */
export const torgai = (g: PartKit): void => pistol(g, { x0: -1.75, x1: 5.1, w: 0.5, zb: 0.92, zt: 1.98, ch: 0.16, slide: P.coat([0.13, 0.145, 0.16]), frame: P.poly([1.4, 1.75, 1.85]), panel: P.poly([0.85, 0.95, 1]), lean: 1.1, gripLen: 3.5, depth: 1.62, width: 1.16, bore: 1.5, r: 0.29, barrelOut: 0.06, serr: 6, rail: true, hammer: false, magLen: 3.75 });
/** TULKI: slim pistol of the Böri with an exposed hammer and walnut panels. */
export const tulki = (g: PartKit): void => pistol(g, { x0: -1.65, x1: 5.4, w: 0.46, zb: 0.9, zt: 1.86, ch: 0.26, slide: P.gun(1.15), frame: P.gun(0.9), panel: P.wood([0.8, 0.75, 0.75]), lean: 0.95, gripLen: 3.45, depth: 1.5, width: 1.06, bore: 1.44, r: 0.27, barrelOut: 0.12, serr: 7, rail: false, hammer: true, magLen: 3.65 });
/** SUSAR: compact pistol with an extended compensated barrel. */
export function susar(g: PartKit): void {
  pistol(g, { x0: -1.6, x1: 4.7, w: 0.49, zb: 0.9, zt: 1.92, ch: 0.2, slide: P.coat([0.5, 0.36, 0.2]), frame: P.poly([0.95, 0.95, 0.98]), panel: P.leather([0.42, 0.3, 0.22]), lean: 1.0, gripLen: 3.3, depth: 1.56, width: 1.12, bore: 1.46, r: 0.28, barrelOut: 0.1, serr: 6, rail: true, hammer: false, magLen: 4.3 });
  g.part('body', (k) => { k.with(P.gun(), () => { pull(k, oct(0.46, 0.46, 0.16, 1.46), 4.82, 6.5, 0.06); for (let i = 0; i < 3; i++) k.with(P.gun(0.12), () => k.cbox(5.2 + i * 0.44, 0, 1.92, 0.2, 0.5, 0.04, 0.01)); k.with(P.gun(0.08), () => alongX(k, 6.5, 0, 1.46, () => k.cyl(0.18, -0.05, 0.012, 14))); }); });
}
/** AIBALTA .50: huge hand cannon with a ribbed barrel and engraved slide. */
export const aibalta = (g: PartKit): void => pistol(g, { x0: -2.0, x1: 6.9, w: 0.62, zb: 1.0, zt: 2.4, ch: 0.34, slide: P.steel(1.05), frame: P.steel(0.75), panel: P.wood([0.55, 0.5, 0.5]), lean: 0.95, gripLen: 3.75, depth: 1.85, width: 1.26, bore: 1.75, r: 0.38, barrelOut: 0.1, serr: 7, rail: false, hammer: true, magLen: 3.95, ornate: true });

/** SARYSHAIAN: compact 9 mm submachine gun, curved magazine in front, folding stock. */
export function saryshaian(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.14, 0.14, 0.145], furn: RGB = [1.75, 1.5, 0.85];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => {
      pull(k, rounded([[-0.56, 0.9, 0.2], [0.56, 0.9, 0.2], [0.62, 1.7, 0.3], [0.34, 2.15, 0.2], [-0.34, 2.15, 0.2], [-0.62, 1.7, 0.3]], 4), -2.2, 9.4, 0.07);
      side(k, rounded([[-1.9, 1.0], [-1.7, 0.1, 0.3], [3.0, -0.15, 0.2], [3.9, 0.0, 0.2], [4.1, -0.9, 0.12], [5.9, -0.9, 0.12], [6.1, 0.35, 0.3], [6.3, 1.0]], 4), 1.06, 0.1);
      alongX(k, 0, 0.42, 2.0, () => k.cyl(0.3, 6.4, 11.4, s, 0.05));
    });
    k.with(P.gun(0.4), () => k.cbox(4.2, -0.6, 1.5, 2.1, 0.06, 0.6, 0.02)); k.with(P.gun(0.85), () => rail(k, -1.4, 6.2, 0, 2.48, 0, g.lod));
    k.with(P.gun(), () => { turned(k, 0, 1.38, [[9.2, 0.4], [11.6, 0.4], [11.7, 0.33], [13.4, 0.33], [13.4, 0.37], [13.6, 0.4], [14.2, 0.4], [14.3, 0.35]], s); k.with(P.gun(0.08), () => alongX(k, 14.3, 0, 1.38, () => k.cyl(0.18, -0.05, 0.012, 14))); alongX(k, 11.3, 0, 2.72, () => k.tube(0.52, 0.42, -0.2, 0.2, fine ? 20 : 10, 0.03)); k.cbox(11.3, 0, 2.05, 0.4, 0.4, 0.5, 0.05); k.cbox(11.3, 0, 2.62, 0.09, 0.08, 0.5, 0.01); alongX(k, -1.3, 0, 2.84, () => k.tube(0.34, 0.14, -0.1, 0.12, fine ? 18 : 8, 0.03)); k.cbox(-1.3, 0, 2.52, 0.36, 0.5, 0.2, 0.03); guard(k, 0.95, 3.4, -0.05, -1.25, 0.46, 0.11); });
    k.with(P.poly(furn), () => {
      skinAlong(k, [[6.2, 1.2, 0.3, 0.56], [6.5, 1.36, 0.02, 0.74], [7.4, 1.4, -0.12, 0.8], [9.6, 1.38, -0.1, 0.78], [10.4, 1.34, 0.1, 0.7], [10.7, 1.2, 0.4, 0.5]], fine ? 26 : 12); if (fine) for (const y of [-1, 1]) for (let i = 0; i < 6; i++) k.with(P.poly([1.1, 0.95, 0.55]), () => k.cbox(7.2 + i * 0.5, y * 0.79, 0.62, 0.18, 0.05, 0.8, 0.02));
      grip(k, { x: 0.35, z1: 0.02, z0: -3.5, lean: 1.05, depth: 1.52, width: 1.08, swell: 0.07, flare: 0.1, e: 2.9, fingers: 0.05 }, g.lod);
    });
    k.with(P.gun(0.9), () => { k.cbox(-2.4, 0, 1.2, 0.5, 1.0, 1.4, 0.12); for (const y of [-0.36, 0.36]) k.sweep(smoothPath([v3(-2.5, y, 1.6), v3(-6, y, 1.5), v3(-8.6, y, 1.35), v3(-9.0, y, 1.0), v3(-9.0, y, -1.5)], fine ? 4 : 1), 0.15, fine ? 8 : 5); side(k, rounded([[-8.8, 1.5, 0.2], [-9.4, 1.3, 0.2], [-9.4, -1.7, 0.3], [-8.8, -1.8, 0.2]], 3), 1.1, 0.16); });
    if (fine) { k.with(P.steel(0.5), () => { for (const [x, z] of [[-1.3, 0.55], [2.9, 0.3], [6.0, 1.2]] as const) for (const y of [-1, 1] as const) alongY(k, x, y * 0.54, z, () => k.cyl(0.13, -0.04, 0.05, 12, 0.02)); }); WEAPON_MARKS.wolf(k, 1.6, 0.56, 0.55, 0.42); }
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.1, -0.02, 0.9)), [2.1, 0, 0.1]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => alongX(k, 3.2, -0.16, 1.5, () => k.cyl(0.38, 0, 2.1, s, 0.04))));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.at(10.6, 0.7, 2.0, () => { k.rot('x', -28, () => k.cbox(0, 0.42, 0, 0.36, 1.1, 0.26, 0.09)); }); }));
  g.part('mag', (k) => { k.with(P.gun(0.85), () => magazine(k, { x: 5.0, z: 0.1, depth: 1.5, width: 0.78, len: 7.0, bend: 17, tilt: 6, ribs: 2, plate: 0.18 }, g.lod)); if (fine) round(k, 4.5, 0, 0.36, 0.18, 1.15, 0.4); }, [5.0, 0, 0.1]);
}
/** ARA-45: boxy machine pistol, magazine through the grip, stub barrel with a strap grip. */
export function ara(g: PartKit): void {
  const s = g.seg, fine = !g.lod, coat: RGB = [0.18, 0.2, 0.2];
  g.part('body', (k) => {
    k.with(P.coat(coat), () => { side(k, rounded([[-3.0, 0.3, 0.2], [6.8, 0.2, 0.2], [7.0, 0.6, 0.2], [7.0, 2.3, 0.2], [-2.9, 2.35, 0.2]], 4), 1.42, 0.16); side(k, rounded([[4.2, 0.3], [6.8, 0.3], [6.5, -0.5, 0.3], [4.8, -0.5, 0.3]], 4), 1.0, 0.14); if (fine) for (const y of [-1, 1]) for (let i = 0; i < 3; i++) side(k, rounded([[-2.5, 0.62 + i * 0.5, 0.1], [2.0, 0.6 + i * 0.5, 0.1], [2.0, 0.84 + i * 0.5, 0.1], [-2.5, 0.86 + i * 0.5, 0.1]], 3), 0.06, 0.025, [], y * 0.72); });
    k.with(P.gun(0.4), () => k.cbox(3.4, -0.72, 1.55, 2.0, 0.05, 0.75, 0.02));
    k.with(P.gun(), () => { turned(k, 0, 1.42, [[6.9, 0.5], [7.5, 0.5], [7.6, 0.42], [9.8, 0.42], [9.9, 0.37]], s); if (fine) for (let i = 0; i < 5; i++) turned(k, 0, 1.42, [[7.9 + i * 0.34, 0.43], [7.94 + i * 0.34, 0.47], [8.08 + i * 0.34, 0.47], [8.12 + i * 0.34, 0.43]], s); k.with(P.gun(0.08), () => alongX(k, 9.9, 0, 1.42, () => k.cyl(0.24, -0.05, 0.012, 14))); guard(k, 0.95, 3.4, 0.2, -1.15, 0.5, 0.12, true); side(k, [[6.0, 2.3], [6.6, 2.3], [6.45, 2.85], [6.2, 2.85]], 0.16, 0.03); k.cbox(-2.2, 0, 2.5, 0.4, 0.8, 0.3, 0.05); for (const y of [-1, 1]) k.cbox(-2.2, y * 0.22, 2.76, 0.2, 0.2, 0.26, 0.03); });
    k.with(P.poly([1.0, 1.15, 1.15]), () => { grip(k, { x: 0.05, z1: 0.3, z0: -3.7, lean: 0.5, depth: 1.86, width: 1.3, swell: 0.05, flare: 0.08, e: 3.6 }, g.lod); });
    // folding wire stock kept short
    k.with(P.steel(0.55), () => { for (const y of [-0.5, 0.5]) k.sweep(smoothPath([v3(-2.9, y, 1.9), v3(-6.4, y, 1.9), v3(-7.2, y, 1.7), v3(-7.4, y, 1.0), v3(-7.4, y, -0.8)], fine ? 4 : 1), 0.12, fine ? 8 : 5); k.sweep([v3(-7.4, -0.5, -0.8), v3(-7.4, 0.5, -0.8)], 0.12, 8); k.sweep([v3(-7.4, -0.5, 1.0), v3(-7.4, 0.5, 1.0)], 0.12, 8); });
    k.with(P.nylon([0.28, 0.25, 0.2]), () => k.sweep(smoothPath([v3(6.0, 0, -0.45), v3(6.3, 0, -1.7), v3(5.6, 0, -2.4), v3(4.9, 0, -1.6), v3(5.0, 0, -0.45)], fine ? 5 : 2), 0.22, 8));
    if (fine) WEAPON_MARKS.shield(k, 5.4, 0.72, 1.1, 0.4);
  });
  g.part('trigger', (k) => k.with(P.gun(0.8), () => trigger(k, 2.1, 0.22, 0.9)), [2.1, 0, 0.3]);
  g.part('bolt', (k) => k.with(P.steel(0.85), () => k.cbox(3.3, -0.4, 1.55, 1.9, 0.6, 0.68, 0.06)));
  g.part('handle', (k) => k.with(P.gun(0.95), () => { k.at(2.4, 0, 2.35, () => k.cyl(0.3, -0.05, 0.42, 14, 0.08)); }));
  g.part('mag', (k) => k.at(-0.05, 0, 0.2, () => k.rot('y', 7, () => { k.with(P.gun(0.85), () => { k.cbox(0, 0, -3.4, 1.2, 0.86, 6.8, 0.08); if (fine) for (const y of [-1, 1]) k.cbox(0, y * 0.43, -4.4, 0.36, 0.05, 3.6, 0.02); }); k.with(P.poly([0.8, 0.8, 0.8]), () => k.cbox(0, 0, -6.9, 1.5, 1.06, 0.3, 0.09)); if (fine) round(k, -0.5, 0, 0.1, 0.23, 1.25, 0.42); })), [-0.05, 0, 0.2]);
}
void alongMinusY;

/** QANJAR: curved steppe dagger with a horn handle. The blade points along +X. */
export function qanjar(g: PartKit): void {
  const fine = !g.lod, N = fine ? 26 : 9, c = (t: number): [number, number] => [1.6 + t * 8.2, 0.42 + Math.sin(t * Math.PI * 0.95) * -0.55 + t * t * 1.55];
  g.part('body', (k) => {
    // blade: diamond section with a fuller, sharpened lower edge
    k.with(P.steel(1.05), () => {
      const up: V[] = [], lo: V[] = [], mid: V[] = [];
      for (let i = 0; i <= N; i++) { const t = i / N, [x, z] = c(t), h = (0.62 + 0.16 * Math.sin(t * Math.PI)) * Math.min(1, (1 - t) * 3.2) ** 0.75; up.push([x, z + h * 0.92]); lo.push([x + 0.05 * t, z - h]); mid.push([x, z + h * 0.18]); }
      const th = (i: number): number => 0.115 * Math.min(1, ((N - i) / N) * 2.6 + 0.05), q = (p: V, y: number) => v3(p[0], y, p[1]);
      for (let i = 0; i < N; i++) for (const s of [1, -1]) {
        const A = q(up[i]!, s * 0.045), B = q(up[i + 1]!, s * 0.045), C = q(mid[i + 1]!, s * th(i + 1)), D = q(mid[i]!, s * th(i)), E = q(lo[i + 1]!, 0), F = q(lo[i]!, 0);
        if (s > 0) { k.poly([D, A, B, C]); k.poly([F, D, C, E], undefined, 0.5); } else { k.poly([D, C, B, A]); k.poly([F, E, C, D], undefined, 0.5); }
      }
      for (let i = 0; i < N; i++) k.poly([q(up[i]!, -0.045), q(up[i + 1]!, -0.045), q(up[i + 1]!, 0.045), q(up[i]!, 0.045)], undefined, 0.7);
    });
    k.with(P.gun(0.9), () => { if (fine) for (const s of [-1, 1]) { const p: ReturnType<typeof v3>[] = []; for (let i = 1; i < 17; i++) { const t = i / N, [x, z] = c(t); p.push(v3(x, s * 0.1, z + 0.32)); } k.sweep(p, 0.035, 5); } });
    // guard, handle, pommel
    k.with(P.brass, () => { side(k, rounded([[1.35, -0.75, 0.2], [1.85, -0.85, 0.2], [1.8, 1.45, 0.2], [1.35, 1.3, 0.2]], 4), 0.62, 0.14); k.ball(1.6, 0, -0.95, 0.26, 0.26, 0.26, 12, 8); k.ball(1.6, 0, 1.5, 0.26, 0.26, 0.26, 12, 8); });
    k.with({ mat: 'plastic', tint: [1.75, 1.42, 1.02] }, () => skinAlong(k, [[1.4, 0.85, -0.2, 0.36, 2.4], [0.8, 0.88, -0.22, 0.4, 2.4], [-0.6, 0.98, -0.12, 0.46, 2.3], [-2.0, 0.9, -0.24, 0.42, 2.3], [-3.0, 0.8, -0.52, 0.42, 2.3], [-3.7, 0.72, -0.95, 0.46, 2.3]], fine ? 22 : 9));
    k.with(P.brass, () => { skinAlong(k, [[-3.6, 0.82, -1.02, 0.5], [-3.9, 0.8, -1.16, 0.54], [-4.1, 0.55, -1.0, 0.36]], fine ? 22 : 9); for (const x of [0.95, -1.35, -2.9]) skinAlong(k, [[x - 0.07, 0.98 - Math.abs(x) * 0.03, -0.28 - (x < -2 ? 0.28 : 0), 0.47], [x + 0.07, 0.98 - Math.abs(x) * 0.03, -0.28 - (x < -2 ? 0.24 : 0), 0.47]], fine ? 22 : 9); if (fine) for (const y of [-1, 1]) for (const x of [0.1, -0.55, -2.1]) alongY(k, x, y * 0.44, 0.38, () => k.ball(0, 0, 0, 0.1, 0.1, 0.06, 10, 6)); });
    if (fine) k.with(P.leather([0.4, 0.14, 0.1]), () => { k.sweep(smoothPath([v3(-3.9, 0, -0.9), v3(-4.5, 0.2, -1.7), v3(-4.2, 0.35, -2.8), v3(-4.6, 0.25, -3.7)], 5), (t) => 0.06 + 0.14 * t * t, 7); });
  });
}
type V = [number, number];
