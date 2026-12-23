/** The shape of arches. */
export type Arch = 'round' | 'pointed' | 'low';
/** How many straight parts an arch of that width is made of. What closes it has the same corners, or light would shine in between. */
export const archParts = (w: number): number => (w > 90 ? 14 : w > 44 ? 10 : 6);
/** Height of an arch above its springing line at normalised offset x in -1..1. */
export function archProfile(kind: Arch | undefined, x: number): number {
  const a = Math.min(1, Math.abs(x));
  if (kind === 'pointed') { const c = 0.55, R = 1 + c; return Math.sqrt(Math.max(0, R * R - (a + c) ** 2)) / Math.sqrt(1 + 2 * c); }
  if (kind === 'low') return 1 - a * a;
  return Math.sqrt(Math.max(0, 1 - a * a));
}
