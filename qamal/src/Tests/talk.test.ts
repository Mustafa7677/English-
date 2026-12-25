import { describe, expect, it } from 'vitest';
import { compose, STARTERS } from '../Audio/bank.ts';
import { cuesOf } from '../Audio/cues.ts';
import { DT } from '../Config/index.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { CALLS, type Call } from '../Game/session.ts';
import { loneSite } from '../Game/terms.ts';
import { B } from '../Input/buttons.ts';
import { Controls } from '../Input/controls.ts';
import { angleDelta, forwardVec, ma, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { flagsOf, Lean, meant, phrasesOf, pinned, rimOf, seatOf, Spotter, turned } from '../UI/talkMath.ts';
import { radioOf } from '../UI/boardMath.ts';
import { say } from '../UI/text.ts';
import { Field } from './field.ts';
import { Pilot } from './pilot.ts';

const said = (p: Pilot): string[] => phrasesOf(p.m).map((x) => `${x.what}${x.site ?? ''}`);

describe('the wheel of phrases', () => {
  it('has eight of them, clockwise from the top: the sites above, and four that fit what is going on', () => {
    const p = new Pilot({ bots: 9 }), buying = said(p); expect(p.s.stage).toBe('ready'); expect(buying).toHaveLength(8); expect(buying[7]).toBe('toA'); expect(buying[1]).toBe('toB'); for (const w of ['eco', 'buy', 'gun', 'thanks']) expect(buying, w).toContain(w); p.go(); p.wait(25);
    const later = said(p); expect(later).toHaveLength(8); for (const w of ['foe', 'here', 'help', 'stay']) expect(later, w).toContain(w); const fixed = buying.filter((w, i) => later[i] === w); expect(fixed.sort(), 'the hand finds these at the same place all the time').toEqual(['follow', 'toA', 'toB', 'yes']);
  });
  it('needs no money and no sites where there is no bomb', () => { const p = new Pilot({ mode: 'teams', bots: 5, goal: 30 }), l = said(p); expect(l.length).toBeGreaterThanOrEqual(5); for (const w of ['toA', 'toB', 'here', 'eco', 'buy', 'gun']) expect(l).not.toContain(w); expect(l).toContain('foe'); expect(l).toContain('follow'); });
  it('is empty for whoever has nobody to speak to, or lies on the ground', () => { expect(said(new Pilot({ mode: 'free', bots: 3, goal: 30 }))).toEqual([]); const p = new Pilot({ bots: 9 }).go(); p.m.me.dead = Infinity; expect(said(p)).toEqual([]); });
  it('sends nobody to a site that is out of use', () => { const p = new Pilot({ kind: 'pairs', bots: 3, goal: 9 }, 3, 'sarai'), one = loneSite('sarai'), at = (): string[] => said(p).filter((x) => x.startsWith('to')); expect(at()).toEqual([`to${one}`]); p.go(); p.wait(25); expect(at()).toEqual([`to${one}`]); const l = said(p); expect(l).toHaveLength(8); expect(new Set(l).size).toBe(8); });
  it('has short phrases only, so that they stand beside each other on a phone', () => { const p = new Pilot({ bots: 9 }), all = new Set<Call>(phrasesOf(p.m).map((x) => x.what)); p.go(); p.wait(25); for (const x of phrasesOf(p.m)) all.add(x.what); for (const w of all) expect(say(radioOf(w), 'A').length, w).toBeLessThan(22); expect(CALLS).toEqual(expect.arrayContaining([...all])); });
  it('means the phrase to which the hand goes, and none as long as it rests', () => {
    expect([meant(0, 0, 8), meant(5, -5, 8)]).toEqual([-1, -1]); expect([[0, -60], [50, -50], [60, 0], [50, 50], [0, 60], [-50, 50], [-60, 0], [-50, -50]].map(([x, y]) => meant(x!, y!, 8))).toEqual([0, 1, 2, 3, 4, 5, 6, 7]); expect(meant(-6, -60, 8), 'a little to the left of the top is still the top').toBe(0); expect([[0, -60], [0, 60], [60, -30], [-60, 30]].map(([x, y]) => meant(x!, y!, 6))).toEqual([0, 3, 1, 4]);
  });
  it('lets the hand change its mind without going all the way back', () => { const l = new Lean(); expect(l.at(8)).toBe(-1); for (let i = 0; i < 40; i++) l.push(20, 0); expect(l.at(8)).toBe(2); for (let i = 0; i < 8; i++) l.push(-20, 0); expect(l.at(8)).toBe(6); l.clear(); expect(l.at(8)).toBe(-1); });
  it('puts them around the middle, those at the sides outside of the ring', () => { const l = Array.from({ length: 8 }, (_, i) => seatOf(i, 8)); expect(l[0]).toMatchObject({ side: 0 }); expect(l[0]!.y).toBeCloseTo(-1, 6); expect(l[2]!.x).toBeCloseTo(1, 6); expect(l.map((s) => s.side)).toEqual([0, 1, 1, 1, 0, -1, -1, -1]); });
});

describe('what somebody points at, in the picture', () => {
  const cam = { x: 0, y: 0, z: 64, yaw: 0, pitch: 0, roll: 0, fov: 73.74, viewFov: 54 }, at = (yaw: number, z = 64, d = 600): V3 => { const p = ma(v3(0, 0, 0), forwardVec(0, yaw), d); return v3(p.x, p.y, z); }, look = (p: V3): ReturnType<typeof pinned> => pinned(cam, 1.78, p);
  it('stands where it is, with its distance', () => { const s = look(at(0)); expect(s.x).toBeCloseTo(0.5, 6); expect(s.y).toBeCloseTo(0.5, 6); expect(s.out).toBeNull(); expect(s.d).toBeCloseTo(600, 6); expect(look(at(20)).x, 'to the left').toBeLessThan(0.4); });
  it('waits at the rim when it is out of sight, on the side to which one has to turn', () => {
    const left = look(at(90)), right = look(at(-90)), back = look(at(180)), over = look(v3(300, 0, 900)); expect(left.x).toBeLessThan(0.2); expect(left.out!).toBeCloseTo(-90, 0); expect(right.x).toBeGreaterThan(0.8); expect(right.out!).toBeCloseTo(90, 0); expect(back.y).toBeGreaterThan(0.75); expect(Math.abs(back.out!)).toBeCloseTo(180, 0); expect(over.y).toBeLessThan(0.25); expect(over.out!).toBeCloseTo(0, 0);
    for (const s of [left, right, back, over]) { expect(s.x).toBeGreaterThan(0.04); expect(s.x).toBeLessThan(0.96); expect(s.y).toBeGreaterThan(0.04); expect(s.y).toBeLessThan(0.96); }
  });
  it('stays inside the picture of a phone, however that is held, and off the thumbs', () => { for (const a of [2.6, 1.78, 1, 0.6, 0.45]) for (let yaw = 0; yaw < 360; yaw += 15) { const s = pinned(cam, a, at(yaw), rimOf(a)); if (s.out === null) continue; expect(s.x, `${a} at ${yaw}`).toBeGreaterThan(0.06); expect(s.x, `${a} at ${yaw}`).toBeLessThan(0.94); expect(Math.abs(s.x - 0.5) * a, `${a} at ${yaw}`).toBeLessThan(0.301); expect(Math.abs(s.y - 0.5)).toBeLessThan(0.271); } });
  it('has its words on the other side where the picture ends', () => { expect([turned(0.5, 825), turned(0.8, 825), turned(0.9, 825), turned(0.6, 384), turned(0.7, 384), turned(0.02, 384)]).toEqual([false, false, true, false, true, false]); });
  it('does not jump while one turns', () => { let was = look(at(0)); for (let a = 1; a <= 360; a++) { const s = look(at(a)); expect(Math.hypot(s.x - was.x, s.y - was.y), `at ${a}`).toBeLessThan(0.05); was = s; } });
  it('is seen by the own side only', () => {
    const f = new Field('sarai', 4, 5, 5, 2), { m } = f; f.here = true; m.me.team = 1; m.restart(); f.tick(); const mate = f.side(ATTACK)[0]!, foe = f.side(DEFEND)[0]!, p = f.at('A'); m.signals.put(mate, 'place', p); m.signals.put(foe, 'place', p); m.signals.put(m.me, 'foe', p);
    const l = flagsOf(m); expect(l.map((x) => [x.kind, x.me]).sort()).toEqual([['foe', true], ['place', false]]); expect(l.find((x) => !x.me)!.name).toBe(mate.name); m.me.team = 0; expect(flagsOf(m)).toEqual([]);
  });
  it('names the gun that lies there', () => { const f = new Field('sarai', 4, 5, 5, 2), { m } = f; f.here = true; m.me.team = 1; m.restart(); f.tick(); const w = m.me.arms.items[0]!.w, p = f.at('A'); m.loot.lay({ id: 77, w, mag: 5, reserve: 10, p: { ...p }, yaw: 0, from: { ...p }, by: 0, age: 9 }); m.signals.put(m.me, 'gun', p); expect(flagsOf(m)[0]!.w).toBe(w.id); });
});

describe('enemies on the small map', () => {
  it('are there as long as somebody of the own side sees them, and for a moment after that', () => {
    const f = new Field('sarai', 4, 5, 5, 2), { m } = f; f.here = true; m.me.team = 1; m.restart(); m.asleep = true; f.tick(); const [mate] = f.side(ATTACK), [foe] = f.side(DEFEND), s = new Spotter(); for (const x of m.people) if (x !== mate && x !== foe) x.dead = Infinity; m.me.dead = Infinity;
    f.put(mate!, v3(56, -1656, 0)); f.put(foe!, v3(-600, -1560, 0)); const e = eyePos(mate!.player), to = foe!.player.pos, way = Math.atan2(to.y - e.y, to.x - e.x) / (Math.PI / 180); mate!.yaw = way; mate!.pitch = 0; expect(s.frame(m, 0)).toEqual([foe]); mate!.yaw = way + 180; expect(s.frame(m, 0.4), 'they may still be there').toEqual([foe]); expect(s.frame(m, 3)).toEqual([]);
    mate!.yaw = way; expect(s.frame(m, 6)).toEqual([foe]); mate!.blind = 3; expect(s.frame(m, 9), 'not by somebody who sees nothing').toEqual([]); mate!.blind = 0; foe!.dead = Infinity; expect(s.frame(m, 12)).toEqual([]); foe!.dead = 0; m.me.team = 0; expect(s.frame(m, 15), 'where everybody plays for themselves nobody tells anything').toEqual([]);
  });
});

describe('the keys for that', () => {
  it('point at something once for every press', () => {
    for (const k of ['KeyZ', 'Mouse1']) { const c = new Controls(); expect(c.down(k)).toBe(true); expect(c.take().pressed & B.MARK).toBeTruthy(); expect(c.take().pressed & B.MARK).toBe(0); c.up(k); }
    const p = new Pilot({ bots: 9 }).go(); p.m.me.pitch = 20; p.m.tick({ buttons: B.MARK, pressed: B.MARK, select: null, yaw: p.m.me.yaw, pitch: 20 }); expect(p.m.beacons).toHaveLength(1); expect(p.log.filter((e) => e.type === 'beacon')).toHaveLength(1);
  });
  it('and while the wheel is open the hand turns that, not the head', () => { const c = new Controls(), l: number[][] = []; c.yaw = 10; c.turns = (x, y) => l.push([x, y]); c.look(30, -4); expect(c.yaw).toBe(10); expect(l).toEqual([[30, -4]]); c.turns = null; c.look(30, 0); expect(angleDelta(c.yaw, 10)).not.toBe(0); });
});

describe('what is heard of it', () => {
  it('a short pluck, another one for an enemy, and a soft click when somebody speaks; all of them are made in advance', () => {
    const who = new Pilot({ bots: 9 }).m.me, ear = v3(0, 0, 64), mark = (kind: 'place' | 'foe'): string => { const c = cuesOf({ type: 'beacon', who, kind, p: v3(900, 0, 0) }, ear); expect(c[0]!.signal).toBe(true); return c[0]!.key; }, word = cuesOf({ type: 'radio', who, what: 'follow', site: null, n: 0, p: v3() }, ear); expect(mark('place')).not.toBe(mark('foe')); expect(word[0]!.signal).toBe(true); expect(word[0]!.gain).toBeLessThan(0.4);
    const keys = new Set([mark('place'), mark('foe'), word[0]!.key]); expect(keys.size).toBe(3); for (const k of keys) { expect(STARTERS(['qasqyr']), k).toContain(k); const w = compose(k, 1); expect(w.length * DT, k).toBeGreaterThan(0); expect(Math.max(...w)).toBeGreaterThan(0.05); }
  });
});
