/** The town as a place where bullets and blades land: walls, panes, and whoever stands in the way. */
import { LOB } from '../Config/index.ts';
import { seat } from '../Maps/recess.ts';
import type { MapData } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { dist, forwardVec, ma, norm, scale, v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { fly, type Flight, type HitGroup, type Shootable } from '../Weapons/ballistics.ts';
import { carried, usable, type ArmsState } from '../Weapons/arms.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import { Airborne } from './airborne.ts';
import { HOW, type CutEvent } from './session.ts';

/** Directions in which a swinging blade looks for something, degrees sideways and down. */
const FAN = [[0, 0], [8, 0], [-8, 0], [0, 9], [16, 3], [-16, 3], [24, 5], [-24, 5]] as const;
/** Panes break up to this share of the reach of a blast. */
const SHATTER = 0.65;
export interface Blow<B> { body: B; damage: number; dir: V3; p: V3 }

export class Arena {
  readonly map: MapData; readonly world: CollisionWorld; /** Grenades on their way, and smoke. */ readonly air: Airborne; private pane = new Map<number, number>(); /** A pane breaks. */ onGlass: (pane: number, p: V3, dir: V3) => void = () => {};
  constructor(map: MapData) { this.map = map; map.glass.forEach((g, i) => this.pane.set(g.brush, i)); this.world = new CollisionWorld(map.brushes); this.air = new Airborne(this); this.mend(); }
  /** Every pane is whole again and the air is clear. */
  mend(): void { this.air.clear(); for (const g of this.map.glass) this.map.brushes[g.brush]!.enabled = true; }
  /** Numbers of the broken panes as bits. */
  get broken(): number { return this.map.glass.reduce((b, g, i) => (this.map.brushes[g.brush]!.enabled ? b : b | (1 << i)), 0); }
  /** Breaks a pane by its number. True if it was still whole. */
  break(i: number, p: V3, dir: V3): boolean { const g = this.map.glass[i], b = g && this.map.brushes[g.brush]!; if (!b?.enabled || !g!.breakable) return false; b.enabled = false; this.onGlass(i, p, dir); return true; }
  /** The same by the number of its brush. */
  smash(brush: number, p: V3, dir: V3): boolean { const i = this.pane.get(brush); return i !== undefined && this.break(i, p, dir); }

  /** Sends bullets on their way; panes in between break once `spend` is called with the result. */
  volley(from: V3, dirs: readonly V3[], w: WeaponDef, bodies: readonly Shootable[]): Flight[] { return dirs.map((d) => this.seated(fly(this.world, bodies, from, d, w))); }
  /** Holes in a door are where the door is, though the solid of the wall goes straight across it. */
  private seated(f: Flight): Flight { const { recesses } = this.map; for (const i of f.impacts) if (i.kind === 'wall' || i.kind === 'exit') Object.assign(i, seat(recesses, i, i.kind === 'exit' ? scale(f.dir, -1) : f.dir)); return f; }
  /** Panes break and smoke is torn; everything that hit a body is handed over in order, with what the bullet had to go through (bits of HOW). */
  spend(flights: readonly Flight[], onBody: (id: number, damage: number, group: HitGroup, dir: V3, p: V3, how: number) => void): void {
    for (const f of flights) { const veiled = this.air.clouds.length > 0 && this.air.murk(f.from, f.end) > LOB.blind; this.air.pierce(f.from, f.end); let how = veiled ? HOW.SMOKE : 0; for (const i of f.impacts) { if (i.kind === 'glass') this.smash(i.brush!.id, i.p, f.dir); else if (i.kind === 'wall') how |= HOW.WALL; else if (i.kind === 'body') onBody(i.body!, i.damage, i.group!, f.dir, i.p, how); } }
  }

  /** What a blast does to the town: panes near by break, smoke is blown away. */
  blast(p: V3, radius: number): void {
    this.air.blow(p, radius); const r = radius * SHATTER, from = v3(p.x, p.y, p.z + 4); this.map.glass.forEach((g, i) => { const [a, , c] = g.corners, m = v3((a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2), d = dist(from, m); if (d < r && this.world.visible(from, m)) this.break(i, m, norm(v3(m.x - p.x, m.y - p.y, m.z - p.z))); });
  }

  /** A blade reaches out. The first body in its way is returned; walls and panes answer by themselves, but a blade that is only `shown` breaks nothing. */
  slash<T extends Shootable & { yaw: number }>(eye: V3, yaw: number, pitch: number, w: WeaponDef, stab: boolean, bodies: readonly T[], emit: (e: CutEvent) => void, shown = false): Blow<T> | null {
    const m = w.melee!, reach = stab ? m.stabRange : m.slashRange; let wall: CutEvent | null = null;
    for (const [y, x] of FAN) {
      const dir = forwardVec(pitch + x, yaw + y), end = ma(eye, dir, reach), t = this.world.ray(eye, end, MASK.SHOT); let near = t.fraction, best: { d: T; n: V3 } | null = null;
      for (const d of bodies) { const h = d.hit(eye, end); if (h && h.fraction < near) { near = h.fraction; best = { d, n: h.n }; } }
      const p = ma(eye, dir, reach * near);
      if (best) { const a = (best.d.yaw * Math.PI) / 180, back = Math.cos(a) * dir.x + Math.sin(a) * dir.y > 0.5; emit({ type: 'cut', p, n: best.n, surface: best.d.surface, body: true }); return { body: best.d, damage: stab ? (back ? m.stabBack : m.stab) : back ? m.slashBack : m.slash, dir, p }; }
      if (t.hit && !wall) { wall = { type: 'cut', ...seat(this.map.recesses, { p, n: { ...t.normal }, surface: t.surface }, dir), body: false }; if (t.brush && !shown) this.smash(t.brush.id, p, dir); }
    }
    if (wall) emit(wall); return null;
  }
}

/** Takes a weapon into the hands: the one that is carried with the rounds it has left, or a new one in its slot. Every kind of grenade has a place of its own. */
export function equip(a: ArmsState, id: string): void {
  const w = weapon(id), at = a.items.findIndex((x) => (w.grenade ? x.w === w : x.w.slot === w.slot)), i = at < 0 ? a.items.length : at, old = a.items[i], same = old?.w === w && usable(old); if (same && i === a.active) return;
  if (!same) a.items[i] = carried(w); if (i !== a.active && !a.items[a.active]!.w.grenade) a.previous = a.active; if (a.previous === i) a.previous = Math.max(0, a.items.findIndex((x, j) => j !== i && !x.w.grenade)); a.active = i; a.phase = 'none';
}
/** Takes everything away from somebody and puts the first of these weapons into their hands. */
export function issue(a: ArmsState, ids: readonly string[]): void { a.items = ids.map((id) => carried(weapon(id))); a.active = 0; a.previous = Math.min(1, ids.length - 1); a.phase = 'none'; }
