/** A single documented parameter. Every tunable number in the game is stored this way. */
export type Confidence = 'VERIFIED' | 'ESTIMATED' | 'UNKNOWN' | 'DESIGN';

export interface Param<T = number> {
  value: T;
  unit: string;
  source: string;
  ref?: string;
  confidence: string;
  note?: string;
}

type ParamGroup = Record<string, Param<unknown>>;
export type Values<G extends ParamGroup> = { [K in keyof G]: G[K]['value'] };

/** Strips the documentation and returns only the numbers the simulation needs. */
export function values<G extends ParamGroup>(group: G): Values<G> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(group)) out[key] = group[key]!.value;
  return out as Values<G>;
}
