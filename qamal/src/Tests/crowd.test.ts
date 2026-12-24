import { describe, expect, it } from 'vitest';
import { Figure } from '../Animation/figure.ts';
import { Xf } from '../Animation/xf.ts';
import { Crowd, type Dolls } from '../Client/crowd.ts';
import { DT } from '../Config/index.ts';
import { Airborne } from '../Game/airborne.ts';
import { newFighter, type Fighter } from '../Game/fighter.ts';
import { Cloud } from '../Game/smoke.ts';
import type { Session } from '../Game/session.ts';
import type { Look } from '../Models/person.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import type { Doll } from '../Rendering/peopleView.ts';
import { weapon } from '../Weapons/defs.ts';
import { box, floor } from './helpers.ts';

/** Remembers what would be drawn. */
class Paper implements Dolls {
  all = new Set<Doll>(); drawn = new Map<Doll, { id: string; at: V3; gun: V3; part: (n: string, o: Xf) => boolean }>(); shades: readonly { x: number; y: number; z: number }[] = []; most = 24;
  add(look: Look): Doll | null { if (this.all.size >= this.most) return null; const d = { figure: new Figure(), root: new Xf(), shown: false, look, weapon: '' } as unknown as Doll; this.all.add(d); return d; }
  remove(d: Doll): void { this.all.delete(d); this.drawn.delete(d); }
  place(d: Doll, id: string, gun: Xf, part: (n: string, o: Xf) => boolean): void { d.shown = true; this.drawn.set(d, { id, at: v3(d.root.x, d.root.y, d.root.z), gun: v3(gun.x, gun.y, gun.z), part }); }
  hide(d: Doll): void { d.shown = false; this.drawn.delete(d); }
  shade(list: readonly { x: number; y: number; z: number }[]): void { this.shades = list; }
  dispose(): void { this.all.clear(); }
}
const CAM = { x: 0, y: 0, z: 64, yaw: 0, pitch: 0, roll: 0, fov: 74, viewFov: 54 };
const setup = (n = 1, brushes = [floor()]): { c: Crowd; p: Paper; people: Fighter[]; game: { game: Session } } => {
  const people = Array.from({ length: n }, (_, i) => { const f = newFighter({ id: i + 7, name: `N${i}`, team: 0, look: 'def', kind: 'bot' }, ['qasqyr', 'tulki', 'qanjar']); f.player.pos = v3(200, i * 60, 0.05); f.player.onGround = true; f.life = 1; f.arms.phase = 'ready'; return f; }), world = new CollisionWorld(brushes), air = new Airborne({ world, map: { bounds: { z0: -500 } }, smash: () => false }), game = { game: { world, people, air } as unknown as Session }, p = new Paper(); return { c: new Crowd(p, game, false), p, people, game };
};
const only = <T>(m: Map<unknown, T>): T => { expect(m.size).toBe(1); return [...m.values()][0]!; };

describe('everybody else on the screen', () => {
  it('stands between the places of the last two ticks', () => {
    const { c, p, people } = setup(); c.tick(); people[0]!.player.pos.x = 204; c.tick(); c.draw(CAM, 0.5, 1 / 60, 1.8); expect(only(p.drawn).at.x).toBeCloseTo(202, 3); c.draw(CAM, 1, 1 / 60, 1.8); expect(only(p.drawn).at.x).toBeCloseTo(204, 3);
  });
  it('does not slide through the town when a new life begins', () => { const { c, p, people } = setup(); c.tick(); people[0]!.life = 2; people[0]!.player.pos = v3(900, 0, 0.05); c.tick(); c.draw(CAM, 0.1, 1 / 60, 1.8); expect(only(p.drawn).at.x).toBeCloseTo(900, 3); });
  it('holds the weapon that is in the hands, and works it', () => {
    const { c, p, people } = setup(), f = people[0]!; c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); expect(only(p.drawn).id).toBe('qasqyr'); const mag = new Xf(), rest = new Xf(); only(p.drawn).part('mag', rest);
    c.on(f, { type: 'reload', w: weapon('qasqyr'), dur: 2, empty: false }); let seen = 0; for (let t = 0; t < 1.2; t += 1 / 30) { c.draw(CAM, 1, 1 / 30, 1.8); if (!only(p.drawn).part('mag', mag) || Math.hypot(mag.x - rest.x, mag.y - rest.y, mag.z - rest.z) > 1.5) seen++; } expect(seen).toBeGreaterThan(3);
    f.arms.active = 1; c.on(f, { type: 'draw', w: weapon('tulki'), dur: 0.5 }); c.draw(CAM, 1, 1 / 60, 1.8); expect(only(p.drawn).id).toBe('tulki');
  });
  it('works at the bomb with the bomb or the tools in the hands, until it draws a weapon', () => {
    const { c, p, people } = setup(), f = people[0]!, look = (): string => { c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); return only(p.drawn).id; }; look(); c.labour(f, 'plant'); expect(look()).toBe('resonator'); c.labour(f, 'defuse'); expect(look()).toBe('kit'); c.on(f, { type: 'draw', w: weapon('qasqyr'), dur: 0.5 }); expect(look()).toBe('qasqyr');
  });
  it('carries the bomb on the back, behind the chest', () => {
    const { c, people } = setup(), f = people[0]!; f.yaw = 0; const x = new Xf(); expect(c.back(f, x), 'not in the picture yet').toBe(false); c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); expect(c.back(f, x)).toBe(true); expect(x.x).toBeLessThan(200 - 5); expect(x.x).toBeGreaterThan(200 - 18); expect(x.z).toBeGreaterThan(42); expect(x.z).toBeLessThan(64); const up = x.dir(0, 0, 1, [0, 0, 0]); expect(up[0]!, 'its upper side looks away from the back').toBeLessThan(-0.7);
  });
  it('knows where the eyes are between two ticks', () => { const { c, people } = setup(), f = people[0]!; c.tick(); f.player.pos.x = 204; c.tick(); expect(c.eyes(f, 0.5)!.x).toBeCloseTo(202, 3); expect(c.eyes(f, 1)!.z).toBeGreaterThan(60); f.dead = 3; expect(c.eyes(f, 1)).toBeNull(); });
  it('fires from the muzzle that is seen, and from the eyes of somebody who is not', () => {
    const { c, people } = setup(), f = people[0]!; c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); f.yaw = 0; const m = c.muzzle(f); expect(m.z).toBeGreaterThan(50); expect(m.z).toBeLessThan(66); expect(Math.hypot(m.x - 200, m.y)).toBeGreaterThan(20); const g = newFighter({ id: 99, name: 'x', team: 0, look: 'att', kind: 'bot' }, ['tulki']); g.yaw = 0; const o = c.muzzle(g); expect(o.x).toBeGreaterThan(15); expect(o.z).toBeGreaterThan(58); expect(o.z).toBeLessThanOrEqual(64);
  });
  it('falls, lies there for a while and is gone, while a new life has a body of its own', () => {
    const { c, p, people } = setup(), f = people[0]!; c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); f.dead = 3; c.fall(f, weapon('qasqyr'), v3(1, 0, 0), false); for (let t = 0; t < 2; t += 1 / 30) { c.tick(); c.draw(CAM, 1, 1 / 30, 1.8); } expect(p.drawn.size).toBe(1); expect([...p.all][0]!.figure.bones[4]!.z).toBeLessThan(20);
    f.dead = 0; f.life = 2; f.player.pos = v3(260, 90, 0.05); c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); expect(p.drawn.size).toBe(2); for (let t = 0; t < 14; t += 1 / 20) c.draw(CAM, 1, 1 / 20, 1.8); expect(p.drawn.size).toBe(1); expect(p.all.size).toBe(1);
  });
  it('has empty hands on the ground when the gun has been laid down beside it, but keeps the blade', () => {
    const { c, p, people, game } = setup(), f = people[0]!, down = (): string => { c.fall(f, weapon('qasqyr'), v3(1, 0, 0), false); c.draw(CAM, 1, 1 / 60, 1.8); return [...p.drawn.values()].at(-1)!.id; }; c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); (game.game as { drops: boolean }).drops = true; f.dead = 3; expect(down()).toBe(''); f.arms.active = 2; f.life++; f.dead = 0; c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); f.dead = 3; expect(down()).toBe('qanjar');
  });
  it('is not drawn while the player sees through their eyes, but goes on moving and working', () => {
    const { c, p, people } = setup(2), f = people[0]!; f.yaw = 170; c.tick(); f.yaw = -170; f.pitch = 10; f.player.pos.x = 204; c.tick(); c.hidden = f; c.draw(CAM, 0.5, 1 / 60, 1.8); expect(p.drawn.size, 'only the other one').toBe(1); expect(c.eyes(f, 0.5)!.x).toBeCloseTo(202, 3); expect(Math.abs(c.look(f, 0.5).yaw)).toBeCloseTo(180, 3); expect(c.look(f, 0.5).pitch).toBeCloseTo(5, 3);
    c.on(f, { type: 'reload', w: weapon('qasqyr'), dur: 1, empty: false }); const { vm } = c.handsOf(f); expect(vm.busy).toBe(true); for (let t = 0; t < 1.6; t += 1 / 30) c.draw(CAM, 1, 1 / 30, 1.8); expect(vm.busy).toBe(false); c.hidden = null; c.draw(CAM, 1, 1 / 60, 1.8); expect(p.drawn.size).toBe(2);
  });
  it('is not drawn falling over the eyes of the player who sees through theirs, and lies there afterwards', () => { const { c, p, people } = setup(), f = people[0]!; c.tick(); c.hidden = f; c.draw(CAM, 1, 1 / 60, 1.8); f.dead = 3; c.fall(f, weapon('qasqyr'), v3(1, 0, 0), false); for (let t = 0; t < 1; t += 1 / 30) c.draw(CAM, 1, 1 / 30, 1.8); expect(p.drawn.size).toBe(0); c.hidden = null; c.draw(CAM, 1, 1 / 60, 1.8); expect(p.drawn.size).toBe(1); });
  it('is not drawn behind the camera or behind a wall, but shows at once when it comes out', () => {
    const { c, p, people } = setup(1, [floor(), box(80, -300, 0, 100, 60, 200)]), f = people[0]!; const look = (n: number): number => { for (let i = 0; i < n; i++) c.draw(CAM, 1, 1 / 60, 1.8); return p.drawn.size; };
    c.tick(); expect(look(4)).toBe(0); f.player.pos.y = 300; f.life++; c.tick(); expect(look(4)).toBe(1); f.player.pos = v3(-300, 0, 0.05); f.life++; c.tick(); expect(look(4)).toBe(0);
  });
  it('lets go of a grenade: the hand is empty as soon as it flies', () => {
    const { c, p, people } = setup(1), f = people[0]!, he = weapon('he'), go = (sec: number): string => { for (let t = 0; t < sec; t += DT) { c.tick(); c.draw(CAM, 1, DT, 1.8); } return only(p.drawn).id; };
    f.arms.items.push({ w: he, mag: 1 } as Fighter['arms']['items'][number]); f.arms.active = 3; c.on(f, { type: 'draw', w: he, dur: 0.5 }); expect(go(0.6)).toBe('he'); c.on(f, { type: 'throw', w: he, dur: 0.62, power: 1 }); expect(go(0.12)).toBe('he'); expect(go(0.2)).toBe(''); f.arms.active = 0; c.on(f, { type: 'draw', w: weapon('qasqyr'), dur: 0.5 }); expect(go(0.1)).toBe('qasqyr');
  });
  it('is not made out behind smoke, not drawn behind thick smoke, and there again when it is gone', () => {
    const { c, p, people, game } = setup(1), f = people[0]!, air = game.game.air, look = (): void => { for (let i = 0; i < 4; i++) c.draw(CAM, 1, 1 / 60, 1.8); }, smoke = (sec: number): Cloud => new Cloud(game.game.world, v3(100, 0, 2), weapon('smoke').grenade!).ahead(sec);
    c.tick(); look(); expect(c.seen(f)).toBe(true); air.clouds = [smoke(5)]; look(); expect(c.seen(f)).toBe(false); expect(p.drawn.size).toBe(0); air.clouds = [smoke(0.12)]; look(); expect(p.drawn.size).toBe(1); air.clouds = []; look(); expect(c.seen(f)).toBe(true); expect(p.drawn.size).toBe(1);
  });
  it('goes when somebody leaves, and the room it took is free again', () => { const { c, p, people, game } = setup(3); c.tick(); c.draw(CAM, 1, 1 / 60, 1.8); expect(p.all.size).toBe(3); (game.game as unknown as { people: Fighter[] }).people = people.slice(1); c.tick(); expect(p.all.size).toBe(2); c.clear(); expect(p.all.size).toBe(0); });
  it('needs little time for nine people', () => {
    const { c, people } = setup(9); for (const f of people) f.player.vel = v3(120, 0, 0); c.tick(); const t = performance.now(); for (let i = 0; i < 120; i++) { for (const f of people) f.player.gait += 0.02; c.tick(); c.draw(CAM, 0.5, DT, 1.8); } expect((performance.now() - t) / 120, 'ms for one picture').toBeLessThan(4);
  });
});
