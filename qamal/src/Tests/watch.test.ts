import { describe, expect, it } from 'vitest';
import { Watch } from '../Client/watch.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Rules } from '../Game/match.ts';
import { angleDelta, dist, forwardVec, v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import { weapon } from '../Weapons/defs.ts';
import { Pilot } from './pilot.ts';

/** A round in which the player, an attacker, has just fallen. The others are watched from behind unless `eyes` says otherwise. */
class Seat {
  readonly p: Pilot; readonly hand = { yaw: 90, pitch: 0 }; cam!: CameraState; readonly w: Watch; /** The picture was seen from outside. */ out = false; /** Where the own eyes are. */ own = v3(1, 2, 3); /** Places of the camera, one after another. */ track: V3[] = [];
  constructor(eyes = false, rules: Partial<Rules> = {}) { this.p = new Pilot(rules); if (this.p.m.siege) this.p.go(); this.w = new Watch({ game: this.p.m }, (f: Fighter) => (f.dead > 0 ? null : eyePos(f.player))); this.w.inside = eyes; }
  get at(): V3 { return v3(this.cam.x, this.cam.y, this.cam.z); }
  get mates(): Fighter[] { return this.p.side(ATTACK).filter((f) => f !== this.p.m.me); }
  /** Lets pictures pass; in every one of them the own eyes have their say first. */
  see(sec: number, tick = true): this { for (let t = 0; t < sec - 1e-6; t += 1 / 64) { if (tick) this.p.tick(); this.w.think(1 / 64); this.cam = { ...this.own, yaw: 4, pitch: 5, roll: 6, fov: 30, viewFov: 54 }; this.out = this.w.frame(this.cam, this.hand, 1, 1 / 64); this.track.push(this.at); } return this; }
  down(by: Fighter | null = null): this { const { me } = this.p.m; me.safe = 0; this.p.m.hurt(me, 500, by, 'chest', by && weapon('qasqyr'), v3(1, 0, 0)); this.w.fell(by); return this; }
}
/** An enemy who stands somewhere in the town, 260 HU from the player, and has brought them down. */
const shot = (): { s: Seat; foe: Fighter } => { const s = new Seat(), foe = s.p.side(DEFEND)[0]!; s.p.put(s.p.m.me, v3(-350, -1640, 0)).put(foe, v3(-350, -1380, 0)); foe.yaw = -90; s.p.tick(0, 4); s.down(foe); return { s, foe }; };
/** Degrees between where the camera looks and a point. */
const beside = (c: CameraState, p: V3): number => { const a = vecToAngles(v3(p.x - c.x, p.y - c.y, p.z - c.z)); return Math.hypot(angleDelta(a.yaw, c.yaw), a.pitch - c.pitch); };

describe('whoever is out of a round', () => {
  it('sees with their own eyes as long as they stand and for a moment after the fall', () => { const s = new Seat().see(0.5); expect([s.w.on, s.cam.x, s.cam.fov, s.out]).toEqual([false, 1, 30, false]); s.down().see(1.5); expect(s.w.on).toBe(false); expect(s.cam.x).toBe(1); s.see(1.2); expect(s.w.on).toBe(true); expect(s.cam.x).not.toBe(1); expect(s.out).toBe(true); });
  it('sees the bomb when nobody of the own side is left', () => { for (const eyes of [false, true]) { const s = new Seat(eyes); s.p.planted('A'); s.p.fell(...s.mates); s.down().see(4); expect(s.p.s.stage).toBe('ticking'); expect([s.w.who, s.w.seat, s.out]).toEqual([null, null, true]); const b = s.p.s.bomb.p; expect(dist(s.at, b)).toBeLessThan(260); const a = vecToAngles(v3(b.x - s.cam.x, b.y - s.cam.y, b.z - s.cam.z)); expect(Math.abs(angleDelta(a.yaw, s.cam.yaw))).toBeLessThan(2); } });
  it('goes on to the next one and back, and skips who has fallen', () => {
    const s = new Seat().down().see(3), a = s.w.who!, b = s.mates.find((f) => f !== a)!; s.w.next(); s.see(0.1); expect(s.w.who).toBe(b); s.w.next(); s.see(0.1); expect(s.w.who).toBe(a); s.w.next(-1); s.see(0.1); expect(s.w.who).toBe(b); s.p.fell(a); s.w.next(); s.see(0.1); expect(s.w.who).toBe(b);
  });
  it('does not wait when they press a button, nor when they have come in late', () => { const s = new Seat().down().see(0.7); expect(s.w.on).toBe(false); s.w.next(); s.see(0.05); expect(s.w.on).toBe(true); const q = new Seat(); q.p.m.me.dead = Infinity; q.see(0.05); expect(q.w.on).toBe(true); });
  it('goes on when the finger was still at the trigger', () => { const s = new Seat().down().see(0.2); s.w.next(); s.see(1); expect(s.w.on).toBe(false); s.w.next(); s.see(0.05); expect(s.w.on).toBe(true); });
  it('has their own eyes back in the next round', () => { const s = new Seat().down().see(3); s.p.m.restart(); s.see(0.1); expect([s.w.on, s.w.who, s.cam.x]).toEqual([false, null, 1]); });
  it('watches others only in rounds from which one does not come back: elsewhere it takes three seconds', () => { const s = new Seat(false, { mode: 'teams', bots: 3 }).down().see(2.9); expect([s.w.on, s.out, s.cam.x]).toEqual([false, false, 1]); s.w.next(); s.see(0.05); expect([s.w.on, s.cam.x]).toEqual([false, 1]); });
});

describe('from behind', () => {
  it('one looks over the shoulder of somebody of the own side, in the same direction', () => {
    const s = new Seat().down().see(4), f = s.w.who!; expect(s.mates).toContain(f); const e = eyePos(f.player), to = v3(s.cam.x - e.x, s.cam.y - e.y, s.cam.z - e.z), ahead = forwardVec(0, f.yaw); expect(to.x * ahead.x + to.y * ahead.y, 'from behind').toBeLessThan(-20); expect(Math.hypot(to.x, to.y, to.z)).toBeLessThan(130); expect(Math.abs(angleDelta(s.cam.yaw, f.yaw))).toBeLessThan(3); expect([s.cam.roll, s.cam.fov > 60, s.w.seat]).toEqual([0, true, null]);
  });
  it('never from inside a wall or from behind one', () => { const s = new Seat().down().see(3); for (let i = 0; i < 24; i++) { s.w.who!.yaw = i * 15; s.see(1.5, false); expect(s.p.m.world.visible(eyePos(s.w.who!.player), s.at), `yaw ${i * 15}`).toBe(true); } });
  it('stays for a moment where the watched one falls, then goes to another', () => { const s = new Seat().down().see(3), a = s.w.who!, { at } = s; s.p.fell(a); s.see(0.5); expect(dist(s.at, at)).toBeLessThan(40); expect(s.w.who).toBe(a); s.see(1.2); expect(s.w.who).toBe(s.mates.find((f) => f !== a)); });
  it('one may turn the view, and it comes back by itself after a while', () => { const s = new Seat().down().see(4), f = s.w.who!; for (let i = 0; i < 30; i++) { s.hand.yaw += 2; s.see(1 / 64); } expect(Math.abs(angleDelta(f.yaw, s.cam.yaw))).toBeGreaterThan(50); s.see(1); expect(Math.abs(angleDelta(f.yaw, s.cam.yaw))).toBeGreaterThan(50); s.see(4); expect(Math.abs(angleDelta(f.yaw, s.cam.yaw))).toBeLessThan(4); });
});

describe('through the eyes of others', () => {
  it('is how one sees them at first, and the hands and eyes for it are found elsewhere', () => { const p = new Pilot().go(); expect(new Watch({ game: p.m }, () => null).inside).toBe(true); const s = new Seat(true).down().see(3); expect(s.mates).toContain(s.w.who); expect(s.w.seat).toBe(s.w.who); expect([s.out, s.cam.x, s.cam.roll]).toEqual([false, 1, 6]); });
  it('can be exchanged for the view from behind and back, and that stays so for the next round', () => { const s = new Seat(true).down().see(3), f = s.w.who; s.w.turn(); s.see(0.1); expect([s.w.who, s.w.seat, s.out]).toEqual([f, null, true]); s.w.turn(); s.see(0.1); expect([s.w.seat, s.out]).toEqual([f, false]); s.w.turn(); s.p.m.restart(); s.see(0.1); s.p.go(); s.down().see(3); expect([s.w.on, s.w.seat]).toEqual([true, null]); });
  it('one also sees them fall, and then another one', () => { const s = new Seat(true).down().see(3), a = s.w.who!; s.p.fell(a); s.see(0.8); expect(s.w.seat).toBe(a); s.see(0.6); expect(s.w.seat).toBe(s.mates.find((f) => f !== a)); });
  it('tells what may be asked for: another one if there is one, and the other place for the eye', () => {
    const s = new Seat(true).see(0.1); expect(s.w.choice, 'while one stands').toBeNull(); s.down().see(0.7); expect(s.w.choice, 'not to wait').toEqual({ next: true, prev: false, to: null }); s.see(3); expect(s.w.choice).toEqual({ next: true, prev: true, to: 'behind' }); s.w.turn(); s.see(0.1); expect(s.w.choice).toEqual({ next: true, prev: true, to: 'eyes' });
    s.p.fell(s.mates.find((f) => f !== s.w.who)!); s.see(0.1); expect(s.w.choice, 'only one is left').toEqual({ next: false, prev: false, to: 'eyes' }); const q = new Seat(true); q.p.planted('A'); q.p.fell(...q.mates); q.down().see(4); expect(q.w.who).toBeNull(); expect(q.w.choice, 'the bomb').toEqual({ next: false, prev: false, to: null });
    const t = new Seat(true, { mode: 'teams', bots: 3 }).down().see(1); expect(t.w.choice, 'where one is back soon').toBeNull();
  });
  it('nothing can be turned before somebody is watched', () => { const s = new Seat(true).down().see(1); s.w.turn(); expect(s.w.inside).toBe(true); });
});

describe('whoever has brought the player down', () => {
  it('is shown a second later, from near, in the middle of the picture', () => { const { s, foe } = shot(); s.see(0.9); expect([s.w.foe, s.out]).toEqual([null, false]); s.see(0.9); expect([s.w.foe, s.out, s.w.on, s.w.seat]).toEqual([foe, true, false, null]); const e = eyePos(foe.player); expect(dist(s.at, e)).toBeGreaterThan(60); expect(dist(s.at, e)).toBeLessThan(125); expect(beside(s.cam, v3(e.x, e.y, e.z - 12))).toBeLessThan(3); expect(s.p.m.world.visible(s.at, e)).toBe(true); expect([s.cam.roll, s.cam.fov > 60]).toEqual([0, true]); });
  it('is seen from the side of the fall, if there is room', () => { const { s, foe } = shot(); s.see(2); const e = eyePos(foe.player); expect(s.cam.y).toBeLessThan(e.y - 60); expect(Math.abs(s.cam.x - e.x)).toBeLessThan(10); });
  it('and then the own side', () => { const { s } = shot(); s.see(3); expect(s.w.on).toBe(false); s.see(0.4); expect([s.w.foe, s.w.on]).toEqual([null, true]); expect(s.mates).toContain(s.w.who); });
  it('stays in the picture when they go on', () => { const { s, foe } = shot(); s.see(1.6); for (let i = 0; i < 60; i++) { foe.player.pos.y += 3; s.see(1 / 64, false); const e = eyePos(foe.player); expect(dist(s.at, e)).toBeLessThan(125); expect(beside(s.cam, v3(e.x, e.y, e.z - 12))).toBeLessThan(3); } });
  it('is never seen from inside a wall or from behind one, wherever they stand', () => {
    const nav = new Pilot().m.nav!; let near = 0; for (let i = 0; i < 40; i++) { const s = new Seat(), foe = s.p.side(DEFEND)[0]!, at = nav.anywhere((i + 0.5) / 40, true); s.p.put(foe, at); s.down(foe).see(1.7, false); const e = eyePos(foe.player); expect(s.w.foe).toBe(foe); expect(s.p.m.world.visible(e, s.at), `${at.x} ${at.y} ${at.z}`).toBe(true); if (dist(s.at, e) < 60) near++; } expect(near, 'too near').toBeLessThan(3);
  });
  it('is reached without a jump when nothing is in the way, and at once when something is', () => {
    const { s, foe } = shot(); s.own = v3(-350, -1640, 11); s.see(1.7); const l = s.track, far = Math.max(...l.slice(1).map((p, i) => dist(p, l[i]!))); expect(dist(s.at, eyePos(foe.player))).toBeLessThan(125); expect(far, 'most in one picture').toBeLessThan(16);
    const q = shot(); q.s.own = v3(-350, -1640, -400); q.s.see(1.1); expect(dist(q.s.at, eyePos(q.foe.player))).toBeLessThan(125);
  });
  it('is not waited for when they fall as well', () => { const { s, foe } = shot(); s.see(1.3); expect(s.w.foe).toBe(foe); const { at } = s; s.p.fell(foe); s.see(0.5); expect(s.w.foe).toBe(foe); expect(dist(s.at, at)).toBeLessThan(20); s.see(0.8); expect([s.w.foe, s.w.on]).toEqual([null, true]); const t = shot(); t.s.p.fell(t.foe); t.s.see(1.1); expect([t.s.w.foe, t.s.w.on], 'before one could look at them').toEqual([null, true]); });
  it('is nobody when it was the own grenade, the bomb or a wall that was too high', () => { const s = new Seat(); s.down(s.p.m.me).see(2); expect(s.w.foe).toBeNull(); expect(s.w.on).toBe(false); s.see(0.4); expect(s.w.on).toBe(true); });
  it('can be skipped', () => { const { s } = shot(); s.see(1.5); s.w.next(); s.see(0.05); expect([s.w.foe, s.w.on]).toEqual([null, true]); });
  it('is shown in the other modes too, until one is back', () => { const s = new Seat(false, { mode: 'free', bots: 3 }), foe = s.p.m.people[0]!; s.p.put(s.p.m.me, v3(-350, -1640, 0)).put(foe, v3(-350, -1380, 0)); s.p.tick(0, 2); s.down(foe).see(1.5); expect([s.w.foe, s.out, s.w.on]).toEqual([foe, true, false]); s.w.next(); s.see(1.3); expect(s.w.foe).toBe(foe); s.see(0.4); expect(s.p.m.me.dead).toBe(0); expect([s.w.foe, s.out, s.cam.x]).toEqual([null, false, 1]); });
});
