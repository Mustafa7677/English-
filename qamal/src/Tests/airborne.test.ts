import { describe, expect, it } from 'vitest';
import { DT, LOB } from '../Config/index.ts';
import { blastOn, dazzleOf, type AirEvent } from '../Game/airborne.ts';
import { Arena } from '../Game/arena.ts';
import type { MapData } from '../Maps/types.ts';
import type { Brush } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import { launchOf } from '../Weapons/lob.ts';
import { box, floor } from './helpers.ts';

const HE = weapon('he'), FLASH = weapon('flash'), SMOKE = weapon('smoke');
/** An empty plain with a few walls; brushes of glass are panes that break. */
class Yard {
  readonly a: Arena; log: (AirEvent & { t: number })[] = []; broken: number[] = []; t = 0;
  constructor(...b: Brush[]) { const brushes = [floor(), ...b]; this.a = new Arena({ brushes, glass: brushes.flatMap((x, i) => (x.contents & C.GLASS ? [{ brush: i, breakable: true, min: x.mins, max: x.maxs }] : [])), bounds: { x0: -4000, y0: -4000, z0: -200, x1: 4000, y1: 4000, z1: 2000 } } as unknown as MapData); this.a.onGlass = (i) => this.broken.push(i); }
  lob(w = HE, yaw = 0, pitch = 0, power = 1, eye = v3(0, 0, 64)): this { this.a.air.toss(w, launchOf(this.a.world, eye, yaw, pitch, power, v3()), null, this.hear); return this; }
  readonly hear = (e: AirEvent): void => { this.log.push({ ...e, t: this.t }); };
  wait(sec: number): this { for (let i = 0; i < Math.round(sec / DT); i++) { this.t += DT; this.a.air.tick(this.hear); } return this; }
  of<T extends AirEvent['type']>(t: T): (Extract<AirEvent, { type: T }> & { t: number })[] { return this.log.filter((e) => e.type === t) as never; }
}

describe('what has been thrown', () => {
  it('goes off after its time, wherever it is, and is gone', () => { const y = new Yard().lob(HE).wait(1.5); expect(y.a.air.shells).toHaveLength(1); expect(y.of('burst')).toHaveLength(0); y.wait(0.2); const b = y.of('burst'); expect(b).toHaveLength(1); expect(b[0]!.w.id).toBe('he'); expect(b[0]!.t).toBeCloseTo(HE.grenade!.fuse, 1); expect(b[0]!.p.x).toBeGreaterThan(600); expect(y.a.air.shells).toHaveLength(0); expect(y.a.air.clouds).toHaveLength(0); });
  it('turns to smoke once it lies still, for as long as its kind says', () => {
    const y = new Yard().lob(SMOKE, 0, 20).wait(5); const b = y.of('burst'), c = y.of('cloud'); expect(b).toHaveLength(1); expect(c).toHaveLength(1); expect(y.a.air.clouds).toEqual([c[0]!.cloud]); expect(b[0]!.p.z).toBeLessThan(4); const { duration, fade } = SMOKE.grenade!; y.wait(duration + fade - (5 - b[0]!.t) - 0.5); expect(y.a.air.clouds).toHaveLength(1); y.wait(0.6); expect(y.a.air.clouds).toHaveLength(0);
  });
  it('does not wait for rest for ever', () => { const y = new Yard().lob(SMOKE); y.a.air.shells[0]!.body.vel.z = 3000; y.wait(LOB.patience - 0.1); expect(y.of('burst')).toHaveLength(0); y.wait(0.2); expect(y.of('burst')).toHaveLength(1); });
  it('is heard when it strikes something, but not while it rolls', () => { const y = new Yard(box(250, -500, 0, 290, 500, 300)).lob(SMOKE).wait(6), n = y.of('bounce'); expect(n[0]!.n.x).toBe(-1); expect(n[0]!.speed).toBeGreaterThan(400); expect(n.length).toBeGreaterThan(1); expect(n.length).toBeLessThan(9); });
  it('breaks a pane and goes on', () => { const y = new Yard(box(200, -100, 0, 202, 100, 200, C.GLASS)).lob(HE).wait(1.7); expect(y.broken).toEqual([0]); expect(y.of('burst')[0]!.p.x).toBeGreaterThan(230); });
  it('is lost when it leaves the town', () => { const y = new Yard().lob(SMOKE); y.a.air.shells[0]!.body.pos.z = -300; y.wait(0.1); expect(y.a.air.shells).toHaveLength(0); expect(y.log).toHaveLength(0); });
  it('ends at the same place on a page that hears of it later, and what is over is over', () => {
    const wall = (): Brush => box(300, -200, 0, 340, 260, 200), a = new Yard(wall()).lob(SMOKE, 5, -8).wait(6), late = (w: typeof SMOKE, sec: number): Yard => { const y = new Yard(wall()); y.a.air.toss(w, launchOf(y.a.world, v3(0, 0, 64), 5, -8, 1, v3()), null, y.hear, sec); return y; };
    const b = late(SMOKE, 1).wait(5); expect(b.of('burst')[0]!.p).toEqual(a.of('burst')[0]!.p); expect(b.of('burst')[0]!.t).toBeCloseTo(a.of('burst')[0]!.t - 1, 1); const c = late(SMOKE, 9); expect(c.a.air.clouds).toHaveLength(1); expect(c.a.air.clouds[0]!.t).toBeCloseTo(9 - a.of('burst')[0]!.t, 1); expect(c.of('burst')).toHaveLength(0);
    const d = late(HE, 5); expect(d.a.air.shells).toHaveLength(0); expect(d.of('burst')).toHaveLength(0); expect(late(SMOKE, 60).a.air.clouds).toHaveLength(0);
  });
  it('is gone when everything begins anew', () => { const y = new Yard().lob(SMOKE).wait(6).lob(HE); y.a.mend(); expect(y.a.air.shells).toHaveLength(0); expect(y.a.air.clouds).toHaveLength(0); });
});

describe('sight across the town', () => {
  it('ends at walls and in smoke', () => {
    const y = new Yard(box(500, -500, 0, 540, 500, 300)), { air } = y.a, a = v3(-300, 0, 64), b = v3(400, 0, 64); expect(air.sees(a, b)).toBe(true); expect(air.sees(a, v3(700, 0, 64))).toBe(false); y.lob(SMOKE, 0, 60, 0).wait(5); expect(air.clouds).toHaveLength(1); expect(air.sees(a, b)).toBe(false); expect(air.murk(a, b)).toBeGreaterThan(LOB.blind); expect(air.sees(v3(-300, 300, 64), v3(400, 300, 64))).toBe(true);
  });
  it('opens for a moment where a blast has blown the smoke away', () => { const y = new Yard().lob(SMOKE, 0, 60, 0).wait(5), a = v3(-300, 0, 64), b = v3(400, 0, 64), at = y.a.air.clouds[0]!.pos; y.a.air.blow({ ...at }, HE.grenade!.radius); y.wait(0.1); expect(y.a.air.sees(a, b)).toBe(true); y.wait(LOB.blastGap); expect(y.a.air.sees(a, b)).toBe(false); });
});

describe('a blast', () => {
  const at = (d: number, y = new Yard(), p = v3(0, 0, 3), high = 72): number => blastOn(y.a.world, p, HE, v3(d, 0, 0), high)?.damage ?? 0;
  it('hurts less with distance and nobody beyond its reach', () => { expect(at(20)).toBeGreaterThan(85); expect(at(20)).toBeLessThanOrEqual(98); expect(at(150)).toBeGreaterThan(35); expect(at(150)).toBeLessThan(60); expect(at(300)).toBeGreaterThan(2); expect(at(300)).toBeLessThan(15); expect(at(400)).toBe(0); });
  it('is stopped by a wall, but reaches over a low one', () => { expect(at(120, new Yard(box(60, -300, 0, 70, 300, 200)))).toBe(0); expect(at(120, new Yard(box(60, -300, 0, 70, 300, 28)))).toBeGreaterThan(40); expect(at(120, new Yard(box(60, -300, 0, 70, 300, 56)), v3(0, 0, 3), 54)).toBe(0); });
  it('pushes away from itself', () => { const d = blastOn(new Yard().a.world, v3(0, 0, 3), HE, v3(100, 100, 0), 72)!.dir; expect(d.x).toBeGreaterThan(0.4); expect(d.y).toBeCloseTo(d.x, 5); expect(d.z).toBeGreaterThan(0); });
});

describe('a flash', () => {
  const eye = v3(0, 0, 64), sec = (p: V3, yaw = 0, y = new Yard()): number => dazzleOf(y.a.air, p, FLASH, eye, yaw, 0);
  it('blinds whoever looks at it for seconds, less from far away', () => { expect(sec(v3(300, 0, 40))).toBeGreaterThan(4); expect(sec(v3(300, 0, 40))).toBeLessThanOrEqual(FLASH.grenade!.duration); expect(sec(v3(1800, 0, 40))).toBeLessThan(sec(v3(900, 0, 40))); expect(sec(v3(1800, 0, 40))).toBeGreaterThan(1); expect(sec(v3(3100, 0, 40))).toBe(0); });
  it('blinds less from the side and hardly from behind', () => { const s = [0, 80, 180].map((a) => sec(v3(300, 0, 64), a)); expect(s[1]).toBeLessThan(s[0]! * 0.5); expect(s[2]).toBeLessThan(0.8); expect(s[2]).toBeGreaterThan(0); });
  it('does nothing behind a wall or behind smoke', () => { expect(sec(v3(300, 0, 40), 0, new Yard(box(100, -300, 0, 110, 300, 300)))).toBe(0); const y = new Yard().lob(SMOKE, 0, 60, 0).wait(5); expect(dazzleOf(y.a.air, v3(500, 0, 40), FLASH, v3(-400, 0, 64), 0, 0)).toBe(0); });
});
