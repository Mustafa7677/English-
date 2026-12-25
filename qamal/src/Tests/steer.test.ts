import { describe, expect, it } from 'vitest';
import { steer, type Box, type Way } from '../UI/steer.ts';

const box = (left: number, top: number, w = 100, h = 40): Box => ({ left, top, right: left + w, bottom: top + h });
/** A bar of tabs, a list at the left, cards beside it, a button below them. */
const PAGE: Record<string, Box> = { home: box(0, 0), modes: box(110, 0), friends: box(220, 0), bomb: box(0, 60), teams: box(0, 110), free: box(0, 160), sarai: box(140, 60, 100, 140), otyrar: box(250, 60, 100, 140), easy: box(140, 220, 60), hard: box(210, 220, 60), start: box(300, 215, 140, 50) };
const names = Object.keys(PAGE), from = (name: string, way: Way): string => names[steer(PAGE[name]!, names.map((n) => PAGE[n]!), way)] ?? 'nowhere';

describe('the arrow keys', () => {
  it('go down and up a list', () => { expect(from('bomb', 'down')).toBe('teams'); expect(from('teams', 'down')).toBe('free'); expect(from('free', 'up')).toBe('teams'); expect(from('bomb', 'up')).toBe('home'); });
  it('go along a row, not to what stands nearer in another one', () => { expect(from('home', 'right')).toBe('modes'); expect(from('friends', 'left')).toBe('modes'); expect(from('easy', 'right')).toBe('hard'); expect(from('hard', 'right')).toBe('start'); expect(from('sarai', 'right')).toBe('otyrar'); });
  it('cross from the list to the cards and from the cards to what stands under them', () => { expect(from('teams', 'right')).toBe('sarai'); expect(from('sarai', 'left')).toBe('teams'); expect(from('sarai', 'down')).toBe('easy'); expect(from('otyrar', 'down')).toBe('start'); expect(from('start', 'up')).toBe('otyrar'); });
  it('lead to the first of two that are as near as each other, whatever fractions of a pixel there are', () => { const wide = { left: 0, top: 0, right: 200.3, bottom: 40 }, two = [{ left: 0, top: 44, right: 99.6, bottom: 80 }, { left: 100.6, top: 44, right: 200.2, bottom: 80 }]; expect(steer(wide, two, 'down')).toBe(0); expect(steer(wide, two.map((b) => ({ ...b, top: -80, bottom: -44 })), 'up')).toBe(0); });
  it('stay where they are at the end of the page', () => { expect(from('home', 'up')).toBe('nowhere'); expect(from('home', 'left')).toBe('nowhere'); expect(from('start', 'down')).toBe('nowhere'); expect(from('start', 'right')).toBe('nowhere'); expect(steer(PAGE.home!, [], 'down')).toBe(-1); });
  it('reach everything from everywhere', () => { for (const a of names) { const seen = new Set([a]), todo = [a]; while (todo.length) for (const w of ['left', 'right', 'up', 'down'] as const) { const b = from(todo[0]!, w); if (b !== 'nowhere' && !seen.has(b)) { seen.add(b); todo.push(b); } if (w === 'down') todo.shift(); } expect([...seen].sort(), a).toEqual([...names].sort()); } });
});
