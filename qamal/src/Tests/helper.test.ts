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

/** Somebody who has signed in, with a hand of their own on the glass. */
class Player<S extends Session> {
  readonly g: S; h: Helper; log: GameEvent[] = []; view = { yaw: 90, pitch: 0 }; /** What the player holds down. */ keys = 0; /** What the player turns in every tick. */ turn = 0; steps: [number, number][] = []; private prev = 0;
  constructor(g: S, seed = 1) { this.g = g; this.h = new Helper(seed); g.emit = (e) => { this.log.push(e); }; }
  tick(n = 1, each: () => void = () => {}): this { for (let i = 0; i < n; i++) { this.view.yaw += this.turn; const c: Keys = { buttons: this.keys, pressed: this.keys & ~this.prev, select: null }; this.prev = this.keys; this.h.help(this.g, this.view, c); this.steps.push([...this.h.step]); this.g.tick({ ...c, ...this.view }); each(); } return this; }
  wait(sec: number, each?: () => void): this { return this.tick(Math.ceil(sec / DT), each); }
  /** A thumb touches the button for fire and leaves it again. */
  tap(sec = 0.07, each?: () => void): this { const { keys } = this; this.keys |= B.FIRE; this.wait(sec, each); this.keys = keys & ~B.FIRE; return this; }
  put(x: number, y: number, z = 1): this { Object.assign(this.g.player, newMoveState(v3(x, y, z))); return this; }
  to(p: V3): { yaw: number; pitch: number } { const e = eyePos(this.g.player); return vecToAngles(v3(p.x - e.x, p.y - e.y, p.z - e.z)); }
  /** Looks past a point: `off` degrees to the left of it. */
  past(p: V3, off: number): this { const a = this.to(p); this.view.yaw = a.yaw + off; this.view.pitch = 0; Reflect.set(this.h, 'mine', null); return this; } // put there, not turned there
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e) => e.type === t) as never; }
  /** The hand has not touched the view since the last look. */
  get still(): boolean { return this.steps.every((s) => !s[0] && !s[1]); }
}
/** Angle between the middle of the picture, which the kick of the weapon moves too, and the way of a bullet. */
const beside = (p: Player<Session>, d: V3, punch: readonly number[]): number => { const a = vecToAngles(d); return Math.hypot(angleDelta(p.view.yaw + punch[1]!, a.yaw), a.pitch - (p.view.pitch - punch[0]!)); };
const practice = (seed = 1, primary = 'qasqyr'): Player<Practice> => new Player(new Practice(loadMap('sarai'), [primary, 'tulki', 'qanjar'], seed), seed);
/** Takes away every dummy but one. */
const only = (p: Player<Practice>, x: number, y?: number): Dummy => { const all = p.g.dummies, d = all.find((o) => !o.spot.to && o.spot.x === x && (y === undefined || o.spot.y === y))!; all.splice(0, all.length, d); return d; };
/** In the yard of the attackers, `off` degrees beside the dummy that stands there; the weapon is ready, nobody else is in the picture. */
const yard = (off: number, seed = 1, primary?: string): Player<Practice> & { d: V3 } => { const p = practice(seed, primary), d = only(p, 110); p.put(-250, -1600); p.view.yaw = -90; p.wait(1.5); p.past(v3(d.pos.x, d.pos.y, 50), off).wait(0.3); expect(p.of('fire')).toHaveLength(0); p.log = []; p.steps = []; return Object.assign(p, { d: d.pos }); };

describe('the hand that helps', () => {
  it('does nothing by itself: it turns nowhere, fires nothing, loads nothing and changes no weapon', () => {
    for (const off of [0, 3, -12]) { const p = yard(off); inHand(p.g.arms).mag = 4; const yaw = p.view.yaw; p.wait(3); expect(p.still, `${off} degrees`).toBe(true); expect(p.view).toEqual({ yaw, pitch: 0 }); for (const t of ['fire', 'reload', 'draw'] as const) expect(p.of(t)).toHaveLength(0); }
    const k = yard(4); k.g.give('qanjar'); k.wait(0.9); k.log = []; k.steps = []; k.wait(2); expect(inHand(k.g.arms).w.id).toBe('qanjar'); expect(k.of('draw')).toHaveLength(0);
    const s = yard(-150, 4); s.turn = 8; s.wait(2); expect(s.of('fire'), 'nor in a spin').toHaveLength(0); expect(s.still).toBe(true);
  });
  it('goes the last bit to somebody like a practised hand when the player fires, and the shot goes off when it is there', () => {
    for (const [off, seed] of [[3, 1], [8, 2], [-13, 3], [17, 5]] as const) {
      const p = yard(off, seed), t0 = p.view.yaw; let n = 0, first = 0, gap = 0, path = 0; const each = (): void => { n++; if (first || !p.of('fire').length) return; first = n * DT; gap = beside(p, p.of('fire')[0]!.dirs[0]!, [0, 0]); }; p.tap(0.07, each).wait(0.6, each); const what = `${off} degrees, seed ${seed}`;
      expect(p.g.stats.shots, what).toBe(1); expect(p.g.stats.hits, what).toBe(1); expect(first, what).toBeGreaterThan(0.02); expect(first, what).toBeLessThan(0.21); expect(gap, 'the bullet flies where the view points').toBeLessThan(0.6);
      let was = [0, 0]; for (const s of p.steps) { expect(Math.abs(s[0]) / DT, 'speed').toBeLessThan(900); expect(Math.hypot(s[0] - was[0]!, s[1] - was[1]!) / DT / DT, `no jerk, ${what}`).toBeLessThan(28000); was = s; path += Math.abs(s[0]); } expect(path, 'without detours').toBeLessThan(Math.abs(off) * 1.4 + 1.5); expect(Math.abs(angleDelta(t0, p.view.yaw))).toBeGreaterThan(Math.abs(off) * 0.6 - 1); expect(p.steps.slice(-16).every((s) => !s[0] && !s[1]), 'and rests again').toBe(true);
    }
  });
  it('is good, but no machine: not every shot hits, and not every hit is a head', () => {
    const N = 160, firsts: number[] = []; let hits = 0, heads = 0, down = 0; for (let i = 0; i < N; i++) { const p = yard((i % 2 ? 1 : -1) * (1 + ((i * 7) % 15)), i + 1); let n = 0, first = 0; const each = (): void => { n++; if (!first && p.of('fire').length) first = n * DT; }; p.tap(0.07, each).wait(0.4, each); firsts.push(first); hits += Math.min(1, p.g.stats.hits); heads += Math.min(1, p.g.stats.heads); down += p.g.stats.kills; }
    const mean = firsts.reduce((a, b) => a + b, 0) / N, sd = Math.sqrt(firsts.reduce((a, b) => a + (b - mean) ** 2, 0) / N), what = `${hits} hits and ${heads} heads of ${N}, ${mean.toFixed(3)} ± ${sd.toFixed(3)} s`; expect(hits / N, what).toBeGreaterThan(0.86); expect(hits, what).toBeLessThan(N); expect(heads / N, what).toBeGreaterThan(0.5); expect(heads / N, what).toBeLessThan(0.85); expect(down, what).toBe(heads); expect(mean, what).toBeLessThan(0.14); expect(sd, what).toBeGreaterThan(0.012);
  });
  it('leaves everybody alone who is far from the middle of the picture, behind a wall or in smoke: then a shot goes where the player looks', () => {
    const straight = (p: Player<Practice>, what: string): void => { p.log = []; p.steps = []; p.tap().wait(0.5); expect(p.still, what).toBe(true); expect(p.g.stats, what).toMatchObject({ shots: 1, hits: 0 }); expect(beside(p, p.of('fire')[0]!.dirs[0]!, [0, 0]), what).toBeLessThan(0.3); };
    straight(yard(34), 'beside'); straight(yard(-60), 'far beside'); straight(yard(180), 'behind the player');
    const w = practice(), d = only(w, 110); const nav = navOf('sarai'), r = new Rng(1), dark = (s: V3): boolean => { const l = Math.hypot(s.x - d.pos.x, s.y - d.pos.y), e = v3(s.x, s.y, s.z + 64); return l > 400 && l < 900 && [40, 50, 65].every((z) => !w.g.world.visible(e, v3(d.pos.x, d.pos.y, d.pos.z + z))); }; let at = nav.anywhere(r.next(), true); while (!dark(at)) at = nav.anywhere(r.next(), true); w.put(at.x, at.y, at.z + 0.1); w.view.yaw = -90; w.wait(1.5); w.past(d.pos, 0).wait(0.3); expect(w.g.world.visible(eyePos(w.g.player), v3(d.pos.x, d.pos.y, d.pos.z + 50))).toBe(false); straight(w, 'behind a wall');
    const p = yard(5); p.g.air.toss(weapon('smoke'), { pos: v3((p.d.x - 250) / 2, (p.d.y - 1600) / 2, 4), vel: v3() }, null, () => {}, 2); expect(p.g.air.clouds).toHaveLength(1); p.wait(1.2); p.log = []; p.steps = []; p.tap().wait(0.5); expect(p.still, 'smoke').toBe(true); expect(p.of('fire')).toHaveLength(1);
  });
  it('fires at once, a shot for every tap, when nobody is there', () => { const p = yard(120); p.g.dummies.length = 0; let n = 0; for (let i = 0; i < 6; i++) { p.keys = B.FIRE; p.tick(1); n++; expect(p.of('fire')).toHaveLength(n); p.tick(3); p.keys = 0; p.wait(0.2); expect(p.of('fire')).toHaveLength(n); } });
  it('is as blind as the player', () => { const p = yard(6); p.g.blind = 2; p.tap().wait(0.5); expect(p.still).toBe(true); expect(p.g.stats).toMatchObject({ shots: 1, hits: 0 }); });
  it('does not move the view when the weapon cannot fire', () => { const p = yard(8); inHand(p.g.arms).mag = 5; p.keys = B.RELOAD; p.tick(1); p.keys = 0; p.wait(0.3); expect(p.of('reload')).toHaveLength(1); p.steps = []; p.tap(0.2).wait(0.3); expect(p.still).toBe(true); expect(p.of('fire')).toHaveLength(0); const k = yard(8); k.g.give('qanjar'); k.wait(1); k.steps = []; k.tap().wait(0.4); expect(k.still).toBe(true); expect(k.of('swing')).toHaveLength(1); });
  it('moves the picture evenly although it works in ticks', () => {
    for (const fps of [60, 90, 144]) {
      const p = yard(16, 2), clock = new Ticker(), seen: number[] = []; p.keys = B.FIRE; for (let i = 0; i < fps * 0.5; i++) { p.tick(clock.advance(1 / fps)); if (p.of('fire').length) break; seen.push(p.h.shown(p.view, clock.alpha).yaw); }
      const v = seen.slice(1).map((y, i) => Math.abs(angleDelta(seen[i]!, y)) * fps), top = Math.max(...v); expect(top).toBeGreaterThan(60); for (let i = 1; i < v.length - 1; i++) { const [a, b, c] = [v[i - 1]!, v[i]!, v[i + 1]!], what = `${fps} pictures a second, ${i}: ${a.toFixed(0)} ${b.toFixed(0)} ${c.toFixed(0)}`; expect(b, what).toBeLessThan(Math.max(a, c) * 1.35 + 35); expect(b, what).toBeGreaterThan(Math.min(a, c) * 0.7 - 35); }
    }
  });
  it('lets go as soon as the player turns away', () => { const p = yard(14); p.keys = B.FIRE; p.wait(0.05); expect(Math.abs(p.steps.at(-1)![0])).toBeGreaterThan(0); p.turn = 4; p.tick(12); p.turn = 0; p.tick(2); const at = p.view.yaw; p.wait(0.2); expect(Math.abs(angleDelta(at, p.view.yaw))).toBeLessThan(1); expect(Math.abs(angleDelta(at, p.to(v3(p.d.x, p.d.y, 60)).yaw))).toBeGreaterThan(30); });
  it('takes another pull of the trigger for a new wish, also right after the player has turned away', () => { const p = yard(14); p.keys = B.FIRE; p.wait(0.05); p.turn = 4; p.tick(4); p.turn = 0; p.keys = 0; p.tick(2); p.log = []; p.steps = []; p.past(v3(p.d.x, p.d.y, 50), -8); p.tap().wait(0.3); expect(p.still).toBe(false); expect(p.of('hit').length).toBeGreaterThan(0); });
  it('means nobody outside the picture of a scope', () => {
    const look = (off: number, seed = 3): Player<Practice> => { const p = yard(off, seed, 'naizagai'); p.keys = B.ALT; p.tick(2); p.keys = 0; p.wait(0.5); expect(p.g.arms.zoom).toBe(1); const h = p.to(v3(p.d.x, p.d.y, p.d.z + 60)); p.view.pitch = h.pitch; Reflect.set(p.h, 'mine', null); p.wait(0.3); p.steps = []; p.log = []; p.tap().wait(0.3); return p; };
    const out = look(16); expect(out.still).toBe(true); expect(out.g.stats).toMatchObject({ shots: 1, hits: 0 }); let hits = 0; for (let seed = 1; seed <= 8; seed++) { const near = look(6, seed); expect(near.still).toBe(false); expect(near.g.stats.shots).toBe(1); hits += near.g.stats.hits; expect(beside(near, near.of('fire')[0]!.dirs[0]!, [0, 0]), 'in a scope one sees where a bullet goes').toBeLessThan(0.22); } expect(hits).toBeGreaterThan(5);
  });
  it('leaves the keys to the player: where they walk they go, what they hold down goes on firing', () => { const p = yard(100); p.keys = B.FIRE; p.wait(0.5); expect(p.of('fire').length).toBeGreaterThan(3); p.g.dummies.length = 0; p.put(-350, -1420); p.view.yaw = 90; p.keys = B.FWD; const at = { ...p.g.player.pos }; p.wait(1); expect(Math.hypot(p.g.player.pos.x - at.x, p.g.player.pos.y - at.y)).toBeGreaterThan(150); });
  it('hits with a bolt rifle without looking through its scope, one shot for a tap', () => {
    let down = 0; for (let i = 1; i <= 20; i++) { const s = yard(i % 2 ? 10 : -7, i, 'naizagai'); s.tap().wait(0.6); expect(s.g.stats.shots).toBe(1); expect(s.of('zoom')).toHaveLength(0); down += s.g.stats.kills; } expect(down).toBeGreaterThan(16);
    down = 0; for (let i = 1; i <= 20; i++) { const far = practice(i, 'naizagai'), o = only(far, -700); far.put(-40, -1410); far.view.yaw = 0; far.wait(1.5); far.past(o.pos, 9).wait(0.3); far.keys = B.RIGHT; far.wait(0.25).tap().wait(0.5); expect(far.g.stats.shots).toBe(1); down += far.g.stats.kills; } expect(down, 'on the run and far away it is luck as well').toBeGreaterThan(9);
  });
  it('fires a pistol once for every tap and brings somebody down with a few', () => { let down = 0, shots = 0; const N = 24; for (let i = 1; i <= N; i++) { const t = yard(9, i + 40); t.g.give('tulki'); t.wait(0.9); t.log = []; let taps = 0; while (!t.g.stats.kills && taps < 8) { t.tap().wait(0.13); taps++; } expect(t.of('fire').length).toBeLessThanOrEqual(taps); down += t.g.stats.kills; shots += taps; } expect(down).toBe(N); expect(shots / N, `${shots} taps for ${N}`).toBeGreaterThan(1.1); expect(shots / N).toBeLessThan(3); });
  it('lets a shot out of a spin wait for the moment in which somebody comes by', () => {
    let hits = 0, n = 0; for (const turn of [7, -9, 11]) for (let seed = 1; seed <= 8; seed++) { const p = yard(turn > 0 ? -130 : 130, seed); p.turn = turn; p.wait(0.1); const e = turn * 5; p.view.yaw = p.to(p.d).yaw - Math.sign(turn) * 90 - e; Reflect.set(p.h, 'mine', { ...p.view }); let off = Infinity; const each = (): void => { if (off === Infinity && p.of('fire').length) off = Math.abs(angleDelta(p.view.yaw, p.to(v3(p.d.x, p.d.y, 60)).yaw)); }; p.wait(0.06); p.tap(0.07, each).wait(0.4, each); n++; hits += Math.min(1, p.g.stats.hits); expect(p.g.stats.shots).toBe(1); expect(off, `${turn} degrees a tick, seed ${seed}`).toBeLessThan(13); expect(p.still, 'the view belongs to the player').toBe(true); }
    expect(hits / n, `${hits} of ${n}`).toBeGreaterThan(0.75);
    let caught = 0; for (let seed = 1; seed <= 10; seed++) { const p = yard(-60, seed); p.turn = 7; p.wait(0.05); p.keys = B.FIRE; p.tick(3); p.turn = 0; p.keys = 0; p.wait(0.5); expect(p.g.stats.shots, 'a spin that stops short').toBe(1); caught += p.g.stats.hits; } expect(caught, `${caught} of 10`).toBeGreaterThan(6);
    const q = yard(120, 2); q.turn = 8; q.wait(0.2); q.keys = B.FIRE; q.tick(1); expect(q.of('fire'), 'nobody on the way').toHaveLength(1); expect(q.g.stats.hits).toBe(0); expect(beside(q, q.of('fire')[0]!.dirs[0]!, [0, 0])).toBeLessThan(1.2);
  });
  it('takes a quick turn that goes a little too far for what it is', () => { let hits = 0; for (let seed = 1; seed <= 12; seed++) { const side = seed % 2 ? 1 : -1, p = yard(-30 * side, seed); p.turn = 7 * side; p.tick(4); p.keys = B.FIRE; p.tick(1); p.turn = 0; p.tick(4); p.keys = 0; p.wait(0.4); expect(p.g.stats.shots).toBe(1); hits += p.g.stats.hits; } expect(hits, `${hits} of 12`).toBeGreaterThan(8); });
  it('aims at what can be seen of somebody, and stays with that', () => { const p = yard(6, 2); (p.g.air as { sees: unknown }).sees = (_: V3, b: V3) => b.z < p.d.z + 55; p.g.dummies[0]!.hp = 1e9; p.keys = B.FIRE; p.wait(1.2); const all = p.of('hit'); expect(all.length).toBeGreaterThan(5); expect(all.filter((h) => h.group === 'head')).toHaveLength(0); });
  it('keeps a magazine together, but not in one hole, and less so on the run', () => {
    const spread = (keys: number): number => { const p = yard(100, 3); p.g.dummies.length = 0; p.view = { yaw: 200, pitch: -4 }; p.keys = keys; p.wait(0.4); p.keys |= B.FIRE; let punch = [0, 0], n = 0, sum = 0, top = 0; while (inHand(p.g.arms).mag > 1) { punch = [...p.g.arms.punch]; const k = p.of('fire').length; p.tick(); const all = p.of('fire'); if (all.length > k) { const b = beside(p, all.at(-1)!.dirs[0]!, punch); n++; sum += b * b; top = Math.max(top, b); } } expect(n).toBeGreaterThan(25); expect(top).toBeLessThan(2); return Math.sqrt(sum / n); };
    const still = spread(0), run = spread(B.LEFT); expect(still, `${still}`).toBeGreaterThan(0.05); expect(still).toBeLessThan(0.35); expect(run, `${run}`).toBeGreaterThan(still * 1.5); expect(run).toBeLessThan(0.9);
  });
});

describe('the hand that helps in a match', () => {
  const match = (rules: Partial<Rules>, seed = 3): Player<Match> => { const p = new Player(new Match(loadMap('sarai'), ['qasqyr', 'tulki', 'qanjar'], { mode: 'free', bots: 1, level: 1, goal: 99, ...rules }, seed, navOf('sarai')), seed); p.g.asleep = true; return p; };
  const face = (p: Player<Match>, i = 0): void => { p.put(-350, -1640); const o = p.g.people[i]!; Object.assign(o.player, newMoveState(v3(-350, -1380, 0.1))); o.safe = 0; p.g.me.safe = 0; p.view = { yaw: 98, pitch: 0 }; Reflect.set(p.h, 'mine', null); };
  it('aims at rivals, but neither at the own side nor at those who have only just come back', () => {
    const p = match({ mode: 'teams', bots: 2 }), mate = p.g.people.findIndex((f) => f.team === 1), foe = p.g.people.findIndex((f) => f.team === 2), away = (i: number): void => { Object.assign(p.g.people[i]!.player, newMoveState(v3(1200, 1500, 0.1))); }; away(mate); away(foe); p.wait(1.3); face(p, mate); p.wait(0.3); p.steps = []; p.tap().wait(0.4); expect(p.still, 'the own side').toBe(true); away(mate); face(p, foe); p.g.people[foe]!.safe = 9; p.wait(0.3); p.steps = []; p.tap().wait(0.4); expect(p.still, 'only just back').toBe(true); p.g.people[foe]!.safe = 0; p.wait(0.3); p.tap().wait(0.4); expect(p.still).toBe(false);
  });
  it('rests while the player is down and when the round is over', () => { const p = match({}); p.wait(1.3); face(p); p.g.me.dead = 1; p.steps = []; p.tap(0.5).wait(0.3); expect(p.still).toBe(true); p.wait(0.5); face(p); p.g.phase = 'end'; p.g.left = 9; p.steps = []; p.tap(0.5).wait(0.5); expect(p.still).toBe(true); });
  it('does not turn to whoever has hit the player from behind', () => { const p = match({}); p.wait(1.3); face(p); p.view.yaw = 270; p.wait(0.3); p.steps = []; p.g.shoot(p.g.people[0]!, v3(-350, -1400, 60), v3(0, -0.998, -0.06)); expect(p.g.hp).toBeLessThan(100); p.wait(1.5); expect(p.still).toBe(true); });
  it('stays with somebody who runs as long as the trigger is held, misses now and then, and lets go with it', () => {
    let shots = 0, hits = 0, down = 0, slow = 0; const N = 24; for (let i = 0; i < N; i++) {
      const p = match({ bots: 1 }, i + 1), g = p.g, o = g.people[0]!; let n = 0; g.command = () => { n++; const b = Math.floor(n / 45) % 2 ? B.LEFT : B.RIGHT; return { buttons: b, pressed: 0, yaw: -90, pitch: 0, select: null }; }; g.asleep = false; p.wait(1.3); face(p); Object.assign(o.player, newMoveState(v3(-350 + (i % 3) * 20, -1240, 0.1))); o.hp = 100; p.past(o.player.pos, i % 2 ? 7 : -5).wait(0.3); p.past(o.player.pos, i % 2 ? 7 : -5); p.log = []; g.arms.shots = 0; p.keys = B.FIRE; let t = 0; while (g.me.kills < 1 && t < 2) { p.tick(1); t += DT; } p.keys = 0; down += g.me.kills; slow = Math.max(slow, t); shots += p.of('fire').length; hits += p.of('hit').length; p.wait(0.4); p.steps = []; p.wait(0.5); expect(p.still).toBe(true);
    } const what = `${hits} of ${shots} shots, ${down} down, the last after ${slow.toFixed(2)} s`; expect(down, what).toBe(N); expect(slow, what).toBeLessThan(1.4); expect(hits / shots, what).toBeGreaterThan(0.5); expect(hits / shots, what).toBeLessThan(0.97);
  });
  it('lets go when the player is all at once somewhere else, as at the start of a round', () => {
    const p = yard(14); p.keys = B.FIRE; p.tick(4); expect(p.still, 'on the way to somebody').toBe(false); p.put(2 * p.d.x + 250, 2 * p.d.y + 1600); expect(p.g.world.visible(eyePos(p.g.player), v3(p.d.x, p.d.y, 60)), 'in sight from there too').toBe(true); expect(Math.abs(angleDelta(p.view.yaw, p.to(v3(p.d.x, p.d.y, 60)).yaw)), 'but behind').toBeGreaterThan(150); p.steps = []; p.tick(16); expect(p.still).toBe(true);
  });
  it('needs a breath before it goes on to the next one', () => {
    const p = match({ bots: 2 }, 4), [a, b] = p.g.people as [Fighter, Fighter]; p.wait(1.3); face(p, 0); Object.assign(b.player, newMoveState(v3(-300, -1380, 0.1))); b.safe = 0; p.view.yaw = 92; p.wait(0.3); p.keys = B.FIRE; let t = 0; while (a.dead <= 0 && b.dead <= 0 && t < 2) { p.tick(1); t += DT; } expect(p.g.me.kills).toBe(1); p.steps = []; p.wait(0.09); expect(p.still, 'nobody is that quick').toBe(true); let more = 0; while (p.g.me.kills < 2 && more < 2) { p.tick(1); more += DT; } expect(p.g.me.kills).toBe(2);
  });
  it('does nothing that has not been asked for, whatever the player does', () => {
    const bad: string[] = [], must = (yes: boolean, what: string): void => { if (!yes) bad.push(what); };
    for (const [i, id] of ['sarai', 'tortbaq', 'taraz'].entries()) {
      const g = new Match(loadMap(id), ['naizagai', 'tulki', 'qanjar', 'he', 'smoke'], { mode: i === 1 ? 'teams' : 'free', bots: 9, level: 0, goal: 999 }, i + 5, navOf(id)), h = new Helper(i + 1), r = new Rng(i + 9), view = { yaw: 90, pitch: 0 }, nav = navOf(id); let keys = 0, prev = 0, turn = 0, tilt = 0, asked = -9, t = 0, helped = 0, fired = 0; g.emit = (e) => { if (e.type === 'fire') { fired++; must(t - asked < 0.45, `${id} ${t}: a shot that nobody wanted`); } };
      for (const w of [['qasqyr', 'naizagai', 'ara', 'tulki'], ['ayu', 'tarlan', 'aibalta', 'bura'], ['sunqar', 'jebe', 'saryshaian', 'torgai']][i]!) for (let n = 0; n < 18 / DT; n++) {
        t += DT; if (n === 0) g.give(w);
        // now and then the player finds themselves before somebody
        if (n % 96 === 48 && g.dead <= 0) for (let k = 0; k < 60; k++) { const s = nav.anywhere(r.next(), true), o = r.pick(g.people).player.pos, l = Math.hypot(o.x - s.x, o.y - s.y); if (l < 150 || l > 900 || !g.world.visible(v3(s.x, s.y, s.z + 64), v3(o.x, o.y, o.z + 60))) continue; Object.assign(g.player, newMoveState(v3(s.x, s.y, s.z + 0.1))); view.yaw = (Math.atan2(o.y - s.y, o.x - s.x) * 180) / Math.PI + r.gauss() * 14; view.pitch = 0; Reflect.set(h, 'mine', null); break; } if (r.chance(0.04)) turn = r.chance(0.4) ? 0 : r.gauss() * 4; if (r.chance(0.04)) tilt = r.chance(0.6) ? -view.pitch * 0.05 : r.gauss() * 0.5; if (r.chance(0.05)) keys = (keys & ~(B.FWD | B.LEFT | B.RIGHT | B.JUMP | B.RELOAD | B.ALT)) | (r.chance(0.7) ? B.FWD : 0) | (r.chance(0.3) ? B.LEFT : r.chance(0.3) ? B.RIGHT : 0) | (r.chance(0.1) ? B.JUMP : 0) | (r.chance(0.05) ? B.RELOAD : 0) | (r.chance(0.05) ? B.ALT : 0);
        if (keys & B.FIRE ? r.chance(0.08) : r.chance(0.03)) keys ^= B.FIRE; view.yaw += turn; view.pitch = Math.max(-60, Math.min(60, view.pitch + tilt)); const was = { ...view }, select = r.chance(0.004) ? r.int(1, 4) : null, c: Keys = { buttons: keys, pressed: keys & ~prev, select }; prev = keys; if (keys & B.FIRE) asked = t;
        h.help(g, view, c); const moved = Math.hypot(angleDelta(was.yaw, view.yaw), view.pitch - was.pitch); if (moved) helped++; must(moved < 9, `${id} ${t}: ${moved} degrees in a tick`); must(t - asked < 0.55 || moved === 0, `${id} ${t}: the view turns by itself`); must(c.select === select && (c.buttons & ~B.FIRE) === (keys & ~B.FIRE), `${id} ${t}: other keys`); must(!(c.buttons & B.FIRE) || (keys & B.FIRE) !== 0 || t - asked < 0.45, `${id} ${t}: a trigger pulled by itself`); g.tick({ ...c, ...view });
      } expect(bad.slice(0, 5)).toEqual([]); expect(fired, id).toBeGreaterThan(15); expect(helped, id).toBeGreaterThan(15);
    }
  });
  it('makes the player strong, but only one who turns to people and fires by themselves', () => {
    // a player of flesh and blood: sees somebody, needs a moment, turns there about, and only then pulls the trigger. In 1300 duels it is 80 : 20, here in 500 it may be two hundredths beside that
    const nav = navOf('sarai'), rng = new Rng(4), duels = (helped: boolean): [number, number] => { let won = 0, lost = 0; for (let seed = 5; seed < 17; seed++) { const p = match({ level: 2 }, seed), g = p.g, o = g.people[0]!; g.rules.goal = 999; equip(o.arms, 'qasqyr'); for (let n = 0; n < 45; ) {
      const a = rng.pick(nav.spots), b = rng.pick(nav.spots), d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 250 || d > 1000 || !g.world.visible(v3(a.x, a.y, a.z + 64), v3(b.x, b.y, b.z + 50)) || !g.world.visible(v3(a.x, a.y, a.z + 50), v3(b.x, b.y, b.z + 64))) continue; n++;
      const put = (f: Fighter, s: V3, t: V3, off: number): void => { Object.assign(f.player, newMoveState(v3(s.x, s.y, s.z + 0.1))); f.yaw = (Math.atan2(t.y - s.y, t.x - s.x) * 180) / Math.PI + off; f.pitch = 0; f.dead = f.safe = 0; f.hp = 100; for (const i of f.arms.items) i.mag = i.w.mag; };
      g.asleep = true; put(g.me, a, b, 180); put(o, b, a, 180); for (let i = 0; i < 90; i++) g.tick({ buttons: 0, pressed: 0, yaw: g.me.yaw, pitch: 0, select: i ? null : 1 }); g.asleep = false; g.brains.get(o)!.wake(); put(g.me, a, b, rng.range(-28, 28)); put(o, b, a, rng.range(-28, 28)); p.h = new Helper(n); p.view = { yaw: g.me.yaw, pitch: 0 }; p.keys = 0; let at = 0; const wrong = rng.range(-6, 6), low = rng.range(-1.5, 3), delay = rng.range(0.24, 0.38);
      for (let i = 0; i < 5 / DT && g.me.dead <= 0 && o.dead <= 0; i++) { const m = p.to(v3(o.player.pos.x, o.player.pos.y, o.player.pos.z + 50)), far = angleDelta(p.view.yaw, m.yaw) + wrong; at += DT; if (at > delay && Math.abs(far) > 2.5) { const s = Math.max(-5, Math.min(5, far * 0.3)); p.view.yaw += s; p.view.pitch += (m.pitch + low - p.view.pitch) * 0.2; } p.keys = at > delay && Math.abs(far) < 9 ? B.FIRE : 0; if (helped) p.tick(); else g.tick({ buttons: p.keys, pressed: 0, select: null, ...p.view }); } if (o.dead > 0) won++; else if (g.me.dead > 0) lost++;
    } } return [won, lost]; }; const [w, l] = duels(true), [w0, l0] = duels(false); expect(w + l).toBeGreaterThan(440); expect(w / (w + l), `${w} : ${l} with the hand, ${w0} : ${l0} without`).toBeGreaterThan(0.76); expect(w0 / (w0 + l0)).toBeLessThan(w / (w + l) - 0.2);
  });
});

describe('the hand that helps with grenades', () => {
  /** Takes a grenade in hand, holds it for a moment and lets go. */
  const lob = <S extends Session>(p: Player<S>, id: string, hold = 0.6): Player<S> => { p.g.give(id); p.wait(0.9); p.keys = B.FIRE; p.wait(hold); p.keys = 0; return p; };
  const match = (seed: number): Player<Match> => { const p = new Player(new Match(loadMap('sarai'), ['qasqyr', 'tulki', 'qanjar'], { mode: 'free', bots: 1, level: 1, goal: 999 }, seed, navOf('sarai')), seed); p.g.asleep = true; p.g.me.safe = p.g.people[0]!.safe = 0; return p; };

  it('leaves view and keys alone', () => { const p = yard(10); p.g.give('he'); p.steps = []; p.wait(2); expect(p.steps.every((s) => !s[0] && !s[1])).toBe(true); expect(p.of('fire')).toHaveLength(0); expect(p.of('pin')).toHaveLength(0); expect(inHand(p.g.arms).w.id).toBe('he'); });
  it('puts a blast at the feet of whoever stands about there', () => { for (const [i, off] of [-20, -8, 12, 18].entries()) { const p = yard(off, i + 1); lob(p, 'he'); p.wait(2.2); const b = p.of('burst'); expect(b).toHaveLength(1); expect(dist(b[0]!.p, v3(p.d.x, p.d.y, p.d.z + 36)), `${off} degrees`).toBeLessThan(85); expect(p.of('hit').some((h) => h.damage > 75), `${off} degrees`).toBe(true); expect(p.g.hp).toBeGreaterThan(90); } });
  it('finds a way over walls and through windows to people out of sight, if there is one', () => {
    const nav = navOf('sarai'), r = new Rng(2); let hurt = 0, n = 0, sum = 0; while (n < 24) { const a = nav.anywhere(r.next(), true), b = nav.anywhere(r.next(), true), d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 400 || d > 900) continue; const p = match(n + 1), o = p.g.people[0]!; if (p.g.world.visible(v3(a.x, a.y, a.z + 64), v3(b.x, b.y, b.z + 60))) continue; n++;
      p.put(a.x, a.y, a.z + 0.1); Object.assign(o.player, newMoveState(v3(b.x, b.y, b.z + 0.1))); p.past(v3(b.x, b.y, b.z + 50), r.range(-20, 20)); lob(p, 'he', 0.7); p.wait(2.1); if (o.hp < 75) hurt++; sum += 100 - o.hp; } expect(hurt, `${hurt} of ${n}, ${sum / n} on average`).toBeGreaterThan(n * 0.3);
  });
  it('means nobody who is far beside where the player looks', () => { const p = yard(55); lob(p, 'he'); p.wait(0.5); const s = p.g.air.shells[0]!; expect(s.from).toEqual(launchOf(p.g.world, eyePos(p.g.player), p.view.yaw, p.view.pitch, 1, v3())); });
  it('lets a grenade fly as the player aims when nobody is there', () => { const p = yard(0); p.g.dummies.length = 0; p.view = { yaw: 60, pitch: -12 }; lob(p, 'he'); p.wait(0.5); const s = p.g.air.shells[0]!; expect(s.from).toEqual(launchOf(p.g.world, eyePos(p.g.player), 60, -12, 1, v3())); });
  it('lets smoke come to rest where the player looks', () => { let worst = 0; for (const [i, [yaw, pitch]] of ([[10, 9], [-15, 7], [40, 12], [0, 20], [25, 6.5]] as const).entries()) { const p = yard(0, i + 1); p.view = { yaw, pitch }; const e = eyePos(p.g.player), t = p.g.world.ray(e, ma(e, forwardVec(pitch, yaw), 1300), 1).end; lob(p, 'smoke', 0.8); p.wait(5.5); const c = p.of('cloud'); expect(c).toHaveLength(1); const at = c[0]!.cloud.pos, d = Math.hypot(at.x - t.x, at.y - t.y); worst = Math.max(worst, d); expect(d, `${yaw} ${pitch}: ${JSON.stringify([t, at])}`).toBeLessThan(60); } expect(worst).toBeGreaterThan(0); });
  it('blinds whoever is in front, and is hardly blinded itself', () => { let blind = 0; for (let i = 1; i <= 6; i++) { const p = match(i), o = p.g.people[0]!; p.put(-350, -1640); Object.assign(o.player, newMoveState(v3(-350, -1250, 0.1))); o.yaw = -90; o.hp = 1e9; p.view = { yaw: 90 + i * 4, pitch: 0 }; p.g.shade = 0.25; lob(p, 'flash'); p.wait(1.9); if (o.blind > 2.5) blind++; expect(p.g.blind).toBeLessThan(1.2); } expect(blind).toBeGreaterThan(4); });
});
