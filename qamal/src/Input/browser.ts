/**
 * Keyboard, mouse and pointer lock of the browser, handed to the controls. While the game is played it owns the keys;
 * otherwise the page works as any page. Where the pointer may not be locked (some embedded pages), the game is still
 * playable: the view follows the pointer and keeps turning at the edge of the window.
 */
import type { Controls } from './controls.ts';
import { actionOf } from './keys.ts';

export interface PageLike extends EventTarget { readonly pointerLockElement: unknown; readonly fullscreenElement: unknown; readonly hidden: boolean; exitPointerLock(): void }
export interface StageLike extends EventTarget { requestPointerLock(options?: { unadjustedMovement?: boolean }): Promise<void> | void }
export interface WindowLike extends EventTarget { readonly innerWidth: number; readonly innerHeight: number }

/** Share of the window at each side where the view keeps turning, and mouse counts per second at the very edge. */
const EDGE = 0.12, TURN = 1500;
/** Wheel travel of one step, in pixels; a notch is about 100. */
const NOTCH = 50;

export class BrowserInput {
  playing = false; /** In full screen the browser also gives away keys such as Ctrl+W. */ keysLocked = false;
  /** The player has left the game: Escape, another window, a hidden page. */ onStop: () => void = () => {};
  /** A key goes down while playing; true when the interface has used it. It is asked about Escape only while a page lies over the game. */ onKey: (code: string) => boolean = () => false; /** A key is let go while playing. */ onUp: (code: string) => void = () => {}; /** Keys that the interface has used and that are held still: it is asked once about each. */ private used = new Set<string>(); /** The key for the table is held or let go. */ onTable: (on: boolean) => void = () => {}; private table = false;
  private win: WindowLike; private doc: PageLike; private stage: StageLike; private c: Controls; private wait: number; private roll = 0; private rolled = 0; private at: { x: number; y: number } | null = null; private asking = false; /** The pointer was just taken: its next movement is not one of the hand. */ private jump = false; /** A page lies over the game, which goes on: the mouse belongs to that page. */ private loose = false; /** The pointer is let go for it, not by the player. */ private letting = false; /** A finger has pointed last. After a tap browsers also report a mouse at its place, which nobody has moved. */ private finger = false;

  constructor(win: WindowLike, doc: PageLike, stage: StageLike, controls: Controls, wait = 1350) {
    this.win = win; this.doc = doc; this.stage = stage; this.c = controls; this.wait = wait; const on = <E extends Event>(t: EventTarget, type: string, f: (e: E) => void): void => t.addEventListener(type, f as (e: Event) => void, { passive: false });
    on<KeyboardEvent>(win, 'keydown', (e) => this.key(e)); on<KeyboardEvent>(win, 'keyup', (e) => this.up(e.code)); on<Event>(win, 'blur', () => this.leave()); on<Event>(doc, 'visibilitychange', () => { if (doc.hidden) this.leave(); });
    for (const t of ['pointerdown', 'pointermove', 'pointerup']) win.addEventListener(t, (e) => { this.finger = (e as PointerEvent).pointerType !== 'mouse'; if (this.finger) this.at = null; }, { capture: true, passive: true });
    // the page over the game has the usual buttons of the mouse; more of them are like keys, and the browser would leave the page with them
    on<MouseEvent>(win, 'mousedown', (e) => { if (!this.playing || this.finger) return; const code = `Mouse${e.button}`; if (this.loose) { if (e.button > 2 && this.onKey(code)) e.preventDefault(); return; } e.preventDefault(); if (this.tabled(code)) this.show(true); else if (!this.onKey(code)) controls.down(code); if (!this.locked && !this.asking) void this.grab(false); }); on<MouseEvent>(win, 'mouseup', (e) => { if (this.playing && (!this.loose || e.button > 2)) e.preventDefault(); this.up(`Mouse${e.button}`); });
    on<MouseEvent>(win, 'mousemove', (e) => { if (!this.playing || this.finger || this.loose) return; this.at = { x: e.clientX, y: e.clientY }; if (this.jump) this.jump = false; else controls.look(e.movementX, e.movementY); }); on<WheelEvent>(win, 'wheel', (e) => this.wheel(e)); on<Event>(win, 'contextmenu', (e) => { if (this.playing) e.preventDefault(); });
    on<Event>(doc, 'pointerlockchange', () => { if (this.locked) { this.jump = true; if (this.playing && this.loose) this.letting = true; /* it was asked for before that page came */ if (!this.playing || this.loose) doc.exitPointerLock(); } else { this.jump = false; if (!this.letting) this.leave(); else { this.letting = false; if (this.playing && !this.loose) void this.grab(false); } } });
  }
  get locked(): boolean { return this.doc.pointerLockElement === this.stage; }

  /** Call from a click. The game runs from now on; tells later whether the pointer could be locked. */
  async start(): Promise<boolean> {
    this.playing = this.asking = true; this.at = null; this.roll = 0; if (await this.grab(true) || (this.wants && (await this.grab(false)))) { this.asking = false; return true; }
    // right after Escape browsers refuse for about a second
    await new Promise((r) => setTimeout(r, this.wait)); const got = this.wants && (await this.grab(false)); this.asking = false; return got;
  }
  /** The mouse is for the game, and for no page over it. */
  private get wants(): boolean { return this.playing && !this.loose; }
  private grab(raw: boolean): Promise<boolean> {
    if (this.locked) return Promise.resolve(true);
    return new Promise((done) => {
      const end = (v: boolean): void => { this.doc.removeEventListener('pointerlockchange', yes); this.doc.removeEventListener('pointerlockerror', no); clearTimeout(t); done(v); }, yes = (): void => { if (this.locked) end(true); }, no = (): void => end(false), t = setTimeout(no, 900);
      this.doc.addEventListener('pointerlockchange', yes); this.doc.addEventListener('pointerlockerror', no); try { const p = this.stage.requestPointerLock(raw ? { unadjustedMovement: true } : undefined); p?.then(yes, no); } catch { no(); } // older browsers answer with events only
    });
  }
  /** A page is laid over the game, or taken away again. The game goes on, and one can still walk with the keys. Tells whether the pointer is as it should be. */
  async free(on: boolean): Promise<boolean> {
    if (!this.playing || on === this.loose) return true; this.loose = on; this.at = null; this.roll = 0; if (on) { for (const b of [0, 1, 2]) this.c.up(`Mouse${b}`); if (this.locked) { this.letting = true; this.doc.exitPointerLock(); } return true; }
    this.asking = true; const got = await this.grab(false); this.asking = false; return got;
  }
  /** The game itself pauses. */
  stop(): void { this.playing = this.loose = this.letting = false; this.used.clear(); this.show(false); this.c.clear(); if (this.locked) this.doc.exitPointerLock(); }
  private leave(): void { if (!this.playing) return; this.stop(); this.onStop(); }

  private tabled(code: string): boolean { return actionOf(this.c.keys, code) === 'table'; }
  private up(code: string): void { this.c.up(code); this.used.delete(code); if (this.playing) this.onUp(code); if (this.tabled(code)) this.show(false); }
  private show(on: boolean): void { if (on !== this.table) this.onTable((this.table = on)); }
  private key(e: KeyboardEvent): void {
    if (!this.playing) return; if (this.tabled(e.code)) this.show(true); if (e.code === 'Escape') { e.preventDefault(); if (!this.loose || !this.onKey(e.code)) this.leave(); return; }
    const all = this.keysLocked && !!this.doc.fullscreenElement; if (!all && (e.ctrlKey || e.metaKey || e.code === 'ControlLeft')) return; // these belong to the browser
    if (e.repeat && this.used.has(e.code)) { e.preventDefault(); return; } const used = this.onKey(e.code); if (used) this.used.add(e.code);
    if (used || this.c.down(e.code) || actionOf(this.c.keys, e.code) || e.key?.length === 1 || e.code === 'Tab') e.preventDefault();
  }
  private wheel(e: WheelEvent): void {
    if (!this.playing || this.loose) return; e.preventDefault(); const t = performance.now(); if (t - this.rolled > 300) this.roll = 0; this.rolled = t; this.roll += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); if (Math.abs(this.roll) >= NOTCH) { this.c.wheel(this.roll); this.roll = 0; }
  }
  /** Keeps turning while a free pointer rests at the edge of the window. */
  frame(dt: number): void {
    if (!this.playing || this.loose || this.locked || !this.at) return; const push = (p: number, size: number): number => { const e = p / size; return e < EDGE ? (e - EDGE) / EDGE : e > 1 - EDGE ? (e - 1 + EDGE) / EDGE : 0; }, x = push(this.at.x, this.win.innerWidth), y = push(this.at.y, this.win.innerHeight);
    if (x || y) this.c.look(x * Math.abs(x) * TURN * dt, y * Math.abs(y) * TURN * 0.5 * dt);
  }
}
