import { describe, expect, it } from 'vitest';
import { Ticker } from '../Client/ticker.ts';
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { equip } from '../Game/arena.ts';
import { Helper, type Keys } from '../Game/helper.ts';
import { Match, type Rules } from '../Game/match.ts';
import { Practice } from '../Game/practice.ts';
import type { Dummy } from '../Game/dummies.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { GameEvent, Session } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { angleDelta, dist, forwardVec, len2D, ma, v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { eyePos, newMoveState } from '../Player/moveState.ts';
import { inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { launchOf } from '../Weapons/lob.ts';
import { navOf } from './helpers.ts';

/** Somebody who has signed in, with a hand of their own on the mouse and the keys. */
class Player<S extends Session> {
  readonly g: S; h: Helper; log: GameEvent[] = []; view = { yaw: 90, pitch: 0 }; /** What the player holds down. */ keys = 0; /** What the player turns in every tick. */ turn = 0; steps: [number, number][] = []; private prev = 0;
  constructor(g: S, seed = 1) { this.g = g; this.h = new Helper(seed); g.emit = (e) => { this.log.push(e); if (e.type === 'hurt' && e.from) this.h.feel(e.from); }; }
  tick(n = 1, each: () => void = () => {}): this { for (let i = 0; i < n; i++) { this.view.yaw += this.turn; const c: Keys = { buttons: this.keys, pressed: this.keys & ~this.prev, select: null }; this.prev = this.keys; this.h.help(this.g, this.view, c); this.steps.push([...this.h.step]); this.g.tick({ ...c, ...this.view }); each(); } return this; }
  wait(sec: number, each?: () => void): this { return this.tick(Math.ceil(sec / DT), each); }
  put(x: number, y: number, z = 1): this { Object.assign(this.g.player, newMoveState(v3(x, y, z))); return this; }
  to(p: V3): { yaw: number; pitch: number } { const e = eyePos(this.g.player); return vecToAngles(v3(p.x - e.x, p.y - e.y, p.z - e.z)); }
  /** Looks past a point: `off` degrees to the left of it. */
  past(p: V3, off: number): this { const a = this.to(p); this.view.yaw = a.yaw + off; this.view.pitch = 0; Reflect.set(this.h, 'mine', null); return this; } // put there, not turned there
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e) => e.type === t) as never; }
}
const practice = (seed = 1, primary = 'qasqyr'): Player<Practice> => new Player(new Practice(loadMap('sarai'), [primary, 'tulki', 'qanjar'], seed), seed);
/** Takes away every dummy but one. */
const only = (p: Player<Practice>, x: number, y?: number): Dummy => { const all = p.g.dummies, d = all.find((o) => !o.spot.to && o.spot.x === x && (y === undefined || o.spot.y === y))!; all.splice(0, all.length, d); return d; };
/** In the yard of the attackers, `off` degrees beside the dummy that stands there; the weapon is ready, nobody else is in the picture. */
const yard = (off: number, seed = 1, primary?: string): Player<Practice> & { d: V3 } => { const p = practice(seed, primary), d = only(p, 110); p.put(-250, -1600); p.view.yaw = -90; p.wait(1.5); expect(p.of('fire')).toHaveLength(0); p.past(v3(d.pos.x, d.pos.y, 50), off); p.log = []; p.steps = []; return Object.assign(p, { d: d.pos }); };
const downAt = (p: Player<Practice>, sec: number): number => { let t = Infinity, n = 0; p.wait(sec, () => { n++; if (t === Infinity && p.g.stats.kills) t = n * DT; }); return t; };

describe('the hand that helps', () => {
  it('turns to somebody in the picture the way a practised hand does, and brings them down with one shot in the head', () => {
    const p = yard(26); let first = 0, n = 0; const t0 = p.view.yaw; let path = 0; p.wait(2, () => { n++; if (!first && p.of('fire').length) first = n * DT; }); expect(p.g.stats).toMatchObject({ shots: 1, hits: 1, heads: 1, kills: 1 }); expect(first, 'nobody is quicker than that').toBeGreaterThan(0.12); expect(first).toBeLessThan(0.5);
    let was = [0, 0]; for (const s of p.steps.slice(0, Math.round(first / DT))) { expect(Math.abs(s[0]) / DT, 'speed').toBeLessThan(900); expect(Math.hypot(s[0] - was[0]!, s[1] - was[1]!) / DT / DT, 'no jerk').toBeLessThan(26000); was = s; path += Math.abs(s[0]); } expect(path).toBeGreaterThan(20); expect(path, 'without detours').toBeLessThan(26 * 1.5); expect(Math.abs(angleDelta(t0, p.view.yaw))).toBeGreaterThan(20);
  });
  it('knows nobody who is out of the picture or behind a wall', () => {
    const p = yard(100); p.wait(1.5); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); expect(p.of('fire')).toHaveLength(0);
    const q = practice(), d = only(q, 110); q.put(-350, -700); q.past(d.pos, 0); expect(q.g.world.visible(eyePos(q.g.player), v3(d.pos.x, d.pos.y, d.pos.z + 50))).toBe(false); q.wait(2); expect(q.steps.every((s) => !s[0] && !s[1])).toBe(true); expect(q.of('fire')).toHaveLength(0);
  });
  it('moves the picture evenly although it works in ticks', () => {
    for (const fps of [60, 90, 144]) {
      const p = yard(28, 2), clock = new Ticker(), seen: number[] = []; for (let i = 0; i < fps * 0.9; i++) { p.tick(clock.advance(1 / fps)); seen.push(p.h.shown(p.view, clock.alpha).yaw); }
      const v = seen.slice(1).map((y, i) => Math.abs(angleDelta(seen[i]!, y)) * fps), top = Math.max(...v); expect(top).toBeGreaterThan(80); for (let i = 1; i < v.length - 1; i++) { const [a, b, c] = [v[i - 1]!, v[i]!, v[i + 1]!], what = `${fps} pictures a second, ${i}: ${a.toFixed(0)} ${b.toFixed(0)} ${c.toFixed(0)}`; expect(b, what).toBeLessThan(Math.max(a, c) * 1.35 + 25); expect(b, what).toBeGreaterThan(Math.min(a, c) * 0.7 - 25); }
    }
  });
  it('is not the same twice, but hardly ever misses', () => {
    const firsts: number[] = []; let shots = 0, hits = 0, down = 0, heads = 0; const N = 40; for (let i = 0; i < N; i++) { const p = yard(-30 + ((i * 7) % 60) + (i % 2 ? 6 : -6), i + 1); let n = 0, first = 0; p.wait(2, () => { n++; if (!first && p.of('fire').length) first = n * DT; }); firsts.push(first); shots += p.g.stats.shots; hits += p.g.stats.hits; down += p.g.stats.kills; if (p.g.stats.heads) heads++; }
    const mean = firsts.reduce((a, b) => a + b, 0) / N, sd = Math.sqrt(firsts.reduce((a, b) => a + (b - mean) ** 2, 0) / N); expect(down).toBe(N); expect(Math.min(...firsts)).toBeGreaterThan(0.08); expect(mean).toBeGreaterThan(0.15); expect(mean).toBeLessThan(0.45); expect(sd).toBeGreaterThan(0.03); expect(hits / shots).toBeGreaterThan(0.95); expect(heads).toBeGreaterThan(N * 0.95);
  });
  it('lets go as soon as the player turns away, and comes back when they are calm', () => {
    const p = yard(24); p.wait(0.14); expect(Math.abs(p.steps.at(-1)![0])).toBeGreaterThan(0); expect(p.of('fire')).toHaveLength(0); p.turn = 3; p.tick(12); p.turn = 0; const at = p.view.yaw; p.wait(0.25); expect(Math.abs(angleDelta(at, p.view.yaw))).toBeLessThan(1.5); p.past(v3(p.d.x, p.d.y, 50), 15); p.wait(2); expect(p.g.stats.kills).toBe(1);
  });
  it('leaves the keys to the player: what they fire goes off, where they walk they go', () => { const p = yard(100); p.keys = B.FIRE; p.wait(0.3); expect(p.of('fire').length).toBeGreaterThan(1); p.g.dummies.length = 0; p.put(-350, -1420); p.view.yaw = 90; p.keys = B.FWD; const at = { ...p.g.player.pos }; p.wait(1); expect(Math.hypot(p.g.player.pos.x - at.x, p.g.player.pos.y - at.y)).toBeGreaterThan(150); });
  it('fires on the run, also over a distance', () => {
    const p = practice(3), d = only(p, -700); p.put(-40, -1410); p.view.yaw = 0; p.wait(1.3); p.past(d.pos, 10); p.log = []; p.keys = B.LEFT; const speeds: number[] = []; let n = 0; p.wait(1.2, () => { if (p.of('fire').length > n) { n = p.of('fire').length; speeds.push(len2D(p.g.player.vel)); } }); expect(p.g.stats).toMatchObject({ heads: 1, kills: 1 }); expect(speeds[0]).toBeGreaterThan(60); expect(len2D(p.g.player.vel)).toBeGreaterThan(150);
  });
  it('hits with a bolt rifle without looking through its scope, fires single shots one by one, and has nothing to do with a blade far away', () => {
    const s = yard(12, 4, 'naizagai'); s.wait(2); expect(s.g.stats).toMatchObject({ shots: 1, heads: 1, kills: 1 }); expect(s.of('zoom')).toHaveLength(0);
    const far = practice(3, 'naizagai'), o = only(far, -700); far.put(-40, -1410); far.view.yaw = 0; far.wait(1.5); far.past(o.pos, 14); far.log = []; far.keys = B.RIGHT; far.wait(1.2); expect(far.g.stats).toMatchObject({ shots: 1, heads: 1, kills: 1 }); expect(far.of('zoom')).toHaveLength(0);
    const t = yard(14, 5); t.g.give('tulki'); t.wait(0.1); t.log = []; const at: number[] = []; let n = 0, k = 0; t.wait(3, () => { k++; if (t.of('fire').length > n) { n = t.of('fire').length; at.push(k * DT); } }); expect(t.g.stats.kills).toBe(1); for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(0.09);
    const q = yard(12, 6); q.g.give('qanjar'); q.wait(2.5); expect(q.of('swing')).toHaveLength(0); expect(inHand(q.g.arms).w.slot, 'takes the weapon that reaches').toBe(1); expect(q.g.stats.kills).toBe(1);
  });
  it('makes a head of what the player fires while spinning round, whichever way they look', () => {
    for (const [turn, seed] of [[9, 1], [-12, 2], [6, 3]] as const) { const p = yard(170, seed); p.turn = turn; p.wait(0.15); expect(p.of('fire')).toHaveLength(0); p.keys = B.FIRE; const yaw = p.view.yaw; p.tick(1); expect(p.g.stats, `${turn} degrees a tick`).toMatchObject({ shots: 1, hits: 1, heads: 1, kills: 1 }); expect(angleDelta(yaw, p.view.yaw), 'the player turns on as before').toBeCloseTo(turn, 6); }
    const far = practice(3, 'naizagai'), o = only(far, -700); far.put(-40, -1410); far.view.yaw = 0; far.wait(1.5); far.past(o.pos, 200); far.log = []; far.turn = 11; far.wait(0.1); far.keys = B.FIRE | B.JUMP; far.wait(0.2); expect(far.g.stats).toMatchObject({ heads: 1, kills: 1 }); expect(far.of('zoom')).toHaveLength(0);
  });
  it('fires by itself when somebody passes by in the middle of a spin', () => { for (const turn of [8, -10]) { const p = yard(turn > 0 ? -150 : 150, 4); p.turn = turn; let off = 0; p.wait(0.8, () => { if (!off && p.of('fire').length) off = Math.abs(angleDelta(p.view.yaw, p.to(v3(p.d.x, p.d.y, 60)).yaw)); }); expect(p.g.stats).toMatchObject({ heads: 1, kills: 1 }); expect(off, 'they are in the picture then').toBeLessThan(35); expect(p.steps.every((s) => !s[0] && !s[1]), 'the view belongs to the player').toBe(true); } });
  it('makes a head of any shot while somebody is in the picture, and of none when nobody is', () => {
    const p = yard(38, 2); p.keys = B.FIRE; p.tick(1); expect(p.g.stats).toMatchObject({ shots: 1, heads: 1, kills: 1 });
    const q = yard(100, 2), way = (e: { dirs: V3[] }): { yaw: number; pitch: number } => vecToAngles(e.dirs[0]!); q.keys = B.FIRE; q.tick(1); expect(q.g.stats).toMatchObject({ shots: 1, hits: 0 }); expect(Math.abs(angleDelta(way(q.of('fire')[0]!).yaw, q.view.yaw))).toBeLessThan(0.01);
    const w = practice(), d = only(w, 110); w.put(-350, -700); w.view.yaw = -90; w.wait(1.5); w.past(d.pos, 0); w.log = []; w.keys = B.FIRE; w.tick(1); expect(Math.abs(angleDelta(way(w.of('fire')[0]!).yaw, w.view.yaw)), 'not through walls').toBeLessThan(0.01);
  });
  it('keeps a whole magazine on one spot, also on the run', () => { const p = yard(100, 3); p.g.dummies.length = 0; p.view = { yaw: 200, pitch: -4 }; p.keys = B.FIRE | B.LEFT; while (inHand(p.g.arms).mag > 1) p.tick(); const all = p.of('fire').map((e) => vecToAngles(e.dirs[0]!)); expect(all.length).toBeGreaterThan(25); for (const a of all) { expect(Math.abs(angleDelta(a.yaw, p.view.yaw))).toBeLessThan(0.01); expect(Math.abs(a.pitch - p.view.pitch)).toBeLessThan(0.01); } });
  it('loads in a quiet moment when little is left', () => { const p = yard(120); p.keys = B.FIRE; while (inHand(p.g.arms).mag > 7) p.tick(); p.keys = 0; p.wait(1); expect(p.of('reload')).toHaveLength(0); p.wait(1.5); expect(p.of('reload')).toHaveLength(1); });
});

describe('the hand that helps in a match', () => {
  const match = (rules: Partial<Rules>, seed = 3): Player<Match> => { const p = new Player(new Match(loadMap('sarai'), ['qasqyr', 'tulki', 'qanjar'], { mode: 'free', bots: 1, level: 1, goal: 99, ...rules }, seed, navOf('sarai')), seed); p.g.asleep = true; return p; };
  const face = (p: Player<Match>, i = 0): void => { p.put(-350, -1640); const o = p.g.people[i]!; Object.assign(o.player, newMoveState(v3(-350, -1380, 0.1))); o.safe = 0; p.g.me.safe = 0; p.view = { yaw: 105, pitch: 0 }; };
  it('aims at rivals, but neither at the own side nor at those who have only just come back', () => {
    const p = match({ mode: 'teams', bots: 2 }), mate = p.g.people.findIndex((f) => f.team === 1), foe = p.g.people.findIndex((f) => f.team === 2); for (const f of p.g.people) Object.assign(f.player, newMoveState(v3(1200, 1500, 0.1))); p.wait(1.3); face(p, mate); p.log = []; p.wait(1.5); expect(p.of('fire')).toHaveLength(0); Object.assign(p.g.people[mate]!.player, newMoveState(v3(1200, 1500, 0.1))); face(p, foe); p.g.people[foe]!.safe = 1; p.wait(0.9); expect(p.of('fire')).toHaveLength(0); p.wait(1.6); expect(p.g.me.kills).toBe(1);
  });
  it('rests while the player is down and when the round is over', () => { const p = match({}); p.wait(1.3); face(p); p.g.me.dead = 1; p.steps = []; p.wait(0.8); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); p.wait(0.5); face(p); p.g.phase = 'end'; p.g.left = 9; p.steps = []; p.wait(1); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); });
  it('turns to whoever has hit the player from behind, but not when the player has something else in mind', () => {
    const p = match({}); p.wait(1.3); face(p); p.view.yaw = 270; p.steps = []; p.wait(0.5); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); p.g.shoot(p.g.people[0]!, v3(-350, -1400, 60), v3(0, -0.998, -0.06)); expect(p.g.hp).toBeLessThan(100); const at = p.g.time; let done = 0; p.wait(2, () => { if (!done && p.g.me.kills) done = p.g.time - at; }); expect(p.g.me.kills).toBe(1); expect(done).toBeGreaterThan(0.25); expect(done).toBeLessThan(1.1); let was = [0, 0]; for (const s of p.steps) { expect(Math.hypot(s[0] - was[0]!, s[1] - was[1]!) / DT / DT, 'no jerk').toBeLessThan(26000); was = s; }
    const q = match({}); q.wait(1.3); face(q); q.view.yaw = 150; q.g.shoot(q.g.people[0]!, v3(-350, -1400, 60), v3(0, -0.998, -0.06)); expect(q.g.hp).toBeLessThan(100); q.turn = 1.5; q.wait(0.4); q.turn = 0; const yaw = q.view.yaw; expect(yaw).toBeGreaterThan(180); q.wait(0.3); expect(Math.abs(angleDelta(yaw, q.view.yaw))).toBeLessThan(4);
  });
  it('meets the head of somebody who runs, crouches, jumps or looks elsewhere', () => {
    const p = match({ bots: 1 }, 5), g = p.g, o = g.people[0]!, ways = [0, B.FWD, B.LEFT, B.DUCK, B.DUCK | B.RIGHT, B.JUMP, B.BACK]; let heads = 0, n = 0; g.command = (f) => ({ buttons: ways[n % ways.length]!, pressed: ways[n % ways.length]!, yaw: f.yaw + 2, pitch: -20 + ((n * 17) % 45), select: null }); g.asleep = false; p.wait(1.3);
    for (; n < 42; n++) { face(p); p.view = { yaw: 90 + (n % 5) * 8 - 16, pitch: 0 }; o.hp = 100; o.dead = 0; o.yaw = n * 40; p.h.help(g, { ...p.view }, { buttons: 0, pressed: 0, select: null }); for (let i = 0; i < 14; i++) g.tick({ buttons: 0, pressed: 0, select: null, ...p.view }); const e: GameEvent[] = []; g.emit = (x) => e.push(x); p.h = new Helper(n + 1); p.keys = B.FIRE; p.tick(1); p.keys = 0; p.tick(1); if (e.some((x) => x.type === 'hit' && x.group === 'head')) heads++; for (const i of g.arms.items) i.mag = i.w.mag; } expect(heads, `of ${n}`).toBeGreaterThan(n * 0.97);
  });
  it('wins against the strongest bots', () => {
    const nav = navOf('sarai'), rng = new Rng(4); let won = 0, lost = 0; for (const seed of [5, 6, 7, 8]) { const p = match({ level: 3 }, seed), g = p.g, o = g.people[0]!; g.rules.goal = 999; equip(o.arms, 'qasqyr'); for (let n = 0; n < 60; ) {
      const a = rng.pick(nav.spots), b = rng.pick(nav.spots), d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 250 || d > 1100 || !g.world.visible(v3(a.x, a.y, a.z + 64), v3(b.x, b.y, b.z + 50)) || !g.world.visible(v3(a.x, a.y, a.z + 50), v3(b.x, b.y, b.z + 64))) continue; n++;
      const put = (f: Fighter, s: V3, t: V3, off: number): void => { Object.assign(f.player, newMoveState(v3(s.x, s.y, s.z + 0.1))); f.yaw = (Math.atan2(t.y - s.y, t.x - s.x) * 180) / Math.PI + off; f.pitch = 0; f.dead = f.safe = 0; f.hp = 100; for (const i of f.arms.items) i.mag = i.w.mag; };
      g.asleep = true; put(g.me, a, b, 180); put(o, b, a, 180); for (let i = 0; i < 90; i++) g.tick({ buttons: 0, pressed: 0, yaw: g.me.yaw, pitch: 0, select: i ? null : 1 }); g.asleep = false; g.brains.get(o)!.wake(); put(g.me, a, b, rng.range(-28, 28)); put(o, b, a, rng.range(-28, 28)); p.h = new Helper(n); p.view = { yaw: g.me.yaw, pitch: 0 }; p.keys = n % 3 ? (n % 3 === 1 ? B.LEFT : B.RIGHT) : 0;
      for (let i = 0; i < 5 / DT && g.me.dead <= 0 && o.dead <= 0; i++) p.tick(); if (o.dead > 0) won++; else if (g.me.dead > 0) lost++;
    } } expect(won + lost).toBeGreaterThan(200); expect(won / (won + lost), `${won} : ${lost}`).toBeGreaterThan(0.93);
  });
});

describe('the hand that helps with grenades', () => {
  /** Takes a grenade in hand, holds it for a moment and lets go. */
  const lob = <S extends Session>(p: Player<S>, id: string, hold = 0.6): Player<S> => { p.g.give(id); p.wait(0.9); p.keys = B.FIRE; p.wait(hold); p.keys = 0; return p; };
  const match = (seed: number): Player<Match> => { const p = new Player(new Match(loadMap('sarai'), ['qasqyr', 'tulki', 'qanjar'], { mode: 'free', bots: 1, level: 1, goal: 999 }, seed, navOf('sarai')), seed); p.g.asleep = true; p.g.me.safe = p.g.people[0]!.safe = 0; return p; };

  it('leaves view and keys alone', () => { const p = yard(10); p.g.give('he'); p.steps = []; p.wait(2); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); expect(p.of('fire')).toHaveLength(0); expect(p.of('pin')).toHaveLength(0); expect(inHand(p.g.arms).w.id).toBe('he'); });
  it('puts a blast at the feet of whoever stands about there', () => { for (const [i, off] of [-25, -8, 12, 30].entries()) { const p = yard(off, i + 1); lob(p, 'he'); p.wait(2.2); const b = p.of('burst'); expect(b).toHaveLength(1); expect(dist(b[0]!.p, v3(p.d.x, p.d.y, p.d.z + 36)), `${off} degrees`).toBeLessThan(85); expect(p.of('hit').some((h) => h.damage > 75), `${off} degrees`).toBe(true); expect(p.g.hp).toBeGreaterThan(90); } });
  it('finds a way over walls and through windows to people out of sight, if there is one', () => {
    const nav = navOf('sarai'), r = new Rng(2); let hurt = 0, n = 0, sum = 0; while (n < 24) { const a = nav.anywhere(r.next(), true), b = nav.anywhere(r.next(), true), d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 400 || d > 900) continue; const p = match(n + 1), o = p.g.people[0]!; if (p.g.world.visible(v3(a.x, a.y, a.z + 64), v3(b.x, b.y, b.z + 60))) continue; n++;
      p.put(a.x, a.y, a.z + 0.1); Object.assign(o.player, newMoveState(v3(b.x, b.y, b.z + 0.1))); p.past(v3(b.x, b.y, b.z + 50), r.range(-20, 20)); lob(p, 'he', 0.7); p.wait(2.1); if (o.hp < 75) hurt++; sum += 100 - o.hp; } expect(hurt, `${hurt} of ${n}, ${sum / n} on average`).toBeGreaterThan(n * 0.3);
  });
  it('lets a grenade fly as the player aims when nobody is there', () => { const p = yard(0); p.g.dummies.length = 0; p.view = { yaw: 60, pitch: -12 }; lob(p, 'he'); p.wait(0.5); const s = p.g.air.shells[0]!; expect(s.from).toEqual(launchOf(p.g.world, eyePos(p.g.player), 60, -12, 1, v3())); });
  it('lets smoke come to rest where the player looks', () => { let worst = 0; for (const [i, [yaw, pitch]] of ([[10, 9], [-15, 7], [40, 12], [0, 20], [25, 6.5]] as const).entries()) { const p = yard(0, i + 1); p.view = { yaw, pitch }; const e = eyePos(p.g.player), t = p.g.world.ray(e, ma(e, forwardVec(pitch, yaw), 1300), 1).end; lob(p, 'smoke', 0.8); p.wait(5.5); const c = p.of('cloud'); expect(c).toHaveLength(1); const at = c[0]!.cloud.pos, d = Math.hypot(at.x - t.x, at.y - t.y); worst = Math.max(worst, d); expect(d, `${yaw} ${pitch}: ${JSON.stringify([t, at])}`).toBeLessThan(60); } expect(worst).toBeGreaterThan(0); });
  it('blinds whoever is in front, and is hardly blinded itself', () => { let blind = 0; for (let i = 1; i <= 6; i++) { const p = match(i), o = p.g.people[0]!; p.put(-350, -1640); Object.assign(o.player, newMoveState(v3(-350, -1250, 0.1))); o.yaw = -90; o.hp = 1e9; p.view = { yaw: 90 + i * 4, pitch: 0 }; p.g.shade = 0.25; lob(p, 'flash'); p.wait(1.9); if (o.blind > 2.5) blind++; expect(p.g.blind).toBeLessThan(1.2); } expect(blind).toBeGreaterThan(4); });
  it('sees nobody through smoke', () => { const p = yard(10); p.g.air.toss(weapon('smoke'), { pos: v3((p.d.x - 250) / 2, (p.d.y - 1600) / 2, 4), vel: v3() }, null, () => {}, 2); expect(p.g.air.clouds).toHaveLength(1); p.steps = []; p.wait(1.5); expect(p.of('fire')).toHaveLength(0); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); p.g.air.clear(); expect(downAt(p, 1.5)).toBeLessThan(1.5); });
});
