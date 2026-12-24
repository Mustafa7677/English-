import { describe, expect, it } from 'vitest';
import { cuesOf } from '../Audio/cues.ts';
import { HEAR, MOVE, SHOOT } from '../Config/index.ts';
import { reachOf } from '../Game/hearing.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { GameEvent } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { surfaceId } from '../Physics/surfaces.ts';
import { len2D, v3 } from '../Physics/vec.ts';
import { inHand, speedOf } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Room } from './hall.ts';
import { Pilot } from './pilot.ts';

const STONE = surfaceId('stone'), step = (loud: boolean): GameEvent => ({ type: 'footstep', surface: STONE, loud, left: true }), land = (speed: number): GameEvent => ({ type: 'land', speed, surface: STONE });

describe('how far somebody is heard', () => {
  it('is written down once: running 1000, a landing 1100, a hard fall 1300, loading 550', () => {
    expect(reachOf(step(true))).toBe(1000); expect(reachOf(land(300))).toBe(1100); expect(reachOf(land(MOVE.fallSafeSpeed + 20))).toBe(1300); expect(reachOf({ type: 'reload', w: weapon('qasqyr'), empty: true, dur: 2 } as GameEvent)).toBe(550); expect(reachOf({ type: 'dry', w: weapon('qasqyr') })).toBe(550); expect(reachOf({ type: 'fire', w: weapon('qasqyr'), dirs: [], tracer: false } as unknown as GameEvent)).toBe(HEAR.shot);
    expect(reachOf({ type: 'spawn' }), 'nobody else hears it').toBe(0); expect(reachOf({ type: 'hurt', amount: 9 })).toBe(0); expect(reachOf(step(false)), 'through water').toBeLessThan(400);
  });
  it('is the same for the ears of the player', () => {
    const p = new Pilot({ bots: 1 }), f = p.m.people[0]!, hears = (d: number, e: GameEvent): boolean => { f.player.pos = v3(d, 0, 0); return cuesOf({ type: 'person', who: f, e }, v3(0, 0, 0)).length > 0; };
    for (const e of [step(true), land(300), land(MOVE.fallSafeSpeed + 20), { type: 'dry', w: weapon('qasqyr') } as GameEvent]) { const r = reachOf(e); expect(hears(r - 20, e), `${e.type} ${r}`).toBe(true); expect(hears(r + 20, e), `${e.type} ${r}`).toBe(false); }
  });
  it('tells bots what somebody does, and nothing of whoever walks slowly or ducks', () => {
    const p = new Pilot({ bots: 9 }).go(), { me } = p.m, foe = p.side(3 - me.team)[0]!, heard: number[] = [], b = p.m.brains.get(foe)!, hear = b.hear.bind(b); b.hear = (o, r) => { if (o === me) heard.push(r); hear(o, r); }; const during = (sec: number, keys: number): number[] => { heard.length = 0; p.wait(sec, keys); return [...new Set(heard)].sort((x, y) => x - y); };
    p.put(me, v3(-350, -1640, 0)); p.wait(0.5); expect(during(0.8, B.FWD)).toEqual([HEAR.run]); p.put(me, v3(-350, -1640, 0)); expect(during(0.8, B.FWD | B.WALK)).toEqual([]); p.put(me, v3(-350, -1640, 0)); p.wait(0.5, B.DUCK); expect(during(0.8, B.FWD | B.DUCK)).toEqual([]);
    p.put(me, v3(-350, -1640, 0)); p.wait(0.5); heard.length = 0; p.tick(B.JUMP).wait(1.2); expect(heard).toContain(HEAR.land); inHand(me.arms).mag = 1; heard.length = 0; p.tick(B.RELOAD).wait(0.3); expect(heard).toEqual([HEAR.load]);
  });
  it('reaches bots on another page too', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', { mode: 'teams', bots: 2 }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.4); b.m.enter(); r.wait(0.6); const who = a.who('Болат'), heard: number[] = []; for (const [f, x] of a.m.brains) if (f.team !== who.team) { const hear = x.hear.bind(x); x.hear = (o, n) => { if (o === who) heard.push(n); hear(o, n); }; }
    b.put(-350, -1640, 0); r.wait(0.6); heard.length = 0; b.keys = B.FWD; r.wait(0.8); b.keys = 0; r.wait(0.4); expect(heard).toContain(HEAR.run); heard.length = 0; b.keys = B.JUMP; r.tick(4); b.keys = 0; r.wait(1.2); expect(heard).toContain(HEAR.land);
  });
});

describe('a bullet slows down', () => {
  const runs = (): { p: Pilot; speed: (f: Fighter) => number; hit: (w: string) => void } => { const p = new Pilot({ bots: 9 }).go(), { me } = p.m, foe = p.side(3 - me.team)[0]!; p.put(me, v3(-350, -1640, 0)); me.safe = 0; p.wait(0.7, B.FWD); return { p, speed: (f) => len2D(f.player.vel) / speedOf(f.arms), hit: (w) => { p.m.hurt(me, 5, foe, 'chest', weapon(w), v3(0, 1, 0)); } }; };
  it('whom it hits, to a quarter of their speed, and lets them go again within 1.8 seconds', () => {
    expect([SHOOT.slowTo, SHOOT.slowFor]).toEqual([0.25, 1.8]); const { p, speed, hit } = runs(), { me } = p.m; expect(speed(me)).toBeGreaterThan(0.95); hit('qasqyr'); p.wait(0.3, B.FWD); expect(speed(me)).toBeLessThan(0.5); p.wait(0.5, B.FWD); const mid = speed(me); expect(mid).toBeLessThan(0.7); expect(mid).toBeGreaterThan(0.4); p.put(me, v3(-350, -1640, 0)); p.wait(1.1, B.FWD); expect(speed(me)).toBeGreaterThan(0.95);
  });
  it('again with every hit, but no deeper', () => { const { p, speed, hit } = runs(), { me } = p.m; for (let i = 0; i < 5; i++) { hit('qasqyr'); expect(me.slow).toBe(SHOOT.slowTo); p.wait(0.2, B.FWD); } expect(speed(me)).toBeGreaterThan(0.1); expect(speed(me)).toBeLessThan(0.45); });
  it('and nothing else does: no blade, no grenade, no fall', () => { for (const w of ['qanjar', 'he', 'molotov']) { const { p, speed, hit } = runs(); hit(w); p.wait(0.3, B.FWD); expect(speed(p.m.me), w).toBeGreaterThan(0.95); } const { p, speed } = runs(); p.m.hurt(p.m.me, 5, null, 'leg', null, v3(0, 0, -1)); p.wait(0.3, B.FWD); expect(speed(p.m.me)).toBeGreaterThan(0.95); });
  it('is over with the next life', () => { const { p, hit } = runs(), { me } = p.m; hit('qasqyr'); expect(me.slow).toBeLessThan(1); p.m.renew(); expect(me.slow).toBe(1); });
});
