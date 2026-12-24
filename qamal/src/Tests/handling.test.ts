import { describe, expect, it } from 'vitest';
import { Handling } from '../Animation/handling.ts';
import { BOMB, DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { B } from '../Input/buttons.ts';
import { newArms, stepArms, type ArmsEvent } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';

/** Weapon logic and first-person animation side by side, as in the game. */
class Duo {
  s; h = new Handling(); log: ArmsEvent[] = []; clips: string[] = []; heard: string[] = []; private rng = new Rng(5); private prev = 0;
  constructor(...ids: string[]) { this.s = newArms(ids.map(weapon)); this.h.vm.onEvent = (n) => this.heard.push(n); this.wait(3); this.log.length = this.heard.length = 0; }
  tick(buttons = 0, select: number | null = null): this {
    stepArms(this.s, { buttons, pressed: buttons & ~this.prev, select, yaw: 0, pitch: 0, rng: this.rng, infinite: true, stance: { speed: 0, maxSpeed: 200, grounded: true, ladder: false, duck: 0, sinceLand: 9, landSpeed: 0 }, emit: (e) => { this.log.push(e); this.h.on(e, this.s); } }); this.prev = buttons;
    this.h.vm.update({ yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: DT }); return this;
  }
  wait(sec: number, buttons = 0): this { for (let i = 0; i < sec / DT; i++) this.tick(buttons); return this; }
  get resting(): boolean { return this.h.vm.clip.gun.length === 1; }
}

describe('first-person handling', () => {
  it('draws the weapon and comes to rest', () => { const d = new Duo('qasqyr', 'tulki'); expect(d.h.vm.id).toBe('qasqyr'); expect(d.resting).toBe(true); d.tick(0, 2); expect(d.h.vm.id).toBe('tulki'); expect(d.resting).toBe(false); expect(d.h.vm.clip.dur).toBeCloseTo(weapon('tulki').time.draw, 6); d.wait(1.6); expect(d.resting).toBe(true); });
  it('moves exactly as long as the logic reloads', () => {
    for (const [id, empty] of [['qasqyr', false], ['qasqyr', true], ['bura', true], ['naizagai', true], ['tarpan', false]] as const) { const d = new Duo(id, 'tulki'), w = weapon(id); d.s.items[0]!.mag = empty ? 1 : 3; d.tick(B.FIRE); if (!empty) d.wait(0.3).tick(B.RELOAD); else d.wait(2.2); const r = d.log.find((e) => e.type === 'reload')!; expect(r).toMatchObject({ empty }); expect(d.h.vm.clip.dur).toBeCloseTo(empty ? w.time.reloadEmpty : w.time.reload, 6); d.wait(w.time.reloadEmpty + 0.2); expect(d.resting).toBe(true); expect(d.heard).toContain('magOut'); expect(d.heard).toContain('magIn'); }
  });
  it('keeps the slide of an empty pistol open until it is loaded', () => { const d = new Duo('tulki', 'qanjar'); d.s.items[0]!.mag = 1; d.tick(B.FIRE); expect(d.h.vm.locked).toBe(true); d.wait(0.1); expect(d.h.vm.parts.get('slide')!.xf.x).toBeLessThan(-0.5); d.wait(4); expect(d.h.vm.locked).toBe(false); expect(d.h.vm.parts.get('slide')!.xf.x).toBeCloseTo(0, 3); });
  it('shows an empty weapon as empty when it is drawn again', () => { const d = new Duo('tulki', 'qanjar'); d.s.items[0]!.mag = 0; d.tick(0, 3).wait(1.4); d.tick(0, 2); expect(d.h.vm.id).toBe('tulki'); expect(d.h.vm.locked).toBe(true); });
  it('works the bolt after a shot, and the pump', () => { const d = new Duo('naizagai', 'tulki'); d.tick(B.FIRE).wait(0.6); expect(d.log.some((e) => e.type === 'cycle')).toBe(true); expect(d.h.vm.clip.parts.bolt).toBeDefined(); d.wait(1.6); expect(d.resting).toBe(true); expect(d.heard).toContain('boltBack'); const p = new Duo('ayu', 'tulki'); p.tick(B.FIRE).wait(0.4); expect(p.h.vm.clip.parts.pump).toBeDefined(); });
  it('puts in shells one by one and can be interrupted', () => { const d = new Duo('ayu', 'tulki'); d.s.items[0]!.mag = 4; d.tick(B.RELOAD).wait(1.6); expect(d.heard.filter((x) => x === 'shellIn').length).toBeGreaterThanOrEqual(1); d.tick(B.FIRE); expect(d.log.some((e) => e.type === 'break')).toBe(true); d.wait(1.8); expect(d.resting).toBe(true); });
  it('takes over from other hands in the middle of what they do, and ends as they would', () => {
    const d = new Duo('tulki', 'qanjar'), go = (h: Handling, sec: number): void => { for (let t = 0; t < sec; t += DT) h.vm.update({ yaw: 0, pitch: 0, vf: 0, vl: 0, vz: 0, phase: 0, stride: 0, grounded: true, crouch: 0, scope: 0, dt: DT }); }; d.s.items[0]!.mag = 1; d.tick(B.FIRE); expect(d.h.vm.locked).toBe(true); d.wait(0.6); const h = new Handling(); h.join(d.h); expect([h.vm.id, h.vm.locked, h.vm.busy, h.vm.time]).toEqual(['tulki', true, true, d.h.vm.time]); go(h, 4); expect([h.vm.locked, h.vm.busy], 'it is loaded').toEqual([false, false]); expect(d.h.vm.busy, 'the other hands have not gone on').toBe(true);
    const k = new Duo('smoke'); k.wait(0.1, B.FIRE); const q = new Handling(); q.join(k.h); go(q, 2); expect(q.vm.clip.gun.length, 'the pin is out, and it is held').toBeGreaterThan(0); k.wait(2, B.FIRE); expect(q.vm.clip).toEqual(k.h.vm.clip); const b = new Handling(), w = new Handling(); b.work('plant'); w.join(b); expect(w.vm.id).toBe('resonator');
  });
  it('has the bomb in the hands while it is planted, the tools while it is defused, and the weapon again afterwards', () => {
    const d = new Duo('qasqyr', 'tulki'); d.h.work('plant'); expect(d.h.vm.id).toBe('resonator'); expect(d.h.vm.clip.dur).toBe(BOMB.plant); d.wait(BOMB.plant * 0.8); expect(d.heard.filter((x) => x === 'key').length).toBeGreaterThan(4); expect(d.h.vm.id).toBe('resonator'); d.s.phase = 'none'; d.tick(); expect(d.h.vm.id).toBe('qasqyr'); d.wait(1.6); expect(d.resting).toBe(true);
    d.heard.length = 0; d.h.work('defuse'); expect(d.h.vm.id).toBe('kit'); expect(d.h.vm.clip.dur).toBe(BOMB.defuse); d.wait(BOMB.defuse); expect(d.heard.filter((x) => x === 'tool').length).toBeGreaterThan(3); d.s.phase = 'none'; d.tick().wait(1.6); expect(d.h.vm.id).toBe('qasqyr'); expect(d.resting).toBe(true);
  });
  it('swings the blade from both sides', () => { const d = new Duo('qanjar'); d.tick(B.FIRE); const a = d.h.vm.clip; expect(a.dur).toBeCloseTo(weapon('qanjar').melee!.slashInterval, 1); d.wait(0.6); d.tick(B.FIRE); expect(d.h.vm.clip.gun[1]!.v).not.toEqual(a.gun[1]!.v); d.wait(1.2); expect(d.resting).toBe(true); });
  it('stops an inspection when the trigger is pulled', () => { const d = new Duo('qasqyr', 'tulki'); d.tick(B.INSPECT).wait(0.5); expect(d.resting).toBe(false); d.tick(B.FIRE); expect(d.resting).toBe(true); });
  it('knows self-loading weapons', () => { expect(new Duo('qasqyr').h.vm.auto).toBe(true); expect(new Duo('naizagai').h.vm.auto).toBe(false); expect(new Duo('jebe').h.vm.auto).toBe(false); });
  it('hides the belt of an empty machine gun', () => { const d = new Duo('bura', 'tulki'); expect(d.h.vm.empty).toBe(false); d.s.items[0]!.mag = 1; d.tick(B.FIRE); expect(d.h.vm.empty).toBe(true); d.wait(weapon('bura').time.reloadEmpty + 1); expect(d.h.vm.empty).toBe(false); });
  it('pulls the pin, waits with the arm drawn back, and throws', () => {
    const d = new Duo('he', 'qanjar'), t = weapon('he').time, rest = d.h.vm.gun.x; d.tick(B.FIRE); expect(d.h.vm.clip.dur).toBeCloseTo(t.pin!, 6); d.wait(t.pin! + 0.2, B.FIRE); expect(d.heard).toContain('pin'); expect(d.h.vm.parts.get('ring')!.show).toBe(false);
    d.wait(3, B.FIRE); expect(d.s.phase).toBe('held'); expect(d.resting).toBe(false); expect(d.h.vm.gun.x).toBeLessThan(rest - 1.5); expect(d.h.vm.parts.get('body')!.show).toBe(true); d.tick(); expect(d.h.vm.clip.dur).toBeCloseTo(t.throw!, 6); d.wait(0.35); expect(d.heard).toContain('throw'); expect(d.h.vm.parts.get('body')!.show).toBe(false); d.wait(1.6); expect(d.h.vm.id).toBe('qanjar'); expect(d.resting).toBe(true);
  });
  it('draws a grenade with one hand; the other stays out of the picture until it goes for the pin', () => {
    for (const id of ['he', 'flash', 'smoke', 'molotov', 'incendiary']) { const d = new Duo('qasqyr', id); d.tick(0, 4); expect(d.h.vm.id).toBe(id); for (let i = 0; i < 90; i++) { d.tick(); expect(d.h.vm.hands.l.xf.z, `${id} ${i}`).toBeLessThan(-12); } let up = -99; for (let i = 0; i < 30; i++) { d.tick(B.FIRE); up = Math.max(up, d.h.vm.hands.l.xf.z); } expect(up, id).toBeGreaterThan(-10); }
  });
  it('burns the rag of a bottle from the lighter until it leaves the hand', () => {
    const d = new Duo('molotov', 'qanjar'), lit = (): boolean => d.h.vm.parts.get('flame')!.show, t = weapon('molotov').time; expect(lit()).toBe(false); d.wait(t.pin! * 0.4, B.FIRE); expect(lit()).toBe(false); d.wait(t.pin! * 0.4, B.FIRE); expect(lit()).toBe(true); for (let i = 0; i < 200; i++) { d.tick(B.FIRE); expect(lit(), `held ${i}`).toBe(true); } d.wait(0.1); expect(lit()).toBe(true); d.wait(0.35); expect(lit()).toBe(false);
  });
  it('lets go of the grenade in the picture at the moment it begins to fly', () => {
    for (const b of [B.FIRE, B.ALT, B.FIRE | B.ALT]) { const d = new Duo('flash', 'qanjar'); d.wait(0.8, b); let shown = 0, flies = 0; for (let i = 0; i < 40; i++) { d.tick(); if (!flies && d.log.some((e) => e.type === 'toss')) flies = i; if (!shown && !d.h.vm.parts.get('body')?.show) shown = i; } expect(flies).toBeGreaterThan(5); expect(Math.abs(shown - flies)).toBeLessThanOrEqual(1); }
  });
  it('survives a wild sequence of commands', () => { const d = new Duo('qasqyr', 'tulki', 'qanjar', 'he', 'flash', 'smoke'), r = new Rng(3); let keys = 0; for (let i = 0; i < 64 * 60; i++) { if (r.chance(0.1)) keys = r.pick([0, B.FIRE, B.ALT, B.RELOAD, B.INSPECT, B.FIRE | B.RELOAD]); d.tick(keys, r.chance(0.01) ? r.int(1, 4) : null); const g = d.h.vm.gun; if (![g.x, g.y, g.z, g.qw].every(Number.isFinite)) throw new Error(`broken at ${i}`); } d.wait(6); expect(d.resting).toBe(true); expect(d.h.vm.id).toBe(d.s.items[d.s.active]!.w.id); });
});
