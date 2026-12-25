import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import type { Rules } from '../Game/match.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist, v3 } from '../Physics/vec.ts';
import { askOf } from '../UI/siegeMath.ts';
import { Page, Room } from './hall.ts';

const RULES: Partial<Rules> = { mode: 'bomb', bots: 0, goal: 13, warm: true }, FULL = 9;
const sg = (p: Page): Siege => p.m.siege!, bots = (p: Page): number => p.m.all.filter((f) => p.m.bot(f)).length, n = (p: Page, t: number): number => p.m.all.filter((f) => f.team === t).length, teams = (...l: Page[]): number[] => l.map((p) => p.m.me.team);
const down = (p: Page): void => { p.m.hurt(p.m.me, 500, null, 'chest', null, v3(1, 0, 0)); };
/** Falls, and with them every bot of that side. */
const lose = (keeper: Page, team: number, ...l: Page[]): void => { for (const f of [...keeper.m.people]) if (f.kind === 'bot' && f.team === team) keeper.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); for (const p of l) if (p.m.me.team === team) down(p); };
/** Aliya keeps the room and has come in; Bolat has come in after her. They warm up. */
const two = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', { ...RULES, ...rules }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(0.6); return { r, a, b }; };
/** The same, and the first round is about to begin. */
const first = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = two(rules, line); t.a.m.me.ready = t.b.m.me.ready = true; t.r.wait(BOMB.prompt + 0.6); for (const p of [t.a, t.b]) expect(sg(p)).toMatchObject({ stage: 'ready', round: 1 }); return t; };
/** The same, and everybody may move. */
const off = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const t = first(rules, line); t.r.wait(BOMB.ready + 0.3); for (const p of [t.a, t.b]) expect(sg(p).stage).toBe('hunt'); return t; };

describe('a room without bots', () => {
  it('has nobody in it but people, one against one from the beginning to the end', () => {
    const { r, a, b } = two({ goal: 2 }), check = (): void => { for (const p of [a, b]) expect([n(p, ATTACK), n(p, DEFEND), bots(p)], p.m.me.name).toEqual([1, 1, 0]); }; expect(teams(a, b)).toEqual([ATTACK, DEFEND]); check(); a.m.me.ready = b.m.me.ready = true; r.wait(BOMB.prompt + 0.6 + BOMB.ready); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'hunt', round: 1, lonely: false }); expect(sg(a).bomb.by).toBe(a.m.me); check();
    down(b); r.wait(0.5); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'over', winner: ATTACK, cause: 'fallen', wins: [1, 0] }); r.wait(BOMB.shown + BOMB.half + 1); for (const p of [a, b]) expect(sg(p)).toMatchObject({ round: 2, turns: 1, wins: [0, 1] }); expect(teams(a, b)).toEqual([DEFEND, ATTACK]); check(); r.wait(BOMB.ready); expect(sg(b).bomb.by, 'the only attacker has the bomb').toBe(b.m.me); down(b); r.wait(0.5); for (const p of [a, b]) { expect(p.m.phase).toBe('end'); expect(p.m.winner).toBe(DEFEND); } check();
  });
  it('waits before the match until somebody is on the other side, even if the player wants to begin', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', RULES); a.m.enter(); r.wait(2); a.m.me.ready = true; r.wait(BOMB.warm + 5); expect(sg(a)).toMatchObject({ stage: 'warm', round: 0, waits: true }); expect(sg(a).left).toBeCloseTo(BOMB.warm, 1); const b = r.add('bbb', 'Болат'); r.wait(3); expect(sg(a).waits, 'he only looks at the page of the room').toBe(true); b.m.enter(); r.wait(1); for (const p of [a, b]) expect(sg(p).waits, p.m.me.name).toBe(false); expect(sg(a).left).toBeLessThan(BOMB.warm);
    b.m.me.ready = true; r.wait(BOMB.prompt + 0.6); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'ready', round: 1 });
  });
  it('gives whoever comes the empty side, whatever they had wished for; when both have somebody they may choose', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.side = ATTACK; r.wait(0.3); b.m.enter(); expect(teams(a, b)).toEqual([ATTACK, DEFEND]); r.wait(0.6); const c = r.add('ccc', 'Сәуле'); r.wait(0.5); c.m.side = ATTACK; c.m.enter(); r.wait(0.5); expect(teams(a, b, c)).toEqual([ATTACK, DEFEND, ATTACK]); r.wait(5); expect(teams(a, b, c), 'and stay there').toEqual([ATTACK, DEFEND, ATTACK]);
  });
  it('leaves it to somebody who still looks at the page of the room, if they would like to stand there', () => {
    const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'), c = r.add('ccc', 'Сәуле'); a.m.enter(); r.wait(0.6); b.m.side = ATTACK; c.m.side = DEFEND; r.wait(0.4); b.m.enter(); r.wait(6); expect(teams(a, b)).toEqual([ATTACK, ATTACK]); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'warm', waits: true }); c.m.enter(); r.wait(1); expect(teams(a, b, c)).toEqual([ATTACK, ATTACK, DEFEND]); for (const p of [a, b, c]) expect(sg(p).waits, p.m.me.name).toBe(false);
    const q = new Room(), d = q.add('aaa', 'Алия', RULES), e = q.add('bbb', 'Болат'), f = q.add('ccc', 'Сәуле'); d.m.enter(); q.wait(0.6); e.m.side = ATTACK; f.m.side = DEFEND; q.wait(0.4); e.m.enter(); q.wait(3); d.m.me.wish = DEFEND; q.wait(2); expect(teams(d, e), 'whoever wants to begin without them goes over').toEqual([DEFEND, ATTACK]); expect(sg(e).waits).toBe(false); expect(d.m.me.wish).toBe(0); q.wait(3); expect(teams(d, e)).toEqual([DEFEND, ATTACK]);
  });
  it('does not wait for them once the match has begun', () => {
    const { r, a, b } = off(), c = r.add('ccc', 'Сәуле'); r.wait(0.5); c.m.side = DEFEND; b.m.me.wish = ATTACK; r.wait(0.5); down(b); r.wait(BOMB.shown + 1.5); expect(teams(a, b)).toEqual([DEFEND, ATTACK]); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'ready', round: 2, waits: false });
  });
  it('shares out two who come in on the same side at the same moment', () => {
    for (const names of [['aaa', 'bbb'], ['bcd', 'abc'], ['fkl', 'eij']] as const) { const r = new Room(), a = r.add(names[0], 'Алия', RULES), b = r.add(names[1], 'Болат'); r.wait(1); a.m.side = b.m.side = DEFEND; a.m.enter(); b.m.enter(); expect(teams(a, b)).toEqual([DEFEND, DEFEND]); r.wait(3); expect(teams(a, b).sort(), names[0]).toEqual([ATTACK, DEFEND]); const now = teams(a, b); for (const p of [a, b]) { expect([p.who('Алия').team, p.who('Болат').team]).toEqual(now); expect(p.m.me.look).toBe(p.m.me.team === ATTACK ? 'att' : 'def'); expect(p.m.map.spawns.some((s) => s.team === p.m.me.team && dist(s.pos, p.m.player.pos) < 4), p.m.me.name).toBe(true); } r.wait(6); expect(teams(a, b), 'once is enough').toEqual(now); }
  });
  it('lets one change sides by trading places with the other', () => {
    const { r, a, b } = off(); b.m.me.wish = ATTACK; r.wait(0.5); expect(teams(a, b)).toEqual([ATTACK, DEFEND]); down(b); r.wait(BOMB.shown + 1); for (const p of [a, b]) { expect(sg(p)).toMatchObject({ round: 2, stage: 'ready' }); expect([p.who('Алия').team, p.who('Болат').team]).toEqual([DEFEND, ATTACK]); } r.wait(BOMB.ready + 1); expect(sg(a)).toMatchObject({ round: 2, stage: 'hunt' }); expect(teams(a, b)).toEqual([DEFEND, ATTACK]);
    const t = two(); t.a.m.me.wish = DEFEND; t.a.m.me.ready = t.b.m.me.ready = true; t.r.wait(BOMB.prompt + 1.5); for (const p of [t.a, t.b]) { expect(sg(p)).toMatchObject({ stage: 'ready', round: 1 }); expect([p.who('Алия').team, p.who('Болат').team], 'before the match too').toEqual([DEFEND, ATTACK]); }
  });
});

describe('a round without bots', () => {
  it('is won when the other one leaves, but no more than this one', () => {
    const { r, a, b } = off(); r.drop(b); r.wait(1); expect(sg(a)).toMatchObject({ stage: 'over', winner: ATTACK, cause: 'fallen', wins: [1, 0] }); r.wait(BOMB.shown + 90); expect(sg(a)).toMatchObject({ stage: 'ready', round: 2, wins: [1, 0], waits: true }); expect(sg(a).left, 'there is still time to buy').toBeGreaterThan(BOMB.ready - 3);
    const c = r.add('ccc', 'Болат'); r.wait(0.6); expect(c.m.stands, 'their place is free').toBe(DEFEND); c.m.enter(); r.wait(1); for (const p of [a, c]) expect(sg(p)).toMatchObject({ stage: 'ready', round: 2, wins: [1, 0], waits: false }); expect(c.m.me).toMatchObject({ dead: 0, team: DEFEND }); r.wait(BOMB.ready); for (const p of [a, c]) expect(sg(p), 'the match goes on').toMatchObject({ stage: 'hunt', round: 2, wins: [1, 0], lonely: false }); down(c); r.wait(0.5); expect(sg(c).wins).toEqual([2, 0]);
  });
  it('does not begin while the other one is not at the keys, and tells so on every page', () => {
    const { r, a, b } = off(); down(b); b.m.away = true; r.wait(BOMB.shown + 40); for (const p of [a, b]) expect(sg(p), p.m.me.name).toMatchObject({ stage: 'ready', round: 2, wins: [1, 0], waits: true }); expect(Math.abs(sg(a).left - sg(b).left)).toBeLessThan(0.3); b.m.away = false; r.wait(1); for (const p of [a, b]) expect(sg(p).waits).toBe(false); expect(b.m.me.dead).toBe(0); r.wait(BOMB.ready); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'hunt', round: 2, wins: [1, 0] });
  });
  it('goes on with the same score when a page has slept for some time, whoever keeps the room', () => {
    for (const who of ['a', 'b'] as const) { const { r, a, b } = off(), gone = who === 'a' ? a : b, stays = who === 'a' ? b : a; lose(a, DEFEND, a, b); r.wait(BOMB.shown + 1); expect(sg(b)).toMatchObject({ round: 2, wins: [1, 0] }); gone.hidden = true; r.wait(30); expect(sg(stays), who).toMatchObject({ stage: 'ready', round: 2, wins: [1, 0], waits: true }); expect(stays.m.keeper).toBe(true); gone.hidden = false; r.wait(2); for (const p of [a, b]) expect(sg(p), `${who} ${p.m.me.name}`).toMatchObject({ round: 2, wins: [1, 0], waits: false }); expect(teams(a, b).sort()).toEqual([ATTACK, DEFEND]); r.wait(BOMB.ready); for (const p of [a, b]) expect(sg(p), `${who} ${p.m.me.name}`).toMatchObject({ stage: 'hunt', round: 2, wins: [1, 0] }); expect([a, b].filter((p) => p.m.keeper)).toHaveLength(1); }
  });
  it('does not say that somebody is missing when nobody is, although words need their time', () => {
    const { r, a, b } = first({}, { lag: 0.12, jitter: 0.08, lost: 0.2 }); let said = 0; for (let i = 0; i < 4; i++) { r.wait(BOMB.ready + 1.5, () => { for (const p of [a, b]) if (sg(p).waits) said++; }); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'hunt', round: i + 1 }); lose(a, DEFEND, a, b); r.wait(BOMB.shown + 0.8, () => { for (const p of [a, b]) if (sg(p).waits) said++; }); } expect(said).toBe(0); expect(sg(b).wins).toEqual([4, 0]);
  });
  it('gives somebody who comes back as much money as the other one has', () => { const { r, a, b } = off(); lose(a, DEFEND, a, b); r.wait(BOMB.shown + 1); a.m.me.money = 5200; r.drop(b); r.wait(1); const c = r.add('ccc', 'Болат'); r.wait(0.6); c.m.enter(); expect(c.m.me.money).toBe(5200); a.m.me.money = 100; r.drop(c); r.wait(1); const d = r.add('ddd', 'Болат'); r.wait(0.6); d.m.enter(); expect(d.m.me.money, 'but never less than at the beginning').toBe(MONEY.start); });
});

describe('whoever waits for the other one', () => {
  const told = (p: Page): unknown => askOf(sg(p), p.m), waits = { what: 'ready', note: 'warmWait', who: '', done: false, aside: false };
  it('is told so before the match, also when they have said that they are ready', () => { const r = new Room(), a = r.add('aaa', 'Алия', RULES); a.m.enter(); r.wait(1); expect(told(a)).toEqual(waits); a.m.me.ready = true; r.wait(1); expect(told(a)).toEqual({ ...waits, done: true }); const b = r.add('bbb', 'Болат'); r.wait(0.6); b.m.enter(); r.wait(0.5); expect(told(a)).toEqual({ ...waits, note: 'waitReady', done: true }); });
  it('and before a round, when nobody is asked anything otherwise', () => { const { r, a, b } = off(); expect(told(a)).toBeNull(); r.drop(b); r.wait(BOMB.shown + 6); expect(told(a)).toEqual(waits); const c = r.add('ccc', 'Болат'); r.wait(0.6); c.m.enter(); r.wait(0.5); for (const p of [a, c]) expect(told(p), p.wire.me).toBeNull(); });
});

describe('the switch for bots', () => {
  it('tells whether that comes only with the next round, on every page', () => { const { r, a, b } = two({ bots: FULL }), due = (): boolean[] => [a, b].map((p) => p.m.due); a.m.staff(0); r.wait(0.4); expect(due()).toEqual([false, false]); a.m.staff(FULL); a.m.me.ready = b.m.me.ready = true; r.wait(BOMB.prompt + 0.6 + BOMB.ready); expect(sg(b).stage).toBe('hunt'); expect(due()).toEqual([false, false]); a.m.staff(0); r.wait(0.4); expect(due()).toEqual([true, true]); a.m.staff(FULL); r.wait(0.4); expect(due(), 'they have thought better of it').toEqual([false, false]); a.m.staff(0); lose(a, DEFEND, a, b); r.wait(BOMB.shown + 1); expect(due()).toEqual([false, false]); });
  it('sends them home at once before the match, and calls them back at once', () => {
    const { r, a, b } = two({ bots: FULL }); for (const p of [a, b]) expect([n(p, 1), n(p, 2), bots(p)]).toEqual([5, 5, 8]); a.m.staff(0); r.wait(0.5); for (const p of [a, b]) { expect(p.m.rules.bots).toBe(0); expect([n(p, 1), n(p, 2), bots(p)], p.m.me.name).toEqual([1, 1, 0]); expect(sg(p).stage).toBe('warm'); } a.m.staff(FULL); r.wait(0.5); for (const p of [a, b]) expect([n(p, 1), n(p, 2), bots(p)], p.m.me.name).toEqual([5, 5, 8]); expect(a.m.all.every((f) => f.dead <= 0)).toBe(true);
  });
  it('belongs to whoever keeps the room', () => { const { r, a, b } = two({ bots: FULL }); b.m.staff(0); r.wait(0.5); for (const p of [a, b]) { expect(p.m.rules.bots).toBe(FULL); expect(bots(p)).toBe(8); } r.drop(a); r.wait(4); expect(b.m.keeper).toBe(true); b.m.staff(0); r.wait(0.2); expect(bots(b)).toBe(0); });
  it('leaves the round alone that is being played: they go before the next one, and nobody wins by that', () => {
    const { r, a, b } = off({ bots: FULL }); a.m.staff(0); r.wait(5); for (const p of [a, b]) { expect(p.m.rules.bots).toBe(0); expect([n(p, 1), n(p, 2), bots(p)], p.m.me.name).toEqual([5, 5, 8]); expect(sg(p)).toMatchObject({ stage: 'hunt', wins: [0, 0] }); } lose(a, DEFEND, a, b); r.wait(BOMB.shown + 1); for (const p of [a, b]) { expect([n(p, 1), n(p, 2), bots(p)], p.m.me.name).toEqual([1, 1, 0]); expect(sg(p)).toMatchObject({ stage: 'ready', round: 2, wins: [1, 0] }); } r.wait(BOMB.ready); expect(sg(b)).toMatchObject({ stage: 'hunt', round: 2 });
    a.m.staff(FULL); r.wait(3); expect(bots(b), 'nor do they come in the middle of it').toBe(0); lose(a, DEFEND, a, b); r.wait(BOMB.shown + 1); for (const p of [a, b]) expect([n(p, 1), n(p, 2), bots(p)], p.m.me.name).toEqual([5, 5, 8]);
  });
  it('does the same when the page that keeps the room goes in that round', () => { const { r, a, b } = off({ bots: FULL }); a.m.staff(0); r.wait(1); r.drop(a); r.wait(5); expect(b.m.keeper).toBe(true); expect(sg(b)).toMatchObject({ stage: 'hunt', wins: [0, 0] }); expect(bots(b)).toBe(8); lose(b, DEFEND, b); r.wait(BOMB.shown + 6); expect(bots(b)).toBe(0); expect(sg(b)).toMatchObject({ stage: 'ready', round: 2, wins: [1, 0], waits: true }); });
  it('shares out two friends who have played on the same side against bots', () => {
    const { r, a, b } = off({ bots: FULL }); b.m.me.wish = ATTACK; r.wait(0.5); lose(a, DEFEND, a, b); r.wait(BOMB.shown + 1); expect(teams(a, b)).toEqual([ATTACK, ATTACK]); r.wait(BOMB.ready); a.m.staff(0); r.wait(1); lose(a, DEFEND, a, b); r.wait(BOMB.shown + 3); expect(teams(a, b).sort()).toEqual([ATTACK, DEFEND]); for (const p of [a, b]) expect([n(p, 1), n(p, 2), bots(p)], p.m.me.name).toEqual([1, 1, 0]); r.wait(BOMB.ready); for (const p of [a, b]) expect(sg(p)).toMatchObject({ stage: 'hunt', round: 3, wins: [2, 0], lonely: false });
  });
  it('lets somebody go on with bots at once when the other one has gone for good', () => {
    const { r, a, b } = off(); r.drop(b); r.wait(BOMB.shown + 20); expect(sg(a)).toMatchObject({ stage: 'ready', round: 2, waits: true }); a.m.staff(FULL); a.m.asleep = false; r.wait(0.3); expect([n(a, 1), n(a, 2), bots(a)]).toEqual([5, 5, 9]); expect(sg(a).waits).toBe(false); for (const f of a.m.all) { expect(f.dead, f.name).toBe(0); expect(a.m.map.spawns.some((s) => s.team === f.team && dist(s.pos, f.player.pos) < 40), f.name).toBe(true); } const from = new Map(a.m.people.map((f) => [f, { ...f.player.pos }])); r.wait(BOMB.ready + 6); expect(sg(a)).toMatchObject({ stage: 'hunt', round: 2, wins: [1, 0] }); expect([...from].filter(([f, p]) => dist(f.player.pos, p) > 300).length, 'and they know what to do').toBeGreaterThan(5);
  });
  it('works in the modes without a bomb as well, whenever one likes', () => {
    for (const mode of ['free', 'teams', 'race', 'snipers'] as const) { const r = new Room(), a = r.add('aaa', 'Алия', { mode, bots: 4 }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(0.6); expect(bots(b), mode).toBe(4); a.m.staff(0); r.wait(0.5); for (const p of [a, b]) expect([bots(p), p.m.all.length], mode).toEqual([0, 2]); if (mode === 'teams') expect(teams(a, b).sort()).toEqual([1, 2]); a.m.staff(6); r.wait(0.6); for (const p of [a, b]) expect(bots(p), mode).toBe(6); expect(a.m.all.every((f) => f.dead <= 0)).toBe(true); }
  });
  it('does not disturb a duel: whoever hits still hits', () => { const { r, a, b } = off(); a.put(-350, -1640, 0.1); b.put(-350, -1420, 0.1, -90); r.wait(1.8); const f = a.who('Болат'); a.m.me.safe = b.m.me.safe = f.safe = 0; r.wait(0.2); a.at(f, 60); a.keys = B.FIRE; r.wait(0.1); a.keys = 0; r.wait(0.5); expect(b.m.hp).toBeLessThan(100); });
});
