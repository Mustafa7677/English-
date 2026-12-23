import { describe, expect, it } from 'vitest';
import { Arena } from '../Game/arena.ts';
import { WEAPONS } from '../Weapons/defs.ts';
import { archParts, archProfile } from '../Maps/arch.ts';
import { MapBuilder, type Opening } from '../Maps/builder.ts';
import '../Maps/kit.ts';
import { SARAI_META } from '../Maps/sarai.ts';
import type { MapData } from '../Maps/types.ts';
import { MASK, surfaceName } from '../Physics/surfaces.ts';
import { dot, sub, v3, type V3 } from '../Physics/vec.ts';
import { faceGeometry, wallsOf } from '../Rendering/meshBuffers.ts';
import { buildBvh, Tracer } from '../../tools/bake/bvh.ts';
import { drawn } from './see.ts';

/** A wall along x with one opening in its middle, seen from the south: its front is at y = 0, its back at y = 12. */
const wall = (o: Partial<Opening> & { w: number; h: number }): { map: MapData; rays: ReturnType<typeof drawn>['rays'] } => {
  const b = new MapBuilder({ ...SARAI_META, id: 'arch' }); b.wall(0, 0, 400, 0, 0, 400, { t: 12, out: 'plaster', in: null, top: false, openings: [{ at: 200, fill: 'tiles', depth: 9, ...o }] }); const map = b.finish(); return { map, rays: drawn(map).rays };
};
const FILLS = ['door', 'gate', 'metaldoor', 'shutter', 'window', 'lattice', 'blind', 'tiles', 'cloth'], rifle = WEAPONS.find((w) => w.id === 'qasqyr')!;

describe('what closes an arch', () => {
  it.each([36, 60, 92, 128, 172].flatMap((w) => (['pointed', 'round', 'low'] as const).flatMap((arch) => ['tiles', 'gate', 'lattice'].map((fill) => [w, arch, fill] as const))))('reaches it all along: %i wide, %s, %s', (w, arch, fill) => {
    const h = w * 1.4 + 40, rise = w * 0.5, { rays } = wall({ w, h, arch, fill, rise }); let lost = 0;
    // looking straight at the wall, a little below and above the edge of the arch
    for (let i = 1; i < 300; i++) { const x = -1 + (2 * i) / 300, edge = h - rise + rise * archProfile(arch, x); for (let z = edge - 1.6; z < edge + 0.4; z += 0.13) if (rays.trace(200 + (x * w) / 2, -40, z, 0, 1, 0, 60) < 0) lost++; }
    expect(lost).toBe(0);
  });
});

describe.each(FILLS.flatMap((fill) => ([undefined, 'pointed'] as const).map((arch) => [fill, arch ?? 'square', arch] as const)))('a %s in a %s opening', (fill, _shape, arch) => {
  const w = fill === 'gate' ? 128 : 54, h = 112, { map, rays } = wall({ w, h, fill, arch }), arena = new Arena(map), x0 = 200 - w / 2, spots: [number, number][] = [];
  for (let x = x0 + 0.37; x < x0 + w; x += 0.91) for (let z = 1.4; z < h; z += 1.23) spots.push([x, z]);
  /** Where the first bullet hole of a shot is, and what is drawn there. */
  const shot = (from: V3, dir: V3): { p: V3; n: V3; surface: string; seen: number; gone: number } => { const i = arena.volley(from, [dir], rifle, [])[0]!.impacts[0]!; rays.trace(from.x, from.y, from.z, dir.x, dir.y, dir.z, 200); return { p: i.p, n: i.n, surface: surfaceName(i.surface), seen: rays.t, gone: dot(sub(i.p, from), dir) }; };
  it('lets no light through, not between its planks either', () => {
    expect(spots.filter(([x, z]) => rays.trace(x, -40, z, 0, 1, 0, 60) < 0).length).toBe(0);
    // nor at a slant from either side
    for (const s of [-1, 1]) { const l = Math.hypot(0.4, 1); expect(spots.filter(([x, z]) => rays.trace(x - s * 16, -40, z, (s * 0.4) / l, 1 / l, 0, 70) < 0).length).toBe(0); }
  });
  it('shows a bullet hole where it is drawn, neither hidden behind it nor in the air before it', () => {
    // glass behind a lattice lies deeper; there is one above every arched door as well
    const deep = fill === 'lattice' || arch && (fill === 'door' || fill === 'gate') ? 4.6 : 3.2;
    for (const slant of [0, 0.45, -0.45]) {
      let hidden = 0, far = 0, n = 0; const l = Math.hypot(slant, 1); for (const [x, z] of spots) { const s = shot(v3(x - slant * 40, -40, z), v3(slant / l, 1 / l, 0)); n++; if (s.gone > s.seen + 0.15) hidden++; if (s.gone < s.seen - deep * l) far++; }
      // a bar here and there may stand out
      expect(hidden / n, `${slant}`).toBeLessThan(fill === 'window' ? 0.32 : 0.1); expect(far / n, `${slant}`).toBeLessThan(0.12);
    }
  });
  it('sounds and splinters like what it is made of, and its side like the wall', () => {
    const mid = shot(v3(200 + w * 0.2, -40, 40), v3(0, 1, 0)); expect(mid.surface).toBe({ door: 'wood', gate: 'wood', metaldoor: 'metal', shutter: 'wood', window: 'glass', lattice: 'wood', blind: 'plaster', tiles: 'tile', cloth: 'fabric' }[fill]!); expect(mid.n.y).toBeCloseTo(-1);
    // along the wall into the recess: the bullet ends in its side
    if (fill !== 'shutter') { const l = Math.hypot(6, 1), side = shot(v3(x0 + w - 6 - 60, -10, 40), v3(6 / l, 1 / l, 0)); expect(side.surface).toBe('plaster'); expect(side.n.x).toBeCloseTo(-1); expect(side.p.x).toBeCloseTo(x0 + w); expect(side.p.y).toBeGreaterThan(0); }
  });
  it('leaves the shot itself as it was', () => { const f = arena.volley(v3(200, -40, 40), [v3(0, 1, 0)], rifle, [])[0]!; expect(arena.world.ray(v3(200, -40, 40), v3(200, 40, 40), MASK.SHOT).end.y).toBeCloseTo(0, 1); expect(f.impacts[0]!.dist).toBeCloseTo(40, 1); });
  it('is a hollow for those who draw the wall', () => { const walls = wallsOf(map); expect(walls.contentsAt(v3(200, 4, 40))).toBe(0); expect(walls.contentsAt(v3(200, 11, 40))).not.toBe(0); expect(walls.contentsAt(v3(x0 - 3, 4, 40))).not.toBe(0); expect(walls.covered(v3(x0 - 8, 4, 40), v3(x0 - 1, 4, 40), 1)).toBe(true); expect(walls.covered(v3(x0 - 8, 4, 40), v3(x0 + 3, 4, 40), 1)).toBe(false); if (arch) expect(walls.contentsAt(v3(x0 + 2, 4, h - 2))).not.toBe(0); });
});

describe('the wall around what closes an opening', () => {
  it.each([36, 54, 92, 128].flatMap((w) => ([undefined, 'pointed', 'round', 'low'] as const).flatMap((arch) => ['tiles', 'door', 'metaldoor', 'cloth'].map((fill) => [w, arch ?? 'square', fill, arch] as const))))('is drawn up to the edge of its recess: %i wide, %s, %s', (w, _shape, fill, arch) => {
    const h = w * 0.9 + 60, rise = arch ? w * 0.5 : 0, { map } = wall({ w, h, fill, arch, rise }), g = faceGeometry(map.faces, () => 0, 1, 0, () => 0, wallsOf(map)), p = g.getAttribute('position'), idx = g.getIndex()!, n = idx.count / 3, v = new Float32Array(n * 9); for (let i = 0; i < idx.count; i++) { const k = idx.getX(i); v[i * 3] = p.getX(k); v[i * 3 + 1] = p.getY(k); v[i * 3 + 2] = p.getZ(k); }
    const B = buildBvh(v, n), rays = new Tracer(B.nodes, B.tris, new Uint8Array(n), new Int32Array(n).fill(-2)), parts = archParts(w); let lost = 0;
    // across the edge, a hair inside and outside of it, from the left, the right and below
    const look = (x: number, z: number, nx: number, nz: number): void => { for (const off of [-0.5, -0.3, -0.1, 0.1, 0.3]) for (const [a, c] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5]] as const) { const qx = x + nx * off, qz = z + nz * off, l = Math.hypot(a, 1, c); if (a * nx + c * nz < 0 || off < 0 && a * nx + c * nz < 0.2) continue; if (rays.trace(qx - a * 40, -40, qz - c * 40, a / l, 1 / l, c / l, 60) < 0) lost++; } };
    for (let z = 2; z < h - rise - 1; z += 3.7) { look(200 - w / 2, z, -1, 0); look(200 + w / 2, z, 1, 0); }
    if (!arch) for (let x = 200 - w / 2 + 1; x < 200 + w / 2; x += 3.7) look(x, h, 0, 1);
    else for (let i = 0; i < parts; i++) { const at = (j: number): [number, number] => { const t = -1 + (2 * j) / parts; return [200 + (t * w) / 2, h - rise + rise * archProfile(arch, t)]; }, [xa, za] = at(i), [xb, zb] = at(i + 1), l = Math.hypot(xb - xa, zb - za); for (const t of [0.1, 0.35, 0.6, 0.9]) look(xa + (xb - xa) * t, za + (zb - za) * t, -(zb - za) / l, (xb - xa) / l); }
    expect(lost).toBe(0);
  });
});

describe('a dark room behind bars', () => {
  it('shows no bullet hole in the dark', () => { const { map, rays } = wall({ w: 40, h: 60, sill: 50, fill: 'grille', extra: ['dark'] }), i = new Arena(map).volley(v3(203, -40, 80), [v3(0, 1, 0)], rifle, [])[0]!.impacts[0]!; rays.trace(203, -40, 80, 0, 1, 0, 60); expect(i.p.y + 40).toBeGreaterThan(rays.t); expect(surfaceName(i.surface)).toBe('metal'); });
});
