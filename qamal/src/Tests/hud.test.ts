import { describe, expect, it } from 'vitest';
import { newFighter, type Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import type { Rules } from '../Game/match.ts';
import { v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { beltOf, bricksOf, gapOf, onRadar, Rate, roundsOf, share } from '../UI/hudMath.ts';
import { aimedAt, endOf, onScreen, rowsOf, scoreOf, wonBy, woundAt, type Standing } from '../UI/matchMath.ts';
import { nameFor, setLanguage } from '../UI/text.ts';
import { newArms } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { box, floor } from './helpers.ts';

describe('numbers of the display', () => {
  it('opens the crosshair exactly as far as shots may stray', () => { expect(gapOf(0, 73.74, 720)).toBe(0); expect(gapOf(73.74 / 2, 73.74, 720)).toBeCloseTo(360, 6); expect(gapOf(1, 20, 720)).toBeGreaterThan(gapOf(1, 73.74, 720)); });
  it('shows health as ten bricks; the last one stays until the end', () => { expect(bricksOf(100)).toBe(10); expect(bricksOf(91)).toBe(10); expect(bricksOf(90)).toBe(9); expect(bricksOf(1)).toBe(1); expect(bricksOf(0.2)).toBe(1); expect(bricksOf(0)).toBe(0); });
  it('lays the magazine in courses that fit', () => { expect(roundsOf(30)).toEqual({ perRow: 30, rows: 1 }); expect(roundsOf(5)).toEqual({ perRow: 5, rows: 1 }); const b = roundsOf(100); expect(b.rows).toBeGreaterThan(1); expect(b.perRow * b.rows).toBeGreaterThanOrEqual(100); expect(b.perRow).toBeLessThanOrEqual(40); });
  it('finds a place on the picture of the map', () => { const r = { x0: -1824, y0: 1608, scale: 7.0625, size: 512 }; expect(onRadar(r, -1824, 1608)).toEqual([0, 0]); const [x, y] = onRadar(r, -1824 + 706.25, 1608 - 353.125); expect(x).toBeCloseTo(100, 6); expect(y).toBeCloseTo(50, 6); });
  it('lists what can be taken in hand: grenades in words, with their number, as long as one is left', () => {
    setLanguage('kk'); const a = newArms(kitOf('qasqyr', 'tulki').map((id) => weapon(id))), list = (): string[] => beltOf(a.items, a.items[a.active]!).map((l) => `${l.key} ${l.name}${l.many > 1 ? ` ×${l.many}` : ''}${l.now ? ' *' : ''}`);
    expect(list()).toEqual(['1 QASQYR-762 *', '2 TULKI', '3 QANJAR', '4 Дүмпу', '4 Жарқыл ×2', '4 Тұман']); a.items[3]!.mag = 0; a.items[4]!.mag = 1; a.active = 4; expect(list()).toEqual(['1 QASQYR-762', '2 TULKI', '3 QANJAR', '4 Жарқыл *', '4 Тұман']); setLanguage('en'); expect(nameFor(weapon('he'))).not.toBe('Дүмпу'); expect(nameFor(weapon('qasqyr'))).toBe('QASQYR-762'); setLanguage('kk');
  });
  it('counts pictures per second over half a second, so that the number can be read', () => {
    const r = new Rate(), told: number[] = []; const run = (n: number, dt: number): void => { for (let i = 0; i < n; i++) { const v = r.push(dt); if (v !== null) told.push(v); } };
    run(90, 1 / 60); expect(told.length).toBeGreaterThanOrEqual(2); expect(told.length).toBeLessThanOrEqual(3); for (const v of told) expect(v).toBe(60); told.length = 0; run(60, 1 / 30); for (const v of told.slice(1)) expect(v).toBe(30);
    told.length = 0; for (let i = 0; i < 60; i++) run(1, i % 2 ? 1 / 60 : 1 / 30); expect(Math.abs(told.at(-1)! - 40)).toBeLessThanOrEqual(1);
  });
  it('counts accuracy without dividing by nothing', () => { expect(share(0, 0)).toBeNull(); expect(share(3, 4)).toBe(75); expect(share(1, 3)).toBe(33); });
});

describe('the display of a match', () => {
  const who = (id: number, name: string, team: number, kills: number, deaths = 0): Fighter => Object.assign(newFighter({ id, name, team, look: 'att', kind: id === 1 ? 'me' : 'bot' }, ['qasqyr']), { kills, deaths, life: 1 });
  const match = (mode: Rules['mode'], all: Fighter[], winner: Fighter | number | null = null): Standing => ({ me: all[0]!, all, table: [...all].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), rules: { mode, bots: 3, level: 1, goal: 20 }, sides: [1, 2].map((t) => all.filter((f) => f.team === t).reduce((n, f) => n + f.kills, 0)) as [number, number], winner });
  it('compares the player with the best of the others', () => {
    expect(scoreOf(match('free', [who(1, '', 0, 4), who(2, 'Алтай', 0, 7), who(3, 'Барыс', 0, 5)]))).toEqual({ mine: 4, theirs: 7, rival: 'Алтай', goal: 20 }); expect(scoreOf(match('free', [who(1, '', 0, 9), who(2, 'Алтай', 0, 7)]))).toEqual({ mine: 9, theirs: 7, rival: 'Алтай', goal: 20 });
    expect(scoreOf(match('teams', [who(1, '', 1, 2), who(2, 'Алтай', 1, 7), who(3, 'Барыс', 2, 5)]))).toEqual({ mine: 9, theirs: 5, rival: null, goal: 20 }); expect(scoreOf(match('teams', [who(1, '', 2, 2), who(2, 'Алтай', 1, 7), who(3, 'Барыс', 2, 5)]))).toEqual({ mine: 7, theirs: 7, rival: null, goal: 20 }); expect(scoreOf(match('free', [who(1, '', 0, 0)])).rival).toBeNull();
  });
  it('lists everybody, best first, the own side first when there are two', () => {
    const f = rowsOf(match('free', [who(1, '', 0, 4, 1), who(2, 'Алтай', 0, 7)])); expect(f).toHaveLength(1); expect(f[0]!.map((r) => [r.name, r.kills, r.deaths, r.me])).toEqual([['Алтай', 7, 0, false], ['', 4, 1, true]]);
    const t = rowsOf(match('teams', [who(1, '', 2, 0), who(2, 'Алтай', 1, 7), who(3, 'Барыс', 2, 5)])); expect(t.map((l) => l.map((r) => r.name))).toEqual([['Барыс', ''], ['Алтай']]);
  });
  it('tells what brought the player down: somebody, a grenade of their own, or the height', () => { const me = who(1, '', 1, 0), a = who(2, 'Алтай', 2, 0); expect(endOf({ f: a, w: weapon('he') }, me)).toBe('downedBy'); expect(endOf({ f: me, w: weapon('he') }, me)).toBe('ownNade'); expect(endOf({ f: null, w: null }, me)).toBe('fellFar'); });
  it('knows who has won', () => { const me = who(1, '', 1, 9), a = who(2, 'Алтай', 2, 7); expect(wonBy(match('free', [me, a], me))).toEqual({ mine: true, name: null }); expect(wonBy(match('free', [me, a], a))).toEqual({ mine: false, name: 'Алтай' }); expect(wonBy(match('teams', [me, a], 1))).toEqual({ mine: true, name: null }); expect(wonBy(match('teams', [me, a], 2))).toEqual({ mine: false, name: null }); });
  it('points to where a wound came from: 0 ahead, 90 to the right', () => { const p = v3(0, 0, 0); expect(woundAt(90, p, v3(0, 500, 0))).toBeCloseTo(0, 6); expect(woundAt(90, p, v3(500, 0, 0))).toBeCloseTo(90, 6); expect(woundAt(90, p, v3(-500, 0, 0))).toBeCloseTo(-90, 6); expect(Math.abs(woundAt(0, p, v3(-9, 0, 0)))).toBeCloseTo(180, 6); });
  it('finds where a place is on the screen, and that it is behind', () => {
    const cam = { x: 0, y: 0, z: 64, yaw: 0, pitch: 0, roll: 0, fov: 90, viewFov: 54 }; const m = onScreen(cam, 2, v3(100, 0, 64))!; expect(m.x).toBeCloseTo(0.5, 6); expect(m.y).toBeCloseTo(0.5, 6); expect(m.d).toBeCloseTo(100, 6);
    const r = onScreen(cam, 2, v3(100, -100, 114))!; expect(r.x).toBeCloseTo(0.75, 6); expect(r.y).toBeCloseTo(0.25, 6); expect(onScreen(cam, 2, v3(-100, 0, 64))).toBeNull(); const down = onScreen({ ...cam, pitch: 45 }, 1, v3(100, 0, -36))!; expect(down.x).toBeCloseTo(0.5, 6); expect(down.y).toBeCloseTo(0.5, 6);
  });
  it('names whoever is in the crosshair, but not through a wall', () => {
    const f = who(2, 'Алтай', 2, 0), eye = v3(0, 0, 64); f.player.pos = v3(300, 0, 0.05); f.player.onGround = true; expect(aimedAt(new CollisionWorld([floor()]), eye, 0, 3, [f])).toBe(f); expect(aimedAt(new CollisionWorld([floor()]), eye, 20, 3, [f])).toBeNull(); expect(aimedAt(new CollisionWorld([floor(), box(100, -99, 0, 120, 99, 200)]), eye, 0, 3, [f])).toBeNull(); f.dead = 2; expect(aimedAt(new CollisionWorld([floor()]), eye, 0, 3, [f])).toBeNull();
  });
});
