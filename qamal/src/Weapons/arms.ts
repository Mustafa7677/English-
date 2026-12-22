/**
 * What the hands are doing: drawing, firing, reloading, aiming, swinging the blade. Advances one tick at a time from
 * the same buttons as the movement, and tells the outside through events. Plain data, so it can be replayed.
 */
import { CAM, DT, SHOOT } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import { B } from '../Input/buttons.ts';
import { damp, DEG, type V3 } from '../Physics/vec.ts';
import { coneOf, coolDown, scatter, type Stance } from './accuracy.ts';
import { recoilAt, type WeaponDef } from './defs.ts';

export interface Carried { w: WeaponDef; mag: number; reserve: number }
export type ArmsPhase = 'none' | 'ready' | 'draw' | 'reload' | 'shellStart' | 'shell' | 'shellEnd' | 'shellBreak';
export interface ArmsState {
  items: Carried[]; active: number; previous: number;
  phase: ArmsPhase; /** Seconds into the phase, and its length. */ t: number; dur: number; /** Rounds of this reload are already counted. */ loaded: boolean;
  /** Seconds until the next shot. */ wait: number; /** Bolt or pump: seconds until it is worked, and seconds of work left. */ cycleIn: number; cycle: number;
  /** Place in the spray pattern. */ spray: number; sinceShot: number; heat: number; shots: number;
  /** Recoil shown by the camera, degrees up and left. */ punch: [number, number];
  zoom: number; zoomBack: number; zoomWait: number;
  /** Seconds since a press of the trigger that has not fired yet. */ click: number; wantReload: boolean;
  swing: { stab: boolean; t: number } | null; swings: number; inspect: number;
}
export type ArmsEvent =
  | { type: 'draw'; w: WeaponDef; dur: number }
  /** One pull of the trigger; every direction is one bullet or pellet. */
  | { type: 'fire'; w: WeaponDef; dirs: V3[]; last: boolean; tracer: boolean }
  | { type: 'dry'; w: WeaponDef }
  | { type: 'cycle'; w: WeaponDef; dur: number }
  | { type: 'reload'; w: WeaponDef; dur: number; empty: boolean }
  | { type: 'shellStart' | 'shell' | 'shellEnd'; w: WeaponDef; dur: number }
  /** Back to rest at once. */ | { type: 'break'; w: WeaponDef }
  | { type: 'swing'; w: WeaponDef; stab: boolean; n: number; dur: number }
  /** The blade reaches as far as it goes. */ | { type: 'strike'; w: WeaponDef; stab: boolean }
  | { type: 'zoom'; w: WeaponDef; level: number }
  | { type: 'inspect'; w: WeaponDef; dur: number };
export interface ArmsContext {
  buttons: number; pressed: number; /** Slot asked for in this tick. */ select: number | null; yaw: number; pitch: number;
  /** Where a bullet goes, without spread or recoil, if somebody knows it better than the view. */ sure?: (() => { yaw: number; pitch: number }) | null;
  stance: Omit<Stance, 'scoped'>; rng: Rng; /** The reserve never runs out. */ infinite: boolean; emit: (e: ArmsEvent) => void;
}

export function newArms(defs: readonly WeaponDef[]): ArmsState {
  return {
    items: defs.map((w) => ({ w, mag: w.mag, reserve: w.reserve })), active: 0, previous: Math.min(1, defs.length - 1), phase: 'none', t: 0, dur: 0, loaded: false,
    wait: 0, cycleIn: 0, cycle: 0, spray: 0, sinceShot: 99, heat: 0, shots: 0, punch: [0, 0], zoom: 0, zoomBack: 0, zoomWait: 0, click: Infinity, wantReload: false, swing: null, swings: 0, inspect: 0,
  };
}
export const inHand = (s: ArmsState): Carried => s.items[s.active]!;
export const speedOf = (s: ArmsState): number => { const w = inHand(s).w; return s.zoom > 0 ? w.speedScoped : w.speed; };
/** Vertical field of view, degrees, of the current scope level. Levels are written as horizontal angles of a 4:3 picture. */
export function zoomFov(s: ArmsState, normal: number): number { const h = s.zoom > 0 ? inHand(s).w.zoom[s.zoom - 1] : undefined; return h === undefined ? normal : (2 * Math.atan(Math.tan((h / 2) * DEG) * 0.75)) / DEG; }

export function stepArms(s: ArmsState, c: ArmsContext): void {
  if (s.phase === 'none') equip(s, s.active, c);
  if (c.select !== null) { const i = s.items.findIndex((x) => x.w.slot === c.select); if (i >= 0 && i !== s.active) { s.previous = s.active; equip(s, i, c); } }
  const g = inHand(s), w = g.w, hit = (b: number): boolean => (c.pressed & b) !== 0;
  s.wait -= DT; s.sinceShot += DT; s.click = hit(B.FIRE) ? 0 : s.click + DT; s.zoomWait -= DT; s.inspect = Math.max(0, s.inspect - DT); s.heat = coolDown(s.heat, w, DT); if (hit(B.RELOAD)) s.wantReload = true;
  settle(s, w); work(s, w, c); s.t += DT; if (s.phase !== 'ready' && s.t >= s.dur - 1e-9) next(s, g, c); count(s, g, c);
  if (s.phase === 'ready') { if (w.melee) blade(s, w, c, hit(B.ALT)); else gun(s, g, c, hit); }
  else if ((s.phase === 'shellStart' || s.phase === 'shell' || s.phase === 'shellEnd') && hit(B.FIRE) && g.mag > 0) { begin(s, 'shellBreak', SHOOT.shellBreak); c.emit({ type: 'break', w }); }
  // the camera follows a part of the recoil; the bullets take all of it
  recoilAt(w, s.spray, R); const k = damp(SHOOT.punchFollow, DT); s.punch[0] += (R[0] * CAM.punchViewShare - s.punch[0]) * k; s.punch[1] += (R[1] * CAM.punchViewShare - s.punch[1]) * k;
}
const R: [number, number] = [0, 0];
const begin = (s: ArmsState, p: ArmsPhase, dur: number): void => { s.phase = p; s.t = 0; s.dur = dur; s.loaded = false; };

function equip(s: ArmsState, i: number, c: ArmsContext): void {
  s.active = i; const w = inHand(s).w; begin(s, 'draw', w.time.draw); s.wait = s.cycleIn = s.cycle = s.spray = s.heat = s.inspect = s.zoomBack = 0; s.swing = null; s.wantReload = false; s.click = Infinity; s.sinceShot = 99; zoom(s, w, 0, c); c.emit({ type: 'draw', w, dur: w.time.draw });
}
function zoom(s: ArmsState, w: WeaponDef, level: number, c: ArmsContext): void { if (s.zoom === level) return; s.zoom = level; c.emit({ type: 'zoom', w, level }); }

/** The spray pattern holds between the shots of a burst and then runs back to its start. */
function settle(s: ArmsState, w: WeaponDef): void {
  const all = w.recoil.recover, gap = w.interval * SHOOT.patternHold, hold = gap < all ? gap : all * 0.3; if (s.spray <= 0 || s.sinceShot <= hold) return;
  const left = all - s.sinceShot; s.spray = left <= 0 ? 0 : s.spray * (left / (left + DT));
}
/** Bolt or pump after a shot. The eye leaves the scope meanwhile. */
function work(s: ArmsState, w: WeaponDef, c: ArmsContext): void {
  if (s.cycleIn > 0 && (s.cycleIn -= DT) <= 0) { s.cycleIn = 0; s.cycle = w.time.cycle!; s.zoomBack = s.zoom; zoom(s, w, 0, c); c.emit({ type: 'cycle', w, dur: s.cycle }); }
  else if (s.cycle > 0 && (s.cycle -= DT) <= 0) { s.cycle = 0; zoom(s, w, s.zoomBack, c); s.zoomBack = 0; }
}
/** A magazine counts from the moment it sits in the weapon. */
function count(s: ArmsState, g: Carried, c: ArmsContext): void {
  if (s.phase !== 'reload' || s.loaded || s.t < s.dur * (g.mag === 0 ? SHOOT.reloadInEmpty : SHOOT.reloadIn)) return; s.loaded = true; fill(g, g.w.mag - g.mag, c.infinite);
}
function fill(g: Carried, want: number, infinite: boolean): void { const n = infinite ? want : Math.min(want, g.reserve); g.mag += n; if (!infinite) g.reserve -= n; }

/** The current phase is over. */
function next(s: ArmsState, g: Carried, c: ArmsContext): void {
  const w = g.w, more = (): boolean => g.mag < w.mag && (c.infinite || g.reserve > 0);
  switch (s.phase) {
    case 'shellStart': begin(s, 'shell', w.time.reload); c.emit({ type: 'shell', w, dur: s.dur }); return;
    case 'shell': fill(g, 1, c.infinite); if (more()) { begin(s, 'shell', w.time.reload); c.emit({ type: 'shell', w, dur: s.dur }); } else { begin(s, 'shellEnd', w.time.shellEnd!); c.emit({ type: 'shellEnd', w, dur: s.dur }); } return;
    case 'shellBreak': s.click = 0; break;
    case 'reload': if (!s.loaded) { s.loaded = true; fill(g, w.mag - g.mag, c.infinite); } break;
    default:
  }
  begin(s, 'ready', 0); s.wait = Math.min(s.wait, 0); s.wantReload = false;
}

function gun(s: ArmsState, g: Carried, c: ArmsContext, hit: (b: number) => boolean): void {
  const w = g.w, busy = s.cycleIn > 0 || s.cycle > 0, spare = c.infinite || g.reserve > 0;
  // ---- reload, asked for or because nothing is left
  const dry = g.mag === 0 && s.sinceShot > Math.max(SHOOT.emptyPause, Math.min(w.interval, 0.45));
  if (g.mag >= w.mag) s.wantReload = false;
  if (!busy && spare && (s.wantReload || dry)) {
    s.wantReload = false; s.inspect = 0; s.zoomBack = 0; s.spray = 0; zoom(s, w, 0, c);
    if (w.anim.reload === 'shells') { begin(s, 'shellStart', w.time.shellStart!); c.emit({ type: 'shellStart', w, dur: s.dur }); } else { const empty = g.mag === 0; begin(s, 'reload', empty ? w.time.reloadEmpty : w.time.reload); c.emit({ type: 'reload', w, dur: s.dur, empty }); }
    return;
  }
  // ---- scope
  if (hit(B.ALT) && w.zoom.length) { if (busy && s.cycle > 0) s.zoomBack = s.zoomBack ? 0 : 1; else if (s.zoomWait <= 0) { s.zoomWait = SHOOT.zoomDelay; s.inspect = 0; zoom(s, w, (s.zoom + 1) % (w.zoom.length + 1), c); } }
  // ---- trigger
  const held = (c.buttons & B.FIRE) !== 0, want = s.click === 0 || (w.auto ? held : s.click <= SHOOT.clickBuffer);
  if (want && g.mag === 0) { if (s.click === 0 && !spare) c.emit({ type: 'dry', w }); return; }
  if (!want || busy || s.wait > 1e-9) { if (hit(B.INSPECT) && !busy && s.wait <= 0 && !s.zoom) { s.inspect = w.time.inspect; c.emit({ type: 'inspect', w, dur: w.time.inspect }); } return; }
  // a weapon at rest starts its clock now, a firing one keeps the exact rate although shots fall on ticks
  s.wait = Math.max(s.wait, s.sinceShot > w.interval + DT * 1.5 ? 0 : -DT) + w.interval; s.click = Infinity; s.inspect = 0; g.mag--; s.shots++;
  const sure = c.sure?.(), cone = coneOf(w, { ...c.stance, scoped: s.zoom > 0 }, s.heat), j = w.recoil.jitter; recoilAt(w, s.spray, R); const up = R[0] + c.rng.range(-j, j), left = R[1] + c.rng.range(-j, j), one = sure ? scatter(sure.yaw, sure.pitch, 0, 0, 0, c.rng) : scatter(c.yaw, c.pitch, up, left, cone, c.rng), dirs = [one];
  // pellets spread around the shot itself
  if (w.pellets > 1) { const p = -Math.asin(Math.max(-1, Math.min(1, one.z))) / DEG, y = Math.atan2(one.y, one.x) / DEG; dirs.length = 0; for (let i = 0; i < w.pellets; i++) dirs.push(scatter(y, p, 0, 0, (w.spread.pellet ?? 0) * (sure ? 0.4 : 1), c.rng)); }
  s.spray += 1; s.sinceShot = 0; s.heat += w.spread.shot; if (w.time.cycle && (g.mag > 0 || w.anim.reload === 'shells')) s.cycleIn = Math.max(DT, w.interval - w.time.cycle);
  c.emit({ type: 'fire', w, dirs, last: g.mag === 0, tracer: w.fx.tracer > 0 && s.shots % w.fx.tracer === 0 });
}

function blade(s: ArmsState, w: WeaponDef, c: ArmsContext, alt: boolean): void {
  const m = w.melee!;
  if (s.swing) { const len = s.swing.stab ? m.stabInterval * SHOOT.stabDelay : m.slashInterval * SHOOT.slashDelay; if ((s.swing.t += DT) >= len) { c.emit({ type: 'strike', w, stab: s.swing.stab }); s.swing = null; } }
  if (s.wait > 1e-9) return; const slash = s.click === 0 || (c.buttons & B.FIRE) !== 0, stab = alt || (!slash && (c.buttons & B.ALT) !== 0);
  if (!slash && !stab) { if ((c.pressed & B.INSPECT) !== 0) { s.inspect = w.time.inspect; c.emit({ type: 'inspect', w, dur: w.time.inspect }); } return; }
  const dur = stab ? m.stabInterval : m.slashInterval; s.wait = dur; s.inspect = 0; s.swing = { stab, t: 0 }; c.emit({ type: 'swing', w, stab, n: stab ? 0 : s.swings++, dur });
}
