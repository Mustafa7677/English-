import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AFTER, CUTS, LENGTH, Speaker, wordOf, type Word } from '../Audio/voice.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { Roll } from '../Game/roll.ts';
import type { GameEvent } from '../Game/session.ts';
import { Pilot } from './pilot.ts';

const WORDS = Object.keys(CUTS) as Word[];

describe('the voice that tells what happens in a round', () => {
  it('has a recording in which every saying has a place of its own', () => {
    const all = WORDS.flatMap((w) => CUTS[w]).sort((a, b) => a[0] - b[0]); expect(all.length).toBeGreaterThanOrEqual(WORDS.length); all.forEach(([from, sec], i) => { expect(sec).toBeGreaterThan(0.3); expect(sec).toBeLessThan(2.6); expect(from + sec).toBeLessThan(all[i + 1]?.[0] ?? LENGTH); });
    const file = readFileSync(new URL('../../public/voice/kk.mp3', import.meta.url)); expect(file.length).toBeLessThan(200_000); expect(file[0] === 0xff || file.subarray(0, 3).toString() === 'ID3').toBe(true);
  });
  it('says when a round begins, what becomes of the bomb, and who has won', () => {
    const p = new Pilot({ mode: 'bomb', bots: 9, level: 0, goal: 6 }), { m, s } = p, word = (e: GameEvent): Word | null => wordOf(e, m), bomb = (what: 'planted' | 'defused' | 'beep' | 'taken'): Word | null => word({ type: 'bomb', what, who: null, p: { x: 0, y: 0, z: 0 }, site: 'A' });
    expect(word({ type: 'siege', stage: 'hunt', ours: null })).toBe('go'); expect(word({ type: 'siege', stage: 'ready', ours: null })).toBeNull(); expect(bomb('planted')).toBe('planted'); expect(bomb('defused')).toBe('defused'); expect(bomb('beep')).toBeNull(); expect(bomb('taken')).toBeNull();
    s.winner = ATTACK; expect(word({ type: 'siege', stage: 'over', ours: true })).toBe('att'); s.winner = DEFEND; expect(word({ type: 'siege', stage: 'over', ours: false })).toBe('def'); for (const [who, w] of [['me', 'lastMe'], ['mate', 'lastMate'], ['foe', 'lastFoe']] as const) expect(word({ type: 'last', who })).toBe(w);
  });
  it('lets the signal of the same event go first, and never says two things at once', () => {
    const o = new Speaker(), a = o.ask('defused', 10)!, b = o.ask('def', 10)!; expect(a.at).toBeCloseTo(10 + AFTER.defused, 6); expect(b.at).toBeGreaterThan(a.at + a.sec); expect(b.at).toBeLessThan(a.at + a.sec + 0.4); expect(new Speaker().ask('def', 10)!.at).toBeCloseTo(10 + AFTER.def, 6);
  });
  it('keeps to itself what would come too late', () => { const o = new Speaker(); for (let i = 0; i < 3; i++) o.ask('defused', 5); expect(o.ask('lastFoe', 5)).toBeNull(); expect(o.ask('lastFoe', 30)).not.toBeNull(); });
  it('does not always say the same at the beginning of a round', () => { const o = new Speaker(), n = CUTS.go.length; expect(n).toBeGreaterThan(1); expect(new Set(Array.from({ length: n }, (_, i) => o.ask('go', i * 100, () => (i + 0.5) / n)!.from)).size).toBe(n); });
});

describe('who is left', () => {
  const fall = (p: Pilot, team: number, but: number): void => { const l = p.m.all.filter((f) => f.team === team && f.dead <= 0 && f !== p.m.me); for (const f of l.slice(0, Math.max(0, l.length - but))) f.dead = 99; };
  it('is told once when the player is the only one of their side', () => { const p = new Pilot({ mode: 'bomb', bots: 9, level: 0, goal: 6 }), r = new Roll(); p.go(); expect(r.look(p.m)).toBeNull(); fall(p, p.m.me.team, 1); expect(r.look(p.m)).toBeNull(); fall(p, p.m.me.team, 0); expect(r.look(p.m)).toBe('me'); expect(r.look(p.m)).toBeNull(); });
  it('is told as well when it is a mate, or a rival', () => { const p = new Pilot({ mode: 'bomb', bots: 9, level: 0, goal: 6 }), r = new Roll(); p.go(); r.look(p.m); p.m.me.dead = 99; fall(p, p.m.me.team, 1); expect(r.look(p.m)).toBe('mate'); fall(p, 3 - p.m.me.team, 1); expect(r.look(p.m)).toBe('foe'); fall(p, 3 - p.m.me.team, 0); expect(r.look(p.m)).toBeNull(); });
  it('is no news where one alone has begun, before a round and without the bomb', () => {
    const p = new Pilot({ mode: 'bomb', bots: 1, level: 0, goal: 6 }), r = new Roll(); expect(r.look(p.m)).toBeNull(); p.go(); expect(r.look(p.m)).toBeNull();
    const o = new Pilot({ mode: 'bomb', bots: 9, level: 0, goal: 6 }), q = new Roll(); q.look(o.m); fall(o, o.m.me.team, 0); if (o.s.stage !== 'hunt') expect(q.look(o.m)).toBeNull(); const t = new Pilot({ mode: 'teams', bots: 9, level: 0, goal: 40 }), u = new Roll(); u.look(t.m); fall(t, t.m.me.team, 0); expect(u.look(t.m)).toBeNull();
  });
});
