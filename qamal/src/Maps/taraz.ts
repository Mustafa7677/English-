/**
 * ТАРАЗ — a garden town of burnt clay below the mountains. Attackers come from a yard in the east: a ramp, a hall on the
 * upper floor of a palace and a stair from the middle lead to site A in the south, short steps, a market and flats to site
 * B in the north, and one window looks down the whole middle. People know such ways from classic shooters; plan,
 * proportions and buildings are our own, and no coordinates come from any other game.
 */
import { v3 } from '../Physics/vec.ts';
import { MapBuilder, type Skin } from './builder.ts';
import { dress } from './dress.ts';
import { arcade, balcony, column, dome, garland, screen, shade, type BuildStyle } from './kit.ts';
import { Plan } from './plan.ts';
import { TEAM, type MapData, type MapMeta } from './types.ts';

export const TARAZ_META: MapMeta = {
  id: 'taraz',
  name: { kk: 'Тараз', ru: 'Тараз', en: 'Taraz' },
  blurb: { kk: 'Тау бөктеріндегі баулы қала: хан сарайы, терезе қараған орта, базар мен пәтерлер.', ru: 'Город садов под горами: ханский дворец, середина под окном, базар и квартиры.', en: 'A garden town below the mountains: a palace, a middle under one window, a market and flats.' },
  theme: 'oasis', modes: ['deathmatch', 'practice'],
  env: {
    sunAz: 209, sunEl: 40, sunColor: [1, 0.84, 0.62], sunPower: 11.8, zenith: [0.17, 0.34, 0.66], horizon: [0.62, 0.67, 0.7], ground: [0.36, 0.32, 0.21], skyPower: 1.28, cloud: 0.3, cloudColor: [1, 0.96, 0.9],
    fogColor: [0.72, 0.72, 0.68], fogDensity: 0.00006, fogHeight: 520, dust: 0.35, exposure: 0.95, saturation: 1.08, warmth: 0.05, contrast: 1.07, skyline: 'mountains', skylineTint: [0.4, 0.45, 0.58], ambience: 'desert', birds: 0.7, wind: 0.4,
  },
};

const STONE: Skin = { mat: 'sandstone', tint: [0.99, 0.97, 0.93] };
const RED: Skin = { mat: 'brick', tint: [1.75, 1.04, 0.72], plinth: { h: 30, mat: 'sandstone', tint: [0.92, 0.88, 0.82] } };
const LIME: Skin = { mat: 'plaster', tint: [1.18, 1.13, 1.02], mat2: 'brick', wear: 0.2, plinth: { h: 38, mat: 'brick', tint: [1.5, 0.98, 0.72] } };
const OCHRE: Skin = { mat: 'plaster', tint: [1.18, 0.86, 0.48], mat2: 'adobe', wear: 0.24, plinth: { h: 32, mat: 'sandstone', tint: [0.94, 0.9, 0.84] } };
const ROSE: Skin = { mat: 'plaster', tint: [1.14, 0.74, 0.56], mat2: 'brick', wear: 0.28, plinth: { h: 34, mat: 'sandstone', tint: [0.96, 0.92, 0.86] } };
const MUD: Skin = { mat: 'adobe', tint: [1.34, 1.1, 0.86], mat2: 'brick', wear: 0.16, plinth: { h: 34, mat: 'brick', tint: [1.4, 1, 0.76] } };
const CARVED: Skin = { mat: 'carved', tint: [1.42, 0.94, 0.66], uvScale: 1.6, plinth: { h: 40, mat: 'sandstone', tint: [0.94, 0.9, 0.84] } };
const PAVE: Skin = { mat: 'pavers', tint: [1.02, 0.97, 0.88] }, COB: Skin = { mat: 'cobble', tint: [1.2, 1.12, 0.98] }, DIRT: Skin = { mat: 'dirt', tint: [1.45, 1.22, 0.94] }, STEP: Skin = { mat: 'sandstone', tint: [0.98, 0.94, 0.88] }, WOOD: Skin = { mat: 'wood', tint: [0.98, 0.8, 0.6] }, BED: Skin = { mat: 'dirt', tint: [0.8, 0.74, 0.6] };

const GREEN: [number, number, number][] = [[0.34, 0.62, 0.46], [0.42, 0.68, 0.5], [0.3, 0.52, 0.46]], BARE: [number, number, number][] = [[1.05, 0.86, 0.66], [0.86, 0.68, 0.52], [1.3, 1.04, 0.78]], BLUE: [number, number, number][] = [[0.36, 0.6, 0.74], [0.42, 0.7, 0.78]];
const roof: Skin = { mat: 'adobe', tint: [1.18, 1.02, 0.84], lm: 48 }, base = { floorH: 124, spacing: 128, clutter: 'desert' as const, roof };
const red: BuildStyle = { ...base, wall: RED, trim: { mat: 'brick', tint: [1.8, 1.16, 0.84] }, parapet: 26, cornice: 'dentil', window: { w: 42, h: 70, sill: 40, arch: 'round', fills: ['window', 'lattice', 'shutter'], frame: 'voussoir', tints: GREEN }, door: { w: 56, h: 108, arch: 'round', fill: 'door', frame: 'voussoir', tints: GREEN } };
const lime: BuildStyle = { ...base, wall: LIME, trim: { mat: 'sandstone', tint: [1.04, 0.98, 0.9] }, parapet: 22, cornice: 'tile', window: { w: 42, h: 62, sill: 42, fills: ['shutter', 'window', 'shutter'], frame: 'wood', tints: GREEN }, door: { w: 54, h: 100, fill: 'door', frame: 'wood', tints: GREEN } };
const ochre: BuildStyle = { ...base, wall: OCHRE, trim: { mat: 'sandstone', tint: [1.06, 0.98, 0.86] }, parapet: 28, cornice: 'step', window: { w: 40, h: 66, sill: 40, arch: 'pointed', fills: ['lattice', 'shutter'], frame: 'stone', tints: BLUE }, door: { w: 56, h: 108, arch: 'pointed', fill: 'door', frame: 'stone', tints: BLUE } };
const rose: BuildStyle = { ...base, wall: ROSE, trim: { mat: 'sandstone', tint: [1.04, 0.96, 0.88] }, parapet: 24, cornice: 'dentil', window: { w: 42, h: 64, sill: 42, fills: ['window', 'shutter', 'lattice'], frame: 'stone', tints: BARE }, door: { w: 54, h: 102, fill: 'door', frame: 'stone', tints: [...BARE, ...BLUE] } };
const mud: BuildStyle = { ...base, wall: MUD, trim: { mat: 'adobe', tint: [1.3, 1.1, 0.88] }, parapet: 24, cornice: 'beams', window: { w: 36, h: 54, sill: 46, fills: ['shutter', 'lattice'], frame: 'wood', tints: BARE }, door: { w: 54, h: 100, fill: 'door', frame: 'wood', tints: [...BARE, ...GREEN] } };
const fort: BuildStyle = { ...base, wall: { ...STONE, plinth: { h: 44, mat: 'sandstone', tint: [0.86, 0.82, 0.76] } }, trim: { mat: 'sandstone', tint: [1.04, 1, 0.92] }, parapet: 20, cornice: 'merlon', spacing: 230, window: { w: 20, h: 60, sill: 40, fills: ['grille'], frame: 'stone', tints: BARE }, door: { w: 56, h: 104, arch: 'low', fill: 'door', frame: 'stone', tints: BARE } };
const palace: BuildStyle = { ...base, wall: CARVED, trim: { mat: 'sandstone', tint: [1.06, 0.98, 0.88] }, parapet: 30, cornice: 'dentil', floorH: 176, spacing: 150, window: { w: 46, h: 86, sill: 54, arch: 'pointed', fills: ['lattice'], frame: 'stone', tints: BLUE }, door: { w: 60, h: 112, arch: 'pointed', fill: 'door', frame: 'stone', tints: BLUE } };

/** Heights: site A with the defenders' side, the lane in the middle, the upper floor of the palace, the flats, beds of the channels. */
const A = 64, M = -48, U = 192, F = 96, BEDS = -14;

export function buildTaraz(): MapData {
  const b = new MapBuilder(TARAZ_META), dark: Skin = { mat: 'brick', tint: [1.4, 1.02, 0.78], plinth: { h: 40, mat: 'sandstone', tint: [0.9, 0.86, 0.8] } }, p = new Plan(b, { wall: dark, floor: { mat: 'cobble', tint: [1.08, 1, 0.88] }, ceil: { mat: 'brick', tint: [1.3, 0.98, 0.78] } });
  const arch = { arch: 'pointed' as const, frame: 'stone' }, round = { arch: 'round' as const, frame: 'voussoir' }, white: Skin = { mat: 'plaster', tint: [1.08, 1.02, 0.9], mat2: 'brick', wear: 0.18, plinth: { h: 42, mat: 'wood', tint: [0.8, 0.62, 0.46] } }, tiles: Skin = { mat: 'floortile', tint: [1.02, 0.9, 0.76] };

  // ---------------------------------------------------------------- ground
  p.ground(1500, -320, 2000, 420, 0, DIRT).ground(1560, -660, 1740, -320, 0, PAVE).ground(960, -660, 1560, -480, 0, PAVE).slope(620, -660, 960, -480, 0, A, '-x', PAVE).ground(1120, -900, 1300, -660, 0, COB);
  p.ground(-700, -1040, 620, -440, A, PAVE).ground(-1060, -980, -700, -820, A, PAVE).ground(-1560, -1080, -1060, -400, A, DIRT).ground(-1400, -400, -1200, 60, A, PAVE).slope(-1400, 60, -1200, 340, 0, A, '-y', PAVE).ground(-1400, 340, -1200, 640, 0, COB);
  p.ground(-560, 0, 420, 190, M, PAVE).slope(420, 0, 760, 190, M, 0, '+x', PAVE).ground(760, -60, 1240, 240, 0, PAVE).ground(1240, 20, 1340, 180, 0, PAVE).ground(1400, 20, 1500, 180, 0, PAVE);
  p.steps(-420, -260, -280, 0, M, A, '-y', STEP).ground(-420, -440, -280, -260, A, PAVE).ground(-1200, -400, -800, -280, A, COB).steps(-20, 190, 120, 290, M, 0, '+y', STEP).ground(-560, 290, 120, 396, 0, COB).ground(-560, 396, -420, 420, 0, COB);
  p.ground(-860, 420, -40, 1032, 0, COB).ground(-860, 1032, -40, 1080, BEDS, BED).ground(900, 240, 992, 700, 0, COB).ground(992, 240, 1040, 700, BEDS, BED).ground(900, 700, 1760, 880, 0, PAVE).ground(1600, 420, 1760, 700, 0, PAVE);

  // ---------------------------------------------------------------- under roofs
  p.hall(1340, 20, 1400, 180, 0, 172, { arch: 'pointed', rise: 70, frame: 'voussoir', wall: STONE });
  // palace: up from the side court, through the great hall, out onto a balcony above site A
  p.hall(1080, -860, 1120, -740, 0, 124, { arch: 'pointed', rise: 52, frame: 'portal' }).stairway(780, -860, 1080, -740, 0, U, '-x', 132, { wall: white }).hall(660, -860, 780, -740, U, 140, { wall: white, floor: tiles, ceil: WOOD }).hall(680, -880, 770, -860, U, 116, { ...arch, rise: 40 }).hall(660, -1180, 1060, -880, U, 148, { wall: white, floor: tiles, ceil: WOOD }).hall(620, -1050, 660, -910, U, 124, { arch: 'pointed', rise: 54, frame: 'stone' });
  // the dark room behind site A and the room of the window
  p.hall(-560, -400, -420, -300, A, 124, { ...arch, rise: 40 }).hall(-760, -420, -560, -200, A, 144, { wall: MUD, ceil: WOOD }).hall(-690, -440, -590, -420, A, 124, { ...arch, rise: 40 }).hall(-800, -390, -760, -290, A, 122, { ...round, rise: 40 }).hall(-730, -200, -630, -180, A, 120, { frame: 'wood' }).hall(-780, -180, -600, 190, A, 136, { wall: white, floor: WOOD, ceil: WOOD }).hall(-600, 40, -560, 150, A + 40, 78, { frame: 'wood' });
  // market
  p.hall(-1200, 440, -1160, 560, 0, 132, { ...round, rise: 52 }).hall(-1160, 370, -900, 704, 0, 172, { wall: { ...MUD, tint: [1.4, 1.18, 0.92] }, floor: { mat: 'pavers', tint: [0.96, 0.88, 0.78] }, ceil: WOOD }).hall(-900, 430, -860, 540, 0, 128, { ...round, rise: 44 }).hall(-900, 596, -860, 690, 44, 86, { frame: 'wood' });
  // flats: up from the street, through two rooms, down onto site B by the balcony or by the stairs
  p.hall(860, 730, 900, 850, 0, 124, { ...arch, rise: 46 }).stairway(600, 730, 860, 850, 0, F, '-x', 132, { wall: white }).hall(300, 690, 600, 900, F, 136, { wall: white, floor: WOOD, ceil: WOOD }).hall(180, 740, 300, 840, F, 122, { wall: white, floor: WOOD, ceil: WOOD }).hall(0, 680, 180, 940, F, 136, { wall: { ...white, tint: [0.96, 1.02, 0.98] }, floor: WOOD, ceil: WOOD }).hall(-40, 730, 0, 860, F, 118, { frame: 'wood' });
  p.stairway(20, 520, 140, 680, 0, F, '+y', 128, { wall: white }).hall(0, 424, 160, 520, 0, 132, { wall: white, floor: tiles, ceil: WOOD }).hall(-40, 432, 0, 516, 0, 116, { ...arch, rise: 34 });

  // ---------------------------------------------------------------- houses: around the attackers
  p.house(2000, -640, 2280, 740, 300, red).house(1740, -940, 2000, -320, 270, lime).house(1760, 420, 2000, 1140, 320, ochre).house(1500, 420, 1600, 700, 250, rose).house(1240, 180, 1500, 700, 300, lime).house(1240, -320, 1500, 20, 280, ochre).house(1240, -480, 1560, -320, 240, red);
  p.house(1340, 20, 1400, 180, 214, fort, { e: { plain: true }, w: { plain: true } });
  p.house(1300, -940, 1740, -660, 290, rose).house(1120, -1160, 1300, -900, 260, mud).house(620, -1360, 1120, -660, 400, palace, { w: { doors: false, avoid: [[-1080, -860]] } });
  // site A: the tomb with its tent of brick stands on the south side
  p.house(-180, -1360, 360, -1040, 270, palace, { n: { ops: [{ at: 90, w: 128, h: 156, arch: 'pointed', rise: 76, fill: 'gate', frame: 'portal', tint: [0.4, 0.66, 0.6], depth: 10 }], avoid: [[-20, 200]], doors: false }, clutter: false }).house(-700, -1360, -180, -1040, 280, lime).house(360, -1360, 620, -1040, 310, ochre);
  // defenders
  p.house(-1060, -1360, -700, -980, 280, red).house(-1560, -1360, -1060, -1080, 320, ochre).house(-1840, -1080, -1560, -400, 290, lime).house(-1660, -400, -1400, 340, 310, rose).house(-1660, 340, -1400, 900, 260, mud).house(-1400, 640, -1200, 900, 280, lime).house(-1060, -820, -800, -400, 300, mud).house(-800, -820, -700, -440, 260, lime).house(-1200, -280, -800, 260, 310, red);
  // along the middle
  p.house(-800, -440, -560, 260, 310, ochre, { e: { doors: false } }).house(-560, -440, -420, 0, 250, rose).house(-280, -440, 160, 0, 270, lime).house(160, -440, 620, 0, 300, red).house(620, -480, 760, 0, 250, mud).house(760, -480, 1240, -60, 310, ochre);
  p.house(-860, 260, -560, 420, 270, lime).house(-560, 190, -300, 290, 230, red, { n: { doors: false } }).house(-300, 190, -20, 290, 260, ochre).house(120, 190, 420, 420, 280, mud).house(-420, 396, 120, 420, 150, lime, { s: { plain: true }, n: { plain: true }, w: { plain: true } }).house(420, 190, 760, 420, 240, lime).house(760, 240, 900, 420, 290, rose).house(1040, 240, 1240, 700, 260, mud);
  // flats, and around site B
  p.house(-40, 420, 380, 1080, 330, rose, { w: { doors: false, avoid: [[690, 900]] } }).house(380, 420, 900, 1080, 350, lime).house(900, 880, 1340, 1140, 280, red).house(1340, 880, 1760, 1140, 310, mud);
  p.house(-1200, 260, -860, 740, 280, red).house(-1200, 740, -860, 1080, 250, mud).house(-860, 1080, -440, 1340, 290, fort, { s: { doors: false } }).house(-440, 1080, -40, 1340, 280, ochre, { s: { doors: false } });
  p.build();

  // ---------------------------------------------------------------- landmarks
  const terra: Skin = { mat: 'carved', tint: [1.42, 0.94, 0.66] };
  dome(b, 90, -1200, 270, 124, { cone: true, drum: 104, h: 214, ribs: 16, mat: 'brick', tint: [1.7, 1.04, 0.74], base: terra, band: { mat: 'ceramic', tint: [0.9, 1.05, 1.02] } });
  // balconies: one above site A, one above site B, both open in front for whoever wants to jump down
  balcony(b, 620, -660, 620, -1360, 222, 418, U, 92, { roof: true, tint: [1.1, 0.88, 0.66], gap: [288, 352] }); for (const y of [-890, -1070]) column(b, 536, y, A, U - 6, 'wood', { tint: [1.05, 0.84, 0.64] });
  balcony(b, -40, 1080, -40, 420, 206, 366, F, 80, { tint: [1.1, 0.88, 0.66], gap: [254, 318] }); for (const y of [866, 722]) column(b, -112, y, 0, F - 6, 'wood', { tint: [1.05, 0.84, 0.64] });
  // arcade along the west side of the attackers' yard
  arcade(b, -860 + 96, 1030, -860 + 96, 760, 0, 150, 3, { sk: { mat: 'brick', tint: [1.7, 1.04, 0.74] }, t: 28, arch: 'round', spring: 78, col: 'pier' }); b.box(-860, 760, 150, -752, 1030, 164, { mat: 'plaster', tint: [1.1, 0.98, 0.8] }, { w: null, s: STONE, bottom: WOOD, top: roof, kind: 'roof' }); b.clip(-860, 760, 164, -752, 1030, 420);
  // water runs down from the mountains through open channels
  b.water(-860, 1032, -40, 1080, BEDS + 8, 8, [0.12, 0.34, 0.34], [0.3, 0]); b.water(992, 240, 1040, 700, BEDS + 8, 8, [0.12, 0.34, 0.34], [0, -0.3]);

  // ---------------------------------------------------------------- cover
  // a wall where the long street comes out at site A: from there one looked right through to the defenders' home
  screen(b, 474, -704, 504, -548, A, 124, palace);
  const crates = (z: number, ...list: (readonly [number, number, number?, number?])[]): void => { for (const [x, y, up = 0, yaw = 0] of list) b.prop('crate', x, y, z + up * 64, yaw); };
  // site A: three crates in the middle, one below the balcony, sandbags before the tomb, a stall for the corner
  crates(A, [-60, -700, 0, 0], [6, -700, 0, 3], [-28, -698, 1, 9], [-120, -640, 0, 0], [440, -980, 0, 0], [-520, -900, 0, 4], [300, -500, 0, 0]); b.prop('crate_small', 60, -752, A, 12); b.prop('sandbags', 240, -900, A, 30); b.prop('stall', -430, -1000, A, 180, { variant: 2 }); b.prop('cart', -280, -520, A, 14); b.prop('barrel', 590, -1010, A); b.prop('barrel', 566, -1016, A);
  crates(0, [1420, -510, 0, 0], [1000, -630, 0, 0]); b.prop('crate_small', 1048, -640, 0, 8); b.prop('stall', 1180, -512, 0, 0, { variant: 5 }); b.prop('sacks', 1270, -860, 0, 30);
  // the middle
  crates(M, [-520, 32, 0, 0], [-520, 32, 1, 6], [-452, 30, 0, 3], [168, 158, 0, 0]); b.prop('crate_small', -396, 20, M, 5); b.prop('cart', 210, 60, M, 100); b.prop('barrel', -100, 24, M); b.prop('barrel', -236, 306, 0); b.prop('barrel', -208, 304, 0); crates(0, [88, 366, 0, 0], [820, 206, 0, 0], [1200, -24, 0, 0], [1200, -24, 1, 8]); b.prop('sandbags', 900, 60, 0, 90); b.prop('barrel', 790, -36, 0);
  // site B
  crates(0, [-460, 720, 0, 0], [-394, 720, 0, 2], [-428, 722, 1, 8], [-100, 1000, 0, 0], [-820, 460, 0, 0], [-560, 960, 0, 0]); b.prop('crate_small', -470, 664, 0, 10); b.prop('well', -300, 900, 0, 20); b.prop('cart', -640, 640, 0, 200); b.prop('tree', -640, 830, 0, 40, { variant: 1, scale: 1.15 }); b.prop('bench', -200, 446, 0, 0); b.prop('sandbags', -200, 560, 0, 10); b.prop('stall', -640, 446, 0, 180, { variant: 0 });
  // yards and streets
  b.prop('yurt', 1890, 320, 0, 215); b.prop('well', 1610, -200, 0, 30); b.prop('cart', 1920, -240, 0, 140); for (const [x, y, s] of [[1972, 60, 1], [1974, 130, 0.9], [1972, -60, 1.1], [1530, 380, 1], [1530, 300, 0.9]] as const) b.prop('poplar', x, y, 0, x + y, { scale: s });
  b.prop('tree', -1480, -480, A, 80, { variant: 0, scale: 1.1 }); b.prop('well', -1120, -1020, A, 10); b.prop('stall', -1500, -900, A, 90, { variant: 4 }); for (const [x, y] of [[-1530, -640], [-1530, -720], [-1090, -440]] as const) b.prop('poplar', x, y, A, y, { scale: 1 });
  crates(A, [-1236, -200, 0, 0], [-820, -850, 0, 0]); crates(0, [-1366, 560, 0, 0]); b.prop('barrel', -1230, 620, 0); b.prop('sacks', -1370, 380, 0, 20); crates(0, [1300, 736, 0, 0], [1300, 736, 1, 10], [1660, 846, 0, 0], [932, 470, 0, 4]); b.prop('stall', 1080, 850, 0, 0, { variant: 3 }); b.prop('barrel', 1734, 520, 0);
  for (let i = 0; i < 6; i++) b.prop('poplar', -780 + i * 128, 1056, BEDS - 2, i * 70, { scale: 0.86 + (i % 3) * 0.1 }); for (let i = 0; i < 4; i++) b.prop('poplar', 1018, 300 + i * 112, BEDS - 2, i * 50, { scale: 0.9 });
  // rooms
  b.prop('rug_stack', 1010, -1140, U, 0); b.prop('table', 860, -1030, U, 0); b.prop('samovar', 860, -1030, U + 30, 0); for (const [x, y] of [[810, -1030], [910, -1030], [860, -980], [860, -1080]] as const) b.prop('cushion', x, y, U, x + y, { variant: Math.abs(x + y) % 3, solid: false }); b.prop('jar', 684, -1160, U, 0, { variant: 0, scale: 1.2 }); b.prop('jar', 1036, -910, U, 0, { variant: 2 });
  b.prop('shelf', -768, -20, A, 90); b.prop('table', -640, -120, A, 90); b.prop('crate_small', -622, 10, A, 6); b.prop('sacks', -740, -230, A, 0); b.prop('stall', -1030, 660, 0, 0, { variant: 1 }); b.prop('stall', -1120, 660, 0, 0, { variant: 4 }); b.prop('sacks', -930, 400, 0, 12); b.prop('crate', -1010, 480, 0, 4);
  b.prop('table', 460, 860, F, 0); b.prop('shelf', 584, 870, F, -90); b.prop('rug_stack', 330, 720, F, 90); b.prop('bench', 90, 920, F, 0); b.prop('crate_small', 24, 700, F, 5); b.prop('jar', 140, 440, 0, 0, { variant: 1 });
  for (const [x, y, z, v] of [[720, -800, U + 138, 1], [860, -1030, U + 146, 1], [760, -1130, U + 146, 0], [-660, -310, A + 142, 0], [-690, 20, A + 134, 0], [-1030, 480, 170, 1], [-1030, 620, 170, 1], [450, 790, F + 134, 0], [90, 820, F + 134, 0], [80, 470, 130, 0], [240, 790, F + 120, 0]] as const) b.prop('lamp_hang', x, y, z, 0, { variant: v, scale: 0.7 });

  // ---------------------------------------------------------------- shade, wires, wares
  shade(b, [v3(980, -480, 176), v3(1120, -480, 178), v3(1120, -660, 170), v3(980, -660, 168)], [0.62, 0.2, 0.13]); shade(b, [v3(-280, 0, 118), v3(-120, 0, 120), v3(-120, 190, 112), v3(-280, 190, 110)], [0.2, 0.44, 0.34]); shade(b, [v3(180, 0, 122), v3(330, 0, 124), v3(330, 190, 116), v3(180, 190, 114)], [0.76, 0.56, 0.2]);
  shade(b, [v3(1180, 880, 168), v3(1330, 880, 170), v3(1330, 700, 176), v3(1180, 700, 174)], [0.2, 0.44, 0.34]); shade(b, [v3(-1400, 180, 190), v3(-1400, 300, 172), v3(-1200, 300, 178), v3(-1200, 180, 196)], [0.62, 0.2, 0.13]); shade(b, [v3(-1000, -820, 226), v3(-880, -820, 226), v3(-880, -980, 220), v3(-1000, -980, 220)], [0.76, 0.56, 0.2]);
  const flags: [number, number, number][] = [[0.66, 0.2, 0.12], [0.2, 0.48, 0.36], [0.8, 0.58, 0.2], [0.82, 0.78, 0.68]]; garland(b, v3(-700, -640, 250), v3(-180, -1040, 256), 60, flags); garland(b, v3(620, -760, 300), v3(260, -1040, 262), 50, flags); garland(b, v3(-860, 560, 220), v3(-40, 470, 236), 60, flags); garland(b, v3(1500, 260, 230), v3(2000, 200, 240), 60, flags);
  balcony(b, 160, 0, 620, 0, 40, 180, 100, 38, { tint: [1.05, 0.84, 0.64] }); balcony(b, 1240, -60, 760, -60, 170, 330, 150, 40, { tint: [1.05, 0.84, 0.64], roof: true }); for (let i = 0; i < 3; i++) b.prop('rug_hang', -1130 + i * 70, 701, 146, 180, { variant: i });
  const near = [[1760, 50, 220], [-1300, -740, 200], [1100, -800, 110], [-350, -350, 110], [50, 330, 110], [-490, 400, 130], [-640, -470, 100], [-830, -340, 100], [-1230, 500, 110], [-830, 480, 100], [-830, 640, 90], [930, 790, 110], [-80, 474, 110], [560, -980, 130], [-90, 800, 120], [-500, 100, 110]] as const;
  dress(b, p, { things: ['pot_plant', 'barrel', 'jar', 'sacks', 'crate_small', 'pot_plant', 'bench', 'flower_box'], often: 3.2, weeds: ['grass', 'shrub', 'grass', 'fern'], green: 9, lamps: 0.7, wires: 5, coolers: 1.4, clear: near });

  // ---------------------------------------------------------------- signs
  const ink: [number, number, number] = [0.72, 0.18, 0.1], gold: [number, number, number] = [0.95, 0.86, 0.62];
  b.decal('letter:A', -699, -620, A + 100, v3(1, 0, 0), 64, 64, { tint: ink }); b.decal('letter:A', 240, -441, A + 100, v3(0, -1, 0), 60, 60, { tint: ink }); b.decal('letter:B', -560, 1079, 100, v3(0, -1, 0), 64, 64, { tint: ink }); b.decal('letter:B', -41, 600, 100, v3(-1, 0, 0), 60, 60, { tint: ink });
  b.decal('arrow:A', 1739, -480, 150, v3(-1, 0, 0), 72, 42, { tint: ink }); b.decal('arrow:B', 1601, 560, 160, v3(1, 0, 0), 72, 42, { tint: ink }); b.decal('arrow:<B', 30, 395, 92, v3(0, -1, 0), 72, 42, { tint: ink }); b.decal('sign:САРАЙ', 1121, -800, 206, v3(1, 0, 0), 84, 26, { tint: gold }); b.decal('sign:БАЗАР', -1201, 500, 178, v3(-1, 0, 0), 84, 26, { tint: gold });

  // ---------------------------------------------------------------- game
  b.spawnGrid(TEAM.ATT, 1720, 50, 0, 180, 4, 3, 72); b.spawnGrid(TEAM.DEF, -1260, -600, A, 0, 4, 3, 72); b.buyZone(TEAM.ATT, 1500, -320, -20, 2000, 420, 260); b.buyZone(TEAM.DEF, -1560, -1080, 40, -1060, -400, 320);
  b.site('A', -380, -960, A, 320, -540, A + 120); b.site('B', -740, 520, 0, -180, 980, 120);
  b.reverb('hall', 660, -1180, U, 1060, -880, U + 150); b.reverb('room', 620, -880, 0, 1120, -740, 340); b.reverb('room', -800, -440, A, -420, 190, 210); b.reverb('hall', -1200, 370, 0, -860, 704, 180); b.reverb('room', -40, 424, 0, 900, 940, 240);
  b.emitter('birds', 1750, 60, 220, 900, 0.5); b.emitter('birds', -600, 860, 200, 900, 0.6); b.emitter('birds', -1400, -700, 240, 800, 0.4); b.emitter('water', -450, 1050, 0, 520, 0.5); b.emitter('water', 1016, 470, 0, 460, 0.5); b.emitter('wind', 0, 100, 200, 900, 0.3);

  // ---------------------------------------------------------------- names of places
  b.callout('Шабуыл ауласы', 'Двор атаки', 'Attack yard', 1500, -320, 2000, 420); b.callout('A көшесі', 'Улица к A', 'A street', 960, -660, 1740, -320); b.callout('Сарай алды', 'У дворца', 'Palace court', 1120, -900, 1300, -660); b.callout('A көтерілмесі', 'Подъём на A', 'A ramp', 620, -660, 960, -480); b.callout('Хан сарайы', 'Дворец', 'Palace', 620, -1180, 1120, -720); b.callout('Балкон', 'Балкон', 'Balcony', 520, -1090, 620, -870, 180);
  b.callout('A алаңы', 'Точка A', 'Site A', -700, -1040, 620, -440); b.callout('Қақпа', 'Ворота', 'Gate', 1240, 20, 1500, 180); b.callout('Орта басы', 'Верх центра', 'Top middle', 760, -60, 1240, 240); b.callout('Орта', 'Центр', 'Middle', -560, 0, 760, 190); b.callout('Баспалдақ', 'Лестница', 'Stairs', -420, -440, -280, 0); b.callout('Қараңғы бөлме', 'Тёмная комната', 'Dark room', -800, -440, -420, -180); b.callout('Терезе', 'Окно', 'Window', -800, -180, -560, 190);
  b.callout('Қысқа жол', 'Короткий путь', 'Short', -560, 190, 120, 420); b.callout('Арық көшесі', 'Улица у арыка', 'Channel street', 900, 240, 1040, 700); b.callout('Пәтер көшесі', 'Улица к квартирам', 'Flats street', 900, 700, 1760, 880); b.callout('Солтүстік көше', 'Северная улица', 'North lane', 1600, 420, 1760, 700); b.callout('Пәтерлер', 'Квартиры', 'Flats', -40, 424, 900, 940); b.callout('Базар', 'Рынок', 'Market', -1200, 370, -860, 704); b.callout('B алаңы', 'Точка B', 'Site B', -860, 420, -40, 1080);
  b.callout('Қорғаныс ауласы', 'Двор защиты', 'Defence yard', -1560, -1080, -1060, -400); b.callout('Қорғаныс көшесі', 'Улица защиты', 'Defence street', -1060, -980, -700, -820); b.callout('Батыс көше', 'Западная улица', 'West street', -1400, -400, -1200, 640); b.callout('Тар көше', 'Переулок', 'Alley', -1200, -400, -800, -280);
  return b.finish();
}
