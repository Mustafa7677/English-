/** What one learns from holding a gun down: where its rounds go by themselves, and where they went under the own hand. */
import { DEG, wrap180, type V3 } from '../Physics/vec.ts';
import { recoilAt, type WeaponDef } from '../Weapons/defs.ts';

/** Degrees to the right and up from where the first round was aimed. */
export type Dot = [number, number];
/** So far from there a round still counts as held in, degrees: about the breast of somebody fifteen metres away. */
export const HELD_IN = 1.2;

/** Guns that go on firing as long as one holds them, and pull away meanwhile. */
export const learns = (w: WeaponDef): boolean => w.slot <= 2 && w.auto && w.mag >= 10 && w.pellets === 1;
/** Where every round of a magazine goes if the hand does nothing. */
export const sprayOf = (w: WeaponDef): Dot[] => Array.from({ length: w.mag }, (_, i) => { const r = recoilAt(w, i, [0, 0]); return [-r[1] || 0, r[0]]; });
/** The part of the view that has room for all of them and for the ring, degrees. */
export function boxOf(w: WeaponDef): { x: number; y: number; w: number; h: number } { const p = sprayOf(w), edge = 0.7, x0 = Math.min(-HELD_IN, ...p.map((q) => q[0])) - edge, x1 = Math.max(HELD_IN, ...p.map((q) => q[0])) + edge, y1 = Math.max(HELD_IN, ...p.map((q) => q[1])) + edge, y0 = -HELD_IN - edge; return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }

/** The rounds of one burst. */
export class Burst {
  w: WeaponDef | null = null; shots: Dot[] = []; /** Number of the last round in the pattern, from 0 on. */ place = 0; private zero = { yaw: 0, pitch: 0 };
  /** A round leaves the gun as number `place` of the pattern. `view`: where the hand aims at that moment, `dir`: where the round goes. */
  fire(w: WeaponDef, place: number, view: { yaw: number; pitch: number }, dir: V3): void {
    if (w !== this.w || place < 0.5 || !this.shots.length) { this.w = w; this.shots = []; this.zero = { yaw: view.yaw, pitch: view.pitch }; }
    this.place = Math.min(w.mag - 1, Math.round(place)); this.shots.push([-wrap180(Math.atan2(dir.y, dir.x) / DEG - this.zero.yaw), Math.asin(Math.max(-1, Math.min(1, dir.z))) / DEG + this.zero.pitch]);
  }
  /** Share of the rounds that the hand has held in the ring, 0..1. */
  get share(): number { return this.shots.length ? this.shots.filter(([x, y]) => Math.hypot(x, y) <= HELD_IN).length / this.shots.length : 0; }
  clear(): void { this.w = null; this.shots = []; this.place = 0; }
}
