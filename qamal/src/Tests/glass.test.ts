/** The size of the window, kept so that nobody has to ask for it in every picture. */
import { describe, expect, it } from 'vitest';
import { Fitted, glass, track } from '../UI/glass.ts';

class Screen extends EventTarget { innerWidth = 825; innerHeight = 319; asked = 0; turn(w: number, h: number): void { this.innerWidth = w; this.innerHeight = h; this.dispatchEvent(new Event('resize')); } }

describe('the size of the window', () => {
  it('is known from the start, and is another one as soon as the window is', () => { const w = new Screen(); track(w); expect(glass).toMatchObject({ w: 825, h: 319 }); w.turn(384, 800); expect(glass).toMatchObject({ w: 384, h: 800 }); });
});
describe('a size that depends on the window only', () => {
  it('is measured once for each size of the window', () => { const w = new Screen(); track(w); let asked = 0; const f = new Fitted(() => (asked++, glass.w / 10)); for (let i = 0; i < 5; i++) expect(f.now).toBe(82.5); expect(asked).toBe(1); w.turn(400, 300); for (let i = 0; i < 5; i++) expect(f.now).toBe(40); expect(asked).toBe(2); });
  it('is asked for again as long as what is measured is not on the page yet', () => { const w = new Screen(); track(w); let there = 0; const f = new Fitted(() => there); expect(f.now).toBe(0); there = 105; expect(f.now).toBe(105); there = 0; expect(f.now, 'hidden for a moment').toBe(105); });
  it('and also when the window has the same size again after another one', () => { const w = new Screen(); track(w); let big = 1; const f = new Fitted(() => big); expect(f.now).toBe(1); w.turn(400, 300); w.turn(825, 319); big = 2; expect(f.now).toBe(2); });
});
