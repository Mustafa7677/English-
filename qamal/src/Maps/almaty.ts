/**
 * АЛМАТЫ — the old wooden town below the snows, with its orchards and its water running along the streets. Attackers come
 * from the post station in the west: one long street leads through the trade gate to site A, an alley to the flats with
 * their balcony and back stairs, and a crooked lane under apple trees to the fountain square of site B. People know such
 * ways from classic shooters; plan, proportions and buildings are our own, and no coordinates come from any other game.
 */
import { C } from '../Physics/surfaces.ts';
import { brushFromPoly } from '../Physics/brush.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { MapBuilder, type Opening, type Skin } from './builder.ts';
import { dress } from './dress.ts';
import { balcony, building, column, gable, garland, shade, surf, type BuildStyle } from './kit.ts';
import { Plan } from './plan.ts';
import { TEAM, type MapData, type MapMeta } from './types.ts';

type RGB = [number, number, number];
export const ALMATY_META: MapMeta = {
  id: 'almaty',
  name: { kk: 'Алматы', ru: 'Алматы', en: 'Almaty' },
  blurb: { kk: 'Алатау етегіндегі көне қала: ағаш үйлер, алма көшесі, көк базар мен субұрқақ алаңы.', ru: 'Старый город под Алатау: деревянные дома, яблоневая улица, зелёный базар и площадь с фонтаном.', en: 'The old town below the Alatau: timber houses, an apple lane, a green bazaar and a fountain square.' },
  theme: 'garden', modes: ['deathmatch', 'practice'],
  env: {
    sunAz: 163, sunEl: 37, sunColor: [1, 0.87, 0.69], sunPower: 11.6, zenith: [0.12, 0.3, 0.7], horizon: [0.6, 0.7, 0.8], ground: [0.3, 0.32, 0.22], skyPower: 1.3, cloud: 0.26, cloudColor: [1, 0.97, 0.93],
    fogColor: [0.66, 0.73, 0.8], fogDensity: 0.00005, fogHeight: 560, dust: 0.12, exposure: 0.95, saturation: 1.12, warmth: 0.02, contrast: 1.07, skyline: 'alps', skylineTint: [0.44, 0.52, 0.66], ambience: 'desert', birds: 0.9, wind: 0.4,
  },
};

const PAINT: RGB = [1.34, 1.32, 1.24], FOOT = { h: 28, mat: 'sandstone', tint: [0.8, 0.79, 0.78] as RGB };
const boards = (tint: RGB): Skin => ({ mat: 'siding', tint, plinth: FOOT });
const LIME: Skin = { mat: 'plaster', tint: [1.24, 1.22, 1.15], mat2: 'brick', wear: 0.1, plinth: { h: 36, mat: 'brick', tint: [1.5, 1.0, 0.8] } }, RED: Skin = { mat: 'brick', tint: [1.62, 0.92, 0.68], plinth: { h: 34, mat: 'sandstone', tint: [0.84, 0.82, 0.8] } }, LOG: Skin = { mat: 'logs', tint: [1.35, 1.2, 1.02], plinth: FOOT };
const PAVE: Skin = { mat: 'pavers', tint: [0.9, 0.92, 0.94] }, COB: Skin = { mat: 'cobble', tint: [1.12, 1.12, 1.12] }, DIRT: Skin = { mat: 'dirt', tint: [1.35, 1.24, 1.05] }, LAWN: Skin = { mat: 'grass', tint: [1.0, 1.1, 0.74] }, STEP: Skin = { mat: 'sandstone', tint: [0.88, 0.88, 0.88] }, PLANK: Skin = { mat: 'wood', tint: [1.1, 0.92, 0.72] }, BED: Skin = { mat: 'cobble', tint: [0.8, 0.84, 0.8] };
const TEAL: RGB[] = [[0.42, 1.65, 2.2], [0.5, 1.5, 1.9]], BLUE: RGB[] = [[0.42, 1.1, 2.4], [0.55, 1.3, 2.4]], GREEN: RGB[] = [[0.5, 1.4, 1.1], [0.62, 1.6, 1.2]], BROWN: RGB[] = [[0.9, 0.62, 0.42], [0.72, 0.5, 0.36]], WHITE: RGB[] = [[2.2, 2.4, 2.5]];
const none: Skin = { mat: 'corrugated', tint: [0.7, 0.7, 0.7], lm: 64 };
/** A timber house: painted boards or logs, white sawn work around the windows and under the eaves. */
const timber = (wall: Skin, tints: RGB[], o: Partial<BuildStyle> = {}): BuildStyle => ({
  wall, roof: none, trim: { mat: 'metalpaint', tint: PAINT }, parapet: 0, cornice: 'lace', corner: wall.mat === 'logs' ? 'logs' : 'boards', clutter: 'none', floorH: 116, spacing: 104, homely: true,
  window: { w: 36, h: 58, sill: 44, fills: ['shutter', 'window', 'window'], frame: 'carved', tints }, door: { w: 52, h: 98, fill: 'door', frame: 'wood', frameTint: [2.4, 2.4, 2.4], tints }, ...o,
});
/** Houses of merchants: brick below lime, arches over the windows. */
const merchant = (wall: Skin, tints: RGB[], o: Partial<BuildStyle> = {}): BuildStyle => ({
  ...timber(wall, tints), corner: undefined, quoins: true, cornice: 'dentil', trim: { mat: 'plaster', tint: [1.26, 1.24, 1.17] }, floorH: 124, spacing: 112,
  window: { w: 40, h: 68, sill: 42, arch: 'low', fills: ['window', 'window', 'shutter'], frame: 'voussoir', frameTint: [1.1, 1.1, 1.08], tints }, door: { w: 56, h: 106, arch: 'round', fill: 'door', frame: 'voussoir', frameTint: [1.1, 1.1, 1.08], tints }, ...o,
});
const teal = timber(boards([0.44, 1.02, 1.0]), WHITE), sky = timber(boards([0.56, 0.86, 1.22]), WHITE), green = timber(boards([0.62, 0.92, 0.6]), BROWN), ochre = timber(boards([1.42, 1.02, 0.46]), GREEN), cream = timber(boards([1.5, 1.38, 1.06]), TEAL), rose = timber(boards([1.36, 0.8, 0.66]), GREEN), log = timber(LOG, BLUE, { trim: { mat: 'metalpaint', tint: [1.24, 1.24, 1.2] } });
const lime = merchant(LIME, TEAL), red = merchant(RED, GREEN);
const ROOF = { green: { mat: 'corrugated', tint: [0.42, 0.74, 0.56] }, rust: { mat: 'corrugated', tint: [1.0, 0.46, 0.33] }, tin: { mat: 'corrugated', tint: [0.98, 1.02, 1.06] }, plank: { mat: 'wood', tint: [0.86, 0.84, 0.82] } } satisfies Record<string, Skin>;

/** Heights: the streets behind the gate, the bend of the lane, site A, the town of the defenders with site B, the upper floor of the flats, the bed of the channel. */
const M = 48, BEND = 40, A = 64, D = 96, F = 176, BEDS = 36;

export function buildAlmaty(): MapData {
  const b = new MapBuilder(ALMATY_META), wainscot = { h: 44, mat: 'wood', tint: [0.95, 0.74, 0.54] as RGB }, room = (tint: RGB): Skin => ({ mat: 'plaster', tint, plinth: wainscot }), vaulted: Skin = { mat: 'brick', tint: [1.5, 0.96, 0.74], plinth: { h: 34, mat: 'sandstone', tint: [0.84, 0.82, 0.8] } };
  const p = new Plan(b, { wall: room([1.1, 1.12, 1.02]), floor: PLANK, ceil: { mat: 'siding', tint: [1.36, 1.32, 1.2] } }); p.ledge = { mat: 'sandstone', tint: [0.84, 0.83, 0.82] };
  const round = { arch: 'round' as const, frame: 'voussoir', frameTint: [1.1, 1.1, 1.08] as RGB, wall: vaulted, ceil: { mat: 'brick', tint: [1.46, 0.94, 0.72] } as Skin }, wood = { frame: 'wood', frameTint: [2.4, 2.4, 2.4] as RGB };

  // ---------------------------------------------------------------- ground
  // the station, the crossroads, the long street
  p.ground(-1960, -420, -1400, 340, 0, DIRT).ground(-1400, 100, -1120, 300, 0, COB).ground(-1320, -400, -1120, -200, 0, COB).ground(-1120, -60, -780, 300, 0, COB);
  p.slope(-780, -60, -480, 160, 0, M, '+x', COB).ground(-480, -60, 340, 132, M, COB).ground(-480, 132, 340, 160, BEDS, BED).ground(420, -60, 980, 160, M, PAVE);
  // the alley to the flats and its way over to the long street
  p.ground(-1120, -520, -860, -200, 0, DIRT).ground(-860, -520, -280, -360, 0, COB).slope(-440, -360, -280, -60, 0, M, '+y', COB);
  // the lane under the apple trees, an orchard beside its bend
  p.slope(-1000, 300, -780, 600, 0, BEND, '+y', DIRT).ground(-1000, 600, -560, 820, BEND, DIRT).ground(-960, 820, -640, 1000, BEND, LAWN).slope(-560, 640, -220, 820, BEND, D, '+x', DIRT);
  // the square of site B with the porch of the museum
  p.ground(-220, 640, 620, 1120, D, PAVE).ground(-220, 1120, 20, 1300, D, PAVE).ground(380, 1120, 620, 1300, D, PAVE).steps(20, 1120, 380, 1184, D, D + 32, '+y', STEP).ground(20, 1184, 380, 1300, D + 32, { mat: 'wood', tint: [0.98, 0.84, 0.68] });
  // the defenders
  p.ground(1240, 80, 1880, 560, D, DIRT).ground(1240, 560, 1560, 640, D, DIRT).ground(1440, 640, 1560, 1060, D, DIRT).ground(1560, 680, 1880, 1060, D, DIRT).ground(1240, 640, 1440, 880, D, COB).ground(620, 880, 1440, 1060, D, COB).ground(980, 440, 1240, 600, D, COB).ground(800, 440, 980, 880, D, COB).slope(800, 240, 980, 440, M, D, '+y', COB).ground(1400, -196, 1560, 80, D, COB).steps(1400, -260, 1560, -196, A, D, '+y', STEP);
  // site A: short, long, the square, the pit below it
  p.slope(420, -260, 600, -60, M, A, '-y', PAVE).ground(980, -60, 1300, 60, M, PAVE).slope(1180, -260, 1300, -60, M, A, '-y', PAVE).ground(420, -400, 1300, -260, A, PAVE).ground(640, -900, 1300, -400, A, PAVE).ground(1080, -1120, 1300, -900, A, COB).slope(900, -1120, 1080, -900, 0, A, '+x', COB).ground(640, -1120, 900, -900, 0, DIRT);

  // ---------------------------------------------------------------- under roofs
  p.hall(-1400, -370, -1320, -230, 0, 138, { ...round, arch: 'low', rise: 36, floor: COB }).hall(340, -30, 420, 110, M, 158, { ...round, rise: 64, floor: COB }).hall(800, 160, 980, 240, M, 172, { ...round, rise: 82, floor: COB });
  // flats: up from the alley; a window above the long street, a balcony above site A, back stairs down to the pit
  p.hall(-280, -500, -240, -380, 0, 116, { ...wood }).hall(-240, -520, -100, -360, 0, 140, { floor: { mat: 'floortile', tint: [0.9, 0.86, 0.8] } }).stairway(-100, -500, 200, -380, 0, F, '+x', 132).hall(200, -520, 340, -360, F, 136).hall(220, -360, 320, -200, F, 124).hall(140, -200, 330, -76, F, 132, { wall: room([1.12, 0.98, 0.78]) }).hall(180, -76, 290, -60, F + 40, 78, { ...wood });
  p.hall(340, -520, 380, -430, F, 116, { ...wood }).hall(380, -640, 600, -420, F, 140, { wall: room([0.86, 1.1, 1.08]) }).hall(600, -580, 640, -470, F, 116, { ...wood }).hall(440, -680, 540, -640, F, 116, { ...wood }).stairway(430, -950, 550, -680, 0, F, '+y', 132).hall(430, -1080, 600, -950, 0, 132).hall(600, -1060, 640, -960, 0, 114, { ...wood });
  // the green bazaar between the street behind the arch and site B
  p.hall(380, 440, 760, 620, D, 152, { wall: { mat: 'siding', tint: [0.72, 1.06, 0.74], plinth: wainscot }, floor: { mat: 'pavers', tint: [0.86, 0.84, 0.8] }, ceil: PLANK }).hall(650, 620, 750, 640, D, 126, { ...round, rise: 42, floor: PAVE }).hall(640, 640, 760, 810, D, 140, { wall: { mat: 'siding', tint: [1.3, 1.06, 0.7], plinth: wainscot }, floor: { mat: 'pavers', tint: [0.86, 0.84, 0.8] }, ceil: PLANK }).hall(760, 690, 800, 790, D, 126, { ...round, rise: 42, floor: PAVE }).hall(470, 620, 590, 640, D, 130, { ...round, rise: 46, floor: PAVE });
  // a storehouse between the orchard and the square: the quiet way to site B
  p.hall(-640, 905, -600, 985, BEND, 114, { ...wood, floor: COB }).stairway(-600, 890, -380, 1000, BEND, D, '+x', 134, { wall: { mat: 'logs', tint: [1.5, 1.34, 1.14] }, ceil: PLANK }).hall(-380, 860, -260, 1040, D, 146, { wall: { mat: 'logs', tint: [1.5, 1.34, 1.14] }, ceil: PLANK }).hall(-260, 905, -220, 985, D, 116, { ...wood });
  // the library between the south lane and site A
  p.hall(1300, -460, 1340, -340, A, 122, { ...round, rise: 44, floor: STEP }).hall(1340, -560, 1580, -300, A, 152, { wall: room([1.02, 1.0, 0.84]) }).hall(1420, -300, 1540, -260, A, 122, { ...round, rise: 44, floor: STEP });

  // ---------------------------------------------------------------- houses
  const R = { roof: false, clutter: false };
  /** A house with its pitched roof. */
  const home = (x0: number, y0: number, x1: number, y1: number, top: number, st: BuildStyle, sk: Skin, o: Parameters<Plan['house']>[6] = {}, along?: 'x' | 'y', rise?: number, chimneys = 1): void => { p.house(x0, y0, x1, y1, top, st, { ...R, ...o }); roofs.push(() => gable(b, x0, y0, x1, y1, top, { along, rise, sk, end: { ...st.wall, plinth: undefined }, trim: st.trim, chimneys })); }, roofs: (() => void)[] = [];
  // around the station
  home(-2240, -700, -1960, 620, 206, log, ROOF.plank, {}, 'y', 84, 2); home(-1960, 340, -1400, 620, 178, teal, ROOF.rust, {}, 'x', 80); home(-1960, -700, -1400, -420, 184, ochre, ROOF.green, {}, 'x', 80); home(-1400, -700, -1320, -200, 226, red, ROOF.green, {}, 'y', 34, 0);
  home(-1400, -200, -1120, 100, 184, log, ROOF.plank, {}, 'x', 84); home(-1320, -700, -1120, -400, 184, cream, ROOF.rust, {}, 'y', 62); home(-1400, 300, -1000, 820, 196, sky, ROOF.tin, {}, 'y', 96, 2);
  // the long street
  home(-1120, -200, -860, -60, 158, green, ROOF.rust, {}, 'x', 46); home(-860, -360, -440, -60, 246, lime, ROOF.green, {}, 'x', 82, 2); home(-1120, -800, -700, -520, 176, rose, ROOF.tin, {}, 'x', 78); home(-700, -800, -280, -520, 226, sky, ROOF.rust, {}, 'x', 78);
  home(-780, 160, -560, 600, 216, cream, ROOF.green, {}, 'y', 74); home(-560, 160, -220, 640, 262, rose, ROOF.tin, { s: { doors: false } }, 'y', 92, 2); home(-220, 160, 140, 640, 286, teal, ROOF.rust, { s: { doors: false } }, 'y', 90); home(140, 160, 480, 640, 300, log, ROOF.plank, { s: { doors: false }, n: { doors: false, avoid: [[440, 480]] } }, 'y', 92);
  p.house(340, -60, 420, 160, 268, { ...red, parapet: 22, cornice: 'dentil' }, { e: { plain: true }, w: { plain: true }, clutter: false });
  p.house(480, 160, 800, 640, 312, { ...lime, parapet: 20 }, { n: { doors: false, avoid: [[450, 610]] }, e: { doors: false }, clutter: false }).house(800, 160, 980, 240, 296, { ...red, parapet: 24, cornice: 'dentil' }, { s: { plain: true }, n: { plain: true }, clutter: false });
  // the flats
  home(-280, -260, 420, -60, 340, cream, ROOF.rust, { n: { doors: false, avoid: [[160, 310]] }, w: { doors: false } }, 'x', 54, 2); home(-280, -680, 420, -260, 340, cream, ROOF.rust, { w: { doors: false } }, 'x', 92, 2); home(420, -900, 640, -400, 340, cream, ROOF.rust, { e: { doors: false, avoid: [[-600, -450]] } }, 'y', 62); home(420, -1300, 640, -900, 300, green, ROOF.tin, { e: { doors: false } }, 'y', 62, 0);
  // site A
  home(600, -260, 840, -60, 254, ochre, ROOF.green, {}, 'x', 66); home(840, -260, 1180, -60, 226, teal, ROOF.rust, {}, 'x', 70, 2); home(1300, -260, 1400, 60, 262, sky, ROOF.tin, {}, 'y', 44); p.house(1240, 60, 1400, 80, 226, { ...red, parapet: 0 }, { s: { plain: true }, n: { plain: true }, clutter: false }); p.house(1300, -600, 1600, -260, 296, { ...lime, parapet: 24 }, { clutter: false }); home(1300, -1120, 1600, -600, 262, rose, ROOF.rust, {}, 'y', 84); home(640, -1380, 980, -1120, 176, log, ROOF.plank, {}, 'x', 76); home(980, -1380, 1300, -1120, 232, teal, ROOF.rust, {}, 'y', 78);
  // the defenders
  home(980, 60, 1240, 440, 312, green, ROOF.rust, {}, 'y', 72); home(980, 600, 1240, 880, 286, cream, ROOF.tin, {}, 'y', 74); home(1560, -260, 1880, 80, 266, log, ROOF.plank, {}, 'x', 86); home(1880, -260, 2160, 1080, 286, ochre, ROOF.green, {}, 'y', 80, 2); home(1560, 560, 1880, 680, 214, log, ROOF.plank, {}, 'x', 56); home(1440, 1060, 1880, 1320, 280, sky, ROOF.rust, {}, 'x', 92, 2);
  // site B
  home(-640, 820, -220, 1320, 292, green, ROOF.tin, { s: { doors: false } }, 'y', 98, 2); home(-960, 1000, -640, 1260, 196, log, ROOF.plank, {}, 'x', 72); home(-1240, 820, -960, 1260, 192, ochre, ROOF.rust, {}, 'y', 76); home(-220, 1300, -40, 1540, 268, rose, ROOF.tin, {}, 'y', 58); home(440, 1300, 620, 1540, 276, ochre, ROOF.green, {}, 'y', 58);
  home(620, 640, 800, 880, 290, rose, ROOF.green, { e: { doors: false, avoid: [[670, 810]] } }, 'y', 58); home(620, 1060, 1000, 1320, 296, log, ROOF.plank, {}, 'x', 78); home(1000, 1060, 1440, 1320, 268, teal, ROOF.rust, {}, 'x', 78, 2);
  const museum = timber(boards([1.52, 1.36, 0.98]), TEAL, { floorH: 140, spacing: 96, window: { w: 40, h: 78, sill: 52, arch: 'round', fills: ['window'], frame: 'carved', tints: TEAL } }), tall: Omit<Opening, 'at'> = { w: 38, h: 78, sill: 84, arch: 'round', fill: 'window', frame: 'carved', tint: TEAL[0], depth: 9 };
  p.house(-40, 1300, 440, 1600, 384, museum, { ...R, s: { doors: false, avoid: [[-10, 410]], ops: [{ at: 200, w: 88, h: 122, sill: 32, arch: 'round', rise: 40, fill: 'gate', frame: 'carved', tint: TEAL[0], depth: 10 }, { ...tall, at: 86 }, { ...tall, at: 314 }] } }); roofs.push(() => gable(b, -40, 1300, 440, 1600, 384, { along: 'x', rise: 96, sk: ROOF.green, end: { ...museum.wall, plinth: undefined }, trim: museum.trim, chimneys: 0 }));
  p.build(); for (const r of roofs) r();

  // ---------------------------------------------------------------- landmarks
  /** A tent of tin on eight sides, with a ball and a point on top. */
  const tent = (x: number, y: number, z: number, r: number, h: number, two: [Skin, Skin]): void => {
    const n = 8, at = (i: number, q: number, up: number): V3 => { const a = ((i + 0.5) * Math.PI * 2) / n; return v3(x + Math.cos(a) * q, y + Math.sin(a) * q, z + up); }, prof = [[r + 9, -3], [r * 0.8, h * 0.16], [r * 0.42, h * 0.55], [2, h]] as const;
    b.object('roof', x - r - 9, y - r - 9, z - 3, x + r + 9, y + r + 9, z + h, two[0].mat, () => {
      for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const [q0, z0] = prof[j]!, [q1, z1] = prof[j + 1]!; b.poly([at(i, q0, z0), at(i + 1, q0, z0), at(i + 1, q1, z1), at(i, q1, z1)], { lm: 32, ...two[i % 2]! }); }
      b.poly(Array.from({ length: n }, (_, i) => at(n - 1 - i, r + 9, -3)), { mat: 'wood', tint: [1, 0.9, 0.8], lm: 32 });
      const ring = Array.from({ length: n }, (_, i) => i); for (const [q0, z0, q1, z1] of [[r + 9, -3, r + 7, 1], [r, 0, 2, h]] as const) b.addBrush(brushFromPoly([...ring.map((i) => at(i, q0, z0)), ...ring.map((i) => at(i, q1, z1))], [[...ring].reverse(), ring.map((i) => i + n), ...ring.map((i) => [i, (i + 1) % n, ((i + 1) % n) + n, i + n])], C.DETAIL, surf(two[0].mat)));
      const k = b.detail(x, y); k.at(x, y, z + h, () => { k.with({ mat: 'bright', tint: [1.4, 1.1, 0.5] }, () => { k.cyl(1.4, -6, 34, 8); k.ball(0, 0, 8, 6, 6, 6, 12, 8); k.ball(0, 0, 24, 3, 3, 3, 10, 6); }); });
    });
  };
  /** The clock of the town, on a wall that looks south. Ten past ten, as on every clock in a shop. */
  const clock = (x: number, y: number, z: number, r: number): void => { const k = b.detail(x, y); k.at(x, y, z, () => k.rot('x', 90, () => {
    k.with({ mat: 'metalpaint', tint: [1.5, 1.5, 1.44] }, () => k.cyl(r, 0, 1.4, 28)); k.with({ mat: 'metalpaint', tint: TEAL[0]! }, () => k.tube(r + 5, r - 0.5, 0, 3.6, 28, 0.7));
    k.with({ mat: 'plaster', tint: [0.05, 0.05, 0.06] }, () => { for (let i = 0; i < 12; i++) k.rot('z', i * 30, () => k.box(i % 3 ? -0.7 : -1.2, r * 0.76, 1.3, i % 3 ? 0.7 : 1.2, r * 0.93, 1.9, 0)); for (const [deg, w, l] of [[-305, 1.5, 0.5], [-60, 1, 0.76]] as const) k.rot('z', deg, () => k.box(-w, -r * 0.14, 1.8, w, r * l, 2.5, 0)); k.cyl(2.4, 1.8, 3, 10); });
  })); };
  const scale: [Skin, Skin] = [{ mat: 'rooftile', tint: [0.42, 1.9, 2.4] }, { mat: 'rooftile', tint: [1.5, 2.2, 1.5] }], small = timber({ ...museum.wall, plinth: undefined }, TEAL, { floorH: 200, spacing: 70, window: { w: 30, h: 58, sill: 60, arch: 'round', fills: ['window'], frame: 'carved', tints: TEAL } }), turret = { auto: true, doors: false };
  // a clock tower over one corner of the museum, a small turret over the other
  building(b, -36, 1304, 108, 1448, 384, 548, small, { s: 'plain', e: turret, n: 'plain', w: turret }, { roof: false }); tent(36, 1376, 548, 89, 168, scale); clock(36, 1304, 476, 34);
  building(b, 340, 1304, 436, 1400, 384, 436, { ...small, cornice: 'step' }, { s: 'plain', e: 'plain', n: 'plain', w: 'plain' }, { roof: false }); tent(388, 1352, 436, 60, 84, scale);
  // the porch of the museum
  for (const x of [34, 130, 270, 366]) column(b, x, 1198, D + 32, D + 160, 'wood', { r: 9, tint: [2.2, 2.4, 2.5] }); b.box(20, 1188, D + 160, 380, 1300, D + 170, { mat: 'siding', tint: [1.46, 1.44, 1.36] }, { n: null, top: null, bottom: { mat: 'siding', tint: [1.46, 1.44, 1.36] }, kind: 'roof' }); gable(b, 20, 1188, 380, 1300, D + 170, { along: 'y', rise: 62, out: 10, sk: ROOF.green, end: { mat: 'siding', tint: [0.44, 1.02, 1.0] } }); b.clip(20, 1188, D + 232, 380, 1300, D + 420); b.box(134, 1189, D + 135, 266, 1192, D + 160, { mat: 'wood', tint: [0.9, 0.76, 0.6] }, { top: null, bottom: { mat: 'wood', tint: [0.9, 0.76, 0.6] }, kind: 'roof' });
  // the trade gate has a little tower
  building(b, 350, 10, 410, 70, 290, 330, { ...red, parapet: 0, cornice: 'step', quoins: false }, { s: 'plain', e: 'plain', n: 'plain', w: 'plain' }, { roof: false }); tent(380, 40, 330, 42, 88, [ROOF.green, ROOF.green]);

  // balcony above site A, open in front for whoever wants to jump down
  balcony(b, 640, -900, 640, -400, 288, 462, F, 86, { roof: true, tint: [1.5, 1.4, 1.2], gap: [344, 408] }); for (const y of [-606, -444]) column(b, 718, y, A, F - 6, 'wood', { tint: [1.5, 1.4, 1.2] });
  // water runs along the long street
  b.water(-480, 132, 340, 160, BEDS + 7, 7, [0.1, 0.32, 0.34], [-0.4, 0]); for (const x of [-300, 60]) b.box(x - 30, 128, M - 3, x + 30, 160, M, PLANK, { kind: 'bridge' });

  // ---------------------------------------------------------------- cover
  const crates = (z: number, ...list: (readonly [number, number, number?, number?])[]): void => { for (const [x, y, up = 0, yaw = 0] of list) b.prop('crate', x, y, z + up * 64, yaw); };
  // the long street, before and behind the gate
  crates(M, [-250, -26, 0, 0], [-184, -28, 0, 4], [-218, -26, 1, 9], [292, 94, 0, 0]); b.prop('cart', 40, 60, M, 96); b.prop('barrel', 306, -34, M); b.prop('sandbags', 560, 56, M, 88); crates(M, [946, 126, 0, 0], [946, 126, 1, 8], [640, -28, 0, 3]); b.prop('bench', 700, 138, M, 0); crates(0, [-816, 264, 0, 0], [-1080, -26, 0, 5]); b.prop('barrel', -816, 212, 0);
  // the lane: a cart full of apples, sandbags, logs at the bend
  b.prop('sandbags', -912, 540, 34, 8); b.prop('cart', -850, 742, BEND, 30); crates(BEND, [-596, 784, 0, 0], [-596, 784, 1, 11], [-966, 640, 0, 0]); b.prop('barrel', -640, 792, BEND); b.prop('apples', -780, 772, BEND, 20); b.prop('apples', -744, 786, BEND, -30, { variant: 1 }); b.prop('apples', -300, 806, D - 13, 0, { solid: false });
  // site B: the fountain in the middle, crates on both sides of it, a stall that hides the way in from the bazaar
  b.prop('fountain', 200, 890, D, 0); crates(D, [-60, 1010, 0, 0], [6, 1010, 0, 3], [-28, 1010, 1, 8], [420, 760, 0, 0], [486, 760, 0, 5], [452, 762, 1, 12], [588, 1090, 0, 0], [-184, 1266, 0, 0]); b.prop('crate_small', 60, 1056, D, 12); b.prop('sandbags', 20, 730, D, 60); b.prop('bench', 200, 1080, D, 0); b.prop('stall', 330, 690, D, 180, { variant: 1 }); b.prop('barrel', 596, 668, D); b.prop('lamp_post', -198, 1020, D, 0); b.prop('lamp_post', 596, 1276, D, 0);
  // site A: crates in the middle, a cart, sandbags before the pit
  crates(A, [930, -640, 0, 0], [996, -640, 0, 3], [964, -638, 1, 9], [1264, -640, 0, 0], [700, -850, 0, 0], [1136, -294, 0, 4]); b.prop('crate_small', 1050, -690, A, 12); b.prop('sandbags', 1090, -520, A, 24); b.prop('cart', 820, -470, A, 200); b.prop('sandbags', 960, -862, A, 0); b.prop('barrel', 1270, -1080, A); b.prop('barrel', 1246, -1090, A); b.prop('bench', 1284, -760, A, 90); b.prop('lamp_post', 660, -290, A, 0);
  crates(0, [680, -1080, 0, 0], [852, -936, 0, 0]);
  // the street to site B, the defenders' yard, the lanes
  crates(D, [1000, 912, 0, 0], [1000, 912, 1, 7], [836, 560, 0, 0], [1410, 676, 0, 0], [1274, 130, 0, 0]); b.prop('stall', 1200, 1026, D, 0, { variant: 3 }); b.prop('barrel', 760, 906, D); b.prop('sandbags', 740, 1020, D, 6); b.prop('yurt', 1774, 950, D, 200); b.prop('bench', 1600, 1042, D, 0); b.prop('lamp_post', 1462, 1036, D, 0); crates(D, [1842, 800, 0, 5]); b.prop('well', 1330, 560, D, 20); b.prop('cart', 1700, 140, D, 150); b.prop('barrel', 1420, 60, D); b.prop('crate_small', 1424, -170, D, 8); b.prop('sacks', 1846, 300, D, 90);
  // the station and the alley
  b.prop('yurt', -1830, 220, 0, -40); b.prop('well', -1560, -250, 0, 30); b.prop('cart', -1860, -300, 0, 120); b.prop('cart', -1500, 250, 0, 24); crates(0, [-1432, -100, 0, 0], [-1432, -34, 0, 3], [-1432, -66, 1, 8], [-1092, -470, 0, 0], [-560, -396, 0, 0], [-560, -396, 1, 10]); b.prop('crate_small', -504, -386, 0, 8); b.prop('sacks', -1160, -232, 0, 10); b.prop('barrel', -310, -396, 0); b.prop('bench', -990, -218, 0, 0); b.prop('crate_long', -1340, 270, 0, 0);

  // ---------------------------------------------------------------- trees
  const plant = (kind: string, z: number, ...list: (readonly [number, number, number?])[]): void => { for (const [x, y, s = 1] of list) b.prop(kind, x, y, z - 1, x * 3 + y, { scale: s, variant: Math.abs(Math.round(x / 10 + y / 10)) % 3 }); };
  plant('apple_tree', BEND, [-890, 884], [-836, 962, 0.94], [-738, 974, 1.04]); plant('apple_tree', 14, [-968, 420, 1.05]); plant('apple_tree', BEND, [-976, 720, 1.1], [-600, 700, 0.96]); plant('apple_tree', D, [-170, 1090, 1.1], [560, 960], [1290, 250, 1.1], [1700, 726, 1.06]); plant('apple_tree', A, [1230, -1000, 1.05], [690, -350]); plant('apple_tree', 0, [-1060, -330, 1.1], [-1900, 60], [-1160, 256, 0.95]);
  plant('spruce', 0, [-1926, -380, 0.9], [-1924, 300], [-1440, 306, 0.85]); plant('spruce', D, [1846, 120], [1850, 420, 0.9], [-190, 1190, 0.9], [596, 1180, 0.95]); plant('poplar', BEDS, [-420, 148, 0.9], [-160, 148], [220, 148, 0.94]);
  for (const [x, y, yaw, v] of [[-910, 832, 0, 0], [-690, 832, 0, 0]] as const) b.prop('picket', x, y, BEND, yaw, { variant: v });

  // ---------------------------------------------------------------- rooms
  b.prop('bench', -170, -506, 0, 0); b.prop('shelf', -166, -372, 0, 0); b.prop('jar', -224, -376, 0, 0, { variant: 1 }); b.prop('rug_stack', 316, -500, F, 0); b.prop('table', 235, -106, F, 0); b.prop('samovar', 235, -106, F + 30, 0); for (const [x, y] of [[182, -110], [288, -110]] as const) b.prop('cushion', x, y, F, x, { variant: x % 3, solid: false }); b.prop('shelf', 150, -140, F, 90);
  b.prop('table', 480, -560, F, 0); b.prop('crate_small', 402, -620, F, 6); b.prop('shelf', 586, -620, F, -90); b.prop('rug_roll', 560, -436, F, 0); b.prop('sacks', 460, -1050, 0, 10); b.prop('barrel', 446, -970, 0);
  for (const [x, y, v] of [[440, 470, 1], [574, 470, 4], [708, 470, 2]] as const) b.prop('stall', x, y, D, 180, { variant: v }); for (const [x, y, v] of [[504, 462, 0], [506, 494, 1], [410, 560, 0], [410, 592, 2]] as const) b.prop('apples', x, y, D, x + y, { variant: v }); b.prop('sacks', 400, 530, D, 90); b.prop('barrel', 656, 792, D); b.prop('sacks', 664, 760, D, 90);
  for (const [x, y, yaw] of [[1376, -548, 0], [1452, -548, 0], [1528, -548, 0], [1568, -480, 90], [1568, -404, 90]] as const) b.prop('shelf', x, y, A, yaw + 180); b.prop('table', 1450, -430, A, 90); b.prop('bench', 1410, -430, A, 90); b.prop('bench', 1490, -430, A, 90); b.prop('crate_small', 1362, -322, A, 10);
  for (const [x, y, z] of [[-170, -440, 138], [270, -440, F + 134], [235, -140, F + 130], [490, -530, F + 138], [510, -1010, 130], [480, 530, D + 150], [650, 530, D + 150], [1450, -430, A + 150], [-320, 950, D + 144], [-490, 945, 200]] as const) b.prop('lamp_hang', x, y, z, 0, { variant: 9, scale: 0.7 });
  b.prop('sacks', -290, 1020, D, 200); b.prop('crate_small', -350, 1018, D, 8); b.prop('apples', -352, 884, D, 4, { variant: 0 }); b.prop('apples', -352, 884, D + 15, -8, { variant: 1, solid: false }); b.prop('barrel', -282, 878, D); for (let i = 0; i < 2; i++) b.prop('rug_hang', 212 + i * 70, -519, F + 118, 0, { variant: i }); b.prop('rug_hang', 599, -524 - 90, F + 118, -90, { variant: 2 });

  // ---------------------------------------------------------------- shade, wires, flags
  shade(b, [v3(1060, 1060, D + 150), v3(1180, 1060, D + 152), v3(1180, 880, D + 164), v3(1060, 880, D + 162)], [0.2, 0.44, 0.4]); shade(b, [v3(-60, -60, M + 150), v3(80, -60, M + 152), v3(80, 160, M + 166), v3(-60, 160, M + 164)], [0.76, 0.6, 0.24]);
  const flags: RGB[] = [[0.2, 0.52, 0.6], [0.88, 0.74, 0.26], [0.84, 0.82, 0.76], [0.7, 0.22, 0.14]]; garland(b, v3(-220, 900, D + 188), v3(112, 1180, D + 190), 46, flags); garland(b, v3(620, 940, D + 188), v3(288, 1180, D + 190), 46, flags); garland(b, v3(640, -700, A + 200), v3(1300, -560, A + 190), 70, flags); garland(b, v3(-1960, 120, 176), v3(-1400, 60, 180), 60, flags);
  const near = [[-1700, -40, 220], [1572, 900, 200], [1500, 620, 120], [1240, -160, 120], [1140, 0, 120], [1240, -290, 90], [705, 700, 100], [860, 740, 100], [-1360, -300, 110], [-330, -440, 110], [380, 40, 120], [890, 200, 130], [700, -1010, 100], [720, -524, 120], [530, 700, 110], [1270, -400, 110], [1480, -220, 110], [200, 1120, 190], [-360, -210, 100], [-890, 780, 60], [-690, 945, 90], [-180, 945, 100], [-800, 850, 60]] as const;
  dress(b, p, { things: ['pot_plant', 'barrel', 'flower_box', 'crate_small', 'bench', 'flower_box', 'sacks', 'apples'], often: 2.8, weeds: ['grass', 'shrub', 'grass', 'fern', 'grass'], green: 13, lamps: 0.7, wires: 3, coolers: 0, clear: near });

  // ---------------------------------------------------------------- signs
  const ink: RGB = [0.72, 0.18, 0.1], gold: RGB = [0.96, 0.86, 0.6];
  b.decal('letter:A', 1299, -590, A + 100, v3(-1, 0, 0), 64, 64, { tint: ink }); b.decal('letter:A', 1005, -261, A + 110, v3(0, -1, 0), 64, 64, { tint: ink }); b.decal('letter:B', -219, 850, D + 100, v3(1, 0, 0), 64, 64, { tint: ink }); b.decal('letter:B', 619, 690, D + 104, v3(-1, 0, 0), 64, 64, { tint: ink });
  b.decal('arrow:A', -781, 240, 130, v3(-1, 0, 0), 72, 42, { tint: ink }); b.decal('arrow:B', -1070, 299, 130, v3(0, -1, 0), 72, 42, { tint: ink });
  b.decal('sign:МҰРАЖАЙ', 200, 1188, D + 147.5, v3(0, -1, 0), 124, 22, { tint: gold }); b.decal('sign:КӨК БАЗАР', 545, 641, D + 163, v3(0, 1, 0), 110, 26, { tint: gold }); b.decal('sign:КӨК БАЗАР', 801, 740, D + 152, v3(1, 0, 0), 110, 26, { tint: gold }); b.decal('sign:КІТАПХАНА', 1299, -400, A + 148, v3(-1, 0, 0), 104, 26, { tint: gold }); b.decal('sign:БЕКЕТ', -1401, -300, 178, v3(-1, 0, 0), 92, 26, { tint: gold });

  // ---------------------------------------------------------------- game
  b.spawnGrid(TEAM.ATT, -1700, -40, 0, 0, 4, 3, 72); b.spawnGrid(TEAM.DEF, 1500, 900, D, 180, 4, 3, 72); b.buyZone(TEAM.ATT, -1960, -420, -20, -1400, 340, 260); b.buyZone(TEAM.DEF, 1240, 80, 70, 1880, 1060, 340);
  b.site('A', 780, -820, A, 1240, -440, A + 120); b.site('B', -60, 700, D, 480, 1080, D + 120);
  b.reverb('room', -280, -520, 0, 640, -60, 330); b.reverb('room', 420, -1080, 0, 640, -640, 330); b.reverb('hall', 380, 440, D, 800, 640, D + 160); b.reverb('room', 640, 640, D, 800, 810, D + 150); b.reverb('hall', 1300, -560, A, 1580, -260, A + 160); b.reverb('room', -640, 860, BEND, -220, 1040, D + 150);
  b.emitter('water', 200, 890, D + 40, 560, 0.7); b.emitter('water', -70, 146, M, 460, 0.45); b.emitter('birds', -800, 900, 180, 900, 0.7); b.emitter('birds', 1700, 400, 260, 900, 0.5); b.emitter('birds', -1800, 0, 220, 900, 0.5); b.emitter('wind', 900, -600, 300, 900, 0.3);

  // ---------------------------------------------------------------- names of places
  b.callout('Бекет ауласы', 'Двор станции', 'Station yard', -1960, -420, -1400, 340); b.callout('Бекет қақпасы', 'Ворота станции', 'Station gate', -1400, -400, -1120, -200); b.callout('Қиылыс', 'Перекрёсток', 'Crossroads', -1400, -60, -780, 300); b.callout('Кіші аула', 'Дворик', 'Small court', -1120, -520, -860, -200); b.callout('Тар көше', 'Переулок', 'Alley', -860, -520, -280, -60);
  b.callout('Алма көшесі', 'Яблоневая улица', 'Apple lane', -1000, 300, -220, 820); b.callout('Алма бағы', 'Яблоневый сад', 'Orchard', -960, 820, -640, 1000); b.callout('Қойма', 'Склад', 'Storehouse', -640, 860, -220, 1040); b.callout('Орта көше', 'Средняя улица', 'Middle street', -780, -60, 340, 160); b.callout('Сауда қақпасы', 'Торговые ворота', 'Trade gate', 340, -60, 420, 160); b.callout('Орта басы', 'Верх центра', 'Top middle', 420, -60, 980, 160);
  b.callout('Қысқа жол', 'Короткий путь', 'Short', 420, -260, 600, -60); b.callout('Ұзын жол', 'Длинный путь', 'Long', 980, -260, 1300, 60); b.callout('Балкон', 'Балкон', 'Balcony', 640, -620, 730, -430, F - 10); b.callout('A алаңы', 'Точка A', 'Site A', 420, -900, 1300, -260); b.callout('Шұңқыр', 'Яма', 'Pit', 640, -1120, 1080, -900); b.callout('Шеткі бұрыш', 'Дальний угол', 'Far corner', 1080, -1120, 1300, -900);
  b.callout('Пәтерлер', 'Квартиры', 'Flats', -280, -640, 640, -360); b.callout('Терезе', 'Окно', 'Window', 140, -360, 330, -60, F - 10); b.callout('Қара баспалдақ', 'Чёрный ход', 'Back stairs', 420, -1080, 640, -640); b.callout('Кітапхана', 'Библиотека', 'Library', 1300, -560, 1580, -260);
  b.callout('Арка көшесі', 'Улица за аркой', 'Arch street', 800, 160, 980, 880); b.callout('Көк базар', 'Зелёный базар', 'Green Bazaar', 380, 440, 800, 640); b.callout('Көк базар', 'Зелёный базар', 'Green Bazaar', 620, 640, 800, 820); b.callout('B алаңы', 'Точка B', 'Site B', -220, 640, 620, 1184); b.callout('Мұражай', 'Музей', 'Museum', -220, 1120, 620, 1300); b.callout('B көшесі', 'Улица к B', 'B street', 620, 880, 1440, 1060);
  b.callout('Қорғаныс ауласы', 'Двор защиты', 'Defence yard', 1240, 80, 1880, 880); b.callout('Қорғаныс ауласы', 'Двор защиты', 'Defence yard', 1440, 880, 1880, 1060); b.callout('Ауыл жолы', 'Проход', 'Passage', 980, 440, 1240, 600); b.callout('Оңтүстік көше', 'Южная улица', 'South lane', 1400, -260, 1560, 80);
  return b.finish();
}
