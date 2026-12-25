/**
 * What the player wants, gathered between two ticks. Keyboard, mouse and touch all end up here; nothing in this file
 * knows about the browser, so it can be driven by tests as well.
 */
import { CAM } from '../Config/index.ts';
import { clamp, DEG, lerp } from '../Physics/vec.ts';
import { codeOf, KIND } from '../Weapons/arms.ts';
import { SLOT, weapon } from '../Weapons/defs.ts';
import { B } from './buttons.ts';
import { USUAL_KEYS, type Action, type Keys } from './keys.ts';

/** What the simulation does as long as a key is held, and what a key takes in hand. All other actions belong to the display. */
const HELD: Partial<Record<Action, number>> = { fwd: B.FWD, back: B.BACK, left: B.LEFT, right: B.RIGHT, jump: B.JUMP, duck: B.DUCK, walk: B.WALK, fire: B.FIRE, aim: B.ALT, reload: B.RELOAD, use: B.USE, inspect: B.INSPECT, drop: B.DROP, mark: B.MARK };
const SLOTS: Partial<Record<Action, number>> = { gun: 1, pistol: 2, blade: 3, nade: SLOT.UTILITY, he: codeOf(weapon('he')), flash: codeOf(weapon('flash')), smoke: codeOf(weapon('smoke')), decoy: codeOf(weapon('decoy')) };
/** Each side has a fire of its own; one key takes whichever there is. */
const FIRES = [codeOf(weapon('molotov')), codeOf(weapon('incendiary'))];
/** Some systems report a jump of the pointer when the window takes it; no hand moves this far between two events. */
const WILD = 1200;

/** Share of the usual turning speed: as much slower as the picture is larger, and behind a scope (`scope` 0..1) what the player likes of that. */
export const paceOf = (fov: number, scope: number, likes: number): number => (Math.tan((fov / 2) * DEG) / Math.tan((CAM.fovVertical / 2) * DEG)) * lerp(1, likes, scope);

const means = (k: Keys): Map<string, Action> => new Map((Object.keys(k) as Action[]).flatMap((a) => k[a].map((c): [string, Action] => [c, a])));

export interface TickInput { buttons: number; pressed: number; select: number | null }

export class Controls {
  yaw = 90; pitch = 0; sensitivity = 2; /** Share of it behind a scope. */ scoped = 1; invertY = false; /** Share of the usual turning speed, below 1 while looking through a scope. */ zoom = 1; /** As long as this is set, movements of the hand go there and do not turn the view. */ turns: ((dx: number, dy: number) => void) | null = null;
  /** What can be taken in hand, what is there now and what was before: slots, and a number of its own for each kind of grenade. Kept up to date by the game. */ slots: readonly number[] = [1, 2, 3]; slot = 1; lastSlot = 2;
  private held = new Set<string>(); private touch = 0; private way = 0; private tapped = 0; private want: number | null = null; private chosen: Keys = USUAL_KEYS; private does = means(USUAL_KEYS);
  /** The keys that the player has chosen. */
  get keys(): Keys { return this.chosen; }
  set keys(k: Keys) { if (k === this.chosen) return; this.clear(); this.chosen = k; this.does = means(k); }

  /** A key or mouse button goes down. True when the game uses it. */
  down(code: string): boolean {
    const a = this.does.get(code); if (!a) return false; if (a === 'last') { if (!this.held.has(code)) this.want = this.lastSlot; this.held.add(code); return true; } const slot = SLOTS[a]; if (slot) { this.want = slot; return true; } if (a === 'burn') { this.want = FIRES.find((s) => this.slots.includes(s)) ?? null; return true; }
    const b = HELD[a]; if (b === undefined) return false; if (!this.held.has(code)) { if (!(this.buttons & b)) this.tapped |= b; this.held.add(code); } return true;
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
  get buttons(): number { let b = this.touch | this.way; for (const c of this.held) b |= HELD[this.does.get(c)!] ?? 0; return b; }
  /** Input of one tick. A tap shorter than a tick still counts. */
  take(): TickInput { const pressed = this.tapped, select = this.want; this.tapped = 0; this.want = null; return { buttons: this.buttons | pressed, pressed, select }; }
}
