import { beforeAll, describe, expect, it } from 'vitest';
import { Brain } from '../Bots/brain.ts';
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import type { Fighter } from '../Game/fighter.ts';
import { Match, type Rules } from '../Game/match.ts';
import { placeAt } from '../Game/places.ts';
import type { GameEvent } from '../Game/session.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { MASK } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { newMoveState } from '../Player/moveState.ts';
import { navOf } from './helpers.ts';

const REST = { buttons: 0, pressed: 0, yaw: 90, pitch: 0, select: null };
const make = (rules: Partial<Rules>, seed = 5, town = 'sarai'): { m: Match; log: GameEvent[] } => { const m = new Match(loadMap(town), ['qasqyr', 'tulki', 'qanjar'], { mode: 'free', bots: 1, level: 1, goal: 999, ...rules }, seed, navOf(town)), log: GameEvent[] = []; m.emit = (e) => log.push(e); return { m, log }; };
const put = (f: Fighter, p: V3, yaw: number): void => { Object.assign(f.player, newMoveState(p)); f.yaw = yaw; f.pitch = 0; f.safe = 0; }, run = (m: Match, sec: number, until: () => boolean = () => false): number => { const t = m.time; for (let i = 0; i < sec / DT && !until(); i++) m.tick(REST); return m.time - t; };
/** The player stands still in the open yard, a bot looks at it from `d` HU away, or in the direction `yaw`. */
const meet = (level: number, d = 260, yaw = 90, seed = 5, gun = 'qasqyr'): { m: Match; log: GameEvent[]; bot: Fighter } => { const x = make({ level }, seed), bot = x.m.people[0]!; bot.arms.items[0]!.w = x.m.arms.items[0]!.w.id === gun ? x.m.arms.items[0]!.w : bot.arms.items[0]!.w; put(x.m.me, v3(-350, -1380, 0.1), -90); put(bot, v3(-350, -1380 - d, 0.1), yaw); x.m.brains.get(bot)!.wake(); x.m.asleep = true; run(x.m, 1.4); x.m.asleep = false; return { ...x, bot }; };
beforeAll(() => { navOf('sarai'); });

describe.each(MAP_IDS)('ways through %s', (town) => {
  it('lead only over places where a person fits, corners included', () => {
    const nav = navOf(town), w = new CollisionWorld(loadMap(town).brushes), r = new Rng(4); let steps = 0; const bad: string[] = [];
    for (let i = 0; i < 80; i++) { const a = r.pick(nav.spots), b = r.pick(nav.spots), way = nav.path(a, b); if (!way) continue; for (const s of way.slice(0, -1)) { steps++; if (w.overlaps(v3(s.x, s.y, s.z + 18.5 + 26), 15.9, 15.9, 26, MASK.PLAYER)) bad.push(`${s.x},${s.y},${s.z}`); } }
    expect(steps).toBeGreaterThan(300); expect(bad.length / steps, [...new Set(bad)].slice(0, 8).join(' ')).toBeLessThan(0.01);
  });

  it('are all used: no quarter stays empty, nobody gets stuck, nobody falls down', () => {
    const { m } = make({ bots: 9, level: 1 }, 5, town); m.me.dead = 1e9; const seen = new Map<string, number>(), way = new Map(m.people.map((f) => [f, { p: { ...f.player.pos }, d: 0, still: 0, worst: 0 }])), names = new Set(m.map.callouts.map((c) => c.name.en)); let looks = 0, lost = 0; m.emit = (e) => { if (e.type === 'kill' && !e.by) lost++; };
    for (let i = 0; i < 150 / DT; i++) { m.tick(REST); if (i % 32 === 0) for (const [f, w] of way) { if (f.dead > 0) continue; const p = f.player.pos, n = placeAt(m.map, p)?.en; looks++; if (n) seen.set(n, (seen.get(n) ?? 0) + 1); const d = Math.hypot(p.x - w.p.x, p.y - w.p.y); w.still = d < 6 ? w.still + 0.5 : 0; w.worst = Math.max(w.worst, w.still); w.p = { ...p }; } }
    expect([...names].filter((n) => !seen.has(n)), 'places where nobody comes').toHaveLength(0); for (const [f, w] of way) expect(w.worst, `${f.name} stood still`).toBeLessThan(8); expect(lost).toBe(0); expect(looks).toBeGreaterThan(1000);
  });
});

describe('bots', () => {
  it('find their way through the whole town and do not get stuck', () => {
    const { m } = make({ mode: 'together', bots: 8 }); m.me.dead = 1e9; const way = new Map(m.people.map((f) => [f, { p: { ...f.player.pos }, d: 0, still: 0, worst: 0 }])), zones = new Set<string>();
    for (let i = 0; i < 90 / DT; i++) { m.tick(REST); if (i % 32 === 0) for (const [f, w] of way) { const p = f.player.pos, d = Math.hypot(p.x - w.p.x, p.y - w.p.y); w.d += d; w.still = d < 6 ? w.still + 0.5 : 0; w.worst = Math.max(w.worst, w.still); w.p = { ...p }; zones.add(`${Math.floor(p.x / 700)} ${Math.floor(p.y / 700)}`); } }
    for (const [f, w] of way) { expect(w.d / 90, `${f.name} speed`).toBeGreaterThan(95); expect(w.worst, `${f.name} stood still`).toBeLessThan(7); expect(f.deaths, `${f.name} fell`).toBe(0); } expect(zones.size).toBeGreaterThan(8);
  });

  it('turns to an enemy in front of it and brings them down; the stronger the quicker', () => {
    const time = [0, 1, 2, 3].map((level) => { let sum = 0; for (let s = 1; s <= 40; s++) { const { m, bot } = meet(level, 260, 60, s); m.me.hp = 100; sum += run(m, 12, () => bot.kills > 0); } return sum / 40; }), text = time.map((t) => t.toFixed(2)).join(' ');
    for (let i = 1; i < 4; i++) expect(time[i]!, text).toBeLessThan(time[i - 1]!); expect(time[3]!, text).toBeLessThan(1.4); expect(time[3]!, text).toBeGreaterThan(0.3); expect(time[0]!, text).toBeGreaterThan(2.2); expect(time[0]!, text).toBeLessThan(9);
  });

  it('does not see what is behind its back, but turns around when it is hit', () => {
    const { m, bot } = meet(3, 260, -90), b = m.brains.get(bot)!; bot.player.vel = v3(); m.command = (f) => ({ ...b.think(), buttons: 0, pressed: 0, yaw: f.yaw, pitch: 0 }); run(m, 0.5); expect(b.foe).toBeNull(); m.command = null; m.hurt(bot, 20, m.me, 'chest', m.arms.items[0]!.w, v3(0, -1, 0)); run(m, 0.9, () => b.foe === m.me); expect(b.foe).toBe(m.me);
  });

  it('does not see through walls', () => {
    const { m, bot } = meet(3), b = m.brains.get(bot)!, wall = m.map.brushes.filter((x) => x.contents & 1).map((x) => x); expect(wall.length).toBeGreaterThan(100); put(m.me, v3(180, 1300, 96.1), -90); bot.yaw = 80; m.asleep = true; run(m, 0.2); m.asleep = false; for (let i = 0; i < 40; i++) { b.think(); } expect(b.foe).toBeNull();
  });

  it('leaves its friends alone', () => { const { m, log } = make({ mode: 'teams', bots: 3 }), f = m.people.find((x) => x.team === 1)!; for (const o of m.people) if (o !== f) o.dead = 1e9; put(m.me, v3(-350, -1380, 0.1), -90); put(f, v3(-350, -1640, 0.1), 90); run(m, 4); expect(m.hp).toBe(100); expect(log.filter((e) => e.type === 'person' && e.e.type === 'shot')).toHaveLength(0); });

  it('goes where shots are heard', () => { const { m, bot } = meet(2, 260, -90), b = m.brains.get(bot)!; m.noise(m.me, 2600); expect(b.clue).not.toBeNull(); expect(Math.hypot(b.clue!.p.x - m.player.pos.x, b.clue!.p.y - m.player.pos.y)).toBeLessThan(200); });

  it('keeps a match going: people meet, fall and come back, and it costs little time', () => {
    const { m, log } = make({ bots: 9, level: 2 }); m.me.dead = 1e9; const t0 = performance.now(), sec = 60; run(m, sec); const ms = (performance.now() - t0) / (sec / DT), falls = log.filter((e) => e.type === 'kill').length;
    expect(falls).toBeGreaterThan(12); expect(ms, 'milliseconds per tick').toBeLessThan(2.5); for (const f of m.people) { expect(Number.isFinite(f.player.pos.x)).toBe(true); expect(f.player.pos.z).toBeGreaterThan(-300); } expect(m.people.reduce((n, f) => n + f.kills, 0)).toBe(falls);
  });

  it('is a mind of its own for every bot', () => { const { m } = make({ bots: 4 }); expect(m.brains.size).toBe(4); for (const b of m.brains.values()) expect(b).toBeInstanceOf(Brain); m.rules.bots = 2; m.fill(); expect(m.brains.size).toBe(2); expect(m.people).toHaveLength(2); });
});
