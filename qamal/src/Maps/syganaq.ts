/**
 * СЫҒАНАҚ — a brick town on the Syr Darya, once the seat of the White Horde. Attackers start at a caravan halt in the south.
 * The bazaar street climbs through the middle; the lane of the smiths leads to the court of a madrasa (site B, north-west),
 * the lane of the tanners to a caravanserai (site A, north-east). From the bazaar a hall of weavers opens to A and an old
 * cistern under the houses to B. Plan, proportions and buildings are our own.
 */
import type { RGB } from '../Models/meshKit.ts';
import { v3 } from '../Physics/vec.ts';
import { MapBuilder, type Skin } from './builder.ts';
import { dress } from './dress.ts';
import { arcade, balcony, column, dome, garland, minaret, shade, type BuildStyle } from './kit.ts';
import { Plan } from './plan.ts';
import { TEAM, type MapData, type MapMeta } from './types.ts';

export const SYGANAQ_META: MapMeta = {
  id: 'syganaq',
  name: { kk: 'Сығанақ', ru: 'Сыганак', en: 'Syganaq' },
  blurb: { kk: 'Сырдария бойындағы Ақ Орда қаласы: керуен сарай, медресе, базар көшесі, жер астындағы су қоймасы.', ru: 'Город Белой Орды на Сырдарье: караван-сарай, медресе, базарная улица и подземная цистерна.', en: 'A town of the White Horde on the Syr Darya: a caravanserai, a madrasa, a bazaar and a dark cistern.' },
  theme: 'steppe', modes: ['deathmatch', 'practice'],
  env: {
    sunAz: 118, sunEl: 34, sunColor: [1, 0.85, 0.64], sunPower: 11.4, zenith: [0.13, 0.32, 0.7], horizon: [0.66, 0.72, 0.76], ground: [0.38, 0.33, 0.24], skyPower: 1.3, cloud: 0.34, cloudColor: [1, 0.96, 0.9],
    fogColor: [0.74, 0.75, 0.73], fogDensity: 0.00005, fogHeight: 520, dust: 0.3, exposure: 0.92, saturation: 1.09, warmth: 0.03, contrast: 1.08, skyline: 'river', skylineTint: [0.46, 0.5, 0.48], ambience: 'desert', birds: 0.7, wind: 0.5,
  },
};

const FIRED: Skin = { mat: 'brick', tint: [1.62, 1.6, 1.18], plinth: { h: 36, mat: 'sandstone', tint: [0.96, 0.92, 0.85] } };
const CREAM: Skin = { mat: 'plaster', tint: [1.2, 1.08, 0.88], mat2: 'brick', wear: 0.22, plinth: { h: 38, mat: 'brick', tint: [1.6, 1.18, 0.78] } };
const WHITE: Skin = { mat: 'plaster', tint: [1.2, 1.17, 1.1], mat2: 'adobe', wear: 0.14, plinth: { h: 32, mat: 'plaster', tint: [0.5, 0.86, 0.9] } };
const HONEY: Skin = { mat: 'adobe', tint: [1.4, 1.1, 0.74], mat2: 'brick', wear: 0.16, plinth: { h: 34, mat: 'sandstone', tint: [0.92, 0.87, 0.8] } };
const CLAY: Skin = { mat: 'adobe', tint: [1.22, 0.9, 0.62], mat2: 'brick', wear: 0.26, plinth: { h: 30, mat: 'brick', tint: [1.4, 1, 0.68] } };
const PAVE: Skin = { mat: 'pavers', tint: [1.04, 0.97, 0.85] }, COB: Skin = { mat: 'cobble', tint: [1.22, 1.1, 0.92] }, DIRT: Skin = { mat: 'dirt', tint: [1.46, 1.22, 0.92] }, WOOD: Skin = { mat: 'wood', tint: [1, 0.82, 0.6] }, LIME: Skin = { mat: 'plaster', tint: [1.1, 1.03, 0.9], mat2: 'brick', wear: 0.16, plinth: { h: 44, mat: 'ceramic', tint: [0.72, 1.02, 1.06] } };
const TURQUOISE: RGB[] = [[0.4, 1.5, 2.1], [0.34, 1.24, 1.9], [0.56, 1.7, 2.1]], BARE: RGB[] = [[1.05, 0.84, 0.62], [0.84, 0.64, 0.46], [1.3, 1.04, 0.78]];
const roof: Skin = { mat: 'adobe', tint: [1.18, 1.02, 0.82], lm: 48 }, base = { floorH: 124, spacing: 132, clutter: 'village' as const, roof };
/** Brick with a band of glaze under the eaves: what the khans built. */
const fired: BuildStyle = { ...base, wall: FIRED, trim: { mat: 'brick', tint: [1.76, 1.72, 1.28] }, parapet: 26, cornice: 'tile', window: { w: 40, h: 72, sill: 42, arch: 'pointed', fills: ['lattice', 'shutter', 'lattice'], frame: 'stone', tints: TURQUOISE }, door: { w: 56, h: 112, arch: 'pointed', fill: 'door', frame: 'stone', tints: TURQUOISE } };
/** The court of the madrasa: two floors of niches, a cell behind each. */
const cells: BuildStyle = { ...fired, homely: true, floorH: 156, spacing: 116, clutter: 'none', window: { w: 66, h: 100, sill: 10, arch: 'pointed', fills: ['tiles', 'lattice'], frame: 'stone', tints: TURQUOISE }, door: { w: 58, h: 112, arch: 'pointed', fill: 'door', frame: 'stone', tints: TURQUOISE } };
/** The caravanserai: thick walls, battlements, few windows. */
const fort: BuildStyle = { ...base, wall: { ...FIRED, tint: [1.5, 1.42, 1], plinth: { h: 52, mat: 'sandstone', tint: [0.88, 0.83, 0.75] } }, trim: { mat: 'sandstone', tint: [1.04, 0.97, 0.87] }, parapet: 24, cornice: 'merlon', spacing: 190, window: { w: 30, h: 62, sill: 58, arch: 'pointed', fills: ['grille'], frame: 'stone', tints: BARE }, door: { w: 58, h: 112, arch: 'pointed', fill: 'door', frame: 'stone', tints: BARE } };
const cream: BuildStyle = { ...base, wall: CREAM, trim: { mat: 'brick', tint: [1.7, 1.26, 0.84] }, parapet: 24, cornice: 'dentil', window: { w: 42, h: 64, sill: 42, arch: 'round', fills: ['shutter', 'window', 'lattice'], frame: 'voussoir', tints: TURQUOISE }, door: { w: 54, h: 108, arch: 'round', fill: 'door', frame: 'voussoir', tints: [...BARE, ...TURQUOISE] } };
const white: BuildStyle = { ...base, wall: WHITE, trim: { mat: 'beam', tint: [1.2, 0.96, 0.72] }, parapet: 22, cornice: 'beams', window: { w: 42, h: 62, sill: 42, fills: ['shutter', 'window', 'shutter'], frame: 'wood', frameTint: [0.42, 0.8, 0.86], tints: TURQUOISE }, door: { w: 54, h: 104, fill: 'door', frame: 'wood', frameTint: [0.42, 0.8, 0.86], tints: TURQUOISE } };
const honey: BuildStyle = { ...base, wall: HONEY, trim: { mat: 'adobe', tint: [1.42, 1.14, 0.8] }, parapet: 26, cornice: 'step', window: { w: 38, h: 58, sill: 44, fills: ['lattice', 'shutter'], frame: 'wood', tints: BARE }, door: { w: 54, h: 104, fill: 'door', frame: 'wood', tints: BARE } };
const clay: BuildStyle = { ...base, wall: CLAY, trim: { mat: 'beam', tint: [1.1, 0.9, 0.7] }, parapet: 20, cornice: 'beams', window: { w: 36, h: 52, sill: 48, fills: ['shutter', 'grille'], frame: 'wood', tints: BARE }, door: { w: 54, h: 102, fill: 'door', frame: 'wood', tints: [...BARE, ...TURQUOISE] } };

/** Heights: the side of the defenders, the floor of the cistern, the rooms above the two sites. */
const T = 32, W = -128, U = 112;

export function buildSyganaq(): MapData {
  const vaulted: Skin = { mat: 'brick', tint: [1.5, 1.44, 1.06], plinth: { h: 40, mat: 'sandstone', tint: [0.92, 0.87, 0.8] } }, b = new MapBuilder(SYGANAQ_META), p = new Plan(b, { wall: vaulted, floor: { mat: 'pavers', tint: [0.98, 0.9, 0.78] }, ceil: { mat: 'brick', tint: [1.4, 1.34, 0.98] } });
  const arch = { arch: 'pointed' as const, frame: 'stone' }, portal = { arch: 'pointed' as const, frame: 'portal' }, damp: Skin = { mat: 'brick', tint: [0.92, 0.98, 0.82], plinth: { h: 30, mat: 'sandstone', tint: [0.6, 0.62, 0.56] } }, wet = { wall: damp, floor: { mat: 'cobble', tint: [0.72, 0.72, 0.66] } as Skin, ceil: { mat: 'brick', tint: [0.88, 0.92, 0.76] } as Skin }, tiles: Skin = { mat: 'floortile', tint: [1.04, 0.92, 0.76] };

  // ---------------------------------------------------------------- ground: the caravan halt, the roads to the west and to the east
  p.ground(176, -1888, 784, -1376, 0, DIRT).ground(176, -1376, 336, -1232, 0, DIRT).ground(-960, -1232, 336, -1040, 0, COB).ground(-960, -1040, -800, -800, 0, COB).ground(-1664, -992, -960, -800, 0, COB).ground(784, -1584, 1488, -1424, 0, DIRT);
  // the lane of the smiths and the court of the madrasa
  p.ground(-1664, -800, -1472, -560, 0, COB).ground(-1664, -560, -1216, -400, 0, COB).slope(-1408, -400, -1216, 96, 0, T, '+y', COB).ground(-1408, 96, -1216, 192, T, COB).ground(-1600, 256, -992, 768, T, PAVE);
  // the lane of the tanners and the court of the caravanserai
  p.ground(1232, -1424, 1488, -640, 0, DIRT).ground(912, -640, 1488, -448, 0, DIRT).ground(912, -448, 1168, 240, 0, DIRT).ground(784, 304, 1392, 816, 0, PAVE);
  // the bazaar street, and what lies behind it
  p.ground(-128, -1040, 128, 48, 0, PAVE).slope(-128, 304, 128, 400, 0, T, '+y', PAVE).ground(-128, 400, 384, 624, T, PAVE).ground(224, 624, 384, 880, T, PAVE);
  p.ground(96, 880, 1056, 1072, T, PAVE).ground(96, 1072, 352, 1168, T, PAVE).ground(-1136, 1104, 32, 1296, T, PAVE).ground(32, 1168, 352, 1296, T, PAVE).ground(-1136, 832, -944, 1104, T, PAVE).ground(96, 1296, 352, 1424, T, PAVE).ground(-96, 1424, 512, 2032, T, DIRT);

  // ---------------------------------------------------------------- under roofs
  p.hall(-1376, 192, -1248, 256, T, 168, { ...portal, rise: 62 }).hall(-1136, 768, -992, 832, T, 164, { ...arch, rise: 62 }).hall(960, 240, 1120, 304, 0, 180, { ...arch, rise: 70 }).stairway(816, 816, 976, 880, 0, T, '+y', 172, { flat: true });
  // where the ways cross: a dome over the street
  p.hall(-128, 48, 128, 72, 0, 190, { ...portal, rise: 92 }).hall(-128, 72, 128, 280, 0, 206, { wall: { ...vaulted, plinth: LIME.plinth } }).hall(-128, 280, 128, 304, 0, 190, { ...portal, rise: 92 }).cupola(0, 176, 88, { eye: 24, drum: 36, h: 96, tint: [0.66, 1.02, 1.06], base: FIRED });
  // weavers
  p.hall(128, 96, 464, 256, 0, 160, { ...arch, rise: 62, ribs: 5 }).hall(464, 96, 704, 560, 0, 184, { wall: LIME, floor: WOOD, ceil: WOOD }).cupola(584, 208, 48, { eye: 16, tint: [1.02, 1.02, 0.98], mat: 'plaster' }).cupola(584, 440, 48, { eye: 16, tint: [1.02, 1.02, 0.98], mat: 'plaster' }).hall(704, 416, 784, 560, 0, 144, { ...arch, rise: 56 });
  // the cistern: down from the bazaar, across the water, up into the court of the madrasa
  p.stairway(-416, 96, -128, 256, W, 0, '+x', 144, wet).stairway(-992, 336, -704, 496, W, T, '-x', 144, wet);
  p.hall(-624, 96, -496, 496, W, 128, wet).hall(-496, 96, -416, 272, W, 128, wet).hall(-704, 320, -624, 496, W, 128, wet).hall(-496, 272, -416, 496, W - 16, 144, wet).hall(-704, 96, -624, 320, W - 16, 144, wet).cupola(-560, 300, 52, { eye: 30, tint: [1.02, 1.02, 0.98], mat: 'plaster' });
  // the tower above the caravanserai, reached from the street of the defenders
  p.stairway(1056, 928, 1232, 1040, T, U, '+x', 136, { wall: LIME }).hall(1232, 928, 1552, 1040, U, 136, { wall: LIME, floor: tiles, ceil: WOOD }).hall(1432, 752, 1552, 928, U, 136, { wall: LIME, floor: tiles, ceil: WOOD }).hall(1416, 560, 1552, 752, U, 144, { wall: LIME, floor: tiles, ceil: WOOD }).hall(1392, 600, 1416, 712, U, 120, { ...arch, rise: 44 });
  // the upper room of the madrasa with its window, reached from the court
  p.hall(-1744, 288, -1600, 384, T, 148, { ...arch, rise: 50, along: 'x', wall: LIME }).stairway(-1744, 384, -1632, 592, T, T + U, '+y', 136, { wall: LIME }).hall(-1744, 592, -1624, 752, T + U, 132, { wall: LIME, floor: tiles, ceil: WOOD }).hall(-1624, 616, -1600, 728, T + U + 36, 84, { ...arch, rise: 40 });

  // ---------------------------------------------------------------- houses: around the caravan halt
  p.house(-80, -1888, 176, -1456, 260, honey).house(176, -2112, 480, -1888, 280, cream).house(480, -2112, 784, -1888, 250, clay).house(784, -1888, 1104, -1584, 270, white).house(1104, -1808, 1488, -1584, 300, honey).house(336, -1376, 784, -1040, 290, cream);
  // the road to the west
  p.house(-1248, -1440, -960, -992, 280, clay).house(-1888, -1248, -1248, -992, 260, honey).house(-1888, -992, -1664, -560, 300, cream).house(-1888, -560, -1664, -208, 250, clay).house(-960, -1456, -592, -1232, 290, white).house(-592, -1456, -224, -1232, 250, honey).house(-224, -1456, 176, -1232, 310, cream);
  p.house(-1472, -800, -1216, -560, 270, white).house(-1216, -800, -944, -400, 300, honey).house(-944, -800, -640, -480, 260, cream).house(-800, -1040, -400, -800, 270, clay);
  // the bazaar, west side
  p.house(-400, -1040, -128, -720, 300, white).house(-400, -720, -128, -400, 250, honey).house(-400, -400, -128, -48, 310, cream).house(-416, -48, -128, 336, 270, fired, { e: { doors: false } }).house(-416, 336, -128, 624, 300, white).house(-128, 624, 224, 880, 290, honey);
  p.house(-128, 48, 128, 304, 262, fired, { clutter: false });
  // the bazaar, east side
  p.house(128, -1040, 336, -720, 250, clay).house(128, -720, 400, -400, 300, cream).house(128, -400, 400, -48, 260, white).house(128, -48, 464, 400, 280, fired, { w: { doors: false } }).house(384, 400, 464, 880, 290, honey).house(464, 64, 784, 624, 260, fort, { e: { doors: false } }).house(464, 624, 784, 880, 290, fort);
  // the lane of the tanners
  p.house(784, -1424, 1056, -1040, 260, honey).house(1056, -1424, 1232, -1040, 300, clay).house(912, -1040, 1232, -640, 260, white).house(656, -752, 912, -448, 280, cream).house(656, -448, 912, 0, 300, honey).house(784, 0, 912, 304, 270, fort, { n: { doors: false } }).house(1488, -1616, 1712, -1104, 270, cream).house(1488, -1104, 1712, -640, 250, honey).house(1488, -640, 1712, -384, 290, white).house(1168, -448, 1488, -64, 260, clay).house(1168, -64, 1520, 304, 280, fort, { n: { doors: false } });
  // the caravanserai
  p.house(912, 240, 1168, 304, 290, fort, { s: { plain: true }, n: { plain: true } }).house(1392, 304, 1632, 528, 270, fort).house(1392, 528, 1632, 880, 430, fort, { w: { doors: false, avoid: [[580, 732]] }, clutter: false }).house(784, 816, 1392, 880, 280, fort, { n: { doors: false } }).house(1056, 880, 1632, 1088, 290, fort, { clutter: false });
  // the lane of the smiths and the madrasa
  p.house(-1664, -400, -1408, -64, 260, clay).house(-1632, -64, -1408, 256, 346, fired, { n: { style: cells, doors: false } }).house(-1408, 192, -1216, 256, 346, fired, { s: { plain: true }, n: { plain: true } }).house(-1216, -400, -944, -80, 260, cream).house(-1216, -80, -992, 256, 346, fired, { n: { style: cells, doors: false } });
  p.house(-1840, 240, -1632, 784, 346, cells, { clutter: false }).house(-1632, 256, -1600, 784, 346, cells, { e: { doors: false, avoid: [[600, 744]] }, clutter: false }).house(-1600, 768, -1216, 1088, 372, cells, { s: { plain: true, ops: [{ at: -1424, w: 144, h: 216, arch: 'pointed', rise: 88, fill: 'tiles', frame: 'portal', depth: 10 }] }, clutter: false }).house(-1216, 768, -944, 832, 346, fired).house(-992, 256, -704, 768, 346, cells, { w: { doors: false } }).house(-704, 64, -416, 560, 260, honey).house(-992, 64, -704, 256, 250, clay);
  // the street and the yard of the defenders
  p.house(-1216, 832, -1136, 1088, 270, fired).house(-1376, 1088, -1136, 1360, 280, white).house(-944, 832, -544, 1104, 300, cream).house(-544, 880, -144, 1104, 260, white).house(-144, 880, 96, 1104, 290, fired).house(32, 1104, 96, 1168, 290, fired, { clutter: false }).house(-1136, 1296, -736, 1536, 270, honey).house(-736, 1296, -416, 1536, 300, fired).house(-416, 1296, -96, 1616, 260, cream).house(-96, 1296, 96, 1424, 270, fired, { clutter: false });
  p.house(352, 1072, 704, 1424, 290, fired).house(704, 1072, 1056, 1312, 260, white).house(-336, 1616, -96, 2032, 280, white).house(512, 1424, 752, 2032, 270, cream).house(-96, 2032, 208, 2256, 290, honey).house(208, 2032, 512, 2256, 260, white);
  p.build();

  // ---------------------------------------------------------------- landmarks: the dome of the madrasa and its minaret, the tower of the caravanserai
  const glaze: RGB = [0.62, 1.02, 1.08];
  dome(b, -1408, 936, 372, 122, { drum: 64, h: 142, ribs: 28, tint: glaze, base: FIRED, band: { mat: 'ceramic', tint: [0.9, 1.06, 1.02] } }); minaret(b, -1728, 852, T, 560, 46, { tint: [1.12, 0.98, 0.8] });
  dome(b, 1512, 704, 430, 66, { drum: 70, h: 80, ribs: 16, tint: glaze, base: { mat: 'sandstone' }, band: { mat: 'ceramic', tint: [0.9, 1.06, 1.02] } });
  // the balcony of the tower, open in front for whoever wants to jump down
  balcony(b, 1392, 880, 1392, 528, 130, 318, U, 72, { roof: true, tint: [1.08, 0.86, 0.62], gap: [196, 252] }); for (const y of [742, 570]) column(b, 1328, y, 0, U - 6, 'wood', { tint: [1.04, 0.82, 0.6] });
  // a row of arches along the south side of the court of the caravanserai
  arcade(b, 1384, 392, 1200, 392, 0, 146, 2, { sk: FIRED, t: 26, arch: 'pointed', spring: 78, col: 'pier' }); b.box(1200, 304, 146, 1392, 392, 160, { mat: 'plaster', tint: [1.12, 1, 0.82] }, { s: null, e: null, bottom: WOOD, top: roof, kind: 'roof' }); b.clip(1200, 304, 160, 1392, 392, 420);
  // the cistern
  for (const [x0, y0, x1, y1] of [[-496, 272, -416, 496], [-704, 96, -624, 320]] as const) b.water(x0, y0, x1, y1, W - 5, 11, [0.05, 0.2, 0.22], [0.008, 0.012]); for (const [x0, y0, x1, y1] of [[-502, 266, -490, 496], [-490, 266, -416, 278], [-630, 96, -618, 326], [-704, 314, -630, 326]] as const) b.box(x0, y0, W - 16, x1, y1, W + 7, { mat: 'sandstone', tint: [0.7, 0.72, 0.62] }, { kind: 'kerb' }); for (const [x, y] of [[-500, 292], [-500, 384], [-500, 476], [-620, 116], [-620, 208], [-620, 300]] as const) column(b, x, y, W + 7, 0, 'stone', { r: 9, mat: 'sandstone', tint: [0.78, 0.76, 0.66] });

  // ---------------------------------------------------------------- cover: crates of 56 and of 72, never of a size over which one half sees
  const crates = (z: number, ...list: (readonly [number, number, 0 | 1, number?])[]): void => { for (const [x, y, big, yaw = 0] of list) b.prop('crate', x, y, z, yaw, { scale: big ? 1.125 : 0.875 }); };
  // site A: two crates in the middle, one towards the weavers, one towards the defenders; a camel, a trough
  crates(0, [1092, 596, 1, 0], [1027, 604, 0, 4], [844, 348, 1, 0], [1346, 780, 0, 0], [1040, 760, 0, 8]); b.prop('camel', 1216, 706, 0, 200, { variant: 2 }); b.prop('sacks', 1240, 470, 0, 24); b.prop('barrel', 806, 794, 0); b.prop('crate_small', 1130, 540, 0, 14); b.prop('rug_stack', 1350, 340, 0, 90); b.prop('jar', 1300, 332, 0, 0, { variant: 0, scale: 1.2 });
  // site B: the well, a cart, two crates in front of the stairs from the cistern, one below the window
  b.prop('well', -1392, 580, T, 24); b.prop('cart', -1256, 724, T, 184); crates(T, [-1130, 416, 1, 0], [-1134, 350, 0, 5], [-1300, 452, 1, 0], [-1524, 700, 1, 0], [-1562, 440, 0, 0]); b.prop('tree', -1440, 310, T, 60, { variant: 1, scale: 1.05 }); b.prop('bench', -1582, 560, T, 90); b.prop('jar', -1586, 270, T, 0, { variant: 1, scale: 1.2 });
  // the bazaar: stalls on both sides, a cart, crates before the dome
  for (const [x, y, v] of [[-96, -900, 0], [96, -760, 3], [96, -640, 5], [-96, -400, 1], [-96, -290, 4], [96, -170, 2]] as const) b.prop('stall', x, y, 0, x < 0 ? 90 : -90, { variant: v });
  b.prop('cart', 84, -500, 0, 86); crates(0, [-88, -660, 1, 0], [90, -352, 1, 3], [-92, -40, 0, 0]); b.prop('sacks', 96, -290, 0, 80); b.prop('barrel', -106, -596, 0); crates(T, [-88, 444, 1, 0], [-88, 516, 0, 4], [150, 590, 0, 0], [340, 440, 1, 0]); b.prop('stall', 60, 590, T, 180, { variant: 1 });
  // the lanes
  crates(0, [-1252, -500, 1, 0], [-1000, -832, 0, 5], [-320, -1076, 1, 0], [-250, -1072, 0, 3]); crates(T, [-1244, 160, 0, 0]); b.prop('barrel', -1390, -372, 1); b.prop('cart', -560, -1198, 0, 4); b.prop('camel', -1240, -836, 0, 4, { variant: 5 }); b.prop('sacks', -1110, -824, 0, 0);
  crates(0, [900, -1554, 0, 0], [1220, -1456, 0, 0], [1270, -1090, 1, 0], [1454, -780, 0, 0], [948, -484, 1, 0], [1136, -180, 0, 0], [948, 130, 1, 0], [944, 198, 0, 4]); b.prop('sandbags', 1302, -1240, 0, 4); b.prop('cart', 1126, -300, 0, 88); b.prop('barrel', 1150, 80, 0); b.prop('barrel', 1146, 48, 0);
  crates(T, [-1100, 980, 1, 0], [-980, 1132, 0, 0], [-500, 1260, 1, 0], [1010, 916, 1, 0], [128, 1040, 0, 5]); b.prop('stall', -300, 1136, T, 0, { variant: 4 }); b.prop('bench', 760, 1050, T, 0); b.prop('cart', 560, 918, T, 176);

  // ---------------------------------------------------------------- the trades: smiths in the west, tanners in the east, weavers between bazaar and caravanserai
  b.prop('forge', -1630, -700, 0, 90); b.prop('anvil', -1604, -772, 0, 60); b.box(-1664, -790, 132, -1576, -632, 138, WOOD, { w: null, bottom: WOOD, kind: 'roof' }); for (const y of [-784, -638]) column(b, -1584, y, 0, 132, 'wood', { tint: [1, 0.84, 0.64] }); b.emitter('fire', -1630, -700, 40, 460, 0.6); b.prop('barrel', -1646, -600, 0);
  b.prop('forge', -1546, -434, 0, 0, { variant: 1 }); b.prop('anvil', -1630, -458, 0, 200); b.emitter('fire', -1546, -434, 40, 420, 0.5);
  for (const [x, y, v] of [[1376, -488, 0], [1450, -486, 1], [1376, -562, 2], [1450, -560, 3]] as const) b.prop('vat', x, y, 0, x, { variant: v });
  for (const [x, y, yaw, v] of [[1252, -900, 90, 0], [1252, -790, 86, 2], [1470, -960, 94, 1], [932, -40, 88, 3], [1150, -420, 92, 0], [932, -230, 90, 2], [1086, -624, 2, 1]] as const) b.prop('hide_rack', x, y, 0, yaw, { variant: v });
  for (const [x, y, yaw, v] of [[676, 170, -90, 0], [676, 300, -90, 1], [492, 470, 90, 2]] as const) b.prop('loom', x, y, 0, yaw, { variant: v }); b.prop('rug_stack', 494, 380, 0, 90); b.prop('rug_stack', 494, 116, 0, 0); b.prop('rug_roll', 690, 388, 0, 0); b.prop('shelf', 482, 310, 0, 90); crates(0, [616, 240, 0, 0]); b.prop('table', 590, 122, 0, 0); for (let i = 0; i < 3; i++) b.prop('rug_hang', 180 + i * 110, 254, 138, 180, { variant: i }); for (let i = 0; i < 2; i++) b.prop('rug_hang', 230 + i * 120, 98, 138, 0, { variant: i + 3 });

  // ---------------------------------------------------------------- the caravan halt and the seat of the Horde
  b.prop('yurt', 288, -1776, 0, 150, { scale: 0.95 }); b.prop('camel', 720, -1798, 0, 96, { variant: 0 }); b.prop('camel', 560, -1412, 0, 184, { variant: 1 }); b.prop('camel', 560, -1859, 0, 180, { variant: 3 }); b.prop('cart', 214, -1580, 0, 88); b.prop('well', 440, -1428, 0, 10); b.prop('sacks', 744, -1650, 0, 90); b.prop('rug_stack', 752, -1604, 0, 90);
  b.prop('yurt', 28, 1908, T, 40); b.prop('yurt', 390, 1908, T, -40); b.prop('banner', 150, 1996, T, -90, { variant: 0 }); b.prop('banner', 268, 1996, T, -90, { variant: 0 }); b.prop('banner', 60, 1442, T, 90, { variant: 1 }); b.prop('banner', 388, 1442, T, 90, { variant: 1 }); b.prop('samovar', 208, 1960, T + 30, 0); b.prop('table', 208, 1960, T, 0); for (const [x, y] of [[172, 1922], [246, 1926], [208, 1910]] as const) b.prop('cushion', x, y, T, x, { variant: Math.abs(x) % 3, solid: false }); b.prop('cart', -50, 1500, T, 80); crates(T, [470, 1470, 1, 0], [472, 1540, 0, 5]);
  for (const [x, y, z, q] of [[762, -1864, 0, 1], [200, -1864, 0, 0.9], [486, 1640, T, 1], [-72, 1640, T, 0.95], [-1112, 1272, T, 0.9], [-880, 1126, T, 1], [440, 902, T, 0.95]] as const) b.prop('poplar', x, y, z - 1, x + y, { scale: q });

  // ---------------------------------------------------------------- rooms and lamps
  b.prop('rug_stack', 1530, 590, U, 90); b.prop('sacks', 1534, 860, U, 0); b.prop('jar', 1250, 1018, U, 0, { variant: 2 }); b.prop('shelf', 1540, 700, U, -90); b.prop('table', -1700, 720, T + U, 0); b.prop('jar', -1726, 610, T + U, 0, { variant: 3 });
  for (const [x, y, z, v] of [[-60, 112, 204, 1], [60, 112, 204, 1], [-60, 240, 204, 1], [60, 240, 204, 1], [296, 176, 158, 1], [584, 320, 182, 0], [744, 488, 142, 0], [-290, 176, 60, 0], [-560, 150, -2, 0], [-660, 410, -2, 1], [-850, 416, 90, 0], [1470, 660, U + 142, 1], [1400, 984, U + 134, 0], [1140, 984, U + 84, 0], [-1684, 670, T + U + 130, 1], [-1688, 480, T + 190, 0], [1040, 272, 178, 0], [-1312, 224, T + 166, 0], [-1064, 800, T + 162, 0], [896, 850, 168, 0]] as const) b.prop('lamp_hang', x, y, z, 0, { variant: v, scale: 0.7 });
  for (const [x, y, z] of [[-820, -820, 0], [190, -1300, 0], [338, 1190, T], [-1122, 1100, T], [370, 640, T]] as const) b.prop('lamp_post', x, y, z, 0, {});

  // ---------------------------------------------------------------- cloth over the street, pennants, balconies
  const cloth: RGB[] = [[0.2, 0.66, 0.72], [0.9, 0.64, 0.24], [0.82, 0.28, 0.17], [0.92, 0.86, 0.72]], over = (y: number, d: number, z: number, i: number, tilt = 10): void => shade(b, [v3(-128, y, z), v3(-128, y + d, z + 2), v3(128, y + d, z + tilt), v3(128, y, z + tilt - 2)], cloth[i % 4]!);
  over(-960, 130, 196, 1); over(-700, 150, 188, 0, -10); over(-460, 130, 200, 2); over(-250, 140, 192, 3, -8); shade(b, [v3(-1472, -700, 196), v3(-1472, -590, 194), v3(-1664, -590, 184), v3(-1664, -700, 186)], cloth[1]!); shade(b, [v3(-1408, -250, 206), v3(-1408, -120, 204), v3(-1216, -120, 194), v3(-1216, -250, 196)], cloth[0]!); shade(b, [v3(224, 700, 226), v3(224, 820, 226), v3(384, 820, 218), v3(384, 700, 218)], cloth[2]!);
  const flags: RGB[] = [[0.14, 0.58, 0.64], [0.84, 0.62, 0.22], [0.7, 0.2, 0.13], [0.84, 0.8, 0.7]]; garland(b, v3(176, -1500, 240), v3(784, -1660, 246), 60, flags); garland(b, v3(-128, 470, 270), v3(384, 560, 262), 46, flags); garland(b, v3(-96, 1640, 252), v3(512, 1560, 246), 60, flags); garland(b, v3(-1600, 420, 280), v3(-992, 620, 270), 60, flags); garland(b, v3(784, 700, 250), v3(1392, 460, 244), 60, flags); garland(b, v3(-700, -1232, 226), v3(-560, -1040, 236), 34, flags);
  balcony(b, 128, -400, 128, -720, 60, 200, 144, 40, { tint: [1.05, 0.84, 0.62], roof: true }); balcony(b, -128, -1040, -128, -720, 90, 240, 148, 40, { tint: [1.05, 0.84, 0.62] }); balcony(b, 912, 0, 912, -448, 120, 270, 146, 42, { tint: [1.05, 0.84, 0.62], roof: true });
  const near = [[-1500, 336, 110], [-1312, 180, 110], [-1312, 300, 120], [-1064, 860, 110], [-1064, 740, 110], [-1010, 416, 120], [820, 488, 120], [896, 780, 110], [896, 900, 110], [1040, 200, 120], [1040, 330, 120], [0, 20, 150], [0, 330, 150], [1030, 984, 110], [250, -1300, 110], [820, -1504, 110]] as const;
  dress(b, p, { things: ['pot_plant', 'barrel', 'jar', 'sacks', 'jar', 'pot_plant', 'bench', 'rug_roll'], often: 3, weeds: ['grass', 'shrub', 'grass', 'reeds'], green: 7, lamps: 0.7, wires: 1.2, coolers: 0, clear: near });

  // ---------------------------------------------------------------- signs
  const ink: RGB = [0.1, 0.42, 0.5], gold: RGB = [0.95, 0.86, 0.62];
  b.decal('letter:A', 785, 626, 120, v3(1, 0, 0), 64, 64, { tint: ink }); b.decal('letter:A', 1290, 815, 118, v3(0, -1, 0), 60, 60, { tint: ink }); b.decal('letter:B', -993, 570, T + 104, v3(-1, 0, 0), 64, 64, { tint: ink }); b.decal('letter:B', -1186, 257, T + 100, v3(0, 1, 0), 54, 54, { tint: ink });
  b.decal('arrow:<A', 1487, -1260, 150, v3(-1, 0, 0), 72, 42, { tint: ink }); b.decal('arrow:B', -1663, -900, 150, v3(1, 0, 0), 72, 42, { tint: ink }); b.decal('sign:БАЗАР', 0, 45, 214, v3(0, -1, 0), 84, 26, { tint: gold });
  b.decal('sign:МЕДРЕСЕ', -1312, 191, T + 230, v3(0, -1, 0), 104, 26, { tint: gold }); b.decal('sign:КЕРУЕН САРАЙ', 1040, 239, 212, v3(0, -1, 0), 140, 26, { tint: gold });

  // ---------------------------------------------------------------- game
  b.spawnGrid(TEAM.ATT, 552, -1604, 0, 90, 4, 3, 72); b.spawnGrid(TEAM.DEF, 208, 1660, T, -90, 4, 3, 72); b.buyZone(TEAM.ATT, 176, -1888, -20, 784, -1376, 260); b.buyZone(TEAM.DEF, -96, 1424, 0, 512, 2032, 320);
  b.site('A', 864, 360, 0, 1312, 760, 120); b.site('B', -1520, 312, T, -1072, 712, T + 120);
  b.reverb('hall', -128, 48, 0, 128, 304, 230); b.reverb('hall', 464, 96, 0, 704, 560, 200); b.reverb('room', 128, 96, 0, 464, 256, 180); b.reverb('tunnel', -992, 96, W - 20, -128, 496, 60); b.reverb('room', 1056, 560, T, 1552, 1040, 260); b.reverb('room', -1744, 288, T, -1600, 752, 280);
  b.emitter('birds', 480, -1700, 240, 900, 0.5); b.emitter('birds', -1400, 420, 240, 900, 0.6); b.emitter('birds', 200, 1700, 260, 900, 0.5); b.emitter('water', -560, 300, W, 520, 0.7); b.emitter('wind', 1360, -1000, 200, 900, 0.3); b.emitter('wind', -300, 1200, 220, 900, 0.3);

  // ---------------------------------------------------------------- names of places
  b.callout('Керуен тұрағы', 'Стоянка каравана', 'Caravan halt', 176, -1888, 784, -1376); b.callout('Керуен жолы', 'Караванный путь', 'Caravan road', 784, -1584, 1488, -1424); b.callout('Базар аяғы', 'Низ базара', 'Bottom of the bazaar', -128, -1376, 336, -1040); b.callout('Батыс жол', 'Западная дорога', 'West road', -1664, -1232, -128, -800);
  b.callout('Ұста көшесі', 'Улица кузнецов', 'Smiths\' lane', -1664, -800, -1216, 192); b.callout('Медресе қақпасы', 'Ворота медресе', 'Madrasa gate', -1376, 192, -1248, 256); b.callout('B алаңы', 'Точка B', 'Site B', -1600, 256, -992, 768); b.callout('Терезе', 'Окно', 'Window', -1744, 288, -1600, 752);
  b.callout('Тері илеушілер', 'Кожевники', 'Tanners', 912, -1424, 1488, 240); b.callout('Мұнара қақпасы', 'Ворота башни', 'Tower gate', 960, 240, 1120, 304); b.callout('A алаңы', 'Точка A', 'Site A', 784, 304, 1392, 816); b.callout('Мұнара', 'Башня', 'Tower', 1056, 560, 1552, 1040, U - 60);
  b.callout('Базар көшесі', 'Базарная улица', 'Bazaar street', -128, -1040, 128, 400); b.callout('Күмбез асты', 'Под куполом', 'Under the dome', -128, 48, 128, 304); b.callout('Базар төбесі', 'Верх базара', 'Top of the bazaar', -128, 400, 384, 624); b.callout('Тоқымашылар', 'Ткачи', 'Weavers', 128, 96, 784, 560); b.callout('Су қоймасы', 'Цистерна', 'Cistern', -992, 96, -128, 496, W - 20);
  b.callout('Орда алды', 'Перед ставкой', 'The Horde\'s yard', -96, 1296, 512, 2032); b.callout('Орда көшесі', 'Улица Орды', 'Horde street', -1136, 832, 1056, 1296); b.callout('Орда өткелі', 'Проход', 'Passage', 224, 624, 384, 880); b.callout('Артқы қақпа', 'Задние ворота', 'Back gate', -1136, 768, -992, 832); b.callout('Баспалдақ', 'Лестница', 'Steps', 816, 816, 976, 880);
  return b.finish();
}
