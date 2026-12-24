import { describe, expect, it } from 'vitest';
import { BOMB } from '../Config/index.ts';
import { roundsOf, type Fighter } from '../Game/fighter.ts';
import type { Rules } from '../Game/match.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { v3 } from '../Physics/vec.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import { boardOf, tollOf, type Entry } from '../UI/boardMath.ts';
import { carried, inHand, insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Room, type Page } from './hall.ts';
import { Pilot } from './pilot.ts';

const hit = (p: Pilot, o: Fighter, by: Fighter, damage = 500, w = 'qasqyr', group: HitGroup = 'chest'): boolean => { o.safe = 0; return p.m.hurt(o, damage, by, group, weapon(w), v3(1, 0, 0)); };
const five = (): Pilot => new Pilot({ bots: 9, goal: 13 }).go();
const give = (p: Page, ...l: string[]): void => { for (const id of l) { const w = weapon(id), old = p.m.me.arms.items.find((x) => x.w === w); if (old && w.grenade) old.mag++; else insert(p.m.me.arms, { ...carried(w), ...(w.grenade ? { mag: 1 } : {}) }, w.slot === 1); } };
/** Aliya attacks, Bolat defends, and the first round has begun. */
const two = (rules: Partial<Rules> = {}, line: Partial<Room['hall']> = {}): { r: Room; a: Page; b: Page } => { const r = new Room(); Object.assign(r.hall, line); const a = r.add('aaa', 'Алия', { mode: 'bomb', bots: 0, goal: 4, ...rules }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(BOMB.ready + 0.9); expect([a.m.siege!.stage, b.m.siege!.stage]).toEqual(['hunt', 'hunt']); return { r, a, b }; };
/** The same, 260 HU apart in an open yard, and a rifle in Aliya's hands. */
const duel = (): { r: Room; a: Page; b: Page; far: Fighter } => { const t = two(); give(t.a, 'qasqyr'); t.a.put(-350, -1640, 0.1); t.b.put(-350, -1380, 0.1, -90); t.r.wait(1.8); const far = t.a.who('Болат'); t.b.m.me.safe = far.safe = 0; t.r.wait(0.3); t.a.at(far); return { ...t, far }; };
const shoot = (r: Room, p: Page): void => { p.keys = B.FIRE; r.wait(0.05); p.keys = 0; r.wait(0.5); };

describe('what one has taken from another', () => {
  it('is remembered with the number of hits, and nobody loses more than they had', () => { const p = five(), foe = p.side(DEFEND)[0]!, { me } = p.m; hit(p, foe, me, 30); hit(p, foe, me, 26); expect(foe.harmed.get(me.id)).toEqual({ lost: 56, hits: 2 }); hit(p, foe, me); expect(foe.harmed.get(me.id)).toEqual({ lost: 100, hits: 3 }); });
  it('is told as what was lost, not as what the bullet carried', () => { const p = five(), foe = p.side(DEFEND)[0]!, { me } = p.m; foe.armor = 100; hit(p, foe, me, 36); expect(foe.harmed.get(me.id)).toEqual({ lost: 100 - foe.hp, hits: 1 }); });
  it('is one hit in a fire, however long somebody stands in it', () => { const p = five(), foe = p.side(DEFEND)[0]!, { me } = p.m; for (let i = 0; i < 5; i++) hit(p, foe, me, 8, 'molotov', 'leg'); expect(foe.harmed.get(me.id)).toEqual({ lost: 40, hits: 1 }); hit(p, foe, me, 10); expect(foe.harmed.get(me.id)).toEqual({ lost: 50, hits: 2 }); });
  it('is forgotten with the next round', () => { const p = five(), foe = p.side(DEFEND), { me } = p.m; hit(p, foe[0]!, me, 20); hit(p, me, foe[1]!, 20); p.fell(...foe).tick(0, 2); expect(p.s.stage).toBe('over'); expect(foe[0]!.harmed.size, 'as long as the round is shown it is known').toBe(1); p.wait(BOMB.shown + 0.1); expect(p.s.stage).toBe('ready'); for (const f of p.m.all) expect(f.harmed.size).toBe(0); });
  it('is known on both pages of a room, until the next life', () => {
    const { r, a, b, far } = duel(); shoot(r, a); const n = b.m.me.harmed.get(a.m.me.id)!; expect(n).toEqual({ lost: 100 - b.m.hp, hits: 1 }); expect(far.harmed.get(a.m.me.id)).toEqual(n); shoot(r, a); expect(far.harmed.get(a.m.me.id)).toEqual(b.m.me.harmed.get(a.m.me.id)); expect(far.harmed.get(a.m.me.id)!.hits).toBe(2);
    expect(tollOf(a.m)).toMatchObject([{ name: 'Болат', hits: 2, taken: 0, blows: 0 }]); expect(tollOf(b.m)).toMatchObject([{ name: 'Алия', given: 0, hits: 0, blows: 2 }]); expect(tollOf(b.m)[0]!.taken).toBe(tollOf(a.m)[0]!.given);
    a.m.hurt(a.m.me, 500, null, 'chest', null, v3(1, 0, 0)); r.wait(BOMB.shown + 1.5); expect(a.m.siege!.stage).toBe('ready'); expect(far.harmed.size).toBe(0); expect(tollOf(a.m)).toEqual([]); expect(tollOf(b.m)).toEqual([]);
  });
});

describe('the list at the end of a round', () => {
  it('has those with whom there was something, most harmed first', () => {
    const p = five(), [a, b, c] = p.side(DEFEND) as [Fighter, Fighter, Fighter], { me } = p.m, mate = p.side(ATTACK).find((f) => f !== me)!; expect(tollOf(p.m)).toEqual([]); hit(p, a, me, 20); hit(p, b, me, 45); hit(p, b, me, 40); hit(p, me, b, 30); hit(p, me, c, 25); hit(p, me, c, 26); hit(p, c, mate, 40);
    expect(tollOf(p.m).map((t) => [t.name, t.team, t.given, t.hits, t.taken, t.blows])).toEqual([[b.name, DEFEND, 85, 2, 30, 1], [a.name, DEFEND, 20, 1, 0, 0], [c.name, DEFEND, 0, 0, 51, 2]]);
  });
  it('is there for everybody whom one has fallen or been brought down by, five at most', () => { const p = five(), foe = p.side(DEFEND), { me } = p.m; for (const [i, f] of foe.entries()) hit(p, f, me, 10 + i); expect(tollOf(p.m).map((t) => t.given)).toEqual([14, 13, 12, 11, 10]); });
});

describe('falls by a hit on the head', () => {
  const row = (p: Pilot, f: Fighter): Entry => boardOf(p.m)!.tables.flatMap((t) => t.list).find((r) => r.id === f.id)!;
  it('stand in the table as a share of all falls', () => { const p = five(), foe = p.side(DEFEND), { me } = p.m; expect(row(p, me).heads, 'nothing to divide by').toBeNull(); hit(p, foe[0]!, me, 500, 'qasqyr', 'head'); expect(me.heads).toBe(1); expect(row(p, me).heads).toBe(100); hit(p, foe[1]!, me); hit(p, foe[2]!, me); expect(me.heads).toBe(1); expect(row(p, me).heads).toBe(33); });
  it('of the own side do not count, and a new match begins without any', () => { const p = new Pilot({ bots: 9, goal: 13, friendly: true }).go(), { me } = p.m, mate = p.side(ATTACK).find((f) => f !== me)!; me.kills = me.heads = 2; hit(p, mate, me, 500, 'qasqyr', 'head'); expect(me.heads).toBe(2); expect(row(p, me).heads, 'never more than all of them').toBe(100); p.m.restart(); expect(me.heads).toBe(0); });
  it('are counted on every page of a room', () => { const { r, a, b, far } = duel(); a.at(far, 64); for (let i = 0; i < 12 && far.dead <= 0; i++) shoot(r, a); const k = a.of('kill')[0]!; expect(k.who).toBe(far); expect(a.m.me.heads).toBe(k.head ? 1 : 0); r.wait(0.3); expect(b.who('Алия').heads).toBe(a.m.me.heads); expect(k.head).toBe(true); });
});

describe('how long words take from one page to another and back', () => {
  it('is measured without a clock that both share', () => {
    for (const lag of [0.03, 0.12]) { const { r, a, b } = two({ bots: 2 }, { lag, jitter: 0.01, lost: 0.1 }); r.wait(3); for (const [p, name] of [[a, 'Болат'], [b, 'Алия']] as const) { const n = p.m.ping(p.who(name))!; expect(n, `${name} ${lag}`).toBeGreaterThan(lag * 2000 - 5); expect(n, `${name} ${lag}`).toBeLessThan(lag * 2000 + 70); expect(p.m.ping(p.m.me), 'the player is here').toBeNull(); expect(p.m.people.filter((f) => p.m.bot(f)).every((f) => p.m.ping(f) === null)).toBe(true); } expect(boardOf(a.m)!.tables.flatMap((t) => t.list).filter((x) => x.ping !== null).map((x) => x.name)).toEqual(['Болат']); }
  });
  it('is nothing in a match with bots', () => { const p = five(); expect(p.m.ping(p.m.people[0]!)).toBeNull(); expect(boardOf(p.m)!.tables.flatMap((t) => t.list).every((x) => x.ping === null)).toBe(true); });
  it('cannot be made up by strange words', () => { const { r, a, b } = two(); r.wait(2); const n = a.m.ping(a.who('Болат'))!; for (const y of [[[a.m.me.id, 1, 0]], [[a.m.me.id, 1e11, 0]], 'x', [[a.m.me.id, -5, 0]], [null], [[a.m.me.id, 5]]]) a.wire.onState('zzz', { v: 9, t: 1, i: 77, n: 'Z', k: 0, r: 0, f: [], h: [], d: [], w: [], g: 0, q: null, y }); expect(a.m.ping(a.who('Болат'))).toBe(n); expect(b.m.open).toBe(true); });
});

describe('whoever is played on another page', () => {
  it('shows how many rounds they have left', () => { const { r, a, b } = duel(), f = b.who('Алия'); a.yaw = 0; a.pitch = -5; expect(roundsOf(f)).toEqual([30, 90]); a.keys = B.FIRE; r.wait(0.5); a.keys = 0; r.wait(0.5); const c = inHand(a.m.arms); expect(c.mag).toBeLessThan(29); expect(roundsOf(f)).toEqual([c.mag, c.reserve]); a.keys = B.RELOAD; r.tick(2); a.keys = 0; r.wait(3.5); expect(roundsOf(f)).toEqual([30, 90 - (30 - c.mag) === c.reserve ? c.reserve : inHand(a.m.arms).reserve]); expect(roundsOf(a.m.me)).toEqual([inHand(a.m.arms).mag, inHand(a.m.arms).reserve]); });
  it('looks through the scope when they do', () => { const { r, a, b } = two(), f = b.who('Алия'); give(a, 'naizagai'); a.put(-350, -1640, 0.1, 0); r.wait(2.2); expect(inHand(f.arms).w.id).toBe('naizagai'); expect(f.arms.zoom).toBe(0); a.keys = B.ALT; r.tick(2); a.keys = 0; r.wait(0.5); expect(a.m.arms.zoom).toBe(1); expect(f.arms.zoom).toBe(1); a.keys = B.FIRE; r.tick(2); a.keys = 0; r.wait(3); expect(b.done(f, 'shot')).toHaveLength(1); expect(f.arms.zoom).toBe(a.m.arms.zoom); });
  it('is known to carry what they carry', () => {
    const { r, a, b } = two({ bots: 3 }), f = b.who('Алия'), list = (x: Fighter, p: Page): string[] => p.m.belongings(x).map((i) => `${i.w.id}${i.w.grenade ? i.mag : ''}`); give(a, 'qasqyr', 'flash', 'flash', 'smoke'); r.wait(0.6); expect(list(f, b)).toEqual(list(a.m.me, a)); expect(list(f, b)).toEqual(['qasqyr', 'tulki', 'qanjar', 'flash2', 'smoke1']);
    for (const x of b.m.people.filter((o) => b.m.bot(o))) expect(list(x, b), x.name).toEqual(list(a.who(x.name), a));
  });
  it('is blinded by a flash here as well, and sees again after as long', () => { const { r, a, b } = duel(), f = b.who('Алия'); a.yaw = 90; a.pitch = 0; r.wait(0.2); const w = weapon('flash'), at = v3(-350, -1500, 60); for (const p of [a, b]) p.m.air.toss(w, { pos: at, vel: v3(0, 0, 0) }, p.who('Болат'), (e) => { if (e.type === 'burst') (p.m as unknown as { onAir: (x: typeof e) => void }).onAir(e); }, w.grenade!.fuse - 0.05); r.wait(0.2); expect(a.m.blind).toBeGreaterThan(2); expect(f.blind).toBeGreaterThan(2); expect(Math.abs(f.blind - a.m.blind)).toBeLessThan(0.3); r.wait(a.m.blind + 0.2); expect([a.m.blind, f.blind]).toEqual([0, 0]); });
});
