/** A controller with two sticks, whose buttons browsers report in the order that they call "standard". It walks, looks and shoots, and it goes over the pages. */
import { clamp } from '../Physics/vec.ts';
import { SLOT } from '../Weapons/defs.ts';
import type { Way } from '../UI/steer.ts';
import { B } from './buttons.ts';
import type { Controls } from './controls.ts';

export interface PadLike { readonly connected: boolean; readonly mapping: string; readonly axes: readonly number[]; readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[] }
export const KEYS = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'ls', 'rs', 'up', 'down', 'left', 'right'] as const;
export type Key = (typeof KEYS)[number];

/** What a button does as long as it is held. */
const HOLDS: Partial<Record<Key, number>> = { a: B.JUMP, b: B.DUCK, x: B.RELOAD, rb: B.USE, lt: B.ALT, rt: B.FIRE, ls: B.WALK, rs: B.INSPECT, down: B.DROP, right: B.MARK };
/** Sticks never stand quite still; so far from the middle they are taken to. A trigger is down from here on. */
const REST = 0.17, DRAWN = 0.35;
/** Mouse counts per second with the right stick pushed all the way. */
const TURN = 3600;
/** Going over a page: seconds until it goes on by itself, and from then on between two steps. */
const FIRST = 0.38, NEXT = 0.12;

export class Sticks {
  /** There is a controller that can be understood. */ there = false; private held = new Set<Key>(); /** Pressed on a page, and not let go since: the game knows nothing of them. */ private old = new Set<Key>(); private asks: Key[] = []; private left: [number, number] = [0, 0]; private right: [number, number] = [0, 0]; private walks = false; private given = 0; private way: Way | null = null; private wait = 0;

  /** Call once per picture with what the browser reports. Tells which buttons have gone down since the last time. */
  read(all: readonly (PadLike | null)[]): Key[] {
    const p = all.find((x) => x?.connected && x.mapping === 'standard'), was = this.held; this.there = !!p; this.held = new Set(p ? KEYS.filter((_, i) => p.buttons[i] && (p.buttons[i]!.pressed || p.buttons[i]!.value > DRAWN)) : []);
    const stick = (i: number): [number, number] => { const x = p?.axes[i] ?? 0, y = p?.axes[i + 1] ?? 0, l = Math.hypot(x, y), k = l > REST ? clamp((l - REST) / (1 - REST), 0, 1) / l : 0; return [x * k, y * k]; }; this.left = stick(0); this.right = stick(2); return (this.asks = [...this.held].filter((k) => !was.has(k)));
  }
  has(k: Key): boolean { return this.held.has(k); }

  /** Hands everything to the controls of the game. What is at rest leaves a finger on the glass alone. */
  play(c: Controls, dt: number): void {
    const [x, y] = this.left, [tx, ty] = this.right, walks = x !== 0 || y !== 0; if (walks || this.walks) c.stick(x, -y); this.walks = walks; if (tx || ty) { const k = Math.hypot(tx, ty) * TURN * dt; c.look(tx * k, ty * k * 0.7); }
    for (const k of this.old) if (!this.held.has(k)) this.old.delete(k); let now = 0; for (const k of this.held) if (!this.old.has(k)) now |= HOLDS[k] ?? 0; const turned = now ^ this.given; for (let bit = 1; bit <= turned; bit <<= 1) if (turned & bit) c.hold(bit, !!(now & bit)); this.given = now;
    for (const k of this.asks) if (k === 'y') c.next(); else if (k === 'left') c.select(c.lastSlot); else if (k === 'lb') c.select(SLOT.UTILITY); this.asks = [];
  }
  /** The game stops: nothing is held any longer. */
  rest(c: Controls): void { for (let bit = 1; bit <= this.given; bit <<= 1) if (this.given & bit) c.hold(bit, false); if (this.walks) c.stick(0, 0); this.given = 0; this.walks = false; this.old = new Set(this.held); }

  /** On a page: where to go now, with the cross or the left stick. */
  step(dt: number): Way | null {
    this.old = new Set(this.held); const [x, y] = this.left, far = Math.hypot(x, y) > 0.4, way: Way | null = this.has('up') ? 'up' : this.has('down') ? 'down' : this.has('left') ? 'left' : this.has('right') ? 'right' : !far ? null : Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
    if (way !== this.way) { this.way = way; this.wait = FIRST; return way; } if (!way || (this.wait -= dt) > 0) return null; this.wait += NEXT; return way;
  }
}
