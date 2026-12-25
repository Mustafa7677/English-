/**
 * ОТЫРАР — a fortress town of clay on the edge of the sands. Three ways lead through it, as people know it from classic
 * shooters: a long street under the city wall, a sunken lane with a gate in the middle, dark rooms of a bath-house in the
 * west. Plan, proportions and buildings are our own; no coordinates come from any other game. Attackers in the south.
 */
import { v3 } from '../Physics/vec.ts';
import { MapBuilder, type Skin } from './builder.ts';
import { dress } from './dress.ts';
import { arcade, balcony, dome, garland, leaf, minaret, screen, shade, type BuildStyle } from './kit.ts';
import { Plan } from './plan.ts';
import { TEAM, type MapData, type MapMeta } from './types.ts';

export const OTYRAR_META: MapMeta = {
  id: 'otyrar',
  name: { kk: 'Отырар', ru: 'Отырар', en: 'Otyrar' },
  blurb: { kk: 'Құм шетіндегі саз қамал: ұзын көше, қақпалы сай, қараңғы монша.', ru: 'Глиняная крепость у песков: длинная улица, ворота в низине, тёмная баня.', en: 'A clay fortress by the sands: a long street, a gate in the hollow, a dark bath-house.' },
  theme: 'desert', modes: ['deathmatch', 'practice'],
  env: {
    sunAz: 236, sunEl: 48, sunColor: [1, 0.9, 0.72], sunPower: 12, zenith: [0.2, 0.36, 0.6], horizon: [0.72, 0.68, 0.58], ground: [0.46, 0.37, 0.25], skyPower: 1.3, cloud: 0.12, cloudColor: [1, 0.96, 0.88],
    fogColor: [0.84, 0.74, 0.58], fogDensity: 0.00008, fogHeight: 520, dust: 0.8, exposure: 0.92, saturation: 1.02, warmth: 0.08, contrast: 1.08, skyline: 'dunes', skylineTint: [0.8, 0.64, 0.44], ambience: 'desert', birds: 0.3, wind: 0.6,
  },
};

const STONE: Skin = { mat: 'sandstone', tint: [1.04, 0.99, 0.9] };
const FIRED: Skin = { mat: 'brick', tint: [1.5, 1.24, 0.96], plinth: { h: 26, mat: 'sandstone', tint: [0.94, 0.9, 0.84] } };
const MUD: Skin = { mat: 'adobe', tint: [1.3, 1.16, 0.94], mat2: 'brick', wear: 0.18, plinth: { h: 34, mat: 'brick', tint: [1.3, 1.1, 0.88] } };
const CLAY: Skin = { mat: 'plaster', tint: [1.06, 0.88, 0.64], mat2: 'brick', wear: 0.34, plinth: { h: 30, mat: 'sandstone', tint: [0.96, 0.9, 0.82] } };
const PALE: Skin = { mat: 'plaster', tint: [1.14, 1.04, 0.88], mat2: 'adobe', wear: 0.3, plinth: { h: 40, mat: 'sandstone' } };
const SAND: Skin = { mat: 'sand', tint: [1.04, 1, 0.94] }, PAVE: Skin = { mat: 'pavers', tint: [1.08, 1, 0.88] }, COB: Skin = { mat: 'cobble', tint: [1.35, 1.2, 0.98] }, DIRT: Skin = { mat: 'dirt', tint: [1.5, 1.3, 1.04] }, STEP: Skin = { mat: 'sandstone', tint: [1, 0.95, 0.87] }, WOOD: Skin = { mat: 'wood', tint: [1.05, 0.9, 0.74] };

const TURQ: [number, number, number][] = [[0.3, 0.72, 0.74], [0.36, 0.8, 0.72], [0.26, 0.56, 0.7]], OLD: [number, number, number][] = [[1.1, 0.96, 0.8], [0.9, 0.78, 0.66], [1.4, 1.2, 0.95]];
const base = { floorH: 124, spacing: 128, clutter: 'desert' as const };
const mud: BuildStyle = { ...base, wall: MUD, roof: { mat: 'adobe', tint: [1.15, 1.04, 0.88], lm: 48 }, trim: { mat: 'adobe', tint: [1.25, 1.14, 0.94] }, parapet: 24, cornice: 'beams', window: { w: 36, h: 54, sill: 46, fills: ['shutter', 'lattice', 'shutter'], frame: 'wood', tints: OLD }, door: { w: 54, h: 100, fill: 'door', frame: 'wood', tints: [...OLD, ...TURQ] } };
const clay: BuildStyle = { ...base, wall: CLAY, roof: { mat: 'adobe', tint: [1.15, 1.04, 0.88], lm: 48 }, trim: { mat: 'sandstone', tint: [1.02, 0.96, 0.86] }, parapet: 28, cornice: 'step', window: { w: 40, h: 66, sill: 40, arch: 'pointed', fills: ['lattice', 'shutter'], frame: 'stone', tints: TURQ }, door: { w: 56, h: 108, arch: 'pointed', fill: 'door', frame: 'stone', tints: TURQ } };
const pale: BuildStyle = { ...clay, wall: PALE, cornice: 'dentil', parapet: 22, window: { w: 38, h: 60, sill: 42, fills: ['shutter', 'window', 'lattice'], frame: 'wood', tints: TURQ }, door: { w: 54, h: 100, fill: 'door', frame: 'wood', tints: TURQ } };
const fired: BuildStyle = { ...clay, wall: FIRED, trim: { mat: 'brick', tint: [1.6, 1.34, 1.04] }, cornice: 'step', window: { w: 44, h: 72, sill: 40, arch: 'pointed', fills: ['lattice', 'lattice', 'window'], frame: 'voussoir', tints: OLD } };
const fort: BuildStyle = { ...base, wall: { ...STONE, plinth: { h: 44, mat: 'sandstone', tint: [0.86, 0.82, 0.75] } }, roof: { mat: 'adobe', tint: [1.15, 1.04, 0.88], lm: 48 }, trim: { mat: 'sandstone', tint: [1.06, 1, 0.9] }, parapet: 20, cornice: 'merlon', spacing: 230, window: { w: 20, h: 60, sill: 40, fills: ['grille'], frame: 'stone', tints: OLD }, door: { w: 56, h: 104, arch: 'low', fill: 'door', frame: 'stone', tints: OLD } };
const stone: BuildStyle = { ...fort, cornice: 'tile', parapet: 26, spacing: 150, window: { w: 40, h: 74, sill: 40, arch: 'pointed', fills: ['lattice'], frame: 'stone', tints: [[1.2, 1.05, 0.85]] } };

/** Height of the attackers' side, of the lane in the middle, of site A, of the pit and the channel. */
const T = 64, M = -64, A = 96, PIT = -120;

export function buildOtyrar(): MapData {
  const b = new MapBuilder(OTYRAR_META), dark: Skin = { mat: 'brick', tint: [1.3, 1.12, 0.9], plinth: { h: 40, mat: 'sandstone', tint: [0.9, 0.86, 0.8] } }, p = new Plan(b, { wall: dark, floor: { mat: 'cobble', tint: [1.1, 1, 0.88] }, ceil: { mat: 'brick', tint: [1.2, 1.04, 0.84] } });
  const arch = { arch: 'pointed' as const, frame: 'stone' }, gate = { arch: 'low' as const, rise: 18, frame: 'voussoir', wall: STONE }, bath = { mat: 'plaster', tint: [0.86, 0.95, 0.9], mat2: 'brick', wear: 0.3, plinth: { h: 52, mat: 'ceramic', tint: [0.9, 1, 1.05] } } satisfies Skin;

  // ---------------------------------------------------------------- ground
  p.ground(-700, -1900, 300, -1480, T, SAND).ground(-1100, -1760, -700, -1560, T, PAVE).ground(-1100, -1560, -900, -1060, T, SAND);
  p.ground(-260, -1480, -40, -1240, T, PAVE).slope(-260, -1240, -40, -760, M, T, '-y', PAVE).ground(-260, -760, 140, -460, M, PAVE).ground(-260, -460, 20, 380, M, PAVE).ground(-260, 428, 20, 760, M, PAVE).slope(-260, 760, 20, 1000, M, 0, '+y', PAVE);
  p.steps(20, -460, 140, -332, M, 0, '+y', STEP).ground(20, -332, 140, 240, 0, COB).ground(20, 240, 400, 420, 0, COB).steps(400, 240, 560, 420, 0, A, '+x', STEP);
  p.ground(300, -1800, 1080, -1600, T, PAVE).slope(860, -1600, 1080, -1340, 0, T, '-y', PAVE).ground(800, -1340, 1100, -1040, 0, SAND);
  p.ground(1160, -1240, 1420, -1000, PIT, DIRT).slope(1160, -1000, 1420, -740, PIT, 0, '+y', DIRT).ground(1160, -740, 1420, 560, 0, SAND).slope(1160, 560, 1420, 860, 0, A, '+y', PAVE);
  p.ground(560, 860, 1420, 1080, A, PAVE).ground(560, 240, 1060, 860, A, PAVE).ground(560, 1080, 760, 1260, A, PAVE).slope(360, 1080, 560, 1260, 0, A, '+x', PAVE).ground(-260, 1000, 360, 1480, 0, SAND).ground(-260, 1560, 360, 1960, 0, PAVE);
  p.steps(-420, 560, -260, 700, M, 0, '-x', STEP).ground(-660, 560, -420, 700, 0, COB).ground(-1500, 120, -700, 1000, 0, SAND);

  // ---------------------------------------------------------------- under roofs
  p.hall(-186, 380, -54, 428, M, 156, { arch: 'pointed', rise: 60, frame: 'voussoir', wall: STONE });
  // the gates of the citadel
  for (const x of [-90, 190]) p.hall(x - 80, 1480, x + 80, 1560, 0, 164, { arch: 'pointed', rise: 64, frame: 'voussoir', wall: STONE, floor: PAVE });
  // gatehouse at the start of the long street
  p.hall(920, -1040, 1048, -1016, 0, 132, gate).hall(880, -1016, 1120, -560, 0, 158, { wall: PALE, floor: PAVE, ceil: WOOD }).hall(1120, -716, 1160, -588, 0, 132, gate);
  // bath-house, and through the dark to site B
  p.hall(-1080, -1060, -960, -1020, T, 124, { arch: 'pointed', rise: 50, frame: 'portal' }).hall(-1280, -1020, -820, -620, T, 176, { wall: bath, floor: { mat: 'floortile', tint: [0.95, 1, 0.98] }, ceil: { mat: 'plaster', tint: [0.9, 0.96, 0.9] } }).cupola(-1050, -820, 104, { eye: 30, tint: [1, 1, 1], drum: 20 }).hall(-1240, -620, -1120, -580, T, 116, { arch: 'pointed', rise: 46 });
  p.hall(-1260, -580, -1100, -220, T, 136, { arch: 'round', rise: 56, ribs: 3 }).stairway(-1260, -220, -1100, -28, 0, T, '-y', 136).hall(-1260, -28, -1100, 96, 0, 136).hall(-1240, 96, -1120, 120, 0, 124, { ...arch, rise: 50 });
  p.hall(-820, -860, -780, -740, T, 116, { arch: 'pointed', rise: 46 }).stairway(-780, -860, -560, -740, M, T, '-x', 124).hall(-560, -860, -440, -580, M, 124).hall(-440, -700, -260, -580, M, 124, { arch: 'low', rise: 16, frame: 'stone' });
  // doors and window of site B
  p.hall(-700, 572, -660, 688, 0, 132, gate).hall(-460, 1080, -260, 1200, 0, 120, { ...arch, rise: 46 }).hall(-660, 860, -460, 1220, 0, 136, { wall: CLAY, floor: { mat: 'floortile', tint: [1, 0.92, 0.8] }, ceil: WOOD }).hall(-700, 876, -660, 984, 44, 88, { frame: 'wood' });
  // karez: an old water channel under the houses, from the excavation to the lane; higher before the stairs, where whoever climbs them already stands on the first ones
  p.hall(620, -1180, 1160, -1084, PIT, 100, { arch: 'round', rise: 36, ribs: 6, frame: 'stone' }).hall(524, -1180, 620, -604, PIT, 100).hall(236, -700, 524, -604, PIT, 132, { arch: 'round', rise: 36, ribs: 4 }).stairway(140, -700, 236, -604, PIT, M, '-x', 128, { frame: 'stone' });

  // ---------------------------------------------------------------- houses: around the attackers
  p.house(-1360, -1900, -1100, -1560, 330, clay).house(-1100, -1960, -700, -1760, 300, mud).house(-1360, -1560, -1100, -1060, 280, pale).house(-900, -1560, -700, -1060, 310, fired).house(-700, -2140, -200, -1900, 300, pale).house(-200, -2140, 300, -1900, 360, clay);
  p.house(300, -2000, 700, -1800, 290, mud).house(700, -2040, 1080, -1800, 350, fired).house(1080, -1860, 1420, -1340, 300, clay).house(300, -1600, 860, -1340, 320, pale).house(-700, -1480, -260, -1060, 290, clay).house(-40, -1480, 300, -1100, 340, fired);
  p.house(-40, -1100, 140, -760, 250, mud).house(300, -1340, 800, -1040, 270, clay).house(1100, -1340, 1160, -1040, 200, fort);
  // along the lane
  p.house(-700, -1060, -260, -460, 220, fired).house(-700, -460, -260, -60, 250, pale).house(-700, -60, -260, 560, 210, clay).house(140, -1040, 780, -460, 230, clay).house(140, -460, 560, -100, 280, mud).house(140, -100, 560, 240, 240, pale);
  p.house(-260, 380, 20, 428, 170, fort, { s: { plain: true }, n: { plain: true } });
  // the long street under the city wall
  p.house(780, -1040, 1160, -480, 250, fired).house(820, -480, 1160, -100, 290, clay).house(560, -100, 1160, 240, 320, mud).house(1160, -1340, 1420, -1240, 210, fort).house(1420, -1340, 1700, -700, 260, fort).house(1420, -700, 1720, -60, 300, fort).house(1420, -60, 1720, 560, 300, fort).house(1420, 560, 1720, 1080, 340, fort).house(1060, 240, 1160, 860, 250, fort);
  // site A
  p.house(20, 420, 360, 1000, 260, fired).house(360, 420, 560, 860, 330, pale).house(360, 860, 560, 1080, 300, clay).house(760, 1080, 1100, 1480, 330, stone, { s: { ops: [{ at: 930, w: 128, h: 158, arch: 'pointed', rise: 76, fill: 'gate', frame: 'portal', tint: [0.5, 0.85, 0.9], depth: 10 }], avoid: [[830, 1030]], doors: false }, clutter: false }).house(1100, 1080, 1420, 1480, 300, clay).house(360, 1260, 760, 1480, 330, mud);
  // the defenders' square
  p.house(-700, 1000, -260, 1480, 280, mud).house(-260, 1480, 360, 1560, 236, fort, { s: { doors: false, avoid: [[-170, 270]] }, n: { doors: false, avoid: [[-170, 270]] } });
  // and the citadel behind it, where they start: two gates lead out of it
  p.house(-700, 1480, -260, 1960, 300, stone, { e: { doors: false } }).house(360, 1480, 760, 1960, 320, clay).house(-260, 1960, 60, 2200, 340, fired).house(60, 1960, 360, 2200, 290, pale);
  // site B
  p.house(-700, 700, -260, 1000, 250, pale).house(-700, 560, -660, 700, 190, fort).house(-1500, 1000, -1100, 1300, 300, clay, { s: { doors: false } }).house(-1100, 1000, -700, 1300, 260, mud).house(-1800, 120, -1500, 560, 280, mud).house(-1800, 560, -1500, 1000, 320, pale, { e: { avoid: [[590, 710]] } }).house(-1500, -560, -1060, 120, 270, fired).house(-1060, -560, -700, 120, 240, clay).house(-1360, -1060, -700, -560, 270, fired);
  p.build();

  // ---------------------------------------------------------------- landmarks
  // mausoleum beside site A: its dome tells the way from everywhere
  dome(b, 930, 1270, 330, 96, { drum: 60, h: 128, ribs: 24 }); for (const x of [800, 1060]) minaret(b, x, 1130, 330, 210, 24);
  // one leaf of the gate in the middle is shut, and behind the open one stands a wall, as in the gates of old fortresses: nobody looks through from one home to the other
  leaf(b, -186, 404, M, 68, 152, 0, [1.05, 0.9, 0.72]); leaf(b, -56, 404, M, 64, 104, 97, [1.05, 0.9, 0.72]); screen(b, -152, 540, 20, 570, M, 160, fort);
  // a battlement between the short way and the lane: one looks and shoots through its embrasures, but goes round to come down
  b.wall(20, 380, 20, 80, 0, 100, { t: 16, out: STONE, endA: true, endB: true, openings: [55, 150, 245].map((at) => ({ at, w: 62, h: 50, sill: 40 })), kind: 'battlement' });
  for (let y = 86; y < 352; y += 48) b.box(20, y, 100, 36, y + 28, 122, STONE, { bottom: null, kind: 'merlon' });
  // arcades of the caravanserai at site B
  const col: Skin = { mat: 'brick', tint: [1.5, 1.26, 1] };
  arcade(b, -1500 + 92, 1000, -1500 + 92, 640, 0, 150, 3, { sk: col, t: 28, arch: 'pointed', spring: 70, col: 'pier' }); b.box(-1500, 640, 150, -1380, 1000, 164, { mat: 'plaster', tint: [1.05, 0.92, 0.74] }, { n: null, w: null, s: STONE, bottom: WOOD, top: { mat: 'adobe', lm: 48 }, kind: 'roof' }); b.clip(-1500, 640, 164, -1380, 1000, 420);
  // site B: a raised corner with a stair, the well in the middle of the yard
  b.box(-1380, 760, 0, -1120, 1000, 40, { mat: 'sandstone', tint: [1, 0.95, 0.86] }, { n: null, top: { mat: 'floortile', tint: [1, 0.92, 0.78] }, kind: 'platform' }); b.stairs(-1120, 820, -1060, 940, 0, 40, '-x', STEP, { under: 0 });
  // bath-house: the warm stone under the dome, benches along the walls, pillars
  b.box(-1100, -870, T, -1000, -770, T + 22, { mat: 'marble', tint: [1, 0.98, 0.94] }, { top: { mat: 'ceramic', tint: [1.1, 1.1, 1.1] }, kind: 'slab' });
  for (const [x, y] of [[-1200, -940], [-900, -940], [-1200, -700], [-900, -700]] as const) b.box(x - 18, y - 18, T, x + 18, y + 18, T + 176, { ...bath, plinth: { h: 60, mat: 'ceramic', tint: [0.9, 1, 1.05] } }, { top: null, bottom: null, kind: 'pillar' });
  b.box(-1280, -1020, T, -1100, -992, T + 20, { mat: 'marble', tint: [0.95, 0.94, 0.9] }, { s: null, w: null, kind: 'bench' }); b.box(-848, -1020, T, -820, -900, T + 20, { mat: 'marble', tint: [0.95, 0.94, 0.9] }, { s: null, e: null, kind: 'bench' });
  // water still runs in the channel
  b.water(620, -1180, 1160, -1084, PIT + 5, 5, [0.12, 0.3, 0.3], [-0.25, 0]); b.water(524, -1180, 620, -604, PIT + 5, 5, [0.12, 0.3, 0.3], [0, 0.2]); b.water(236, -700, 524, -604, PIT + 5, 5, [0.12, 0.3, 0.3], [-0.2, 0]);

  // ---------------------------------------------------------------- cover
  const crates = (z: number, ...list: (readonly [number, number, number?, number?])[]): void => { for (const [x, y, up = 0, yaw = 0] of list) b.prop('crate', x, y, z + up * 64, yaw); };
  // lane: the box beside the catwalk with a small one as a step, cover behind the gate
  crates(M, [-14, 40, 0, 0], [-14, 40, 0, 0]); b.props.pop(); b.prop('crate_small', -14, -10, M, 6); crates(M, [-226, -500, 0, 4]); b.prop('barrel', -240, 250, M); b.prop('barrel', -214, 262, M); b.prop('cart', -60, 640, M, 82); b.prop('sandbags', -40, 700, M, 90); b.prop('crate_long', 84, -735, M, 2); b.prop('crate_small', 104, -737, M + 40, 14);
  // long street
  b.prop('stall', 1208, -250, 0, 90, { variant: 5 }); crates(0, [1384, 330, 0, 0], [1384, 396, 0, 3], [1384, 360, 1, 10], [1196, 520, 0, 0]); b.prop('crate_long', 1196, 140, 0, 90); b.prop('barrel', 1396, -420, 0); b.prop('barrel', 1392, -392, 0); b.prop('sandbags', 1290, -690, 0, 0); crates(0, [912, -760, 0, 0], [912, -760, 1, 8], [1086, -980, 0, 0]);
  crates(0, [836, -1300, 0, 0], [836, -1300, 1, 14]); b.prop('barrel', 1076, -1310, 0);
  // site A
  crates(A, [700, 520, 0, 0], [766, 520, 0, 0], [734, 516, 1, 6], [980, 760, 0, 0], [980, 330, 0, 45]); b.prop('crate_small', 744, 470, A, 10); b.prop('cart', 880, 610, A, 24); b.prop('sandbags', 1040, 960, A, 90); b.prop('barrel', 1396, 1050, A); b.prop('barrel', 1366, 1056, A); b.prop('stall', 640, 1000, A, 0, { variant: 2 }); crates(A, [596, 280, 0, 0]);
  crates(0, [370, 270, 0, 0]); b.prop('barrel', 330, 262, 0);
  // site B
  crates(0, [-1010, 420, 0, 0], [-1010, 486, 0, 0], [-1010, 452, 1, 5], [-944, 440, 0, 3], [-760, 160, 0, 0], [-1460, 420, 0, 0], [-1460, 420, 1, 12]); crates(40, [-1200, 960, 0, 0], [-1340, 800, 0, 0]); b.prop('well', -820, 380, 0, 15); b.prop('cart', -1220, 560, 0, 200); b.prop('crate_small', -728, 930, 0, 4); b.prop('crate_small', -728, 964, 0, -6); b.prop('stall', -900, 960, 0, 0, { variant: 0 }); b.prop('sacks', -1440, 180, 0, 20);
  // squares
  b.prop('yurt', -560, -1760, T, 200); b.prop('cart', 150, -1790, T, 30); b.prop('stall', 210, -1560, T, 180, { variant: 3 }); b.prop('palm', -640, -1540, T, 40, { variant: 1 }); b.prop('palm', 240, -1860, T, 100, { variant: 3 }); b.prop('lamp_post', -406, -1520, T); b.prop('lamp_post', 130, -1520, T);
  b.prop('well', 220, 1120, 0, 40); b.prop('stall', -200, 1330, 0, 90, { variant: 1 }); b.prop('stall', 324, 1372, 0, -90, { variant: 4 }); b.prop('palm', -224, 1430, 0, 10, { variant: 2 }); b.prop('palm', 320, 1040, 0, 70, { variant: 0 }); b.prop('lamp_post', -120, 1040, 0); b.prop('lamp_post', 50, 1456, 0);
  // the citadel: the tent of the guard, what was carried in from the market, fire wood
  b.prop('yurt', 236, 1838, 0, 230); b.prop('cart', -204, 1650, 0, 96); b.prop('stall', -228, 1850, 0, 90, { variant: 2 }); b.prop('palm', -214, 1926, 0, 60, { variant: 3 }); b.prop('palm', 330, 1596, 0, 200, { variant: 1 }); b.prop('lamp_post', 50, 1584, 0); crates(0, [-60, 1926, 0, 4], [6, 1922, 0, -5], [-28, 1926, 1, 9]);
  b.prop('palm', -760, 230, 0, 120, { variant: 4 }); b.prop('palm', 1380, -1200, PIT, 50, { variant: 1, scale: 0.8 }); b.prop('palm', 1390, 90, 0, 210, { variant: 3 });
  // the excavation: jars that came out of the ground, boards, baskets
  b.prop('jar', 1200, -1200, PIT, 0, { variant: 0, scale: 1.3 }); b.prop('jar', 1240, -1214, PIT, 0, { variant: 1 }); b.prop('jar', 1330, -1200, PIT, 40, { variant: 2, scale: 1.2 }); b.prop('pallet', 1370, -1060, PIT, 12); b.prop('sacks', 1392, -1130, PIT, 80); b.prop('barrel', 1190, -1030, PIT);
  // halls
  b.prop('shelf', -640, 1180, 0, 90); b.prop('table', -560, 1180, 0, 0); b.prop('rug_stack', -490, 900, 0, 0); b.prop('table', 1090, -900, 0, 90); b.prop('shelf', 900, -620, 0, 90); b.prop('jar', -1250, -650, T, 0, { variant: 1 }); b.prop('jar', -846, -640, T, 0, { variant: 2, scale: 0.8 });
  for (const [x, y, z, v] of [[-1190, -500, T + 128, 0], [-1190, -300, T + 128, 0], [-1180, 40, 134, 1], [-500, -720, M + 122, 0], [-350, -640, M + 122, 0], [1000, -900, 156, 1], [1000, -680, 156, 1], [-560, 1100, 134, 0], [-1220, -960, T + 174, 1], [-880, -680, T + 174, 1]] as const) b.prop('lamp_hang', x, y, z, 0, { variant: v, scale: 0.7 });
  for (const [x, y] of [[1000, -1132], [760, -1132], [572, -1000], [572, -780]] as const) b.prop('bulb', x, y, PIT + 98, 0); b.prop('bulb', 400, -652, PIT + 130, 0);

  // ---------------------------------------------------------------- shade, wires, wares
  shade(b, [v3(-260, -1000, 176), v3(-40, -1000, 200), v3(-40, -880, 198), v3(-260, -880, 174)], [0.72, 0.26, 0.15]); shade(b, [v3(-260, -120, 118), v3(140, -120, 176), v3(140, 0, 174), v3(-260, 0, 120)], [0.16, 0.42, 0.46], 24); shade(b, [v3(-260, 560, 108), v3(20, 560, 130), v3(20, 660, 128), v3(-260, 660, 110)], [0.75, 0.55, 0.2]);
  shade(b, [v3(1160, -80, 190), v3(1420, -80, 200), v3(1420, 60, 198), v3(1160, 60, 192)], [0.62, 0.52, 0.36], 22); shade(b, [v3(-1100, -1420, 196), v3(-900, -1420, 206), v3(-900, -1290, 204), v3(-1100, -1290, 194)], [0.16, 0.42, 0.46]); shade(b, [v3(120, 240, 176), v3(300, 240, 178), v3(300, 420, 186), v3(120, 420, 182)], [0.72, 0.26, 0.15]);
  garland(b, v3(-260, 1180, 210), v3(360, 1240, 230), 50, [[0.7, 0.2, 0.12], [0.14, 0.45, 0.5], [0.78, 0.58, 0.2], [0.8, 0.76, 0.66]]); garland(b, v3(560, 900, 290), v3(1100, 1080, 280), 60, [[0.14, 0.45, 0.5], [0.78, 0.58, 0.2], [0.7, 0.2, 0.12]]);
  balcony(b, 140, 240, 140, -100, 70, 210, 130, 40, { tint: [1.2, 1.05, 0.9] }); balcony(b, -260, -460, -260, -60, 120, 270, 96, 40, { tint: [1.25, 1.06, 0.88] }); balcony(b, -40, -1100, -40, -1480, 130, 280, 200, 42, { tint: [1.25, 1.06, 0.88] });
  for (let i = 0; i < 4; i++) b.prop('rug_hang', 896 + i * 66, -563, 140, 180, { variant: i });
  const near = [[-150, -1660, 190], [-1020, -1080, 110], [-150, -500, 120], [980, -1080, 110], [1200, -650, 110], [-740, 630, 120], [-740, 930, 90], [-1180, 180, 110], [150, 1300, 150], [80, -652, 110], [1130, -1132, 90], [-300, 1140, 100], [200, 330, 60], [-90, 1520, 150], [190, 1520, 150], [-20, 1760, 190]] as const;
  dress(b, p, { things: ['jar', 'barrel', 'pot_plant', 'sacks', 'crate_small', 'jar', 'bench', 'pot_plant'], often: 3.2, weeds: ['grass', 'grass', 'shrub'], green: 5, lamps: 0.7, wires: 5, coolers: 1.6, clear: near });

  // ---------------------------------------------------------------- signs
  const red: [number, number, number] = [0.75, 0.2, 0.12], gold: [number, number, number] = [0.95, 0.86, 0.62];
  b.decal('letter:A', 1059, 640, A + 96, v3(-1, 0, 0), 64, 64, { tint: red }); b.decal('letter:A', 1161, 700, 120, v3(1, 0, 0), 60, 60, { tint: red }); b.decal('letter:B', -1499, 240, 112, v3(1, 0, 0), 60, 60, { tint: red }); b.decal('letter:B', -701, 410, 116, v3(-1, 0, 0), 60, 60, { tint: red });
  b.decal('arrow:<A', 135, -1481, 170, v3(0, -1, 0), 72, 42, { tint: red }); b.decal('arrow:<B', -600, -1481, 168, v3(0, -1, 0), 72, 42, { tint: red }); b.decal('sign:МОНША', -1020, -1061, T + 182, v3(0, -1, 0), 84, 26, { tint: gold }); b.decal('sign:КЕРУЕН САРАЙ', -701, 630, 160, v3(-1, 0, 0), 110, 24, { tint: gold });

  // ---------------------------------------------------------------- game
  b.spawnGrid(TEAM.ATT, -160, -1660, T, 90, 4, 3, 72); b.spawnGrid(TEAM.DEF, -20, 1690, 0, -90, 4, 3, 72); b.buyZone(TEAM.ATT, -700, -1900, 40, 300, -1480, 300); b.buyZone(TEAM.DEF, -260, 1000, -20, 360, 1960, 260);
  b.site('A', 620, 320, A, 1020, 800, A + 120); b.site('B', -1380, 340, 0, -860, 900, 120);
  b.reverb('hall', -1280, -1020, T, -820, -620, 260); b.reverb('tunnel', -1260, -580, 0, -1100, 120, 210); b.reverb('tunnel', -780, -860, M, -260, -580, 190); b.reverb('tunnel', 140, -1180, PIT, 1160, -604, -10); b.reverb('room', 880, -1016, 0, 1120, -560, 160); b.reverb('room', -660, 860, 0, -460, 1220, 140);
  b.emitter('wind', 1290, 0, 160, 900, 0.5); b.emitter('birds', 100, 1240, 220, 900, 0.4); b.emitter('birds', -1100, 560, 200, 800, 0.35); b.emitter('water', 572, -900, PIT + 10, 460, 0.6); b.emitter('drip', -1050, -820, T + 40, 420, 0.5);

  // ---------------------------------------------------------------- names of places
  b.callout('Шабуыл ауласы', 'Двор атаки', 'Attack yard', -700, -1900, 300, -1480); b.callout('Батыс көше', 'Западная улица', 'West street', -1100, -1760, -700, -1560); b.callout('Монша көшесі', 'Банная улица', 'Bath street', -1100, -1560, -900, -1060); b.callout('Монша', 'Баня', 'Bath-house', -1280, -1060, -780, -580); b.callout('Қараңғы өткел', 'Тёмный проход', 'Dark passage', -1260, -580, -1100, 120);
  b.callout('Төменгі өткел', 'Нижний проход', 'Lower passage', -780, -860, -260, -580); b.callout('Еңіс', 'Спуск', 'Slope', -260, -1480, -40, -760); b.callout('Сай', 'Низина', 'Hollow', -260, -760, 140, -460); b.callout('Орта жол', 'Центр', 'Middle', -260, -460, 20, 380); b.callout('Қақпа', 'Ворота', 'Gate', -260, 380, 20, 428); b.callout('Қақпа арты', 'За воротами', 'Behind the gate', -260, 428, 20, 1000);
  b.callout('Жоғарғы жол', 'Верхний ход', 'Upper way', 20, -460, 140, 240); b.callout('Қысқа жол', 'Короткий путь', 'Short', 20, 240, 560, 420); b.callout('Шығыс көше', 'Восточная улица', 'East street', 300, -1800, 1080, -1340); b.callout('Шығыс аула', 'Восточный двор', 'East yard', 800, -1340, 1100, -1040); b.callout('Күзет үйі', 'Караульня', 'Gatehouse', 880, -1040, 1160, -560);
  b.callout('Кәріз', 'Кяриз', 'Karez', 140, -1180, 1160, -604, -400, -10); b.callout('Қазба', 'Раскоп', 'Excavation', 1160, -1240, 1420, -740); b.callout('Ұзын көше', 'Длинная улица', 'Long street', 1160, -740, 1420, 560); b.callout('A баурайы', 'Подъём на A', 'A ramp', 1160, 560, 1420, 1080); b.callout('A алаңы', 'Точка A', 'Site A', 560, 240, 1060, 1260); b.callout('A алаңы', 'Точка A', 'Site A', 1060, 860, 1160, 1080); b.callout('Күмбез көшесі', 'Улица мавзолея', 'Tomb street', 360, 1080, 560, 1260);
  b.callout('Қорғаныс алаңы', 'Площадь защиты', 'Defence square', -260, 1000, 360, 1500); b.callout('Ішкі қамал', 'Цитадель', 'Citadel', -260, 1500, 360, 1960); b.callout('Баспалдақ', 'Ступени', 'Steps', -420, 560, -260, 700); b.callout('B есігі', 'Двери B', 'B doors', -700, 560, -420, 700); b.callout('Терезе', 'Окно', 'Window', -700, 860, -260, 1220); b.callout('B алаңы', 'Точка B', 'Site B', -1500, 120, -700, 1000);
  return b.finish();
}
