import { describe, expect, it } from 'vitest';
import { BOMB, MONEY } from '../Config/index.ts';
import type { Rules } from '../Game/match.ts';
import { startKit, waresFor } from '../Game/shop.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { dist } from '../Physics/vec.ts';
import { Page, Room } from './hall.ts';
import { Pilot } from './pilot.ts';

const five = (goal = 13, seed = 3): Pilot => new Pilot({ bots: 9, goal }, seed);
/** One side falls, and the next round begins. */
const round = (p: Pilot, loser: number): Pilot => { p.go().fell(...p.side(loser)).tick(0, 2).wait(BOMB.shown + 0.1); return p.s.stage === 'half' ? p.wait(BOMB.half + 0.1) : p; };

describe('a timeout', () => {
  it('stops the clock before a round, and the stall stays open', () => {
    const p = five(), { m, s } = p; expect(s.rests).toEqual([BOMB.rests, BOMB.rests]); expect(s.rest).toBeNull(); p.wait(2); const { left } = s; m.me.asks = true; p.tick(); expect(s.rest).toMatchObject({ side: ATTACK }); expect(s.rest!.left).toBeGreaterThan(BOMB.rest - 0.1); expect(s.rests).toEqual([BOMB.rests - 1, BOMB.rests]); expect(m.me.asks, 'asked for and granted').toBe(false);
    p.wait(BOMB.rest / 2); expect(s.left).toBeCloseTo(left, 1); expect(s.stage).toBe('ready'); expect(s.trade).toBeGreaterThan(MONEY.open + left + BOMB.rest / 2 - 1); expect(s.sells(m.me)).toBe(true); const at = { ...m.player.pos }; p.wait(1, B.FWD | B.FIRE); expect(dist(m.player.pos, at), 'nobody goes anywhere').toBeLessThan(1); p.wait(BOMB.rest / 2); expect(s.rest).toBeNull(); expect(s.stage).toBe('ready'); p.wait(left + 0.2); expect(s.stage).toBe('hunt');
  });
  it('that is asked for in the middle of a round begins before the next one', () => { const p = five(), { m, s } = p; p.go(); m.me.asks = true; p.wait(1); expect(s.rest).toBeNull(); expect(m.me.asks).toBe(true); p.fell(...p.side(DEFEND)).tick(0, 2).wait(BOMB.shown - 1); expect(s.rest).toBeNull(); p.wait(1.2); expect(s).toMatchObject({ stage: 'ready', round: 2, rest: { side: ATTACK } }); expect(s.left).toBeGreaterThan(BOMB.ready - 0.5); });
  it('can be taken back as long as it has not begun', () => { const p = five(), { m, s } = p; p.go(); m.me.asks = true; p.wait(1); m.me.asks = false; p.fell(...p.side(DEFEND)).tick(0, 2).wait(BOMB.shown + 1); expect(s.stage).toBe('ready'); expect(s.rest).toBeNull(); expect(s.rests).toEqual([BOMB.rests, BOMB.rests]); });
  it('is over at once when all people are ready', () => { const p = five(), { m, s } = p; p.wait(1); m.me.ready = true; p.tick(); m.me.asks = true; p.tick(); expect(s.rest).not.toBeNull(); expect(m.me.ready, 'whoever was ready is asked again').toBe(false); p.wait(3); expect(s.rest).not.toBeNull(); m.me.ready = true; p.tick(0, 2); expect(s.rest).toBeNull(); expect(s.left).toBeLessThanOrEqual(BOMB.prompt); });
  it('is there three times for each side, and what is left goes with the people when they change sides', () => {
    const p = five(3), { m, s } = p; for (let i = 0; i < BOMB.rests - 1; i++) { p.wait(0.5); m.me.asks = true; p.wait(1); expect(s.rest).not.toBeNull(); p.wait(BOMB.rest); expect(s.rest).toBeNull(); } expect(s.rests).toEqual([1, BOMB.rests]); round(p, DEFEND); round(p, ATTACK); expect(s).toMatchObject({ round: 3, turns: 1 }); expect(m.me.team).toBe(DEFEND); expect(s.rests).toEqual([BOMB.rests, 1]);
    p.wait(0.5); m.me.asks = true; p.wait(1); expect(s.rest).toMatchObject({ side: DEFEND }); p.wait(BOMB.rest); expect(s.rests).toEqual([BOMB.rests, 0]); m.me.asks = true; p.wait(1); expect(s.rest, 'no more').toBeNull(); expect(m.me.asks).toBe(false); m.restart(); expect(s.rests, 'a new match').toEqual([BOMB.rests, BOMB.rests]); expect(s.rest).toBeNull();
  });
  it('is not needed in the warm-up', () => { const p = new Pilot({ bots: 9, goal: 13, warm: true }), { m, s } = p; m.me.asks = true; p.wait(2); expect(s.rest).toBeNull(); expect(m.me.asks).toBe(false); expect(s.rests).toEqual([BOMB.rests, BOMB.rests]); });
  it('does not come from bots', () => { const p = five(), { m, s } = p; for (const f of m.people) f.asks = true; p.wait(2); expect(s.rest).toBeNull(); });
});

const RULES: Partial<Rules> = { mode: 'bomb', bots: 9, goal: 13 }, sg = (p: Page): Siege => p.m.siege!;
/** So many people in a room, on the sides that they want. */
const some = (sides: number[], line: Partial<Room['hall']> = {}): { r: Room; l: Page[] } => { const r = new Room(); Object.assign(r.hall, line); const l = sides.map((s, i) => { const p = r.add('abcdef'[i]!.repeat(3), ['Алия', 'Болат', 'Сәуле', 'Дана', 'Ермек', 'Жанар'][i]!, i ? null : RULES); p.m.side = s; return p; }); r.wait(0.6); for (const p of l) { p.m.enter(); r.wait(0.3); } r.wait(0.5); return { r, l }; };

describe('a timeout in a room', () => {
  it('is seen by everybody in the same way', () => {
    const { r, l } = some([1, 2], { lag: 0.08, jitter: 0.05 }), [a, b] = l as [Page, Page]; const { left } = sg(a); b.m.me.asks = true; r.wait(0.5); expect(a.who('Болат').asks || sg(a).rest !== null).toBe(true); r.wait(0.5); for (const p of l) { expect(sg(p).rest, p.m.me.name).toMatchObject({ side: DEFEND }); expect(sg(p).rests).toEqual([BOMB.rests, BOMB.rests - 1]); } expect(b.m.me.asks).toBe(false); r.wait(10); expect(Math.abs(sg(a).rest!.left - sg(b).rest!.left)).toBeLessThan(0.35); for (const p of l) expect(sg(p).left).toBeGreaterThan(left - 1.4);
    a.m.me.ready = b.m.me.ready = true; r.wait(0.5); for (const p of l) { expect(sg(p).rest).toBeNull(); expect(sg(p).left).toBeLessThanOrEqual(BOMB.prompt); } r.wait(BOMB.prompt + 0.2); expect(sg(b).stage).toBe('hunt'); expect(sg(a).rests).toEqual([BOMB.rests, BOMB.rests - 1]);
  });
  it('needs more than half of the people of a side', () => {
    const { r, l } = some([1, 1, 1, 2]), [a, b, c, d] = l as [Page, Page, Page, Page]; expect(l.map((p) => p.m.me.team)).toEqual([1, 1, 1, 2]); b.m.me.asks = true; r.wait(1); expect(sg(a).rest).toBeNull(); expect(c.who('Болат').asks, 'the others are told').toBe(true); d.m.me.asks = false; c.m.me.asks = true; r.wait(0.8); for (const p of l) expect(sg(p).rest, p.m.me.name).toMatchObject({ side: ATTACK }); expect([b.m.me.asks, c.m.me.asks]).toEqual([false, false]);
  });
  it('of the other side comes after the first one', () => { const { r, l } = some([1, 2]), [a, b] = l as [Page, Page]; a.m.me.asks = true; r.wait(0.6); expect(sg(b).rest).toMatchObject({ side: ATTACK }); b.m.me.asks = true; r.wait(2); expect(sg(b).rest).toMatchObject({ side: ATTACK }); expect(b.m.me.asks).toBe(true); r.wait(BOMB.rest - 1.5); expect(sg(b).rest).toMatchObject({ side: DEFEND }); expect(sg(b).rests).toEqual([BOMB.rests - 1, BOMB.rests - 1]); });
  it('goes on when the keeper of the room goes', () => { const { r, l } = some([1, 2]), [a, b] = l as [Page, Page]; b.m.me.asks = true; r.wait(3); r.drop(a); r.wait(4); expect(b.m.keeper).toBe(true); expect(sg(b).rest).toMatchObject({ side: DEFEND }); expect(sg(b).rest!.left).toBeLessThan(BOMB.rest - 5); r.wait(BOMB.rest); expect(sg(b).rest).toBeNull(); expect(sg(b).stage === 'ready' || sg(b).stage === 'hunt').toBe(true); });
});

describe('the choice of the side', () => {
  it('is the player’s own in a match with bots', () => { for (const side of [ATTACK, DEFEND]) { const p = new Pilot({ bots: 9, goal: 13 }, 3, 'sarai', side); expect(p.m.me.team).toBe(side); expect(p.m.me.look).toBe(side === ATTACK ? 'att' : 'def'); expect([p.side(1).length, p.side(2).length]).toEqual([5, 5]); expect(p.m.map.spawns.some((s) => s.team === side && dist(s.pos, p.m.player.pos) < 4)).toBe(true); p.wait(1); expect(p.s.bomb.by === p.m.me).toBe(side === ATTACK); } });
  it('puts friends on one side when they want to be there, and bots make up five against five', () => { const { l } = some([1, 1]); for (const p of l) { expect(p.m.me.team).toBe(1); expect([1, 2].map((t) => p.m.all.filter((f) => f.team === t).length)).toEqual([5, 5]); expect(p.m.all.filter((f) => p.m.bot(f) && f.team === 1)).toHaveLength(3); } });
  it('is told in the lobby before somebody comes in', () => { const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'); r.wait(0.6); expect(a.m.guests).toMatchObject([{ name: 'Болат', here: false }]); b.m.side = 1; r.wait(0.4); expect(a.m.guests).toMatchObject([{ name: 'Болат', here: false, side: 1 }]); b.m.side = 2; r.wait(0.4); expect(a.m.guests[0]!.side).toBe(2); b.m.enter(); b.m.me.ready = true; r.wait(0.4); expect(a.m.guests).toMatchObject([{ name: 'Болат', here: true, side: 2, ready: true }]); expect(b.m.guests).toMatchObject([{ name: 'Алия', here: false, ready: false }]); });
  it('is made for those who say nothing: where there are fewer people', () => { const r = new Room(), a = r.add('aaa', 'Алия', RULES), b = r.add('bbb', 'Болат'), c = r.add('ccc', 'Сәуле'); r.wait(0.8); expect(a.m.side).toBe(1); expect(b.m.side).toBe(2); expect([1, 2]).toContain(c.m.side); a.m.side = 2; r.wait(0.5); expect(b.m.side, 'nobody is moved because of others').toBe(2); for (const p of [a, b, c]) p.m.enter(); r.wait(0.6); expect(a.m.me.team).toBe(2); expect(b.m.me.team).toBe(2); });
  it('gives everybody the weapons of their side, also whoever has opened the room', () => { const have = (p: Page): string[] => p.m.me.arms.items.map((x) => x.w.id), { l } = some([2, 1]); expect(l.map((p) => p.m.me.team)).toEqual([2, 1]); expect(have(l[0]!)).toEqual(['torgai', 'qanjar']); expect(have(l[1]!)).toEqual(['tulki', 'qanjar']); const r = new Room(), a = r.add('aaa', 'Алия', { ...RULES, warm: true }); a.m.side = 2; a.m.enter(); r.wait(0.2); const sold = [...startKit(DEFEND), ...waresFor(DEFEND).flatMap((s) => s.wares)]; expect(have(a).length).toBeGreaterThan(3); for (const id of have(a)) expect(sold, id).toContain(id); });
  it('leaves nobody without a place: there are five on each side', () => { const { l } = some([1, 1, 1, 1, 1, 1]); expect(l.map((p) => p.m.me.team).sort()).toEqual([1, 1, 1, 1, 1, 2]); for (const p of l) expect([1, 2].map((t) => p.m.all.filter((f) => f.team === t).length)).toEqual([5, 5]); });
});
