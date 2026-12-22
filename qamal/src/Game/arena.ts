/** The town as a place where bullets and blades land: walls, panes, and whoever stands in the way. */
import type { MapData } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { forwardVec, ma, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import type { ArmsState } from '../Weapons/arms.ts';
import { fly, type Flight, type HitGroup, type Shootable } from '../Weapons/ballistics.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import type { CutEvent } from './session.ts';

/** Directions in which a swinging blade looks for something, degrees sideways and down. */
const FAN = [[0, 0], [8, 0], [-8, 0], [0, 9], [16, 3], [-16, 3], [24, 5], [-24, 5]] as const;
export interface Blow<B> { body: B; damage: number; dir: V3; p: V3 }

export class Arena {
  readonly map: MapData; readonly world: CollisionWorld; private pane = new Map<number, number>(); /** A pane breaks. */ onGlass: (pane: number, p: V3, dir: V3) => void = () => {};
  constructor(map: MapData) { this.map = map; map.glass.forEach((g, i) => this.pane.set(g.brush, i)); this.mend(); this.world = new CollisionWorld(map.brushes); }
  /** Every pane is whole again. */
  mend(): void { for (const g of this.map.glass) this.map.brushes[g.brush]!.enabled = true; }
  /** Numbers of the broken panes as bits. */
  get broken(): number { return this.map.glass.reduce((b, g, i) => (this.map.brushes[g.brush]!.enabled ? b : b | (1 << i)), 0); }
  /** Breaks a pane by its number. */
  break(i: number, p: V3, dir: V3): void { const g = this.map.glass[i], b = g && this.map.brushes[g.brush]!; if (!b?.enabled || !g!.breakable) return; b.enabled = false; this.onGlass(i, p, dir); }
  private smash(brush: number, p: V3, dir: V3): void { const i = this.pane.get(brush); if (i !== undefined) this.break(i, p, dir); }

  /** Sends bullets on their way; panes in between break once `spend` is called with the result. */
  volley(from: V3, dirs: readonly V3[], w: WeaponDef, bodies: readonly Shootable[]): Flight[] { return dirs.map((d) => fly(this.world, bodies, from, d, w)); }
  /** Panes break; everything that hit a body is handed over in order. */
  spend(flights: readonly Flight[], onBody: (id: number, damage: number, group: HitGroup, dir: V3, p: V3) => void): void { for (const f of flights) for (const i of f.impacts) { if (i.kind === 'glass') this.smash(i.brush!.id, i.p, f.dir); else if (i.kind === 'body') onBody(i.body!, i.damage, i.group!, f.dir, i.p); } }

  /** A blade reaches out. The first body in its way is returned; walls and panes answer by themselves, but a blade that is only `shown` breaks nothing. */
  slash<T extends Shootable & { yaw: number }>(eye: V3, yaw: number, pitch: number, w: WeaponDef, stab: boolean, bodies: readonly T[], emit: (e: CutEvent) => void, shown = false): Blow<T> | null {
    const m = w.melee!, reach = stab ? m.stabRange : m.slashRange; let wall: CutEvent | null = null;
    for (const [y, x] of FAN) {
      const dir = forwardVec(pitch + x, yaw + y), end = ma(eye, dir, reach), t = this.world.ray(eye, end, MASK.SHOT); let near = t.fraction, best: { d: T; n: V3 } | null = null;
      for (const d of bodies) { const h = d.hit(eye, end); if (h && h.fraction < near) { near = h.fraction; best = { d, n: h.n }; } }
      const p = ma(eye, dir, reach * near);
      if (best) { const a = (best.d.yaw * Math.PI) / 180, back = Math.cos(a) * dir.x + Math.sin(a) * dir.y > 0.5; emit({ type: 'cut', p, n: best.n, surface: best.d.surface, body: true }); return { body: best.d, damage: stab ? (back ? m.stabBack : m.stab) : back ? m.slashBack : m.slash, dir, p }; }
      if (t.hit && !wall) { wall = { type: 'cut', p, n: { ...t.normal }, surface: t.surface, body: false }; if (t.brush && !shown) this.smash(t.brush.id, p, dir); }
    }
    if (wall) emit(wall); return null;
  }
}

/** Takes a weapon into the hands: the one that is carried with the rounds it has left, or a new one in its slot. */
export function equip(a: ArmsState, id: string): void {
  const w = weapon(id), at = a.items.findIndex((x) => x.w.slot === w.slot), i = at < 0 ? a.items.length : at, same = a.items[i]?.w.id === id; if (same && i === a.active) return;
  if (!same) a.items[i] = { w, mag: w.mag, reserve: w.reserve }; if (i !== a.active) a.previous = a.active; a.active = i; a.phase = 'none';
}
