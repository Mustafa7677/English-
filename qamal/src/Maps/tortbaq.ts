/**
 * ТӨРТБАҚ — a small map for duels: the court of a khan's palace, laid out as four raised gardens with water between them.
 * Three walks lead from the gate to the palace, one crosses them at the fountain, and a gallery runs along each side.
 * Everything stands twice, the second time turned by half a turn, so neither side has it better. Quick fights on a small
 * court are known from classic shooters; plan, proportions and buildings are our own.
 */
import { v3 } from '../Physics/vec.ts';
import { MapBuilder, type Opening, type Skin } from './builder.ts';
import { dress } from './dress.ts';
import { dome, garland, moulding, screen, type BuildStyle } from './kit.ts';
import { Plan, type Dir } from './plan.ts';
import { TEAM, type MapData, type MapMeta } from './types.ts';

export const TORTBAQ_META: MapMeta = {
  id: 'tortbaq',
  name: { kk: 'Төртбақ', ru: 'Четыре сада', en: 'Four Gardens' },
  blurb: { kk: 'Хан сарайының ауласы: төрт бақ, ортада субұрқақ. Жекпе-жекке арналған шағын карта.', ru: 'Двор ханского дворца: четыре сада и фонтан. Маленькая карта для поединков.', en: 'The court of a palace: four gardens around a fountain. A small map for duels.' },
  theme: 'oasis', modes: ['deathmatch', 'practice'],
  env: {
    sunAz: 24, sunEl: 36, sunColor: [1, 0.87, 0.7], sunPower: 10.6, zenith: [0.15, 0.33, 0.7], horizon: [0.74, 0.7, 0.7], ground: [0.36, 0.35, 0.3], skyPower: 1.32, cloud: 0.42, cloudColor: [1, 0.94, 0.9],
    fogColor: [0.76, 0.74, 0.73], fogDensity: 0.00005, fogHeight: 500, dust: 0.2, exposure: 0.88, saturation: 1.1, warmth: 0.02, contrast: 1.08, skyline: 'river', skylineTint: [0.42, 0.5, 0.52], ambience: 'desert', birds: 0.9, wind: 0.3,
  },
};

const LIME: Skin = { mat: 'plaster', tint: [1.22, 1.18, 1.09], mat2: 'brick', wear: 0.07, plinth: { h: 34, mat: 'marble', tint: [0.9, 0.9, 0.88] } };
const WALL: Skin = { mat: 'brick', tint: [1.7, 1.36, 1.0], plinth: { h: 40, mat: 'sandstone', tint: [0.96, 0.93, 0.88] } };
const TILE: Skin = { mat: 'ceramic', tint: [0.92, 1.08, 1.1], plinth: { h: 26, mat: 'marble', tint: [0.96, 0.95, 0.92] } };
const WALK: Skin = { mat: 'marble', tint: [0.96, 0.93, 0.87] }, YARD: Skin = { mat: 'pavers', tint: [1.1, 1.04, 0.94] }, STAR: Skin = { mat: 'floortile', tint: [0.98, 1.0, 0.98] }, STEP: Skin = { mat: 'marble', tint: [1.0, 0.98, 0.93] }, WOOD: Skin = { mat: 'wood', tint: [1.0, 0.74, 0.5] }, LAWN: Skin = { mat: 'grass', tint: [0.95, 1.08, 0.72], lm: 32 }, BED: Skin = { mat: 'ceramic', tint: [0.62, 0.96, 1.0] };
const SOFFIT: Skin = { mat: 'plaster', tint: [1.16, 1.12, 1.03] };
const BLUE: [number, number, number][] = [[0.3, 0.56, 0.72], [0.34, 0.66, 0.7]], CEDAR: [number, number, number][] = [[1.05, 0.78, 0.54], [0.9, 0.66, 0.46]];
const roof: Skin = { mat: 'plaster', tint: [1.0, 0.98, 0.92], lm: 48 }, marble: BuildStyle['trim'] = { mat: 'marble', tint: [1.0, 0.98, 0.93] };
const palace: BuildStyle = { wall: LIME, trim: marble, roof, parapet: 26, cornice: 'dentil', clutter: 'none', floorH: 240, spacing: 118, window: { w: 44, h: 76, sill: 34, arch: 'pointed', fills: ['lattice', 'window', 'lattice'], frame: 'stone', tints: BLUE }, door: { w: 58, h: 112, arch: 'pointed', fill: 'door', frame: 'stone', tints: CEDAR } };
const portal: BuildStyle = { ...palace, wall: TILE, parapet: 18, spacing: 900 }, fort: BuildStyle = { ...palace, wall: WALL, trim: { mat: 'sandstone', tint: [1.06, 1.02, 0.94] }, parapet: 20, cornice: 'merlon', spacing: 220, floorH: 150, window: { w: 20, h: 56, sill: 60, fills: ['grille'], frame: 'stone', tints: CEDAR } };
/** White stone as high as a man, so that people stand out from it, and tiles only above. */
const garden: BuildStyle = { ...palace, wall: { ...TILE, plinth: { h: 76, mat: 'marble', tint: [1.0, 0.98, 0.93] } }, roof: LAWN, parapet: 9, cornice: 'step', floorH: 900 };
/** Blind arches of tiles and the windows above them. */
const NICHE: Omit<Opening, 'at'> = { w: 92, h: 150, sill: 34, arch: 'pointed', rise: 60, fill: 'tiles', frame: 'stone', depth: 10, tint: [0.92, 1.08, 1.1] }, LIGHT: Omit<Opening, 'at'> = { w: 36, h: 60, sill: 222, arch: 'pointed', fill: 'lattice', frame: 'stone', depth: 8, tint: BLUE[0] };
const row = (o: Omit<Opening, 'at'>, ...at: number[]): Opening[] => at.map((q) => ({ ...o, at: q }));

/** Heights: the galleries, the beds of the channels, the walls of the gardens and the lawn within them. M is half the width of the walks in the middle. */
const G = 64, W = -14, H = 124, L = H + 9, M = 120;

export function buildTortbaq(): MapData {
  const b = new MapBuilder(TORTBAQ_META), p = new Plan(b, { wall: { ...LIME, plinth: { h: 46, mat: 'ceramic', tint: [0.9, 1.06, 1.08] } }, floor: STAR, ceil: WOOD }); p.ledge = { mat: 'marble', tint: [0.94, 0.93, 0.9] };
  /** A rectangle, or the same one turned by half a turn. */
  const at = (s: number, x0: number, y0: number, x1: number, y1: number): [number, number, number, number] => (s > 0 ? [x0, y0, x1, y1] : [-x1, -y1, -x0, -y0]), to = (s: number, d: Dir): Dir => (s > 0 ? d : (`${d[0] === '+' ? '-' : '+'}${d[1]}` as Dir)), W4 = ['w', 'e'] as const;

  p.ground(-M, -M, M, M, 0, STAR);
  for (const s of [1, -1]) {
    // the yard in front of the gate; turned round, the one in front of the palace
    p.ground(...at(s, -520, -760, 520, -400), 0, YARD).ground(...at(s, -760, -760, -520, -580), 0, YARD).ground(...at(s, -620, -580, -520, -452), 0, YARD).ground(...at(s, 520, -760, 760, -580), 0, YARD).ground(...at(s, 520, -580, 620, -452), 0, YARD);
    p.steps(...at(s, -760, -580, -620, -452), 0, G, to(s, '+y'), STEP).steps(...at(s, 620, -580, 760, -452), 0, G, to(s, '+y'), STEP);
    // walks and channels between the gardens
    p.ground(...at(s, -520, -400, -360, -M), 0, WALK).ground(...at(s, 360, -400, 520, -M), 0, WALK).ground(...at(s, -M, -400, -18, -M), 0, WALK).ground(...at(s, 18, -400, M, -M), 0, WALK).ground(...at(s, -18, -400, 18, -M), W, BED);
    p.ground(...at(s, -520, -M, -340, M), 0, WALK).ground(...at(s, -340, -M, -M, -18), 0, WALK).ground(...at(s, -340, 18, -M, M), 0, WALK).ground(...at(s, -340, -18, -M, 18), W, BED);
    // the gallery: two halls, a way behind the stairs in the middle, arches to look and jump through, a door at each end
    p.hall(...at(s, -760, -420, -552, -64), G, 168).hall(...at(s, -760, 64, -552, 420), G, 168).hall(...at(s, -760, -64, -680, 64), G, 168).stairway(...at(s, -680, -64, -552, 64), 0, G, to(s, '-x'), 168, { floor: STEP, flat: true }).hall(...at(s, -552, -64, -520, 64), 0, 186, { arch: 'pointed', rise: 84, frame: 'portal', floor: STEP, ceil: SOFFIT });
    for (const y of [-392, -222, 92, 262]) p.hall(...at(s, -552, y, -520, y + 130), G + 36, 122, { arch: 'pointed', rise: 62, frame: 'stone', floor: STEP, ceil: SOFFIT });
    for (const y of [-452, 420]) p.hall(...at(s, -742, y, -638, y + 32), G, 132, { arch: 'pointed', rise: 52, frame: 'stone', ceil: SOFFIT });
    p.house(...at(s, -1000, -452, -520, 452), 356, palace, { [W4[s > 0 ? 1 : 0]]: { doors: false, ops: row({ ...LIGHT, sill: 254 }, ...[126, 188, 296, 358].flatMap((y) => [y, -y])) } }).house(...at(s, -360, -400, -M, -M), H, garden, { clutter: false, roof: false }).house(...at(s, M, -400, 360, -M), H, garden, { clutter: false, roof: false });
  }
  /** Middles of the arches along the yard of the palace. */
  const COURT = [250, 390, 530, 670];
  // round about: the palace with its gate of tiles in the north, the wall with the gate to the town in the south
  p.house(-150, 760, 150, 1000, 440, portal, { s: { doors: false, avoid: [[-150, 150]], ops: [{ at: 0, w: 172, h: 262, arch: 'pointed', rise: 118, fill: 'gate', frame: 'portal', tint: [0.86, 0.62, 0.42], depth: 14 }] } }).house(-1000, 760, -150, 1000, 324, palace, { s: { doors: false, ops: [...row(NICHE, ...COURT.map((x) => -x)), ...row(LIGHT, ...COURT.map((x) => -x))] } }).house(150, 760, 1000, 1000, 324, palace, { s: { doors: false, ops: [...row(NICHE, ...COURT), ...row(LIGHT, ...COURT)] } });
  p.house(-120, -1000, 120, -760, 352, fort, { n: { doors: false, avoid: [[-120, 120]], ops: [{ at: 0, w: 140, h: 196, arch: 'pointed', rise: 84, fill: 'gate', frame: 'portal', tint: [0.8, 0.56, 0.38], depth: 12 }] } }).house(-1000, -1000, -120, -760, 248, fort, { n: { doors: false } }).house(120, -1000, 1000, -760, 248, fort, { n: { doors: false } });
  p.house(-1000, 452, -760, 760, 324, palace, { e: { doors: false, ops: [...row(NICHE, 656), ...row(LIGHT, 530, 656)] } }).house(760, 452, 1000, 760, 324, palace, { w: { doors: false, ops: [...row(NICHE, 656), ...row(LIGHT, 530, 656)] } }).house(-1000, -760, -760, -452, 248, fort, { e: { doors: false } }).house(760, -760, 1000, -452, 248, fort, { w: { doors: false } });
  p.build();

  // ---------------------------------------------------------------- landmarks
  dome(b, 0, 905, 440, 112, { drum: 60, h: 132, mat: 'ceramic', tint: [0.4, 0.95, 1.05], base: LIME, band: { mat: 'ceramic', tint: [0.8, 1, 1.1] } }); for (const x of [-560, 560]) dome(b, x, 880, 324, 62, { drum: 34, h: 74, mat: 'ceramic', tint: [0.4, 0.95, 1.05], base: LIME });

  // the lawns fill the gardens up to the brim; a band of stone between the marble and the tiles below
  for (const s of [1, -1]) for (const [x0, y0, x1, y1] of [at(s, -360, -400, -M, -M), at(s, M, -400, 360, -M)]) { b.quad(v3(x0 + 4, y0 + 4, L - 0.5), v3(1, 0, 0), v3(0, 1, 0), x1 - x0 - 8, y1 - y0 - 8, LAWN); for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]] as const) moulding(b, ax, ay, bx, by, 74, 5, 2.4, 'marble', [1.0, 0.98, 0.93]); }

  // ---------------------------------------------------------------- water and cover
  b.prop('fountain', 0, 0, 0, 0, { scale: 0.92 }); for (const s of [1, -1]) { b.water(...at(s, -18, -400, 18, -M), W + 8, 8, [0.08, 0.36, 0.4], [0, -0.35 * s]); b.water(...at(s, -340, -18, -M, 18), W + 8, 8, [0.08, 0.36, 0.4], [-0.35 * s, 0]); }
  for (const s of [1, -1]) {
    const put = (kind: string, x: number, y: number, z: number, yaw: number, o: { variant?: number; scale?: number; solid?: boolean } = {}): void => { b.prop(kind, s * x, s * y, z, yaw + (s > 0 ? 0 : 180), o); };
    // a wall of tiles ends the view through the middle, another one that along the gallery; a crate beside a garden, one below an arch to climb in by
    screen(b, ...at(s, -140, -514, 140, -486), 0, 118, portal); screen(b, ...at(s, -760, 214, -660, 238), G, 118, palace); put('crate', -390, -250, 0, 0); put('crate', -486, 326, 0, 0); put('crate_small', 430, -372, 0, 12);
    put('sandbags', -300, -540, 0, 8); put('sandbags', 330, -560, 0, -10); put('crate_long', 470, -470, 0, 90); put('barrel', -500, -600, 0, 0); put('barrel', -478, -612, 0, 40); put('jar', 566, -478, 0, 0, { variant: 1, scale: 1.2 }); put('jar', -566, -478, 0, 0, { variant: 0, scale: 1.2 });
    for (const y of [-330, -190]) { put('bench', -M + 13, y, 0, 90, { variant: 1 }); put('bench', M - 13, y, 0, 90, { variant: 1 }); }
    // gardens: one big tree each, roses and bushes around it
    for (const [x, v] of [[-240, 0], [240, 1]] as const) {
      put('tree', x, -260, L, x * 3, { variant: v, scale: 1.12 }); for (const [dx, dy, k] of [[-86, -100, 1], [82, 102, 0.9], [-84, 88, 1.1], [86, -96, 1]] as const) put('shrub', x + dx, -260 + dy, L, dx * 7, { scale: k, solid: false });
      for (const [dx, dy] of [[-56, -122], [0, -124], [58, -122], [-56, 122], [2, 124], [56, 121]] as const) put('flower_box', x + dx, -260 + dy, L - 6, dy > 0 ? 0 : 180, { variant: (dx + dy) & 1, solid: false }); for (const dy of [-60, 10, 70]) { put('fern', x - 98, -260 + dy, L, dy * 9, { solid: false, scale: 0.9 }); put('grass', x + 40, -260 + dy, L, dy * 5, { solid: false, scale: 1.2 }); }
    }
    // galleries: a carpet with a low table, wares, lamps under the ceiling
    put('table', -664, -292, G, 90); put('samovar', -664, -292, G + 30, 20); for (const [dx, dy, v] of [[-44, 0, 0], [44, 4, 1], [2, -52, 2]] as const) put('cushion', -664 + dx, -292 + dy, G, dx + dy, { variant: v, solid: false }); put('rug_stack', -728, 292, G, 0); put('jar', -728, -92, G, 0, { variant: 2, scale: 1.3 }); put('jar', -580, 78, G, 0, { variant: 0, scale: 1.2 }); put('crate_small', -728, 382, G, 8);
    for (const y of [-330, -160, 160, 330]) put('lamp_hang', -656, y, G + 166, 0, { variant: 0, scale: 0.8 }); for (const y of [-300, -180, 180, 300]) put('rug_hang', -759, y, G + 124, -90, { variant: Math.abs(y / 60) % 3 });
    for (const x of [-740, 740]) put('poplar', x, -742, -2, x, { scale: 0.95 }); for (const x of [-460, 460]) put('lamp_post', x, -738, 0, 0);
  }
  const flags: [number, number, number][] = [[0.2, 0.52, 0.56], [0.86, 0.82, 0.72], [0.72, 0.24, 0.16], [0.86, 0.62, 0.22]]; garland(b, v3(-520, -430, 262), v3(-120, -762, 236), 60, flags); garland(b, v3(520, -430, 262), v3(120, -762, 236), 60, flags); garland(b, v3(-520, 430, 262), v3(-150, 762, 290), 60, flags); garland(b, v3(520, 430, 262), v3(150, 762, 290), 60, flags);
  dress(b, p, { things: ['pot_plant', 'pot_plant', 'flower_box'], often: 1.6, weeds: ['grass', 'fern'], green: 2, lamps: 0.8, wires: 0, coolers: 0, clear: [[-690, -540, 110], [690, -540, 110], [690, 540, 110], [-690, 540, 110], [-520, 0, 140], [520, 0, 140], [0, 740, 230], [0, -740, 230], ...[-1, 1].flatMap((x) => [-1, 1].map((y): [number, number, number] => [x * 440, y * 250, 220]))] });

  // ---------------------------------------------------------------- signs
  const gold: [number, number, number] = [0.98, 0.86, 0.56], lapis: [number, number, number] = [0.1, 0.26, 0.5];
  b.decal('sign:ТӨРТБАҚ', 0, 759, 364, v3(0, -1, 0), 170, 38, { tint: gold }); b.decal('sign:АЙВАН', -519, 0, 264, v3(1, 0, 0), 92, 26, { tint: gold }); b.decal('sign:АЙВАН', 519, 0, 264, v3(-1, 0, 0), 92, 26, { tint: gold }); b.decal('letter:A', -759, 0, G + 104, v3(1, 0, 0), 64, 64, { tint: lapis }); b.decal('letter:B', 759, 0, G + 104, v3(-1, 0, 0), 64, 64, { tint: lapis });

  // ---------------------------------------------------------------- game
  for (const [team, s] of [[TEAM.ATT, 1], [TEAM.DEF, -1]] as const) { const yaw = s > 0 ? 90 : -90; b.spawnGrid(team, 0, -648 * s, 0, yaw, 5, 2, 84); b.spawnGrid(team, -660 * s, -660 * s, 0, yaw, 2, 1, 72); b.spawnGrid(team, 660 * s, -660 * s, 0, yaw, 2, 1, 72); b.buyZone(team, ...((): [number, number, number, number, number, number] => { const [x0, y0, x1, y1] = at(s, -760, -760, 760, -452); return [x0, y0, -20, x1, y1, 260]; })()); }
  b.site('A', -760, -420, G, -552, 420, G + 160); b.site('B', 552, -420, G, 760, 420, G + 160); b.reverb('hall', -760, -452, 0, -520, 452, 240); b.reverb('hall', 520, -452, 0, 760, 452, 240);
  b.emitter('water', 0, 0, 40, 560, 0.7); b.emitter('birds', -230, 250, 200, 800, 0.6); b.emitter('birds', 230, -250, 200, 800, 0.6); b.emitter('wind', 0, 0, 300, 900, 0.2);

  // ---------------------------------------------------------------- names of places
  b.callout('Қақпа алды', 'У ворот', 'Gate yard', -760, -760, 760, -400); b.callout('Сарай алды', 'У дворца', 'Palace yard', -760, 400, 760, 760); b.callout('Субұрқақ', 'Фонтан', 'Fountain', -M, -M, M, M); b.callout('Батыс айван', 'Западная галерея', 'West gallery', -760, -452, -520, 452); b.callout('Шығыс айван', 'Восточная галерея', 'East gallery', 520, -452, 760, 452);
  b.callout('Орта жол', 'Средняя аллея', 'Middle walk', -M, -400, M, 400); b.callout('Батыс жол', 'Западная аллея', 'West walk', -520, -400, -360, 400); b.callout('Шығыс жол', 'Восточная аллея', 'East walk', 360, -400, 520, 400); b.callout('Көлденең жол', 'Поперечная аллея', 'Cross walk', -360, -M, 360, M);
  return b.finish();
}
