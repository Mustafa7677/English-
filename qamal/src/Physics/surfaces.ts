/** Physical surface classes. They choose footsteps, impact effects and bullet penetration. */
export const SURFACES = [
  'stone', 'concrete', 'sand', 'wood', 'metal', 'grass', 'water', 'glass', 'fabric', 'plaster', 'tile', 'dirt', 'flesh',
] as const;
export type SurfaceName = (typeof SURFACES)[number];
export const surfaceId = (n: SurfaceName): number => SURFACES.indexOf(n);
export const surfaceName = (id: number): SurfaceName => SURFACES[id] ?? 'stone';

/** What a brush is made of from the point of view of queries. */
export const C = {
  SOLID: 1,
  PLAYERCLIP: 2,
  /** Real shape of small or stepped detail: stops bullets and grenades, players use a clip instead. */
  DETAIL: 4,
  GLASS: 8,
  LADDER: 16,
  WATER: 32,
  GRATE: 64,
} as const;

export const MASK = {
  PLAYER: C.SOLID | C.PLAYERCLIP | C.GLASS | C.GRATE,
  SHOT: C.SOLID | C.DETAIL | C.GLASS | C.GRATE,
  GRENADE: C.SOLID | C.DETAIL | C.GLASS | C.GRATE,
  SIGHT: C.SOLID | C.DETAIL,
  STATIC_SHADE: C.SOLID | C.DETAIL,
} as const;
