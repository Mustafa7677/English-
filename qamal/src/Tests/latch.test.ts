import { describe, expect, it } from 'vitest';
import { B } from '../Input/buttons.ts';
import { Controls } from '../Input/controls.ts';
import { Latch } from '../Input/latch.ts';

describe('a button for work that takes seconds', () => {
  it('works for as long as a finger holds it', () => { const l = new Latch(); expect(l.on).toBe(false); l.down(1); expect(l.on).toBe(true); l.up(3); expect(l.on).toBe(false); });
  it('goes on by itself after a short tap, until the next one', () => { const l = new Latch(); l.down(1); l.up(1.15); expect(l.on).toBe(true); l.down(3); expect(l.on, 'the finger may stay on it as well').toBe(true); l.up(3.1); expect(l.on).toBe(false); l.down(5); l.up(5.1); expect(l.on).toBe(true); l.down(6); l.up(8); expect(l.on, 'whoever holds it after a tap lets go in the end').toBe(false); });
  it('stops when something else is done, but not while a finger holds it', () => { const l = new Latch(); l.down(1); l.up(1.1); l.other(); expect(l.on).toBe(false); l.down(2); l.other(); expect(l.on).toBe(true); });
  it('forgets everything when the work is done or the game rests', () => { const l = new Latch(); l.down(1); l.clear(); expect(l.on).toBe(false); l.up(1.1); expect(l.on, 'the finger that still lay there does not begin anew').toBe(false); });
});

describe('the keys of the bomb', () => {
  it('E works at it and G puts it down', () => { const c = new Controls(); expect(c.down('KeyE')).toBe(true); expect(c.take().buttons & B.USE).toBeTruthy(); c.up('KeyE'); expect(c.down('KeyG')).toBe(true); const i = c.take(); expect(i.pressed & B.DROP).toBeTruthy(); expect(i.buttons & B.USE).toBe(0); });
  it('tells when the stick is pushed', () => { const c = new Controls(); expect(c.going).toBe(false); c.stick(0, 0.9); expect(c.going).toBe(true); c.stick(0, 0); expect(c.going).toBe(false); });
});
