import { describe, expect, it } from 'vitest';
import { newFighter, strayOf, type Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import type { Rules } from '../Game/match.ts';
import { ATTACK } from '../Game/siege.ts';
import { v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { atRim, beltOf, cornersOf, firstWord, gapOf, headingOf, onRadar, paidOf, Rate, share, signed, Till } from '../UI/hudMath.ts';
import { aimedAt, endOf, foremost, onScreen, rowsOf, scoreOf, wonBy, woundAt, type Standing } from '../UI/matchMath.ts';
import { nameFor, setLanguage, times } from '../UI/text.ts';
import { codeOf, newArms } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { box, floor } from './helpers.ts';
import { Pilot } from './pilot.ts';

describe('numbers of the display', () => {
  it('opens the crosshair exactly as far as shots may stray', () => { expect(gapOf(0, 73.74, 720)).toBe(0); expect(gapOf(73.74 / 2, 73.74, 720)).toBeCloseTo(360, 6); expect(gapOf(1, 20, 720)).toBeGreaterThan(gapOf(1, 73.74, 720)); });
  it('finds a place on the picture of the map', () => { const r = { x0: -1824, y0: 1608, scale: 7.0625, size: 512 }; expect(onRadar(r, -1824, 1608)).toEqual([0, 0]); const [x, y] = onRadar(r, -1824 + 706.25, 1608 - 353.125); expect(x).toBeCloseTo(100, 6); expect(y).toBeCloseTo(50, 6); });
  it('tells how to play once in a visit, not at every match, because it stands where a question would stand', () => {
    const bomb = { siege: {}, issued: false }, free = { siege: null, issued: false }, race = { siege: null, issued: true }, known = new Set<string>(); expect(firstWord(false, bomb, known)).toBe('siegeHint'); expect(firstWord(false, bomb, known)).toBeNull(); expect(firstWord(false, free, known), 'other keys in another mode').toBe('matchHint'); expect(firstWord(false, race, known)).toBe('issuedHint'); expect(firstWord(false, null, known)).toBe('rackHint'); for (const m of [bomb, free, race, null]) expect(firstWord(false, m, known)).toBeNull();
    const touch = new Set<string>(); expect(firstWord(true, bomb, touch)).toBe('touchHelp'); for (const m of [bomb, free, race, null]) expect(firstWord(true, m, touch), 'fingers do the same everywhere').toBeNull();
  });
  it('lists what can be taken in hand: grenades in words, with their number, as long as one is left', () => {
    setLanguage('kk'); const a = newArms(kitOf('qasqyr', 'tulki').map((id) => weapon(id))), list = (): string[] => beltOf(a.items, a.items[a.active]!).map((l) => `${l.key} ${l.name}${l.many > 1 ? ` ×${l.many}` : ''}${l.now ? ' *' : ''}`);
    expect(list()).toEqual(['1 QASQYR-762 *', '2 TULKI', '3 QANJAR', '4 Дүмпу', '4 Жарқыл ×2', '4 Тұман']); a.items[3]!.mag = 0; a.items[4]!.mag = 1; a.active = 4; expect(list()).toEqual(['1 QASQYR-762', '2 TULKI', '3 QANJAR', '4 Жарқыл *', '4 Тұман']); setLanguage('en'); expect(nameFor(weapon('he'))).not.toBe('Дүмпу'); expect(nameFor(weapon('qasqyr'))).toBe('QASQYR-762'); setLanguage('kk');
  });
  it('says of everything in the belt what it is and how to ask for it, so that a finger can take it', () => {
    const a = newArms(kitOf('qasqyr', 'tulki').map((id) => weapon(id))), l = beltOf(a.items, a.items[0]!); expect(l.map((x) => x.id)).toEqual(['qasqyr', 'tulki', 'qanjar', 'he', 'flash', 'smoke']); expect(l.map((x) => x.code)).toEqual(a.items.map((i) => codeOf(i.w)));
  });
  it('marks what a friend has in hand, whose own page tells what they carry', () => { const a = newArms(kitOf('qasqyr', 'tulki').map((id) => weapon(id))), told = a.items.map((i) => ({ ...i })); expect(beltOf(told, a.items[1]!).filter((l) => l.now).map((l) => l.id)).toEqual(['tulki']); });
  it('has health and rounds of the player in the corners, or of whoever they watch', () => {
    const p = new Pilot({ bots: 9 }).go(), { me } = p.m, f = p.side(ATTACK)[1]!, own = cornersOf(p.m, null); expect(own).toEqual({ hp: 100, w: weapon('tulki'), mag: me.arms.items[0]!.mag, reserve: me.arms.items[0]!.reserve, cone: p.m.cone, up: true });
    Object.assign(f, { hp: 55.1 }); f.arms.items[0]!.mag = 3; me.dead = Infinity; me.hp = 0; expect(cornersOf(p.m, null)).toMatchObject({ hp: 0, up: false }); expect(cornersOf(p.m, f)).toEqual({ hp: 56, w: weapon('tulki'), mag: 3, reserve: f.arms.items[0]!.reserve, cone: strayOf(f), up: true });
    f.kind = 'far'; f.rounds = [7, 21]; expect(cornersOf(p.m, f), 'as the page of a friend says').toMatchObject({ mag: 7, reserve: 21 }); f.dead = 1; expect(cornersOf(p.m, f).up).toBe(false);
  });
  it('says how often something has happened', () => { const all = (l: 'kk' | 'ru' | 'en'): string[] => { setLanguage(l); return [1, 2, 5, 11, 12, 21, 22].map(times); }; expect(all('ru')).toEqual(['1 раз', '2 раза', '5 раз', '11 раз', '12 раз', '21 раз', '22 раза']); expect(all('en').slice(0, 2)).toEqual(['1 hit', '2 hits']); expect(all('kk').slice(0, 2)).toEqual(['1 рет', '2 рет']); });
  it('turns the small map with the view, or leaves north at the top and turns the player instead', () => {
    // somebody looks east: with the map turned their way is up; with north at the top their arrow points to the right
    expect(headingOf(0, true)).toEqual({ map: -90, own: 0 }); expect(headingOf(0, false)).toEqual({ map: 0, own: 90 }); expect(headingOf(90, true)).toEqual({ map: 0, own: 0 }); expect(headingOf(90, false)).toEqual({ map: 0, own: 0 }); expect(headingOf(180, false).own, 'west').toBe(-90);
    for (const yaw of [-170, -20, 45, 133]) { const a = headingOf(yaw, true), b = headingOf(yaw, false); expect(a.own - a.map, 'on the map itself both point the same way').toBeCloseTo(b.own - b.map, 9); }
  });
  it('keeps what is far away on the rim of the round map, in the same direction', () => { expect(atRim(3, 4, 10)).toEqual([3, 4]); const [x, y] = atRim(30, 40, 10); expect(x).toBeCloseTo(6, 6); expect(y).toBeCloseTo(8, 6); const [u, v] = atRim(9, 9, 10); expect(Math.hypot(u, v), 'the corners of a square do not exist').toBeCloseTo(10, 6); });
  it('shows for a while what has been paid and earned, and not what somebody begins with', () => {
    const t = new Till(); expect(t.push(800, 0)).toEqual([]); expect(t.push(150, 1)).toEqual([-650]); expect(t.push(150, 2)).toEqual([-650]); expect(t.push(450, 3)).toEqual([-650, 300]); expect(t.push(450, 1 + Till.SHOWN + 0.1)).toEqual([300]); expect(t.push(450, 30)).toEqual([]);
    expect(t.push(200, 40)).toEqual([-250]); expect(t.push(100, 40.3), 'several things bought in one go are one sum').toEqual([-350]); expect(t.push(400, 40.5)).toEqual([-350, 300]); t.reset(); expect(t.push(16000, 41)).toEqual([]);
  });
  it('writes down what money was for, and whether it came or went', () => {
    expect(paidOf(3250, 'win')).toEqual({ kind: 'more', sum: '+$3250', words: 'paidWin' }); expect(paidOf(-300, 'mate')).toEqual({ kind: 'less', sum: '−$300', words: 'paidMate' }); expect(paidOf(0, 'late'), 'nothing at all is worth a word, too').toEqual({ kind: 'less', sum: '$0', words: 'paidLate' });
    const words = (['win', 'loss', 'laid', 'guard', 'hand', 'late', 'mate'] as const).map((why) => paidOf(1, why).words); expect(new Set(words).size, 'every reason has words of its own').toBe(7); expect(signed(650)).toBe('+$650'); expect(signed(-2700)).toBe('−$2700');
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
  it('writes only the nearest one of names that would cover each other', () => {
    expect(foremost([{ x: 100, y: 50, d: 300 }, { x: 130, y: 55, d: 200 }, { x: 260, y: 50, d: 400 }], 70, 15)).toEqual([false, true, true]); expect(foremost([{ x: 100, y: 50, d: 300 }, { x: 100, y: 70, d: 200 }], 70, 15)).toEqual([true, true]);
    // the one in the middle gives way, so the one behind it has room again
    expect(foremost([{ x: 0, y: 0, d: 100 }, { x: 60, y: 0, d: 200 }, { x: 120, y: 0, d: 300 }], 70, 15)).toEqual([true, false, true]); expect(foremost([], 70, 15)).toEqual([]);
  });
  it('names whoever is in the crosshair, but not through a wall', () => {
    const f = who(2, 'Алтай', 2, 0), eye = v3(0, 0, 64); f.player.pos = v3(300, 0, 0.05); f.player.onGround = true; expect(aimedAt(new CollisionWorld([floor()]), eye, 0, 3, [f])).toBe(f); expect(aimedAt(new CollisionWorld([floor()]), eye, 20, 3, [f])).toBeNull(); expect(aimedAt(new CollisionWorld([floor(), box(100, -99, 0, 120, 99, 200)]), eye, 0, 3, [f])).toBeNull(); f.dead = 2; expect(aimedAt(new CollisionWorld([floor()]), eye, 0, 3, [f])).toBeNull();
  });
});
