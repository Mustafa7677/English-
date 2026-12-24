import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import { AGAIN, RESULT, SAFE, type Rules } from '../Game/match.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, dist, v3, type V3 } from '../Physics/vec.ts';
import { equip } from '../Game/arena.ts';
import { inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Page, Room } from './hall.ts';

/** Two friends: Aliya has opened a room and Bolat has come in. */
const two = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', rules), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); expect(b.m.open).toBe(true); b.m.enter(); r.wait(0.6); return { r, a, b }; };
/** Both stand in the yard of the attackers, 260 HU apart, and look at each other. */
const duel = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = two(rules, line); t.a.put(-350, -1640, 0.1); t.b.put(-350, -1380, 0.1, -90); t.r.wait(1.2); t.a.m.me.safe = t.b.m.me.safe = 0; t.r.wait(0.4); return t; };
const near = (a: V3, b: V3, most: number, what = ''): void => expect(dist(a, b), what).toBeLessThan(most);

describe('a room with friends', () => {
  it('has the same rules and the same people on every page', () => {
    const { r, a, b } = two({ mode: 'teams', bots: 3, level: 2, goal: 30 }); expect(b.m.rules).toEqual(a.m.rules); expect(a.m.people).toHaveLength(4); expect(b.m.people).toHaveLength(4); const ids = (p: Page): number[] => p.m.all.map((f) => f.id).sort(); expect(ids(b)).toEqual(ids(a));
    for (const f of a.m.all) { const o = b.m.all.find((x) => x.id === f.id)!; expect(o).toMatchObject({ name: f.name, team: f.team, look: f.look }); near(o.player.pos, f.player.pos, 2, f.name); expect(inHand(o.arms).w.id).toBe(inHand(f.arms).w.id); }
    expect([a.m.keeper, b.m.keeper]).toEqual([true, false]); expect(a.who('Болат').kind).toBe('far'); expect(b.who('Болат')).toBe(b.m.me); const n = [1, 2].map((t) => a.m.all.filter((f) => f.team === t).length); expect(Math.abs(n[0]! - n[1]!)).toBe(1); expect(a.of('visit').map((e) => [e.who.name, e.here])).toEqual([['Болат', true]]); expect(r.pages).toHaveLength(2);
  });

  it('says when the line has been broken for longer than a moment, and when the room is closed for good', () => {
    const { r, a } = two(); expect(a.m.trouble).toBe(null); a.wire.onLine(false); r.wait(1); expect(a.m.trouble, 'a moment is no matter').toBe(null); a.wire.onLine(false); r.wait(1.5); expect(a.m.trouble).toBe('lineLost'); a.wire.onLine(true); expect(a.m.trouble).toBe(null); a.wire.onEnd(); expect(a.m.trouble).toBe('roomShut');
  });

  it('lets nobody see those who have not come in yet, and tells who waits at the door', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', { bots: 1 }), b = r.add('bbb', 'Болат'); expect(b.m.open).toBe(false); r.wait(0.6); expect(a.m.people).toHaveLength(1); expect(b.m.people.map((f) => f.kind)).toEqual(['far']); expect(a.m.guests).toMatchObject([{ name: 'Болат', here: false }]); expect(b.m.guests).toMatchObject([{ name: 'Алия', here: false }]); expect(a.m.me.dead).toBeGreaterThan(0);
    a.m.enter(); r.wait(0.4); expect(b.m.guests).toMatchObject([{ name: 'Алия', here: true }]); expect(b.who('Алия').dead).toBe(0); expect(a.m.me.dead).toBe(0);
  });

  it('knows nothing as long as nobody keeps the room', () => { const r = new Room(), b = r.add('bbb', 'Болат'), c = r.add('ccc', 'Сәуле'); r.wait(6); expect([b.m.open, c.m.open]).toEqual([false, false]); expect(b.m.guests).toMatchObject([{ name: 'Сәуле', here: false }]); const a = r.add('aaa', 'Алия', { bots: 2 }); r.wait(0.5); expect([b.m.open, c.m.open]).toEqual([true, true]); expect(a.m.keeper).toBe(true); });

  it('shows others where they are a moment later, moving evenly, and lets their steps be heard', () => {
    const { r, a, b } = two({}, { lag: 0.08, jitter: 0.05, lost: 0.05 }), track: V3[] = [], seen: V3[] = [], f = b.who('Алия'); a.put(-350, -1640, 0.1); r.wait(1); b.log.length = 0; a.keys = B.FWD; let jump = 0, was = { ...f.player.pos };
    r.wait(2.2, () => { track.push({ ...a.m.player.pos }); const p = { ...f.player.pos }; seen.push(p); if (track.length > 40) jump = Math.max(jump, Math.abs(Math.hypot(p.x - was.x, p.y - was.y) - 215 * DT)); was = p; });
    let best = Infinity, late = 0; for (let d = 0; d < 30; d++) { let e = 0; for (let i = 60; i < track.length; i++) e = Math.max(e, dist(seen[i]!, track[i - d]!)); if (e < best) { best = e; late = d * DT; } } expect(best).toBeLessThan(9); expect(late).toBeLessThan(0.33); expect(jump).toBeLessThan(215 * DT * 0.6); expect(b.done(f, 'footstep').length).toBeGreaterThan(4); expect(f.player.gait).toBeGreaterThan(1); a.keys = B.DUCK; r.wait(0.9); expect(f.player.duck).toBeGreaterThan(0.95); expect(f.player.ducked).toBe(true);
    a.keys = B.JUMP; r.tick(20); a.keys = 0; r.wait(1); expect(b.done(f, 'jump').length).toBe(1); expect(b.done(f, 'land').length).toBe(1); a.yaw = 200; a.pitch = -20; r.wait(0.6); expect(Math.abs(angleDelta(f.yaw, 200))).toBeLessThan(0.2); expect(f.pitch).toBeCloseTo(-20, 0);
  });

  it('lets friends bring each other down, and counts it once on every page', () => {
    for (const lost of [0, 0.25]) {
      const { r, a, b } = duel({}, { lost }), foe = b.who('Алия'); b.at(foe); b.keys = B.FIRE; r.tick(); expect(b.of('hit')).toHaveLength(1); expect(a.m.hp, 'the blow is still on its way').toBe(100); b.keys = 0; r.wait(0.5); expect(a.m.hp).toBe(100 - b.of('hit')[0]!.damage); expect(foe.hp).toBe(a.m.hp); expect(a.of('hurt')).toHaveLength(1); near(a.of('hurt')[0]!.from!, b.m.player.pos, 3);
      const back = (): number => b.of('revive').filter((e) => e.who === foe).length, was = back(); b.keys = B.FIRE; r.wait(1, () => { if (foe.dead > 0) b.keys = 0; }); r.wait(0.5); expect(a.of('died')).toHaveLength(1); for (const p of [a, b]) { expect(p.of('kill')).toHaveLength(1); expect(p.of('kill')[0]).toMatchObject({ who: p.who('Алия'), by: p.who('Болат') }); expect(p.of('kill')[0]!.w!.id).toBe('qasqyr'); expect(p.who('Болат')).toMatchObject({ kills: 1, deaths: 0 }); expect(p.who('Алия')).toMatchObject({ kills: 0, deaths: 1 }); }
      expect(b.of('hit').at(-1)).toMatchObject({ killed: true, id: foe.id }); expect(b.of('hit').filter((e) => e.killed)).toHaveLength(1); r.wait(AGAIN + 0.6); expect(a.m.dead).toBe(0); expect(foe.dead).toBe(0); expect(foe.hp).toBe(100); near(foe.player.pos, a.m.player.pos, 3); expect(back()).toBe(was + 1); expect(b.of('kill')).toHaveLength(1);
    }
  });

  it('protects those who have just come back on every page', () => { const { r, a, b } = duel(); a.m.me.safe = SAFE; r.wait(0.3); b.at(b.who('Алия')); b.keys = B.FIRE; r.wait(0.4); b.keys = 0; r.wait(0.4); expect(a.m.hp).toBe(100); expect(b.of('hit')).toHaveLength(0); });

  it('shows what others do with their weapons', () => {
    const { r, a, b } = duel({}, { jitter: 0.04 }), f = b.who('Алия'); a.yaw = 0; a.pitch = -5; r.wait(0.4); b.log.length = 0; const n = a.m.arms.shots; a.keys = B.FIRE; r.wait(0.75); a.keys = 0; r.wait(0.6); const shots = a.m.arms.shots - n; expect(shots).toBeGreaterThan(5); expect(b.done(f, 'shot')).toHaveLength(shots); expect(b.done(f, 'fire')).toHaveLength(shots);
    a.keys = B.RELOAD; r.tick(); a.keys = 0; r.wait(4); expect(b.done(f, 'reload')).toHaveLength(1); expect(b.done(f, 'reload')[0]!.empty).toBe(false); expect(f.arms.phase).toBe('ready'); a.m.give('susar'); r.wait(1.5); expect(inHand(f.arms).w.id).toBe('susar'); expect(b.done(f, 'draw').at(-1)!.w.id).toBe('susar');
    a.m.give('qanjar'); r.wait(1.4); a.keys = B.ALT; r.tick(2); a.keys = 0; r.wait(1); expect(b.done(f, 'swing')).toHaveLength(1); expect(b.done(f, 'swing')[0]!.stab).toBe(true); a.m.give('ayu'); r.wait(1.4); a.keys = B.FIRE; r.tick(2); a.keys = 0; r.wait(1.2); a.keys = B.RELOAD; r.tick(2); a.keys = 0; r.wait(3); expect(b.done(f, 'shellStart')).toHaveLength(1); expect(b.done(f, 'shellEnd')).toHaveLength(1); expect(f.arms.phase).toBe('ready');
  });

  it('has bots that hunt everybody, wherever they play, and can be brought down by all', () => {
    const { r, a, b } = two({ bots: 3, level: 3, mode: 'together' }, { lost: 0.05 }); a.m.asleep = false; b.put(-350, -1640, 0.1); a.put(-350, -1700, 0.1); r.wait(20); expect(b.of('hurt').length + b.of('died').length).toBeGreaterThan(0); for (const p of a.m.people) if (p.kind === 'bot') { const o = b.who(p.name); expect(o.kills).toBe(p.kills); }
    a.m.asleep = true; r.wait(AGAIN + 1); const bot = b.m.people.find((f) => f.team === 2 && f.dead <= 0)!, real = a.who(bot.name), k = b.m.me.kills, far = a.m.map.spawns.filter((x) => x.team === 2 && Math.hypot(x.pos.x + 350, x.pos.y + 1500) > 900); for (const [i, f] of a.m.people.entries()) if (f.kind === 'bot') Object.assign(f.player.pos, far[i]!.pos); /* nobody else is in the line of fire */ Object.assign(real.player.pos, v3(-350, -1380, 0.1)); real.safe = 0; b.put(-350, -1640, 0.1); r.wait(0.8); real.safe = 0; r.wait(0.4); b.at(bot); b.keys = B.FIRE; r.wait(1.5, () => { if (bot.dead > 0) b.keys = 0; }); r.wait(0.6); expect(b.m.me.kills).toBe(k + 1); expect(a.who('Болат').kills).toBe(k + 1); expect(real.deaths).toBe(bot.deaths); r.wait(AGAIN + 0.5); expect(bot.dead).toBe(0); expect(real.dead).toBe(0);
  });

  it('ends the round for everybody at once and begins the next one together', () => {
    const { r, a, b } = duel({ goal: 1, bots: 2 }); b.at(b.who('Алия')); b.keys = B.FIRE; r.wait(1.2, () => { if (b.who('Алия').dead > 0) b.keys = 0; }); r.wait(0.5); for (const p of [a, b]) { expect(p.m.phase).toBe('end'); expect(p.m.winner).toBe(p.who('Болат')); expect(p.of('round').map((e) => e.phase)).toEqual(['end']); } expect(Math.abs(a.m.left - b.m.left)).toBeLessThan(0.3);
    r.wait(RESULT + 1); for (const p of [a, b]) { expect(p.m.phase).toBe('play'); expect(p.of('round').map((e) => e.phase)).toEqual(['end', 'play']); expect(p.of('restart')).toHaveLength(1); for (const f of p.m.all) expect(f, f.name).toMatchObject({ kills: 0, deaths: 0, dead: 0 }); }
  });

  it('counts what a side has done although one of its people has left', () => {
    const { r, a, b } = two({ mode: 'teams', bots: 0 }), c = r.add('ccc', 'Сәуле'); r.wait(0.5); c.m.enter(); r.wait(0.5); const side = b.m.me.team; b.m.me.kills = 4; r.wait(0.4); expect(a.m.sides[side - 1]).toBe(4); r.drop(b); r.wait(0.5); expect(a.m.sides[side - 1]).toBe(4); expect(c.m.sides[side - 1]).toBe(4); expect(a.m.people).toHaveLength(1); expect(a.of('visit').at(-1)).toMatchObject({ here: false });
  });

  it('goes on when the one who opened it leaves: somebody else keeps the bots', () => {
    const { r, a, b } = two({ bots: 4 }), c = r.add('ccc', 'Сәуле'); r.wait(0.5); c.m.enter(); r.wait(0.5); const bots = a.m.people.filter((f) => f.kind === 'bot').map((f) => ({ id: f.id, at: { ...f.player.pos }, name: f.name })); a.m.people.find((f) => f.id === bots[0]!.id)!.kills = 3; r.wait(0.4); r.drop(a); r.wait(1); expect([b.m.keeper, c.m.keeper]).toEqual([true, false]); expect(b.m.people.filter((f) => f.kind === 'bot').map((f) => f.id).sort()).toEqual(bots.map((x) => x.id).sort());
    for (const p of [b, c]) { expect(p.m.people.map((f) => f.name)).not.toContain('Алия'); for (const x of bots) near(p.who(x.name).player.pos, x.at, 3); expect(p.who(bots[0]!.name).kills).toBe(3); } b.m.asleep = false; const at = bots.map((x) => ({ ...c.who(x.name).player.pos })); r.wait(5); expect(bots.filter((x, i) => dist(c.who(x.name).player.pos, at[i]!) > 60).length).toBeGreaterThan(1); r.drop(c); r.wait(0.5); expect(b.m.people.every((f) => f.kind === 'bot')).toBe(true);
  });

  it('takes out whoever has fallen silent, and lets them back with everything they had', () => {
    const { r, a, b } = two({ bots: 2 }); a.m.me.kills = 5; r.wait(0.3); a.hidden = true; r.wait(4.5); expect(b.m.people.map((f) => f.name)).not.toContain('Алия'); expect(b.m.keeper, 'the friend keeps the bots meanwhile').toBe(true); expect(b.m.people.filter((f) => f.kind === 'bot')).toHaveLength(2);
    a.hidden = false; r.wait(1); expect([a.m.keeper, b.m.keeper]).toEqual([false, true]); expect(b.who('Алия')).toMatchObject({ kills: 5, dead: 0 }); near(b.who('Алия').player.pos, a.m.player.pos, 3); expect(a.m.people).toHaveLength(3); for (const f of b.m.all) near(a.m.all.find((x) => x.id === f.id)!.player.pos, f.player.pos, 3, f.name);
  });

  it('gets over a line that was broken for a while', () => {
    const { r, a, b } = two({ bots: 2 }); a.wire.mute = b.wire.mute = true; r.wait(5); expect([a.m.keeper, b.m.keeper]).toEqual([true, true]); a.wire.mute = b.wire.mute = false; r.wait(1); expect([a.m.keeper, b.m.keeper].filter(Boolean)).toHaveLength(1); expect(a.m.all.map((f) => f.id).sort()).toEqual(b.m.all.map((f) => f.id).sort()); expect(a.m.people.filter((f) => f.name === 'Болат')).toHaveLength(1);
  });

  it('has the same broken panes everywhere', () => {
    const { r, a, b } = two(), i = a.m.map.glass.findIndex((g) => g.breakable); a.m.arena.break(i, v3(), v3(1, 0, 0)); r.wait(0.4); expect(a.m.arena.broken).toBe(1 << i); expect(b.m.arena.broken).toBe(1 << i); expect(b.of('glass')).toHaveLength(1); expect(a.of('glass')).toHaveLength(1); a.m.restart(); r.wait(0.6); expect([a.m.arena.broken, b.m.arena.broken]).toEqual([0, 0]);
  });

  it('lets only the keeper begin anew', () => { const { r, a, b } = two({ bots: 1 }); a.m.me.deaths = 2; b.m.restart(); r.wait(0.4); expect(a.of('restart')).toHaveLength(0); expect(b.of('restart')).toHaveLength(0); a.m.restart(); r.wait(0.5); expect(b.of('restart')).toHaveLength(1); expect(b.who('Алия').deaths).toBe(0); expect(b.m.dead).toBe(0); });

  it('keeps those down who are away from the keys', () => { const { r, a, b } = duel(); a.m.away = true; b.at(b.who('Алия')); b.keys = B.FIRE; r.wait(1.2, () => { if (b.who('Алия').dead > 0) b.keys = 0; }); r.wait(AGAIN + 3); expect(a.m.dead).toBeGreaterThan(0); a.m.away = false; r.wait(AGAIN + 0.2); expect(a.m.dead).toBe(0); });

  it('is not disturbed by strange messages, or by somebody who speaks for others', () => {
    const { r, a, b } = duel({ bots: 1 }), w = r.hall.link('zzz'), before = b.m.people.length; let last: Record<string, unknown> = {}; const keep = w.onState = (from, s): void => { if (from === 'aaa') last = s as Record<string, unknown>; }; r.wait(0.3); expect(last.v).toBe(11); void keep;
    for (const x of [null, 5, 'x', [], {}, { v: 1 }, { ...last, f: 'x' }, { ...last, f: [[1, 2]] }, { ...last, t: -5 }]) { w.send(x as never); r.wait(0.1); } expect(b.m.people).toHaveLength(before);
    // a copy of the keeper's own words with a stranger's label: neither the keeper's player nor the bots listen to it, and nobody is hurt by it
    const f = (last.f as number[][]).map((p) => [...p.slice(0, 2), 0, 0, 0, ...p.slice(5)]), me = b.m.me.id, by = last.i as number; w.send({ ...last, k: 1, f, h: [[1, me, by, 5, 0, 500, 0, 0, 0]], d: [[1, me, by, 5, 0, 0, 0, 0]] }); r.wait(0.1); w.send({ ...last, t: (last.t as number) + 50, k: 1, f, h: [[2, me, by, 5, 0, 500, 0, 0, 0]], d: [[2, me, by, 5, 0, 0, 0, 0]] }); r.wait(0.5); expect(b.m.hp).toBe(100); expect(b.m.dead).toBe(0); near(b.who('Алия').player.pos, a.m.player.pos, 3); expect(b.of('kill')).toHaveLength(0); expect(a.m.keeper).toBe(true);
  });

  it('lets those out who wait for each other, once one of them opens the room', () => {
    // whoever had opened it has gone before anybody came, so nobody knows how this room is played
    const r = new Room(), a = r.add('bbb', 'Алия'), b = r.add('ccc', 'Болат'); r.wait(12); expect([a.m.open, b.m.open]).toEqual([false, false]); expect(b.m.guests.map((g) => g.name)).toEqual(['Алия']);
    r.drop(a); r.wait(1.2); const again = r.add('aaa', 'Алия', { mode: 'teams', bots: 2, goal: 40 }); r.wait(0.5); expect(b.m.open).toBe(true); expect(b.m.rules).toMatchObject({ mode: 'teams', bots: 2 }); again.m.enter(); b.m.enter(); r.wait(0.5); expect([again.m.keeper, b.m.keeper]).toEqual([true, false]); expect(b.m.people).toHaveLength(3);
  });

  it('sends a friend to the town in which it plays, before they can come in', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', { mode: 'teams', bots: 2, goal: 40 }, undefined, 'otyrar'), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); expect(a.m.abroad).toBe(null); expect(b.m.abroad).toBe('otyrar'); expect(b.m.open).toBe(false); b.m.enter(); expect(b.m.absent, 'nobody comes into a town that is not there').toBe(true);
    const c = r.move(b, 'otyrar'); r.wait(0.6); expect(c.m.abroad).toBe(null); expect(c.m.open).toBe(true); expect(c.m.rules).toEqual(a.m.rules); c.m.enter(); r.wait(0.6); expect(a.m.people.map((f) => f.name)).toContain('Болат'); expect(a.m.people).toHaveLength(3); expect(c.m.people).toHaveLength(3); near(a.who('Болат').player.pos, c.m.player.pos, 3); expect(a.of('visit').map((e) => e.here)).toEqual([true]);
  });
  it('is never kept by a page that has another town', () => {
    const r = new Room(), a = r.add('bbb', 'Алия', { bots: 1 }, undefined, 'otyrar'), b = r.add('aaa', 'Болат'); r.wait(0.6); expect(b.m.abroad).toBe('otyrar'); a.wire.mute = true; r.wait(6); expect(b.m.keeper).toBe(false); expect(b.m.open).toBe(false);
  });
  it('can go on in another town, and everybody follows whoever keeps it', () => {
    const { r, a, b } = two({ mode: 'teams', bots: 3, level: 2, goal: 30 }); a.m.move('otyrar'); r.wait(0.2); expect(b.m.abroad).toBe('otyrar'); const c = r.move(b, 'otyrar'); r.wait(5); expect(c.m.open, 'the friend is there first and waits').toBe(false); expect(c.m.keeper).toBe(false);
    const d = r.move(a, 'otyrar', a.m.rules); r.wait(0.5); expect(c.m.open).toBe(true); expect([d.m.keeper, c.m.keeper]).toEqual([true, false]); d.m.enter(); c.m.enter(); r.wait(0.6); expect(c.m.rules).toEqual({ mode: 'teams', bots: 3, level: 2, goal: 30 }); for (const p of [c, d]) expect(p.m.all).toHaveLength(5); near(c.who('Алия').player.pos, d.m.player.pos, 3);
  });

  it('is told of the next town in whatever moment that is said, and it can be said again', () => {
    // the page that says it is on its way from then on, so nothing else comes from there
    const off = (r: Room, a: Page): void => { a.m.release(); r.pages.splice(r.pages.indexOf(a), 1); }; for (const k of [0, 1, 2]) { const { r, a, b } = two({ bots: 1 }); r.tick(k); a.m.move('otyrar'); off(r, a); r.wait(0.2); expect(b.m.abroad, `${k} ticks later`).toBe('otyrar'); }
    const { r, a, b } = two({ bots: 1 }); r.hall.lost = 1; a.m.move('otyrar'); r.hall.lost = 0; off(r, a); r.wait(0.2); expect(b.m.abroad).toBe(null); a.m.move('otyrar'); r.wait(0.2); expect(b.m.abroad).toBe('otyrar');
  });
  it('goes on with whoever has led it to another town, even if somebody has heard nothing of that or has begun to keep it meanwhile', () => {
    for (const waits of [0.2, 5]) {
      const r = new Room(), first = r.add('ccc', 'Алия', { bots: 1 }), a = r.add('bbb', 'Болат'); first.m.enter(); r.wait(0.6); a.m.enter(); r.wait(0.6); r.drop(first); r.wait(0.6); expect(a.m.keeper).toBe(true); const b = r.add('ddd', 'Алия'); r.wait(0.6); expect(b.m.open).toBe(true);
      r.hall.lost = 1; a.m.move('otyrar'); r.hall.lost = 0; a.m.release(); r.pages.splice(r.pages.indexOf(a), 1); r.wait(waits); expect(b.m.keeper).toBe(waits > 3); r.pages.push(a); const c = r.move(a, 'otyrar', a.m.rules); r.wait(0.6); expect([c.m.abroad, c.m.keeper, c.m.open]).toEqual([null, true, true]); expect(b.m.abroad, `after ${waits} s`).toBe('otyrar'); expect(b.m.keeper).toBe(false);
    }
  });

  it('stays small enough for a room in the middle of a fight', () => { const r = new Room(), a = r.add('aaa', 'Ә'.repeat(16), { bots: 9, level: 3 }); a.m.asleep = false; const b = r.add('bbb', 'Болат'); r.wait(0.5); a.m.enter(); b.m.enter(); r.wait(25); expect(a.m.table[0]!.kills).toBeGreaterThan(0); expect(r.hall.most).toBeLessThanOrEqual(4096); expect(r.hall.most).toBeGreaterThan(700); });
});


describe('grenades in a room', () => {
  /** Takes one in hand, pulls the pin and lets go. */
  const lob = (r: Room, p: Page, id: string, keys: number = B.FIRE): void => { p.m.give(id); r.wait(0.9); p.keys = keys; r.wait(0.6); p.keys = 0; r.wait(0.3); };

  it('fly the same way on every page and go off at the same place, once', () => {
    for (const lost of [0, 0.25]) { const { r, a, b } = duel({}, { lost, jitter: 0.04 }), f = b.who('Алия'); a.yaw = 20; a.pitch = 5; lob(r, a, 'he'); expect(a.m.air.shells).toHaveLength(1); r.wait(0.3); expect(b.m.air.shells).toHaveLength(1); r.wait(1.7); for (const p of [a, b]) expect(p.of('burst'), p.m.me.name).toHaveLength(1); near(b.of('burst')[0]!.p, a.of('burst')[0]!.p, 0.5); expect(b.of('burst')[0]!.by).toBe(f); expect(b.done(f, 'pin')).toHaveLength(1); expect(b.done(f, 'throw')).toHaveLength(1); expect(b.done(f, 'throw')[0]!.power).toBe(1); expect(inHand(f.arms).w.id).toBe('qasqyr'); expect(b.done(f, 'draw').map((e) => e.w.id).slice(-2)).toEqual(['he', 'qasqyr']); }
  });
  it('show a throw from below as one', () => { const { r, a, b } = duel(), f = b.who('Алия'); a.yaw = -90; a.pitch = 30; lob(r, a, 'smoke', B.ALT); expect(b.done(f, 'throw')).toHaveLength(1); expect(b.done(f, 'throw')[0]!.power).toBe(0); });
  it('wound friends who stand near, and tell them where it came from', () => {
    const { r, a, b } = duel(), f = a.who('Болат'), at = b.m.player.pos, toss = (id: string, pos: V3, vel: V3): void => { (Reflect.get(a.m, 'toss') as (...x: unknown[]) => void).call(a.m, a.m.me, weapon(id), { pos, vel }); }; toss('he', v3(-350, -1600, 64), v3(0, 150, 50)); r.wait(2); const p = a.of('burst')[0]!.p; expect(dist(p, at)).toBeLessThan(300); expect(b.m.hp).toBeLessThan(95); expect(a.of('hit')).toHaveLength(1); expect(a.of('hit')[0]!.damage).toBe(100 - b.m.hp); const from = b.of('hurt')[0]!.from!, to = (q: V3): number => Math.atan2(q.y - at.y, q.x - at.x) * 57.3; expect(Math.abs(angleDelta(to(from), to(p)))).toBeLessThan(8); expect(f.hp).toBe(b.m.hp);
    b.m.me.hp = 3; r.wait(0.3); toss('he', v3(at.x + 60, at.y, 6), v3()); r.wait(2.2); for (const q of [a, b]) { expect(q.of('kill')).toHaveLength(1); expect(q.of('kill')[0]).toMatchObject({ who: q.who('Болат'), by: q.who('Алия') }); expect(q.of('kill')[0]!.w!.id).toBe('he'); } expect(a.m.me.kills).toBe(1);
  });
  it('blind on the page of whoever looks at them', () => { const { r, a, b } = duel(); a.yaw = 90; a.pitch = 60; lob(r, a, 'flash', B.ALT); a.yaw = -90; a.pitch = 0; r.wait(1.6); expect(b.of('burst')).toHaveLength(1); expect(b.m.blind).toBeGreaterThan(2); expect(a.m.blind).toBeLessThan(1); });
  it('set the same floor on fire everywhere, also for whoever comes later, and burn whoever stands there', () => {
    const { r, a, b } = duel(), at = { ...b.m.player.pos }, toss = (id: string, pos: V3, vel: V3): void => { (Reflect.get(a.m, 'toss') as (...x: unknown[]) => void).call(a.m, a.m.me, weapon(id), { pos, vel }); }; toss('molotov', v3(Math.round(at.x) + 20, Math.round(at.y), Math.round(at.z) + 60), v3(0, 0, -200)); r.wait(1.6); for (const p of [a, b]) { expect(p.m.air.fires, p.m.me.name).toHaveLength(1); near(p.m.air.fires[0]!.pos, a.m.air.fires[0]!.pos, 0.5); } expect(b.m.hp).toBeLessThan(80); expect(a.m.hp).toBe(100); expect(b.of('hurt').length).toBeGreaterThan(1);
    const c = r.add('ccc', 'Сәуле'); r.wait(1.2); expect(c.m.air.fires).toHaveLength(1); near(c.m.air.fires[0]!.pos, a.m.air.fires[0]!.pos, 0.5); expect(Math.abs(c.m.air.fires[0]!.t - a.m.air.fires[0]!.t)).toBeLessThan(0.2); r.wait(6); for (const p of [a, b, c]) expect(p.m.air.fires, p.m.me.name).toHaveLength(0); expect(b.of('died')).toHaveLength(1); expect(a.m.me.kills).toBe(1); for (const q of [a, b]) expect(q.of('kill')[0]).toMatchObject({ who: q.who('Болат'), by: q.who('Алия') });
  });
  it('leave smoke that everybody sees, also whoever comes later, until the round ends', () => {
    const { r, a, b } = duel(); a.yaw = 60; a.pitch = 25; lob(r, a, 'smoke'); r.wait(5); expect(a.m.air.clouds).toHaveLength(1); expect(b.m.air.clouds).toHaveLength(1); near(b.m.air.clouds[0]!.pos, a.m.air.clouds[0]!.pos, 0.5); const c = r.add('ccc', 'Сәуле'); r.wait(1.2); expect(c.m.air.clouds).toHaveLength(1); near(c.m.air.clouds[0]!.pos, a.m.air.clouds[0]!.pos, 0.5); expect(Math.abs(c.m.air.clouds[0]!.t - a.m.air.clouds[0]!.t)).toBeLessThan(0.2); expect(c.of('burst')).toHaveLength(0);
    r.wait(2); for (const p of [a, b, c]) expect(p.m.air.clouds, p.m.me.name).toHaveLength(1); a.m.restart(); r.wait(1.5); for (const p of [a, b, c]) expect(p.m.air.clouds, p.m.me.name).toHaveLength(0);
  });
  it('come from bots as well, on every page', () => { const { r, a, b } = two({ bots: 1 }), bot = a.m.people.find((f) => f.kind === 'bot')!; Object.assign(bot.player.pos, v3(-350, -1500, 0.1)); equip(bot.arms, 'he'); let n = 0; a.m.command = (f) => ({ buttons: n++ > 70 && n < 110 ? B.FIRE : 0, pressed: 0, yaw: f.yaw, pitch: 5, select: null }); a.m.asleep = false; r.wait(4.2); expect(a.of('burst')).toHaveLength(1); expect(b.of('burst')).toHaveLength(1); expect(b.of('burst')[0]!.by!.name).toBe(bot.name); near(b.of('burst')[0]!.p, a.of('burst')[0]!.p, 0.5); });
  it('stay with the bots when another page takes them over', () => { const { r, a, b } = two({ bots: 2 }); for (const f of a.m.people) if (f.kind === 'bot') equip(f.arms, 'flash'); r.wait(0.6); r.drop(a); r.wait(1); const bots = b.m.people.filter((f) => f.kind === 'bot'); expect(bots).toHaveLength(2); for (const f of bots) { expect(inHand(f.arms).w.slot).toBe(1); expect(f.arms.items.filter((i) => i.w.grenade)).toHaveLength(3); } });
});
