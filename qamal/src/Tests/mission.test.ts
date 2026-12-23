import { describe, expect, it } from 'vitest';
import { BOMB, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import { Match } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { lookOf, type Siege } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { loadMap, MAP_IDS } from '../Maps/registry.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { newMoveState } from '../Player/moveState.ts';
import { navOf } from './helpers.ts';

const REST = { buttons: 0, pressed: 0, yaw: 90, pitch: 0, select: null };
/** A match of bots in which the player only counts as somebody who has fallen: so many attackers and so many defenders. */
class Field {
  readonly m: Match; log: GameEvent[] = []; /** The player takes part. */ here = false; keys = 0; yaw = 0; private prev = 0;
  constructor(town: string, att: number, def: number, seed = 5, level = 1) {
    this.m = new Match(loadMap(town), kitOf('qasqyr', 'tulki'), { mode: 'bomb', bots: att + def, level, goal: 99 }, seed, navOf(town)); const { m } = this; m.siege!.balance = () => {}; /* uneven on purpose */ m.me.team = def && !att ? 1 : 2; m.me.look = lookOf(m.me.team); m.people.forEach((f, i) => { f.team = i < att ? 1 : 2; f.look = lookOf(f.team); }); m.restart(); m.emit = (e) => this.log.push(e);
  }
  get s(): Siege { return this.m.siege!; }
  tick(): void { if (!this.here) this.m.me.dead = 1e9; this.m.tick({ ...REST, buttons: this.keys, pressed: this.keys & ~this.prev, yaw: this.yaw }); this.prev = this.keys; }
  /** Runs until something is true; seconds that it has taken, or Infinity. */
  until(f: () => boolean, most: number, each: () => void = () => {}): number { for (let t = 0; t < most; t += DT) { if (f()) return t; this.tick(); each(); } return f() ? most : Infinity; }
  put(f: Fighter, p: V3): this { Object.assign(f.player, newMoveState(v3(p.x, p.y, p.z + 0.05))); return this; }
  bomb(what: string): Extract<GameEvent, { type: 'bomb' }>[] { return this.log.filter((e): e is Extract<GameEvent, { type: 'bomb' }> => e.type === 'bomb' && e.what === what); }
  /** A free place on a site. */
  at(id: 'A' | 'B'): V3 { const { m } = this, s = m.map.sites.find((x) => x.id === id)!, n = m.nav!, c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0); return n.areas.filter((a) => a.x1 - a.x0 > 50 && a.y1 - a.y0 > 50).map((a) => n.center(a)).filter((p) => m.siege!.siteAt(p) === id).sort((a, b) => dist(a, c) - dist(b, c))[0]!; }
  /** The player plants the bomb and falls. */
  plant(id: 'A' | 'B'): this { this.here = true; this.m.asleep = true; this.until(() => this.s.stage === 'hunt', BOMB.ready + 1); const { m } = this; m.me.team = 1; this.s.bomb.by = m.me; this.put(m.me, this.at(id)); for (let i = 0; i < 20; i++) this.tick(); this.keys = B.USE; expect(this.until(() => this.s.stage === 'ticking', 6)).toBeLessThan(6); this.keys = 0; this.here = this.m.asleep = false; return this; }
}

describe.each(MAP_IDS)('bots with the bomb in %s', (town) => {
  it('bring it to a site, plant it, watch over it and get away in time', () => {
    const sites = new Set<string>(); for (const seed of [1, 2, 3, 4]) {
      const f = new Field(town, 4, 0, seed), { m, s } = f; expect(f.until(() => s.stage === 'ticking', BOMB.ready + BOMB.round), `seed ${seed}`).toBeLessThan(BOMB.ready + 65); sites.add(s.bomb.site!); expect(f.bomb('planted')[0]!.who!.team).toBe(1); f.until(() => s.left < 16, BOMB.fuse); const all = m.people.filter((x) => x.dead <= 0); expect(all).toHaveLength(4);
      for (const x of all) expect(dist(x.player.pos, s.bomb.p), x.name).toBeLessThan(1500); expect(all.filter((x) => m.world.visible(v3(x.player.pos.x, x.player.pos.y, x.player.pos.z + 60), v3(s.bomb.p.x, s.bomb.p.y, s.bomb.p.z + 10))).length, 'who sees it').toBeGreaterThan(0); f.until(() => s.stage === 'over', 20); expect(s.cause).toBe('blown'); expect(m.people.filter((x) => x.dead <= 0).length, 'who got away').toBeGreaterThan(2);
    } expect([...sites].sort()).toEqual(['A', 'B']);
  });

  it('defuse it when nobody hinders them', () => { for (const id of ['A', 'B'] as const) { const f = new Field(town, 0, 4, 7).plant(id), { s } = f; f.until(() => s.stage === 'over', BOMB.fuse + 1); expect([s.winner, s.cause], id).toEqual([2, 'defused']); } });

  it('have rounds that either side can win', () => {
    const won = [0, 0], why = new Map<string, number>(); let long = 0, sum = 0; for (const seed of [11, 12]) { const f = new Field(town, 4, 4, seed), { s } = f; for (let r = 0; r < 6; r++) { sum += f.until(() => s.stage === 'over', 200); won[s.winner - 1]!++; why.set(s.cause!, (why.get(s.cause!) ?? 0) + 1); f.until(() => s.stage === 'ready', 20); f.until(() => s.stage === 'hunt', 20); long++; } }
    const text = `${won.join(' : ')}, ${[...why].map(([k, n]) => `${k} ${n}`).join(', ')}, ${(sum / long).toFixed(0)} s each`; expect(won[0], text).toBeGreaterThan(1); expect(won[1], text).toBeGreaterThan(1); expect(sum / long, text).toBeGreaterThan(18);
  });
});

describe('bots with the bomb', () => {
  it('take it up when its carrier has fallen, and go on', () => { const f = new Field('sarai', 4, 0, 9), { m, s } = f; f.until(() => s.stage === 'hunt' && s.left < BOMB.round - 7, BOMB.ready + 9); const first = s.bomb.by!; expect(first.kind).toBe('bot'); m.hurt(first, 500, null, 'chest', null, v3(1, 0, 0)); f.tick(); expect(s.bomb.by).toBeNull(); expect(f.until(() => !!s.bomb.by, 20)).toBeLessThan(20); expect(s.bomb.by).not.toBe(first); expect(f.until(() => s.stage === 'ticking', 80)).toBeLessThan(80); });

  it('go along with the player who carries it, to whichever site that is', () => {
    for (const id of ['A', 'B'] as const) for (const seed of [3, 4]) { const f = new Field('sarai', 4, 0, seed), { m, s } = f; f.here = true; m.me.team = 1; f.until(() => s.stage === 'hunt', BOMB.ready + 1); s.bomb.by = m.me; f.put(m.me, f.at(id)); f.until(() => false, 22); expect(m.people.filter((x) => dist(x.player.pos, m.player.pos) < 1300).length, `${id}, ${seed}`).toBeGreaterThan(2); expect(s.bomb.by).toBe(m.me); f.keys = B.USE; f.until(() => s.stage === 'ticking', 6); expect(s.bomb.site).toBe(id); }
  });

  it('stop for an enemy, unless they are nearly done', () => {
    const f = new Field('sarai', 0, 1, 7).plant('A'), { m, s } = f, d = m.people[0]!; f.until(() => s.job?.who === d && s.job.t > 1, 40); expect(s.job!.who).toBe(d); f.here = true; m.me.dead = 0; m.me.hp = 1e6; m.me.safe = 0; const at = [0, 90, 180, 270].map((a) => v3(d.player.pos.x + 110 * Math.cos(a / 57.3), d.player.pos.y + 110 * Math.sin(a / 57.3), d.player.pos.z)).find((p) => !m.world.overlaps(v3(p.x, p.y, p.z + 37), 16, 16, 36, 1) && m.world.visible(v3(p.x, p.y, p.z + 50), v3(d.player.pos.x, d.player.pos.y, d.player.pos.z + 50)))!; d.yaw = Math.atan2(at.y - d.player.pos.y, at.x - d.player.pos.x) * 57.3; f.put(m.me, at); expect(f.until(() => !s.job, 1.5)).toBeLessThan(1.5);
    const g = new Field('sarai', 0, 1, 7).plant('A'); g.until(() => g.s.job?.who === g.m.people[0] && g.s.job.t > BOMB.defuse - 0.8, 40); g.here = true; Object.assign(g.m.me, { dead: 0, hp: 1e6, safe: 0 }); g.m.people[0]!.yaw = d.yaw; g.put(g.m.me, at); g.until(() => g.s.stage === 'over', 1.5); expect(g.s.cause).toBe('defused');
  });

  it('do not all wait for each other: nobody stands about on the way, and it costs little time', () => {
    const f = new Field('otyrar', 5, 4, 21, 2), { m, s } = f; const t0 = performance.now(); let n = 0, planted = 0; for (let r = 0; r < 5; r++) { f.until(() => s.stage === 'over', 200, () => { n++; }); if (f.bomb('planted').length > planted) planted = f.bomb('planted').length; f.until(() => s.stage === 'ready', 20, () => { n++; }); } expect((performance.now() - t0) / n, 'milliseconds per tick').toBeLessThan(2.5); expect(planted).toBeGreaterThan(0); expect(m.people.every((x) => Number.isFinite(x.player.pos.x))).toBe(true);
  });
});
