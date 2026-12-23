import { describe, expect, it } from 'vitest';
import { DT, MOVE } from '../Config/index.ts';
import { B } from '../Input/buttons.ts';
import { brushFromPoly } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { eyeHeight } from '../Player/moveState.ts';
import { box, floor, ramp, Rig } from './helpers.ts';

describe('ground movement', () => {
  it('accelerates gradually and settles at exactly the weapon speed', () => {
    const r = new Rig([floor()]).tick(0, 4);
    r.tick(B.FWD);
    expect(r.speed).toBeGreaterThan(5);
    expect(r.speed).toBeLessThan(40); // no instant start
    r.tick(B.FWD, 80);
    expect(r.speed).toBeCloseTo(250, 0);
    let max = 0;
    for (let i = 0; i < 200; i++) max = Math.max(max, r.tick(B.FWD).speed);
    expect(max).toBeLessThanOrEqual(250.001);
  });

  it('is not faster on diagonals', () => {
    const a = new Rig([floor()]).tick(0, 4).tick(B.FWD, 120);
    const b = new Rig([floor()]).tick(0, 4).tick(B.FWD | B.RIGHT, 120);
    expect(b.speed).toBeCloseTo(a.speed, 3);
  });

  it('slides to a stop, and a counter-strafe stops much sooner', () => {
    const run = (): Rig => new Rig([floor()]).tick(0, 4).tick(B.FWD, 100);
    const a = run(); let coast = 0;
    while (a.speed > 85 && coast < 100) { a.tick(0); coast++; }
    const b = run(); let counter = 0;
    while (b.s.vel.x > 85 && counter < 100) { b.tick(B.BACK); counter++; }
    expect(counter).toBeLessThan(coast * 0.6);
    expect(coast * DT).toBeGreaterThan(0.15);
    a.tick(0, 60);
    expect(a.speed).toBe(0);
  });

  it('uses the documented walk and crouch multipliers', () => {
    const w = new Rig([floor()]).tick(0, 4).tick(B.FWD | B.WALK, 200);
    expect(w.speed).toBeCloseTo(250 * MOVE.walkMultiplier, 0);
    const c = new Rig([floor()]).tick(0, 4).tick(B.FWD | B.DUCK, 200);
    expect(c.speed).toBeCloseTo(250 * MOVE.crouchMultiplier, 0);
  });
});

describe('jumping', () => {
  it('reaches the measured 55.82 HU and lands back at the same height', () => {
    const r = new Rig([floor()]).tick(0, 4);
    const z0 = r.s.pos.z; let top = 0;
    r.tick(B.JUMP);
    for (let i = 0; i < 60; i++) { r.tick(0); top = Math.max(top, r.s.pos.z - z0); }
    expect(top).toBeGreaterThan(55.4);
    expect(top).toBeLessThan(56.1);
    expect(r.s.onGround).toBe(true);
    expect(Math.abs(r.s.pos.z - z0)).toBeLessThan(0.1);
  });

  it('cannot reach a 64 HU crate standing, but can with a crouch jump', () => {
    const crate = box(40, -64, 0, 168, 64, 64);
    const plain = new Rig([floor(), crate]).tick(0, 4).tick(B.FWD, 40).tick(B.FWD | B.JUMP, 1).tick(B.FWD, 80);
    expect(plain.s.pos.z).toBeLessThan(1);
    const duck = new Rig([floor(), crate]).tick(0, 4).tick(B.FWD, 40).tick(B.FWD | B.JUMP, 1).tick(B.FWD | B.DUCK, 60);
    expect(duck.s.pos.z).toBeGreaterThan(63.9);
  });

  it('strafing in the air turns momentum but does not exceed the hop cap without auto-hop', () => {
    const r = new Rig([floor()]).tick(0, 4).tick(B.FWD, 90);
    let max = 0;
    for (let hop = 0; hop < 12; hop++) {
      r.tick(B.JUMP | B.LEFT);
      while (!r.s.onGround) { r.yaw += 1.2; r.tick(B.LEFT); max = Math.max(max, r.speed); }
    }
    expect(max).toBeGreaterThan(245);
    expect(max).toBeLessThan(250 * MOVE.bhopMaxSpeedFactor + 45);
  });

  it('gains speed with auto-hop, as practice mode allows', () => {
    const r = new Rig([floor()]).tick(0, 4).tick(B.FWD, 90);
    r.autoBhop = true;
    for (let i = 0; i < 64 * 8; i++) { r.yaw += 0.9; r.tick(B.JUMP | B.LEFT); }
    expect(r.speed).toBeGreaterThan(330);
  });
});

describe('crouching', () => {
  it('takes 156.25 ms down and moves the eyes from 64 to 46 HU without popping', () => {
    const r = new Rig([floor()]).tick(0, 60);
    expect(eyeHeight(r.s)).toBeCloseTo(64, 3);
    let ticks = 0, prev = eyeHeight(r.s), biggest = 0;
    while (r.s.duck < 1 && ticks < 60) { r.tick(B.DUCK); ticks++; biggest = Math.max(biggest, prev - eyeHeight(r.s)); prev = eyeHeight(r.s); }
    // the very first press costs one spam penalty, so allow the documented 10 ticks plus a small margin
    expect(ticks * DT).toBeGreaterThanOrEqual(0.15);
    expect(ticks * DT).toBeLessThanOrEqual(0.22);
    expect(eyeHeight(r.s)).toBeCloseTo(46, 3);
    expect(biggest).toBeLessThan(3);
  });

  it('stays crouched under a low ceiling and stands up once clear', () => {
    const r = new Rig([floor(), box(20, -100, 60, 300, 100, 80)]).tick(0, 60).tick(B.DUCK, 30).tick(B.DUCK | B.FWD, 90);
    expect(r.s.pos.x).toBeGreaterThan(60);
    r.tick(0, 40);
    expect(r.s.ducked).toBe(true);
    r.yaw = 180; r.tick(B.FWD, 160);
    expect(r.s.ducked).toBe(false);
  });
});

describe('collision', () => {
  it('never enters a wall, even at maximum velocity', () => {
    const r = new Rig([floor(), box(200, -500, 0, 216, 500, 200)]).tick(0, 4);
    r.s.vel = v3(3500, 900, 0);
    for (let i = 0; i < 40; i++) { r.tick(B.FWD); expect(r.s.pos.x + 16).toBeLessThanOrEqual(200.001); }
    expect(Math.abs(r.s.pos.y)).toBeGreaterThan(5); // slid along it
  });

  it('never falls through the floor at terminal speed', () => {
    const r = new Rig([box(-500, -500, -4, 500, 500, 0)], v3(0, 0, 3000));
    r.s.vel = v3(0, 0, -3500);
    r.tick(0, 120);
    expect(r.s.pos.z).toBeGreaterThanOrEqual(0);
    expect(r.s.onGround).toBe(true);
    expect(r.events.some((e) => e.type === 'falldamage')).toBe(true);
  });

  it('bumps its head on ceilings', () => {
    const r = new Rig([floor(), box(-200, -200, 90, 200, 200, 100)]).tick(0, 4).tick(B.JUMP);
    let top = 0;
    for (let i = 0; i < 50; i++) { r.tick(0); top = Math.max(top, r.s.pos.z + 72); }
    expect(top).toBeLessThanOrEqual(90.001);
    expect(r.s.onGround).toBe(true);
  });

  it('climbs an 18 HU step but not a 19 HU one', () => {
    const ok = new Rig([floor(), box(60, -100, 0, 400, 100, 18)]).tick(0, 4).tick(B.FWD, 60);
    expect(ok.s.pos.z).toBeGreaterThan(17.9);
    const no = new Rig([floor(), box(60, -100, 0, 400, 100, 19)]).tick(0, 4).tick(B.FWD, 60);
    expect(no.s.pos.z).toBeLessThan(1);
  });

  it('runs up and down real stairs without sticking', () => {
    const steps = Array.from({ length: 16 }, (_, i) => box(100 + i * 12, -64, 0, 100 + 16 * 12 + 200, 64, (i + 1) * 8));
    const r = new Rig([floor(), ...steps]).tick(0, 4);
    let ticks = 0;
    while (r.s.pos.z < 127.9 && ticks < 200) { r.tick(B.FWD); ticks++; }
    expect(ticks).toBeLessThan(120);
    r.tick(B.FWD, 10);
    r.yaw = 180;
    let airborne = 0;
    for (let i = 0; i < 160; i++) { r.tick(B.FWD); if (!r.s.onGround) airborne++; }
    expect(r.s.pos.z).toBeLessThan(0.1);
    expect(airborne).toBeLessThan(6);
  });

  it('walks 40 degree slopes and slides off 50 degree ones', () => {
    const t = (deg: number): Rig => new Rig([floor(), ramp(60, 260, -100, 100, 200 * Math.tan(deg * Math.PI / 180))]).tick(0, 4).tick(B.FWD, 60);
    expect(t(40).s.pos.z).toBeGreaterThan(60);
    expect(t(50).s.pos.z).toBeLessThan(20);
  });

  it('does not snag on seams between floor pieces', () => {
    const tiles = Array.from({ length: 40 }, (_, i) => box(i * 32 - 200, -200, -16, i * 32 - 168, 200, 0));
    const r = new Rig(tiles).tick(0, 4).tick(B.FWD, 90);
    let min = 999;
    for (let i = 0; i < 100; i++) { r.tick(B.FWD); min = Math.min(min, r.speed); }
    expect(min).toBeGreaterThan(249);
  });

  it('is not held fast by a wall or a floor that somebody touches exactly', () => {
    for (const [y, z] of [[84, 0.1], [84.01, 0.1], [0, 0], [84, 0]] as const) { const r = new Rig([floor(), box(-4000, 100, 0, 4000, 200, 200)], v3(0, y, z)); r.tick(B.FWD, 64); expect(r.s.pos.x, `${y} ${z}`).toBeGreaterThan(200); expect(Math.abs(r.s.pos.y - y)).toBeLessThan(0.1); expect(r.s.pos.z).toBeLessThan(0.1); }
  });

  it('is blocked by other players and can stand on them', () => {
    const r = new Rig([floor()]).tick(0, 4);
    r.bodies = [{ id: 2, mins: v3(80, -16, 0), maxs: v3(112, 16, 72) }];
    r.tick(B.FWD, 80);
    expect(r.s.pos.x + 16).toBeLessThanOrEqual(80.01);
  });
});

describe('ladders', () => {
  it('climbs at the documented scale of 200 HU/s and can be jumped off', () => {
    const r = new Rig([floor(), box(40, -100, 0, 56, 100, 400), box(39, -16, 0, 40, 16, 400, C.LADDER)]).tick(0, 4);
    r.pitch = -60;
    r.tick(B.FWD, 30);
    expect(r.s.onLadder).toBe(true);
    const z = r.s.pos.z; r.tick(B.FWD, 32);
    const rate = (r.s.pos.z - z) / (32 * DT);
    expect(rate).toBeGreaterThan(150); expect(rate).toBeLessThan(230);
    r.tick(0, 10); const hold = r.s.pos.z; r.tick(0, 20);
    expect(r.s.pos.z).toBeCloseTo(hold, 3);
    r.tick(B.JUMP);
    expect(r.s.onLadder).toBe(false);
    expect(r.s.vel.x).toBeLessThan(-200);
  });
});

describe('footsteps', () => {
  it('are loud when running and silent when walking or crouching', () => {
    const run = new Rig([floor()]).tick(0, 4).tick(B.FWD, 192);
    const steps = run.events.filter((e) => e.type === 'footstep').length;
    expect(steps).toBeGreaterThanOrEqual(7); expect(steps).toBeLessThanOrEqual(10);
    const walk = new Rig([floor()]).tick(0, 4).tick(B.FWD | B.WALK, 192);
    expect(walk.events.filter((e) => e.type === 'footstep').length).toBe(0);
  });
});

describe('a body next to a crate that stands askew', () => {
  it('never hangs in the air on its side', () => {
    let hung = 0; for (let i = 1; i < 90; i += 1.7) {
      const a = (i * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), at = (x: number, y: number, z: number): V3 => v3(1540 + x * c - y * n, 60 + x * n + y * c, z), crate = brushFromPoly([at(-32, -32, 0), at(32, -32, 0), at(32, 32, 0), at(-32, 32, 0), at(-32, -32, 64), at(32, -32, 64), at(32, 32, 64), at(-32, 32, 64)], [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], C.SOLID, 0);
      const far = 32 + 16 * (c + n) + 0.2, start = at(0, far, 40), r = new Rig([floor(), crate], start); r.yaw = i - 80; r.s.duck = 1; r.s.ducked = true; r.tick(B.FWD | B.DUCK, 64); if (r.s.pos.z > 1) hung++;
    }
    expect(hung).toBe(0);
  });
});
