import { describe, expect, it } from 'vitest';
import { Figure } from '../Animation/figure.ts';
import { Xf } from '../Animation/xf.ts';
import { midFor, Parade, shotOf, standsOf, type Shot } from '../Client/parade.ts';
import type { Dolls } from '../Client/crowd.ts';
import { Arena } from '../Game/arena.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import type { Look } from '../Models/person.ts';
import { MASK } from '../Physics/surfaces.ts';
import { DEG, forwardVec, v3, type V3 } from '../Physics/vec.ts';
import type { Doll } from '../Rendering/peopleView.ts';
import { WEAPONS } from '../Weapons/defs.ts';

/** Shapes of windows: phones upright and on their side, a tablet, a screen, a wide screen. */
const SHAPES = [0.46, 0.75, 1.33, 1.78, 2.2, 2.6];
/** Place of a point in the picture: -1..1 from left to right and from below to above. */
function seenAt(c: Shot, aspect: number, p: V3): [number, number] {
  const f = forwardVec(c.pitch, c.yaw), u = forwardVec(c.pitch - 90, c.yaw), r = v3(Math.sin(c.yaw * DEG), -Math.cos(c.yaw * DEG), 0), d = v3(p.x - c.x, p.y - c.y, p.z - c.z), dot = (a: V3): number => a.x * d.x + a.y * d.y + a.z * d.z, t = Math.tan((c.fov / 2) * DEG); return [dot(r) / dot(f) / t / aspect + c.mid, dot(u) / dot(f) / t];
}
class Paper implements Dolls {
  all = new Set<Doll>(); drawn = new Map<Doll, { id: string; at: V3; yaw: number; gun: V3 }>(); shades: readonly { x: number }[] = [];
  add(look: Look): Doll { const d = { figure: new Figure(), root: new Xf(), shown: false, look } as unknown as Doll; this.all.add(d); return d; }
  remove(d: Doll): void { this.all.delete(d); this.drawn.delete(d); }
  place(d: Doll, id: string, gun: Xf): void { const f = d.root.dir(1, 0, 0); d.shown = true; this.drawn.set(d, { id, at: v3(d.root.x, d.root.y, d.root.z), yaw: Math.atan2(f[1]!, f[0]!) / DEG, gun: v3(gun.x, gun.y, gun.z) }); }
  hide(d: Doll): void { d.shown = false; this.drawn.delete(d); }
  shade(l: readonly { x: number }[]): void { this.shades = l; }
  dispose(): void { this.all.clear(); }
}
const CAM = { x: 0, y: 0, z: 50, yaw: 0, pitch: 0, roll: 0, fov: 34, viewFov: 54 };

describe('the two who stand behind the menu', () => {
  it.each(MAP_IDS)('have a place in %s: on the ground, in the sun, and nothing between them and the camera', (id) => {
    const map = loadMap(id), { world } = new Arena(map), { sunAz, sunEl } = map.meta.env, sun = forwardVec(-sunEl, sunAz), stands = standsOf(id); expect(stands).toHaveLength(2); expect(Math.hypot(stands[0]!.x - stands[1]!.x, stands[0]!.y - stands[1]!.y)).toBeGreaterThan(34);
    for (const s of stands) { const g = world.ray(v3(s.x, s.y, s.z + 20), v3(s.x, s.y, s.z - 20), MASK.SHOT); expect(g.hit).toBe(true); expect(Math.abs(g.end.z - s.z), 'on the ground').toBeLessThan(0.5); for (const h of [30, 66]) expect(world.ray(v3(s.x, s.y, s.z + h), v3(s.x + sun.x * 3000, s.y + sun.y * 3000, s.z + h + sun.z * 3000), MASK.SHOT).hit, 'in the sun').toBe(false); }
    for (const a of SHAPES) for (let t = 0; t < 60; t += 3) { const c = shotOf(id, a, t); for (const s of stands) for (const h of [24, 44, 68]) expect(world.ray(v3(c.x, c.y, c.z), v3(s.x, s.y, s.z + h), MASK.SHOT).hit, `${a} at ${t} s`).toBe(false); }
  });
  it.each(MAP_IDS)('are in the picture in %s with their heads and hands, whatever shape the window has', (id) => {
    for (const a of SHAPES) for (let t = 0; t < 60; t += 5) { const c = shotOf(id, a, t); for (const s of standsOf(id)) { const top = seenAt(c, a, v3(s.x, s.y, s.z + 74)), low = seenAt(c, a, v3(s.x, s.y, s.z + 30)); expect(top[1], `head, ${a}`).toBeLessThan(0.86); expect(top[1]).toBeGreaterThan(0.3); expect(low[1], `hands, ${a}`).toBeGreaterThan(-1); expect(Math.abs(top[0]), `side, ${a}`).toBeLessThan(0.9); } }
  });
  it('leave the left side of a wide window to the words', () => { for (const a of [1.78, 2.6]) for (const s of standsOf('sarai')) expect(seenAt(shotOf('sarai', a, 0), a, v3(s.x, s.y, s.z + 44))[0]).toBeGreaterThan(-0.25); });
  it('stand on both sides of the middle where one chooses between them, whatever shape the window has', () => { for (const id of MAP_IDS) for (const a of SHAPES) for (let t = 0; t < 60; t += 5) { const c = shotOf(id, a, t, true), [att, def] = standsOf(id).map((s) => seenAt(c, a, v3(s.x, s.y, s.z + 44))[0]); expect(att, `${id} ${a}`).toBeLessThan(-0.1); expect(att).toBeGreaterThan(-0.75); expect(def, `${id} ${a}`).toBeGreaterThan(0.1); expect(def).toBeLessThan(0.75); } });
  it('can be brought one at a time to where the page leaves room', () => { for (const a of SHAPES.filter((x) => x > 1)) for (const t of [0, 7, 21]) for (const who of [0, 1] as const) { const c = shotOf('taraz', a, t), s = standsOf('taraz')[who]!, p = v3(s.x, s.y, s.z + 44); expect(seenAt({ ...c, mid: midFor(who, 0.3, c, a) }, a, p)[0]).toBeCloseTo(0.3, 1); expect(seenAt({ ...c, mid: midFor(who, -0.1, c, a) }, a, p)[0]).toBeCloseTo(-0.1, 1); } });
  it('turn to the camera, one from each side', () => { const c = shotOf('sarai', 1.8, 0), [a, b] = standsOf('sarai').map((s) => { const to = Math.atan2(c.y - s.y, c.x - s.x) / DEG; return ((s.yaw - to + 540) % 360) - 180; }); expect(Math.abs(a!)).toBeLessThan(50); expect(Math.abs(b!)).toBeLessThan(50); expect(a! * b!, 'mirrored').toBeLessThan(0); });
  it('hold what was chosen, lower than somebody who aims, and hardly ever stand quite still', () => {
    const p = new Paper(), q = new Parade(p); q.hold(0, 'qasqyr'); q.hold(1, 'sunqar'); for (let i = 0; i < 120; i++) q.draw('sarai', CAM, 1 / 60); const all = [...p.drawn.values()]; expect(all.map((d) => d.id)).toEqual(['qasqyr', 'sunqar']); expect([...p.all].map((d) => d.look)).toEqual(['att', 'def']); expect(p.shades).toHaveLength(2);
    standsOf('sarai').forEach((s, i) => { expect(all[i]!.at).toEqual(v3(s.x, s.y, s.z)); expect(all[i]!.gun.z - s.z).toBeLessThan(54); expect(all[i]!.gun.z - s.z).toBeGreaterThan(30); }); const was = all[0]!.gun, turned = all[0]!.yaw; for (let i = 0; i < 90; i++) q.draw('sarai', CAM, 1 / 60); const now = [...p.drawn.values()][0]!, far = Math.hypot(now.gun.x - was.x, now.gun.y - was.y, now.gun.z - was.z); expect(far).toBeGreaterThan(0.02); expect(far).toBeLessThan(3); expect(Math.abs(now.yaw - turned)).toBeLessThan(5);
  });
  it('can show every weapon there is, and draws a new one at once', () => { const p = new Paper(), q = new Parade(p); for (const w of WEAPONS) { q.hold(0, w.id); q.draw('taraz', CAM, 1 / 60); expect([...p.drawn.values()][0]!.id).toBe(w.id); for (let i = 0; i < 90; i++) q.draw('taraz', CAM, 1 / 30); const g = [...p.drawn.values()][0]!; expect([g.gun.x, g.gun.y, g.gun.z].every(Number.isFinite), w.id).toBe(true); } });
  it('stand elsewhere in another town, and go when they are not needed', () => { const p = new Paper(), q = new Parade(p); q.draw('sarai', CAM, 1 / 60); q.draw('almaty', CAM, 1 / 60); expect([...p.drawn.values()][0]!.at.x).toBeCloseTo(standsOf('almaty')[0]!.x, 3); q.clear(); expect(p.all.size).toBe(0); expect(p.shades).toHaveLength(0); q.clear(); });
});
