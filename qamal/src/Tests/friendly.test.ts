import { describe, expect, it } from 'vitest';
import { LEVELS } from '../Bots/brain.ts';
import { Lobber } from '../Bots/lobber.ts';
import { BOMB, MONEY, SHOOT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Rules } from '../Game/match.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { v3 } from '../Physics/vec.ts';
import { carried, inHand, insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { Page, Room } from './hall.ts';
import { Pilot } from './pilot.ts';

const HERE = v3(-350, -1640, 0), THERE = v3(-350, -1380, 0);
/** The player looks at somebody of their own side who stands in front of them, `gun` in hand. */
const pair = (gun: string, rules: Partial<Rules> = { friendly: true }, near = false): { p: Pilot; mate: Fighter; foe: Fighter } => {
  const p = new Pilot({ bots: 5, ...rules }).go(), mate = p.side(ATTACK)[1]!, foe = p.side(3 - ATTACK)[0]!; p.put(p.m.me, HERE).put(mate, near ? v3(-350, -1590, 0) : THERE); mate.yaw = -90; for (const f of p.m.all) f.safe = 0; if (inHand(p.m.me.arms).w.id !== gun) { insert(p.m.me.arms, { ...carried(weapon(gun)), ...(weapon(gun).grenade ? { mag: 1 } : {}) }, true); p.m.me.arms.active = p.m.me.arms.items.findIndex((i) => i.w.id === gun); } p.wait(2); return { p, mate, foe };
};
const shot = (p: Pilot): Pilot => p.tick(B.FIRE).wait(0.4);

describe('weapons and the own side', () => {
  it('do nothing to each other unless the rules say so', () => { const { p, mate } = pair('qasqyr', {}); shot(p); expect(mate.hp).toBe(100); p.m.rules.friendly = true; shot(p); expect(mate.hp).toBeLessThan(100); });
  it('take a third with a bullet, and less than half with a blade', () => {
    const { p, mate } = pair('qasqyr'), full = pair('qasqyr'); shot(p); const lost = 100 - mate.hp; full.p.put(full.foe, THERE).put(full.mate, v3(-900, -1640, 0)); full.foe.yaw = full.mate.yaw = mate.yaw; shot(full.p); expect(lost).toBeGreaterThan(5); expect(lost).toBeLessThan(60); expect(SHOOT.mateBullet).toBe(0.33); expect(SHOOT.mateBlade).toBe(0.4); expect(SHOOT.mateBlast).toBe(0.85);
    const k = pair('qanjar', { friendly: true }, true); k.p.tick(B.FIRE).wait(0.4); const w = weapon('qanjar').melee!; expect(100 - k.mate.hp).toBeCloseTo(Math.round(w.slash * 0.4), -1); expect(100 - k.mate.hp).toBeGreaterThan(0);
  });
  it('hurt almost as much as enemies with a grenade, and the thrower as before', () => {
    const { p, mate, foe } = pair('he'); p.put(mate, v3(-350, -1500, 0)).put(foe, v3(-350, -1300, 0)); p.m.air.toss(weapon('he'), { pos: v3(-350, -1400, 20), vel: v3(0, 0, 0) }, p.m.me, (e) => (p.m as unknown as { onAir(e: unknown): void }).onAir(e)); p.wait(2.5); expect(foe.hp).toBeLessThan(90); expect(mate.hp).toBeLessThan(90); expect((100 - mate.hp) / (100 - foe.hp)).toBeCloseTo(0.85, 1);
  });
  it('cost money and a fall when somebody of the own side goes down, and nobody earns anything', () => {
    const { p, mate } = pair('qasqyr'), { me } = p.m; me.kills = 2; me.money = 1000; me.dealt = 40; mate.hp = 1; const tally = p.s.tally.size; shot(p); expect(mate.dead).toBeGreaterThan(0); expect(me.kills).toBe(1); expect(me.money).toBe(1000 - MONEY.mateFell); expect(p.of('paid').at(-1)).toMatchObject({ who: me, why: 'mate', sum: -MONEY.mateFell }); expect(me.dealt).toBe(40); expect(p.s.tally.size).toBe(tally); expect(p.of('kill').at(-1)).toMatchObject({ who: mate, by: me, aid: null });
    const q = pair('qasqyr'); q.p.m.me.money = 100; q.mate.hp = 1; shot(q.p); expect([q.p.m.me.kills, q.p.m.me.money], 'never less than nothing').toEqual([0, 0]); expect(q.p.of('paid').at(-1)).toMatchObject({ why: 'mate', sum: -100 });
  });
  it('tell the player whom they have hit', () => { const { p, mate, foe } = pair('qasqyr'); shot(p); expect(p.of('hit').at(-1)).toMatchObject({ id: mate.id, mate: true }); p.put(foe, THERE).put(mate, v3(-900, -1640, 0)); p.wait(0.5); shot(p); expect(p.of('hit').at(-1)!.id).toBe(foe.id); expect(p.of('hit').at(-1)!.mate).toBeFalsy(); });
  it('are harmless before a round and in the break, and in other modes', () => { const { p, mate } = pair('qasqyr'); p.s.stage = 'half'; p.s.left = 9; expect(p.m.hurt(mate, 30, p.m.me, 'chest', weapon('qasqyr'), v3(0, 1, 0))).toBe(false); expect(mate.hp).toBe(100); const t = new Pilot({ mode: 'teams', friendly: true, bots: 5 }), o = t.side(1)[1]!; t.put(t.m.me, HERE).put(o, THERE); for (const f of t.m.all) f.safe = 0; t.wait(1); t.tick(B.FIRE).wait(0.4); expect(o.hp).toBe(100); });
  it('turn no bot against its own side', () => { const { p, mate } = pair('qasqyr'); p.m.asleep = false; const b = p.m.brains.get(mate)!; b.clue = null; shot(p); expect(b.clue === null || (b.clue as { who: Fighter }).who !== p.m.me).toBe(true); expect(b.foe).not.toBe(p.m.me); });

  it('stay silent in the hands of a bot while somebody of its own side stands in the line, and it steps aside', () => {
    const shots = (between: boolean): { n: number; moved: number } => { const p = new Pilot({ bots: 9, level: 3, friendly: true }, 5).go(), [a, b, c] = p.side(ATTACK).filter((f) => f !== p.m.me) as [Fighter, Fighter, Fighter], foe = p.side(3 - ATTACK)[0]!; let n = 0; for (const f of p.m.all) if (f !== a && f !== foe && f !== b) p.put(f, v3(-900, 900, 0)); void c; p.put(a, HERE).put(foe, v3(-350, -1300, 0)).put(b, between ? v3(-350, -1560, 0) : v3(-900, 900, 0)); a.yaw = 90; insert(a.arms, carried(weapon('qasqyr')), true); for (const f of p.m.all) f.safe = 0; p.m.asleep = false; const think = p.m.brains.get(a)!; p.m.command = (f) => (f === a ? think.think() : { buttons: 0, pressed: 0, yaw: f.yaw, pitch: f.pitch, select: null }); const was = a.player.pos.x; let moved = 0; const say = p.m.emit; p.m.emit = (e) => { say(e); if (e.type === 'person' && e.who === a && e.e.type === 'fire' && Math.abs(a.player.pos.x - was) < 14) n++; }; p.wait(1.6); moved = Math.abs(a.player.pos.x - was); return { n, moved }; };
    const free = shots(false), shut = shots(true); expect(free.n).toBeGreaterThan(2); expect(shut.n).toBe(0); expect(shut.moved).toBeGreaterThan(12);
  });
  it('are not thrown to where somebody of the own side stands', () => {
    const p = new Pilot({ bots: 9, level: 3, friendly: true }).go(), [a, b] = p.side(ATTACK).filter((f) => f !== p.m.me) as [Fighter, Fighter], to = v3(-350, -900, 0), s = { ...LEVELS[3]!, nade: 1 }; for (const f of p.m.all) p.put(f, v3(900, 900, 0)); p.put(a, HERE); const plans = (id: string): boolean => { for (const n of [a]) { n.arms.items = n.arms.items.filter((i) => !i.w.grenade); insert(n.arms, { ...carried(weapon(id)), mag: 1 }); } const l = new Lobber(a, p.m, new Rng(4)); l.consider(to, s, 9); return (l as unknown as { plan: unknown }).plan !== null; };
    for (const id of ['he', 'molotov', 'smoke', 'flash']) expect(plans(id), id).toBe(true); p.put(b, v3(-420, -960, 0)); expect(plans('he')).toBe(false); expect(plans('molotov')).toBe(false); expect(plans('smoke')).toBe(true); expect(plans('flash')).toBe(true); p.m.rules.friendly = false; expect(plans('he')).toBe(true); p.m.rules.friendly = true; b.dead = Infinity; expect(plans('he')).toBe(true);
  });
  it('do so little harm among bots that they win by hitting the others', () => {
    const p = new Pilot({ bots: 9, level: 2, friendly: true, goal: 13 }, 11); p.m.asleep = false; let own = 0, foe = 0, fell = 0; const h = p.m.hurt.bind(p.m); p.m.hurt = (o, d, by, ...rest) => { const was = o.hp, down = h(o, d, by, ...rest); if (by && by !== o) { if (by.team === o.team) { own += was - Math.max(0, o.hp); if (down) fell++; } else foe += was - Math.max(0, o.hp); } return down; }; p.m.me.kind = 'bot'; for (let i = 0; i < 64 * 420 && p.s.round < 5; i++) p.tick(); expect(foe).toBeGreaterThan(1200); expect(own / foe).toBeLessThan(0.05); expect(fell).toBeLessThan(2);
  }, 60000);

  it('hurt friends on other pages too, if whoever keeps the room wants it', () => {
    for (const friendly of [true, false]) {
      const r = new Room(), a = r.add('aaa', 'Алия', { mode: 'bomb', bots: 0, goal: 4, friendly }), b = r.add('bbb', 'Болат'), c = r.add('ccc', 'Сәуле'); for (const [p, side] of [[a, ATTACK], [c, DEFEND], [b, ATTACK]] as const) { p.m.side = side; p.m.enter(); r.wait(0.6); } r.wait(BOMB.ready); expect([a, b, c].map((p) => p.m.me.team)).toEqual([ATTACK, ATTACK, DEFEND]); expect([a, b].map((p) => p.m.siege!.stage)).toEqual(['hunt', 'hunt']); expect(!!b.m.rules.friendly).toBe(friendly);
      const put = (p: Page, y: number, yaw: number): void => { p.put(-350, y, 0.05, yaw); }; put(a, -1640, 90); put(b, -1380, 90); insert(a.m.me.arms, carried(weapon('qasqyr')), true); r.wait(2); a.m.me.safe = b.m.me.safe = 0; a.at(a.who('Болат')); r.wait(0.3); a.keys = B.FIRE; r.wait(0.1); a.keys = 0; r.wait(0.6); if (friendly) { expect(b.m.me.hp).toBeLessThan(100); expect(b.m.me.hp).toBeGreaterThan(30); } else expect(b.m.me.hp).toBe(100); expect(a.m.me.dealt).toBe(0); if (!friendly) continue;
      a.m.me.kills = 3; a.m.me.money = 2000; b.m.me.hp = 1; r.wait(0.3); a.at(a.who('Болат')); a.keys = B.FIRE; r.wait(0.1); a.keys = 0; r.wait(0.6); expect(b.m.me.dead).toBeGreaterThan(0); expect(a.m.me.kills).toBe(2); expect(a.m.me.money).toBe(2000 - MONEY.mateFell);
    }
  });
});
