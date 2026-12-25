/** Where the arrow keys lead on a page. */
export interface Box { left: number; top: number; right: number; bottom: number }
export type Way = 'left' | 'right' | 'up' | 'down';
/** Pixels by which neighbours may overlap, and by which another one has to be nearer than the first. */
const SLACK = 2, LEAD = 0.5;
/** Index of the nearest box on that side, or -1. What stands in line goes before what is nearer but aside. */
export function steer(from: Box, all: readonly Box[], way: Way): number {
  const flat = way === 'left' || way === 'right', on = way === 'right' || way === 'down', [lo, hi, a, b] = flat ? (['left', 'right', 'top', 'bottom'] as const) : (['top', 'bottom', 'left', 'right'] as const); let best = -1, least = Infinity;
  all.forEach((o, i) => {
    const ahead = on ? o[lo] - from[hi] : from[lo] - o[hi]; if (ahead < -SLACK) return;
    const aside = Math.max(0, o[a] - from[b], from[a] - o[b]), d = ahead + aside * 3 + Math.abs(o[a] + o[b] - from[a] - from[b]) * 0.05; if (d < least - LEAD) { least = d; best = i; }
  });
  return best;
}
