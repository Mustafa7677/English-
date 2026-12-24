import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { issues, kitFor, kitOf, LADDER } from '../Game/kit.ts';
import { AGAIN, Match, RESULT, type Mode, type Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { v3, vecToAngles } from '../Physics/vec.ts';
import { eyePos, newMoveState } from '../Player/moveState.ts';
import { atLast, linesOf, rowsOf } from '../UI/matchMath.ts';
import { language, say, setLanguage } from '../UI/text.ts';
import { inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Page, Room } from './hall.ts';
import { navOf } from './helpers.ts';

/** Plays a match in which the rules give the weapons. The bots stand still. */
class Racer {
  m: Match; log: GameEvent[] = []; yaw = 90; pitch = 0; private prev = 0;
  constructor(mode: Mode = 'race', rules: Partial<Rules> = {}) { this.m = new Match(loadMap('sarai'), kitOf('ayu', 'susar'), { mode, bots: 3, level: 1, goal: LADDER.length, ...rules }, 3, navOf('sarai')); this.m.asleep = true; this.m.emit = (e) => this.log.push(e); for (const f of this.m.all) f.safe = 0; }
  tick(buttons = 0, n = 1): this { for (let i = 0; i < n; i++) { this.m.tick({ buttons, pressed: buttons & ~this.prev, yaw: this.yaw, pitch: this.pitch, select: null }); this.prev = buttons; } return this; }
  wait(sec: number, buttons = 0): this { return this.tick(buttons, Math.ceil(sec / DT)); }
  /** `by` brings somebody down with what they have in their hands, or with something else. */
  fell(o: Fighter, by: Fighter | null = this.m.me, w = by ? inHand(by.arms).w : null): this { o.safe = 0; o.dead = 0; this.m.hurt(o, 500, by, 'chest', w, v3(1, 0, 0)); return this.tick(); }
  /** The player has already got so far. */
  far(n: number, f: Fighter = this.m.me): this { f.kills = n; return this.tick(); }
  get foe(): Fighter { return this.m.people[0]!; }
  /** Both stand in the yard of the attackers and look at each other. */
  duel(apart = 260): this { const { me } = this.m, o = this.foe; for (const f of this.m.people) if (f !== o) Object.assign(f.player, newMoveState(v3(180, 1300, 96))); for (const [f, y] of [[me, -1640], [o, -1640 + apart]] as const) { Object.assign(f.player, newMoveState(v3(-350, y, 0.1))); f.safe = 0; } const e = eyePos(me.player), p = o.player.pos, a = vecToAngles(v3(p.x - e.x, p.y - e.y, p.z + 45 - e.z)); this.yaw = a.yaw; this.pitch = a.pitch; return this.wait(0.2); }
}
const kit = (f: Fighter): string[] => f.arms.items.map((i) => i.w.id);

describe('what the rules put into the hands', () => {
  it('is every gun once and the blade at the end in a race, one rifle for snipers, and nothing in the other modes', () => {
    expect(new Set(LADDER).size).toBe(LADDER.length); expect(LADDER).toHaveLength(15); expect(LADDER.at(-1)).toBe('qanjar'); expect(new Set(LADDER.map((id) => weapon(id).class)), 'something of every kind').toEqual(new Set(['smg', 'rifle', 'lmg', 'shotgun', 'sniper', 'pistol', 'melee'])); for (const id of LADDER.slice(0, -1)) expect([1, 2], id).toContain(weapon(id).slot);
    expect(issues('race')).toEqual(LADDER); expect(issues('snipers')).toEqual(['jebe', 'qanjar']); for (const m of ['race', 'snipers'] as const) for (let n = 0; n < 20; n++) for (const id of kitFor(m, n)!) expect(issues(m)).toContain(id); expect(issues('bomb')).toEqual([]);
    expect(kitFor('race', 0)).toEqual([LADDER[0], 'qanjar']); expect(kitFor('race', 9)).toEqual([LADDER[9], 'qanjar']); expect(kitFor('race', 14)).toEqual(['qanjar']); expect(kitFor('race', 99)).toEqual(['qanjar']); for (const n of [0, 7, 50]) expect(kitFor('snipers', n)).toEqual(['jebe', 'qanjar']); for (const m of ['free', 'teams', 'together', 'bomb'] as const) expect(kitFor(m, 3)).toBeNull();
  });
});

describe('the arms race', () => {
  it('begins with the same weapon for everybody, whatever they like to carry', () => { const r = new Racer(); for (const f of r.m.all) expect(kit(f), f.name).toEqual([LADDER[0], 'qanjar']); expect(r.m.me.team).toBe(0); expect(r.m.issued).toBe(true); });
  it('gives the next weapon for every fall of an enemy, loaded and at once', () => {
    const r = new Racer().wait(1.5); r.fell(r.foe); expect(kit(r.m.me)).toEqual([LADDER[1], 'qanjar']); expect(r.m.arms.phase).toBe('draw'); expect(inHand(r.m.arms).mag).toBe(weapon(LADDER[1]!).mag); expect(kit(r.foe), 'the fallen one keeps what they had').toEqual([LADDER[0], 'qanjar']);
    r.fell(r.m.people[1]!).fell(r.m.people[1]!); expect(inHand(r.m.arms).w.id).toBe(LADDER[3]); r.fell(r.m.me, r.m.people[2]!); expect(kit(r.m.people[2]!)[0]).toBe(LADDER[1]); r.wait(AGAIN + 0.2); expect(r.m.dead).toBe(0); expect(kit(r.m.me), 'after the next life').toEqual([LADDER[3], 'qanjar']);
  });
  it('gives nothing for a fall that somebody has brought upon themselves', () => { const r = new Racer(); r.far(4).fell(r.m.me, null); r.wait(AGAIN + 0.2); expect(r.m.me.kills).toBe(4); expect(kit(r.m.me)[0]).toBe(LADDER[4]); });
  it('lets go of a rifle whose bolt is still to be worked, and of a trigger that is held', () => {
    for (const id of ['jebe', 'ayu', 'qasqyr']) { const r = new Racer().far(LADDER.indexOf(id)).duel().wait(1.6); expect(inHand(r.m.arms).w.id).toBe(id); r.foe.hp = 1; r.tick(B.FIRE, 3); expect(r.foe.dead, id).toBeGreaterThan(0); const next = LADDER[LADDER.indexOf(id) + 1]!; expect(inHand(r.m.arms).w.id).toBe(next); r.tick().wait(1.6); const a = r.m.arms; expect(a.phase, id).toBe('ready'); expect([a.cycle, a.cycleIn, a.spray, a.zoom].every((x) => x === 0), id).toBe(true); expect(inHand(a).mag, id).toBe(weapon(next).mag); }
  });
  it('sets whoever is brought down with the blade back by one weapon, but not below the first', () => {
    const r = new Racer(), o = r.foe, blade = weapon('qanjar'); o.kills = 5; r.fell(o, r.m.me, blade); expect(o.kills).toBe(4); expect(r.m.me.kills).toBe(1); r.wait(AGAIN + 0.2); expect(kit(o)[0]).toBe(LADDER[4]); o.kills = 0; r.fell(o, r.m.me, blade); expect(o.kills).toBe(0); r.fell(o, r.m.me); expect(o.kills, 'only with the blade').toBe(0);
    const f = new Racer('free', { goal: 25 }); f.foe.kills = 5; f.fell(f.foe, f.m.me, blade); expect(f.foe.kills, 'and only in a race').toBe(5);
  });
  it('ends with the blade alone, and a fall by it wins', () => {
    const r = new Racer().far(14); expect(kit(r.m.me)).toEqual(['qanjar']); r.duel(44).wait(1); expect(inHand(r.m.arms).w.id).toBe('qanjar'); r.foe.hp = 30; r.wait(0.5, B.FIRE); expect(r.foe.dead).toBeGreaterThan(0); expect(r.m.phase).toBe('end'); expect(r.m.winner).toBe(r.m.me); r.wait(RESULT + 0.3); expect(r.m.phase).toBe('play'); expect(r.m.me.kills).toBe(0); for (const f of r.m.all) expect(kit(f), f.name).toEqual([LADDER[0], 'qanjar']);
  });
  it('gives nothing from the rack', () => { const r = new Racer(); r.m.give('naizagai'); r.m.give('tulki'); r.wait(1); expect(kit(r.m.me)).toEqual([LADDER[0], 'qanjar']); const f = new Racer('free'); expect(f.m.issued).toBe(false); f.m.give('naizagai'); expect(kit(f.m.me)).toContain('naizagai'); });
});

describe('snipers', () => {
  it('all have the same rifle in every life', () => { const r = new Racer('snipers', { goal: 15 }); for (const f of r.m.all) expect(kit(f), f.name).toEqual(['jebe', 'qanjar']); r.fell(r.foe); expect(kit(r.m.me)).toEqual(['jebe', 'qanjar']); expect(r.m.arms.phase, 'nothing is changed in the hands').not.toBe('none'); r.wait(AGAIN + 0.2); expect(kit(r.foe)).toEqual(['jebe', 'qanjar']); expect(r.m.issued).toBe(true); });
});

describe('the display of a race', () => {
  const kk = (what: () => void): void => { const was = language(); setLanguage('kk'); try { what(); } finally { setLanguage(was); } };
  it('tells how far oneself and the best other one have got, and what comes next', () => kk(() => {
    const r = new Racer(), { m } = r, o = m.people[1]!; o.kills = 4; expect(linesOf(r.far(6).m)).toEqual([['Сіз', '7/15'], [o.name, '5/15'], ['Келесі', weapon(LADDER[7]!).name]]); expect(linesOf(r.far(14).m)[0]).toEqual(['Сіз', '15/15']); expect(linesOf(m)[2]).toEqual(['Келесі', 'Жеңіс']); expect(rowsOf(m)[0]!.map((x) => x.kills)).toEqual([15, 5, 1, 1]);
    m.me.kills = 15; m.finish(m.me); expect(linesOf(m)[0], 'nobody gets farther than the last weapon').toEqual(['Сіз', '15/15']); expect(rowsOf(m)[0]![0]!.kills).toBe(15);
  }));
  it('counts falls in the other modes', () => kk(() => {
    const r = new Racer('free', { goal: 20 }), o = r.m.people[1]!; o.kills = 4; r.m.me.kills = 6; expect(linesOf(r.m)).toEqual([['Сіз', 6], [o.name, 4], ['Мақсат', 20]]); expect(rowsOf(r.m)[0]!.map((x) => x.kills)).toEqual([6, 4, 0, 0]);
    const t = new Racer('teams', { goal: 40 }); t.m.me.kills = 3; expect(linesOf(t.m)).toEqual([['Біздің жақ', 3], ['Қарсылас жақ', 0], ['Мақсат', 40]]); const s = new Racer('snipers', { goal: 15 }); expect(linesOf(s.m)[2]).toEqual(['Мақсат', 15]);
  }));
  it('knows who has only the blade left', () => { const r = new Racer(), [a, b] = r.m.people; expect(atLast(r.m)).toEqual([]); a!.kills = 14; b!.kills = 13; expect(atLast(r.m)).toEqual([a]); r.m.me.kills = 14; expect(atLast(r.m)).toContain(r.m.me); const f = new Racer('free', { goal: 15 }); f.m.me.kills = 14; expect(atLast(f.m)).toEqual([]); });
  it('has words for all of it in three languages', () => { const was = language(), keys = ['race', 'raceRule', 'snipers', 'sniperRule', 'nextGun', 'victory', 'lastGun', 'lastGunYou', 'oneBack', 'atGun'] as const; for (const l of ['kk', 'ru', 'en'] as const) { setLanguage(l); const all = keys.map((k) => say(k, 'A')); expect(new Set(all).size).toBe(keys.length); for (const w of all) expect(w).not.toMatch(/[{}]/); } setLanguage(was); });
});

describe('a race in a room', () => {
  const race: Partial<Rules> = { mode: 'race', goal: LADDER.length }, two = (rules = race): { r: Room; a: Page; b: Page } => { const r = new Room(), a = r.add('aaa', 'Алия', rules), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); b.m.enter(); r.wait(0.6); return { r, a, b }; };
  /** Both stand in the yard of the attackers and look at each other. */
  const duel = (apart = 260): { r: Room; a: Page; b: Page } => { const t = two(); t.a.put(-350, -1640, 0.1); t.b.put(-350, -1640 + apart, 0.1, -90); t.r.wait(1.4); t.a.m.me.safe = t.b.m.me.safe = 0; t.r.wait(0.4); return t; };
  it('gives everybody the first weapon, and the next one to whoever brings somebody down elsewhere', () => {
    const { r, a, b } = duel(); for (const p of [a, b]) for (const f of p.m.all) expect(inHand(f.arms).w.id, f.name).toBe(LADDER[0]); a.m.me.hp = 1; b.at(b.who('Алия')); b.keys = B.FIRE; r.wait(0.4, () => { if (b.m.me.kills) b.keys = 0; }); b.keys = 0; r.wait(1.6); expect(a.of('died')).toHaveLength(1); expect(b.m.me.kills).toBe(1); expect(kit(b.m.me)).toEqual([LADDER[1], 'qanjar']); expect(inHand(a.who('Болат').arms).w.id).toBe(LADDER[1]); expect(a.who('Болат').kills).toBe(1);
  });
  it('sets whoever falls by the blade back on every page', () => {
    const { r, a, b } = duel(46); a.m.me.kills = 6; r.wait(1.6); expect(b.who('Алия').kills).toBe(6); expect(inHand(b.who('Алия').arms).w.id).toBe(LADDER[6]); a.m.me.hp = 1; b.m.me.kills = 14; r.wait(1.6); b.at(b.who('Алия')); b.keys = B.FIRE; r.wait(0.5); b.keys = 0; r.wait(0.6); expect(a.of('died')).toHaveLength(1); expect(a.m.me.kills).toBe(5); expect(b.who('Алия').kills).toBe(5);
    for (const p of [a, b]) { expect(p.m.phase, 'and the blade has won').toBe('end'); expect(p.m.winner).toBe(p.who('Болат')); }
  });
  it('lets whoever comes later begin where the last one is', () => { const r = new Room(), a = r.add('aaa', 'Алия', { ...race, bots: 2 }), b = r.add('bbb', 'Болат'); a.m.enter(); r.wait(0.6); a.m.me.kills = 9; a.m.people.forEach((f, i) => { f.kills = 4 + i; }); r.wait(0.5); b.m.enter(); r.wait(1); expect(b.m.me.kills).toBe(4); expect(kit(b.m.me)).toEqual([LADDER[4], 'qanjar']); expect(a.who('Болат').kills).toBe(4); });
});
