import { describe, expect, it } from 'vitest';
import { B } from '../Input/buttons.ts';
import { Controls, paceOf } from '../Input/controls.ts';
import { Ticker } from '../Client/ticker.ts';
import { CAM, DT } from '../Config/index.ts';
import { KIND } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';

describe('controls', () => {
  it('turns held keys into buttons', () => {
    const c = new Controls(); expect(c.take()).toEqual({ buttons: 0, pressed: 0, select: null }); c.down('KeyW'); c.down('ShiftLeft'); expect(c.take()).toEqual({ buttons: B.FWD | B.WALK, pressed: B.FWD | B.WALK, select: null }); expect(c.take()).toMatchObject({ buttons: B.FWD | B.WALK, pressed: 0 }); c.up('KeyW'); expect(c.take().buttons).toBe(B.WALK);
  });
  it('does not lose a tap that begins and ends between two ticks', () => { const c = new Controls(); c.down('Mouse0'); c.up('Mouse0'); expect(c.take()).toMatchObject({ buttons: B.FIRE, pressed: B.FIRE }); expect(c.take()).toMatchObject({ buttons: 0, pressed: 0 }); });
  it('counts a key once although the system repeats it', () => { const c = new Controls(); c.down('Space'); c.take(); c.down('Space'); expect(c.take()).toMatchObject({ buttons: B.JUMP, pressed: 0 }); });
  it('keeps a button down until the last of its keys is up', () => { const c = new Controls(); c.down('KeyC'); c.down('ControlLeft'); c.take(); c.up('KeyC'); expect(c.take().buttons).toBe(B.DUCK); c.up('ControlLeft'); expect(c.take().buttons).toBe(0); });
  it('works the same on a keyboard with Kazakh or Russian letters', () => { const c = new Controls(); c.down('KeyR'); expect(c.take().pressed).toBe(B.RELOAD); }); // codes name places of keys, not letters
  it('asks for weapons by number, by wheel and for the last one', () => {
    const c = new Controls(); c.slots = [1, 2, 3]; c.slot = 1; c.lastSlot = 3; c.down('Digit2'); expect(c.take().select).toBe(2); expect(c.take().select).toBeNull(); c.down('KeyQ'); expect(c.take().select).toBe(3); c.wheel(120); expect(c.take().select).toBe(2); c.slot = 3; c.wheel(100); expect(c.take().select).toBe(1); c.wheel(-100); expect(c.take().select).toBe(2);
  });
  it('asks for grenades: 4 takes any, 6 to 9 one kind each, and the wheel goes through all of them', () => {
    const c = new Controls(), [he, flash, smoke, decoy] = ['he', 'flash', 'smoke', 'decoy'].map((id) => KIND + weapon(id).n) as [number, number, number, number]; c.slots = [1, 2, 3, he, flash, smoke]; c.slot = 1; c.lastSlot = 2;
    for (const [key, want] of [['Digit4', 4], ['Numpad4', 4], ['Digit6', he], ['Digit7', flash], ['Digit8', smoke], ['Digit9', decoy], ['Numpad9', decoy]] as const) { expect(c.down(key), key).toBe(true); expect(c.take().select, key).toBe(want); } c.wheel(-100); expect(c.take().select).toBe(smoke); c.slot = he; c.wheel(100); expect(c.take().select).toBe(flash);
  });
  it('asks for fire with 0, whichever of both kinds is there', () => { const c = new Controls(), [a, b] = ['molotov', 'incendiary'].map((id) => KIND + weapon(id).n) as [number, number]; for (const have of [a, b]) for (const key of ['Digit0', 'Numpad0']) { c.slots = [1, 2, 3, have]; expect(c.down(key), key).toBe(true); expect(c.take().select, key).toBe(have); } c.slots = [1, 2, 3]; expect(c.down('Digit0')).toBe(true); expect(c.take().select).toBeNull(); });
  it('changes between guns and blade with one button, and puts a grenade away', () => { const c = new Controls(), he = KIND + weapon('he').n; c.slots = [1, 2, 3, he]; c.lastSlot = 2; for (const [slot, want] of [[1, 2], [2, 3], [3, 1], [he, 2]] as const) { c.slot = slot; c.next(); expect(c.take().select).toBe(want); } c.slot = 1; c.next(); c.next(); expect(c.take().select).toBe(3); });
  it('looks around with the mouse: right turns clockwise, down looks down, never over the top', () => {
    const c = new Controls(); c.yaw = 0; c.sensitivity = 2; c.look(100, 50); expect(c.yaw).toBeCloseTo(-100 * 2 * CAM.mouseYawPerCount, 9); expect(c.pitch).toBeCloseTo(50 * 2 * CAM.mouseYawPerCount, 9); c.look(0, 1e5); c.look(0, 1e5); c.look(0, 1e5); for (let i = 0; i < 60; i++) c.look(0, 300); expect(c.pitch).toBe(CAM.pitchLimit); c.invertY = true; for (let i = 0; i < 99; i++) c.look(0, 300); expect(c.pitch).toBe(-CAM.pitchLimit);
  });
  it('turns slower through a scope', () => { const c = new Controls(); c.yaw = 0; c.zoom = 0.25; c.look(-100, 0); expect(c.yaw).toBeCloseTo(100 * c.sensitivity * CAM.mouseYawPerCount * 0.25, 9); });
  it('turns through a scope as much slower as it magnifies, and then as the player likes it', () => { const wide = CAM.fovVertical; expect(paceOf(wide, 0, 0.5)).toBeCloseTo(1, 9); const near = paceOf(15, 1, 1); expect(near).toBeLessThan(0.3); expect(paceOf(15, 1, 0.5)).toBeCloseTo(near / 2, 9); expect(paceOf(15, 1, 2)).toBeCloseTo(near * 2, 9); expect(paceOf(wide, 0, 2), 'without a scope nothing changes').toBeCloseTo(1, 9); });
  it('ignores single jumps of the pointer that no hand can do', () => { const c = new Controls(); c.yaw = 10; c.look(2400, 0); expect(c.yaw).toBe(10); });
  it('keeps the yaw within one turn', () => { const c = new Controls(); for (let i = 0; i < 400; i++) c.look(-200, 0); expect(Math.abs(c.yaw)).toBeLessThanOrEqual(180); });
  it('forgets everything when the window loses the focus', () => { const c = new Controls(); c.down('KeyW'); c.down('Mouse0'); c.clear(); expect(c.take()).toEqual({ buttons: 0, pressed: 0, select: null }); });
  it('takes a direction from a stick', () => { const c = new Controls(); c.stick(0, 1); expect(c.take().buttons).toBe(B.FWD); c.stick(0.8, 0.7); expect(c.take().buttons).toBe(B.FWD | B.RIGHT); c.stick(0.02, -0.03); expect(c.take().buttons).toBe(0); c.stick(-1, -0.1); expect(c.take().buttons).toBe(B.LEFT); });
  it('lets a finger press and release a button', () => { const c = new Controls(); c.hold(B.JUMP, true); expect(c.take()).toMatchObject({ buttons: B.JUMP, pressed: B.JUMP }); c.hold(B.JUMP, false); expect(c.take().buttons).toBe(0); });
});

describe('ticker', () => {
  it('runs whole ticks and keeps the rest', () => { const t = new Ticker(); expect(t.advance(DT * 2.5)).toBe(2); expect(t.alpha).toBeCloseTo(0.5, 9); expect(t.advance(DT * 0.5)).toBe(1); expect(t.alpha).toBeCloseTo(0, 9); });
  it('runs 64 ticks in a second at any frame rate', () => { for (const fps of [24, 60, 144, 240]) { const t = new Ticker(); let n = 0; for (let i = 0; i < fps * 10; i++) n += t.advance(1 / fps); expect(Math.abs(n - 640)).toBeLessThanOrEqual(1); } });
  it('slows down instead of choking on a long pause', () => { const t = new Ticker(); expect(t.advance(30)).toBeLessThanOrEqual(12); expect(t.alpha).toBeGreaterThanOrEqual(0); expect(t.alpha).toBeLessThan(1); expect(t.advance(DT)).toBeLessThanOrEqual(2); });
});
