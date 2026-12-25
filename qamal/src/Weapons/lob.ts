/** How a grenade flies: from the hand through the air, off walls and floors, until it lies still. Fixed steps and plain data, so every page of a room finds the same way. */
import { DT, LOB } from '../Config/index.ts';
import type { Brush } from '../Physics/brush.ts';
import { C, MASK } from '../Physics/surfaces.ts';
import { copy, forwardVec, set, v3, type V3 } from '../Physics/vec.ts';
import { emptyTrace, type CollisionWorld, type Trace } from '../Physics/world.ts';
import type { GrenadeDef } from './defs.ts';

/** How it leaves the hand. Whole steps of 0.1 HU and 1 HU/s, as they go to the other pages. */
export interface Launch { pos: V3; vel: V3 }
export interface Body { pos: V3; vel: V3; /** Seconds in the air. */ age: number; still: boolean; /** It has been in water. */ wet: boolean }
/** Something is in the way, met at this speed. True: it has given way, as a pane does. */
export type Met = (t: Trace, speed: number) => boolean;

const T = emptyTrace(), TO = v3(), whole = (x: number, n: number): number => Math.round(x * n) / n || 0, floorish = 0.7;

/** `power`: 1 a throw with full strength, 0 one from below. `vel`: how the thrower moves. */
export function launchOf(w: CollisionWorld, eye: V3, yaw: number, pitch: number, power: number, vel: V3): Launch {
  const p = pitch - LOB.lift * (1 - Math.abs(pitch) / 90), f = forwardVec(p, yaw), v = LOB.speed * (LOB.soft + (1 - LOB.soft) * power), low = LOB.below * (1 - power), h = LOB.size + 0.12, at = v3(eye.x, eye.y, eye.z);
  // down first, then ahead, so that it never begins in a wall
  for (const [x, y, z] of [[0, 0, -low], [f.x * LOB.ahead, f.y * LOB.ahead, f.z * LOB.ahead]] as const) if (x || y || z) copy(at, w.sweep(at, set(TO, at.x + x, at.y + y, at.z + z), h, h, h, MASK.GRENADE, T).end);
  return { pos: v3(whole(at.x, 10), whole(at.y, 10), whole(at.z, 10)), vel: v3(whole(f.x * v + vel.x * LOB.carry, 1), whole(f.y * v + vel.y * LOB.carry, 1), whole(f.z * v + vel.z * LOB.carry, 1)) };
}
export const thrown = (l: Launch): Body => ({ pos: { ...l.pos }, vel: { ...l.vel }, age: 0, still: false, wet: false });

export function stepBody(b: Body, w: CollisionWorld, dt: number, met?: Met): void {
  b.age += dt; if (b.still) return; const p = b.pos, v = b.vel, s = LOB.size; v.z -= LOB.gravity * dt; let left = dt;
  for (let i = 0; i < 5 && left > 1e-7; i++) {
    const t = w.sweep(p, set(TO, p.x + v.x * left, p.y + v.y * left, p.z + v.z * left), s, s, s, b.wet ? MASK.GRENADE : MASK.GRENADE | C.WATER, T);
    // something has closed around it: there it stays
    if (t.startSolid) { if (t.contents & C.WATER) { b.wet = true; continue; } if (t.allSolid) { b.still = true; set(v, 0, 0, 0); return; } }
    copy(p, t.end); if (!t.hit) return; left *= 1 - t.fraction; const n = t.normal, into = -(v.x * n.x + v.y * n.y + v.z * n.z), gives = met?.(t, into) ?? false;
    if (t.contents & C.WATER) { b.wet = true; set(v, v.x * LOB.wet, v.y * LOB.wet, v.z * LOB.wet); continue; } if (gives) { set(v, v.x * LOB.pane, v.y * LOB.pane, v.z * LOB.pane); continue; }
    const hop = into * LOB.bounce, soft = hop < LOB.hop, k = soft ? 1 : LOB.slide, up = soft ? 0 : hop; set(v, (v.x + n.x * into) * k + n.x * up, (v.y + n.y * into) * k + n.y * up, (v.z + n.z * into) * k + n.z * up);
    if (soft && n.z > floorish) { const now = Math.hypot(v.x, v.y, v.z), then = now - LOB.roll * dt; if (then < LOB.still) { b.still = true; set(v, 0, 0, 0); return; } set(v, (v.x * then) / now, (v.y * then) / now, (v.z * then) / now); }
  }
}

/** Where a throw will be after some seconds, or before that where it lies still, or where it meets the floor. Panes on the way are taken for broken, but none is. `on` hears where it is after every step, and what it strikes how hard. */
export function foresee(l: Launch, w: CollisionWorld, sec: number, until: boolean | 'rest' | 'time' | 'impact' | 'lure' = 'time', on?: { at(p: V3): void; strikes(p: V3, speed: number): void }): Body {
  const b = thrown(l), n = Math.round(sec / DT), open: Brush[] = [], rest = until === true || until === 'rest' || until === 'lure', floor = until === 'impact'; let down = false;
  for (let i = 0; i < n && !(rest && b.still) && !down; i++) { stepBody(b, w, DT, (t, speed) => { if (!t.brush || !(t.contents & C.GLASS)) { if (floor && t.normal.z > floorish) down = true; else on?.strikes(t.end, speed); return false; } t.brush.enabled = false; open.push(t.brush); return true; }); on?.at(b.pos); }
  for (const o of open) o.enabled = true; return b;
}

/** The way of a throw until it goes off, to be drawn: points along it, and those where it strikes something. */
export interface Way { points: V3[]; hops: V3[]; end: V3; /** Seconds until then. */ sec: number }
/** Slower than this nothing is heard of a strike, HU/s. */
export const LOUD = 60;
/** There is a point for every so many steps. */
const APART = 3;
export function wayOf(l: Launch, w: CollisionWorld, d: GrenadeDef): Way {
  const points = [{ ...l.pos }], hops: V3[] = [], timed = d.trigger === 'time' || d.trigger === 'impact'; let n = 0;
  const b = foresee(l, w, timed ? d.fuse : LOB.patience, d.trigger, { at: (p) => { if (++n % APART === 0) points.push({ ...p }); }, strikes: (p, speed) => { if (speed > LOUD) { hops.push({ ...p }); points.push({ ...p }); } } }); points.push({ ...b.pos }); return { points, hops, end: { ...b.pos }, sec: b.age };
}
