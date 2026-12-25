import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import { consolation } from '../Game/economy.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import type { Siege } from '../Game/siege.ts';
import { loneSite, TERMS } from '../Game/terms.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { carried, inHand, insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { navOf } from './helpers.ts';
import { Page, Room } from './hall.ts';

type Word = Extract<GameEvent, { type: 'bomb' }>['what'];
const RULES: Partial<Rules> = { mode: 'bomb', bots: 0, goal: 4 };
const sg = (p: Page): Siege => p.m.siege!, words = (p: Page, what: Word): number => p.log.filter((e) => e.type === 'bomb' && e.what === what).length;
/** What everybody has to agree on. */
const plain = (p: Page): object => { const s = sg(p); return { stage: s.stage, round: s.round, match: s.match, wins: s.wins, turns: s.turns, winner: s.winner, cause: s.cause, by: s.bomb.by?.name ?? null, set: s.bomb.set, site: s.bomb.site }; };
/** Free places on a site, those next to its middle first. */
const spots = (p: Page, id: 'A' | 'B'): V3[] => { const s = p.m.map.sites.find((x) => x.id === id)!, n = navOf(p.m.map.meta.id), c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0); return n.areas.filter((a) => a.x1 - a.x0 > 60 && a.y1 - a.y0 > 60).map((a) => n.center(a)).filter((q) => sg(p).siteAt(q) === id).sort((a, b) => dist(a, c) - dist(b, c)); };
const go = (p: Page, q: V3): Page => p.put(q.x, q.y, q.z + 0.05);
/** Aliya has opened a room for the mode with the bomb, Bolat has come in, and the first round is about to begin: she attacks, he defends. */
const two = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', { ...RULES, ...rules }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); expect(b.m.open).toBe(true); b.m.enter(); r.wait(0.6); expect([a.m.me.team, b.m.me.team]).toEqual([1, 2]); return { r, a, b }; };
/** The same, and everybody may move. */
const off = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = two(rules, line); t.r.wait(BOMB.ready + 0.3); expect([sg(t.a).stage, sg(t.b).stage]).toEqual(['hunt', 'hunt']); return t; };
/** Aliya has planted the bomb at A. */
const planted = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = off(rules, line); go(t.a, spots(t.a, 'A')[0]!); t.r.wait(0.3); t.a.keys = B.USE; t.r.wait(BOMB.plant + 0.2); t.a.keys = 0; t.r.wait(0.4); expect([sg(t.a).stage, sg(t.b).stage]).toEqual(['ticking', 'ticking']); return t; };
const arm = (p: Page, ...l: string[]): void => { for (const id of l) insert(p.m.me.arms, { ...carried(weapon(id)), ...(weapon(id).grenade ? { mag: 1 } : {}) }, weapon(id).slot === 1); };
const bots = (p: Page): Fighter[] => p.m.all.filter((f) => p.m.bot(f)), n = (p: Page, t: number): number => p.m.all.filter((f) => f.team === t).length;
const down = (p: Page): void => { p.m.hurt(p.m.me, 500, null, 'chest', null, v3(1, 0, 0)); };

describe('a room with the bomb', () => {
  it('gives the bomb to a person, never to a bot that happens to stand where it lies at first', () => { for (const label of ['aaa', 'bcd', 'cdf', 'dgh', 'eij', 'fkl', 'gmn', 'hop']) { const r = new Room(), a = r.add(label, 'Алия', { ...RULES, bots: 8 }); a.m.enter(); r.wait(1.2); expect(a.m.me.team).toBe(1); expect(sg(a).bomb.by, label).toBe(a.m.me); } });
  it('takes it from a bot again when a person comes in before the round, because they have looked at the page of the room first', () => { const r = new Room(), a = r.add('bcd', 'Алия', { ...RULES, bots: 8 }); r.wait(4); expect(sg(a).bomb.by?.kind).toBe('bot'); a.m.enter(); r.wait(0.4); expect(sg(a)).toMatchObject({ stage: 'ready', round: 1 }); expect(sg(a).bomb.by).toBe(a.m.me); r.wait(2); expect(words(a, 'taken'), 'only once').toBe(2); });

  it('has bots that make room for friends, and that take their places again when they go', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', { ...RULES, bots: 9 }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.5); expect([n(a, 1), n(a, 2), bots(a).length]).toEqual([5, 5, 9]); b.m.enter(); r.wait(0.6); expect(a.m.me.team).not.toBe(b.m.me.team); for (const p of [a, b]) expect([n(p, 1), n(p, 2), bots(p).length], p.m.me.name).toEqual([5, 5, 8]); expect(sg(a).round).toBe(1); const lost = (): void => { for (const f of a.m.people) if (f.kind === 'bot' && f.team !== a.m.me.team) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); down(b); r.wait(BOMB.shown + 1); if (sg(a).stage === 'half') r.wait(BOMB.half); };
    r.wait(BOMB.ready + 1); lost(); r.wait(BOMB.ready + BOMB.fresh + 1); expect(sg(a)).toMatchObject({ round: 2, stage: 'hunt' }); const c = r.add('ccc', 'Сәуле'); r.wait(0.5); c.m.enter(); r.wait(0.6); expect(c.m.me.dead).toBe(Infinity); expect(bots(a), 'not in the middle of a round').toHaveLength(8); lost(); for (const p of [a, b, c]) expect([sg(p).round, n(p, 1), n(p, 2), bots(p).length], p.m.me.name).toEqual([3, 5, 5, 7]);
    r.wait(BOMB.ready); r.drop(c); r.wait(0.5); lost(); for (const p of [a, b]) expect([n(p, 1), n(p, 2), bots(p).length], p.m.me.name).toEqual([5, 5, 8]);
  });

  it('lets people buy on their own page, and everybody sees what protects them and how much they have', () => {
    const { r, a, b } = two(); b.m.me.money = 4000; expect(b.m.buy(b.m.me, 'vest')).toBe(true); expect(b.m.buy(b.m.me, 'tools')).toBe(true); expect(b.m.buy(b.m.me, 'ayu')).toBe(true); r.wait(0.4); const f = a.who('Болат'); expect(f).toMatchObject({ money: b.m.me.money, armor: 100, helmet: false, tools: true }); expect(inHand(f.arms).w.id).toBe('ayu'); expect(b.m.me.money).toBe(4000 - 650 - 400 - weapon('ayu').price);
    expect(sg(a).left).toBeGreaterThan(BOMB.prompt + 2); a.m.me.ready = true; r.wait(0.3); expect(sg(a).left).toBeGreaterThan(BOMB.prompt + 2); b.m.me.ready = true; r.wait(0.3); for (const p of [a, b]) expect(sg(p).left).toBeLessThanOrEqual(BOMB.prompt); r.wait(BOMB.prompt); expect(sg(b).stage).toBe('hunt');
    go(a, v3(-350, -1640, 0)); b.put(-350, -1380, 0.1, -90); r.wait(1.8); b.m.me.safe = f.safe = 0; r.wait(0.3); a.at(f); a.keys = B.FIRE; r.wait(0.1); a.keys = 0; r.wait(0.5); expect(b.m.hp, 'the vest takes a part').toBeLessThan(100); expect(b.m.hp).toBeGreaterThan(60); expect(b.m.me.armor).toBeLessThan(100); expect(f.armor).toBe(b.m.me.armor); expect(f.hp).toBe(b.m.hp);
  });

  it('pays everybody for a round once, although a third of all messages gets lost', () => {
    const { r, a, b } = two({ goal: 9 }, { lost: 0.33, lag: 0.08, jitter: 0.06 }); let want = [MONEY.start, MONEY.start], losses = 1; for (let i = 0; i < 6; i++) { r.wait(BOMB.ready + 1.5); expect(sg(b).stage).toBe('hunt'); down(b); r.wait(BOMB.shown + 1.6); want = [want[0]! + MONEY.winRound, want[1]! + consolation(losses)].map((v) => Math.min(MONEY.most, v)); losses = Math.min(MONEY.lossMost, losses + 1); expect([a.m.me.money, b.m.me.money], `round ${i + 1}`).toEqual(want); expect([b.who('Алия').money, a.who('Болат').money]).toEqual(want); for (const p of [a, b]) { expect(sg(p).past).toHaveLength(i + 1); expect(sg(p).losses).toEqual([0, losses]); } }
  });

  it('tells everybody what their money has been paid for, whoever keeps the room', () => {
    const { r, a, b } = planted(), paid = (p: typeof a): [string, number][] => p.of('paid').filter((e) => e.who === p.m.me).map((e) => [e.why, e.sum]), at = sg(b).bomb.p; expect(paid(a)).toEqual([['hand', MONEY.hand]]); expect(paid(b)).toEqual([]); b.m.me.tools = true; go(b, v3(at.x + 24, at.y, at.z)); r.wait(0.3); b.keys = B.USE; r.wait(BOMB.tools + 0.4); b.keys = 0; r.wait(0.3);
    expect(paid(a)).toEqual([['hand', MONEY.hand], ['loss', consolation(1)], ['laid', MONEY.planted]]); expect(paid(b)).toEqual([['hand', MONEY.hand], ['win', MONEY.winBomb]]);
  });
  it('pays whoever plants and whoever defuses, on whichever page that is', () => { const { r, a, b } = planted(); expect(a.m.me.money).toBe(MONEY.start + MONEY.hand); expect(b.m.me.money).toBe(MONEY.start); const p = sg(b).bomb.p; b.m.me.tools = true; go(b, v3(p.x + 24, p.y, p.z)); r.wait(0.3); b.keys = B.USE; r.wait(BOMB.tools + 0.4); b.keys = 0; r.wait(0.3); for (const q of [a, b]) { expect(sg(q)).toMatchObject({ stage: 'over', cause: 'defused', best: { who: b.m.me.id, feat: 'defused', n: 0 } }); expect(q.who('Болат')).toMatchObject({ money: MONEY.start + MONEY.hand + MONEY.winBomb, stars: 1 }); } expect(b.who('Алия').money).toBe(MONEY.start + MONEY.hand + consolation(1) + MONEY.planted); });

  it('shows everybody what lies on the ground, and lets one of them take it', () => {
    const { r, a, b } = two({}, { lost: 0.2 }); arm(a, 'qasqyr'); sg(a).bomb.by = null; r.wait(BOMB.ready + 0.5); go(a, v3(-350, -1500, 0)); go(b, v3(-350, -900, 0)); sg(a).bomb.by = null; Object.assign(sg(a).bomb.p, v3(600, 900, 0)); r.wait(0.5); a.keys = B.DROP; r.wait(0.2); a.keys = 0; r.wait(1.3); for (const p of [a, b]) { expect(p.m.loot.things.map((t) => t.w?.id), p.m.me.name).toEqual(['qasqyr']); expect(p.of('loot')).toHaveLength(1); }
    const c = r.add('ccc', 'Сәуле'); r.wait(4); expect(c.m.loot.things.map((t) => t.w?.id), 'whoever comes later sees it, too').toEqual(['qasqyr']); go(b, b.m.loot.things[0]!.p); r.wait(1.5); expect(b.m.arms.items.map((x) => x.w.id)).toContain('qasqyr'); r.wait(3); for (const p of [a, b, c]) expect(p.m.loot.things, p.m.me.name).toHaveLength(0);
    down(b); r.wait(1.5); for (const p of [a, b, c]) expect(p.m.loot.things.map((t) => t.w?.id), p.m.me.name).toEqual(['qasqyr']); expect(new Set([a, b, c].map((p) => p.m.loot.things[0]!.id)).size).toBe(1);
  });

  it('keeps what the bots have when another page takes them over', () => {
    const { r, a, b } = two({ bots: 5 }), bot = a.m.people.find((f) => f.kind === 'bot')!; Object.assign(bot, { money: 7350, armor: 71, helmet: true, assists: 2, stars: 1 }); for (const id of ['jebe', 'flash', 'smoke']) insert(bot.arms, { ...carried(weapon(id)), ...(weapon(id).grenade ? { mag: 1 } : {}) }); bot.arms.items.find((x) => x.w.id === 'flash')!.mag = 2; r.wait(0.5); r.drop(a); r.wait(4); const f = b.who(bot.name); expect(b.m.keeper).toBe(true); expect(f.kind).toBe('bot'); expect(f).toMatchObject({ money: 7350, armor: 71, helmet: true, assists: 2, stars: 1 }); expect(f.arms.items.map((x) => [x.w.id, x.w.grenade ? x.mag : 0])).toEqual(bot.arms.items.map((x) => [x.w.id, x.w.grenade ? x.mag : 0]));
  });

  it('begins when both sides have somebody, at home, and with the same bomb in the same hands on every page', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'); r.wait(1); expect(sg(a).stage).toBe('ready'); a.m.enter(); r.wait(BOMB.ready + 9); expect(sg(a), 'nobody plays against nobody').toMatchObject({ stage: 'ready', round: 1, waits: true }); expect(sg(a).bomb.by).toBe(a.m.me); b.m.enter(); expect(b.m.me.dead).toBe(0); r.wait(0.8); expect([sg(a), sg(b)].map((s) => [s.stage, s.waits]), 'now it counts').toEqual([['ready', false], ['ready', false]]); expect([a.m.me.team, b.m.me.team]).toEqual([1, 2]);
    for (const p of [a, b]) for (const f of p.m.all) { expect(f.dead).toBe(0); expect(p.m.map.spawns.some((s) => s.team === f.team && dist(s.pos, f.player.pos) < 4), f.name).toBe(true); } r.wait(BOMB.ready); expect(plain(b)).toEqual(plain(a)); expect(sg(b).bomb.by).toBe(b.who('Алия')); expect(sg(a)).toMatchObject({ stage: 'hunt', round: 1 }); expect(Math.abs(sg(a).left - sg(b).left)).toBeLessThan(0.35); expect(a.m.sides).toEqual([0, 0]);
  });

  it('shows everybody how it is planted, ticks and goes off, and everybody near it falls', () => {
    const { r, a, b } = off({}, { lag: 0.08, jitter: 0.05 }), f = b.who('Алия'); go(a, spots(a, 'A')[0]!); r.wait(0.4); const drawn = b.done(f, 'draw').length; a.keys = B.USE; r.wait(1.5); expect(f.works).toBe(true); expect(b.done(f, 'draw').length).toBe(drawn); expect(sg(b).job).toMatchObject({ who: f, what: 'plant', of: BOMB.plant }); expect(sg(b).job!.t).toBeGreaterThan(0.9); r.wait(BOMB.plant - 1.4); a.keys = 0; r.wait(0.5); expect(plain(b)).toEqual(plain(a)); expect(b.done(f, 'draw').length, 'the weapon comes back into the hands').toBeGreaterThan(drawn); expect(sg(b)).toMatchObject({ stage: 'ticking', job: null }); expect(dist(sg(a).bomb.p, sg(b).bomb.p)).toBeLessThan(1); expect(Math.abs(sg(a).left - sg(b).left)).toBeLessThan(0.35);
    for (const p of [a, b]) expect([words(p, 'taken') > 0, words(p, 'planting'), words(p, 'planted')], p.m.me.name).toEqual([true, 1, 1]); const away = b.m.map.spawns.find((s) => dist(s.pos, sg(b).bomb.p) > BOMB.blast + 200)!; go(a, away.pos); go(b, spots(b, 'A')[1]!); r.wait(BOMB.fuse - 1.5); expect([words(a, 'blown'), words(b, 'blown')]).toEqual([0, 0]); expect(words(b, 'beep')).toBeGreaterThan(30); r.wait(2.2);
    for (const p of [a, b]) { expect(words(p, 'blown')).toBe(1); expect(p.m.sides).toEqual([1, 0]); expect(sg(p)).toMatchObject({ stage: 'over', winner: 1, cause: 'blown' }); const k = p.of('kill'); expect(k).toHaveLength(1); expect(k[0]).toMatchObject({ who: p.who('Болат'), by: null }); expect(k[0]!.w!.id).toBe('resonator'); } expect(a.m.hp).toBe(100); expect(b.of('died')).toHaveLength(1);
  });

  it('lets somebody whose page does not decide defuse it, even if they let go of the key at the very moment it is done', () => {
    const { r, a, b } = planted({}, { lag: 0.09, jitter: 0.05 }), p = sg(b).bomb.p; go(b, v3(p.x + 24, p.y, p.z)); r.wait(0.3); expect(sg(b).may(b.m.me)).toBe('defuse'); b.keys = B.USE; r.wait(BOMB.defuse - 1); expect(sg(a).job).toMatchObject({ who: a.who('Болат'), what: 'defuse' }); r.tick(400, () => { const j = sg(b).job; if (j && j.t >= j.of) b.keys = 0; }); for (const q of [a, b]) { expect(sg(q)).toMatchObject({ stage: 'over', winner: 2, cause: 'defused' }); expect(q.m.sides).toEqual([0, 1]); expect([words(q, 'defusing'), words(q, 'defused')]).toEqual([1, 1]); } expect(b.m.arms.phase).not.toBe('none');
  });

  it('keeps those who have fallen down until the next round, and their falls until the end of the match', () => {
    const { r, a, b } = off(); arm(a, 'qasqyr'); go(a, v3(-350, -1640, 0)); b.put(-350, -1380, 0.1, -90); r.wait(1.8); a.m.me.safe = b.m.me.safe = 0; r.wait(0.3); a.at(a.who('Болат')); a.keys = B.FIRE; r.wait(1.5, () => { if (a.who('Болат').dead > 0) a.keys = 0; }); r.wait(0.5); for (const p of [a, b]) { expect(p.who('Болат').dead).toBe(Infinity); expect(p.who('Алия').kills).toBe(1); expect(p.m.sides).toEqual([1, 0]); expect(sg(p)).toMatchObject({ stage: 'over', winner: 1, cause: 'fallen' }); }
    r.wait(BOMB.shown - 2.5); expect(b.m.me.dead).toBe(Infinity); r.wait(2.9); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ stage: 'ready', round: 2 }); for (const f of p.m.all) { expect(f.dead).toBe(0); expect(f.hp).toBe(100); } expect(p.who('Алия').kills).toBe(1); expect(p.who('Болат').deaths).toBe(1); expect(p.m.phase).toBe('play'); }
  });

  it('changes sides on every page once, and ends the match when one side has won enough rounds', () => {
    const { r, a, b } = off({ goal: 3 }); down(b); r.wait(BOMB.shown + 0.6); expect([a.m.me.team, b.m.me.team]).toEqual([1, 2]); r.wait(BOMB.ready); down(b); r.wait(0.5); expect(a.m.sides).toEqual([2, 0]); r.wait(BOMB.shown); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ stage: 'half', round: 2 }); expect(sg(p).left).toBeGreaterThan(BOMB.half - 2); } r.wait(BOMB.half + 1.2);
    for (const p of [a, b]) { expect([p.who('Алия').team, p.who('Болат').team]).toEqual([2, 1]); expect([p.who('Алия').look, p.who('Болат').look]).toEqual(['def', 'att']); expect(p.m.sides).toEqual([0, 2]); expect(sg(p)).toMatchObject({ round: 3, turns: 1 }); expect(sg(p).bomb.by).toBe(p.who('Болат')); for (const f of p.m.all) expect(p.m.map.spawns.some((s) => s.team === f.team && dist(s.pos, f.player.pos) < 4), f.name).toBe(true); }
    r.wait(BOMB.ready); go(b, spots(b, 'B')[0]!); r.wait(0.3); b.keys = B.USE; r.wait(BOMB.plant + 0.5); b.keys = 0; expect(plain(b)).toEqual(plain(a)); expect(sg(a)).toMatchObject({ stage: 'ticking' }); expect(sg(a).bomb.site).toBe('B'); go(a, sg(a).bomb.p); r.wait(0.2); a.keys = B.USE; r.wait(BOMB.defuse + 0.6); a.keys = 0; for (const p of [a, b]) { expect(p.m.sides).toEqual([0, 3]); expect(p.m.phase).toBe('end'); expect(p.m.winner).toBe(2); expect(words(p, 'defused')).toBe(1); }
    r.wait(BOMB.result + 1); for (const p of [a, b]) { expect(p.m.phase).toBe('play'); expect(p.m.sides).toEqual([0, 0]); expect(sg(p)).toMatchObject({ round: 1, match: sg(a).match, turns: 1 }); expect(p.m.all.every((f) => f.kills === 0 && f.deaths === 0)).toBe(true); expect([p.who('Алия').team, p.who('Болат').team], 'everybody stays where they are').toEqual([2, 1]); } expect(plain(b)).toEqual(plain(a));
  });

  it('plays the same kind of match on every page', () => {
    const { r, a, b } = two({ kind: 'light', goal: 3, bots: 2 }); for (const p of [a, b]) { expect(p.m.rules.kind, p.m.me.name).toBe('light'); for (const f of p.m.all) expect([f.money, f.armor, f.helmet, f.tools], f.name).toEqual([1000, 100, true, f.team === 2]); } r.wait(TERMS.light.ready + 0.3); for (const p of [a, b]) expect(sg(p).stage).toBe('hunt'); const lose = (): void => { for (const f of [...a.m.people]) if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); if (b.m.me.team === 2) down(b); else down(a); r.wait(0.5); };
    b.m.me.armor = 3; b.m.me.helmet = false; lose(); r.wait(BOMB.shown + 0.8); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ round: 2, stage: 'ready' }); expect(p.m.me).toMatchObject({ armor: 100, helmet: true }); expect(p.who('Болат')).toMatchObject({ armor: 100, helmet: true, tools: true }); } r.wait(TERMS.light.ready); lose(); r.wait(BOMB.shown + BOMB.half + 1.5);
    for (const p of [a, b]) { expect(sg(p)).toMatchObject({ round: 3, turns: 1 }); expect(p.m.me.money).toBe(1000); expect(p.m.me.tools).toBe(p.m.me.team === 2); expect(p.m.sides).toEqual([0, 2]); } expect([a.m.me.team, b.m.me.team]).toEqual([2, 1]);
  });
  it('has one site and two places on each side when two play against two, and its short overtime on every page', () => {
    const { r, a, b } = two({ kind: 'pairs', goal: 2, bots: 3 }), one = loneSite('sarai'); for (const p of [a, b]) { expect(sg(p).sites.map((x) => x.id)).toEqual([one]); expect([n(p, 1), n(p, 2)]).toEqual([2, 2]); } const c = r.add('ccc', 'Сәуле'); r.wait(0.5); c.m.enter(); r.wait(0.5); const d = r.add('ddd', 'Дәулет'); d.m.side = c.m.me.team; r.wait(0.5); d.m.enter(); r.wait(0.5); expect(d.m.me.team, 'there is no place where they wanted to be').toBe(3 - c.m.me.team); for (const p of [a, b, c, d]) expect([n(p, 1), n(p, 2), bots(p).length], p.m.me.name).toEqual([2, 2, 0]); r.drop(c); r.drop(d); r.wait(0.5);
    const lose = (team: number): void => { r.wait(sg(a).left + 0.3); for (const f of [...a.m.people]) if (f.kind === 'bot' && f.team === team) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); down(a.m.me.team === team ? a : b); r.wait(BOMB.shown + 0.8); if (sg(a).stage === 'half') r.wait(BOMB.half + 0.5); };
    lose(2); for (const p of [a, b]) expect(sg(p)).toMatchObject({ round: 2, turns: 1, target: 2 }); lose(2); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ round: 3, turns: 1, target: 3 }); expect(p.m.sides).toEqual([1, 1]); expect(p.m.me.money).toBe(TERMS.pairs.last); } lose(1); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ round: 4, turns: 2 }); expect(p.m.me.money).toBe(TERMS.pairs.last); }
  });
  it('is full when all places are taken by people', () => {
    const { r, a, b } = two({ kind: 'pairs', goal: 9, bots: 3 }), c = r.add('ccc', 'Сәуле'), d = r.add('ddd', 'Дәулет'); r.wait(0.5); for (const p of [c, d]) expect(p.m.full).toBe(false); c.m.enter(); r.wait(0.5); d.m.enter(); r.wait(0.5); for (const p of [a, b, c, d]) expect(p.m.full, 'whoever plays has a place').toBe(false); const e = r.add('eee', 'Ерлан'); r.wait(0.5); expect(e.m.full).toBe(true); e.m.enter(); r.wait(0.5); expect(e.m.absent, 'nobody can come in').toBe(true); expect([n(a, 1), n(a, 2)]).toEqual([2, 2]); r.drop(c); r.wait(0.5); expect(e.m.full).toBe(false); e.m.enter(); expect(e.m.absent).toBe(false);
  });
  it('goes into overtime on every page: ten thousand for everybody, and nothing else', () => {
    const { r, a, b } = off({ goal: 2 }); down(b); r.wait(0.5); a.m.me.ready = b.m.me.ready = true; r.wait(BOMB.shown + 1); expect(sg(b).stage).toBe('half'); r.wait(2); expect(sg(a).left, 'nobody has said so in the break').toBeGreaterThan(BOMB.prompt); b.m.me.ready = true; r.wait(1); expect(sg(a).left).toBeGreaterThan(BOMB.prompt); a.m.me.ready = true; r.wait(1); for (const p of [a, b]) { expect(sg(p).stage).toBe('half'); expect(sg(p).left).toBeLessThan(BOMB.prompt); } r.wait(BOMB.prompt + 0.5);
    for (const p of [a, b]) { expect(sg(p)).toMatchObject({ stage: 'ready', round: 2, turns: 1 }); expect(p.m.me.money).toBe(MONEY.start); } r.wait(BOMB.ready); b.m.me.money = 5000; b.m.buy(b.m.me, 'qasqyr'); down(a); r.wait(BOMB.shown + 1); expect(sg(b).stage).toBe('half'); const teams = [a.m.me.team, b.m.me.team]; r.wait(BOMB.half + 0.5);
    for (const p of [a, b]) { expect(sg(p)).toMatchObject({ stage: 'ready', round: 3, turns: 1 }); expect(p.m.sides).toEqual([1, 1]); expect(p.m.phase).toBe('play'); expect(p.m.me.money).toBe(MONEY.last); expect(p.m.me.arms.items.map((i) => i.w.slot).sort()).toEqual([2, 3]); } expect([a.m.me.team, b.m.me.team], 'nobody changes sides now').toEqual(teams); expect(plain(b)).toEqual(plain(a));
  });
  it('lets those who come late watch until the next round, on the side that needs them', () => {
    const { r, a, b } = off({ bots: 2 }); down(b); for (const f of a.m.people) if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); r.wait(BOMB.shown + BOMB.ready + BOMB.fresh + 2); expect(sg(a)).toMatchObject({ round: 2, stage: 'hunt' }); const c = r.add('ccc', 'Сәуле'); r.wait(0.6); expect(c.m.open).toBe(true); expect(plain(c)).toEqual(plain(a)); expect(c.log.filter((e) => e.type === 'bomb'), 'what was before is no news').toEqual([]); c.m.enter(); r.wait(0.5); expect(c.m.me.dead).toBe(Infinity); expect(a.who('Сәуле').dead).toBe(Infinity); expect(sg(a).stage).toBe('hunt');
    r.wait(2); expect(c.m.me.dead).toBe(Infinity); down(b); a.m.people.forEach((f) => { if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); }); r.wait(BOMB.shown + 1.4); expect(sg(c)).toMatchObject({ round: 3, stage: 'ready' }); expect(c.m.me.dead).toBe(0); expect(a.who('Сәуле').dead).toBe(0); expect(plain(c)).toEqual(plain(a)); const d = r.add('ddd', 'Дәулет'); r.wait(BOMB.ready + 2); d.m.enter(); expect(d.m.me.dead, 'it has only just begun').toBe(0);
  });

  it('goes on when the page that keeps the room is gone, with everything as it was', () => {
    const { r, a, b } = planted({ bots: 4 }), c = r.add('ccc', 'Сәуле'); r.wait(0.6); expect(plain(c)).toEqual(plain(a)); const bot = b.m.people.find((f) => f.kind === 'far' && f.id !== b.who('Алия').id && f.team === 2)!, fallen = a.who(bot.name); a.m.hurt(fallen, 500, null, 'chest', null, v3(1, 0, 0)); r.wait(0.6); expect(bot.dead).toBe(Infinity); const before = plain(b), left = sg(b).left; r.drop(a); r.wait(4.5); expect(b.m.keeper).toBe(true); expect(b.who(bot.name).kind).toBe('bot'); expect(bot.dead, 'whoever has fallen waits for the next round').toBe(Infinity); expect(plain(b)).toEqual(before); expect(plain(c)).toEqual(before); expect(sg(b).left).toBeLessThan(left - 4);
    r.wait(sg(b).left + 0.5); for (const p of [b, c]) { expect(sg(p)).toMatchObject({ stage: 'over', winner: 1, cause: 'blown' }); expect(words(p, 'blown')).toBe(1); } r.wait(BOMB.shown + 0.5); for (const p of [b, c]) { expect(sg(p)).toMatchObject({ round: 2, stage: 'ready' }); expect(p.m.all.every((f) => f.dead === 0 || f === c.m.me || f.name === 'Сәуле')).toBe(true); }
  });

  it('goes on with the same score when that page goes before a later round', () => {
    const { r, a, b } = off({ bots: 4, goal: 6 }); for (const f of a.m.people) if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); down(b); r.wait(BOMB.shown + 1); expect(sg(b)).toMatchObject({ stage: 'ready', round: 2, match: 1, wins: [1, 0] }); r.drop(a); r.wait(5); expect(b.m.keeper).toBe(true); expect(sg(b)).toMatchObject({ stage: 'ready', round: 2, match: 1, wins: [1, 0] }); r.wait(BOMB.ready); expect(sg(b)).toMatchObject({ stage: 'hunt', round: 2, match: 1, wins: [1, 0] });
  });

  it('lets the bomb fall where its carrier has fallen, has put it down or has left the room, and somebody else take it', () => {
    const { r, a, b } = two({ bots: 5 }), c = r.add('ccc', 'Сәуле'); r.wait(0.6); c.m.enter(); r.wait(BOMB.ready + 0.4); expect(c.m.me.team).toBe(1); const has = (): (string | null)[] => [a, b, c].filter((p) => r.pages.includes(p)).map((p) => sg(p).bomb.by?.name ?? null); go(c, v3(-350, -1640, 0)); go(a, v3(-350, -1500, 0)); r.wait(0.3); const first = sg(a).bomb.by === a.m.me ? a : c, second = first === a ? c : a; expect(has()).toEqual([first.m.me.name, first.m.me.name, first.m.me.name]);
    first.keys = B.DROP; r.wait(0.2); first.keys = 0; r.wait(0.3); expect(has()).toEqual([null, null, null]); for (const p of [a, b, c]) { expect(words(p, 'dropped')).toBe(1); expect(dist(sg(p).bomb.p, first.m.player.pos)).toBeGreaterThan(45); } go(second, sg(a).bomb.p); r.wait(0.5); expect(new Set(has())).toEqual(new Set([second.m.me.name])); const at = { ...second.m.player.pos }; if (second === c) { r.drop(c); r.wait(0.6); expect(has()).toEqual([null, null]); for (const p of [a, b]) expect(dist(sg(p).bomb.p, at)).toBeLessThan(30); } else { down(second); r.wait(0.5); expect(has()).toEqual([null, null, null]); for (const p of [a, b, c]) expect(dist(sg(p).bomb.p, at)).toBeLessThan(30); }
  });

  it('leaves out whoever is not at the keys when a round begins, until they are back', () => {
    const { r, a, b } = off(); b.m.away = true; down(b); r.wait(BOMB.shown + 0.8); expect(sg(b)).toMatchObject({ round: 2, stage: 'ready' }); expect(b.m.me.dead).toBe(Infinity); expect(a.who('Болат').dead).toBe(Infinity); b.log.length = 0; b.m.away = false; r.wait(0.5); expect(b.m.me.dead).toBe(0); expect(b.of('spawn')).toHaveLength(1); expect(a.who('Болат').dead).toBe(0); expect(b.m.map.spawns.some((s) => s.team === 2 && dist(s.pos, b.m.player.pos) < 4)).toBe(true);
    r.wait(BOMB.ready + 0.3); b.m.away = true; r.wait(0.8); down(b); r.wait(1); b.m.away = false; r.wait(1); expect(b.m.me.dead, 'whoever has fallen stays down').toBe(Infinity);
  });

  it('lets people change sides for the next round, and shares out the bots anew', () => {
    const { r, a, b } = off({ bots: 5 }); expect([n(a, 1), n(a, 2)]).toEqual([3, 3]); b.m.me.wish = 1; r.wait(0.5); expect(a.who('Болат').wish).toBe(1); expect(b.m.me.team, 'not before').toBe(2); for (const f of [...a.m.people]) if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); down(b); r.wait(BOMB.shown + 0.9); for (const p of [a, b]) { expect(sg(p).round).toBe(2); expect([p.who('Алия').team, p.who('Болат').team]).toEqual([1, 1]); expect([n(p, 1), n(p, 2)]).toEqual([3, 3]); expect(p.m.all.every((f) => f.look === (f.team === 1 ? 'att' : 'def'))).toBe(true); expect(p.who('Болат').wish).toBe(0); }
  });

  it('comes to the same end on every page, although a quarter of all messages gets lost', () => {
    // a match of this kind has no overtime, so it is over after nine rounds at the latest
    const { r, a, b } = two({ bots: 4, goal: 5, level: 1, kind: 'light' }, { lost: 0.25, lag: 0.07, jitter: 0.06 }); a.m.asleep = false; b.m.away = true; const seen: string[][] = [[], []]; let ends = 0; for (let i = 0; i < 64 * 2400 && ends < 1; i++) { r.tick(); [a, b].forEach((p, k) => { const s = sg(p), t = `${s.match}.${s.round} ${s.winner} ${s.cause}`; if (s.stage === 'over' && seen[k]!.at(-1) !== t) seen[k]!.push(t); }); if (a.m.phase === 'end' && b.m.phase === 'end') ends++; } expect(ends).toBe(1); r.wait(1); expect(seen[0]!.length).toBeGreaterThan(2); expect(seen[1]).toEqual(seen[0]); expect(b.m.sides).toEqual(a.m.sides); for (const f of a.m.all) { const o: Fighter = b.who(f.name); expect([o.team, o.kills, o.deaths], f.name).toEqual([f.team, f.kills, f.deaths]); }
  });
});
