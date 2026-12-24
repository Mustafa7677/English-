import { beforeAll, describe, expect, it } from 'vitest';
import { Brain } from '../Bots/brain.ts';
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import type { Fighter } from '../Game/fighter.ts';
import { Match, type Rules } from '../Game/match.ts';
import { equip } from '../Game/arena.ts';
import { kitOf } from '../Game/kit.ts';
import { placeAt } from '../Game/places.ts';
import type { GameEvent } from '../Game/session.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { MASK } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { newMoveState } from '../Player/moveState.ts';
import { inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { navOf } from './helpers.ts';

const REST = { buttons: 0, pressed: 0, yaw: 90, pitch: 0, select: null };
const make = (rules: Partial<Rules>, seed = 5, town = 'sarai'): { m: Match; log: GameEvent[] } => { const m = new Match(loadMap(town), kitOf('qasqyr', 'tulki'), { mode: 'free', bots: 1, level: 1, goal: 999, ...rules }, seed, navOf(town)), log: GameEvent[] = []; m.emit = (e) => log.push(e); return { m, log }; };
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
    for (let i = 0; i < 150 / DT || (i < 420 / DT && [...names].some((n) => !seen.has(n))); i++) { m.tick(REST); if (i % 32 === 0) for (const [f, w] of way) { if (f.dead > 0) continue; const p = f.player.pos, n = placeAt(m.map, p)?.en; looks++; if (n) seen.set(n, (seen.get(n) ?? 0) + 1); const d = Math.hypot(p.x - w.p.x, p.y - w.p.y); w.still = d < 6 ? w.still + 0.5 : 0; w.worst = Math.max(w.worst, w.still); w.p = { ...p }; } }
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

  it('with nothing but a blade runs to its enemy and brings them down', () => {
    for (const d of [160, 380]) { let won = 0, sum = 0; for (let s = 1; s <= 12; s++) { const { m, bot } = meet(1, d, 90, s); bot.arms.items = bot.arms.items.filter((i) => i.w.melee); bot.arms.active = 0; bot.arms.phase = 'none'; const t = run(m, 14, () => bot.kills > 0); sum += t; if (bot.kills) won++; } expect(won, `from ${d} HU`).toBeGreaterThanOrEqual(11); expect(sum / 12, `from ${d} HU`).toBeLessThan(d / 215 + 4.5); }
  });

  it('does not see what is behind its back, but turns around when it is hit', () => {
    const { m, bot } = meet(3, 260, -90), b = m.brains.get(bot)!; bot.player.vel = v3(); m.command = (f) => ({ ...b.think(), buttons: 0, pressed: 0, yaw: f.yaw, pitch: 0 }); run(m, 0.5); expect(b.foe).toBeNull(); m.command = null; m.hurt(bot, 20, m.me, 'chest', m.arms.items[0]!.w, v3(0, -1, 0)); run(m, 0.9, () => b.foe === m.me); expect(b.foe).toBe(m.me);
  });

  it('does not see through walls', () => {
    const { m, bot } = meet(3), b = m.brains.get(bot)!, wall = m.map.brushes.filter((x) => x.contents & 1).map((x) => x); expect(wall.length).toBeGreaterThan(100); put(m.me, v3(180, 1300, 96.1), -90); bot.yaw = 80; m.asleep = true; run(m, 0.2); m.asleep = false; for (let i = 0; i < 40; i++) { b.think(); } expect(b.foe).toBeNull();
  });

  it('leaves its friends alone', () => { const { m, log } = make({ mode: 'teams', bots: 3 }), f = m.people.find((x) => x.team === 1)!; for (const o of m.people) if (o !== f) o.dead = 1e9; put(m.me, v3(-350, -1380, 0.1), -90); put(f, v3(-350, -1640, 0.1), 90); run(m, 4); expect(m.hp).toBe(100); expect(log.filter((e) => e.type === 'person' && e.e.type === 'shot')).toHaveLength(0); });

  it('looks through the sight of a rifle only at somebody far away, and still fires', () => {
    const look = (gun: string, far: boolean): { eye: number; shots: number; seen: number } => {
      const { m, log } = make({ level: 2 }), bot = m.people[0]!, a = far ? v3(56, -1656, 0.1) : v3(-350, -1380, 0.1), b = far ? v3(-1064, -1496, 0.1) : v3(-350, -1640, 0.1), yaw = (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI; equip(bot.arms, gun); m.asleep = true; run(m, 1.5); put(m.me, a, yaw + 180); put(bot, b, yaw); m.brains.get(bot)!.wake(); m.asleep = false; let eye = 0, seen = 0;
      for (let t = 0; t < 4; t += DT) { m.me.hp = 9999; Object.assign(m.me.player.pos, a); m.tick(REST); if (bot.arms.zoom > 0) eye++; if (m.brains.get(bot)!.foe) seen++; } return { eye, seen, shots: log.filter((e) => e.type === 'person' && e.e.type === 'fire').length };
    };
    for (const gun of ['burkit', 'lashyn', 'dauyl']) { const f = look(gun, true); expect(f.seen, gun).toBeGreaterThan(60); expect(f.eye, `${gun}: far away`).toBeGreaterThan(60); expect(f.shots, gun).toBeGreaterThan(3); } for (const gun of ['burkit', 'lashyn']) { const n = look(gun, false); expect(n.eye, `${gun}: near`).toBe(0); expect(n.shots, gun).toBeGreaterThan(3); } expect(look('qasqyr', true).eye).toBe(0);
  });

  it('carries what it likes, of every kind of gun', () => { const guns = new Map<string, number>(), hands = new Set<string>(); for (let s = 1; s <= 60; s++) for (const f of make({ bots: 9 }, s).m.people) { const [a, b] = f.arms.items; expect([a!.w.slot, b!.w.slot]).toEqual([1, 2]); guns.set(a!.w.id, (guns.get(a!.w.id) ?? 0) + 1); hands.add(b!.w.id); } expect(guns.size).toBeGreaterThanOrEqual(13); expect(new Set([...guns.keys()].map((id) => weapon(id).class)).size, 'rifles, small ones, shotguns, a long one, a heavy one').toBe(5); const often = [...guns].sort((a, b) => b[1] - a[1]).slice(0, 2).map((x) => x[0]); expect(often.sort()).toEqual(['qasqyr', 'sunqar']); expect(hands.size).toBe(6); expect([...guns.keys()], 'nobody waits for somebody with the longest one').not.toContain('naizagai'); });

  it('goes where shots are heard', () => { const { m, bot } = meet(2, 260, -90), b = m.brains.get(bot)!; m.noise(m.me, 2600); expect(b.clue).not.toBeNull(); expect(Math.hypot(b.clue!.p.x - m.player.pos.x, b.clue!.p.y - m.player.pos.y)).toBeLessThan(200); });

  it('keeps a match going: people meet, fall and come back, and it costs little time', () => {
    const { m, log } = make({ bots: 9, level: 2 }); m.me.dead = 1e9; const t0 = performance.now(), sec = 60; run(m, sec); const ms = (performance.now() - t0) / (sec / DT), falls = log.filter((e) => e.type === 'kill').length;
    expect(falls).toBeGreaterThan(12); expect(ms, 'milliseconds per tick').toBeLessThan(2.5); for (const f of m.people) { expect(Number.isFinite(f.player.pos.x)).toBe(true); expect(f.player.pos.z).toBeGreaterThan(-300); } expect(m.people.reduce((n, f) => n + f.kills, 0)).toBe(log.filter((e) => e.type === 'kill' && e.by && e.by !== e.who).length);
  });

  it('is a mind of its own for every bot', () => { const { m } = make({ bots: 4 }); expect(m.brains.size).toBe(4); for (const b of m.brains.values()) expect(b).toBeInstanceOf(Brain); m.rules.bots = 2; m.fill(); expect(m.brains.size).toBe(2); expect(m.people).toHaveLength(2); });
});

describe('bots and grenades', () => {
  const smoke = (m: Match, p: V3): void => m.air.toss(weapon('smoke'), { pos: p, vel: v3() }, null, () => {}, 2), stay = (m: Match, b: Brain): void => { m.command = (f) => ({ ...b.think(), buttons: 0, pressed: 0, yaw: f.yaw, pitch: 0, select: null }); };

  it('do not see through smoke, but see again when it is gone', () => { const { m, bot } = meet(3, 400), b = m.brains.get(bot)!; stay(m, b); smoke(m, v3(-350, -1580, 4)); expect(m.air.clouds).toHaveLength(1); b.wake(); run(m, 1.5); expect(b.foe).toBeNull(); m.air.clear(); run(m, 0.6); expect(b.foe).toBe(m.me); });

  it('see nothing while they are blinded', () => { const { m, bot } = meet(3, 260), b = m.brains.get(bot)!; stay(m, b); run(m, 0.5); expect(b.foe).toBe(m.me); bot.blind = 2; run(m, 0.2); expect(b.foe).toBeNull(); run(m, 1.1); expect(b.foe).toBeNull(); run(m, 1.2); expect(b.foe).toBe(m.me); m.command = null; m.me.hp = 100; bot.blind = 3; run(m, 2.2); expect(m.hp).toBe(100); });

  /** The player stands out of sight of a bot that hears shots from there. */
  const beside = (level: number, tries: number): { thrown: number; near: number; hurt: number; own: number } => {
    const r = new Rng(8), nav = navOf('sarai'), n = { thrown: 0, near: 0, hurt: 0, own: 0 }; for (let k = 0; k < tries; ) {
      const a = r.pick(nav.spots), b = r.pick(nav.spots), d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 420 || d > 850) continue; const { m, log } = make({ level }, 100 + k), bot = m.people[0]!; if (m.world.visible(v3(a.x, a.y, a.z + 64), v3(b.x, b.y, b.z + 64))) continue; k++; put(m.me, v3(a.x, a.y, a.z + 0.1), 0); put(bot, v3(b.x, b.y, b.z + 0.1), 0); m.brains.get(bot)!.wake();
      for (let i = 0; i < 7 && m.me.dead <= 0; i++) { m.noise(m.me, 2600); run(m, 1, () => m.brains.get(bot)!.foe !== null); if (m.brains.get(bot)!.foe) break; } run(m, 1.7); const e = log.filter((x) => x.type === 'burst' || x.type === 'cloud'); if (e.length) n.thrown++; for (const x of e) { const p = x.type === 'burst' ? x.p : x.type === 'cloud' ? x.cloud.pos : null; if (p && Math.hypot(p.x - a.x, p.y - a.y) < 300) { n.near++; break; } } if (bot.hp < 100) n.own++; if (m.hp < 100) n.hurt++;
    } return n;
  };
  it('throw them where they know somebody to be, the stronger ones more often, and hardly ever hurt themselves', () => {
    const weak = beside(0, 60), strong = beside(3, 60), text = JSON.stringify({ weak, strong }); expect(strong.thrown, text).toBeGreaterThan(5); expect(strong.thrown, text).toBeGreaterThan(weak.thrown); expect(strong.near / strong.thrown, text).toBeGreaterThan(0.6); expect(strong.own, text).toBeLessThan(3);
  });

  it('change to the gun when somebody comes into view', () => { let won = 0; for (let s = 1; s <= 10; s++) { const { m, bot, log } = meet(2, 260, 90, s); equip(bot.arms, 'he'); m.brains.get(bot)!.wake(); run(m, 0.6); expect(inHand(bot.arms).w.grenade, `seed ${s}`).toBeUndefined(); run(m, 5, () => bot.kills > 0); won += bot.kills; expect(log.filter((e) => e.type === 'burst')).toHaveLength(0); } expect(won).toBeGreaterThan(7); });

  it('use them now and then in a match, to some effect', () => {
    let blind = 0; const log: GameEvent[] = []; for (const seed of [6, 2]) { const x = make({ bots: 9, level: 2 }, seed), was = new Map<Fighter, number>(); x.m.me.dead = 1e9; run(x.m, 120, () => { for (const f of x.m.people) { if (f.blind > (was.get(f) ?? 0) + 0.5) blind++; was.set(f, f.blind); } return false; }); log.push(...x.log); }
    const bursts = log.filter((e) => e.type === 'burst').length, kills = log.filter((e) => e.type === 'kill'), by = kills.filter((k) => k.type === 'kill' && k.w?.grenade), own = by.filter((k) => k.type === 'kill' && k.by === k.who).length, text = `bursts ${bursts}, kills ${kills.length}, by grenades ${by.length}, own ${own}, blinded ${blind}`;
    expect(bursts, text).toBeGreaterThan(20); expect(bursts, text).toBeLessThan(300); expect(kills.length, text).toBeGreaterThan(40); expect(by.length / kills.length, text).toBeLessThan(0.35); expect(own, text).toBeLessThan(5); expect(blind, text).toBeGreaterThan(2);
  });
});
