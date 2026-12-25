import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULTS, goalOf, LANGUAGES, type Language, type Play } from '../Client/settings.ts';
import { cardsOf, lengthOf, MINUTES } from '../UI/plays.ts';
import { SIGN_NAMES } from '../UI/signs.ts';
import { say, setLanguage, TEXT } from '../UI/text.ts';

const each = (f: (l: Language) => void): void => { for (const l of Object.keys(LANGUAGES) as Language[]) { setLanguage(l); f(l); } setLanguage('kk'); }, all = (): Play[] => [...new Set([...cardsOf(false), ...cardsOf(true)].map((c) => c.play))];

describe('the cards of what can be played', () => {
  it('begin with the bomb, then its two lighter relatives, and end with what is for one alone or for friends only', () => {
    expect(cardsOf(false).map((c) => c.play)).toEqual(['bomb', 'light', 'pairs', 'teams', 'free', 'race', 'snipers', 'practice']); expect(cardsOf(true).map((c) => c.play)).toEqual(['bomb', 'light', 'pairs', 'teams', 'free', 'race', 'snipers', 'together']);
  });
  it('have a sign, a name, a line about it and the rules in full', () => { for (const c of [...cardsOf(false), ...cardsOf(true)]) { expect(SIGN_NAMES).toContain(c.icon); for (const k of [c.play, c.line, c.rule] as const) expect(TEXT[k], `${c.play} ${k}`).toBeDefined(); } expect(new Set(all().map((p) => cardsOf(p === 'together').find((c) => c.play === p)!.line)).size).toBe(all().length); });
  it('say it in few words, because a card on a phone is small', () => {
    each((l) => { for (const c of [...cardsOf(false), ...cardsOf(true)]) { const wide = c.play === 'bomb' || c.play === 'practice' || c.play === 'together'; expect(say(c.play).length, `${l} ${say(c.play)}`).toBeLessThanOrEqual(wide ? 26 : 17); expect(say(c.line).length, `${l} ${say(c.line)}`).toBeLessThanOrEqual(c.play === 'bomb' ? 74 : wide ? 29 : 26); } });
  });
  it('tell how long it takes: what wins, and about how many minutes, in fives', () => {
    each((l) => { for (const p of all()) { const t = lengthOf(p, DEFAULTS); expect(t, `${l} ${p}`).not.toMatch(/[{}]|undefined|NaN/); if (p === 'practice') { expect(t).toBe(say('endless')); continue; } expect(t).toContain(String(goalOf(p, DEFAULTS))); expect(t).toContain(String(MINUTES[p])); expect(MINUTES[p] % 5).toBe(0); expect(t.length, `${l} ${t}`).toBeLessThanOrEqual(p === 'bomb' || p === 'together' ? 40 : 27); } });
    expect(lengthOf('bomb', { length: 'short' })).toContain('6'); expect(lengthOf('bomb', { length: 'short' })).not.toBe(lengthOf('bomb', { length: 'full' }));
  });
  it('have a picture each, small enough for a phone on the road', () => {
    const dir = new URL('../../public/modes/', import.meta.url), there = readdirSync(dir).sort(); expect(there).toEqual(all().map((p) => `${p}.webp`).sort());
    for (const f of there) { const b = readFileSync(new URL(f, dir)); expect(b.subarray(8, 12).toString(), f).toBe('WEBP'); expect(b.length, f).toBeGreaterThan(4000); expect(b.length, f).toBeLessThan(f.startsWith('bomb') ? 45000 : 26000); }
  });
});
