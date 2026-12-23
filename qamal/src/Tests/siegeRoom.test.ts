import { describe, expect, it } from 'vitest';
import { BOMB, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { RESULT, type Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import type { Siege } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { navOf } from './helpers.ts';
import { Page, Room } from './hall.ts';

type Word = Extract<GameEvent, { type: 'bomb' }>['what'];
const RULES: Partial<Rules> = { mode: 'bomb', bots: 0, goal: 4 };
const sg = (p: Page): Siege => p.m.siege!, words = (p: Page, what: Word): number => p.log.filter((e) => e.type === 'bomb' && e.what === what).length;
/** What everybody has to agree on. */
const plain = (p: Page): object => { const s = sg(p); return { stage: s.stage, round: s.round, match: s.match, wins: s.wins, flipped: s.flipped, winner: s.winner, cause: s.cause, by: s.bomb.by?.name ?? null, set: s.bomb.set, site: s.bomb.site }; };
/** Free places on a site, those next to its middle first. */
const spots = (p: Page, id: 'A' | 'B'): V3[] => { const s = p.m.map.sites.find((x) => x.id === id)!, n = navOf(p.m.map.meta.id), c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0); return n.areas.filter((a) => a.x1 - a.x0 > 60 && a.y1 - a.y0 > 60).map((a) => n.center(a)).filter((q) => sg(p).siteAt(q) === id).sort((a, b) => dist(a, c) - dist(b, c)); };
const go = (p: Page, q: V3): Page => p.put(q.x, q.y, q.z + 0.05);
/** Aliya has opened a room for the mode with the bomb, Bolat has come in, and the first round is about to begin: she attacks, he defends. */
const two = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', { ...RULES, ...rules }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); expect(b.m.open).toBe(true); b.m.enter(); r.wait(0.6); expect([a.m.me.team, b.m.me.team]).toEqual([1, 2]); return { r, a, b }; };
/** The same, and everybody may move. */
const off = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = two(rules, line); t.r.wait(BOMB.ready + 0.3); expect([sg(t.a).stage, sg(t.b).stage]).toEqual(['hunt', 'hunt']); return t; };
/** Aliya has planted the bomb at A. */
const planted = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = off(rules, line); go(t.a, spots(t.a, 'A')[0]!); t.r.wait(0.3); t.a.keys = B.USE; t.r.wait(BOMB.plant + 0.2); t.a.keys = 0; t.r.wait(0.4); expect([sg(t.a).stage, sg(t.b).stage]).toEqual(['ticking', 'ticking']); return t; };
const down = (p: Page): void => { p.m.hurt(p.m.me, 500, null, 'chest', null, v3(1, 0, 0)); };

describe('a room with the bomb', () => {
  it('begins when both sides have somebody, at home, and with the same bomb in the same hands on every page', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'); r.wait(1); expect(sg(a).stage).toBe('ready'); a.m.enter(); r.wait(BOMB.ready + 9); expect(sg(a).stage, 'alone one may try things out').toBe('hunt'); expect(sg(a).bomb.by).toBe(a.m.me); go(a, spots(a, 'A')[0]!); b.m.enter(); expect(b.m.me.dead).toBe(0); r.wait(0.8); expect([sg(a).stage, sg(b).stage], 'now it counts').toEqual(['ready', 'ready']); expect([a.m.me.team, b.m.me.team]).toEqual([1, 2]);
    for (const p of [a, b]) for (const f of p.m.all) { expect(f.dead).toBe(0); expect(p.m.map.spawns.some((s) => s.team === f.team && dist(s.pos, f.player.pos) < 4), f.name).toBe(true); } r.wait(BOMB.ready); expect(plain(b)).toEqual(plain(a)); expect(sg(b).bomb.by).toBe(b.who('Алия')); expect(sg(a)).toMatchObject({ stage: 'hunt', round: 1 }); expect(Math.abs(sg(a).left - sg(b).left)).toBeLessThan(0.35); expect(a.m.sides).toEqual([0, 0]);
  });

  it('shows everybody how it is planted, ticks and goes off, and everybody near it falls', () => {
    const { r, a, b } = off({}, { lag: 0.08, jitter: 0.05 }), f = b.who('Алия'); go(a, spots(a, 'A')[0]!); r.wait(0.4); const drawn = b.done(f, 'draw').length; a.keys = B.USE; r.wait(1.5); expect(f.works).toBe(true); expect(b.done(f, 'draw').length).toBe(drawn); expect(sg(b).job).toMatchObject({ who: f, what: 'plant', of: BOMB.plant }); expect(sg(b).job!.t).toBeGreaterThan(0.9); r.wait(BOMB.plant - 1.4); a.keys = 0; r.wait(0.5); expect(plain(b)).toEqual(plain(a)); expect(b.done(f, 'draw').length, 'the weapon comes back into the hands').toBeGreaterThan(drawn); expect(sg(b)).toMatchObject({ stage: 'ticking', job: null }); expect(dist(sg(a).bomb.p, sg(b).bomb.p)).toBeLessThan(1); expect(Math.abs(sg(a).left - sg(b).left)).toBeLessThan(0.35);
    for (const p of [a, b]) expect([words(p, 'taken') > 0, words(p, 'planting'), words(p, 'planted')], p.m.me.name).toEqual([true, 1, 1]); const away = b.m.map.spawns.find((s) => dist(s.pos, sg(b).bomb.p) > BOMB.blast + 200)!; go(a, away.pos); go(b, spots(b, 'A')[1]!); r.wait(BOMB.fuse - 1.5); expect([words(a, 'blown'), words(b, 'blown')]).toEqual([0, 0]); expect(words(b, 'beep')).toBeGreaterThan(30); r.wait(2.2);
    for (const p of [a, b]) { expect(words(p, 'blown')).toBe(1); expect(p.m.sides).toEqual([1, 0]); expect(sg(p)).toMatchObject({ stage: 'over', winner: 1, cause: 'blown' }); const k = p.of('kill'); expect(k).toHaveLength(1); expect(k[0]).toMatchObject({ who: p.who('Болат'), by: null }); expect(k[0]!.w!.id).toBe('resonator'); } expect(a.m.hp).toBe(100); expect(b.of('died')).toHaveLength(1);
  });

  it('lets somebody whose page does not decide defuse it, even if they let go of the key at the very moment it is done', () => {
    const { r, a, b } = planted({}, { lag: 0.09, jitter: 0.05 }), p = sg(b).bomb.p; go(b, v3(p.x + 24, p.y, p.z)); r.wait(0.3); expect(sg(b).may(b.m.me)).toBe('defuse'); b.keys = B.USE; r.wait(BOMB.defuse - 1); expect(sg(a).job).toMatchObject({ who: a.who('Болат'), what: 'defuse' }); r.tick(400, () => { const j = sg(b).job; if (j && j.t >= j.of - DT) b.keys = 0; }); for (const q of [a, b]) { expect(sg(q)).toMatchObject({ stage: 'over', winner: 2, cause: 'defused' }); expect(q.m.sides).toEqual([0, 1]); expect([words(q, 'defusing'), words(q, 'defused')]).toEqual([1, 1]); } expect(b.m.arms.phase).not.toBe('none');
  });

  it('keeps those who have fallen down until the next round, and their falls until the end of the match', () => {
    const { r, a, b } = off(); go(a, v3(-350, -1640, 0)); b.put(-350, -1380, 0.1, -90); r.wait(1.8); a.m.me.safe = b.m.me.safe = 0; r.wait(0.3); a.at(a.who('Болат')); a.keys = B.FIRE; r.wait(1.5, () => { if (a.who('Болат').dead > 0) a.keys = 0; }); r.wait(0.5); for (const p of [a, b]) { expect(p.who('Болат').dead).toBe(Infinity); expect(p.who('Алия').kills).toBe(1); expect(p.m.sides).toEqual([1, 0]); expect(sg(p)).toMatchObject({ stage: 'over', winner: 1, cause: 'fallen' }); }
    r.wait(BOMB.shown - 2.5); expect(b.m.me.dead).toBe(Infinity); r.wait(2.9); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ stage: 'ready', round: 2 }); for (const f of p.m.all) { expect(f.dead).toBe(0); expect(f.hp).toBe(100); } expect(p.who('Алия').kills).toBe(1); expect(p.who('Болат').deaths).toBe(1); expect(p.m.phase).toBe('play'); }
  });

  it('changes sides on every page once, and ends the match when one side has won enough rounds', () => {
    const { r, a, b } = off({ goal: 3 }); down(b); r.wait(BOMB.shown + 0.6); expect([a.m.me.team, b.m.me.team]).toEqual([1, 2]); r.wait(BOMB.ready); down(b); r.wait(0.5); expect(a.m.sides).toEqual([2, 0]); r.wait(BOMB.shown + 1.2);
    for (const p of [a, b]) { expect([p.who('Алия').team, p.who('Болат').team]).toEqual([2, 1]); expect([p.who('Алия').look, p.who('Болат').look]).toEqual(['def', 'att']); expect(p.m.sides).toEqual([0, 2]); expect(sg(p)).toMatchObject({ round: 3, flipped: true }); expect(sg(p).bomb.by).toBe(p.who('Болат')); for (const f of p.m.all) expect(p.m.map.spawns.some((s) => s.team === f.team && dist(s.pos, f.player.pos) < 4), f.name).toBe(true); }
    r.wait(BOMB.ready); go(b, spots(b, 'B')[0]!); r.wait(0.3); b.keys = B.USE; r.wait(BOMB.plant + 0.5); b.keys = 0; expect(plain(b)).toEqual(plain(a)); expect(sg(a)).toMatchObject({ stage: 'ticking' }); expect(sg(a).bomb.site).toBe('B'); go(a, sg(a).bomb.p); r.wait(0.2); a.keys = B.USE; r.wait(BOMB.defuse + 0.6); a.keys = 0; for (const p of [a, b]) { expect(p.m.sides).toEqual([0, 3]); expect(p.m.phase).toBe('end'); expect(p.m.winner).toBe(2); expect(words(p, 'defused')).toBe(1); }
    r.wait(RESULT + 1); for (const p of [a, b]) { expect(p.m.phase).toBe('play'); expect(p.m.sides).toEqual([0, 0]); expect(sg(p)).toMatchObject({ round: 1, match: sg(a).match, flipped: false }); expect(p.m.all.every((f) => f.kills === 0 && f.deaths === 0)).toBe(true); expect([p.who('Алия').team, p.who('Болат').team], 'everybody stays where they are').toEqual([2, 1]); } expect(plain(b)).toEqual(plain(a));
  });

  it('lets those who come late watch until the next round, on the side that needs them', () => {
    const { r, a, b } = off({ bots: 2 }); down(b); for (const f of a.m.people) if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); r.wait(BOMB.shown + BOMB.ready + BOMB.fresh + 2); expect(sg(a)).toMatchObject({ round: 2, stage: 'hunt' }); const c = r.add('ccc', 'Сәуле'); r.wait(0.6); expect(c.m.open).toBe(true); expect(plain(c)).toEqual(plain(a)); expect(c.log.filter((e) => e.type === 'bomb'), 'what was before is no news').toEqual([]); c.m.enter(); r.wait(0.5); expect(c.m.me.dead).toBe(Infinity); expect(a.who('Сәуле').dead).toBe(Infinity); expect(sg(a).stage).toBe('hunt');
    r.wait(2); expect(c.m.me.dead).toBe(Infinity); down(b); a.m.people.forEach((f) => { if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); }); r.wait(BOMB.shown + 1.4); expect(sg(c)).toMatchObject({ round: 3, stage: 'ready' }); expect(c.m.me.dead).toBe(0); expect(a.who('Сәуле').dead).toBe(0); expect(plain(c)).toEqual(plain(a)); const d = r.add('ddd', 'Дәулет'); r.wait(BOMB.ready + 2); d.m.enter(); expect(d.m.me.dead, 'it has only just begun').toBe(0);
  });

  it('goes on when the page that keeps the room is gone, with everything as it was', () => {
    const { r, a, b } = planted({ bots: 4 }), c = r.add('ccc', 'Сәуле'); r.wait(0.6); expect(plain(c)).toEqual(plain(a)); const bot = b.m.people.find((f) => f.kind === 'far' && f.id !== b.who('Алия').id && f.team === 2)!, fallen = a.who(bot.name); a.m.hurt(fallen, 500, null, 'chest', null, v3(1, 0, 0)); r.wait(0.6); expect(bot.dead).toBe(Infinity); const before = plain(b), left = sg(b).left; r.drop(a); r.wait(4.5); expect(b.m.keeper).toBe(true); expect(b.who(bot.name).kind).toBe('bot'); expect(bot.dead, 'whoever has fallen waits for the next round').toBe(Infinity); expect(plain(b)).toEqual(before); expect(plain(c)).toEqual(before); expect(sg(b).left).toBeLessThan(left - 4);
    r.wait(sg(b).left + 0.5); for (const p of [b, c]) { expect(sg(p)).toMatchObject({ stage: 'over', winner: 1, cause: 'blown' }); expect(words(p, 'blown')).toBe(1); } r.wait(BOMB.shown + 0.5); for (const p of [b, c]) { expect(sg(p)).toMatchObject({ round: 2, stage: 'ready' }); expect(p.m.all.every((f) => f.dead === 0 || f === c.m.me || f.name === 'Сәуле')).toBe(true); }
  });

  it('lets the bomb fall where its carrier has fallen, has put it down or has left the room, and somebody else take it', () => {
    const { r, a, b } = two({ bots: 4 }), c = r.add('ccc', 'Сәуле'); r.wait(0.6); c.m.enter(); r.wait(BOMB.ready + 0.4); expect(c.m.me.team, 'three on the other side').toBe(1); const has = (): (string | null)[] => [a, b, c].filter((p) => r.pages.includes(p)).map((p) => sg(p).bomb.by?.name ?? null); go(c, v3(-350, -1640, 0)); go(a, v3(-350, -1500, 0)); r.wait(0.3); const first = sg(a).bomb.by === a.m.me ? a : c, second = first === a ? c : a; expect(has()).toEqual([first.m.me.name, first.m.me.name, first.m.me.name]);
    first.keys = B.DROP; r.wait(0.2); first.keys = 0; r.wait(0.3); expect(has()).toEqual([null, null, null]); for (const p of [a, b, c]) { expect(words(p, 'dropped')).toBe(1); expect(dist(sg(p).bomb.p, first.m.player.pos)).toBeGreaterThan(45); } go(second, sg(a).bomb.p); r.wait(0.5); expect(new Set(has())).toEqual(new Set([second.m.me.name])); const at = { ...second.m.player.pos }; if (second === c) { r.drop(c); r.wait(0.6); expect(has()).toEqual([null, null]); for (const p of [a, b]) expect(dist(sg(p).bomb.p, at)).toBeLessThan(30); } else { down(second); r.wait(0.5); expect(has()).toEqual([null, null, null]); for (const p of [a, b, c]) expect(dist(sg(p).bomb.p, at)).toBeLessThan(30); }
  });

  it('leaves out whoever is not at the keys when a round begins, until they are back', () => {
    const { r, a, b } = off(); b.m.away = true; down(b); r.wait(BOMB.shown + 0.8); expect(sg(b)).toMatchObject({ round: 2, stage: 'ready' }); expect(b.m.me.dead).toBe(Infinity); expect(a.who('Болат').dead).toBe(Infinity); b.log.length = 0; b.m.away = false; r.wait(0.5); expect(b.m.me.dead).toBe(0); expect(b.of('spawn')).toHaveLength(1); expect(a.who('Болат').dead).toBe(0); expect(b.m.map.spawns.some((s) => s.team === 2 && dist(s.pos, b.m.player.pos) < 4)).toBe(true);
    down(b); r.wait(BOMB.shown + 0.3); b.m.away = true; r.wait(0.8); down(b); r.wait(1); b.m.away = false; r.wait(1); expect(b.m.me.dead, 'whoever has fallen stays down').toBe(Infinity);
  });

  it('lets people change sides for the next round, and shares out the bots anew', () => {
    const { r, a, b } = off({ bots: 4 }), n = (p: Page, t: number): number => p.m.all.filter((f) => f.team === t).length; expect([n(a, 1), n(a, 2)]).toEqual([3, 3]); b.m.me.wish = 1; r.wait(0.5); expect(a.who('Болат').wish).toBe(1); expect(b.m.me.team, 'not before').toBe(2); for (const f of [...a.m.people]) if (f.kind === 'bot' && f.team === 2) a.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); down(b); r.wait(BOMB.shown + 0.9); for (const p of [a, b]) { expect(sg(p).round).toBe(2); expect([p.who('Алия').team, p.who('Болат').team]).toEqual([1, 1]); expect([n(p, 1), n(p, 2)]).toEqual([3, 3]); expect(p.m.all.every((f) => f.look === (f.team === 1 ? 'att' : 'def'))).toBe(true); expect(p.who('Болат').wish).toBe(0); }
  });

  it('comes to the same end on every page, although a quarter of all messages gets lost', () => {
    const { r, a, b } = two({ bots: 4, goal: 3, level: 1 }, { lost: 0.25, lag: 0.07, jitter: 0.06 }); a.m.asleep = false; b.m.away = true; const seen: string[][] = [[], []]; let ends = 0; for (let i = 0; i < 64 * 420 && ends < 1; i++) { r.tick(); [a, b].forEach((p, k) => { const s = sg(p), t = `${s.match}.${s.round} ${s.winner} ${s.cause}`; if (s.stage === 'over' && seen[k]!.at(-1) !== t) seen[k]!.push(t); }); if (a.m.phase === 'end' && b.m.phase === 'end') ends++; } expect(ends).toBe(1); expect(seen[0]!.length).toBeGreaterThan(2); expect(seen[1]).toEqual(seen[0]); expect(b.m.sides).toEqual(a.m.sides); for (const f of a.m.all) { const o: Fighter = b.who(f.name); expect([o.team, o.kills, o.deaths], f.name).toEqual([f.team, f.kills, f.deaths]); }
  });
});
