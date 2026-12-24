import { describe, expect, it } from 'vitest';
import { walkGrid } from '../Bots/navgen.ts';
import { MapBuilder, type Skin } from '../Maps/builder.ts';
import type { BuildStyle } from '../Maps/kit.ts';
import { Plan } from '../Maps/plan.ts';
import { SARAI_META } from '../Maps/sarai.ts';
import type { Face, MapData } from '../Maps/types.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';

const WALL: Skin = { mat: 'plaster' }, SAND: Skin = { mat: 'sand' }, IN: Skin = { mat: 'brick' };
const PLAIN: BuildStyle = {
  wall: WALL, roof: { mat: 'adobe' }, trim: { mat: 'sandstone', tint: [1, 1, 1] }, parapet: 20, cornice: 'none', floorH: 124, spacing: 118, clutter: 'none',
  window: { w: 38, h: 58, sill: 44, fills: ['shutter'], frame: 'wood', tints: [[1, 1, 1]] }, door: { w: 52, h: 98, fill: 'door', frame: 'wood', tints: [[1, 1, 1]] },
};
interface Town { map: MapData; w: CollisionWorld; p: Plan }
const town = (draw: (p: Plan) => void): Town => { const b = new MapBuilder({ ...SARAI_META, id: 'plan' }), p = new Plan(b, { wall: IN, floor: IN, ceil: IN }); draw(p); p.build(); const map = b.finish(); return { map, w: new CollisionWorld(map.brushes), p }; };
/** Houses around a square of ground, so that nobody can leave it. */
const ring = (p: Plan, x0: number, y0: number, x1: number, y1: number, h = 260): void => { p.house(x0 - 100, y0 - 100, x1 + 100, y0, h, PLAIN); p.house(x0 - 100, y1, x1 + 100, y1 + 100, h, PLAIN); p.house(x0 - 100, y0, x0, y1, h, PLAIN); p.house(x1, y0, x1 + 100, y1, h, PLAIN); };
const facing = (m: MapData, n: V3, at: (q: V3) => boolean): Face[] => m.faces.filter((f) => Math.abs(f.n.x - n.x) + Math.abs(f.n.y - n.y) + Math.abs(f.n.z - n.z) < 0.01 && f.p.every(at));
const solid = (w: CollisionWorld, x: number, y: number, z: number): boolean => (w.contentsAt(v3(x, y, z)) & (C.SOLID | C.DETAIL)) !== 0;
/** Everywhere that somebody can walk from there. */
const reach = (w: CollisionWorld, x: number, y: number, z: number): V3[] => walkGrid(w, [v3(x, y, z)]).nodes.map((n) => v3(n.i * 16, n.j * 16, n.z));

describe('a town drawn as a plan', () => {
  it('shows a house only where somebody can stand in front of it', () => {
    const { map } = town((p) => { p.ground(0, 0, 600, 600, 0, SAND); ring(p, 0, 0, 600, 600); });
    // the northern house looks south onto the square, and nowhere else
    expect(facing(map, v3(0, -1, 0), (q) => q.y === 600).length).toBeGreaterThan(0);
    // its back is one plain face that keeps the sun out, without windows
    for (const back of [facing(map, v3(0, 1, 0), (q) => q.y === 700), facing(map, v3(1, 0, 0), (q) => q.y >= 600 && q.x === 700)]) expect(back.map((f) => f.p.length)).toEqual([4]); expect(map.details.every(({ kit }) => kit.pos.every((v, i) => i % 3 !== 1 || v < 705))).toBe(true);
    // only the part that borders on the square, not the ends beside the other houses
    expect(facing(map, v3(0, -1, 0), (q) => q.y === 600).every((f) => f.p.every((q) => q.x >= -0.01 && q.x <= 600.01))).toBe(true);
  });
  it('shows what stands out above a lower neighbour', () => {
    const { map } = town((p) => { p.ground(0, 0, 600, 600, 0, SAND); ring(p, 0, 0, 600, 600, 200); p.house(0, 700, 600, 800, 330, PLAIN); });
    const up = facing(map, v3(0, -1, 0), (q) => q.y === 700); expect(up.length).toBeGreaterThan(0); expect(Math.min(...up.flatMap((f) => f.p.map((q) => q.z)))).toBe(200); expect(Math.max(...up.flatMap((f) => f.p.map((q) => q.z)))).toBe(350);
  });
  it('is only finished when nobody can walk out of it', () => {
    expect(() => town((p) => { p.ground(0, 0, 600, 600, 0, SAND); p.house(-100, -100, 700, 0, 260, PLAIN); })).toThrow(/open/);
    expect(() => town((p) => { p.ground(0, 0, 600, 600, 0, SAND); ring(p, 0, 0, 600, 600); p.house(500, 500, 640, 640, 200, PLAIN); })).toThrow(/overlap/);
  });
  it('gives every ledge a wall, beside a slope as well', () => {
    const { map, w } = town((p) => { p.ground(0, 0, 300, 600, 64, SAND); p.ground(300, 0, 600, 300, 0, SAND); p.slope(300, 300, 600, 600, 0, 64, '+y', SAND); ring(p, 0, 0, 600, 600); });
    const wall = facing(map, v3(1, 0, 0), (q) => q.x === 300), z = wall.flatMap((f) => f.p.map((q) => q.z)); expect(Math.min(...z)).toBe(0); expect(Math.max(...z)).toBe(64); expect(wall.length).toBe(2); expect(solid(w, 290, 100, 5)).toBe(true); expect(solid(w, 290, 400, 5)).toBe(true); expect(solid(w, 310, 100, 5)).toBe(false);
    // half way up the slope the wall is only half as high
    const slanted = wall.find((f) => f.p.some((q) => q.y > 301))!; expect(slanted.p.length).toBe(3); expect(reach(w, 450, 100, 0).some((q) => q.x < 200 && q.z > 60)).toBe(true);
  });
  it('puts doors where the street is level, and at its height', () => {
    const { p } = town((q) => { q.ground(0, 0, 900, 200, 0, SAND); q.slope(900, 0, 1300, 200, 0, 90, '+x', SAND); q.ground(1300, 0, 2600, 200, 90, SAND); ring(q, 0, 0, 2600, 200, 420); });
    const long = p.fronts.filter((f) => Math.abs(f.bx - f.ax) > 2000), doors = long.flatMap((f) => f.ops.filter((o) => o.fill === 'door').map((o) => ({ x: f.ax + Math.sign(f.bx - f.ax) * o.at, z: f.g + (o.sill ?? 0) }))); expect(doors.length).toBeGreaterThan(5);
    for (const d of doors) { expect(d.x < 875 || d.x > 1325).toBe(true); expect(d.z).toBe(d.x < 900 ? 0 : 90); } expect(doors.some((d) => d.z === 90)).toBe(true);
    // windows never end in the ground
    for (const f of long) for (const o of f.ops) if (o.fill !== 'door') { const x = f.ax + Math.sign(f.bx - f.ax) * o.at; expect(f.g + (o.sill ?? 0)).toBeGreaterThan((x < 900 ? 0 : x > 1300 ? 90 : ((x - 900) / 400) * 90) + 15); }
  });
});

describe('a hall in a house', () => {
  // a street in the south, a yard in the north, between them a house with a hall that has a door to each side and a room beside it
  const { map, w } = town((p) => {
    p.ground(0, 0, 600, 200, 0, SAND); p.ground(0, 600, 600, 800, 0, SAND); p.house(0, 200, 600, 600, 280, PLAIN); p.house(-100, -100, 700, 0, 260, PLAIN); p.house(-100, 800, 700, 900, 260, PLAIN); p.house(-100, 0, 0, 800, 260, PLAIN); p.house(600, 0, 700, 800, 260, PLAIN);
    p.hall(200, 224, 400, 576, 0, 140); p.hall(240, 200, 360, 224, 0, 112, { arch: 'pointed', rise: 40 }); p.hall(240, 576, 360, 600, 0, 112); p.hall(400, 360, 420, 460, 0, 104); p.hall(420, 300, 580, 520, 0, 140);
  });
  it('is hollow, and the house around it is not', () => { for (const [x, y] of [[300, 400], [300, 212], [300, 588], [410, 410], [500, 400]] as const) expect(solid(w, x, y, 50)).toBe(false); for (const [x, y, z] of [[190, 400, 50], [410, 330, 50], [300, 400, 150], [300, 400, -5], [230, 212, 50], [590, 400, 50], [245, 212, 108], [300, 212, 116]] as const) expect(solid(w, x, y, z)).toBe(true); });
  it('leads from the street to the yard and into the next room', () => { const all = reach(w, 300, 100, 0); expect(all.some((q) => q.y > 700)).toBe(true); expect(all.some((q) => q.x > 500 && q.y > 350 && q.y < 480)).toBe(true); });
  it('has a mouth in the front of the house, and walls with openings inside', () => {
    const over = (list: Face[], x: number, z: number): boolean => list.some((f) => Math.min(...f.p.map((q) => q.x)) < x && Math.max(...f.p.map((q) => q.x)) > x && Math.min(...f.p.map((q) => q.z)) < z && Math.max(...f.p.map((q) => q.z)) > z);
    const front = facing(map, v3(0, -1, 0), (q) => q.y === 200); expect(over(front, 300, 50)).toBe(false); expect(over(front, 10, 5)).toBe(true); expect(over(front, 243, 109)).toBe(true); expect(over(front, 300, 200)).toBe(true);
    const inner = facing(map, v3(0, 1, 0), (q) => q.y === 224); expect(over(inner, 300, 50)).toBe(false); expect(over(inner, 220, 50)).toBe(true); expect(over(inner, 243, 109)).toBe(true); expect(over(inner, 300, 130)).toBe(true);
    // nothing is drawn twice at the same place
    const seen = new Set<string>(); for (const f of map.faces) { const k = f.p.map((q) => [q.x, q.y, q.z].map((x) => x.toFixed(2)).join()).sort().join('|') + `${f.n.x.toFixed(1)},${f.n.y.toFixed(1)},${f.n.z.toFixed(1)}`; expect(seen.has(k), k).toBe(false); seen.add(k); }
  });
  it('is entered from its long side only as high as its vault springs, from the street and from another room', () => {
    // the vault runs along x and springs at 90; the street lies in the south of it, a flat room in the north
    const { map: m, w: s } = town((p) => { p.ground(0, 0, 600, 200, 0, SAND); p.house(-100, -100, 700, 0, 260, PLAIN); p.house(-100, 0, 0, 200, 260, PLAIN); p.house(600, 0, 700, 200, 260, PLAIN); p.house(0, 200, 600, 600, 280, PLAIN); p.hall(200, 200, 400, 320, 0, 140, { arch: 'pointed', rise: 50, along: 'x' }); p.hall(240, 320, 360, 560, 0, 170); });
    for (const y of [198, 202, 310, 330]) expect(solid(s, 300, y, 60), `${y}`).toBe(false); for (const y of [203, 317]) expect(solid(s, 300, y, 130), `${y}`).toBe(true); expect(solid(s, 300, 260, 130)).toBe(false);
    const over = (list: Face[], z: number): boolean => list.some((f) => Math.min(...f.p.map((q) => q.x)) < 300 && Math.max(...f.p.map((q) => q.x)) > 300 && Math.min(...f.p.map((q) => q.z)) < z && Math.max(...f.p.map((q) => q.z)) > z);
    const street = facing(m, v3(0, -1, 0), (q) => q.y === 200), room = facing(m, v3(0, 1, 0), (q) => q.y === 320); for (const list of [street, room]) { expect(over(list, 60)).toBe(false); expect(over(list, 110)).toBe(true); expect(over(list, 135)).toBe(true); }
  });
  it('may lead down a flight of stairs', () => {
    const down = town((p) => { p.ground(0, 0, 400, 200, 128, SAND); p.ground(0, 500, 400, 700, 0, SAND); p.house(0, 200, 400, 500, 320, PLAIN); p.house(-100, -100, 500, 0, 380, PLAIN); p.house(-100, 700, 500, 800, 260, PLAIN); p.house(-100, 0, 0, 700, 300, PLAIN); p.house(400, 0, 500, 700, 300, PLAIN); p.stairway(140, 200, 260, 500, 0, 128, '-y', 120); });
    const all = reach(down.w, 200, 100, 128); expect(all.some((q) => q.y > 600 && Math.abs(q.z) < 2)).toBe(true); expect(solid(down.w, 200, 490, 60)).toBe(false); expect(solid(down.w, 200, 490, 140)).toBe(true); expect(solid(down.w, 200, 210, 230)).toBe(false); expect(solid(down.w, 200, 210, 100)).toBe(true); expect(solid(down.w, 130, 350, 100)).toBe(true);
  });
  it('keeps its ceiling level over stairs that are open to a room beside them', () => {
    const { map: m, w: at } = town((p) => { p.ground(0, 0, 200, 400, 0, SAND); ring(p, -400, 0, 200, 400, 320); p.house(-400, 0, 0, 400, 320, PLAIN); p.hall(-300, 200, -24, 380, 64, 150); p.stairway(-160, 80, -24, 200, 0, 64, '-x', 150, { flat: true }); p.hall(-300, 80, -160, 200, 64, 150); p.hall(-24, 80, 0, 200, 0, 120); });
    // one ceiling at one height, over the lowest step as well, and rock above it
    const low = facing(m, v3(0, 0, -1), (q) => Math.abs(q.z - 214) < 0.01), over = (x: number, y: number): boolean => low.some((f) => Math.min(...f.p.map((q) => q.x)) < x && Math.max(...f.p.map((q) => q.x)) > x && Math.min(...f.p.map((q) => q.y)) < y && Math.max(...f.p.map((q) => q.y)) > y);
    for (const [x, y] of [[-30, 140], [-100, 140], [-150, 90], [-200, 140], [-100, 300]] as const) { expect(over(x, y), `${x},${y}`).toBe(true); expect(solid(at, x, y, 208)).toBe(false); expect(solid(at, x, y, 220)).toBe(true); }
    // above the doorway at the foot of the stairs there is a wall up to the ceiling
    expect(solid(at, -12, 140, 60)).toBe(false); expect(solid(at, -12, 140, 170)).toBe(true); expect(facing(m, v3(-1, 0, 0), (q) => q.x === -24).some((f) => Math.min(...f.p.map((q) => q.z)) < 170 && Math.max(...f.p.map((q) => q.z)) > 170 && Math.min(...f.p.map((q) => q.y)) < 140 && Math.max(...f.p.map((q) => q.y)) > 140)).toBe(true);
    expect(reach(at, 100, 200, 0).some((q) => q.z > 63 && q.y > 300)).toBe(true);
  });
});

describe('a dome over a hall', () => {
  const { map, w } = town((p) => { p.ground(0, 0, 600, 200, 0, SAND); ring(p, 0, 0, 600, 200); }), under = town((p) => { p.ground(0, 0, 600, 200, 0, SAND); p.house(-100, -100, 700, 0, 260, PLAIN); p.house(-100, 0, 0, 200, 260, PLAIN); p.house(600, 0, 700, 200, 260, PLAIN); p.house(0, 200, 600, 600, 240, PLAIN); p.hall(60, 224, 540, 576, 0, 150); p.hall(240, 200, 360, 224, 0, 112); p.cupola(300, 400, 80, { eye: 20 }); });
  it('opens ceiling and roof, and nothing flies out of it', () => {
    expect(solid(w, 300, 100, 200)).toBe(false); for (const z of [100, 160, 200, 245]) expect(solid(under.w, 300, 400, z)).toBe(false); expect(solid(under.w, 300, 500, 160)).toBe(true);
    // the ceiling has a hole, the roof as well
    const cover = (list: Face[], x: number, y: number): boolean => list.some((f) => Math.min(...f.p.map((q) => q.x)) < x && Math.max(...f.p.map((q) => q.x)) > x && Math.min(...f.p.map((q) => q.y)) < y && Math.max(...f.p.map((q) => q.y)) > y);
    const low = facing(under.map, v3(0, 0, -1), (q) => q.z === 150), top = facing(under.map, v3(0, 0, 1), (q) => q.z === 240); expect(cover(low, 300, 400)).toBe(false); expect(cover(low, 300, 500)).toBe(true); expect(cover(top, 300, 400)).toBe(false); expect(cover(top, 300, 500)).toBe(true);
    for (let i = 0; i < 40; i++) { const a = i * 0.9, up = 0.4 + (i % 7) * 0.1, k = Math.sqrt(1 - up * up), t = under.w.ray(v3(300, 400, 40), v3(300 + Math.cos(a) * k * 900, 400 + Math.sin(a) * k * 900, 40 + up * 900), C.SOLID); expect(t.hit).toBe(true); } expect(map.faces.length).toBeGreaterThan(0);
  });
});
