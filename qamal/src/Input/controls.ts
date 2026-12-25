/**
 * What the player wants, gathered between two ticks. Keyboard, mouse and touch all end up here; nothing in this file
 * knows about the browser, so it can be driven by tests as well.
 */
import { CAM } from '../Config/index.ts';
import { clamp } from '../Physics/vec.ts';
import { codeOf, KIND } from '../Weapons/arms.ts';
import { SLOT, weapon } from '../Weapons/defs.ts';
import { B } from './buttons.ts';

/** Keys are named by their place (KeyboardEvent.code), so they work with every keyboard layout. */
export const BINDINGS: Readonly<Record<string, number>> = {
  KeyW: B.FWD, KeyS: B.BACK, KeyA: B.LEFT, KeyD: B.RIGHT, ArrowUp: B.FWD, ArrowDown: B.BACK, ArrowLeft: B.LEFT, ArrowRight: B.RIGHT,
  Space: B.JUMP, ControlLeft: B.DUCK, KeyC: B.DUCK, ShiftLeft: B.WALK, Mouse0: B.FIRE, Mouse2: B.ALT, KeyR: B.RELOAD, KeyE: B.USE, KeyF: B.INSPECT, KeyG: B.DROP, KeyZ: B.MARK, Mouse1: B.MARK,
};
const SLOTS: Readonly<Record<string, number>> = { Digit1: 1, Digit2: 2, Digit3: 3, Numpad1: 1, Numpad2: 2, Numpad3: 3, Digit4: SLOT.UTILITY, Numpad4: SLOT.UTILITY, Digit6: codeOf(weapon('he')), Digit7: codeOf(weapon('flash')), Digit8: codeOf(weapon('smoke')), Digit9: codeOf(weapon('decoy')), Numpad9: codeOf(weapon('decoy')) };
/** Each side has a fire of its own; one key takes whichever there is. */
const FIRES = [codeOf(weapon('molotov')), codeOf(weapon('incendiary'))];
/** Some systems report a jump of the pointer when the window takes it; no hand moves this far between two events. */
const WILD = 1200;

export interface TickInput { buttons: number; pressed: number; select: number | null }

export class Controls {
  yaw = 90; pitch = 0; sensitivity = 2; invertY = false; /** Share of the usual turning speed, below 1 while looking through a scope. */ zoom = 1; /** As long as this is set, movements of the hand go there and do not turn the view. */ turns: ((dx: number, dy: number) => void) | null = null;
  /** What can be taken in hand, what is there now and what was before: slots, and a number of its own for each kind of grenade. Kept up to date by the game. */ slots: readonly number[] = [1, 2, 3]; slot = 1; lastSlot = 2;
  private held = new Set<string>(); private touch = 0; private way = 0; private tapped = 0; private want: number | null = null;

  /** A key or mouse button goes down. True when the game uses it. */
  down(code: string): boolean {
    if (code === 'KeyQ') { if (!this.held.has(code)) this.want = this.lastSlot; this.held.add(code); return true; } const slot = SLOTS[code]; if (slot) { this.want = slot; return true; } if (code === 'Digit0' || code === 'Numpad0') { this.want = FIRES.find((s) => this.slots.includes(s)) ?? null; return true; }
    const b = BINDINGS[code]; if (b === undefined) return false; if (!this.held.has(code)) { if (!(this.buttons & b)) this.tapped |= b; this.held.add(code); } return true;
  }
  up(code: string): void { this.held.delete(code); }
  /** A button on the screen. */
  hold(bit: number, on: boolean): void { if (on) { if (!(this.buttons & bit)) this.tapped |= bit; this.touch |= bit; } else this.touch &= ~bit; }
  /** A stick on the screen: right and forward, -1..1. */
  stick(x: number, y: number): void { const l = Math.hypot(x, y), t = l > 0.25 ? l * 0.38 : 9; this.way = (y > t ? B.FWD : y < -t ? B.BACK : 0) | (x > t ? B.RIGHT : x < -t ? B.LEFT : 0); }
  /** The stick is pushed. */
  get going(): boolean { return this.way !== 0; }
  wheel(delta: number): void { if (!delta || !this.slots.length) return; const i = this.slots.indexOf(this.want ?? this.slot), n = this.slots.length; this.want = this.slots[(i + (delta > 0 ? 1 : -1) + n) % n]!; }
  /** The next gun or the blade; whoever holds a grenade goes back to what was in hand before. */
  next(): void { const now = this.want ?? this.slot, l = this.slots.filter((s) => s < KIND); this.want = now >= KIND ? this.lastSlot : l[(l.indexOf(now) + 1) % l.length] ?? null; }
  select(slot: number): void { this.want = slot; }
  /** Movement of the mouse in counts, or of a finger in points. */
  look(dx: number, dy: number): void {
    if (Math.abs(dx) > WILD || Math.abs(dy) > WILD) return; if (this.turns) { this.turns(dx, dy); return; } const k = this.sensitivity * CAM.mouseYawPerCount * this.zoom; this.yaw -= dx * k; this.yaw -= Math.round(this.yaw / 360) * 360; this.pitch = clamp(this.pitch + dy * k * (this.invertY ? -1 : 1), -CAM.pitchLimit, CAM.pitchLimit);
  }
  /** Lets go of everything, for a pause or when another window takes over. */
  clear(): void { this.held.clear(); this.touch = this.way = this.tapped = 0; this.want = null; }
  get buttons(): number { let b = this.touch | this.way; for (const c of this.held) b |= BINDINGS[c] ?? 0; return b; }
  /** Input of one tick. A tap shorter than a tick still counts. */
  take(): TickInput { const pressed = this.tapped, select = this.want; this.tapped = 0; this.want = null; return { buttons: this.buttons | pressed, pressed, select }; }
}
