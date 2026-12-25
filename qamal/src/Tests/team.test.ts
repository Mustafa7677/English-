import { describe, expect, it } from 'vitest';
import type { SiteId } from '../Bots/ground.ts';
import { memoryOf, planOf, type Plan, type Style } from '../Bots/plan.ts';
import { kindOf } from '../Bots/throws.ts';
import { BOMB, DT, MONEY } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { B } from '../Input/buttons.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import { dist, len2D, v3, type V3 } from '../Physics/vec.ts';
import { newMoveState } from '../Player/moveState.ts';
import { carried, inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Field } from './field.ts';

const ARMED = ['qasqyr', 'smoke', 'flash'], flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);
/** The attackers have agreed to do it this way. */
function agree(f: Field, style: Style, id: SiteId, kit: readonly string[] = ARMED): Plan { f.until(() => f.s.stage === 'ready' && f.s.left < BOMB.ready - 0.5, BOMB.ready); for (const x of f.side(1)) f.give(x, ...kit); const p = planOf(f.m); p.att.aim(style, id); p.att.deal(); return p; }
/** Seconds of the round at which each attacker has first come so near to a site. */
function arrivals(f: Field, id: SiteId, near: number, most: number): number[] { const site = f.m.map.sites.find((s) => s.id === id)!, c = v3((site.x0 + site.x1) / 2, (site.y0 + site.y1) / 2, site.z0), at = new Map<Fighter, number>(), all = f.side(1); f.until(() => at.size >= all.length || f.s.stage === 'over', most, () => { for (const x of all) if (!at.has(x) && flat(x.player.pos, c) < near) at.set(x, BOMB.round - f.s.left); }); return [...at.values()].sort((a, b) => a - b); }

describe.each(MAP_IDS)('attackers in %s', (town) => {
  it('wait for each other out of sight, hide behind smoke and go in together', () => {
    let smoky = 0; for (const id of ['A', 'B'] as const) {
      const f = new Field(town, 4, 0, 5, 3), p = agree(f, 'storm', id); f.until(() => p.att.on, 80); expect(p.att.on, `${id}: they go in`).toBe(true); const here = f.side(1).filter((x) => p.att.there(x, p.att.parts.get(x)!)).length; expect(here, `${id}: together`).toBeGreaterThanOrEqual(3); const went = BOMB.round - f.s.left; expect(went).toBeLessThan(50);
      const l = arrivals(f, id, 700, 40); expect(l.length, `${id}: all come`).toBe(4); expect(l[3]! - l[0]!, `${id}: one soon after the other`).toBeLessThan(9); f.until(() => f.of('cloud').length > 0, 6); if (f.of('cloud').length) smoky++;
    } expect(smoky, 'smoke at one of the sites at least').toBeGreaterThan(0);
  });
});

describe('attackers', () => {
  it('run in at once when they have agreed on that', () => { for (const id of ['A', 'B'] as const) { const f = new Field('sarai', 4, 0, 6, 2), p = agree(f, 'rush', id), l = arrivals(f, id, 700, 60), quick = p.ground.lanes[id][0]!.len / 215; expect(l).toHaveLength(4); expect(l[1]!, id).toBeLessThan(quick + 6); } });
  it('come from two sides at the same time', () => { const f = new Field('taraz', 4, 0, 6, 3), p = agree(f, 'split', 'A'); f.until(() => p.att.on, 80); const lanes = new Set(f.side(1).filter((x) => p.att.there(x, p.att.parts.get(x)!)).map((x) => p.att.parts.get(x)!.lane)); expect(lanes.size).toBe(2); expect(arrivals(f, 'A', 700, 40)).toHaveLength(4); });
  it('make noise at the other site first', () => {
    const f = new Field('sarai', 4, 0, 6, 3), p = agree(f, 'feint', 'A'), lures = f.side(1).filter((x) => p.att.parts.get(x)?.lure); expect(lures).toHaveLength(2); f.until(() => f.s.stage === 'ticking', 110); expect(f.s.bomb.site).toBe('A'); const other = f.of('burst').filter((e) => lures.includes(e.by!)); expect(other.length).toBeGreaterThan(0); for (const e of other) expect(p.siteOf(e.p) === 'B' || Math.min(...p.ground.places.B.map((q) => flat(q, e.p))) < 1400).toBe(true);
  });
  it('go to the site that is held by fewer, and do not do again what has failed', () => {
    const f = new Field('sarai', 4, 0, 8, 3), mem = memoryOf(f.s, 1), p = planOf(f.m), n = { A: 0, B: 0 }; for (let i = 0; i < 6; i++) { mem.stood('A', 4); mem.stood('B', 1); } for (let i = 0; i < 60; i++) { p.att.begin(); n[p.att.target]++; } expect(n.B).toBeGreaterThan(n.A * 2);
    for (let i = 0; i < 6; i++) { mem.stood('A', 2); mem.stood('B', 2); for (const id of ['A', 'B']) mem.tried(`rush ${id}`, false); } let rushes = 0; const plain = new Field('sarai', 4, 0, 8, 3), q = planOf(plain.m); let usual = 0; for (let i = 0; i < 120; i++) { p.att.begin(); if (p.att.style === 'rush') rushes++; q.att.begin(); if (q.att.style === 'rush') usual++; } expect(rushes).toBeLessThan(usual * 0.7);
  });
  it('tell each other what they mean to do', () => { const f = new Field('sarai', 4, 0, 6, 2); agree(f, 'storm', 'B'); f.until(() => f.s.stage === 'ticking', 110); const l = f.of('radio'); expect(l[0]).toMatchObject({ what: 'storm', site: 'B' }); expect(l.map((e) => e.what)).toContain('go'); expect(l.length).toBeLessThan(12); });
});

describe('defenders', () => {
  it('watch over both sites', () => { for (const town of MAP_IDS) { const f = new Field(town, 0, 5, 3, 2); f.until(() => f.s.stage === 'hunt' && f.s.left < BOMB.round - 18, BOMB.ready + 20); const p = planOf(f.m), at = f.side(2).map((x) => p.siteOf(x.player.pos)); expect(at.filter((x) => x === 'A').length, `${town} A`).toBeGreaterThan(0); expect(at.filter((x) => x === 'B').length, `${town} B`).toBeGreaterThan(0); } });
  it('look at the ways by which the others come', () => { let sees = 0, all = 0; for (const seed of [3, 4, 5]) for (const town of MAP_IDS) { const f = new Field(town, 0, 5, seed, 2); f.until(() => f.s.stage === 'hunt' && f.s.left < BOMB.round - 20, BOMB.ready + 22); const p = planOf(f.m); for (const x of f.side(2)) { const l = p.def.laneOf(x); if (!l) continue; all++; if (f.m.world.visible(v3(x.player.pos.x, x.player.pos.y, x.player.pos.z + 60), v3(l.gate.x, l.gate.y, l.gate.z + 56))) sees++; } } expect(sees / all).toBeGreaterThan(0.6); });
  it('look to where a head will come up, also when that is higher or lower', () => {
    let good = 0, all = 0, steep = 0; for (const town of ['sarai', 'otyrar', 'almaty']) { const f = new Field(town, 0, 5, 3, 2), p = planOf(f.m), sum = new Map<Fighter, number[]>(); f.until(() => f.s.stage === 'hunt' && f.s.left < BOMB.round - 17, BOMB.ready + 20); f.until(() => false, 4, () => { for (const x of f.side(2)) { const l = sum.get(x) ?? []; l.push(x.pitch); sum.set(x, l); } });
      for (const x of f.side(2)) { const o = p.def.laneOf(x) && p.outlook(x.player.pos, p.def.laneOf(x)!.gate), l = sum.get(x)!.sort((a, b) => a - b); if (!o || len2D(x.player.vel) > 5) continue; all++; if (Math.abs(o.pitch) > 2.5) steep++; if (Math.abs(l[l.length >> 1]! - o.pitch) < 2) good++; } } expect(steep, 'some places are higher than others').toBeGreaterThan(2); expect(good / all).toBeGreaterThan(0.75);
  });
  it('remember from round to round where the others like to come', () => {
    const f = new Field('sarai', 3, 4, 3, 3), { s } = f; for (let r = 0; r < 5; r++) { f.until(() => s.stage === 'ready', 20); const p = agree(f, 'rush', 'A'); for (const x of f.side(1)) x.hp = 400; f.until(() => s.stage === 'over', 160); expect(p.att.target).toBe('A'); f.until(() => s.stage === 'ready', 12); } expect(memoryOf(s, 2).lean).toBeGreaterThan(0.25); expect(memoryOf(s, 2).soon).toBeGreaterThan(0.3); let a = 0, b = 0; const p = planOf(f.m); for (let i = 0; i < 40; i++) { p.def.begin(); for (const g of p.def.guards.values()) if (g.home === 'A') a++; else if (g.home === 'B') b++; } expect(a).toBeGreaterThan(b * 1.4);
  });
  it('do not when they are beginners', () => { const f = new Field('sarai', 0, 4, 3, 0), mem = memoryOf(f.s, 2), p = planOf(f.m); for (let i = 0; i < 6; i++) mem.came('A', 12); let a = 0, b = 0; for (let i = 0; i < 80; i++) { p.def.begin(); for (const g of p.def.guards.values()) if (g.home === 'A') a++; else if (g.home === 'B') b++; } expect(a).toBeLessThan(b * 1.25); });
  /** The player stands before a site with or without the bomb, and somebody tells of it. */
  const seen = (bomb: boolean, level = 2): { f: Field; near: (id: SiteId) => number } => { const f = new Field('sarai', 0, 5, 4, level), { m, s } = f, far = m.map.spawns.find((x) => x.team === 1)!.pos; f.join(1, far); m.me.hp = 1e6; f.until(() => f.s.left < BOMB.round - 14, 16); s.bomb.by = bomb ? m.me : null; if (!bomb) s.bomb.p = { ...far }; const p = planOf(m), gate = p.ground.lanes.A[0]!.camps[0]!; f.put(m.me, gate); const by = f.side(2).find((x) => p.def.guardOf(x).home === 'A')!; f.until(() => false, 14, () => { p.report(by, m.me); }); return { f, near: (id) => f.side(2).filter((x) => p.siteOf(x.player.pos) === id).length }; };
  it('come to help where the bomb has been seen', () => { const { near } = seen(true); expect(near('A')).toBeGreaterThanOrEqual(3); });
  it('but do not all leave their places for a single one', () => { const { near } = seen(false); expect(near('B')).toBeGreaterThan(0); });
  it('send the second one of the other site as soon as a single one is known, but not the first', () => {
    const f = new Field('sarai', 0, 5, 4, 2), { m, s } = f, far = m.map.spawns.find((x) => x.team === 1)!.pos; f.join(1, far); m.me.hp = 1e6; f.until(() => s.left < BOMB.round - 14, 16); s.bomb.by = null; s.bomb.p = { ...far }; const p = planOf(m), l = f.side(2); ([['A', true], ['A', false], ['B', true], ['B', false], ['M', false]] as const).forEach(([home, anchor], i) => Object.assign(p.def.guardOf(l[i]!), { home, anchor, lane: Number(!anchor), slow: 0.5 }));
    f.put(m.me, p.ground.lanes.A[0]!.camps[0]!); f.until(() => false, 1, () => { p.report(l[0]!, m.me); }); expect(l.map((x) => p.def.zoneOf(x))).toEqual(['A', 'A', 'B', 'A', 'A']);
  });
  it('close the way with smoke or fire when they come', () => { let n = 0; for (let seed = 1; seed < 11; seed++) { const f = new Field('sarai', 4, 4, seed, 3); agree(f, 'rush', 'B', ['qasqyr']); for (const x of f.side(2)) f.give(x, 'sunqar', 'smoke', 'incendiary', 'he'); f.until(() => f.s.stage !== 'hunt' && f.s.stage !== 'ready', BOMB.ready + 60); if (f.of('burst').some((e) => e.by?.team === 2 && ['smoke', 'fire', 'blast'].includes(kindOf(e.w)!))) n++; } expect(n, 'in most rounds').toBeGreaterThan(5); });
  it('keep a good gun for the next round when nothing can be won any more, but not when there is no next one', () => {
    for (const last of [false, true]) { const f = new Field('sarai', 4, 1, 5, 2), { m, s } = f; if (last) s.wins = [98, 0]; m.asleep = true; f.until(() => s.stage === 'hunt', BOMB.ready + 1); const d = f.side(2)[0]!; f.give(d, 'sunqar'); d.armor = 100; s.bomb.by = f.side(1)[0]!; f.put(s.bomb.by, f.at('B')); f.side(1).forEach((x, i) => { if (i) f.put(x, planOf(m).ground.lanes.B[0]!.camps[i]!); }); m.command = (x) => ({ buttons: x === s.bomb.by ? B.USE : 0, pressed: 0, yaw: x.yaw, pitch: x.pitch, select: null }); m.asleep = false; f.until(() => s.stage === 'ticking', 8); expect(s.stage).toBe('ticking'); const brain = m.brains.get(d)!; m.command = (x) => (x === d ? brain.think() : { buttons: 0, pressed: 0, yaw: x.yaw, pitch: x.pitch, select: null }); for (const x of f.side(1)) x.blind = 99; const way = (): number => planOf(m).way(d); f.until(() => false, 16); if (last) expect(way(), 'goes for it').toBeLessThan(1300); else expect(way(), 'stays away').toBeGreaterThan(1300); }
  });
});

describe('every bot', () => {
  /** One bot alone in the round, which walks about as it likes. */
  const one = (team: 1 | 2, seed = 5): { f: Field; x: Fighter } => { const f = new Field('sarai', team === 1 ? 1 : 0, team === 2 ? 1 : 0, seed, 2); f.until(() => f.s.stage === 'hunt', BOMB.ready + 1); return { f, x: f.side(team)[0]! }; };
  const lay = (f: Field, id: string | null, p: V3): void => { const w = id ? weapon(id) : null; f.m.loot.lay({ id: 991, w, mag: w ? carried(w).mag : 0, reserve: w ? carried(w).reserve : 0, p: { ...p }, yaw: 0, from: { ...p }, by: 0, age: 1 }); };
  /** A place somewhat farther on for somebody. */
  const beside = (f: Field, x: Fighter, d: number): V3 => { const n = f.m.nav!; for (let i = 0; i < 200; i++) { const p = n.anywhere((i * 0.618) % 1), way = Math.abs(flat(p, x.player.pos) - d) < 90 ? n.path(x.player.pos, p) : null; if (way && way.length && way.reduce((s, q, k) => s + flat(q, k ? way[k - 1]! : x.player.pos), 0) < d * 1.5) return p; } throw new Error('no place'); };
  it('takes a better gun that lies near its way', () => { const { f, x } = one(2); lay(f, 'sunqar', beside(f, x, 380)); expect(f.until(() => x.arms.items.some((i) => i.w.id === 'sunqar'), 12)).toBeLessThan(12); });
  it('exchanges its own for it, but does not take a worse one', () => { const { f, x } = one(1); f.give(x, 'ara'); lay(f, 'qasqyr', beside(f, x, 260)); expect(f.until(() => x.arms.items.some((i) => i.w.id === 'qasqyr'), 12)).toBeLessThan(12); const g = one(1); g.f.give(g.x, 'qasqyr'); lay(g.f, 'ara', beside(g.f, g.x, 200)); g.f.until(() => false, 8); expect(g.x.arms.items.some((i) => i.w.id === 'ara')).toBe(false); });
  it('takes tools for the bomb', () => { const { f, x } = one(2); x.tools = false; lay(f, null, beside(f, x, 300)); expect(f.until(() => x.tools, 12)).toBeLessThan(12); });
  it('goes on with the pistol when the gun is empty, and with the blade when everything is', () => { const { f, x } = one(1); f.give(x, 'qasqyr'); const gun = x.arms.items.find((i) => i.w.slot === 1)!; gun.mag = gun.reserve = 0; f.until(() => false, 2.5); expect(inHand(x.arms).w.slot).toBe(2); for (const i of x.arms.items) if (!i.w.melee) i.mag = i.reserve = 0; f.until(() => false, 2.5); expect(inHand(x.arms).w.melee).toBeTruthy(); });
  it('does not walk into fire, and leaves it', () => {
    for (const seed of [5, 6, 7]) { const { f, x } = one(1, seed), { m } = f; f.join(2); m.me.safe = 99; f.until(() => false, 3); const p = planOf(m), lane = p.att.parts.get(x)!.lane, i = lane.way.findIndex((q, k) => k > 3 && flat(q, x.player.pos) < 60), at = lane.way[Math.min(lane.way.length - 1, (i < 0 ? 12 : i) + 7)]!; m.air.toss(weapon('molotov'), { pos: v3(at.x, at.y, at.z + 40), vel: v3(0, 0, -200) }, m.me, () => {}); f.until(() => false, 11); expect(x.hp, `seed ${seed}`).toBeGreaterThan(80); }
    const { f, x } = one(1, 5), { m } = f; f.join(2); f.until(() => false, 2); const p = x.player.pos; m.air.toss(weapon('molotov'), { pos: v3(p.x, p.y, p.z + 30), vel: v3(0, 0, -200) }, m.me, () => {}); f.until(() => false, 8); expect(x.hp).toBeGreaterThan(25);
  });
  it('turns to whoever has brought down somebody beside it', () => {
    const f = new Field('sarai', 2, 0, 5, 3), { m } = f; f.join(2); f.until(() => false, 1); const [a, b] = f.side(1) as [Fighter, Fighter]; Object.assign(b.player, newMoveState(v3(a.player.pos.x + 60, a.player.pos.y, a.player.pos.z + 0.05))); m.hurt(a, 500, m.me, 'chest', weapon('sunqar'), v3(1, 0, 0)); f.until(() => m.brains.get(b)!.clue !== null, 0.6); const c = m.brains.get(b)!.clue; expect(c?.who).toBe(m.me); expect(dist(c!.p, m.me.player.pos)).toBeLessThan(400);
  });
  it('stands still before a round and is not confused by that', () => { const f = new Field('sarai', 4, 4, 5, 2); f.until(() => f.s.stage === 'hunt', BOMB.ready + 1); for (const b of f.m.brains.values()) expect((Reflect.get(b, 'shun') as Map<number, number>).size).toBe(0); });
  it('shoots with what the round allows, and saves up otherwise', () => { const f = new Field('sarai', 4, 4, 5, 2); for (const x of f.m.people) x.money = MONEY.start; f.until(() => f.s.stage === 'hunt', BOMB.ready + 1); for (const x of f.m.people) expect(x.arms.items.some((i) => i.w.slot === 1), x.name).toBe(false); expect(DT).toBeGreaterThan(0); });
});
