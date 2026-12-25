/**
 * САРАЙ — an original caravan city on the edge of the desert. Layout, proportions and buildings are our
 * own; no coordinates come from any other game. Coordinates in HU, Z up, attackers in the south.
 */
import { BOX_FACES, brushFromPoly } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3 } from '../Physics/vec.ts';
import { MapBuilder, type Opening, type Skin } from './builder.ts';
import { balcony, building, column, dome, facade, garland, gateway, minaret, moulding, shade, surf, vault, wire, type BuildStyle } from './kit.ts';
import { TEAM, type MapData, type MapMeta } from './types.ts';

export const SARAI_META: MapMeta = {
  id: 'sarai',
  name: { kk: 'Сарай', ru: 'Сарай', en: 'Sarai' },
  blurb: {
    kk: 'Керуен жолындағы ескі қала: күмбезді базар, көгілдір қақпалар, күн қыздырған аулалар.',
    ru: 'Старый город на караванном пути: купольный базар, бирюзовые порталы, раскалённые дворы.',
    en: 'An old caravan city: a domed bazaar, turquoise portals and sun-baked courtyards.',
  },
  theme: 'desert',
  modes: ['league', 'competitive', 'casual', 'deathmatch', 'armsrace', 'practice', 'wingman'],
  env: {
    sunAz: 222, sunEl: 41, sunColor: [1, 0.86, 0.66], sunPower: 11.5,
    zenith: [0.16, 0.33, 0.62], horizon: [0.62, 0.63, 0.6], ground: [0.42, 0.33, 0.22], skyPower: 1.25,
    cloud: 0.22, cloudColor: [1, 0.95, 0.88],
    fogColor: [0.78, 0.68, 0.54], fogDensity: 0.00006, fogHeight: 500, dust: 0.5,
    exposure: 0.95, saturation: 1.08, warmth: 0.05, contrast: 1.07,
    skyline: 'dunes', skylineTint: [0.72, 0.56, 0.4],
    ambience: 'desert', birds: 0.5, wind: 0.45,
  },
};

const STONE: Skin = { mat: 'sandstone', tint: [1, 0.98, 0.94] };
const ADOBE: Skin = { mat: 'adobe', tint: [1.24, 1.16, 1.02], mat2: 'brick', wear: 0.12, plinth: { h: 30, mat: 'sandstone', tint: [0.92, 0.9, 0.86] } };
const CREAM: Skin = { mat: 'plaster', tint: [1.0, 0.9, 0.72], mat2: 'brick', wear: 0.26, plinth: { h: 34, mat: 'sandstone' } };
const WHITE: Skin = { mat: 'plaster', tint: [1.12, 1.08, 1.0], mat2: 'adobe', wear: 0.24, plinth: { h: 30, mat: 'sandstone', tint: [0.95, 0.93, 0.9] } };
const BLUE: Skin = { mat: 'plaster', tint: [0.46, 0.72, 0.8], mat2: 'adobe', wear: 0.34, plinth: { h: 38, mat: 'plaster', tint: [0.28, 0.45, 0.52] } };
const OCHRE: Skin = { mat: 'plaster', tint: [1.04, 0.7, 0.42], mat2: 'brick', wear: 0.3, plinth: { h: 32, mat: 'sandstone' } };
const BLUES: [number, number, number][] = [[0.42, 0.85, 1.1], [0.36, 0.95, 0.95], [0.55, 0.8, 1.3]], WOODY: [number, number, number][] = [[1.1, 1, 0.9], [1.5, 1.3, 1.05], [0.8, 0.75, 0.7]];

const base = { floorH: 124, spacing: 118, clutter: 'desert' as const };
const adobe: BuildStyle = {
  ...base, wall: ADOBE, roof: { mat: 'adobe', tint: [1.1, 1.02, 0.9], lm: 48 }, trim: { mat: 'adobe', tint: [1.2, 1.12, 1] }, parapet: 26, cornice: 'beams',
  window: { w: 38, h: 58, sill: 44, fills: ['lattice', 'shutter', 'window'], frame: 'wood', tints: WOODY },
  door: { w: 52, h: 98, fill: 'door', frame: 'wood', tints: [...BLUES, ...WOODY] },
};
const cream: BuildStyle = {
  ...base, wall: CREAM, roof: { mat: 'adobe', tint: [1.1, 1.02, 0.9], lm: 48 }, trim: { mat: 'sandstone', tint: [1, 0.97, 0.92] }, parapet: 30, cornice: 'step', quoins: true,
  window: { w: 40, h: 72, sill: 36, arch: 'pointed', fills: ['shutter', 'lattice', 'window'], frame: 'stone', tints: BLUES },
  door: { w: 54, h: 108, arch: 'pointed', fill: 'door', frame: 'stone', tints: BLUES },
};
const white: BuildStyle = {
  ...base, wall: WHITE, roof: { mat: 'adobe', tint: [1.15, 1.08, 0.96], lm: 48 }, trim: { mat: 'sandstone', tint: [1.05, 1.02, 0.98] }, parapet: 22, cornice: 'dentil',
  window: { w: 40, h: 64, sill: 40, fills: ['shutter', 'shutter', 'window'], frame: 'wood', tints: BLUES },
  door: { w: 52, h: 100, fill: 'door', frame: 'wood', tints: BLUES },
};
const blue: BuildStyle = { ...white, wall: BLUE, cornice: 'beams', window: { ...white.window, fills: ['lattice', 'shutter'], tints: WOODY }, door: { ...white.door, tints: WOODY } };
const ochre: BuildStyle = { ...cream, wall: OCHRE, cornice: 'step', window: { ...cream.window, arch: 'round', frame: 'stone' } };
const stone: BuildStyle = {
  ...cream, wall: { ...STONE, mat2: undefined }, trim: { mat: 'sandstone', tint: [1.04, 1, 0.95] }, cornice: 'tile', quoins: false, parapet: 34,
  window: { w: 46, h: 80, sill: 36, arch: 'pointed', fills: ['lattice'], frame: 'stone', tints: WOODY },
};
const far: BuildStyle = { ...adobe, clutter: 'none', cornice: 'none', spacing: 170, wall: { ...ADOBE, lm: 32, plinth: undefined } };

const PAVE: Skin = { mat: 'pavers' }, SAND: Skin = { mat: 'sand' }, COB: Skin = { mat: 'cobble', tint: [1.3, 1.18, 1] }, TILE: Skin = { mat: 'floortile', tint: [1.05, 0.95, 0.8] };

export function buildSarai(): MapData {
  const b = new MapBuilder(SARAI_META);

  // ---------------------------------------------------------------- outdoor ground
  b.floor(-900, -1900, 200, -1300, 0, SAND);
  b.floor(-1480, -1640, -900, -1440, 0, PAVE);
  b.floor(-1660, -1640, -1480, -1200, 0, PAVE);
  b.ramp(-1660, -1200, -1480, -700, 0, 48, '+y', PAVE);
  b.floor(-1660, -700, -1480, -560, 48, PAVE);
  b.floor(-1760, -560, -1240, -120, 48, COB);
  b.floor(-1240, -260, -1100, -120, 48, COB);
  b.floor(-460, -1300, -240, -1100, 0, PAVE);
  b.ramp(-460, -1100, -240, -700, 0, 32, '+y', PAVE);
  b.floor(-460, -700, -240, -520, 32, PAVE);
  b.floor(200, -1700, 1000, -1500, 0, PAVE);
  b.floor(1000, -1700, 1200, -900, 0, PAVE);

  // ---------------------------------------------------------------- south-west quarter
  building(b, -1980, -1900, -1400, -1640, -16, 300, cream, { n: { auto: true, ground: 0 }, s: null, w: null, e: null });
  building(b, -1400, -1900, -900, -1640, -16, 236, blue, { n: { auto: true, ground: 0 }, s: null, w: null, e: { auto: true, ground: 0 } });
  building(b, -1980, -1640, -1660, -1120, -16, 276, adobe, { e: { auto: true, ground: 0 }, n: 'plain', s: null, w: null });
  building(b, -1980, -1120, -1660, -560, -16, 340, white, { e: { auto: true, ground: 0 }, n: { auto: true, ground: 48 }, s: 'plain', w: null });
  building(b, -1480, -1440, -900, -1040, -16, 288, ochre, { w: { auto: true, ground: 0 }, s: { auto: true, ground: 0 }, e: { auto: true, ground: 0 }, n: 'plain' });
  building(b, -1480, -1040, -1240, -560, -16, 246, adobe, { w: { auto: true, ground: 0 }, n: { auto: true, ground: 48 }, s: null, e: 'plain' });
  building(b, -1240, -1040, -900, -560, -16, 246, white, { w: 'plain', n: 'plain', s: null, e: 'plain' }, { clutter: true });
  building(b, -1240, -560, -1100, -260, -16, 262, blue, { w: { auto: true, ground: 48 }, n: { ops: [], auto: true, ground: 48 }, s: 'plain', e: null });

  // attackers' yard surroundings
  building(b, -1000, -2140, -420, -1900, -16, 262, adobe, { n: { auto: true, ground: 0 }, s: null, w: null, e: 'plain' });
  building(b, -420, -2140, 320, -1900, -16, 330, cream, { n: { auto: true, ground: 0 }, s: null, w: 'plain', e: null });
  building(b, 200, -1900, 820, -1700, -16, 250, white, { n: { auto: true, ground: 0 }, w: { auto: true, ground: 0 }, s: null, e: null });
  building(b, 820, -1900, 1400, -1700, -16, 330, ochre, { n: { auto: true, ground: 0 }, w: 'plain', s: null, e: null });
  building(b, 1200, -1700, 1500, -1260, -16, 280, adobe, { w: { auto: true, ground: 0 }, s: null, n: 'plain', e: null });
  building(b, 1200, -1260, 1500, -900, -16, 230, blue, { w: { auto: true, ground: 0 }, s: 'plain', n: null, e: null });
  building(b, 200, -1500, 640, -1000, -16, 304, cream, { s: { auto: true, ground: 0 }, w: { auto: true, ground: 0 }, n: 'plain', e: 'plain' });
  building(b, 640, -1500, 1000, -900, -16, 252, adobe, { s: { auto: true, ground: 0 }, e: { auto: true, ground: 0 }, n: 'plain', w: null });
  building(b, -900, -1300, -460, -880, -16, 296, white, { s: { auto: true, ground: 0 }, e: { auto: true, ground: 0 }, n: 'plain', w: 'plain' });
  building(b, -900, -880, -460, -520, -16, 256, ochre, { e: { auto: true, ground: 0 }, s: null, n: 'plain', w: 'plain' });
  building(b, -240, -1300, 200, -960, -16, 250, blue, { s: { auto: true, ground: 0 }, w: { auto: true, ground: 0 }, n: 'plain', e: 'plain' });
  building(b, -240, -960, 200, -520, -16, 312, cream, { w: { auto: true, ground: 0 }, s: 'plain', n: 'plain', e: 'plain' });

  // ---------------------------------------------------------------- well square and the vaulted passage
  b.ramp(-1600, -120, -1400, 180, 48, 64, '+y', PAVE);
  building(b, -1980, -120, -1600, 180, 0, 300, stone, { n: null, s: null, w: null, e: null });
  building(b, -1400, -120, -1100, 180, 0, 300, stone, { n: null, s: null, w: null, e: 'plain' });
  building(b, -1600, -120, -1400, 180, 226, 300, stone, { n: null, s: null, w: null, e: null }, { clutter: false });
  building(b, -1980, -560, -1760, -120, 0, 290, cream, { e: { auto: true, ground: 48 }, n: null, s: null, w: null });
  const gateArch: Opening = { at: 260, w: 156, h: 164, arch: 'pointed', rise: 84, frame: 'portal' };
  facade(b, -1760, -120, -1240, -120, 48, 300, stone, { ops: [gateArch], auto: true, ground: 48, avoid: [[130, 390]], doors: false }, true);
  facade(b, -1240, -120, -1100, -120, 48, 300, stone, { auto: true, doors: false }, true);
  facade(b, -820, 180, -1760, 180, 64, 300, stone, {
    ops: [{ at: 680, w: 156, h: 152, arch: 'pointed', rise: 80, frame: 'stone' }, { at: 80, w: 116, h: 98, arch: 'low', rise: 16 }, { at: 140, w: 256, h: 112, sill: 112 }], auto: true, ground: 64, avoid: [[0, 290], [590, 770]], doors: false,
  }, true);
  b.box(-1600, -108, 32, -1590, 168, 240, { mat: 'sandstone' }, { n: null, s: null, w: null, top: null, kind: 'pier' });
  b.box(-1410, -108, 32, -1400, 168, 240, { mat: 'sandstone' }, { n: null, s: null, e: null, top: null, kind: 'pier' });
  vault(b, -1590, -108, -1410, 168, 164, 66, 'y', { mat: 'brick', tint: [1.5, 1.35, 1.1] }, { ribs: 4, arch: 'pointed', top: 250 });
  b.prop('lamp_hang', -1500, 30, 224, 0, { variant: 0 });
  b.reverb('tunnel', -1600, -120, 40, -1400, 180, 240);

  // ---------------------------------------------------------------- site A: the pool court
  b.floor(-1640, 180, -820, 340, 64, TILE);
  b.floor(-1640, 340, -1520, 760, 64, TILE); b.floor(-1060, 340, -820, 760, 64, TILE);
  b.floor(-1640, 760, -820, 880, 64, TILE);
  b.floor(-1520, 340, -1060, 400, 64, TILE); b.floor(-1520, 700, -1060, 760, 64, TILE);
  b.floor(-1520, 400, -1400, 700, 64, TILE); b.floor(-1180, 400, -1060, 700, 64, TILE);
  const MARB: Skin = { mat: 'marble', tint: [1, 0.94, 0.84] };
  b.floor(-1400, 400, -1180, 700, 38, { mat: 'ceramic', tint: [1.2, 1.2, 1.2] });
  b.box(-1412, 388, 38, -1168, 400, 80, MARB, { contact: 0, kind: 'pool' }); b.box(-1412, 700, 38, -1168, 712, 80, MARB, { kind: 'pool' });
  b.box(-1412, 400, 38, -1400, 700, 80, MARB, { n: null, s: null, kind: 'pool' }); b.box(-1180, 400, 38, -1168, 700, 80, MARB, { n: null, s: null, kind: 'pool' });
  b.water(-1400, 400, -1180, 700, 66, 28, [0.12, 0.34, 0.36], [0.2, 0.1]);
  b.box(-1312, 528, 38, -1268, 572, 92, MARB, { kind: 'pedestal' });
  b.prop('jar', -1290, 550, 92, 0, { scale: 1.5, variant: 1 });
  // arcades: two steps up
  b.box(-1760, 180, 32, -1640, 1000, 72, TILE, { n: null, s: null, w: null, kind: 'step' });
  b.box(-1760, 180, 72, -1652, 1000, 80, TILE, { n: null, s: null, w: null, kind: 'step' });
  b.box(-1640, 880, 32, -820, 1000, 72, TILE, { n: null, e: null, w: null, kind: 'step' });
  b.box(-1652, 892, 72, -820, 1000, 80, TILE, { n: null, e: null, w: null, kind: 'step' });
  arcadeRun(b, -1640, 880, -1640, 180, 80, 240, 5);
  arcadeRun(b, -820, 880, -1640, 880, 80, 240, 6);
  b.box(-1760, 180, 240, -1616, 1000, 256, { mat: 'wood', tint: [1.2, 1.05, 0.9] }, { n: null, s: null, w: null, e: null, bottom: { mat: 'wood', tint: [1.2, 1.05, 0.9] }, top: { mat: 'adobe', lm: 48 }, kind: 'roof' });
  b.box(-1616, 856, 240, -820, 1000, 256, { mat: 'wood', tint: [1.2, 1.05, 0.9] }, { n: null, s: null, w: null, e: null, bottom: { mat: 'wood', tint: [1.2, 1.05, 0.9] }, top: { mat: 'adobe', lm: 48 }, kind: 'roof' });
  { const k = b.detail(-1700, 560); k.with({ mat: 'beam', tint: [1.1, 0.95, 0.8] }, () => { for (let y = 210; y < 1000; y += 46) k.box(-1748, y - 4, 230, -1618, y + 4, 240.2, 0.8); }); }
  { const k = b.detail(-1200, 940); k.with({ mat: 'beam', tint: [1.1, 0.95, 0.8] }, () => { for (let x = -1590; x < -830; x += 46) k.box(x - 4, 858, 230, x + 4, 988, 240.2, 0.8); }); }
  building(b, -1980, 180, -1760, 1000, 0, 360, cream, { e: { auto: true, ground: 80, avoid: [] }, n: null, s: null, w: null });
  building(b, -1980, 1000, -1260, 1260, 0, 392, stone, { s: { auto: true, ground: 80 }, n: null, w: null, e: 'plain' });
  building(b, -1260, 1000, -820, 1260, 0, 330, white, { s: { auto: true, ground: 80 }, n: null, w: 'plain', e: null });
  // east side of A
  building(b, -820, 200, -340, 820, 0, 318, cream, { w: { auto: true, ground: 64, avoid: [[540, 640]] }, e: { auto: true, ground: 32 }, s: null, n: null });
  minaret(b, -1890, 1130, 380, 520, 46);
  // cover
  for (const [x, y] of [[-1590, 300], [-1590, 810], [-1000, 440]] as const) {
    b.box(x - 34, y - 34, 64, x + 34, y + 34, 86, MARB, { top: { mat: 'dirt' }, kind: 'planter' });
    b.prop('tree', x, y, 84, 40, { scale: 0.62, solid: false }); b.cylB(x, y, 86, 210, 5, 'beam');
    for (let i = 0; i < 4; i++) b.prop('grass', x + (i % 2 ? 18 : -18), y + (i < 2 ? 18 : -18), 85, i * 70, { solid: false });
  }
  b.prop('crate', -1092, 700, 64, 6); b.prop('crate', -1024, 706, 64, -4); b.prop('crate', -1060, 702, 128, 14); b.prop('crate_small', -1090, 756, 64, 20);
  b.prop('crate_long', -1470, 806, 64, 90); b.prop('sacks', -1466, 736, 64, 10); b.prop('barrel', -1420, 818, 64); b.prop('barrel', -1392, 806, 64);
  b.prop('stall', -930, 838, 64, 0, { variant: 2 }); b.prop('rug_stack', -1650 - 60, 640, 80, 90); b.prop('bench', -1700, 440, 80, 90); b.prop('bench', -1130, 956, 80, 0);
  b.prop('jar', -1720, 340, 80, 0, { variant: 0 }); b.prop('jar', -1716, 306, 80, 0, { variant: 2, scale: 0.8 }); b.prop('sandbags', -880, 610, 64, 90);
  b.prop('pot_plant', -850, 420, 64); b.prop('pot_plant', -850, 740, 64); b.prop('pot_plant', -1672, 906, 80);
  for (const y of [320, 600, 780]) b.prop('lamp_hang', -1690, y, 232, 0, { variant: 1 });
  for (const x of [-1440, -1100]) b.prop('lamp_hang', x, 930, 232, 0, { variant: 1 });
  b.site('A', -1570, 360, 64, -1010, 800, 200);

  // ---------------------------------------------------------------- carpet passage A <-> plaza
  b.floor(-820, 832, -640, 972, 80, TILE); b.ramp(-640, 832, -540, 972, 80, 96, '+x', TILE); b.floor(-540, 832, -420, 972, 96, TILE);
  building(b, -820, 972, -420, 1260, 0, 350, ochre, { e: { auto: true, ground: 96 }, s: null, n: null, w: null });
  b.wall(-820, 832, -820, 972, 80, 318, { t: 16, out: STONE, in: CREAM, openings: [{ at: 70, w: 112, h: 128, arch: 'pointed', rise: 60, frame: 'stone' }], endA: true, endB: true, kind: 'passage' });
  b.wall(-420, 832, -420, 972, 96, 350, { t: 16, out: OCHRE, in: CREAM, openings: [{ at: 70, w: 112, h: 124, arch: 'pointed', rise: 60, frame: 'stone' }], kind: 'passage' });
  b.box(-820, 820, 64, -436, 832, 236, CREAM, { s: null, e: null, top: null, kind: 'passage' });
  b.box(-820, 972, 64, -436, 984, 236, CREAM, { n: null, e: null, w: null, top: null, kind: 'passage' });
  b.box(-820, 832, 226, -436, 972, 242, { mat: 'wood', tint: [1.1, 0.95, 0.8] }, { n: null, s: null, w: null, e: null, bottom: { mat: 'wood', tint: [1.1, 0.95, 0.8] }, kind: 'roof' });
  { const k = b.detail(-620, 900); k.with({ mat: 'beam' }, () => { for (let x = -780; x < -440; x += 44) k.box(x - 4, 832, 217, x + 4, 972, 226.4, 0.8); }); }
  for (let i = 0; i < 5; i++) { b.prop('rug_hang', -770 + i * 72, 836, 210, 180, { variant: i }); b.prop('rug_hang', -750 + i * 72, 968, 210, 0, { variant: i + 2 }); }
  b.prop('rug_stack', -690, 858, 80, 0); b.prop('rug_roll', -480, 950, 96, 8); b.prop('lamp_hang', -620, 902, 218, 0, { variant: 0 });
  b.reverb('room', -820, 832, 64, -420, 972, 240);

  // ---------------------------------------------------------------- the domed bazaar
  bazaar(b);
  teahouse(b);

  // ---------------------------------------------------------------- steps street
  b.floor(-340, 200, -140, 330, 32, PAVE);
  b.stairs(-340, 330, -140, 378, 32, 64, '+y', { mat: 'sandstone', tint: [0.98, 0.95, 0.9] });
  b.floor(-340, 378, -140, 560, 64, PAVE);
  b.stairs(-340, 560, -140, 608, 64, 96, '+y', { mat: 'sandstone', tint: [0.98, 0.95, 0.9] });
  b.floor(-340, 608, -140, 820, 96, PAVE);
  building(b, -140, 200, 160, 820, 0, 290, blue, { w: { auto: true, ground: 32 }, n: { auto: true, ground: 96 }, s: 'plain', e: null });
  b.prop('crate', -182, 464, 64, 4); b.prop('barrel', -178, 516, 64);
  // two gates, each half closed: without them both sides would look at each other along the whole middle as soon as a round begins
  gateway(b, -340, 250, -140, 250, 32, 136, 116, 1, [0.42, 0.85, 1.0]); gateway(b, -140, 408, -340, 408, 64, 136, 116, -1, [0.42, 0.85, 1.0]);
  shade(b, [v3(-340, 220, 240), v3(-140, 220, 216), v3(-140, 330, 214), v3(-340, 330, 238)], [0.7, 0.24, 0.14]);
  shade(b, [v3(-340, 420, 262), v3(-140, 420, 240), v3(-140, 520, 238), v3(-340, 520, 262)], [0.16, 0.42, 0.46]);
  balcony(b, -340, 820, -340, 200, 180, 330, 230, 40, { tint: [1.2, 1.05, 0.9] });

  // ---------------------------------------------------------------- gate plaza (defenders)
  b.floor(-420, 820, 700, 1500, 96, PAVE);
  b.floor(-420, 820, -420 + 0.01, 832, 96, PAVE);
  building(b, 160, -80, 620, 820, -8, 306, white, { n: { auto: true, ground: 96 }, s: { auto: true, ground: 0 }, e: { auto: true, ground: 0 }, w: 'plain' });
  building(b, 620, 200, 860, 820, -8, 262, adobe, { n: { auto: true, ground: 96, avoid: [[0, 170]] }, s: { auto: true, ground: 0 }, w: 'plain', e: null });
  building(b, -420, 1260, -420 + 240, 1500, 0, 280, white, { e: { auto: true, ground: 96 }, s: null, n: null, w: null }, {});
  building(b, -660, 1260, -420, 1500, 0, 360, adobe, { e: { auto: true, ground: 96 }, s: 'plain', n: null, w: null });
  building(b, -180, 1500, 400, 1720, 0, 330, stone, { s: null, n: null, w: 'plain', e: 'plain' }, { clutter: false });
  facade(b, -180, 1500, 400, 1500, 96, 330, stone, { ops: [{ at: 290, w: 168, h: 186, arch: 'pointed', rise: 96, fill: 'gate', frame: 'portal', tint: [1.25, 1.05, 0.85], depth: 11 }], auto: true, avoid: [[150, 430]], doors: false }, true);
  building(b, -420, 1500, -180, 1720, 0, 292, cream, { s: null, n: null, w: null, e: null });
  building(b, 400, 1500, 760, 1720, 0, 280, ochre, { s: { auto: true, ground: 96 }, n: null, w: null, e: null });
  building(b, 700, 1072, 1300, 1500, 0, 300, cream, { w: { auto: true, ground: 96 }, s: 'plain', n: null, e: null });
  for (const x of [-140, 360]) minaret(b, x, 1560, 330, 300, 34);
  dome(b, 110, 1610, 330, 86, { drum: 40, ribs: 20 });
  b.prop('cart', 420, 940, 96, 205); b.prop('crate', 90, 884, 96, 0); b.prop('crate', 90, 884, 160, 12); b.prop('crate_small', 142, 868, 96, 8);
  b.prop('stall', 560, 1180, 96, -90, { variant: 3 }); b.prop('stall', -340, 1180, 96, 90, { variant: 5 }); b.prop('sacks', 520, 1300, 96, 30);
  b.prop('palm', -120, 1330, 96, 20, { variant: 1 }); b.prop('palm', 610, 1420, 96, 130, { variant: 3 }); b.prop('lamp_post', 300, 1440, 96); b.prop('lamp_post', -30, 1440, 96);
  b.prop('barrel', 640, 860, 96); b.prop('barrel', 664, 880, 96); b.prop('bench', 230, 1470, 96); b.prop('pot_plant', -396, 1020, 96); b.prop('pot_plant', -396, 1440, 96);
  garland(b, v3(-180, 1100, 300), v3(700, 1160, 290), 60, [[0.7, 0.2, 0.12], [0.14, 0.45, 0.5], [0.78, 0.58, 0.2], [0.8, 0.76, 0.66]]);
  garland(b, v3(-420, 1320, 320), v3(700, 1250, 280), 70, [[0.14, 0.45, 0.5], [0.78, 0.58, 0.2], [0.7, 0.2, 0.12]]);
  b.spawnGrid(TEAM.DEF, 180, 1330, 96, -90, 4, 2, 72);
  b.spawnGrid(TEAM.DEF, 180, 1228, 96, -90, 4, 1, 72);
  b.buyZone(TEAM.DEF, -420, 900, 90, 700, 1500, 260);

  // east corridor to B
  b.floor(700, 900, 1100, 1060, 96, PAVE);
  b.stairs(940, 852, 1100, 900, 96, 128, '-y', { mat: 'sandstone' });
  b.floor(940, 760, 1100, 852, 128, PAVE, 64);
  building(b, 700, 820, 940, 900, 0, 262, adobe, { n: { auto: true, ground: 96, low: true }, w: { auto: true, ground: 96 }, e: { auto: true, ground: 96 }, s: null });
  building(b, 700, 1060, 1300, 1072, 0, 300, cream, { s: { auto: true, ground: 96 }, n: null, w: 'plain', e: null }, { clutter: false });
  building(b, 1100, 760, 1860, 1060, 0, 290, white, { w: { auto: true, ground: 96, doors: false }, n: null, s: null, e: null });
  shade(b, [v3(716, 900, 250), v3(880, 900, 250), v3(880, 1060, 262), v3(716, 1060, 262)], [0.75, 0.55, 0.2]);
  b.prop('crate_small', 1066, 1026, 96, 15); b.prop('sacks', 736, 924, 96, 0);

  // ---------------------------------------------------------------- mid to B: cart way and small yard
  b.floor(160, -240, 620, -80, 0, PAVE, 16);
  b.ramp(160, -240, 240, -80, 0, 32, '-x', PAVE, { base: -16 });
  b.floor(620, -240, 860, 200, 0, COB, 16);
  building(b, 200, -1000, 640, -240, -16, 262, ochre, { n: { auto: true, ground: 0 }, s: 'plain', e: 'plain', w: null });
  building(b, 160, -520, 200, -240, -16, 262, ochre, { n: { ground: 0 }, s: null, e: null, w: null }, { clutter: false });
  building(b, 640, -900, 880, -240, -16, 226, white, { n: { auto: true, ground: 0 }, s: 'plain', e: null, w: null });
  b.box(860, -240, -16, 884, -160, 226, WHITE, { n: null, s: null, e: null, kind: 'pier' });
  b.prop('cart', 470, -196, 0, 188); b.prop('crate', 690, 160, 0, 3); b.prop('crate', 690, 160, 64, 20); b.prop('crate_small', 742, 176, 0, 0);
  b.prop('palm', 800, -190, 0, 60, { variant: 2 }); b.prop('jar', 650, -210, 0, 0, { variant: 1 }); b.prop('jar', 684, -216, 0, 0, { variant: 3, scale: 0.8 }); b.prop('barrel', 330, -104, 0);
  shade(b, [v3(260, -240, 200), v3(400, -240, 200), v3(400, -80, 226), v3(260, -80, 226)], [0.62, 0.52, 0.36]);
  wire(b, v3(300, -240, 246), v3(360, -80, 270), 14); wire(b, v3(620, 60, 250), v3(860, 30, 300), 20);

  pottery(b);
  siteB(b);
  cellar(b);
  streets(b);
  skyline(b);
  backs(b);

  // ---------------------------------------------------------------- navigation names
  b.callout('Шабуыл ауласы', 'Двор атаки', 'Caravan yard', -900, -1900, 200, -1300);
  b.callout('Батыс көше', 'Западная улица', 'West street', -1660, -1640, -900, -1440);
  b.callout('Батыс өткел', 'Западный подъём', 'West climb', -1660, -1440, -1480, -560);
  b.callout('Құдық алаңы', 'Площадь колодца', 'Well square', -1760, -560, -1240, -120);
  b.callout('Күмбезді өткел', 'Сводчатый проход', 'Vault', -1600, -120, -1400, 180);
  b.callout('A алаңы', 'Точка A', 'Site A', -1760, 180, -820, 1000);
  b.callout('Кілем өткелі', 'Ковровый проход', 'Carpet passage', -820, 832, -420, 972);
  b.callout('Шайхана', 'Чайхана', 'Teahouse', -1240, -320, -640, 60);
  b.callout('Терраса', 'Терраса', 'Terrace', -1100, 60, -820, 300);
  b.callout('Жібек көшесі', 'Шёлковая улица', 'Silk street', -460, -1300, -240, -520);
  b.callout('Базар', 'Базар', 'Bazaar', -640, -520, 160, 200, 0, 900);
  b.callout('Баспалдақ', 'Ступени', 'Steps', -340, 200, -140, 820);
  b.callout('Қақпа алаңы', 'Площадь ворот', 'Gate plaza', -420, 820, 700, 1500);
  b.callout('Шығыс дәліз', 'Восточный коридор', 'East corridor', 700, 760, 1100, 1072);
  b.callout('Арба жолы', 'Проезд', 'Cart way', 160, -240, 620, -80);
  b.callout('Кіші аула', 'Малый двор', 'Small yard', 620, -240, 860, 200);
  b.callout('Оңтүстік-шығыс көше', 'Юго-восточная улица', 'South-east street', 200, -1700, 1000, -1500);
  b.callout('Саз көшесі', 'Глиняная улица', 'Clay street', 1000, -1700, 1200, -900);
  b.callout('Қыш шеберханасы', 'Гончарная', 'Pottery', 880, -900, 1600, -160);
  b.callout('B алаңы', 'Точка B', 'Site B', 860, -160, 1760, 760, -20, 900);
  b.callout('Жертөле', 'Подвал', 'Cellar', -100, 60, 1100, 440, -400, -20);
  return b.finish();
}

/** Columned gallery in front of a court wall. */
function arcadeRun(b: MapBuilder, ax: number, ay: number, bx: number, by: number, z0: number, z1: number, bays: number): void {
  const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L, bay = L / bays;
  const spring = z0 + 78, sk: Skin = { mat: 'plaster', tint: [1.05, 0.98, 0.86], mat2: 'brick', wear: 0.16 };
  b.wall(ax, ay, bx, by, spring, z1 + 16, {
    t: 24, out: sk, in: sk, endA: true, endB: true, bottom: false, kind: 'arcade', jamb: { mat: 'sandstone' },
    openings: Array.from({ length: bays }, (_, i) => ({ at: bay * (i + 0.5), w: bay - 24, h: 66, arch: 'pointed' as const, rise: 66, frame: 'stone' })),
  });
  moulding(b, ax, ay, bx, by, z1 + 10, 7, 4, 'sandstone', [1.05, 1, 0.94]);
  const k = b.detail((ax + bx) / 2, (ay + by) / 2);
  k.with({ mat: 'ceramic' }, () => { const o = 0.7; k.poly([v3(ax + uy * o, ay - ux * o, z1 - 8), v3(bx + uy * o, by - ux * o, z1 - 8), v3(bx + uy * o, by - ux * o, z1 + 9), v3(ax + uy * o, ay - ux * o, z1 + 9)]); });
  for (let i = 0; i <= bays; i++) {
    const s = Math.min(L - 12, Math.max(12, bay * i)), x = ax + ux * s - uy * 12, y = ay + uy * s + ux * 12;
    column(b, x, y, z0, spring, 'stone', { r: 8, yaw: (Math.atan2(uy, ux) * 180) / Math.PI });
    b.quad(v3(x - ux * 12 + uy * 12, y - uy * 12 - ux * 12, spring), v3(-uy, ux, 0), v3(ux, uy, 0), 24, 24, { mat: 'sandstone' });
  }
}

function bazaar(b: MapBuilder): void {
  const X0 = -640, Y0 = -520, X1 = 160, Y1 = 200, Z = 32, T = 24, H = 256, cx = -240, cy = -160, R = 220;
  const inn: Skin = { mat: 'plaster', tint: [1.02, 0.94, 0.8], mat2: 'brick', wear: 0.2, plinth: { h: 40, mat: 'sandstone' } };
  const pier: Skin = { mat: 'sandstone', tint: [1.02, 0.98, 0.92] };
  b.reverb('hall', X0, Y0, Z, X1, Y1, 620);
  // floor, with the cellar stairwell left open
  const t: Skin = { mat: 'floortile', tint: [1, 0.92, 0.8] };
  b.floor(X0, Y0, X1, 92, Z, t, 40); b.floor(X0, 92, -96, Y1, Z, t, 40); b.floor(-96, 182, X1, Y1, Z, t, 40); b.box(148, 92, -8, X1 - 0.01, 182, Z, t, { n: null, s: null, e: null, bottom: { mat: 'brick' }, kind: 'floor' });
  const arch = (at: number, w: number, h: number): Opening => ({ at, w, h, arch: 'pointed', rise: w * 0.55, frame: 'portal' });
  b.wall(X0, Y0, X1, Y0, Z, H + 30, { t: T, out: STONE, in: inn, openings: [arch(290, 132, 168)], kind: 'bazaar' });
  b.wall(X1, Y0, X1, Y1, Z, H + 30, { t: T, out: STONE, in: inn, openings: [arch(360, 120, 156)], kind: 'bazaar' });
  b.wall(X1, Y1, X0, Y1, Z, H + 30, { t: T, out: STONE, in: inn, openings: [arch(400, 128, 160)], kind: 'bazaar' });
  b.wall(X0, Y1, X0, Y0, Z, H + 30, { t: T, out: { mat: 'plaster', tint: [0.95, 0.84, 0.66], mat2: 'brick', wear: 0.2 }, in: inn, openings: [{ at: 360, w: 104, h: 128, arch: 'low', rise: 16, frame: 'stone' }], kind: 'bazaar' });
  // central square on four piers per side
  const S = R + 18, az = Z, top = H + 26;
  const side = (ax: number, ay: number, bx: number, by: number): void => {
    b.wall(ax, ay, bx, by, az, top, {
      t: 36, out: pier, in: pier, top: false, kind: 'nave',
      openings: [{ at: S, w: 196, h: 196, arch: 'pointed', rise: 104, frame: 'voussoir' }, { at: S - 158, w: 72, h: 150, arch: 'pointed', rise: 44, frame: 'stone' }, { at: S + 158, w: 72, h: 150, arch: 'pointed', rise: 44, frame: 'stone' }],
    });
  };
  side(cx - S, cy - S, cx + S, cy - S); side(cx + S, cy - S, cx + S, cy + S); side(cx + S, cy + S, cx - S, cy + S); side(cx - S, cy + S, cx - S, cy - S);
  // ambulatory ceiling
  const wd: Skin = { mat: 'wood', tint: [1.05, 0.92, 0.78] };
  const ceil = (x0: number, y0: number, x1: number, y1: number): void => { b.box(x0, y0, H - 12, x1, y1, H + 4, wd, { n: null, s: null, e: null, w: null, bottom: wd, top: { mat: 'adobe', tint: [1.1, 1.02, 0.9], lm: 48 }, kind: 'roof' }); };
  ceil(X0 + T, Y0 + T, X1 - T, cy - S); ceil(X0 + T, cy + S, X1 - T, Y1 - T); ceil(X0 + T, cy - S, cx - S, cy + S); ceil(cx + S, cy - S, X1 - T, cy + S);
  const k = b.detail(cx, cy);
  k.with({ mat: 'beam', tint: [0.95, 0.82, 0.7] }, () => {
    for (let x = X0 + 50; x < X1 - 30; x += 52) { k.box(x - 5, Y0 + T, H - 25, x + 5, cy - S, H - 11.8, 1); k.box(x - 5, cy + S, H - 25, x + 5, Y1 - T, H - 11.8, 1); }
    for (let y = cy - S + 26; y < cy + S; y += 52) { k.box(X0 + T, y - 5, H - 25, cx - S, y + 5, H - 11.8, 1); k.box(cx + S, y - 5, H - 25, X1 - T, y + 5, H - 11.8, 1); }
  });
  // square to circle: glazed pendentive ring
  const N = 48, r0 = R - 36 + 10, zr = top;
  const sq = (a: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a), m = (S - 36) / Math.max(Math.abs(c), Math.abs(s)); return [cx + c * m, cy + s * m]; };
  b.object('pendentive', cx - S, cy - S, zr, cx + S, cy + S, zr + 20, 'plaster', () => {
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / 4, c = ((i + 1) / N) * Math.PI * 2 + Math.PI / 4, [ax, ay] = sq(a), [ex, ey] = sq(c);
      b.poly([v3(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, zr + 26), v3(cx + Math.cos(c) * r0, cy + Math.sin(c) * r0, zr + 26), v3(ex, ey, zr - 26 + 26), v3(ax, ay, zr)], { mat: 'plaster', tint: [1.1, 1.02, 0.88] });
      const lo = [v3(ax, ay, zr), v3(ex, ey, zr), v3(cx + Math.cos(c) * r0, cy + Math.sin(c) * r0, zr + 26), v3(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, zr + 26)]; b.addBrush(brushFromPoly([...lo, ...lo.map((p) => v3(p.x, p.y, zr + 60))], BOX_FACES, C.DETAIL, surf('plaster')));
    }
    for (const [ax, ay, ex, ey] of [[-S, -S, S, -S + 36], [-S, S - 36, S, S], [-S, -S + 36, -S + 36, S - 36], [S - 36, -S + 36, S, S - 36]] as const) b.box(cx + ax, cy + ay, zr, cx + ex, cy + ey, zr + 30, STONE, { kind: 'drum' });
  });
  dome(b, cx, cy, top + 26, r0 + 9, { drum: 58, h: 168, ribs: 24, open: 46, inner: { mat: 'plaster', tint: [1.08, 1.0, 0.86] }, solid: false });
  // dome shell collision: a ring so nothing falls out, open in the middle
  for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * 360; b.obox(cx + Math.cos((a * Math.PI) / 180) * r0, cy + Math.sin((a * Math.PI) / 180) * r0, top + 20, 16, 80, top + 90, a, 'plaster'); }
  b.clip(cx - R, cy - R, top + 90, cx + R, cy + R, top + 100);
  for (const [x, y] of [[-280, -200], [280, 200], [-280, 160], [250, -270]] as const) dome(b, cx + x * 1.05, cy + y * 1.1, H + 4, 54, { drum: 22, ribs: 14, solid: true });
  // centre kiosk breaks the long line between the two streets
  b.box(cx - 74, cy - 74, Z, cx + 74, cy + 74, Z + 14, pier, { kind: 'dais' });
  b.box(cx - 40, cy - 40, Z + 14, cx + 40, cy + 40, Z + 72, { mat: 'carved', tint: [1.05, 1, 0.94] }, { top: { mat: 'marble' }, kind: 'plinth' });
  b.prop('samovar', cx, cy, Z + 72, 30, { scale: 1.7, solid: false }); b.cylB(cx, cy, Z + 72, Z + 116, 11, 'steel');
  for (const [dx, dy, y] of [[-56, 0, 90], [56, 0, 90], [0, -56, 0], [0, 56, 0]] as const) b.prop('rug_stack', cx + dx, cy + dy, Z + 14, y, { scale: 0.62, solid: false });
  // stalls and goods along the ambulatory
  b.prop('stall', -560, -440, Z, 0, { variant: 0 }); b.prop('stall', -100, -452, Z, 180, { variant: 4 }); b.prop('stall', 40, -330, Z, 90, { variant: 1 });
  b.prop('stall', -560, 110, Z, 180, { variant: 3 }); b.prop('shelf', -430, 162, Z, 0); b.prop('rug_stack', -580, -20, Z, 90); b.prop('rug_roll', -590, 40, Z, 80);
  b.prop('sacks', 90, -440, Z, 40); b.prop('sacks', -600, -340, Z, 10); b.prop('barrel', 118, -60, Z); b.prop('jar', 112, 20, Z, 0, { variant: 1 }); b.prop('jar', 116, 56, Z, 0, { variant: 2, scale: 0.7 });
  b.prop('crate', -4, -10, Z, 8); b.prop('crate_small', -10, 40, Z, 25); b.prop('table', -470, -470, Z, 0);
  for (const [x, y] of [[-550, -330], [-550, 20], [70, -330], [70, 40], [-240, -450], [-300, 130]] as const) b.prop('lamp_hang', x, y, H - 14, 0, { variant: (x + y) & 1 });
  for (let i = 0; i < 6; i++) b.prop('rug_hang', X0 + T + 3, -480 + i * 58 + (i > 2 ? 250 : 0), 214, -90, { variant: i });
  for (let i = 0; i < 4; i++) b.prop('rug_hang', -70 + i * 62, Y0 + T + 3, 214, 180, { variant: i + 1 });
  b.prop('table', 96, 40 - 180, Z, 90); b.prop('samovar', 96, -130, Z + 31.5, 0, { solid: false });
  // rail around the stairwell
  b.box(-96, 80, Z, 136, 88, Z + 38, pier, { kind: 'rail' });
}

function teahouse(b: MapBuilder): void {
  const X0 = -1100, Y0 = -320, X1 = -640, Y1 = 60, Z = 48, U = 176, H = 272, W: Skin = { mat: 'plaster', tint: [0.9, 0.98, 0.86], mat2: 'adobe', wear: 0.22, plinth: { h: 44, mat: 'plaster', tint: [0.24, 0.42, 0.4] } };
  const wd: Skin = { mat: 'wood', tint: [1.1, 0.95, 0.78] };
  b.floor(X0, Y0, X1, Y1, Z, { mat: 'wood', tint: [0.95, 0.85, 0.75], uvRot: 90 }, 64);
  b.box(X0 - 6, Y0, H, X1, Y1 + 6, H + 14, wd, { n: null, s: null, e: null, w: null, bottom: wd, top: { mat: 'adobe', lm: 48 }, kind: 'roof' });
  b.wall(X0, Y1, X0, Y0, Z, H + 34, { t: 16, out: WHITE, in: W, openings: [{ at: 250, w: 100, h: 116, arch: 'pointed', rise: 54, frame: 'stone' }, { at: 60, w: 50, h: 60, sill: 156, fill: 'glass', frame: 'wood' }], kind: 'teahouse' });
  b.wall(X1 - 24, Y1, X0, Y1, Z, H + 34, {
    t: 16, out: WHITE, in: W, kind: 'teahouse',
    openings: [{ at: 236, w: 108, h: 112, arch: 'low', rise: 14, frame: 'stone' }, { at: 236, w: 84, h: 92, sill: 128, frame: 'wood' }, { at: 366, w: 60, h: 62, sill: 146, fill: 'glass', frame: 'wood' }],
  });
  b.box(X0, Y0 - 16, 0, X1, Y0, H + 34, W, { s: { ...W, plinth: undefined, lm: 256 }, e: null, w: null, kind: 'teahouse' });
  // gallery
  const up = (x0: number, y0: number, x1: number, y1: number): void => { b.box(x0, y0, U - 12, x1, y1, U, wd, { bottom: { mat: 'wood', tint: [0.85, 0.74, 0.62] }, kind: 'gallery' }); };
  up(-850, Y0, X1, -250); up(-740, -250, X1, -56); up(X0 + 16, -56, X1, Y1 - 16);
  b.stairs(-1042, Y0 + 4, -850, -256, Z, U, '+x', { mat: 'wood', tint: [1.05, 0.9, 0.75] }, { under: null });
  const k = b.detail(-880, -120);
  const rail = (x0: number, y0: number, x1: number, y1: number, z = U): void => {
    k.with({ mat: 'beam', tint: [1.2, 1, 0.8] }, () => {
      const ax = Math.abs(x1 - x0) > Math.abs(y1 - y0), n = Math.round((ax ? Math.abs(x1 - x0) : Math.abs(y1 - y0)) / 10);
      k.box(Math.min(x0, x1) - 1.8, Math.min(y0, y1) - 1.8, z + 34, Math.max(x0, x1) + 1.8, Math.max(y0, y1) + 1.8, z + 37.5, 0.7);
      for (let i = 0; i <= n; i++) k.at(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, z, () => k.lathe([[1.6, 0], [1.6, 3], [0.9, 6], [1.8, 14], [0.9, 24], [1.3, 34]], 6, { crease: 60 }));
    });
    b.boxB(Math.min(x0, x1) - 1.5, Math.min(y0, y1) - 1.5, z, Math.max(x0, x1) + 1.5, Math.max(y0, y1) + 1.5, z + 37, 'wood', 64);
  };
  rail(-1080, -54, -742, -54); rail(-742, -54, -742, -248); rail(-742, -248, -846, -248);
  for (const [x, y] of [[-742, -54], [-910, -54], [-1078, -54], [-742, -150]] as const) { column(b, x, y, Z, U - 12, 'wood', { tint: [1.3, 1.05, 0.85] }); column(b, x, y, U, H, 'wood', { tint: [1.3, 1.05, 0.85] }); }
  k.with({ mat: 'beam', tint: [0.95, 0.8, 0.66] }, () => { for (let x = X0 + 30; x < X1; x += 48) k.box(x - 4, Y0, H - 11, x + 4, Y1 - 12, H + 0.2, 1); });
  // low tables, cushions
  for (const [x, y] of [[-960, -130], [-840, -140]] as const) {
    b.box(x - 44, y - 44, Z, x + 44, y + 44, Z + 14, { mat: 'wood', tint: [1.1, 0.9, 0.7] }, { top: { mat: 'carpet', uvScale: 1.1 }, kind: 'tapchan' });
    for (const [dx, dy] of [[-30, 0], [30, 0], [0, 30], [0, -30]] as const) b.prop('cushion', x + dx, y + dy, Z + 14, dx ? 90 : 0, { solid: false, scale: 0.8 });
    b.prop('samovar', x, y, Z + 14, 0, { scale: 0.7, solid: false });
  }
  b.prop('shelf', -676, -100, U, -90); b.prop('table', -690, 10, Z, 0); b.prop('samovar', -690, 10, Z + 31.5, 0, { solid: false }); b.prop('shelf', -790, 34, Z, 0);
  b.prop('table', -1030, 14, U, 90); b.prop('sacks', -668, 22, U, 0);
  for (const [x, y] of [[-900, -190], [-1000, -20], [-800, -20]] as const) b.prop('lamp_hang', x, y, H, 0, { variant: 0, scale: y > -100 ? 0.62 : 1 });
  for (let i = 0; i < 4; i++) b.prop('rug_hang', -820 + i * 58, Y0 + 3, 160, 180, { variant: i });
  b.reverb('room', X0, Y0, Z, X1, Y1, H);
  // passage below, terrace above
  b.ramp(-1100, 60, -820, 180, 48, 64, '+y', { mat: 'floortile', tint: [1, 0.92, 0.78] }, { base: 0 });
  b.box(-1112, 60, 0, -1100, 180, U, WHITE, { n: null, s: null, w: null, kind: 'passage' });
  b.box(-820, 40, 0, -640, 200, 300, CREAM, { n: null, s: null, e: null, kind: 'block' });
  b.box(-1100, 60, U - 14, -820, 300, U, wd, { bottom: { mat: 'wood', tint: [0.9, 0.78, 0.65] }, kind: 'terrace' });
  k.with({ mat: 'beam', tint: [1, 0.85, 0.7] }, () => { for (let x = -1090; x < -820; x += 40) k.box(x - 4, 60, U - 24, x + 4, 304, U - 13.8, 1); });
  for (const x of [-1092, -960, -828]) column(b, x, 292, 64, U - 14, 'wood', { tint: [1.25, 1.02, 0.82] });
  rail(-1096, 296, -824, 296); rail(-1096, 184, -1096, 296);
  b.box(-1100, 168, U, -820, 180, U + 0.02, wd, { contents: 0, n: null, s: null, e: null, w: null });
  // roof over the terrace
  for (const x of [-1092, -960, -828]) column(b, x, 292, U, U + 100, 'wood', { tint: [1.25, 1.02, 0.82] });
  shade(b, [v3(-1100, 180, 292), v3(-820, 180, 292), v3(-820, 300, 276), v3(-1100, 300, 276)], [0.72, 0.26, 0.15], 10);
  b.prop('table', -1040, 240, U, 0); b.prop('pot_plant', -844, 270, U); b.prop('lamp_hang', -960, 120, U - 14, 0, { variant: 0, scale: 0.6 });
}

/** Sides of houses and walls that can only be seen from the far end of a square, from a roof or from inside a passage. They come last: windows are drawn by lot, and nothing before them shall change. */
function backs(b: MapBuilder): void {
  const inside = (ax: number, ay: number, bx: number, by: number, z0: number, z1: number, sk: Skin, openings: Opening[] = []): void => { b.wall(ax, ay, bx, by, z0, z1, { t: 12, out: null, in: sk, solid: false, top: false, kind: 'back', openings: openings.map((o) => ({ ...o, frame: undefined, bare: true })) }); };
  // the gate square
  facade(b, -420, 1260, -180, 1260, 96, 280, white, { auto: true, ground: 96 }); facade(b, -340, 820, -436, 820, 96, 318, cream, { auto: true, ground: 96, doors: false }); facade(b, -420, 1500, -180, 1500, 280, 292, cream, 'plain');
  // the court of site A: behind the arcade, and the inner side of the wall between court and terrace
  facade(b, -820, 1260, -820, 972, 80, 350, ochre, 'plain'); facade(b, -820, 972, -420, 972, 318, 350, ochre, 'plain');
  inside(-820, 180, -1100, 180, 64, 334, WHITE, [{ at: 80, w: 116, h: 98, arch: 'low', rise: 16 }, { at: 140, w: 256, h: 112, sill: 112 }]);
  b.quad(v3(-820, 892, 64), v3(0, -1, 0), v3(0, 0, 1), 60, 16, STONE);
  // beside the upper door of site B, where one could fall out of the town
  building(b, 860, 760, 940, 820, 0, 262, adobe, { e: { auto: true, ground: 128, doors: false }, n: null, s: null, w: null }, { clutter: false });
  // both ends of the vaulted passage
  inside(-1410, 180, -1590, 180, 64, 232, { mat: 'sandstone' }, [{ at: 90, w: 156, h: 152, arch: 'pointed', rise: 80 }]); inside(-1590, -120, -1410, -120, 48, 232, { mat: 'sandstone' }, [{ at: 90, w: 156, h: 164, arch: 'pointed', rise: 84 }]);
  // threshold and wall between tea house and bazaar
  b.quad(v3(-640, -212, 32), v3(0, 1, 0), v3(0, 0, 1), 104, 16, STONE); b.quad(v3(-664, 40, 48), v3(1, 0, 0), v3(0, 0, 1), 24, 258, { mat: 'plaster', tint: [0.9, 0.98, 0.86] });
}

function pottery(b: MapBuilder): void {
  const X0 = 880, Y0 = -900, X1 = 1600, Y1 = -160, H = 176, W: Skin = { mat: 'adobe', tint: [1.35, 1.24, 1.08], mat2: 'brick', wear: 0.14 };
  const g: Skin = { mat: 'dirt', tint: [1.5, 1.35, 1.15] }, wd: Skin = { mat: 'wood', tint: [1, 0.88, 0.74] };
  const cx0 = 1060, cy0 = -720, cx1 = 1420, cy1 = -380, D = -24;
  b.floor(X0, Y0, X1, cy0, 0, g); b.floor(X0, cy1, X1, Y1, 0, g); b.floor(X0, cy0, cx0, cy1, 0, g); b.floor(cx1, cy0, X1, cy1, 0, g);
  b.floor(cx0, cy0 + 36, cx1, cy1 - 36, D, SAND);
  b.stairs(cx0, cy1 - 36, cx1, cy1, D, 0, '+y', { mat: 'sandstone' }); b.stairs(cx0, cy0, cx1, cy0 + 36, D, 0, '-y', { mat: 'sandstone' });
  b.box(cx0 - 8, cy0, D, cx0, cy1, 0.02, STONE, { n: null, s: null, w: null, kind: 'kerb' }); b.box(cx1, cy0, D, cx1 + 8, cy1, 0.02, STONE, { n: null, s: null, e: null, kind: 'kerb' });
  b.wall(X0, Y0, X1, Y0, 0, H + 40, { t: 20, out: ADOBE, in: W, openings: [{ at: 220, w: 124, h: 128, arch: 'low', rise: 18, frame: 'wood' }], kind: 'pottery' });
  b.wall(X1, Y0, X1, Y1, 0, H + 40, { t: 20, out: null, in: W, kind: 'pottery' });
  b.wall(X0, Y1, X0, Y0, 0, H + 40, { t: 20, out: null, in: W, kind: 'pottery' });
  moulding(b, X0, Y0, X1, Y0, H + 38, 6, 3, 'sandstone', [1, 0.97, 0.92]);
  // veranda roof around the open court
  const roof = (x0: number, y0: number, x1: number, y1: number): void => { b.box(x0, y0, H, x1, y1, H + 14, W, { bottom: wd, top: { mat: 'adobe', tint: [1.2, 1.1, 0.96], lm: 48 }, kind: 'roof' }); };
  roof(X0 + 20, Y0 + 20, X1 - 20, cy0 + 10); roof(X0 + 20, cy1 - 10, X1 - 20, Y1); roof(X0 + 20, cy0 + 10, cx0 + 10, cy1 - 10); roof(cx1 - 10, cy0 + 10, X1 - 20, cy1 - 10);
  const k = b.detail(1240, -550);
  k.with({ mat: 'beam', tint: [1, 0.86, 0.7] }, () => {
    for (let x = X0 + 40; x < X1 - 20; x += 50) { k.at(x, 0, H - 5, () => k.rot('x', 90, () => { k.cyl(5, 730 - 20 + 0, 880, 8); })); k.at(x, 0, H - 5, () => k.rot('x', 90, () => k.cyl(5, 160, 390, 8))); }
    for (let y = cy0 + 30; y < cy1; y += 50) { k.at(0, y, H - 5, () => k.rot('y', 90, () => { k.cyl(5, X0 + 20, cx0 + 20, 8); k.cyl(5, cx1 - 20, X1 - 20, 8); })); }
    k.box(cx0 - 2, cy0 - 2, H - 20, cx1 + 2, cy0 + 9, H - 10, 1); k.box(cx0 - 2, cy1 - 9, H - 20, cx1 + 2, cy1 + 2, H - 10, 1); k.box(cx0 - 2, cy0, H - 20, cx0 + 9, cy1, H - 10, 1); k.box(cx1 - 9, cy0, H - 20, cx1 + 2, cy1, H - 10, 1);
  });
  for (const x of [cx0 + 4, 1180, 1300, cx1 - 4]) for (const y of [cy0 + 3 - 6, cy1 - 3 + 6]) column(b, x, y, 0, H - 18, 'wood', { tint: [1.2, 1.02, 0.85] });
  for (const y of [-600, -500]) for (const x of [cx0 - 6, cx1 + 6]) column(b, x, y, 0, H - 18, 'wood', { tint: [1.2, 1.02, 0.85], yaw: 90 });
  // kilns
  for (const [x, y] of [[1520, -820], [1530, -560], [950, -300]] as const) {
    b.object('kiln', x - 48, y - 48, 0, x + 48, y + 48, 104, 'adobe', () => {
      const q = b.detail(x, y);
      q.at(x, y, 0, () => { q.with({ mat: 'brick', tint: [1.3, 1.1, 0.9] }, () => { q.lathe([[50, 0], [50, 22], [46, 24]], 22, { crease: 30 }); }); q.with({ mat: 'adobe', tint: [1.3, 1.15, 1] }, () => q.lathe([[46, 24], [44, 50], [36, 74], [22, 92], [10, 98], [10, 112], [7, 112], [7, 90]], 22, { crease: 50 })); q.rot('z', x > 1300 ? 180 : 0, () => { q.with({ mat: 'brick' }, () => { q.box(36, -20, 0, 54, -13, 40, 1); q.box(36, 13, 0, 54, 20, 40, 1); q.box(36, -20, 38, 54, 20, 46, 1); }); q.with({ mat: 'emissive', tint: [1, 0.34, 0.08] }, () => q.poly([v3(47.6, -13, 4), v3(47.6, 13, 4), v3(44, 13, 38), v3(44, -13, 38)])); }); });
      b.cylB(x, y, 0, 50, 48, 'adobe'); b.cylB(x, y, 50, 96, 34, 'adobe');
      b.light(x + (x > 1300 ? -62 : 62), y, 22, [1, 0.42, 0.14], 24, 320, { flicker: 0.35 });
      b.emitter('fire', x, y, 24, 420, 0.5);
    });
  }
  b.prop('shelf', 930, -560, 0, 90); b.prop('shelf', 930, -640, 0, 90); b.prop('shelf', 1330, -186, 0, 0); b.prop('shelf', 1410, -186, 0, 0); b.prop('table', 1480, -260, 0, 10); b.prop('table', 960, -820, 0, 90);
  for (const [x, y, s, v] of [[1500, -700, 1, 0], [1530, -668, 0.8, 1], [1480, -660, 0.7, 2], [1010, -200, 1, 1], [1046, -206, 0.8, 3], [1100, -640, 1.1, 0], [1390, -430, 1, 2], [1384, -470, 0.7, 1], [920, -430, 1, 3], [1300, -860, 0.9, 0], [1334, -866, 1.1, 2]] as const) b.prop('jar', x, y, x > cx0 && x < cx1 && y > cy0 + 36 && y < cy1 - 36 ? D : 0, x, { scale: s, variant: v });
  b.prop('tree', 1240, -540, D, 0, { scale: 0.72, variant: 2 }); b.prop('crate', 1330, -600, D, 12); b.prop('crate', 1126, -470, D, -8); b.prop('sacks', 1400, -800, 0, 0); b.prop('barrel', 1100, -850, 0); b.prop('cart', 1010, -760, 0, 90);
  for (let i = 0; i < 6; i++) b.prop('grass', 1180 + i * 22, -520 - (i % 3) * 30, D, i * 60);
  for (const [x, y] of [[980, -480], [1500, -440], [1240, -270], [1240, -810]] as const) b.prop('lamp_hang', x, y, H - 6, 0, { variant: 0, scale: 0.8 });
  b.reverb('room', X0, Y0, -24, X1, Y1, H);
}

function siteB(b: MapBuilder): void {
  const X0 = 860, Y0 = -160, X1 = 1760, Y1 = 760, H = 312, G = 128, T = 24;
  const inn: Skin = { mat: 'plaster', tint: [0.92, 0.88, 0.78], mat2: 'brick', wear: 0.42, plinth: { h: 52, mat: 'sandstone' } };
  const fl: Skin = { mat: 'pavers', tint: [0.92, 0.9, 0.88] }, wd: Skin = { mat: 'wood', tint: [0.95, 0.82, 0.7] };
  b.reverb('hall', X0, Y0, 0, X1, Y1, H);
  b.floor(X0, Y0, X1, 324, 0, fl, 16); b.floor(X0, 416, X1, Y1, 0, fl, 16); b.floor(1104, 324, X1, 416, 0, fl, 16); b.floor(X0, 324, 908, 416, 0, fl, 16);
  const hw = (at: number, w = 60): Opening => ({ at, w, h: 64, sill: 208, arch: 'round', fill: 'glass', frame: 'stone' });
  b.wall(X0, Y1, X0, Y0, 0, H + 34, { t: T, out: STONE, in: inn, kind: 'warehouse', openings: [{ at: 636, w: 124, h: 132, arch: 'low', rise: 20, frame: 'voussoir' }, hw(140), hw(300), hw(460), hw(800)] });
  b.wall(X0, Y0, X1, Y0, 0, H + 34, { t: T, out: STONE, in: inn, kind: 'warehouse', openings: [{ at: 380, w: 124, h: 132, arch: 'low', rise: 20, frame: 'voussoir' }, hw(150), hw(560), hw(740)] });
  b.wall(X1, Y0, X1, Y1, 0, H + 34, { t: T, out: STONE, in: inn, kind: 'warehouse', openings: [hw(140), hw(320), hw(500), hw(700)] });
  b.wall(X1, Y1, X0, Y1, 0, H + 34, { t: T, out: STONE, in: inn, kind: 'warehouse', openings: [{ at: 740, w: 116, h: 116, sill: G, arch: 'low', rise: 16, frame: 'voussoir' }] });
  // gallery north and east
  const gal = (x0: number, y0: number, x1: number, y1: number): void => { b.box(x0, y0, G - 12, x1, y1, G, wd, { bottom: { mat: 'wood', tint: [0.8, 0.7, 0.6] }, kind: 'gallery' }); };
  gal(X0 + T, 610, X1 - T, Y1 - T); gal(1600, 180, X1 - T, 610);
  b.stairs(X0 + T + 4, 430, X0 + T + 92, 610, 0, G, '+y', { mat: 'wood', tint: [1, 0.88, 0.74] }, { under: null });
  b.stairs(1624, -12, 1712, 180, 0, G, '+y', { mat: 'wood', tint: [1, 0.88, 0.74] }, { under: null });
  const k = b.detail(1300, 300);
  const rail = (x0: number, y0: number, x1: number, y1: number): void => {
    k.with({ mat: 'beam', tint: [1.1, 0.95, 0.8] }, () => {
      const ax = Math.abs(x1 - x0) > Math.abs(y1 - y0), L = ax ? x1 - x0 : y1 - y0, n = Math.max(1, Math.round(Math.abs(L) / 64));
      for (const z of [18, 36]) k.box(Math.min(x0, x1) - 1.6, Math.min(y0, y1) - 1.6, G + z - 2, Math.max(x0, x1) + 1.6, Math.max(y0, y1) + 1.6, G + z + 2, 0.6);
      for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; k.box(x - 2.4, y - 2.4, G, x + 2.4, y + 2.4, G + 40, 0.6); }
    });
    b.boxB(Math.min(x0, x1) - 1.5, Math.min(y0, y1) - 1.5, G, Math.max(x0, x1) + 1.5, Math.max(y0, y1) + 1.5, G + 38, 'wood', 64);
  };
  rail(X0 + T + 96, 613, 1300, 613); rail(1380, 613, 1602, 613); rail(1602, 613, 1602, 183); rail(1602, 183, 1622, 183); rail(1714, 183, X1 - T - 2, 183);
  // pillars and trusses
  const px = [1160, 1460], py = [40, 280, 520];
  for (const x of px) for (const y of py) {
    b.box(x - 20, y - 20, 0, x + 20, y + 20, H - 34, { mat: 'brick', tint: [1.25, 1.1, 0.95], plinth: { h: 44, mat: 'sandstone' } }, { top: null, kind: 'pillar' });
    k.with({ mat: 'sandstone' }, () => { k.box(x - 23, y - 23, H - 52, x + 23, y + 23, H - 34, 1.6); k.box(x - 22.4, y - 22.4, 40, x + 22.4, y + 22.4, 46, 1.4); });
  }
  k.with({ mat: 'beam', tint: [0.95, 0.82, 0.7] }, () => {
    for (const x of px) k.box(x - 9, Y0 + 20, H - 34, x + 9, Y1 - 20, H - 14, 1.4);
    for (let y = Y0 + 60; y < Y1; y += 80) k.box(X0 + 20, y - 6, H - 15, X1 - 20, y + 6, H + 0.2, 1.2);
    for (const x of [X0 + 220, 1310, 1600]) for (const y of [610]) k.box(x - 6, y - 6, 0, x + 6, y + 6, G - 12, 1);
    for (const y of [190, 400]) k.box(1602, y - 6, 0, 1614, y + 6, G - 12, 1);
    for (const x of px) for (const y of py) for (const s of [-1, 1]) k.at(x, y, 0, () => k.rot('z', s > 0 ? 90 : -90, () => k.extrude([[20, H - 80], [26, H - 80], [64, H - 34], [54, H - 34]], -5, 5, { bevel: 0.8 })));
  });
  for (const x of [X0 + 220, 1310, 1600]) b.boxB(x - 6, 604, 0, x + 6, 616, G - 12, 'beam');
  for (const y of [190, 400]) b.boxB(1602, y - 6, 0, 1614, y + 6, G - 12, 'beam');
  // roof with three open skylights
  const sky: [number, number][] = [[60, 200], [300, 440], [540, 640]], sx0 = 1210, sx1 = 1410;
  const roof = (x0: number, y0: number, x1: number, y1: number): void => { b.box(x0, y0, H, x1, y1, H + 14, wd, { bottom: wd, top: { mat: 'adobe', tint: [1.15, 1.06, 0.94], lm: 48 }, kind: 'roof' }); };
  roof(X0 + T, Y0 + T, sx0, Y1 - T); roof(sx1, Y0 + T, X1 - T, Y1 - T);
  let yy = Y0 + T; for (const [a, c] of [...sky, [Y1 - T, 0] as [number, number]]) { roof(sx0, yy, sx1, a); yy = c; }
  for (const [a, c] of sky) {
    k.with({ mat: 'beam', tint: [0.9, 0.78, 0.66] }, () => { for (let i = 1; i < 4; i++) k.box(sx0 + ((sx1 - sx0) * i) / 4 - 2, a, H + 8, sx0 + ((sx1 - sx0) * i) / 4 + 2, c, H + 13, 0.5); });
    b.clip(sx0, a, H + 6, sx1, c, H + 14);
  }
  // cargo: the plant area
  b.prop('crate', 1290, 330, 0, 0); b.prop('crate', 1290, 330, 64, 9); b.prop('crate', 1356, 336, 0, 4); b.prop('crate', 1292, 262, 0, -6); b.prop('crate_small', 1340, 280, 0, 12);
  b.prop('crate_long', 1500, 610 - 90, 0, 90); b.prop('crate', 1540, 60, 0, 5); b.prop('crate', 1548, -8, 0, 0); b.prop('crate', 1544, 26, 64, -10);
  b.prop('cart', 1090, 20, 0, 250); b.prop('sacks', 1010, -90, 0, 20); b.prop('sacks', 1420, 100, 0, 80); b.prop('barrel', 1700, -110, 0); b.prop('barrel', 1672, -120, 0); b.prop('barrel', 1700, -78, 0);
  b.prop('jar', 1226, 520, 0, 0, { variant: 0 }); b.prop('jar', 1258, 532, 0, 0, { variant: 2 }); b.prop('jar', 1240, 560, 0, 0, { variant: 3, scale: 0.8 }); b.prop('rug_stack', 1420, 440, 0, 0); b.prop('pallet', 1440, 200, 0, 14); b.prop('sandbags', 1200, 130, 0, 0);
  b.prop('crate', 1480, 700, G, 0); b.prop('crate_small', 1200, 712, G, 10); b.prop('barrel', 1700, 560, G); b.prop('sacks', 1700, 330, G, 90); b.prop('shelf', 1330, 724, 0, 0); b.prop('shelf', 1410, 724, 0, 0); b.prop('crate', 1710, 460, 0, 0);
  for (const [x, y] of [[1310, 0], [1310, 250], [1310, 480], [1010, 250], [1000, 560], [1600, 90]] as const) b.prop('lamp_hang', x, y, H - 8, 0, { variant: 1, scale: 1.15 });
  b.prop('lamp_hang', 1400, 680, G - 12, 0, { variant: 0, scale: 0.6 }); b.prop('lamp_hang', 1680, 420, G - 12, 0, { variant: 0, scale: 0.6 });
  b.site('B', 1190, 150, 0, 1580, 590, 120);
  // stairwell kerb of the cellar
  const st: Skin = { mat: 'sandstone' };
  b.box(908, 314, 0, 1088, 322, 34, st, { kind: 'rail' }); b.box(908, 418, 0, 1088, 426, 34, st, { kind: 'rail' }); b.box(900, 314, 0, 908, 426, 34, st, { kind: 'rail' });
}

function cellar(b: MapBuilder): void {
  const Z = -136, H = -24, w: Skin = { mat: 'brick', tint: [1.05, 0.95, 0.85] }, f: Skin = { mat: 'cobble', tint: [0.95, 0.9, 0.85] }, c: Skin = { mat: 'brick', tint: [0.95, 0.86, 0.76] };
  // stairs down from the bazaar, east then north then east to B
  b.stairs(-96, 92, 156, 182, Z, 32, '-x', { mat: 'sandstone', tint: [0.9, 0.88, 0.84] }, { under: Z - 8 });
  b.floor(156, 92, 420, 182, Z, f); b.floor(320, 182, 420, 420, Z, f); b.floor(420, 322, 900, 420, Z, f);
  b.stairs(900, 324, 1104, 416, Z, 0, '+x', { mat: 'sandstone', tint: [0.9, 0.88, 0.84] }, { under: Z - 8 });
  const solid = (x0: number, y0: number, x1: number, y1: number, o: { n?: null; s?: null; e?: null; w?: null }, top = H): void => { b.box(x0, y0, Z - 8, x1, y1, top, w, { ...o, top: null, kind: 'cellar' }); };
  solid(-116, 76, 432, 92, { s: null, e: null, w: null }, -8); b.box(-112, 80, -8, 160, 92, 32, w, { s: null, e: null, w: null, top: null, kind: 'cellar' });
  solid(-116, 182, 320, 198, { n: null, w: null }, -8); b.box(-112, 182, -8, 160, 194, 32, w, { n: null, e: null, w: null, top: null, kind: 'cellar' });
  b.box(-116, 92, -8, -96, 182, 32, w, { n: null, s: null, w: null, top: null, kind: 'cellar' });
  solid(420, 76, 436, 322, { s: null, e: null }); solid(304, 198, 320, 436, { s: null, n: null, w: null }); solid(320, 420, 1112, 436, { n: null, e: null, w: null }, -16);
  solid(436, 306, 1112, 322, { s: null, e: null, w: null }, -16); b.box(900, 306, -16, 1108, 324, 0, w, { s: null, e: null, w: null, top: null, kind: 'cellar' }); b.box(900, 416, -16, 1108, 434, 0, w, { n: null, e: null, w: null, top: null, kind: 'cellar' });
  const ceil = (x0: number, y0: number, x1: number, y1: number): void => { b.box(x0, y0, H, x1, y1, H + 8, c, { n: null, s: null, e: null, w: null, top: null, bottom: c, kind: 'ceiling' }); };
  ceil(150, 92, 420, 182); ceil(320, 182, 420, 420); ceil(420, 322, 908, 420);
  b.box(148, 92, H, 160, 182, -8, w, { n: null, s: null, e: null, top: null, bottom: c, kind: 'cellar' }); b.box(900, 322, H, 908, 420, 0, w, { n: null, s: null, w: null, top: null, kind: 'cellar' });
  const k = b.detail(500, 250);
  k.with({ mat: 'beam', tint: [0.9, 0.78, 0.66] }, () => { for (let x = 470; x < 900; x += 90) { k.box(x - 5, 322, H - 11, x + 5, 420, H + 0.2, 1); k.box(x - 5, 322, Z, x + 5, 329, H - 11, 1); k.box(x - 5, 413, Z, x + 5, 420, H - 11, 1); } for (let x = 190; x < 320; x += 90) { k.box(x - 5, 92, H - 11, x + 5, 182, H + 0.2, 1); k.box(x - 5, 92, Z, x + 5, 99, H - 11, 1); k.box(x - 5, 175, Z, x + 5, 182, H - 11, 1); } });
  b.prop('bulb', 230, 137, H - 1, 0); b.prop('bulb', 370, 300, H - 1, 0); b.prop('bulb', 600, 371, H - 1, 0); b.prop('bulb', 800, 371, H - 1, 0);
  b.prop('barrel', 402, 112, Z); b.prop('jar', 338, 400, Z, 0, { variant: 1 }); b.prop('crate_small', 520, 400, Z, 4); b.prop('crate_small', 700, 342, Z, -5); b.prop('barrel', 402, 210, Z, 0); b.prop('sacks', 850, 398, Z, 0, { scale: 0.7 });
  b.reverb('tunnel', -96, 76, Z, 1104, 436, -10);
  b.emitter('drip', 420, 350, -60, 500, 0.5);
}

/** Street dressing: shade cloths, wires, stalls, lamps, plants, air conditioners. */
function streets(b: MapBuilder): void {
  // caravan yard
  b.prop('yurt', -640, -1720, 0, 200); b.prop('cart', -250, -1500, 0, 30); b.prop('cart', -80, -1820, 0, 160); b.prop('crate', -820, -1420, 0, 10); b.prop('crate', -820, -1420, 64, -8); b.prop('crate_small', -772, -1400, 0, 0);
  b.prop('sacks', -420, -1840, 0, 20); b.prop('barrel', 150, -1850, 0); b.prop('barrel', 124, -1862, 0); b.prop('palm', -330, -1790, 0, 40, { variant: 0 }); b.prop('palm', 110, -1390, 0, 200, { variant: 2 }); b.prop('palm', -840, -1840, 0, 100, { variant: 4 });
  b.prop('stall', 20, -1356, 0, 0, { variant: 6 }); b.prop('rug_roll', -560, -1590, 0, 60); b.prop('jar', -500, -1660, 0, 0, { variant: 0 }); b.prop('jar', -470, -1640, 0, 0, { variant: 1, scale: 0.8 }); b.prop('lamp_post', -860, -1330, 0); b.prop('lamp_post', 160, -1330, 0);
  for (let i = 0; i < 14; i++) b.prop('grass', b.rng.range(-880, 180), b.rng.chance(0.5) ? b.rng.range(-1890, -1870) : b.rng.range(-1330, -1312), 0, i * 50, { scale: b.rng.range(0.7, 1.2) });
  b.spawnGrid(TEAM.ATT, -340, -1600, 0, 90, 4, 2, 72); b.spawnGrid(TEAM.ATT, -160, -1680, 0, 90, 4, 1, 72);
  b.buyZone(TEAM.ATT, -900, -1900, -10, 200, -1300, 200);
  garland(b, v3(-900, -1380, 240), v3(200, -1420, 250), 60, [[0.7, 0.2, 0.12], [0.14, 0.45, 0.5], [0.78, 0.58, 0.2]]);
  // west street and climb
  b.prop('stall', -1180, -1500, 0, 0, { variant: 2 }); b.prop('barrel', -1390, -1600, 0); b.prop('crate', -1630 + 10, -1590, 0, 5); b.prop('crate_small', -1626, -1540, 0, 0); b.prop('sacks', -960, -1610, 0, 90);
  shade(b, [v3(-1320, -1640, 214), v3(-1140, -1640, 214), v3(-1140, -1440, 232), v3(-1320, -1440, 232)], [0.72, 0.26, 0.15]);
  shade(b, [v3(-1660, -1040, 232), v3(-1480, -1040, 226), v3(-1480, -900, 226), v3(-1660, -900, 232)], [0.18, 0.42, 0.46]);
  shade(b, [v3(-1660, -820, 250), v3(-1480, -820, 234), v3(-1480, -720, 234), v3(-1660, -720, 250)], [0.78, 0.58, 0.24]);
  b.prop('crate', -1514, -620, 48, 0); b.prop('jar', -1640, -960, 24, 0, { variant: 2, solid: true }); b.prop('pot_plant', -1504, -1240, 0);
  balcony(b, -1660, -560, -1660, -1120, 120, 300, 148, 44, { tint: [1.3, 1.1, 0.9] });
  // well square
  b.prop('well', -1500, -330, 48, 20); b.prop('poplar', -1700, -500, 48, 0, { variant: 1 }); b.prop('poplar', -1700, -180, 48, 90, { variant: 2 }); b.prop('poplar', -1300, -500, 48, 30, { variant: 3 });
  b.prop('bench', -1730, -340, 48, 90); b.prop('stall', -1310, -300, 48, -90, { variant: 5 }); b.prop('crate', -1290, -160, 48, 0); b.prop('crate_small', -1340, -150, 48, 22); b.prop('sacks', -1640, -160, 48, 0);
  b.prop('crate_long', -1590, -470, 48, 14); b.prop('lamp_post', -1620, -520, 48); b.prop('pot_plant', -1258, -390, 48);
  shade(b, [v3(-1240, -260, 210), v3(-1240, -120, 210), v3(-1100, -120, 224), v3(-1100, -260, 224)], [0.7, 0.64, 0.5], 8);
  // silk street
  b.prop('stall', -420, -1180, 0, 90, { variant: 7 }); b.prop('rug_stack', -272, -1010, 6, 90, { solid: true }); b.prop('crate', -282, -780, 26, 0); b.prop('barrel', -430, -640, 32); b.prop('jar', -434, -600, 32, 0, { variant: 1 }); b.prop('stall', -268, -600, 32, -90, { variant: 2 });
  shade(b, [v3(-460, -1240, 206), v3(-240, -1240, 214), v3(-240, -1090, 214), v3(-460, -1090, 206)], [0.74, 0.55, 0.2]);
  shade(b, [v3(-460, -960, 236), v3(-240, -960, 224), v3(-240, -820, 224), v3(-460, -820, 236)], [0.68, 0.2, 0.13]);
  shade(b, [v3(-460, -720, 226), v3(-240, -720, 240), v3(-240, -640, 240), v3(-460, -640, 226)], [0.17, 0.4, 0.44]);
  balcony(b, -460, -1300, -460, -880, 210, 360, 132, 42, { tint: [1.25, 1.06, 0.88], roof: true }); balcony(b, -240, -960, -240, -1300, 60, 190, 130, 40, { rail: 'iron' });
  // south-east and clay streets
  b.prop('cart', 480, -1650, 0, 8); b.prop('stall', 760, -1536, 0, 0, { variant: 4 }); b.prop('barrel', 330, -1530, 0); b.prop('crate', 960, -1660, 0, 0); b.prop('crate_small', 910, -1668, 0, 15); b.prop('tire', 610, -1530, 0, 0); b.prop('sacks', 1160, -1660, 0, 0);
  b.prop('crate', 1040, -1180, 0, 7); b.prop('crate', 1040, -1180, 64, -5); b.prop('jar', 1172, -960, 0, 0, { variant: 0 }); b.prop('jar', 1170, -996, 0, 0, { variant: 1, scale: 0.85 }); b.prop('jar', 1030, -930, 0, 0, { variant: 2 }); b.prop('pot_plant', 1180, -1400, 0); b.prop('gas', 1186, -1240, 0);
  shade(b, [v3(560, -1700, 210), v3(720, -1700, 210), v3(720, -1500, 222), v3(560, -1500, 222)], [0.16, 0.42, 0.46]);
  shade(b, [v3(1000, -1420, 214), v3(1200, -1420, 226), v3(1200, -1290, 226), v3(1000, -1290, 214)], [0.72, 0.26, 0.15]);
  balcony(b, 1200, -1260, 1200, -1700, 140, 290, 134, 42, { tint: [1.25, 1.06, 0.88] });
  b.prop('lamp_post', 960, -1530, 0);
  // wires, lanterns, air conditioners
  wire(b, v3(-1660, -1300, 250), v3(-1480, -1260, 262), 18); wire(b, v3(-1660, -1290, 246), v3(-1480, -1180, 230), 22); wire(b, v3(-460, -1140, 262), v3(-240, -1060, 238), 20); wire(b, v3(-460, -780, 230), v3(-240, -700, 280), 24); wire(b, v3(640, -1500, 230), v3(700, -1700, 236), 20); wire(b, v3(1000, -1100, 230), v3(1200, -1060, 210), 16);
  const ac = (x: number, y: number, z: number, yaw: number): void => { b.prop('ac_unit', x, y, z, yaw); };
  ac(-1480, -1340, 118, -90); ac(-460, -960, 176, 90); ac(-240, -1120, 170, -90); ac(1000, -1330, 122, 90); ac(1200, -1040, 116, -90); ac(-340, 470, 200, 90); ac(620, 90, 118, 90); ac(-1660, -1420, 122, 90); ac(520, -1500, 128, 0); ac(300, -1700, 128, 180);
  const lan = (x: number, y: number, z: number, yaw: number): void => { b.prop('lantern', x, y, z, yaw); };
  lan(-1580 - 6, -120, 170, 0); lan(-1414, -120, 170, 0); lan(-444, -520, 150, 0); lan(-256, -520, 150, 0); lan(-318, 200, 150, 180); lan(-162, 200, 150, 180); lan(160, -240 + 6, 130, 90); lan(860, 34, 130, -90); lan(860, 214 - 20, 130, -90); lan(1010, -900, 136, 0); lan(1190, -900, 136, 0); lan(-1090, -120, 130, 180); lan(-1240, -200 - 60, 140, -90);
  b.decal('sign:ШАЙХАНА', -1100 - 1, -190, 188, v3(-1, 0, 0), 96, 26, { tint: [0.95, 0.85, 0.6] });
  b.decal('sign:БАЗАР', -350, -521, 269, v3(0, -1, 0), 104, 26, { tint: [0.95, 0.86, 0.62] }); // above the cornice of the portal, which hid it before
  b.decal('sign:ҚЫШ ШЕБЕРХАНАСЫ', 1100, -901, 160, v3(0, -1, 0), 150, 24, { tint: [0.95, 0.86, 0.62] });
  b.decal('letter:A', -1500, 181, 252, v3(0, 1, 0), 46, 46, { tint: [0.8, 0.2, 0.12] }); b.decal('letter:B', 859, 124, 178, v3(-1, 0, 0), 60, 60, { tint: [0.8, 0.2, 0.12] }); b.decal('letter:B', 1240, -161, 228, v3(0, -1, 0), 60, 60, { tint: [0.8, 0.2, 0.12] });
  b.decal('arrow:<A', -1241, -430, 130, v3(-1, 0, 0), 70, 40, { tint: [0.75, 0.2, 0.12] }); b.decal('arrow:<B', 1199, -1320, 136, v3(-1, 0, 0), 70, 40, { tint: [0.75, 0.2, 0.12] });
  b.emitter('wind', -1000, -1540, 260, 1400, 0.5); b.emitter('birds', -1600, -400, 260, 900, 0.7); b.emitter('birds', 200, 1300, 320, 1000, 0.6); b.emitter('water', -1290, 550, 80, 420, 0.6); b.emitter('flies', -100, -452, 60, 200, 0.25);
}

/** Rooftops and domes outside the playable area. */
function skyline(b: MapBuilder): void {
  const out = (x0: number, y0: number, x1: number, y1: number, z: number, s: { n?: 'plain' | null; s?: 'plain' | null; e?: 'plain' | null; w?: 'plain' | null }, st: BuildStyle = far): void => building(b, x0, y0, x1, y1, -16, z, st, { n: s.n ?? null, s: s.s ?? null, e: s.e ?? null, w: s.w ?? null });
  out(-2400, -1500, -2100, -900, 440, { e: 'plain', s: 'plain', n: 'plain' }); out(-2360, -600, -2060, 0, 380, { e: 'plain', s: 'plain', n: 'plain' }); out(-900, -2520, -500, -2240, 400, { n: 'plain', e: 'plain', w: 'plain' }); out(300, -2460, 700, -2140, 440, { n: 'plain', e: 'plain', w: 'plain' });
  out(1560, -1700, 1900, -1200, 420, { w: 'plain', n: 'plain', s: 'plain' }); out(1700, -900, 2000, -300, 380, { w: 'plain', n: 'plain', s: 'plain' }); out(-1400, 1360, -1000, 1700, 470, { s: 'plain', e: 'plain', w: 'plain' }); out(500, 1800, 900, 2100, 460, { s: 'plain', e: 'plain', w: 'plain' });
  dome(b, -700, -2380, 400, 90, { drum: 46, ribs: 20 }); dome(b, 1730, -1450, 420, 100, { drum: 50, ribs: 22 }); dome(b, -1200, 1530, 470, 100, { drum: 50, ribs: 22 }); minaret(b, 640, -2300, 430, 460, 40, { solid: false }); minaret(b, 1880, -700, 370, 420, 38, { solid: false }); minaret(b, -2230, -300, 380, 520, 44, { solid: false });
}
