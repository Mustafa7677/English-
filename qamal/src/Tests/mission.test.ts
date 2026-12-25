import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { B } from '../Input/buttons.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { Field } from './field.ts';

describe.each(MAP_IDS)('bots with the bomb in %s', (town) => {
  it('bring it to a site, plant it, watch over it and get away in time', () => {
    const sites = new Set<string>(); for (const seed of [1, 2, 3, 4]) {
      const f = new Field(town, 4, 0, seed), { m, s } = f; expect(f.until(() => s.stage === 'ticking', BOMB.ready + BOMB.round), `seed ${seed}`).toBeLessThan(BOMB.ready + 65); sites.add(s.bomb.site!); expect(f.bomb('planted')[0]!.who!.team).toBe(1); f.until(() => s.left < 16, BOMB.fuse); const all = m.people.filter((x) => x.dead <= 0); expect(all).toHaveLength(4);
      for (const x of all) expect(dist(x.player.pos, s.bomb.p), x.name).toBeLessThan(1500); expect(all.filter((x) => m.world.visible(v3(x.player.pos.x, x.player.pos.y, x.player.pos.z + 60), v3(s.bomb.p.x, s.bomb.p.y, s.bomb.p.z + 10))).length, 'who sees it').toBeGreaterThan(0); f.until(() => s.stage === 'over', 20); expect(s.cause).toBe('blown'); expect(m.people.filter((x) => x.dead <= 0).length, 'who got away').toBeGreaterThan(2);
    }
    // which one they choose is not to be foretold, so it may take some more rounds until both have had their turn
    for (let seed = 5; sites.size < 2 && seed < 17; seed++) { const f = new Field(town, 4, 0, seed); f.until(() => f.s.stage === 'ticking', BOMB.ready + BOMB.round); sites.add(f.s.bomb.site!); } expect([...sites].sort()).toEqual(['A', 'B']);
  });

  it('defuse it when nobody hinders them', () => { for (const id of ['A', 'B'] as const) { const f = new Field(town, 0, 4, 7).plant(id), { s } = f; f.until(() => s.stage === 'over', BOMB.fuse + 1); expect([s.winner, s.cause], id).toEqual([2, 'defused']); } });

  // money carries over, so the rounds of one match hang together and a single match says little: up to ten of them, until each side has won one round in eight
  it('have rounds that either side can win', () => {
    const MATCHES = 10, ENOUGH = (MATCHES * 6) / 8, won = [0, 0], why = new Map<string, number>(); let long = 0, sum = 0; for (let seed = 11; seed < 11 + MATCHES && Math.min(...won) < ENOUGH; seed++) { const f = new Field(town, 4, 4, seed), { s } = f; for (let r = 0; r < 6; r++) { sum += f.until(() => s.stage === 'over', 200); won[s.winner - 1]!++; why.set(s.cause!, (why.get(s.cause!) ?? 0) + 1); f.until(() => s.stage === 'ready', 20); f.until(() => s.stage === 'hunt', 20); long++; } }
    const text = `${won.join(' : ')}, ${[...why].map(([k, n]) => `${k} ${n}`).join(', ')}, ${(sum / long).toFixed(0)} s each`; expect(won[0], text).toBeGreaterThan(ENOUGH); expect(won[1], text).toBeGreaterThan(ENOUGH); expect(sum / long, text).toBeGreaterThan(18);
  }, 240_000);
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
