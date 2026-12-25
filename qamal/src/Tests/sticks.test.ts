import { describe, expect, it } from 'vitest';
import { B } from '../Input/buttons.ts';
import { Controls } from '../Input/controls.ts';
import { KEYS, Sticks, type Key, type PadLike } from '../Input/sticks.ts';
import { SLOT } from '../Weapons/defs.ts';

const pad = (down: Partial<Record<Key, number>> = {}, axes: number[] = [0, 0, 0, 0], mapping = 'standard'): PadLike => ({ connected: true, mapping, axes, buttons: KEYS.map((k) => ({ pressed: (down[k] ?? 0) > 0.9, value: down[k] ?? 0 })) });

describe('a controller', () => {
  it('tells once that a button has gone down', () => { const s = new Sticks(); expect(s.read([null, pad({ a: 1 })])).toEqual(['a']); expect(s.read([null, pad({ a: 1, b: 1 })])).toEqual(['b']); expect(s.read([pad()])).toEqual([]); expect(s.read([pad({ a: 1 })])).toEqual(['a']); expect(s.there).toBe(true); });
  it('is left alone if there is none, or one whose buttons nobody knows', () => { const s = new Sticks(), c = new Controls(); for (const all of [[], [null, null], [pad({ a: 1, rt: 1 }, [1, 1, 1, 1], '')], [{ ...pad({ a: 1 }), connected: false }]]) { expect(s.read(all)).toEqual([]); expect(s.there).toBe(false); s.play(c, 0.1); expect(c.take()).toEqual({ buttons: 0, pressed: 0, select: null }); } });
  it('takes a trigger that is drawn a little for a button that is down', () => { const s = new Sticks(), c = new Controls(); s.read([pad({ rt: 0.1 })]); s.play(c, 0.01); expect(c.take().buttons).toBe(0); s.read([pad({ rt: 0.5 })]); s.play(c, 0.01); expect(c.take()).toMatchObject({ buttons: B.FIRE, pressed: B.FIRE }); s.play(c, 0.01); expect(c.take()).toMatchObject({ buttons: B.FIRE, pressed: 0 }); s.read([pad()]); s.play(c, 0.01); expect(c.take().buttons).toBe(0); });
  it('walks with the left stick', () => { const s = new Sticks(), c = new Controls(), go = (x: number, y: number): number => { s.read([pad({}, [x, y, 0, 0])]); s.play(c, 0.01); return c.take().buttons; }; expect(go(0, -1)).toBe(B.FWD); expect(go(0.8, -0.7)).toBe(B.FWD | B.RIGHT); expect(go(-1, 0)).toBe(B.LEFT); expect(go(0.1, 0.12)).toBe(0); });
  it('does not take the stick on the glass away from a finger while its own one rests', () => { const s = new Sticks(), c = new Controls(); c.stick(0, 1); s.read([pad({}, [0.05, -0.06, 0, 0])]); s.play(c, 0.01); expect(c.take().buttons).toBe(B.FWD); });
  it('looks around with the right one: the further the faster, the same at any rate of the picture', () => {
    const turned = (x: number, y: number, rate: number): Controls => { const s = new Sticks(), c = new Controls(); c.yaw = 0; for (let i = 0; i < rate / 2; i++) { s.read([pad({}, [0, 0, x, y])]); s.play(c, 1 / rate); } return c; };
    const full = turned(1, 0, 60); expect(full.yaw).toBeLessThan(-60); expect(full.yaw).toBeGreaterThan(-180); expect(full.pitch).toBe(0); expect(turned(1, 0, 30).yaw).toBeCloseTo(full.yaw, 6); expect(turned(0.5, 0, 60).yaw / full.yaw).toBeLessThan(0.4); expect(turned(0.1, 0.1, 60).yaw).toBe(0); expect(turned(0, 1, 60).pitch).toBeGreaterThan(20);
  });
  it('has a button for everything that a hand does', () => {
    for (const [k, bit] of [['a', B.JUMP], ['b', B.DUCK], ['x', B.RELOAD], ['rb', B.USE], ['lt', B.ALT], ['rt', B.FIRE], ['ls', B.WALK], ['rs', B.INSPECT], ['down', B.DROP], ['right', B.MARK]] as const) { const s = new Sticks(), c = new Controls(); s.read([pad({ [k]: 1 })]); s.play(c, 0.01); expect(c.take().buttons, k).toBe(bit); }
    const s = new Sticks(), c = new Controls(); c.slots = [1, 2, 3]; c.slot = 1; c.lastSlot = 3; for (const [k, want] of [['y', 2], ['left', 3], ['lb', SLOT.UTILITY]] as const) { s.read([pad({ [k]: 1 })]); s.play(c, 0.01); expect(c.take().select, k).toBe(want); s.play(c, 0.01); expect(c.take().select, `${k} is held`).toBeNull(); s.read([pad()]); }
  });
  it('lets go of everything when the game stops', () => { const s = new Sticks(), c = new Controls(); s.read([pad({ rt: 1 }, [0, -1, 0, 0])]); s.play(c, 0.01); s.rest(c); expect(c.take().buttons & ~B.FIRE & ~B.FWD).toBe(0); expect(c.take().buttons).toBe(0); s.read([pad()]); s.play(c, 0.01); s.read([pad({ rt: 1 }, [0, -1, 0, 0])]); s.play(c, 0.01); expect(c.take().buttons).toBe(B.FIRE | B.FWD); });
  it('does nothing in the game with a button that was pressed on the page before, until it is pressed anew', () => {
    const s = new Sticks(), c = new Controls(), game = (p: PadLike): number => { s.read([p]); s.play(c, 0.01); return c.take().buttons; }; s.read([pad({ a: 1 })]); s.step(0.01); expect(game(pad({ a: 1 }))).toBe(0); expect(game(pad({ a: 1, rt: 1 }))).toBe(B.FIRE); expect(game(pad())).toBe(0); expect(game(pad({ a: 1 }))).toBe(B.JUMP);
    s.rest(c); c.take(); expect(game(pad({ a: 1 })), 'the same after a page that lies over the game').toBe(0);
  });
  it('goes from button to button on a page: at once, then again and again while it is held', () => {
    const s = new Sticks(), way = (p: PadLike, dt: number): string | null => { s.read([p]); return s.step(dt); }, held = pad({ right: 1 }); expect(way(held, 0.02)).toBe('right'); let n = 0; for (let i = 0; i < 15; i++) if (way(held, 0.02)) n++; expect(n).toBe(0); for (let i = 0; i < 50; i++) if (way(held, 0.02)) n++; expect(n).toBeGreaterThan(4); expect(n).toBeLessThan(10);
    expect(way(pad(), 0.02)).toBeNull(); expect(way(held, 0.02)).toBe('right'); expect(way(pad({}, [0, 0.9, 0, 0]), 0.02)).toBe('down'); expect(way(pad({}, [-0.9, 0.3, 0, 0]), 0.02)).toBe('left'); expect(way(pad({}, [0.3, 0.2, 0, 0]), 0.02)).toBeNull();
  });
});
