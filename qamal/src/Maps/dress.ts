/**
 * What stands and hangs along the streets of a town drawn as a plan: lamps beside doors, jars and barrels at the foot of
 * walls, weeds, wires from house to house. Drawn by lot, but always the same for a town. Ways and doors stay free.
 */
import { v3 } from '../Physics/vec.ts';
import type { MapBuilder } from './builder.ts';
import { wire } from './kit.ts';
import type { Front, Plan } from './plan.ts';
import { PROPS } from './props.ts';

export interface Dress {
  /** Things at the foot of walls, and how many there are per 1000 HU of wall. */ things: string[]; often: number; /** Plants that grow from the ground, and their number per 1000 HU. */ weeds: string[]; green: number;
  /** Share of doors with a lamp. */ lamps: number; /** Wires per 1000 HU of street. */ wires: number; /** Air conditioners per 1000 HU of wall; none on battlements. */ coolers?: number;
  /** Places that stay clear: x, y, radius. */ clear?: readonly (readonly [number, number, number])[];
}
/** A wire that would hang lower than this above the street, or above something on which one can stand, is left out, HU. */
const OVERHEAD = 112, HEAD = 82;
export function dress(b: MapBuilder, p: Plan, o: Dress): void {
  const r = b.rng, taken: [number, number, number][] = [...(o.clear ?? []).map((c) => [...c] as [number, number, number]), ...b.props.filter((q) => PROPS[q.type]?.size).map((q): [number, number, number] => [q.pos.x, q.pos.y, Math.max(PROPS[q.type]!.size![0], PROPS[q.type]!.size![1]) * 0.6 * q.scale])];
  const free = (x: number, y: number, rad: number): boolean => taken.every(([a, c, q]) => Math.hypot(a - x, c - y) > q + rad), len = (f: Front): number => Math.hypot(f.bx - f.ax, f.by - f.ay), times = (per: number, l: number): number => { const n = (per * l) / 1000; return Math.floor(n) + (r.chance(n % 1) ? 1 : 0); };
  for (const f of p.fronts) {
    const L = len(f), ux = (f.bx - f.ax) / L, uy = (f.by - f.ay) / L, yaw = (Math.atan2(f.n.y, f.n.x) * 180) / Math.PI, at = (s: number, d: number, z: number): [number, number, number] => [f.ax + ux * s + f.n.x * d, f.ay + uy * s + f.n.y * d, z];
    /** Nothing of the front is there, up to a height above the street. */
    const blank = (s: number, w: number, z0: number, z1: number): boolean => s - w > 8 && s + w < L - 8 && f.ops.every((q) => s + w < q.at - q.w / 2 - 6 || s - w > q.at + q.w / 2 + 6 || f.g + (q.sill ?? 0) > z1 + 4 || f.g + (q.sill ?? 0) + q.h < z0 - 10);
    const doors = f.ops.filter((q) => q.bare || q.fill === 'door' || q.fill === 'gate' || q.fill === 'metaldoor').filter((q) => (q.sill ?? 0) + f.g - f.street(q.at) < 30);
    for (const q of doors) for (const side of q.bare ? [-1, 1] : [r.sign()]) { const s = q.at + side * (q.w / 2 + (q.frame === 'portal' ? 34 : 20)), z = f.street(q.at) + Math.min(q.h - 14, 104); if (r.chance(q.bare ? 1 : o.lamps) && blank(s, 6, z - 12, z + 16)) b.prop('lantern', ...at(s, 0.6, z), yaw + 90); }
    for (let i = f.st.cornice === 'merlon' ? 0 : times(o.coolers ?? 0, L); i > 0; i--) { const s = r.range(30, L - 30), z = f.street(s) + r.range(118, 150); if (z + 30 < f.top && blank(s, 24, z - 4, z + 34)) b.prop('ac_unit', ...at(s, 0, z), yaw + 90); }
    for (let i = times(o.often, L); i > 0; i--) {
      const s = r.range(24, L - 24), kind = r.pick(o.things), size = PROPS[kind]!.size!, rad = Math.max(size[0], size[1]) / 2, [x, y] = at(s, size[1] / 2 + 3, 0), z = f.street(s); if (Math.abs(f.street(s - rad) - f.street(s + rad)) > 0.5) continue;
      if (doors.some((q) => Math.abs(q.at - s) < q.w / 2 + rad + 34) || !free(x, y, rad)) continue; taken.push([x, y, rad]); b.prop(kind, x, y, z, yaw + 90 + r.range(-9, 9));
      // seldom alone
      if (size[0] < 40 && r.chance(0.55)) { const [x2, y2] = at(s + (rad * 2 + 3) * r.sign(), size[1] / 2 + 5, 0); if (free(x2, y2, rad * 0.9)) { taken.push([x2, y2, rad]); b.prop(kind, x2, y2, z, r.range(0, 360), { scale: r.range(0.75, 0.95) }); } }
    }
    for (let i = times(o.green, L); i > 0; i--) { const s = r.range(10, L - 10), kind = r.pick(o.weeds); if (doors.some((q) => Math.abs(q.at - s) < q.w / 2 + 14)) continue; b.prop(kind, ...at(s, r.range(4, 12), f.street(s) - 1), r.range(0, 360), { scale: r.range(0.6, 1.15), solid: false }); }
  }
  // wires from house to house
  p.fronts.forEach((f, i) => p.fronts.slice(i + 1).forEach((g) => {
    if (f.n.x !== -g.n.x || f.n.y !== -g.n.y) return; const along = f.n.x === 0, q = along ? (g.ay - f.ay) * f.n.y : (g.ax - f.ax) * f.n.x; if (q < 100 || q > 460) return; const street = (h: Front, at: number): number => h.street(Math.abs(at - (along ? h.ax : h.ay)));
    const a0 = along ? Math.min(f.ax, f.bx) : Math.min(f.ay, f.by), a1 = along ? Math.max(f.ax, f.bx) : Math.max(f.ay, f.by), c0 = along ? Math.min(g.ax, g.bx) : Math.min(g.ay, g.by), c1 = along ? Math.max(g.ax, g.bx) : Math.max(g.ay, g.by), lo = Math.max(a0, c0) + 20, hi = Math.min(a1, c1) - 20; if (hi - lo < 60) return;
    for (let k = times(o.wires, hi - lo); k > 0; k--) { const s = r.range(lo, hi), e = Math.min(hi + 10, Math.max(lo - 10, s + r.range(-70, 70))), z = Math.min(f.top, g.top) - r.range(14, 40), z2 = z + r.range(-14, 14), sag = r.range(10, 24), under = Math.max(street(f, s), street(g, e)); if (Math.min(z, z2, (z + z2) / 2 - sag) > under + OVERHEAD && !b.props.some((o) => { const [w, d, h] = PROPS[o.type]?.size ?? [0, 0, 0], at = along ? o.pos.y : o.pos.x, k = (at - (along ? f.ay : f.ax)) / (along ? g.ay - f.ay : g.ax - f.ax), side = s + (e - s) * k, rad = (Math.max(w, d) / 2) * o.scale + 8; return h > 0 && k > 0 && k < 1 && Math.abs((along ? o.pos.x : o.pos.y) - side) < rad && z + (z2 - z) * k - sag < o.pos.z + h * o.scale + HEAD; })) wire(b, along ? v3(s, f.ay, z) : v3(f.ax, s, z), along ? v3(e, g.ay, z2) : v3(g.ax, e, z2), sag); }
  }));
}
