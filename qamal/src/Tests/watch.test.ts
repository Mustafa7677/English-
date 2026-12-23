import { describe, expect, it } from 'vitest';
import { Watch } from '../Client/watch.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import type { Fighter } from '../Game/fighter.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, dist, forwardVec, v3, vecToAngles } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import { Pilot } from './pilot.ts';

/** A round in which the player, an attacker, has just fallen. */
class Seat {
  readonly p = new Pilot().go(); readonly hand = { yaw: 90, pitch: 0 }; cam!: CameraState; readonly w = new Watch({ game: this.p.m }, (f: Fighter) => (f.dead > 0 ? null : eyePos(f.player)));
  get mates(): Fighter[] { return this.p.side(ATTACK).filter((f) => f !== this.p.m.me); }
  /** Lets pictures pass; before every one of them the own eyes have had their say. */
  see(sec: number, tick = true): this { for (let t = 0; t < sec - 1e-6; t += 1 / 64) { if (tick) this.p.tick(); this.cam = { x: 1, y: 2, z: 3, yaw: 4, pitch: 5, roll: 6, fov: 30, viewFov: 54 }; this.w.frame(this.cam, this.hand, 1, 1 / 64); } return this; }
  down(): this { this.p.fell(this.p.m.me); this.w.fell(); return this; }
}

describe('whoever is out of a round', () => {
  it('sees with their own eyes as long as they stand and for a moment after the fall', () => { const s = new Seat().see(0.5); expect([s.w.on, s.cam.x, s.cam.fov]).toEqual([false, 1, 30]); s.down().see(1.5); expect(s.w.on).toBe(false); expect(s.cam.x).toBe(1); s.see(1.2); expect(s.w.on).toBe(true); expect(s.cam.x).not.toBe(1); });
  it('then looks over the shoulder of somebody of the own side, in the same direction', () => {
    const s = new Seat().down().see(4), f = s.w.who!; expect(s.mates).toContain(f); const e = eyePos(f.player), to = v3(s.cam.x - e.x, s.cam.y - e.y, s.cam.z - e.z), ahead = forwardVec(0, f.yaw); expect(to.x * ahead.x + to.y * ahead.y, 'from behind').toBeLessThan(-20); expect(Math.hypot(to.x, to.y, to.z)).toBeLessThan(130); expect(Math.abs(angleDelta(s.cam.yaw, f.yaw))).toBeLessThan(3); expect([s.cam.roll, s.cam.fov > 60]).toEqual([0, true]);
  });
  it('never from inside a wall or from behind one', () => { const s = new Seat().down().see(3); for (let i = 0; i < 24; i++) { s.w.who!.yaw = i * 15; s.see(1.5, false); const e = eyePos(s.w.who!.player); expect(s.p.m.world.visible(e, v3(s.cam.x, s.cam.y, s.cam.z)), `yaw ${i * 15}`).toBe(true); } });
  it('goes on to the next one and back, and skips who has fallen', () => {
    const s = new Seat().down().see(3), a = s.w.who!, b = s.mates.find((f) => f !== a)!; s.w.next(); s.see(0.1); expect(s.w.who).toBe(b); s.w.next(); s.see(0.1); expect(s.w.who).toBe(a); s.w.next(-1); s.see(0.1); expect(s.w.who).toBe(b); s.p.fell(a); s.w.next(); s.see(0.1); expect(s.w.who).toBe(b);
  });
  it('stays for a moment where the watched one falls, then goes to another', () => { const s = new Seat().down().see(3), a = s.w.who!, at = v3(s.cam.x, s.cam.y, s.cam.z); s.p.fell(a); s.see(0.5); expect(dist(v3(s.cam.x, s.cam.y, s.cam.z), at)).toBeLessThan(40); expect(s.w.who).toBe(a); s.see(1.2); expect(s.w.who).toBe(s.mates.find((f) => f !== a)); });
  it('sees the bomb when nobody of the own side is left', () => { const s = new Seat(); s.p.planted('A'); s.p.fell(...s.mates); s.down().see(4); expect(s.p.s.stage).toBe('ticking'); expect(s.w.who).toBeNull(); const b = s.p.s.bomb.p; expect(dist(v3(s.cam.x, s.cam.y, s.cam.z), b)).toBeLessThan(260); const a = vecToAngles(v3(b.x - s.cam.x, b.y - s.cam.y, b.z - s.cam.z)); expect(Math.abs(angleDelta(a.yaw, s.cam.yaw))).toBeLessThan(2); });
  it('may turn the view, and it comes back by itself after a while', () => { const s = new Seat().down().see(4), f = s.w.who!; for (let i = 0; i < 30; i++) { s.hand.yaw += 2; s.see(1 / 64); } expect(Math.abs(angleDelta(f.yaw, s.cam.yaw))).toBeGreaterThan(50); s.see(1); expect(Math.abs(angleDelta(f.yaw, s.cam.yaw))).toBeGreaterThan(50); s.see(4); expect(Math.abs(angleDelta(f.yaw, s.cam.yaw))).toBeLessThan(4); });
  it('does not wait when they press a button, nor when they have come in late', () => { const s = new Seat().down().see(0.3); expect(s.w.on).toBe(false); s.w.next(); s.see(0.05); expect(s.w.on).toBe(true); const q = new Seat(); q.p.m.me.dead = Infinity; q.see(0.05); expect(q.w.on).toBe(true); });
  it('has their own eyes back in the next round', () => { const s = new Seat().down().see(3); s.p.m.restart(); s.see(0.1); expect([s.w.on, s.w.who, s.cam.x]).toEqual([false, null, 1]); expect(DEFEND).toBe(2); expect(B.FIRE).toBeGreaterThan(0); });
  it('only in rounds from which one does not come back: elsewhere it takes three seconds', () => { const p = new Pilot({ mode: 'teams', bots: 3 }), w = new Watch({ game: p.m }, (f) => eyePos(f.player)); p.m.me.safe = 0; p.m.hurt(p.m.me, 500, null, 'chest', null, v3(1)); w.fell(); const cam = { x: 1, y: 2, z: 3, yaw: 4, pitch: 5, roll: 6, fov: 30, viewFov: 54 }; for (let i = 0; i < 180; i++) w.frame(cam, { yaw: 0, pitch: 0 }, 1, 1 / 64); expect([w.on, cam.x]).toEqual([false, 1]); });
});
