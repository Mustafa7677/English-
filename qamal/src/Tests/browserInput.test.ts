import { beforeEach, describe, expect, it } from 'vitest';
import { BrowserInput, type PageLike, type StageLike } from '../Input/browser.ts';
import { B } from '../Input/buttons.ts';
import { Controls } from '../Input/controls.ts';

/** A browser with nothing in it but events. */
class Win extends EventTarget { innerWidth = 1000; innerHeight = 600; }
class Doc extends EventTarget implements PageLike { pointerLockElement: unknown = null; fullscreenElement: unknown = null; hidden = false; exitPointerLock(): void { this.pointerLockElement = null; this.dispatchEvent(new Event('pointerlockchange')); } }
class Stage extends EventTarget implements StageLike { refuse = 0; asked = 0; private d: Doc; constructor(d: Doc) { super(); this.d = d; } requestPointerLock(): Promise<void> { this.asked++; if (this.refuse > 0) { this.refuse--; return Promise.reject(new Error('refused')); } this.d.pointerLockElement = this; this.d.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve(); } }
const send = (t: EventTarget, type: string, more: object = {}): Event => { const e = new Event(type, { cancelable: true }); Object.assign(e, more); t.dispatchEvent(e); return e; };
let win: Win, doc: Doc, stage: Stage, c: Controls, i: BrowserInput, stops: number, keys: string[];
beforeEach(() => { win = new Win(); doc = new Doc(); stage = new Stage(doc); c = new Controls(); i = new BrowserInput(win, doc, stage, c, 0); stops = 0; keys = []; i.onStop = () => { stops++; }; i.onKey = (k) => { keys.push(k); return k === 'KeyB'; }; });

describe('keyboard and mouse of the browser', () => {
  it('leaves the keys to the page until the game is played', () => { expect(send(win, 'keydown', { code: 'KeyW' }).defaultPrevented).toBe(false); expect(c.take().buttons).toBe(0); });
  it('takes the pointer when the game starts and hands keys over', async () => { expect(await i.start()).toBe(true); expect(send(win, 'keydown', { code: 'Space' }).defaultPrevented).toBe(true); send(win, 'mousedown', { button: 0 }); expect(c.take().buttons).toBe(B.JUMP | B.FIRE); send(win, 'keyup', { code: 'Space' }); send(win, 'mouseup', { button: 0 }); expect(c.take().buttons).toBe(0); expect(send(win, 'keydown', { code: 'F5' }).defaultPrevented).toBe(false); });
  it('ignores the first movement after the pointer is taken: browsers report the jump to the locked place', async () => { await i.start(); const y = c.yaw; send(win, 'mousemove', { movementX: -150, movementY: -110 }); expect(c.yaw).toBe(y); expect(c.pitch).toBe(0); });
  it('turns the view with the mouse', async () => { await i.start(); send(win, 'mousemove', { movementX: 0, movementY: 0 }); const y = c.yaw; send(win, 'mousemove', { movementX: 50, movementY: 0 }); expect(c.yaw).toBeLessThan(y); });
  it('stops when the player leaves the pointer with Escape, and lets go of all keys', async () => { await i.start(); send(win, 'keydown', { code: 'KeyW' }); doc.exitPointerLock(); expect(stops).toBe(1); expect(i.playing).toBe(false); expect(c.take().buttons).toBe(0); });
  it('stops when another window takes over or the page is hidden', async () => { await i.start(); send(win, 'blur'); expect(stops).toBe(1); await i.start(); doc.hidden = true; send(doc, 'visibilitychange'); expect(stops).toBe(2); });
  it('does not call it a stop when the game itself lets the pointer go', async () => { await i.start(); i.stop(); expect(stops).toBe(0); expect(doc.pointerLockElement).toBeNull(); });
  it('asks once more when the browser refuses right after Escape', async () => { stage.refuse = 1; expect(await i.start()).toBe(true); expect(stage.asked).toBe(2); });
  it('plays without the lock where the page may not have it: the edge of the window keeps turning, Escape stops', async () => {
    stage.refuse = 9; expect(await i.start()).toBe(false); expect(i.playing).toBe(true); const y = c.yaw; send(win, 'mousemove', { movementX: 40, movementY: 0, clientX: 500, clientY: 300 }); expect(c.yaw).toBeLessThan(y); const z = c.yaw; i.frame(0.1); expect(c.yaw).toBe(z);
    send(win, 'mousemove', { movementX: 0, movementY: 0, clientX: 998, clientY: 300 }); i.frame(0.1); expect(c.yaw).toBeLessThan(z); send(win, 'keydown', { code: 'Escape' }); expect(stops).toBe(1); expect(i.playing).toBe(false);
  });
  it('does not take a finger for a mouse: after a tap browsers report a mouse at its place as well', async () => {
    i.playing = true; const y = c.yaw, touch = { pointerType: 'touch' }; for (const x of [990, 40, 995]) { send(win, 'pointerdown', touch); send(win, 'pointerup', touch); send(win, 'mousemove', { clientX: x, clientY: 300, movementX: 300, movementY: 20 }); send(win, 'mousedown', { button: 0, clientX: x, clientY: 300 }); send(win, 'mouseup', { button: 0 }); for (let n = 0; n < 10; n++) i.frame(0.1); }
    expect(c.yaw, 'nothing turns by itself').toBe(y); expect(c.pitch).toBe(0); expect(c.take(), 'a tap anywhere is no shot').toEqual({ buttons: 0, pressed: 0, select: null }); expect(stage.asked).toBe(0);
    // a mouse that is really moved counts again
    send(win, 'pointermove', { pointerType: 'mouse' }); send(win, 'mousemove', { movementX: 50, movementY: 0, clientX: 500, clientY: 300 }); expect(c.yaw).toBeLessThan(y); send(win, 'mousedown', { button: 0 }); expect(c.take().pressed).toBe(B.FIRE);
  });
  it('asks for the pointer again with the next click when it was refused before', async () => { stage.refuse = 3; expect(await i.start()).toBe(false); expect(i.locked).toBe(false); send(win, 'mousedown', { button: 0 }); await Promise.resolve(); expect(i.locked).toBe(true); expect(i.playing).toBe(true); expect(c.take().pressed).toBe(B.FIRE); });
  it('gives keys of the interface away first', async () => { await i.start(); send(win, 'keydown', { code: 'KeyB' }); expect(keys).toContain('KeyB'); expect(send(win, 'keydown', { code: 'KeyB' }).defaultPrevented).toBe(true); });
  it('crouches with Ctrl only in full screen, because Ctrl+W closes the page', async () => { await i.start(); send(win, 'keydown', { code: 'ControlLeft' }); expect(c.take().buttons).toBe(0); send(win, 'keyup', { code: 'ControlLeft' }); doc.fullscreenElement = stage; i.keysLocked = true; send(win, 'keydown', { code: 'ControlLeft' }); expect(c.take().buttons).toBe(B.DUCK); });
  it('changes the weapon with one turn of the wheel, also with a touchpad that sends many small ones', async () => { await i.start(); c.slots = [1, 2, 3]; c.slot = 1; expect(send(win, 'wheel', { deltaY: 100, deltaMode: 0 }).defaultPrevented).toBe(true); expect(c.take().select).toBe(2); c.slot = 2; for (let n = 0; n < 5; n++) send(win, 'wheel', { deltaY: 4, deltaMode: 0 }); expect(c.take().select).toBeNull(); for (let n = 0; n < 12; n++) send(win, 'wheel', { deltaY: 4, deltaMode: 0 }); expect(c.take().select).toBe(3); });
  it('shows the table as long as Tab is held, and not after the game was left', async () => {
    const seen: boolean[] = []; i.onTable = (on) => seen.push(on); send(win, 'keydown', { code: 'Tab' }); expect(seen).toEqual([]); await i.start(); expect(send(win, 'keydown', { code: 'Tab' }).defaultPrevented).toBe(true); send(win, 'keydown', { code: 'Tab', repeat: true }); send(win, 'keyup', { code: 'Tab' }); expect(seen).toEqual([true, false]); send(win, 'keydown', { code: 'Tab' }); i.stop(); expect(seen).toEqual([true, false, true, false]);
  });
  it('lets the pointer go for a page that lies over the game, which goes on', async () => {
    await i.start(); send(win, 'mousemove', { movementX: 0, movementY: 0 }); send(win, 'keydown', { code: 'KeyW' }); i.free(true); expect(doc.pointerLockElement).toBeNull(); expect(stops, 'the game goes on').toBe(0); expect(i.playing).toBe(true); expect(c.take().buttons, 'whoever walks goes on walking').toBe(B.FWD);
    const y = c.yaw; send(win, 'mousemove', { movementX: 90, movementY: 30, clientX: 998, clientY: 300 }); i.frame(0.1); expect(c.yaw, 'the pointer belongs to the page').toBe(y); const click = send(win, 'mousedown', { button: 0 }); expect(click.defaultPrevented).toBe(false); expect(c.take().pressed).toBe(0); expect(stage.asked, 'a click there does not take it again').toBe(1);
    expect(send(win, 'contextmenu').defaultPrevented).toBe(true); expect(send(win, 'wheel', { deltaY: 300, deltaMode: 0 }).defaultPrevented).toBe(false); expect(c.take().select).toBeNull();
  });
  it('asks the page that lies over the game before Escape ends it', async () => { await i.start(); let open = true; i.onKey = (k) => { keys.push(k); return open && k === 'Escape'; }; i.free(true); send(win, 'keydown', { code: 'Escape' }); expect(keys).toEqual(['Escape']); expect(stops).toBe(0); open = false; send(win, 'keydown', { code: 'Escape' }); expect(stops).toBe(1); expect(i.playing).toBe(false); });
  it('takes the pointer again when that page is closed, and overhears the jump', async () => { await i.start(); send(win, 'mousemove', { movementX: 0, movementY: 0 }); i.free(true); await i.free(false); expect(i.locked).toBe(true); expect(stops).toBe(0); const y = c.yaw; send(win, 'mousemove', { movementX: -150, movementY: 0 }); expect(c.yaw).toBe(y); send(win, 'mousemove', { movementX: 50, movementY: 0 }); expect(c.yaw).toBeLessThan(y); });
  it('forgets that page when the game stops', async () => { await i.start(); i.free(true); i.stop(); await i.start(); expect(i.locked).toBe(true); send(win, 'mousemove', { movementX: 0, movementY: 0 }); const y = c.yaw; send(win, 'mousemove', { movementX: 50, movementY: 0 }); expect(c.yaw).toBeLessThan(y); });
  it('does not open the menu of the right button while playing', async () => { expect(send(win, 'contextmenu').defaultPrevented).toBe(false); await i.start(); expect(send(win, 'contextmenu').defaultPrevented).toBe(true); });
});
