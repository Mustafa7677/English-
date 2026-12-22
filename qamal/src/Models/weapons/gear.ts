/** Throwables, the Resonator (round objective) and the field kit. Own designs. The origin lies in the palm; +Z is up. */
import { alongX, alongY, circle2, P, PartKit, rounded, side, smoothPath, v3, type MeshKit, type P2, type Paint, type RGB } from './parts.ts';

/** Fuse head with a spoon along the body and a pull ring; the ring and spoon are separate parts. */
function fuse(g: PartKit, z: number, r: number, body: number): void {
  const seg = g.lod ? 8 : 18;
  g.part('body', (k) => k.with(P.gun(1.1), () => { k.at(0, 0, z, () => { k.lathe([[0, 0], [r * 0.52, 0], [r * 0.52, 0.18], [r * 0.4, 0.24], [r * 0.4, 0.62], [r * 0.3, 0.7], [0, 0.72]], seg); k.cbox(0.1, 0, 0.5, 0.75, 0.42, 0.34, 0.06); }); }));
  g.part('spoon', (k) => k.with(P.steel(0.75), () => { const o: P2[] = rounded([[-0.1, z + 0.62], [0.42, z + 0.66, 0.1], [r * 0.9 + 0.12, z + 0.2, 0.3], [r + 0.16, z - body * 0.62, 0.1], [r + 0.08, z - body * 0.62], [r * 0.9 + 0.02, z + 0.16, 0.3], [0.4, z + 0.57, 0.1], [-0.1, z + 0.54]], 4); side(k, o, 0.42, 0.025); }), [0.1, 0, z + 0.55]);
  g.part('ring', (k) => k.with(P.steel(0.95), () => { alongY(k, 0.05, 0, z + 0.45, () => k.cyl(0.045, -0.5, 0.36, 8, 0.01)); k.at(0.05, 0.82, z + 0.33, () => { const p = Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return v3(Math.cos(a) * 0.1 * Math.sin(a), Math.cos(a) * 0.46, Math.sin(a) * 0.46 - 0.25); }); k.sweep(p, 0.045, g.lod ? 5 : 8, true); }); }), [0.05, 0.3, z + 0.45]);
}
/** Painted band with a pictogram colour so that every grenade can be told apart at a glance. */
const canister = (g: PartKit, r: number, h: number, body: Paint, bandCol: RGB, holes: number): void => {
  const seg = g.lod ? 10 : 26, z0 = -h / 2;
  g.part('body', (k) => {
    k.with(body, () => k.lathe([[0, z0], [r - 0.1, z0], [r, z0 + 0.1], [r, z0 + 0.3], [r - 0.05, z0 + 0.36], [r - 0.05, -z0 - 0.36], [r, -z0 - 0.3], [r, -z0 - 0.12], [r - 0.14, -z0], [0, -z0]], seg));
    k.with(P.coat(bandCol), () => { k.lathe([[r - 0.045, -h * 0.02], [r - 0.035, -h * 0.02 + 0.01], [r - 0.035, h * 0.2 - 0.01], [r - 0.045, h * 0.2]], seg); k.lathe([[r - 0.045, -h * 0.12], [r - 0.035, -h * 0.12 + 0.01], [r - 0.035, -h * 0.07 - 0.01], [r - 0.045, -h * 0.07]], seg); });
    if (!g.lod) k.with(P.gun(0.12), () => { for (let i = 0; i < holes; i++) { const a = (i / holes) * Math.PI * 2; k.at(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, -z0 - 0.02, () => k.cyl(0.13, -0.02, 0.03, 10)); } });
  });
};
export function smokeNade(g: PartKit): void { canister(g, 1.12, 4.3, P.coat([0.52, 0.56, 0.54]), [1.5, 1.55, 1.55], 6); fuse(g, 2.1, 1.12, 3.2); }
export function flashNade(g: PartKit): void {
  const seg = g.lod ? 10 : 24, r = 0.95;
  g.part('body', (k) => {
    k.with(P.coat([0.2, 0.21, 0.23]), () => { for (const s of [1, -1]) k.at(0, 0, s * 1.72, () => k.lathe(s > 0 ? [[0, -0.3], [r, -0.3], [r, 0.18], [r - 0.14, 0.32], [0, 0.32]] : [[0, -0.32], [r - 0.14, -0.32], [r, -0.18], [r, 0.3], [0, 0.3]], seg)); });
    k.with(P.coat([1.4, 1.42, 1.38]), () => k.lathe([[0.66, -1.5], [0.66, 1.5]], seg)); k.with(P.coat([2.4, 1.7, 0.2]), () => k.lathe([[0.675, -0.3], [0.675, 0.3]], seg));
    // open cage with six windows
    k.with(P.coat([0.2, 0.21, 0.23]), () => { for (let i = 0; i < 6; i++) k.rot('z', i * 60, () => k.cbox(r - 0.1, 0, 0, 0.2, 0.3, 2.9, 0.05)); k.lathe([[r - 0.2, -0.95], [r, -0.95], [r, -0.72], [r - 0.2, -0.72]], seg); k.lathe([[r - 0.2, 0.72], [r, 0.72], [r, 0.95], [r - 0.2, 0.95]], seg); });
  });
  fuse(g, 1.98, 0.95, 3.0);
}
export function heNade(g: PartKit): void {
  const seg = g.lod ? 10 : 28;
  g.part('body', (k) => {
    k.with(P.coat([0.3, 0.4, 0.2]), () => { const p: P2[] = [[0, -1.72], [0.55, -1.7]]; for (let i = 0; i <= 14; i++) { const t = -1.15 + (i / 14) * 2.3, groove = !g.lod && i % 3 === 0 && i > 0 && i < 14 ? 0.06 : 0; p.push([Math.cos(t * 0.82) * 1.34 - groove, Math.sin(t) * 1.62]); } p.push([0.62, 1.72], [0, 1.72]); k.lathe(p, seg, { crease: 50 }); });
    if (!g.lod) k.with(P.coat([0.17, 0.23, 0.12]), () => { for (let i = 0; i < 8; i++) k.rot('z', i * 45 + 20, () => { const p = Array.from({ length: 11 }, (_, j) => { const t = -1.0 + j * 0.2; return v3(Math.cos(t * 0.82) * 1.325, 0, Math.sin(t) * 1.62); }); k.sweep(p, 0.045, 5); }); });
    k.with(P.coat([2.3, 1.55, 0.22]), () => k.lathe([[0.98, 1.27], [0.86, 1.42]], seg));
  });
  fuse(g, 1.68, 1.25, 2.6);
}
/** Bottle with a burning rag. */
export function molotov(g: PartKit): void {
  const seg = g.lod ? 10 : 26;
  g.part('body', (k) => {
    k.with({ mat: 'darkglass', tint: [1.6, 3.2, 1.2] }, () => k.lathe([[0, -2.75], [1.05, -2.75], [1.22, -2.6], [1.22, 0.7], [1.1, 1.25], [0.62, 1.95], [0.46, 2.4], [0.44, 3.5], [0.54, 3.55], [0.54, 3.8], [0.42, 3.85], [0, 3.85]], seg, { crease: 42 }));
    k.with({ mat: 'fabric', tint: [1, 0.86, 0.6] }, () => k.lathe([[1.235, -1.9], [1.235, 0.3]], seg)); k.with(P.coat([1.6, 0.3, 0.16]), () => { k.lathe([[1.245, -1.6], [1.245, -1.35]], seg); k.lathe([[1.245, -0.3], [1.245, -0.05]], seg); });
  });
  g.part('rag', (k) => k.with({ mat: 'fabric', tint: [1.3, 1.1, 0.8] }, () => { k.at(0, 0, 3.8, () => { k.lathe([[0.4, -0.1], [0.5, 0.1], [0.36, 0.35], [0.2, 0.5], [0, 0.52]], g.lod ? 7 : 12, { crease: 80 }); }); k.sweep(smoothPath([v3(0.1, 0, 4.1), v3(0.4, 0.15, 4.75), v3(0.95, 0.1, 4.6), v3(1.15, -0.1, 3.8), v3(1.2, -0.05, 3.0)], 4), (t) => 0.2 + 0.1 * Math.sin(t * 9), 7); }));
  g.part('flame', (k) => k.with(P.glow([1, 0.42, 0.08]), () => k.ball(1.0, 0, 4.75, 0.001, 0.001, 0.001, 4, 3)));
}
export function incendiary(g: PartKit): void { canister(g, 1.12, 4.0, P.coat([0.62, 0.2, 0.1]), [2.4, 0.95, 0.1], 8); if (!g.lod) g.part('body', (k) => k.with(P.coat([0.3, 0.3, 0.31]), () => { for (let i = 0; i < 10; i++) k.rot('z', i * 36, () => k.cbox(1.09, 0, -1.3, 0.1, 0.16, 0.9, 0.03)); })); fuse(g, 1.95, 1.12, 3.0); }
/** A little drum with a speaker grille that imitates gunfire. */
export function decoy(g: PartKit): void {
  canister(g, 1.12, 3.4, P.coat([0.34, 0.36, 0.3]), [0.25, 1.3, 1.25], 0);
  if (!g.lod) g.part('body', (k) => { k.with(P.gun(0.15), () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 10; i++) { const a = ((i + (r % 2) * 0.5) / 10) * Math.PI * 2; k.at(Math.cos(a) * 1.075, Math.sin(a) * 1.075, -0.75 - r * 0.24, () => k.ball(0, 0, 0, 0.07, 0.07, 0.07, 6, 4)); } }); k.with(P.glow([0.1, 0.9, 0.8]), () => k.ball(0.55, 0, 1.72, 0.09, 0.09, 0.07, 8, 5)); });
  fuse(g, 1.65, 1.12, 2.6);
}

/** Resonator: the device the Böri plant. A leather-strapped brass bowl with tuned tines around a glowing core. */
export function resonator(g: PartKit): void {
  const seg = g.lod ? 12 : 36, fine = !g.lod;
  g.part('body', (k) => {
    k.with(P.coat([0.2, 0.21, 0.23]), () => { k.box(-5.4, -4.2, 0, 5.4, 4.2, 1.5, 0.45); k.box(-5.0, -3.8, 1.5, 5.0, 3.8, 2.3, 0.3); });
    k.with(P.brass, () => { k.lathe([[3.0, 2.2], [3.15, 2.3], [3.15, 2.9], [2.9, 3.05], [2.65, 2.9], [2.65, 2.3]], seg); for (let i = 0; i < 8; i++) k.rot('z', i * 45 + 22.5, () => { k.sweep(smoothPath([v3(2.9, 0, 2.6), v3(3.3, 0, 3.8), v3(2.6, 0, 5.1), v3(1.6, 0, 5.6)], fine ? 4 : 2), (t) => 0.2 - 0.12 * t, fine ? 8 : 5); }); });
    k.with(P.leather([0.62, 0.36, 0.22]), () => { for (const x of [-3.9, 3.9]) { k.cbox(x, 0, 1.2, 0.9, 8.7, 2.5, 0.12); } });
    k.with(P.steel(0.9), () => { for (const x of [-3.9, 3.9]) k.cbox(x, -4.4, 1.3, 1.2, 0.2, 1.0, 0.06); for (const [x, y] of [[-5, -3.7], [5, -3.7], [-5, 3.7], [5, 3.7]] as const) k.at(x, y, 1.45, () => k.cyl(0.3, -0.1, 0.16, 10, 0.05)); });
    // keypad with a small screen on the front lip
    k.with(P.poly([0.8, 0.8, 0.85]), () => k.box(-1.9, -4.05, 1.4, 1.9, -3.0, 2.6, 0.12)); k.with(P.glow([0.9, 0.32, 0.05]), () => k.box(-1.5, -4.08, 2.05, 0.4, -4.02, 2.45, 0.01)); if (fine) k.with(P.steel(0.8), () => { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.cbox(-1.35 + i * 0.42, -4.08, 1.6 + j * 0.26, 0.28, 0.08, 0.16, 0.03); });
    if (fine) { k.with({ mat: 'bright', tint: [0.9, 0.25, 0.14] }, () => { k.sweep(smoothPath([v3(-2.6, 2.6, 2.3), v3(-3.6, 3.2, 3.0), v3(-4.4, 2.0, 2.5), v3(-4.5, -1.0, 2.35), v3(-2.2, -3.2, 2.4)], 5), 0.11, 6); }); k.with({ mat: 'bright', tint: [0.2, 0.5, 0.75] }, () => { k.sweep(smoothPath([v3(2.6, 2.6, 2.3), v3(3.4, 3.3, 2.9), v3(4.5, 2.2, 2.5), v3(4.4, -1.0, 2.35), v3(2.2, -3.2, 2.4)], 5), 0.11, 6); }); }
  });
  g.part('core', (k) => k.at(0, 0, 3.6, () => { k.with(P.glow([1.0, 0.45, 0.08]), () => k.ball(0, 0, 0, 1.25, 1.25, 1.25, seg, fine ? 18 : 8)); k.with(P.brass, () => { for (const a of [0, 60, 120]) k.rot('z', a, () => k.rot('x', 90, () => k.lathe([[1.36, -0.1], [1.46, -0.1], [1.46, 0.1], [1.36, 0.1], [1.36, -0.1]], seg))); }); }), [0, 0, 3.6]);
}
/** Field tool of the Qalqan: tuning key that quiets the Resonator twice as fast. */
export function kit(g: PartKit): void {
  g.part('body', (k) => {
    k.with(P.poly([1.6, 2.2, 2.3]), () => { alongX(k, 0, 0, 0, () => k.lathe([[0, -2.4], [0.44, -2.4], [0.52, -2.2], [0.44, -0.6], [0.5, 0.6], [0.4, 0.9], [0, 0.9]], g.lod ? 9 : 20)); }); k.with(P.steel(1), () => { alongX(k, 0, 0, 0, () => k.cyl(0.2, 0.8, 2.8, 12, 0.03)); for (const y of [-0.42, 0.42]) k.cbox(4.0, y, 0, 2.4, 0.2, 0.34, 0.06); k.cbox(2.8, 0, 0, 0.36, 1.05, 0.4, 0.08); });
    k.with(P.glow([0.1, 0.9, 0.85]), () => alongX(k, 0.95, 0, 0, () => k.cyl(0.42, 0, 0.08, 16)));
  });
}
void circle2; export type { MeshKit };
