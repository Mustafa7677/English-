import { describe, expect, it } from 'vitest';
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { kitOf } from '../Game/kit.ts';
import { placeAt } from '../Game/places.ts';
import { Practice, type GameEvent } from '../Game/practice.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { EyeTrack } from '../Player/eye.ts';
import { eyePos, newMoveState } from '../Player/moveState.ts';
import { carried, KIND } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';

/** Plays the game without a screen. */
class Pilot {
  g = new Practice(loadMap('sarai'), kitOf('qasqyr', 'tulki'), 1); log: GameEvent[] = []; yaw = 90; pitch = 0; private prev = 0;
  constructor() { this.g.emit = (e) => this.log.push(e); this.yaw = this.g.spawnYaw; }
  tick(buttons = 0, n = 1, select: number | null = null): this { for (let i = 0; i < n; i++) { this.g.tick({ buttons, pressed: buttons & ~this.prev, yaw: this.yaw, pitch: this.pitch, select: i ? null : select }); this.prev = buttons; } return this; }
  wait(sec: number, buttons = 0): this { return this.tick(buttons, Math.ceil(sec / DT)); }
  look(p: V3): this { const e = eyePos(this.g.player), a = vecToAngles(v3(p.x - e.x, p.y - e.y, p.z - e.z)); this.yaw = a.yaw; this.pitch = a.pitch; return this; }
  stand(x: number, y: number, z: number): this { Object.assign(this.g.player, newMoveState(v3(x, y, z))); return this.tick(0, 4); }
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e) => e.type === t) as never; }
}

describe('practice on the map "Sarai"', () => {
  it('starts on firm ground in the yard of the attackers', () => {
    const p = new Pilot().tick(0, 10); expect(p.g.player.onGround).toBe(true); expect(placeAt(p.g.map, p.g.player.pos)?.kk).toBe('Шабуыл ауласы'); expect(p.g.hp).toBe(100);
  });

  it('lets the player walk out of the yard into silk street', () => {
    const p = new Pilot().stand(-350, -1420, 1); p.yaw = 90; const y = p.g.player.pos.y; p.wait(3, B.FWD); expect(p.g.player.pos.y).toBeGreaterThan(y + 500); expect(placeAt(p.g.map, p.g.player.pos)?.kk).toBe('Жібек көшесі'); expect(p.of('footstep').length).toBeGreaterThan(6);
  });

  it('counts shots, hits and falls when a dummy is shot', () => {
    const p = new Pilot(), d = p.g.dummies.find((x) => !x.spot.to && x.spot.x === 110)!; p.stand(-250, -1600, 1).wait(1.2).look(v3(d.pos.x, d.pos.y, d.pos.z + 49)); p.wait(0.42, B.FIRE);
    const h = p.of('hit'); expect(p.g.stats.shots).toBeGreaterThanOrEqual(4); expect(h.length).toBeGreaterThanOrEqual(3); expect(h[0]).toMatchObject({ id: d.id }); expect(h.some((e) => e.killed)).toBe(true); expect(p.g.stats).toMatchObject({ hits: h.length, kills: 1 }); expect(d.state).not.toBe('up');
    for (const s of p.of('shot')) { expect(s.flights).toHaveLength(1); expect(s.flights[0]!.end.x).toBeGreaterThan(0); }
  });

  it('knows a shot in the head', () => {
    const p = new Pilot(), d = p.g.dummies.find((x) => x.spot.x === 110)!; p.stand(-120, -1580, 1).wait(1.2).look(v3(d.pos.x, d.pos.y, d.pos.z + 65)).tick(B.FIRE); expect(p.of('hit')[0]).toMatchObject({ group: 'head', killed: true }); expect(p.g.stats.heads).toBe(1);
  });

  it('breaks a window for good', () => {
    const p = new Pilot(), i = p.g.map.glass.findIndex((g) => g.breakable), pane = p.g.map.glass[i]!, c = pane.corners.reduce((a, q) => v3(a.x + q.x / 4, a.y + q.y / 4, a.z + q.z / 4), v3()), from = v3(c.x + pane.n.x * 60, c.y + pane.n.y * 60, c.z + pane.n.z * 60);
    const brush = p.g.world.brushes[pane.brush]!; expect(brush.enabled).toBe(true); p.g.shoot(from, v3(-pane.n.x, -pane.n.y, -pane.n.z)); expect(p.of('glass')[0]).toMatchObject({ pane: i }); expect(brush.enabled).toBe(false);
    p.log.length = 0; p.g.shoot(from, v3(-pane.n.x, -pane.n.y, -pane.n.z)); expect(p.of('glass')).toHaveLength(0);
    expect(new Practice(loadMap('sarai'), ['tulki'], 1).world.brushes[pane.brush]!.enabled).toBe(true); // a new session has new windows
  });

  it('reaches with the blade only what is near, and from behind it is deadly', () => {
    const p = new Pilot(), d = p.g.dummies.find((x) => x.spot.x === 110)!, a = (d.yaw * Math.PI) / 180; const at = (r: number): Pilot => p.stand(d.pos.x + Math.cos(a) * r, d.pos.y + Math.sin(a) * r, d.pos.z + 1).look(v3(d.pos.x, d.pos.y, d.pos.z + 49));
    p.tick(0, 1, 3).wait(1); at(120).tick(B.FIRE).wait(0.5); expect(p.of('hit')).toHaveLength(0); at(48).tick(B.FIRE).wait(0.5); expect(p.of('hit')[0]).toMatchObject({ killed: false, damage: 38 });
    at(-48).tick(B.ALT).wait(1.1); expect(p.of('hit').at(-1)).toMatchObject({ killed: true });
  });

  it('hurts after a deep fall, heals, and starts over after a deadly one', () => {
    const p = new Pilot().stand(-350, -1500, 330).wait(1.2); expect(p.of('hurt')).toHaveLength(1); const low = p.g.hp; expect(low).toBeLessThan(95); expect(low).toBeGreaterThan(5); p.wait(12); expect(p.g.hp).toBe(100);
    p.stand(-350, -1500, 1200).wait(1.8); expect(p.of('died')).toHaveLength(1); p.wait(2); expect(p.of('spawn').length).toBeGreaterThan(0); expect(p.g.hp).toBe(100); expect(p.g.player.pos.z).toBeLessThan(5);
  });

  it('counts every hit in the head, also one that does not bring the dummy down', () => {
    const p = new Pilot(), d = p.g.dummies.find((x) => x.spot.x === 110)!, head = v3(d.pos.x, d.pos.y, d.pos.z + 65), from = v3(head.x - 60, head.y, head.z); p.wait(1.2); d.hp = 1000; p.g.shoot(from, v3(1, 0, 0)); expect(p.of('hit')[0]).toMatchObject({ group: 'head', killed: false }); expect(p.g.stats).toMatchObject({ heads: 1, kills: 0 });
  });

  it('starts over when asked: score, dummies, windows and magazines are as in the beginning', () => {
    const p = new Pilot(), g = p.g, d = g.dummies.find((x) => x.spot.x === 110)!, rail = g.dummies.find((x) => x.spot.to)!, i = g.map.glass.findIndex((x) => x.breakable), pane = g.map.glass[i]!, c = pane.corners.reduce((a, q) => v3(a.x + q.x / 4, a.y + q.y / 4, a.z + q.z / 4), v3());
    p.stand(-120, -1580, 1).wait(1.2).look(v3(d.pos.x, d.pos.y, d.pos.z + 65)).tick(B.FIRE); g.shoot(v3(c.x + pane.n.x * 60, c.y + pane.n.y * 60, c.z + pane.n.z * 60), v3(-pane.n.x, -pane.n.y, -pane.n.z)); g.give('ayu'); p.wait(0.6); g.hp = 40; expect(d.state).not.toBe('up'); expect(rail.pos).not.toEqual(v3(rail.spot.x, rail.spot.y, rail.spot.z)); p.log.length = 0;
    g.restart(); expect(p.of('restart')).toHaveLength(1); expect(p.of('spawn')).toHaveLength(1); expect(g.stats).toEqual({ shots: 0, hits: 0, heads: 0, kills: 0 }); expect(g.hp).toBe(100); expect(g.world.brushes[pane.brush]!.enabled).toBe(true); expect(rail.pos).toEqual(v3(rail.spot.x, rail.spot.y, rail.spot.z));
    for (const x of g.dummies) { expect(x.state).toBe('up'); expect(x.hit(v3(x.pos.x - 60, x.pos.y, x.pos.z + 49.5), v3(x.pos.x + 60, x.pos.y, x.pos.z + 49.5))).not.toBeNull(); } expect(g.arms.items.map((x) => x.w.id)).toEqual([...kitOf('ayu', 'tulki'), 'molotov', 'decoy']); for (const x of g.arms.items) expect(x.mag).toBe(carried(x.w).mag);
    p.look(v3(d.pos.x, d.pos.y, d.pos.z + 49)).wait(1.2).tick(B.FIRE); expect(p.of('fire')).toHaveLength(1); // everything works as before
  });

  it('knows how far a shot may stray at this moment, for the crosshair', () => {
    const p = new Pilot().stand(-350, -1420, 1).wait(1.2), still = p.g.cone; expect(still).toBeCloseTo(p.g.arms.items[0]!.w.spread.stand, 2); p.yaw = 90; p.wait(0.8, B.FWD); expect(p.g.cone).toBeGreaterThan(still * 4); p.wait(1); p.wait(0.4, B.FIRE); expect(p.g.cone).toBeGreaterThan(still); p.wait(2).wait(0.6, B.DUCK); expect(p.g.cone).toBeLessThan(still);
  });

  it('hands out any weapon', () => {
    const p = new Pilot().wait(1.2); p.g.give('naizagai'); p.tick(); expect(p.g.arms.items[p.g.arms.active]!.w.id).toBe('naizagai'); expect(p.g.arms.items.map((i) => i.w.slot)).toEqual([1, 2, 3, 4, 4, 4, 4, 4]); p.g.give('aibalta'); p.tick(); expect(p.g.arms.items.map((i) => i.w.id)).toEqual([...kitOf('naizagai', 'aibalta'), 'molotov', 'decoy']);
  });

  it('takes a weapon that is carried already into the hands with the rounds it has left', () => {
    const p = new Pilot().wait(1.2).tick(B.FIRE); p.tick(0, 1, 2).wait(1); expect(p.g.arms.items[p.g.arms.active]!.w.id).toBe('tulki'); p.log.length = 0; p.g.give('qasqyr'); p.tick(); expect(p.of('draw').map((e) => e.w.id)).toEqual(['qasqyr']); expect(p.g.arms.items[0]!.mag).toBe(p.g.arms.items[0]!.w.mag - 1);
    expect(p.g.arms.items[p.g.arms.previous]!.w.id).toBe('tulki'); p.wait(1.2); p.log.length = 0; p.g.give('qasqyr'); p.tick(); expect(p.of('draw')).toHaveLength(0); expect(p.g.arms.phase).toBe('ready'); // it is in the hands
  });

  it('survives wild input: nothing breaks and nobody leaves the map', () => {
    const p = new Pilot(), r = new Rng(11), b = p.g.map.bounds, all = [B.FWD, B.BACK, B.LEFT, B.RIGHT, B.JUMP, B.DUCK, B.WALK, B.FIRE, B.ALT, B.RELOAD, B.INSPECT]; let keys = 0, went = 0; const start = { ...p.g.player.pos };
    for (let i = 0; i < 64 * 90; i++) {
      if (r.chance(0.08)) keys ^= r.pick(all); if (r.chance(0.02)) keys |= B.FWD; p.yaw += r.range(-6, 6); p.pitch = Math.max(-89, Math.min(89, p.pitch + r.range(-3, 3))); p.tick(keys, 1, r.chance(0.004) ? r.int(1, 3) : null);
      const q = p.g.player.pos; if (![q.x, q.y, q.z, p.g.arms.punch[0], p.g.hp].every(Number.isFinite)) throw new Error(`broken state at tick ${i}`);
      expect(q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1 && q.z > b.z0 - 5).toBe(true); went = Math.max(went, Math.hypot(q.x - start.x, q.y - start.y));
    }
    expect(went).toBeGreaterThan(300); expect(p.g.stats.shots).toBeGreaterThan(20);
  });
});

describe('practising with grenades', () => {
  const take = (p: Pilot, id: string): Pilot => { p.tick(0, 1, KIND + weapon(id).n).wait(0.9); expect(p.g.arms.items[p.g.arms.active]!.w.id).toBe(id); return p; };
  /** In the caravan yard, near the dummy at (110, -1560). */
  const yard = (): Pilot => { const p = new Pilot().stand(-60, -1560, 0.05); p.yaw = 0; p.pitch = 10; return p; };

  it('fells dummies and counts them, and the grenade never runs out', () => { const p = take(yard(), 'he'); p.pitch = 35; p.wait(0.5, B.ALT).wait(3); const b = p.of('burst'); expect(b).toHaveLength(1); expect(Math.hypot(b[0]!.p.x - 110, b[0]!.p.y + 1560)).toBeLessThan(200); expect(p.of('hit').some((h) => h.group === 'chest' && h.damage > 20)).toBe(true); p.wait(0.5, B.FIRE).wait(3); expect(p.of('burst')).toHaveLength(2); });
  it('hurts whoever stands beside it', () => { const p = take(yard(), 'he'); p.pitch = 80; p.wait(0.5, B.ALT).wait(2); expect(p.g.hp).toBeLessThan(100); expect(p.of('hurt').length).toBeGreaterThan(0); });
  it('says what the player fell to: their own grenade, or the height', () => { const p = take(yard(), 'he'); p.g.hp = 5; p.pitch = 80; p.wait(0.5, B.ALT).wait(2); expect(p.of('died').map((e) => e.w?.id)).toEqual(['he']); const q = yard(); q.stand(-350, -1500, 1200).wait(1.8); expect(q.of('died').map((e) => e.w)).toEqual([null]); });
  it('blinds whoever looks at the flash, for a while', () => { const p = take(yard(), 'flash'); p.wait(0.5, B.FIRE).wait(1.8); expect(p.of('burst')).toHaveLength(1); expect(p.g.blind).toBeGreaterThan(2); p.wait(5); expect(p.g.blind).toBe(0); const q = take(yard(), 'flash').wait(0.5, B.FIRE).wait(0.5); q.yaw = 180; q.wait(1.3); expect(q.of('burst')).toHaveLength(1); expect(q.g.blind).toBeLessThan(0.8); });
  it('leaves smoke in the air until everything begins anew', () => { const p = take(yard(), 'smoke'); p.pitch = 40; p.wait(0.5, B.ALT).wait(6); expect(p.g.air.clouds).toHaveLength(1); p.g.restart(); expect(p.g.air.clouds).toHaveLength(0); expect(p.g.air.shells).toHaveLength(0); });
  it('burns dummies and whoever stands in it, little by little, and blows nothing away', () => {
    const p = take(yard(), 'molotov'); p.pitch = 24; p.wait(0.5, B.ALT).wait(0.9); expect(p.of('burst')).toHaveLength(1); expect(p.of('blaze')).toHaveLength(1); expect(p.of('hit').every((h) => h.damage < 20)).toBe(true); p.stand(-420, -1560, 0.05).wait(4); const h = p.of('hit').filter((x) => x.group === 'leg'); expect(h.length).toBeGreaterThan(6); expect(h.some((x) => x.killed), 'they fall in it').toBe(true); expect(p.g.stats.kills).toBeGreaterThan(0); const hp = p.g.hp;
    const at = p.g.air.fires[0]!.pos; p.stand(at.x - 40, at.y, at.z + 0.1).wait(1); expect(p.g.hp).toBeLessThan(hp - 20); expect(p.of('hurt').every((x) => x.amount < 20)).toBe(true); p.g.restart(); expect(p.g.air.fires).toHaveLength(0);
  });
  it('throws where somebody else says, if they know it better', () => { const p = take(yard(), 'he'); let asked = 0; for (let i = 0; i < 80; i++) p.g.tick({ buttons: i < 40 ? B.FIRE : 0, pressed: i ? 0 : B.FIRE, yaw: 0, pitch: 0, select: null, lob: (w, power) => { asked++; expect(w.id).toBe('he'); expect(power).toBe(1); return { pos: v3(-60, -1560, 64), vel: v3(0, 300, 0) }; } }); expect(asked).toBe(1); expect(p.g.air.shells[0]!.from.vel).toEqual(v3(0, 300, 0)); });
});

describe('eye of the player', () => {
  it('moves smoothly between ticks and up stairs', () => {
    const s = newMoveState(v3(0, 0, 0)), e = new EyeTrack(); s.onGround = true; e.reset(s); s.pos.x = 4; e.update(s); expect(e.at(0.5).x).toBeCloseTo(2, 9);
    s.pos.z = 16; e.update(s); expect(e.at(1).z).toBeLessThan(64 + 6); let last = e.at(1).z; for (let i = 0; i < 40; i++) { e.update(s); const z = e.at(1).z; expect(z).toBeGreaterThanOrEqual(last); expect(z - last).toBeLessThan(5); last = z; } expect(last).toBeCloseTo(80, 6);
  });
  it('does not smooth a jump or a jump back to the start', () => {
    const s = newMoveState(v3(0, 0, 0)), e = new EyeTrack(); s.onGround = false; e.reset(s); s.pos.z = 4; e.update(s); expect(e.at(1).z).toBeCloseTo(68, 9);
    s.pos.x = 900; e.reset(s); expect(e.at(0).x).toBe(900);
  });
});
