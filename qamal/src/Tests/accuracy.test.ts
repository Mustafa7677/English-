import { describe, expect, it } from 'vitest';
import { SHOOT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { forwardVec, v3 } from '../Physics/vec.ts';
import { coneOf, coolDown, scatter, type Stance } from '../Weapons/accuracy.ts';
import { weapon } from '../Weapons/defs.ts';

const rifle = weapon('qasqyr'), sniper = weapon('naizagai'), dmr = weapon('lashyn');
const still = (o: Partial<Stance> = {}): Stance => ({ speed: 0, maxSpeed: 215, grounded: true, ladder: false, duck: 0, sinceLand: 10, landSpeed: 0, scoped: false, ...o });

describe('spread of a shot', () => {
  it('is smallest crouched, then standing', () => {
    expect(coneOf(rifle, still(), 0)).toBeCloseTo(rifle.spread.stand, 9);
    expect(coneOf(rifle, still({ duck: 1 }), 0)).toBeCloseTo(rifle.spread.crouch, 9);
  });

  it('does not suffer from a slow drift, so a counter-strafe pays off', () => {
    expect(coneOf(rifle, still({ speed: 215 * 0.33 }), 0)).toBeCloseTo(rifle.spread.stand, 9);
  });

  it('grows with speed up to the full running penalty', () => {
    const half = coneOf(rifle, still({ speed: 120 }), 0), full = coneOf(rifle, still({ speed: 215 }), 0);
    expect(half).toBeGreaterThan(rifle.spread.stand + 0.5);
    expect(full).toBeGreaterThan(half);
    expect(full).toBeCloseTo(rifle.spread.stand + rifle.spread.move, 9);
  });

  it('is poor in the air and on a ladder', () => {
    expect(coneOf(rifle, still({ grounded: false }), 0)).toBeCloseTo(rifle.spread.stand + rifle.spread.air, 9);
    expect(coneOf(rifle, still({ grounded: false, ladder: true }), 0)).toBeCloseTo(rifle.spread.stand + rifle.spread.ladder, 9);
  });

  it('recovers after a landing', () => {
    const now = coneOf(rifle, still({ sinceLand: 0, landSpeed: SHOOT.landFull }), 0), later = coneOf(rifle, still({ sinceLand: SHOOT.landFade, landSpeed: SHOOT.landFull }), 0);
    expect(now).toBeCloseTo(rifle.spread.stand + rifle.spread.land, 9);
    expect(later - rifle.spread.stand).toBeCloseTo(rifle.spread.land * 0.1, 6);
    expect(coneOf(rifle, still({ sinceLand: 0, landSpeed: 60 }), 0)).toBeLessThan(now); // a small step down hardly matters
  });

  it('adds the heat of earlier shots, up to the limit of the weapon', () => {
    expect(coneOf(rifle, still(), 1)).toBeCloseTo(rifle.spread.stand + 1, 9);
    expect(coneOf(rifle, still(), 99)).toBeCloseTo(rifle.spread.stand + rifle.spread.max, 9);
  });

  it('uses the scope as an absolute value for snipers and as a factor for a rifle sight', () => {
    expect(coneOf(sniper, still({ scoped: true }), 0)).toBeCloseTo(0.07, 9);
    expect(coneOf(sniper, still(), 0)).toBeGreaterThan(3); // no aimed shots from the hip
    expect(coneOf(dmr, still({ scoped: true }), 0)).toBeCloseTo(dmr.spread.stand * dmr.spread.scoped!, 9);
  });
});

describe('barrel heat', () => {
  it('is down to a tenth after the recovery time', () => {
    let h = 2; for (let i = 0; i < 64; i++) h = coolDown(h, rifle, rifle.spread.recover / 64);
    expect(h).toBeCloseTo(0.2, 9);
  });
});

describe('direction of a bullet', () => {
  it('follows the view exactly when there is no spread', () => {
    const d = scatter(37, -12, 0, 0, 0, new Rng(1)), f = forwardVec(-12, 37);
    expect(d.x).toBeCloseTo(f.x, 12); expect(d.y).toBeCloseTo(f.y, 12); expect(d.z).toBeCloseTo(f.z, 12);
  });

  it('climbs with recoil: up is up and left is left', () => {
    const d = scatter(0, 0, 3, 2, 0, new Rng(1));
    expect(Math.atan2(d.z, Math.hypot(d.x, d.y)) * 180 / Math.PI).toBeCloseTo(3, 6);
    expect(Math.atan2(d.y, d.x) * 180 / Math.PI).toBeCloseTo(2, 6);
  });

  it('stays inside the cone and fills it', () => {
    const r = new Rng(7), f = v3(1, 0, 0); let far = 0, sum = 0; const n = 4000;
    for (let i = 0; i < n; i++) { const d = scatter(0, 0, 0, 0, 2, r), a = Math.acos(Math.min(1, d.x * f.x)) * 180 / Math.PI; expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9); far = Math.max(far, a); sum += a; }
    expect(far).toBeLessThanOrEqual(2.0001); expect(far).toBeGreaterThan(1.8);
    expect(sum / n).toBeGreaterThan(0.8); expect(sum / n).toBeLessThan(1.35); // denser in the middle than an even disc (1.33)
  });

  it('works looking straight up', () => {
    const d = scatter(10, -89, 4, 0, 1, new Rng(3));
    expect([d.x, d.y, d.z].every(Number.isFinite)).toBe(true);
    expect(d.z).toBeGreaterThan(0.98);
  });
});
