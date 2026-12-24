import { describe, expect, it } from 'vitest';
import { STARTERS } from '../Audio/bank.ts';
import { cuesOf } from '../Audio/cues.ts';
import { BOMB, DT, HEAR } from '../Config/index.ts';
import type { AirEvent } from '../Game/airborne.ts';
import { Arena, equip } from '../Game/arena.ts';
import { newFighter } from '../Game/fighter.ts';
import { voiceOf } from '../Game/lure.ts';
import { Practice, type GameEvent } from '../Game/practice.ts';
import { loadMap } from '../Maps/registry.ts';
import type { MapData } from '../Maps/types.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { carried, insert } from '../Weapons/arms.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { launchOf } from '../Weapons/lob.ts';
import { Room, type Page } from './hall.ts';
import { floor } from './helpers.ts';
import { Pilot } from './pilot.ts';

const DECOY = weapon('decoy'), { duration } = DECOY.grenade!; type Of<T extends AirEvent['type']> = Extract<AirEvent, { type: T }> & { t: number };
/** An empty plain on which one decoy is thrown. */
class Plain {
  readonly a = new Arena({ brushes: [floor()], glass: [], bounds: { x0: -4000, y0: -4000, z0: -200, x1: 4000, y1: 4000, z1: 2000 } } as unknown as MapData); log: (AirEvent & { t: number })[] = []; t = 0;
  constructor(gun: WeaponDef | null, late = 0, x = 0) { this.a.air.toss(DECOY, launchOf(this.a.world, v3(x, 0, 64), 0, 10, 0.6, v3()), null, this.hear, late, gun); this.t = late; }
  readonly hear = (e: AirEvent): void => { this.log.push({ ...e, t: this.t }); };
  wait(sec: number): this { for (let i = 0; i < Math.round(sec / DT); i++) { this.t += DT; this.a.air.tick(this.hear); } return this; }
  of<T extends AirEvent['type']>(t: T): Of<T>[] { return this.log.filter((e) => e.type === t) as never; }
  /** Seconds between one shot and the next. */
  get gaps(): number[] { const l = this.of('lure').map((e) => e.t); return l.slice(1).map((t, i) => t - l[i]!); }
}

describe('a decoy', () => {
  it('lies where it fell and sounds like a gun in short bursts, as long as its kind says, and then goes to pieces', () => {
    const p = new Plain(weapon('qasqyr')).wait(4), shots = p.of('lure'); expect(p.a.air.shells).toHaveLength(1); const s = p.a.air.shells[0]!; expect(s.body.still).toBe(true); expect(p.of('burst')).toHaveLength(0); expect(shots.length).toBeGreaterThan(3); for (const e of shots) { expect(e.gun.id).toBe('qasqyr'); expect(e.w.id).toBe('decoy'); expect(dist(e.p, s.body.pos)).toBeLessThan(1); }
    p.wait(duration + 1); const all = p.of('lure'), end = p.of('burst'); expect(all.length).toBeGreaterThan(20); expect(all.length).toBeLessThan(90); expect(end).toHaveLength(1); expect(end[0]!.t - all[0]!.t).toBeGreaterThan(duration - 1.2); expect(end[0]!.t - all[0]!.t).toBeLessThan(duration + 0.1); expect(dist(end[0]!.p, s.body.pos)).toBeLessThan(1);
    expect(p.a.air.shells).toHaveLength(0); expect(p.a.air.clouds, 'no smoke').toHaveLength(0); const n = p.log.length; p.wait(3); expect(p.log).toHaveLength(n);
  });
  it('fires as the gun would: a rifle quickly, a pistol one by one, and nothing faster than it can', () => {
    for (const id of ['qasqyr', 'ara', 'nar', 'tulki', 'aibalta', 'naizagai', 'ayu', 'dauyl', 'jasyn']) { const w = weapon(id), { gaps } = new Plain(w).wait(duration + 3), least = Math.min(...gaps), most = Math.max(...gaps); expect(gaps.length, id).toBeGreaterThan(4); expect(least, id).toBeGreaterThan(w.interval - 2 * DT); if (w.auto) expect(least, id).toBeLessThan(w.interval + 2 * DT); else expect(least, id).toBeGreaterThan(0.18); expect(most, `${id}: takes a breath`).toBeGreaterThan(Math.max(0.65, w.interval)); expect(most, `${id}: does not fall silent`).toBeLessThan(Math.max(2.6, w.interval * 1.7)); }
  });
  it('does not always sound the same', () => { const [a, b] = [0, 300].map((x) => new Plain(weapon('qasqyr'), 0, x).wait(8).gaps.map((g) => g.toFixed(2)).join()); expect(a).not.toBe(b); });
  it('sounds the same on a page that hears of it later, and what is over is over', () => {
    const a = new Plain(weapon('susar')).wait(12), b = new Plain(weapon('susar'), 5).wait(7), of = (p: Plain): string[] => p.of('lure').filter((e) => e.t > 5.05).map((e) => e.t.toFixed(2)); expect(of(a).length).toBeGreaterThan(4); expect(of(b)).toEqual(of(a)); expect(b.of('lure').every((e) => e.t > 5)).toBe(true); const c = new Plain(weapon('susar'), 60); expect(c.a.air.shells).toHaveLength(0); expect(c.log).toHaveLength(0);
  });
  it('has the voice of the best gun of whoever throws it', () => { const l = (...ids: string[]): string => voiceOf(ids.map((id) => carried(weapon(id)))).id; expect(l('tulki', 'qanjar', 'jebe', 'decoy')).toBe('jebe'); expect(l('susar', 'qanjar', 'jasyn', 'decoy')).toBe('susar'); expect(isGunLike(l('qanjar', 'decoy'))).toBe(true); });
});
const isGunLike = (id: string): boolean => weapon(id).slot <= 2;

describe('a decoy in a match', () => {
  const place = (): { p: Pilot; bot: ReturnType<Pilot['side']>[number]; at: V3; toss(gun?: string): void } => { const p = new Pilot({ bots: 1, goal: 13 }).go(), bot = p.m.people[0]!, at = v3(-350, -1500, 3); p.put(bot, v3(-350, -1300, 0)).put(p.m.me, v3(-350, -1900, 0)); return { p, bot, at, toss: (gun) => { const { m } = p; if (gun) equip(m.arms, gun); equip(m.arms, 'decoy'); (m as unknown as { toss(f: unknown, w: WeaponDef, l: { pos: V3; vel: V3 }): void }).toss(m.me, DECOY, { pos: at, vel: v3() }); } }; };
  it('has the voice of the gun that is on the shoulder', () => { const { p, toss } = place(); toss('sunqar'); p.wait(3); const l = p.of('lure'); expect(l.length).toBeGreaterThan(2); expect(new Set(l.map((e) => e.gun.id))).toEqual(new Set(['sunqar'])); expect(l[0]!.by).toBe(p.m.me); });
  it('leads bots astray: they go and look for the one who has thrown it', () => {
    const { p, bot, at, toss } = place(), b = p.m.brains.get(bot)!; bot.yaw = 90; toss(); p.wait(2); expect(b.clue).not.toBeNull(); expect(b.clue!.who).toBe(p.m.me); expect(dist(b.clue!.p, at)).toBeLessThan(80); expect(b.clue!.sure).toBe(false);
  });
  it('but not whoever sees it lying there, and nobody of the own side', () => {
    const { p, bot, toss } = place(), b = p.m.brains.get(bot)!; bot.yaw = -90; bot.pitch = 15; toss(); p.wait(3); expect(p.of('lure').length).toBeGreaterThan(1); expect(b.clue).toBeNull(); bot.yaw = 90; p.wait(3); expect(b.clue, 'nor when it looks away again').toBeNull(); const q = place(); q.bot.team = q.p.m.me.team; q.bot.yaw = 90; q.toss(); q.p.wait(3); expect(q.p.m.brains.get(q.bot)!.clue).toBeNull();
  });
  it('hurts a little at the end, and breaks nothing', () => { const { p, bot, at, toss } = place(); let broken = 0; p.m.arena.onGlass = () => broken++; p.put(bot, v3(at.x + 20, at.y, 0)); toss(); p.wait(duration - 1); expect(bot.hp).toBe(100); p.wait(2.5); expect(bot.hp).toBeLessThan(100); expect(bot.hp).toBeGreaterThanOrEqual(95); expect(broken).toBe(0); });
  it('is there to be tried out on the range', () => { const g = new Practice(loadMap('sarai'), ['qasqyr', 'tulki', 'qanjar', 'he', 'flash', 'smoke']); expect(g.arms.items.map((i) => i.w.id)).toContain('decoy'); const log: GameEvent[] = []; g.emit = (e) => log.push(e); equip(g.arms, 'decoy'); (g as unknown as { onArms(e: unknown): void }).onArms({ type: 'toss', w: DECOY, power: 0.4 }); for (let i = 0; i < 5 / DT; i++) g.tick({ buttons: 0, pressed: 0, yaw: 90, pitch: 0, select: null }); const l = log.filter((e) => e.type === 'lure'); expect(l.length).toBeGreaterThan(3); expect(l.every((e) => e.type === 'lure' && e.gun.id === 'qasqyr')).toBe(true); });
});

describe('the sound of a decoy', () => {
  const f = newFighter({ id: 7, name: 'B', team: 2, look: 'def', kind: 'bot' }, ['qasqyr']), at = v3(900, 0, 2), ear = v3(0, 0, 64);
  it('is that of a gun that is fired there, as loud as the real one', () => { f.player.pos = { ...at }; const w = weapon('qasqyr'), real = cuesOf({ type: 'person', who: f, e: { type: 'shot', w, flights: [{ from: at, dir: v3(1, 0, 0), end: v3(2000, 0, 0), impacts: [] }], tracer: false } }, ear), l = cuesOf({ type: 'lure', w: DECOY, gun: w, p: at, n: 1, by: f }, ear); expect(l).toHaveLength(1); expect(l[0]!.key).toBe('shot:qasqyr'); for (const k of ['key', 'gain', 'near', 'send'] as const) expect(l[0]![k], k).toBe(real[0]![k]); expect(l[0]!.at).toEqual(at); expect(l[0]!.delay).toBeCloseTo(real[0]!.delay!, 2); expect(HEAR.shot).toBeGreaterThan(1000); });
  it('ends with a crack, not with the boom of a grenade', () => { const of = (id: string): number => cuesOf({ type: 'burst', w: weapon(id), p: at, by: f }, ear)[0]!.gain; expect(of('decoy')).toBeLessThan(of('he') * 0.6); expect(cuesOf({ type: 'burst', w: DECOY, p: at, by: f }, ear)[0]!.key).toBe('blast:decoy'); expect(STARTERS(['decoy'])).toContain('blast:decoy'); });
});

describe('a decoy in a room', () => {
  it('has the same voice on the page of a friend', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', { mode: 'bomb', bots: 0, goal: 4 }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(BOMB.ready + 0.9); insert(a.m.me.arms, carried(weapon('sunqar')), true); r.wait(0.6); a.log = []; b.log = [];
    (a.m as unknown as { toss(f: unknown, w: WeaponDef, l: { pos: V3; vel: V3 }): void }).toss(a.m.me, DECOY, { pos: v3(-350, -1500, 3), vel: v3() }); r.wait(6); const of = (p: Page): Extract<GameEvent, { type: 'lure' }>[] => p.log.filter((e): e is Extract<GameEvent, { type: 'lure' }> => e.type === 'lure');
    expect(of(a).length).toBeGreaterThan(8); expect(Math.abs(of(b).length - of(a).length)).toBeLessThanOrEqual(1); expect(new Set(of(b).map((e) => e.gun.id))).toEqual(new Set(['sunqar'])); expect(of(b)[0]!.by).toBe(b.who('Алия')); expect(dist(of(b)[0]!.p, of(a)[0]!.p)).toBeLessThan(1);
  });
});
