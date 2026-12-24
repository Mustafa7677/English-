import { describe, expect, it } from 'vitest';
import { CAM, DT, SHOOT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { equip } from '../Game/arena.ts';
import { B } from '../Input/buttons.ts';
import { vecToAngles } from '../Physics/vec.ts';
import { carried, codeOf, insert, newArms, speedOf, stepArms, zoomFov, type ArmsEvent, type ArmsState } from '../Weapons/arms.ts';
import { recoilAt, weapon } from '../Weapons/defs.ts';

class Range {
  s: ArmsState; log: (ArmsEvent & { at: number })[] = []; time = 0; infinite = false; plenty = false; rng = new Rng(5); private prev = 0;
  constructor(...ids: string[]) { this.s = newArms(ids.map(weapon)); }
  tick(buttons = 0, n = 1, select: number | null = null): this {
    for (let i = 0; i < n; i++) {
      this.time += DT;
      stepArms(this.s, { buttons, pressed: buttons & ~this.prev, select: i === 0 ? select : null, yaw: 0, pitch: 0, rng: this.rng, infinite: this.infinite, plenty: this.plenty, stance: { speed: 0, maxSpeed: 215, grounded: true, ladder: false, duck: 0, sinceLand: 9, landSpeed: 0 }, emit: (e) => this.log.push({ ...e, at: this.time }) });
      this.prev = buttons;
    }
    return this;
  }
  /** Seconds instead of ticks. */
  wait(sec: number, buttons = 0): this { return this.tick(buttons, Math.ceil(sec / DT)); }
  of<T extends ArmsEvent['type']>(t: T): (Extract<ArmsEvent, { type: T }> & { at: number })[] { return this.log.filter((e) => e.type === t) as never; }
  ready(): this { this.wait(1.5); this.log.length = 0; return this; }
  get gun() { return this.s.items[this.s.active]!; }
}

describe('drawing', () => {
  it('takes time before the first shot', () => {
    const r = new Range('qasqyr').tick(B.FIRE, Math.floor(0.98 / DT));
    expect(r.of('draw')).toHaveLength(1); expect(r.of('fire')).toHaveLength(0);
    r.tick(B.FIRE, 4); expect(r.of('fire')).toHaveLength(1);
  });
  it('switches by slot and remembers the previous weapon', () => {
    const r = new Range('qasqyr', 'tulki', 'qanjar').ready().tick(0, 1, 2);
    expect(r.gun.w.id).toBe('tulki'); expect(r.s.phase).toBe('draw'); expect(r.s.items[r.s.previous]!.w.id).toBe('qasqyr');
    r.tick(0, 1, 2); expect(r.of('draw')).toHaveLength(1); // the same slot again changes nothing
    r.tick(0, 1, 4); expect(r.gun.w.id).toBe('tulki'); // nothing carried there
  });
});

describe('rate of fire', () => {
  it('is exact on average although the clock ticks at 64 Hz', () => {
    const r = new Range('qasqyr').ready(); r.infinite = true; r.s.items[0]!.mag = 1000; r.wait(8, B.FIRE);
    const f = r.of('fire'); expect((f.at(-1)!.at - f[0]!.at) / (f.length - 1)).toBeCloseTo(0.1, 3);
    for (let i = 1; i < f.length; i++) expect(f[i]!.at - f[i - 1]!.at).toBeGreaterThan(0.1 - DT);
  });
  it('fires once per click on a pistol', () => {
    const r = new Range('torgai').ready().wait(1, B.FIRE); expect(r.of('fire')).toHaveLength(1);
    r.tick(0, 2).wait(0.3, B.FIRE); expect(r.of('fire')).toHaveLength(2);
  });
  it('remembers a click made a moment too early', () => {
    const r = new Range('torgai').ready().tick(B.FIRE).tick(0, 6); // 0.11 s after a shot, 0.165 s are needed
    r.tick(B.FIRE).tick(0, 8); expect(r.of('fire')).toHaveLength(2);
    const early = new Range('torgai').ready().tick(B.FIRE).tick(0).tick(B.FIRE).tick(0, 20); expect(early.of('fire')).toHaveLength(1);
  });
});

describe('ammunition', () => {
  it('runs out, then the weapon reloads by itself', () => {
    const r = new Range('qasqyr').ready().wait(3.2, B.FIRE), f = r.of('fire');
    expect(f).toHaveLength(30); expect(f[28]!.last).toBe(false); expect(f[29]!.last).toBe(true); expect(r.gun.mag).toBe(0);
    expect(r.of('reload')[0]).toMatchObject({ empty: true, dur: weapon('qasqyr').time.reloadEmpty });
    r.wait(3.4); expect(r.gun.mag).toBe(30); expect(r.gun.reserve).toBe(60); expect(r.s.phase).toBe('ready');
  });
  it('tops up a started magazine and only takes what is missing', () => {
    const r = new Range('qasqyr').ready().wait(0.95, B.FIRE), shot = r.of('fire').length; r.tick(B.RELOAD).wait(2.6);
    expect(shot).toBeGreaterThan(8); expect(r.of('reload')[0]).toMatchObject({ empty: false, dur: weapon('qasqyr').time.reload });
    expect(r.gun.mag).toBe(30); expect(r.gun.reserve).toBe(90 - shot);
  });
  it('cannot shoot while reloading and does not reload a full magazine', () => {
    const r = new Range('qasqyr').ready().tick(B.RELOAD); expect(r.of('reload')).toHaveLength(0);
    r.tick(B.FIRE).tick(0, 8).tick(B.RELOAD).wait(1, B.FIRE); expect(r.of('fire')).toHaveLength(1);
  });
  it('keeps the old count when broken off early and the new one when the magazine was already in', () => {
    const run = (part: number): Range => { const r = new Range('qasqyr', 'tulki').ready().tick(B.FIRE).tick(0, 8).tick(B.RELOAD); return r.wait(2.45 * part).tick(0, 1, 2); };
    expect(run(SHOOT.reloadIn - 0.1).s.items[0]).toMatchObject({ mag: 29, reserve: 90 });
    expect(run(SHOOT.reloadIn + 0.05).s.items[0]).toMatchObject({ mag: 30, reserve: 89 });
  });
  it('only clicks when nothing is left', () => {
    const r = new Range('torgai').ready(); r.gun.mag = 0; r.gun.reserve = 0; r.tick(B.FIRE).wait(1);
    expect(r.of('dry')).toHaveLength(1); expect(r.of('reload')).toHaveLength(0);
  });
  it('never uses up the reserve in practice', () => {
    const r = new Range('torgai').ready(); r.infinite = true; r.gun.mag = 0; r.gun.reserve = 0; r.wait(3); expect(r.gun.mag).toBe(12); expect(r.gun.reserve).toBe(0);
  });
});

describe('shotgun', () => {
  it('fires all pellets at once and works the pump', () => {
    const r = new Range('ayu').ready().tick(B.FIRE); expect(r.of('fire')[0]!.dirs).toHaveLength(9); expect(r.of('cycle')).toHaveLength(0); r.wait(0.2); expect(r.of('cycle')).toHaveLength(1); expect(r.gun.mag).toBe(7);
  });
  it('loads shell by shell and stops for a shot', () => {
    const r = new Range('ayu').ready(); r.gun.mag = 2; r.tick(B.RELOAD).wait(0.5 + 0.56 * 2 + 0.1); expect(r.gun.mag).toBe(4); expect(r.of('shell').length).toBeGreaterThanOrEqual(2);
    r.tick(B.FIRE).wait(0.4); expect(r.of('fire')).toHaveLength(1); expect(r.gun.mag).toBe(3); expect(r.s.phase).toBe('ready');
  });
  it('ends by itself when it is full', () => {
    const r = new Range('ayu').ready(); r.gun.mag = 6; r.tick(B.RELOAD).wait(0.5 + 0.56 * 2 + 0.62 + 0.1); expect(r.gun.mag).toBe(8); expect(r.of('shellEnd')).toHaveLength(1); expect(r.s.phase).toBe('ready');
  });
});

describe('scope', () => {
  it('steps through its levels and slows the shooter down', () => {
    const r = new Range('naizagai').ready(), w = r.gun.w; expect(speedOf(r.s)).toBe(w.speed);
    r.tick(B.ALT).wait(0.3); expect(r.s.zoom).toBe(1); expect(speedOf(r.s)).toBe(w.speedScoped); r.tick(B.ALT).wait(0.3); expect(r.s.zoom).toBe(2); r.tick(B.ALT).wait(0.3); expect(r.s.zoom).toBe(0);
  });
  it('drops while the bolt is worked and comes back', () => {
    const r = new Range('naizagai').ready().tick(B.ALT).wait(0.3).tick(B.FIRE).tick(0, 6); expect(r.s.zoom).toBe(1); // the hit can still be seen
    r.wait(0.3); expect(r.s.zoom).toBe(0); expect(r.of('cycle')).toHaveLength(1); r.wait(1.2); expect(r.s.zoom).toBe(1);
  });
  it('is not there on a weapon without one, and goes down for a reload', () => {
    expect(new Range('qasqyr').ready().tick(B.ALT).s.zoom).toBe(0);
    const r = new Range('jebe').ready().tick(B.FIRE).wait(1.4).tick(B.ALT).wait(0.3); expect(r.s.zoom).toBe(1); r.tick(B.RELOAD); expect(r.s.zoom).toBe(0);
  });
  it('gives the field of view of its level', () => {
    const r = new Range('naizagai').ready(); expect(zoomFov(r.s, CAM.fovVertical)).toBe(CAM.fovVertical);
    r.tick(B.ALT); expect(zoomFov(r.s, CAM.fovVertical)).toBeCloseTo(2 * Math.atan(Math.tan(20 * Math.PI / 180) * 0.75) * 180 / Math.PI, 6);
  });
});

describe('recoil', () => {
  it('leads the bullets along the pattern of the weapon', () => {
    const r = new Range('qasqyr').ready().wait(1.5, B.FIRE), w = r.gun.w, want: [number, number] = [0, 0];
    r.of('fire').slice(0, 14).forEach((f, i) => { recoilAt(w, i, want); const a = vecToAngles(f.dirs[0]!), room = 1.6; expect(Math.abs(-a.pitch - want[0]), `shot ${i}`).toBeLessThan(room); expect(Math.abs(a.yaw - want[1]), `shot ${i}`).toBeLessThan(room); });
  });
  it('shows a part of it in the camera and lets go after the burst', () => {
    const r = new Range('qasqyr').ready().wait(0.9, B.FIRE), top = r.s.punch[0]; expect(top).toBeGreaterThan(7 * CAM.punchViewShare * 0.7); expect(top).toBeLessThan(9.5 * CAM.punchViewShare);
    r.wait(0.75); expect(Math.abs(r.s.punch[0])).toBeLessThan(0.05); expect(r.s.spray).toBe(0);
  });
  it('starts the pattern anew after a pause, not between shots of a burst', () => {
    const r = new Range('qasqyr').ready().wait(0.35, B.FIRE); expect(r.s.spray).toBeCloseTo(r.of('fire').length, 6);
    r.wait(0.45); r.log.length = 0; r.tick(B.FIRE); expect(Math.abs(vecToAngles(r.of('fire')[0]!.dirs[0]!).pitch)).toBeLessThan(0.5);
  });
  it('comes down between the shots of a bolt-action rifle', () => {
    const r = new Range('naizagai').ready().tick(B.FIRE).tick(0, 8); expect(r.s.punch[0]).toBeGreaterThan(0.5); r.wait(0.6); expect(r.s.punch[0]).toBeLessThan(0.05);
  });
});

describe('blade', () => {
  it('slashes with the trigger, stabs with the second button and strikes a moment later', () => {
    const r = new Range('qanjar').ready().tick(B.FIRE).tick(0, 2); expect(r.of('swing')[0]).toMatchObject({ stab: false }); expect(r.of('strike')).toHaveLength(0);
    r.wait(0.3); expect(r.of('strike')).toHaveLength(1); r.wait(0.3).tick(B.ALT).wait(1.1); expect(r.of('strike')[1]).toMatchObject({ stab: true }); expect(r.of('fire')).toHaveLength(0);
  });
});

describe('looking at the weapon', () => {
  it('can be done when idle and ends with the next action', () => {
    const r = new Range('qasqyr').ready().tick(B.INSPECT); expect(r.of('inspect')).toHaveLength(1); expect(r.s.inspect).toBeGreaterThan(5);
    r.tick(B.FIRE); expect(r.of('fire')).toHaveLength(1); expect(r.s.inspect).toBe(0);
  });
});

describe('grenades', () => {
  const all = ['qasqyr', 'tulki', 'qanjar', 'he', 'flash', 'smoke'] as const, kit = (): Range => new Range(...all).ready();
  /** A kind in the hand, drawn and ready. */
  const with1 = (id: string, r = kit()): Range => { r.tick(0, 1, 100 + weapon(id).n).wait(0.9); expect(r.gun.w.id).toBe(id); expect(r.s.phase).toBe('ready'); r.log.length = 0; return r; }, left = (r: Range, id: string): number => r.s.items.find((i) => i.w.id === id)!.mag;

  it('come in numbers: one or two of a kind', () => { const r = kit(); expect(left(r, 'he')).toBe(1); expect(left(r, 'flash')).toBe(2); expect(left(r, 'smoke')).toBe(1); });
  it('are thrown when the button is let go, after the pin is out', () => {
    const r = with1('he').wait(2, B.FIRE), he = weapon('he'); expect(r.of('fire')).toHaveLength(0); expect(r.of('pin')).toHaveLength(1); expect(r.s.phase).toBe('held'); expect(r.of('throw')).toHaveLength(0); expect(left(r, 'he')).toBe(1);
    r.tick(0, 2); const t = r.of('throw')[0]!; expect(t.power).toBe(1); expect(r.of('toss')).toHaveLength(0); r.wait(he.time.throw! * 0.5); expect(r.of('toss')).toHaveLength(1); expect(r.of('toss')[0]!.power).toBe(1); expect(r.of('toss')[0]!.at - t.at).toBeCloseTo(he.time.throw! * 0.34, 1); expect(left(r, 'he')).toBe(0);
  });
  it('leave the hand soon after a short tap, but never with the pin in', () => { const r = with1('flash'), t = weapon('flash').time; r.tick(B.FIRE, 2).wait(1); const a = r.of('pin')[0]!, b = r.of('throw')[0]!; expect(b.at - a.at).toBeCloseTo(t.pin!, 1); expect(r.of('toss')).toHaveLength(1); });
  it('go far with the first button, near with the second, in between with both', () => {
    const power = (...holds: [number, number][]): number => { const r = with1('smoke'); for (const [b, sec] of holds) r.wait(sec, b); r.wait(0.5); return r.of('toss')[0]!.power; }; expect(power([B.FIRE, 0.6])).toBe(1); expect(power([B.ALT, 0.6])).toBe(0); expect(power([B.FIRE | B.ALT, 0.6])).toBe(0.5);
    // fingers never leave two buttons at the same moment
    expect(power([B.FIRE | B.ALT, 0.6], [B.FIRE, 0.04])).toBeCloseTo(0.5, 0); expect(Math.abs(power([B.FIRE | B.ALT, 0.6], [B.ALT, 0.04]) - 0.5)).toBeLessThan(0.1); expect(power([B.FIRE, 0.6], [B.FIRE | B.ALT, 0.7])).toBe(0.5); expect(power([B.FIRE, 0.6], [B.ALT, 1])).toBe(0);
  });
  it('give the gun back after the throw, and are gone', () => {
    const r = with1('he').tick(B.FIRE, 2).wait(1.6); expect(r.gun.w.id).toBe('qasqyr'); expect(r.of('draw').map((e) => e.w.id)).toEqual(['qasqyr']); r.tick(0, 1, 100 + weapon('he').n).tick(0, 5); expect(r.gun.w.id).toBe('qasqyr'); expect(r.s.items[r.s.previous]!.w.id).toBe('tulki');
    with1('flash', r).tick(B.FIRE, 2).wait(1.6); expect(left(r, 'flash')).toBe(1); with1('flash', r).tick(B.FIRE, 2).wait(1.6); expect(left(r, 'flash')).toBe(0); expect(r.gun.w.id).toBe('qasqyr');
  });
  it('give back whatever was in the hands before', () => { const r = kit().tick(0, 1, 3).wait(1.2); with1('smoke', r).tick(B.FIRE, 2).wait(1.6); expect(r.gun.w.id).toBe('qanjar'); expect(r.s.items[r.s.previous]!.w.grenade).toBeUndefined(); expect(r.s.previous).not.toBe(r.s.active); });
  it('come one kind after the other from the same slot, only those that are left', () => {
    const r = kit(), seen: string[] = []; for (let i = 0; i < 4; i++) { r.tick(0, 1, 4).wait(0.3); seen.push(r.gun.w.id); } expect(seen).toEqual(['he', 'flash', 'smoke', 'he']); r.wait(0.7).tick(B.FIRE, 2).wait(1.6); r.tick(0, 1, 4).wait(0.3); expect(r.gun.w.id).toBe('flash'); r.tick(0, 1, 4).wait(0.3).tick(0, 1, 4); expect(r.gun.w.id).toBe('flash');
    r.s.items.forEach((i) => { if (i.w.grenade) i.mag = 0; }); r.tick(0, 1, 1).wait(1.2).tick(0, 1, 4); expect(r.gun.w.id).toBe('qasqyr');
  });
  it('can be put back while the pin is out', () => { const r = with1('he').wait(0.8, B.FIRE); expect(r.s.phase).toBe('held'); r.tick(B.FIRE, 1, 1); expect(r.gun.w.id).toBe('qasqyr'); r.wait(2); expect(r.of('toss')).toHaveLength(0); expect(left(r, 'he')).toBe(1); });
  it('cannot be kept once the arm is on its way: what was asked for comes right after', () => {
    const r = with1('he').wait(0.6, B.FIRE).tick(0, 3); expect(r.s.phase).toBe('throw'); r.tick(0, 1, 2); expect(r.gun.w.id).toBe('he'); r.wait(0.3); expect(r.of('toss')).toHaveLength(1); expect(r.gun.w.id).toBe('tulki'); expect(r.s.items[r.s.previous]!.w.id).toBe('qasqyr');
    const f = with1('flash').wait(0.6, B.FIRE).tick(0, 3).tick(0, 1, 4).wait(0.3); expect(f.of('toss')).toHaveLength(1); expect(f.gun.w.id).toBe('smoke');
  });
  it('never run out and stay in the hand where there are plenty', () => { const r = kit(); r.plenty = true; with1('smoke', r); for (let i = 0; i < 4; i++) r.tick(B.FIRE, 2).wait(2.2); expect(r.of('toss')).toHaveLength(4); expect(r.gun.w.id).toBe('smoke'); expect(left(r, 'smoke')).toBe(1); });
});

describe('the stun gun', () => {
  const SPARK = codeOf(weapon('jasyn')), armed = (): Range => new Range('qasqyr', 'tulki', 'qanjar', 'jasyn').ready(), ids = (r: Range): string[] => r.s.items.map((i) => i.w.id);
  it('lies behind the blade: the same key goes from one to the other and back', () => {
    const r = armed(), seen: string[] = []; for (let i = 0; i < 4; i++) { r.tick(0, 1, 3).wait(0.2); seen.push(r.gun.w.id); } expect(seen).toEqual(['qanjar', 'jasyn', 'qanjar', 'jasyn']);
    r.tick(0, 1, 1).wait(0.2).tick(0, 1, SPARK); expect(r.gun.w.id).toBe('jasyn'); expect(SPARK).not.toBe(3);
  });
  it('is one of a kind among the numbers of the keys: without it the key of the blade stays with the blade', () => { const r = new Range('qasqyr', 'tulki', 'qanjar').ready().tick(0, 1, 3).wait(0.2).tick(0, 1, 3); expect(r.gun.w.id).toBe('qanjar'); expect(r.of('draw')).toHaveLength(1); });
  it('has one charge and no other: after the shot it is let go, and the hands take what they held before', () => {
    const r = armed(); r.infinite = true; r.tick(0, 1, 2).wait(1.2).tick(0, 1, SPARK).wait(1.2); r.log.length = 0; r.tick(B.FIRE).wait(0.3); expect(r.of('fire')).toHaveLength(1); expect(r.of('fire')[0]!.last).toBe(true); expect(r.gun.w.id).toBe('jasyn');
    r.wait(1.2); expect(r.of('reload')).toHaveLength(0); expect(ids(r)).toEqual(['qasqyr', 'tulki', 'qanjar']); expect(r.gun.w.id).toBe('tulki'); expect(r.of('draw').map((e) => e.w.id)).toEqual(['tulki']); expect(r.s.items[r.s.previous]!.w.id).not.toBe('tulki'); r.wait(0.4).tick(B.FIRE).wait(0.1); expect(r.of('fire').at(-1)!.w.id).toBe('tulki');
  });
  it('goes into its place without leaving the gun out of the hands, whichever comes first', () => {
    const r = new Range('qasqyr', 'tulki', 'qanjar', 'smoke').ready(); expect(insert(r.s, carried(weapon('jasyn')))).toBeNull(); expect(ids(r)).toEqual(['qasqyr', 'tulki', 'qanjar', 'jasyn', 'smoke']); r.tick(); expect(r.gun.w.id).toBe('qasqyr'); expect(r.of('draw')).toHaveLength(0);
  });
  it('is put into the hands of somebody whom another page moves without taking the blade away', () => {
    const r = new Range('qasqyr', 'tulki', 'qanjar').ready(); equip(r.s, 'jasyn'); expect(ids(r).sort()).toEqual(['jasyn', 'qanjar', 'qasqyr', 'tulki']); expect(r.gun.w.id).toBe('jasyn'); equip(r.s, 'qanjar'); expect(r.gun.w.id).toBe('qanjar'); expect(r.s.items).toHaveLength(4); equip(r.s, 'smoke'); expect(r.s.items).toHaveLength(5);
  });
});

describe('the new shotguns', () => {
  it('work the pump after every shot but the last of a magazine, and load it all at once', () => {
    const r = new Range('qaban').ready(); for (let i = 0; i < 5; i++) r.tick(B.FIRE).wait(0.9); expect(r.of('fire')).toHaveLength(5); expect(r.of('cycle')).toHaveLength(4); expect(r.of('reload')[0]).toMatchObject({ empty: true }); r.wait(2.5); expect(r.gun).toMatchObject({ mag: 5, reserve: 27 }); expect(r.of('shell')).toHaveLength(0);
  });
  it('or have none: the quick one fires as long as the trigger is held and takes its shells one by one', () => {
    const r = new Range('qodas').ready().wait(2.3, B.FIRE), f = r.of('fire'); expect(f).toHaveLength(7); expect(f[0]!.dirs).toHaveLength(6); expect(r.of('cycle')).toHaveLength(0); expect((f.at(-1)!.at - f[0]!.at) / 6).toBeCloseTo(0.35, 1); r.wait(2); expect(r.of('shell').length).toBeGreaterThanOrEqual(2);
  });
});
