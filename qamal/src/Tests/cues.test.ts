import { describe, expect, it } from 'vitest';
import { make, STARTERS, variants } from '../Audio/bank.ts';
import { caseCue, cuesOf, handCue, handCueAt, ringCue, roomAt, type Cue } from '../Audio/cues.ts';
import { newFighter, type Fighter } from '../Game/fighter.ts';
import { Blaze } from '../Game/flames.ts';
import type { Thing } from '../Game/loot.ts';
import type { GameEvent } from '../Game/practice.ts';
import { loadMap } from '../Maps/registry.ts';
import { surfaceId } from '../Physics/surfaces.ts';
import { v3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import type { Flight, Impact } from '../Weapons/ballistics.ts';
import { weapon } from '../Weapons/defs.ts';
import { floor } from './helpers.ts';

const ME = newFighter({ id: 5, name: 'A', team: 1, look: 'att', kind: 'me' }, ['qasqyr']), EAR = v3(0, 0, 64), impact = (x: number, o: Partial<Impact> = {}): Impact => ({ kind: 'wall', p: v3(x, 0, 60), n: v3(-1, 0, 0), surface: surfaceId('stone'), dist: x, brush: null, damage: 10, ...o }), flight = (...i: Impact[]): Flight => ({ from: EAR, dir: v3(1, 0, 0), end: v3(3000, 0, 60), impacts: i }), of = (e: GameEvent): Cue[] => cuesOf(e, EAR), keys = (c: Cue[]): string[] => c.map((x) => x.key);

describe('what is heard', () => {
  it('a shot from the hands and the bullet going in, later the farther away', () => {
    const c = of({ type: 'shot', w: weapon('qasqyr'), flights: [flight(impact(400))], tracer: false }), far = of({ type: 'shot', w: weapon('qasqyr'), flights: [flight(impact(2700))], tracer: false });
    expect(keys(c)).toEqual(['shot:qasqyr', 'strike:stone']); expect(c[0]!.at).toBeUndefined(); expect(c[1]!.at).toEqual(v3(400, 0, 60)); expect(far[1]!.delay! - c[1]!.delay!).toBeGreaterThan(0.1); expect(far[1]!.delay).toBeLessThan(0.35);
  });
  it('a bullet that goes into water, but not what it meets below', () => { const c = keys(of({ type: 'shot', w: weapon('qasqyr'), flights: [flight(impact(300, { kind: 'water', surface: surfaceId('water') }), impact(340, { surface: surfaceId('tile'), wet: true }))], tracer: false })); expect(c).toEqual(['shot:qasqyr', 'strike:water']); });
  it('few of many pellets, the nearest ones', () => { const c = of({ type: 'shot', w: weapon('ayu'), flights: Array.from({ length: 9 }, (_, i) => flight(impact(900 - i * 50))), tracer: false }); expect(c.length).toBeLessThanOrEqual(4); expect(Math.min(...c.slice(1).map((x) => x.at!.x))).toBe(500); });
  it('straw when a dummy is hit, a signal for the hit and another for the fall', () => {
    expect(keys(of({ type: 'shot', w: weapon('tulki'), flights: [flight(impact(300, { kind: 'body', body: 2, group: 'chest', surface: surfaceId('fabric') }))], tracer: false }))).toContain('strike:fabric');
    const hit = (group: 'chest' | 'head', killed: boolean): string => keys(of({ type: 'hit', id: 2, group, damage: 30, killed, p: v3(300, 0, 60) }))[0]!; expect(new Set([hit('chest', false), hit('head', false), hit('chest', true), hit('head', true)]).size).toBe(4);
  });
  it('running louder than sneaking, and the ground under the feet', () => { const s = (surface: 'wood' | 'sand', loud: boolean): Cue => of({ type: 'footstep', surface: surfaceId(surface), loud, left: true })[0]!; expect(s('wood', true).key).toBe('step:wood'); expect(s('sand', true).key).toBe('step:sand'); expect(s('wood', true).gain).toBeGreaterThan(s('wood', false).gain * 2); });
  it('a hard landing louder than a soft one', () => { const l = (speed: number): number => of({ type: 'land', speed, surface: 0 }).reduce((m, c) => Math.max(m, c.gain), 0); expect(l(700)).toBeGreaterThan(l(250)); });
  it('cases that ring on stone and hardly in sand', () => { const a = caseCue('rifle', v3(), 200, surfaceId('stone')), b = caseCue('rifle', v3(), 200, surfaceId('sand')); expect(a.key).not.toBe(b.key); expect(a.gain).toBeGreaterThan(b.gain); });
  it('the hands at work; unknown names fall back to something', () => { expect(handCue('magIn').key).toBe('hand:magIn'); expect(handCue('lighter').key).toMatch(/^hand:/); });
});

describe('grenades', () => {
  const bounce = (x: number, surface: 'stone' | 'sand', speed: number, wet = false): Cue[] => of({ type: 'bounce', w: weapon('he'), p: v3(x, 0, 2), n: v3(0, 0, 1), surface: surfaceId(surface), speed, wet }), burst = (id: string, x: number): Cue[] => of({ type: 'burst', w: weapon(id), p: v3(x, 0, 2), by: null });
  it('ring on stone, are dull on sand and splash into water; far away nothing is heard of it', () => { const a = bounce(300, 'stone', 400)[0]!, b = bounce(300, 'sand', 400)[0]!; expect(a.key).not.toBe(b.key); expect(a.at).toEqual(v3(300, 0, 2)); expect(a.gain).toBeGreaterThan(b.gain); expect(a.gain).toBeGreaterThan(bounce(300, 'stone', 120)[0]!.gain); expect(bounce(300, 'stone', 300, true)[0]!.key).toBe('step:water'); expect(bounce(2600, 'stone', 400)).toEqual([]); });
  it('go off at their place, each kind with its own voice, later the farther away', () => { const all = ['he', 'flash', 'smoke'].map((id) => burst(id, 400)[0]!); expect(new Set(all.map((c) => c.key)).size).toBe(3); for (const c of all) expect(c.at!.x).toBe(400); expect(burst('he', 2700)[0]!.delay! - all[0]!.delay!).toBeGreaterThan(0.1); expect(all[0]!.gain * all[0]!.near!).toBeGreaterThan(all[2]!.gain * all[2]!.near! * 3); });
  it('with fire in them do not blast: a bottle breaks, and the flames take hold with a rush', () => {
    const glass = burst('molotov', 400), tin = burst('incendiary', 400), b = new Blaze(new CollisionWorld([floor()]), v3(400, 0, 0.1), weapon('molotov').grenade!), rush = of({ type: 'blaze', blaze: b, by: null }), loud = (l: Cue[]): number => Math.max(...l.map((c) => c.gain * (c.near ?? 0))); expect(keys(glass)).toContain('shatter'); expect(keys(tin)).not.toContain('shatter'); expect(rush[0]!.key).toBe('flare'); expect(rush[0]!.at!.x).toBe(400); expect(rush[0]!.delay!).toBeGreaterThan(0);
    for (const l of [glass, tin, rush]) { expect(l.length).toBeGreaterThan(0); expect(loud(l)).toBeLessThan(loud(burst('he', 400)) / 2); }
  });
  it('let the pin and the lever be heard', () => { expect(handCue('pin').key).toBe('hand:pin'); expect(handCue('throw').key).toBe('hand:throw'); });
  it('leave a ringing in the ears that is louder the longer a flash blinds', () => { expect(ringCue(4).signal).toBe(true); expect(ringCue(4).gain).toBeGreaterThan(ringCue(1).gain * 1.5); });
});

describe('the bomb', () => {
  const does = (what: 'taken' | 'dropped' | 'planting' | 'planted' | 'defusing' | 'defused' | 'beep' | 'blown', x: number, who: Fighter | null = null): Cue[] => of({ type: 'bomb', what, who, p: v3(x, 0, 0), site: 'A' }), over = (ours: boolean | null): Cue[] => of({ type: 'siege', stage: 'over', ours });
  it('beeps where it lies, but is not heard all over the town', () => { const c = does('beep', 500)[0]!; expect(c.key).toBe('beep'); expect(c.at!.x).toBe(500); expect(does('beep', 1500)[0]!.delay!).toBeGreaterThan(c.delay!); expect(does('beep', 4000)).toEqual([]); });
  it('goes off louder than anything else', () => { const b = does('blown', 900)[0]!, g = of({ type: 'burst', w: weapon('he'), p: v3(900, 0, 2), by: null })[0]!; expect(b.key).toBe('blast:resonator'); expect(b.gain * b.near!).toBeGreaterThan(g.gain * g.near! * 2); expect(b.at!.x).toBe(900); });
  it('gives everybody a signal when it is planted, and at the end of a round one that tells who has won it', () => { expect(does('planted', 3000)[0]!.signal).toBe(true); const [a, b] = [over(true)[0]!, over(false)[0]!]; expect(a.key).not.toBe(b.key); expect(a.signal && b.signal).toBe(true); expect(of({ type: 'siege', stage: 'hunt', ours: null })[0]!.signal).toBe(true); expect(of({ type: 'siege', stage: 'ready', ours: null })).toEqual([]); });
  it('lets a timeout be heard, but not like the beginning of a round', () => { const [a] = of({ type: 'rest', side: 1 }), [b] = of({ type: 'siege', stage: 'hunt', ours: null }); expect(a!.signal).toBe(true); expect([a!.key, a!.rate ?? 1]).not.toEqual([b!.key, b!.rate ?? 1]); });
  it('is felt in the hand by whoever takes it, and falls with a thud', () => { const f = newFighter({ id: 5, name: 'A', team: 1, look: 'att', kind: 'bot' }, ['qasqyr']); expect(does('taken', 0, f)).toEqual([]); f.kind = 'me'; expect(does('taken', 0, f)[0]!.at).toBeUndefined(); expect(does('dropped', 300, f)[0]!.at!.x).toBe(300); });
  it('betrays whoever works at it from farther away than hands are heard otherwise', () => { for (const n of ['key', 'tool']) expect(handCueAt(n, v3(800, 0, 0), EAR), n).not.toBeNull(); expect(handCueAt('magOut', v3(800, 0, 0), EAR)).toBeNull(); expect(handCue('key').key).toBe('hand:key'); expect(handCue('tool').key).toBe('hand:tool'); });
});

describe('what is bought and what lies about', () => {
  const who = (kind: 'me' | 'bot', x = 0): Fighter => { const f = newFighter({ id: 5, name: 'A', team: 1, look: 'att', kind }, ['qasqyr']); f.player.pos = v3(x, 0, 0); return f; }, buy = (id: string, f = who('me'), back = false): Cue[] => of({ type: 'bought', who: f, id, back }), thing = (id: string | null): Thing => ({ id: 1, w: id ? weapon(id) : null, mag: 0, reserve: 0, p: v3(300, 0, 0), yaw: 0, from: v3(300, 0, 40), by: 5, age: 0 }), loot = (what: 'laid' | 'taken', id: string | null, f: Fighter | null): Cue[] => of({ type: 'loot', what, thing: thing(id), who: f });
  it('is felt in the hands: a gun, a vest and a grenade sound differently, and giving back is quieter', () => {
    const all = ['qasqyr', 'vest', 'smoke'].map((id) => buy(id)); for (const l of all) { expect(l.length).toBeGreaterThan(0); for (const c of l) expect(c.at).toBeUndefined(); } expect(new Set(all.map((l) => keys(l).join())).size).toBe(3); expect(Math.max(...buy('qasqyr', who('me'), true).map((c) => c.gain))).toBeLessThan(Math.max(...all[0]!.map((c) => c.gain))); expect(buy('qasqyr', who('bot', 100)), 'others keep it to themselves').toEqual([]);
  });
  it('clatters where it falls, a gun more than a grenade, once it has come down', () => { const a = loot('laid', 'qasqyr', who('bot')), b = loot('laid', 'smoke', who('bot')); for (const l of [a, b, loot('laid', null, null)]) { expect(l.length).toBeGreaterThan(0); for (const c of l) { expect(c.at!.x).toBe(300); expect(c.delay!).toBeGreaterThan(0.2); } } expect(a.reduce((n, c) => n + c.gain, 0)).toBeGreaterThan(b.reduce((n, c) => n + c.gain, 0)); });
  it('is in the own hands when it is taken, or in those of somebody near by', () => { expect(loot('taken', 'qasqyr', who('me'))[0]!.at).toBeUndefined(); expect(loot('taken', 'qasqyr', who('bot', 200))[0]!.at!.x).toBe(200); expect(loot('taken', 'qasqyr', who('bot', 2500))).toEqual([]); expect(loot('taken', 'qasqyr', null), 'it came over the net').toEqual([]); });
});

describe('the bank', () => {
  it('can make everything that is ever asked for', () => {
    const w = weapon('sunqar'), S = surfaceId('stone'), P = v3(100, 0, 0), events: GameEvent[] = [{ type: 'shot', w, flights: [flight(impact(100))], tracer: true }, { type: 'dry', w }, { type: 'footstep', surface: S, loud: true, left: false }, { type: 'ladderstep' }, { type: 'jump', surface: S }, { type: 'land', speed: 500, surface: S }, { type: 'falldamage', amount: 20 }, { type: 'splash', speed: 200 }, { type: 'hit', id: 1, group: 'head', damage: 9, killed: true, p: P }, { type: 'glass', pane: 0, p: P, dir: v3(1, 0, 0) }, { type: 'cut', p: P, n: P, surface: S, body: false }, { type: 'cut', p: P, n: P, surface: S, body: true }, { type: 'hurt', amount: 10 }, { type: 'died', w: null }, { type: 'spawn' }, { type: 'thud', id: 1, p: P, speed: 3 }, { type: 'rise', id: 1, p: P }, { type: 'zoom', w, level: 1 }, { type: 'siege', stage: 'hunt', ours: null }, { type: 'siege', stage: 'over', ours: true }, { type: 'siege', stage: 'over', ours: false }, { type: 'blaze', blaze: new Blaze(new CollisionWorld([floor()]), v3(0, 0, 0.1), weapon('molotov').grenade!), by: null }, ...['qasqyr', 'vest', 'helmet', 'tools', 'smoke'].flatMap((id) => [false, true].map((back): GameEvent => ({ type: 'bought', who: ME, id, back }))), ...(['laid', 'taken'] as const).flatMap((what) => ['ayu', 'he', null].map((id): GameEvent => ({ type: 'loot', what, who: ME, thing: { id: 1, w: id ? weapon(id) : null, mag: 0, reserve: 0, p: P, yaw: 0, from: P, by: 5, age: 0 } }))), ...(['dropped', 'planted', 'beep', 'blown', 'defused'] as const).map((what): GameEvent => ({ type: 'bomb', what, who: null, p: P, site: 'A' }))];
    const all = [...events.flatMap(of), ...['he', 'flash', 'smoke', 'molotov', 'incendiary'].flatMap((id) => of({ type: 'burst', w: weapon(id), p: P, by: null })), ...[S, surfaceId('dirt')].flatMap((surface) => of({ type: 'bounce', w: weapon('he'), p: P, n: v3(0, 0, 1), surface, speed: 300, wet: false })), ringCue(3), caseCue('shell', P, 90, S), handCue('cloth')].map((c) => c.key).concat(STARTERS(['qasqyr', 'tulki', 'qanjar'])); expect(new Set(all).size).toBeGreaterThan(60);
    for (const k of new Set(all)) { expect(variants(k), k).toBeGreaterThan(0); const a = make(k, 0); for (const w of Array.isArray(a) ? a : [a]) expect(w.length, k).toBeGreaterThan(200); expect(make(k, 0)).toEqual(a); }
  });
});

describe('the room around the listener', () => { it('is found on the map', () => { const m = loadMap('sarai'); expect(roomAt(m, v3(-240, -200, 96))).toBe('hall'); expect(roomAt(m, v3(-1500, 0, 100))).toBe('tunnel'); expect(roomAt(m, v3(-60, -1575, 64))).toBe('court'); }); });

describe('other people', () => {
  const who = (x: number): Fighter => { const f = newFighter({ id: 5, name: 'A', team: 0, look: 'def', kind: 'bot' }, ['qasqyr', 'tulki', 'qanjar']); f.player.pos = v3(x, 0, 0); return f; }, does = (x: number, e: GameEvent): Cue[] => cuesOf({ type: 'person', who: who(x), e }, EAR), step = (loud: boolean): GameEvent => ({ type: 'footstep', left: true, loud, surface: surfaceId('stone') });
  it('are heard from where they stand, and later the farther they are', () => {
    const shot = (x: number): Cue => does(x, { type: 'shot', w: weapon('qasqyr'), flights: [], tracer: false })[0]!; expect(shot(900).key).toBe('shot:qasqyr'); expect(shot(900).at!.x).toBe(900); expect(shot(900).at!.z).toBeGreaterThan(30); expect(shot(1800).delay!).toBeGreaterThan(shot(900).delay! + 0.05); expect(shot(900).near!).toBeGreaterThan(200);
  });
  it('walk loudly near by and are not heard far away or on tiptoe', () => { expect(does(200, step(true))[0]!.at!.x).toBe(200); expect(does(3000, step(true))).toEqual([]); expect(does(500, step(false))).toEqual([]); });
  it('keep to themselves what only they should hear', () => { for (const e of [{ type: 'hurt', amount: 20 }, { type: 'died', w: null }, { type: 'spawn' }, { type: 'hit', id: 1, group: 'head', damage: 9, killed: false, p: v3() }] as GameEvent[]) expect(does(100, e)).toEqual([]); });
  it('fall with a thud', () => { const f = who(300), c = cuesOf({ type: 'kill', who: f, by: null, w: null, head: false, dir: v3(1, 0, 0), aid: null, how: 0 }, EAR); expect(c.length).toBeGreaterThan(0); for (const x of c) expect(x.at!.x).toBe(300); f.kind = 'me'; expect(cuesOf({ type: 'kill', who: f, by: null, w: null, head: false, dir: v3(1, 0, 0), aid: null, how: 0 }, EAR)).toEqual([]); });
  it('work their weapons audibly from near', () => { expect(handCueAt('magOut', v3(120, 0, 50), EAR)!.at!.x).toBe(120); expect(handCueAt('magOut', v3(1500, 0, 50), EAR)).toBeNull(); });
});
