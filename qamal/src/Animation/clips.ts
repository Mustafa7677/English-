/**
 * First-person animation clips. Everything is authored as sparse keys and played through smooth curves.
 * Gun keys are offsets from the resting place in view space (forward, left, up, roll, pitch, yaw; HU and degrees).
 * Part keys are offsets in weapon space around the pivot of the part. Hand keys name a place to hold.
 */
import { HOLDS } from '../Models/weapons/holds.ts';

export type V6 = readonly [number, number, number, number, number, number];
/** s: the motion comes to a stop here. */
export interface Key { t: number; v: V6; s?: boolean; show?: boolean }
export interface HandKey { t: number; at: string; v?: V6; pose?: string }
export interface Clip { dur: number; gun: Key[]; parts: Record<string, Key[]>; lh: HandKey[]; rh: HandKey[]; ev: [number, string][] }
export type ReloadKind = 'mag' | 'rock' | 'bullpup' | 'pistol' | 'bolt' | 'shells' | 'belt' | 'none';
/** How a weapon likes to be handled. Lives in the weapon's own config file. */
export interface AnimStyle { reload: ReloadKind; /** Drawing motion. */ draw: 'raise' | 'sling' | 'holster' | 'snap'; /** Handling weight 0.6 light .. 1.5 heavy. */ heft: number; /** Whether an empty reload ends on the slide, side handle, bolt or pump. */ charge: 'slide' | 'handle' | 'bolt' | 'pump' | 'none'; inspect: 'roll' | 'twirl' | 'sights' | 'blade' | 'toss' }

const Z: V6 = [0, 0, 0, 0, 0, 0], k = (t: number, x = 0, y = 0, z = 0, roll = 0, pitch = 0, yaw = 0, s = false): Key => ({ t, v: [x, y, z, roll, pitch, yaw], s }), end = (t: number): Key => ({ t, v: Z, s: true });
const clip = (dur: number, c: Partial<Clip>): Clip => ({ dur, gun: c.gun ?? [k(0)], parts: c.parts ?? {}, lh: c.lh ?? [{ t: 0, at: 'fore' }], rh: c.rh ?? [{ t: 0, at: 'main' }], ev: (c.ev ?? []).sort((a, b) => a[0] - b[0]) });

/** `left`: the other hand comes to the weapon as well. */
export function drawClip(style: AnimStyle, dur: number, left = true): Clip { const c = drawn(style, dur); return left ? c : { ...c, lh: [{ t: 0, at: 'low' }] }; }
function drawn(style: AnimStyle, dur: number): Clip {
  const h = style.heft;
  switch (style.draw) {
    case 'sling': return clip(dur, { gun: [k(0, -5, 7, -13, 26, 34, 34, true), k(0.34, -2.2, 2.6, -5, 16, 14, 13), k(0.66, 0.5, -0.2, 0.55, -3.5 * h, -2.4, -1.4), k(0.84, 0, 0, -0.12, 0.8, 0.6, 0.3), end(1)], lh: [{ t: 0, at: 'low' }, { t: 0.3, at: 'low' }, { t: 0.62, at: 'fore' }], ev: [[0.04, 'cloth'], [0.5, 'grab'], [0.66, 'rattle']] });
    case 'holster': return clip(dur, { gun: [k(0, -4.5, -1.5, -12, -14, 62, -8, true), k(0.38, -1.6, -0.4, -3.2, -8, 14, -2), k(0.64, 0.5, 0.1, 0.5, 2, -3.6, 0.6), k(0.84, 0, 0, -0.08, -0.4, 0.6, 0), end(1)], lh: [{ t: 0, at: 'low' }, { t: 0.36, at: 'low' }, { t: 0.72, at: 'fore' }], ev: [[0.02, 'cloth'], [0.55, 'grab']] });
    case 'snap': return clip(dur, { gun: [k(0, -4, -3, -11, -40, 48, -26, true), k(0.36, -1, -0.8, -2.2, -16, 10, -8), k(0.62, 0.7, 0.2, 0.5, 6, -4, 3), end(1)], lh: [{ t: 0, at: 'low' }, { t: 0.4, at: 'low' }, { t: 0.76, at: 'fore' }], ev: [[0.05, 'cloth'], [0.5, 'grab']] });
    default: return clip(dur, { gun: [k(0, -3.5, 1.5, -12.5, -18, 46, 10, true), k(0.36, -1.4, 0.5, -3.6, -9, 13, 3), k(0.66, 0.4, 0, 0.5 * h, 2.2, -2.8 * h, -0.4), k(0.86, 0, 0, -0.1, -0.4, 0.5, 0), end(1)], lh: [{ t: 0, at: 'low' }, { t: 0.26, at: 'low' }, { t: 0.6, at: 'fore' }], ev: [[0.02, 'cloth'], [0.56, 'grab'], [0.68, 'rattle']] });
  }
}
/** Lowering before a switch is part of the next draw; this one is used when nothing follows (planting, dying). */
export const lowerClip = (dur: number): Clip => clip(dur, { gun: [k(0), k(1, -4, 1.5, -13, -12, 42, 6, true)], ev: [[0, 'cloth']] });

export function reloadClip(id: string, style: AnimStyle, dur: number, empty: boolean): Clip {
  const H = HOLDS[id]!, m = H.magDir ?? [0, 0, -1], tr = H.travel, h = style.heft, away = (d: number, x = 0, y = 0, z = 0, pitch = 0): V6 => [m[0] * d + x, m[1] * d + y, m[2] * d + z, 0, pitch, 0];
  const e = empty && style.charge !== 'none', q = e ? 0.76 : 1, bolt: Key[] = [], ev: [number, string][] = [], cp = style.charge === 'none' ? 'bolt' : style.charge, pumped = cp === 'pump';
  // the last quarter of an empty reload chambers a round
  if (e) { const a = 0.73, p = 0.795, r = 0.835; bolt.push(k(0), k(a, 0, 0, 0, 0, 0, 0, true), k(p, -tr, 0, 0, 0, 0, 0, true), k(r - 0.012, -tr, 0, 0, 0, 0, 0, true), k(r + 0.012, 0, 0, 0, 0, 0, 0, true)); ev.push([p - 0.02, pumped ? 'pumpBack' : 'boltBack'], [r, pumped ? 'pumpForward' : 'boltForward']); }
  const chargeHand: HandKey[] = pumped ? [{ t: 0.72, at: 'fore' }] : e ? [{ t: 0.715, at: 'bolt' }, { t: 0.835, at: 'bolt' }, { t: 0.955, at: 'fore' }] : [];
  if (style.reload === 'pistol') {
    const lock = empty ? [k(0, -tr, 0, 0, 0, 0, 0, true), k(e ? 0.775 : 0.7, -tr, 0, 0, 0, 0, 0, true), k(e ? 0.795 : 0.72, -tr * 1.04), k((e ? 0.835 : 0.74) + 0.012, 0, 0, 0, 0, 0, 0, true)] : [k(0)];
    return clip(dur, {
      gun: [k(0), k(0.09, -0.6, 1.0, 1.7, 14, -12, 6), k(0.18, -0.8, 1.7, 2.7, 27, -18, 10), k(0.3, -0.9, 1.8, 2.9, 30, -19, 12), k(0.46, -0.7, 1.6, 2.6, 25, -17, 10), k(0.545 * q, -0.4, 1.5, 2.6, 24, -20, 9), k(0.585 * q, -0.4, 1.4, 3.5, 25, -23, 9), k(0.66 * q, -0.6, 1.2, 2.3, 17, -11, 7), ...(e ? [k(0.72, 0.2, 0.8, -1.5, -10, -8, 1), k(0.8, -0.6, 0.7, -1.3, -13, -10, 3), k(0.85, 0.6, 0.4, -0.9, -5, -3, 0)] : []), k(0.93, 0.15, 0, -0.1, -1, 0.8, 0), end(1)],
      parts: { mag: [k(0), k(0.12, 0, 0, 0, 0, 0, 0, true), { t: 0.17, v: away(1.5) }, { t: 0.25, v: away(9, -1, 0, -2) }, { t: 0.27, v: away(13, -1, 0, -3), show: false, s: true }, { t: 0.3, v: away(9, -5, 6, -5, 34), show: false, s: true }, { t: 0.36, v: away(8, -4, 4, -3, 26), show: true }, { t: 0.48 * q, v: away(4.4, -0.8, 0.7, 0, 8) }, { t: 0.53 * q, v: away(3.6), s: true }, { t: 0.575 * q, v: Z, s: true }], slide: lock },
      lh: [{ t: 0, at: 'fore' }, { t: 0.06, at: 'fore' }, { t: 0.24, at: 'low' }, { t: 0.3, at: 'mag' }, { t: 0.61 * q, at: 'mag' }, ...(e ? chargeHand : [{ t: 0.86, at: 'fore' }])],
      ev: [[0.12, 'magOut'], [0.36, 'cloth'], [0.565 * q, 'magIn'], ...(empty && !e ? ([[0.74, 'boltForward']] as [number, string][]) : []), ...ev],
    });
  }
  if (style.reload === 'belt') {
    return clip(dur, {
      // down and away while the hand is on the cover, up to show the box
      gun: [k(0), k(0.07, 2, 1.5, -0.3, 9, -8, 7), k(0.16, 3.4, 2.2, -1.1, 16, -11, 10, true), k(0.3, 1.6, 2.3, 1.8, 21, -11, 11), k(0.42, 1.6, 2.2, 1.2, 20, -9, 10), k(0.53, 1.7, 2.2, 1.4, 19, -12, 10), k(0.56, 1.7, 2.2, 2.1, 20, -13, 10), k(0.66, 3.3, 2.2, -1, 13, -10, 9), k(0.75, 3.2, 2.0, -1.5, 12, -8, 9), k(0.775, 3.2, 2.0, -2.1, 12, -6, 9), k(0.86, 3.1, 1.1, -1.6, -16, -8, 1), k(0.9, 2.3, 0.9, -1.6, -18, -8, 2), k(0.945, 0.6, 0.2, -0.3, -4, -1, 0), end(1)],
      parts: {
        cover: [k(0), k(0.115, 0, 0, 0, 0, 0, 0, true), k(0.185, 0, 0, 0, 0, 56), k(0.21, 0, 0, 0, 0, 52, 0, true), k(0.72, 0, 0, 0, 0, 52, 0, true), k(0.77, 0, 0, 0, 0, 0, 0, true)],
        mag: [k(0), k(0.25, 0, 0, 0, 0, 0, 0, true), { t: 0.29, v: [0, 0.6, -2.2, 0, 0, 0] }, { t: 0.36, v: [-3, 5, -13, 12, 10, 0], s: true }, { t: 0.38, v: [-4, 6, -14, 12, 10, 0], show: false, s: true }, { t: 0.42, v: [-4, 6, -13, 12, 10, 0], show: true }, { t: 0.505, v: [-0.4, 1, -3, 3, 2, 0] }, { t: 0.545, v: Z, s: true }],
        belt: [{ t: 0, v: Z, show: !empty }, { t: 0.24, v: Z, show: !empty, s: true }, { t: 0.255, v: [0, 0.4, -1, 0, 0, 0], show: false, s: true }, { t: 0.42, v: [0, 1.4, -2.6, 24, 0, 0], show: false, s: true }, { t: 0.56, v: [0, 1.6, -2.4, 30, 0, 0], show: true, s: true }, { t: 0.655, v: Z, s: true }],
        bolt: [k(0), k(0.855, 0, 0, 0, 0, 0, 0, true), k(0.89, -tr, 0, 0, 0, 0, 0, true), k(0.915, -tr, 0, 0, 0, 0, 0, true), k(0.93, 0, 0, 0, 0, 0, 0, true)],
      },
      lh: [{ t: 0, at: 'fore' }, { t: 0.03, at: 'fore' }, { t: 0.105, at: 'cover' }, { t: 0.165, at: 'cover' }, { t: 0.25, at: 'mag' }, { t: 0.55, at: 'mag' }, { t: 0.595, at: 'belt' }, { t: 0.665, at: 'belt' }, { t: 0.72, at: 'cover' }, { t: 0.78, at: 'cover' }, { t: 0.85, at: 'bolt' }, { t: 0.92, at: 'bolt' }, { t: 0.98, at: 'fore' }],
      ev: [[0.12, 'coverOpen'], [0.255, 'magOut'], [0.42, 'cloth'], [0.545, 'magIn'], [0.6, 'belt'], [0.765, 'coverClose'], [0.88, 'boltBack'], [0.925, 'boltForward']],
    });
  }
  const bull = style.reload === 'bullpup', rock = style.reload === 'rock' ? 15 : 0, sx = bull ? 5.2 : 0, turn = style.reload === 'bolt', home = [0.25, 0.05, -0.18 * h, -1.6, 0.9, 0] as const;
  const boltClose: Key[] = style.charge === 'bolt' && turn ? [] : bolt;
  const c = clip(dur, {
    gun: [k(0), k(0.09, -0.3 + sx * 0.4, 1.1, 1.7, 11, -6, 5), k(0.175, -0.5 + sx, 2.3, 3.7, 27 / Math.sqrt(h), -13, 10), k(0.225, -0.5 + sx, 2.5, 3.3, 31 / Math.sqrt(h), -10, 12), k(0.27, -0.6 + sx, 2.5, 4.1, 33 / Math.sqrt(h), -13, 12), k(0.4, -0.7 + sx, 2.2, 3.6, 25, -12, 10), k(0.535 * q, -0.5 + sx, 2.3, 3.7, 28, -14, 10), k(0.585 * q, -0.4 + sx, 2.3, 4.6, 30, -17 / h, 10), k(0.66 * q, -0.7 + sx * 0.9, 2.1, 3.5, 23, -11, 9), ...(!e ? [k(0.92, ...home)] : turn ? [k(0.73, 5.5, 0.5, -3, -12, -6.5, 8), k(0.8, 5.2, 0.5, -3.2, -14, -7, 9), k(0.875, 5.8, 0.4, -2.8, -11, -5.6, 6), k(0.95, 1.2, 0.1, -0.7, -3, -1.2, 1)] : cp === 'handle' ? [k(0.72, 0.2, 1.7, -0.4, 24, -9, 6), k(0.795, -0.9, 1.6, -0.7, 27, -11, 9), k(0.845, 0.7, 1.2, -0.5, 14, -4, 3), k(0.92, ...home)] : [k(0.72, 0.2, 1.3, -0.2, -20, -10, 0), k(0.795, -0.8, 1.2, -0.1, -25, -12, 3), k(0.845, 0.7, 0.9, -0.4, -12, -4, -1), k(0.92, ...home)]), end(1)],
    parts: { mag: [k(0), k(0.215, 0, 0, 0, 0, 0, 0, true), { t: 0.25, v: [m[0] * 0.7, 0, m[2] * 0.7, 0, -rock, 0] }, { t: 0.31, v: away(4.6, 0.4, 0.8, 0, -rock * 0.8) }, { t: 0.385, v: away(11, -1.5, 6, -3, 10), s: true }, { t: 0.4, v: away(12, -2, 7, -4, 12), show: false, s: true }, { t: 0.42, v: away(12, -2, 7, -4, 12), show: true }, { t: 0.515 * q, v: away(3.2, 0.3, 0.6, 0, -rock * 0.9) }, { t: 0.555 * q, v: [m[0] * 1.1, 0, m[2] * 1.1, 0, -rock, 0] }, { t: 0.588 * q, v: Z, s: true }], ...(boltClose.length ? { [cp]: boltClose } : {}) },
    lh: [{ t: 0, at: 'fore' }, { t: 0.03, at: 'fore' }, { t: 0.185, at: 'mag' }, { t: 0.625 * q, at: 'mag' }, ...(turn ? [{ t: 0.82, at: 'fore' }] : e ? chargeHand : [{ t: 0.86, at: 'fore' }])],
    ev: [[0.225, 'magOut'], [0.41, 'cloth'], [0.585 * q, 'magIn'], ...(boltClose.length ? ev : [])],
  });
  if (e && turn) { c.rh = [{ t: 0, at: 'main' }, { t: 0.655, at: 'main' }, { t: 0.735, at: 'bolt' }, { t: 0.885, at: 'bolt' }, { t: 0.965, at: 'main' }]; c.parts.bolt = boltKeys(0.74, 0.88, tr); c.ev.push([0.75, 'boltUp'], [0.79, 'boltBack'], [0.84, 'boltForward'], [0.87, 'boltDown']); c.ev.sort((a, b) => a[0] - b[0]); }
  return c;
}
/** Turn-pull-push-turn of a bolt between two moments. */
function boltKeys(a: number, b: number, tr: number): Key[] { const d = b - a, up = -58; return [k(0), k(a, 0, 0, 0, 0, 0, 0, true), k(a + d * 0.2, 0, 0, 0, up, 0, 0, true), k(a + d * 0.45, -tr, 0, 0, up, 0, 0, true), k(a + d * 0.52, -tr, 0, 0, up, 0, 0, true), k(a + d * 0.8, 0, 0, 0, up, 0, 0, true), k(b, 0, 0, 0, 0, 0, 0, true)]; }

/** Working the bolt after a shot. The rifle goes forward and down: the hand stays in the lower corner and the target in sight. */
export function boltCycleClip(id: string, dur: number): Clip {
  const tr = HOLDS[id]!.travel;
  return clip(dur, { gun: [k(0), k(0.2, 3, 0.3, -1.6, -6, -3.5, 3), k(0.34, 6, 0.45, -3.2, -12, -6.5, 8), k(0.52, 5.5, 0.5, -3.2, -14, -7, 9), k(0.68, 6, 0.4, -2.8, -11, -5.6, 6), k(0.82, 2, 0.1, -1, -4, -2, 2), end(1)], rh: [{ t: 0, at: 'main' }, { t: 0.12, at: 'main' }, { t: 0.26, at: 'bolt' }, { t: 0.78, at: 'bolt' }, { t: 0.95, at: 'main' }], parts: { bolt: boltKeys(0.27, 0.77, tr) }, ev: [[0.29, 'boltUp'], [0.42, 'boltBack'], [0.45, 'case'], [0.62, 'boltForward'], [0.74, 'boltDown']] });
}
export function pumpClip(id: string, dur: number): Clip {
  const tr = HOLDS[id]!.travel;
  return clip(dur, { gun: [k(0), k(0.3, -0.5, 0.2, 0.3, -3, -3, 1), k(0.46, -0.9, 0.3, 0.2, -5, -2, 2), k(0.68, 0.5, 0, -0.1, 1.5, 0.8, -0.4), end(1)], parts: { pump: [k(0), k(0.2, 0, 0, 0, 0, 0, 0, true), k(0.42, -tr, 0, 0, 0, 0, 0, true), k(0.5, -tr, 0, 0, 0, 0, 0, true), k(0.7, 0, 0, 0, 0, 0, 0, true)], bolt: [k(0), k(0.2, 0, 0, 0, 0, 0, 0, true), k(0.42, -tr * 0.75, 0, 0, 0, 0, 0, true), k(0.5, -tr * 0.75, 0, 0, 0, 0, 0, true), k(0.7, 0, 0, 0, 0, 0, 0, true)] }, ev: [[0.32, 'pumpBack'], [0.4, 'case'], [0.62, 'pumpForward']] });
}
/** Shell loading is split so that it can stop after any shell. */
export const shellTilt: V6 = [-0.6, 2.4, 3.9, 34, -15, 12];
export const shellStart = (dur: number): Clip => clip(dur, { gun: [k(0), { t: 1, v: shellTilt, s: true }], parts: { shell: [{ t: 0, v: Z, show: false }] }, lh: [{ t: 0, at: 'fore' }, { t: 0.2, at: 'fore' }, { t: 1, at: 'low' }], ev: [[0.1, 'cloth']] });
export const shellInsert = (dur: number): Clip => clip(dur, {
  gun: [{ t: 0, v: shellTilt }, { t: 0.5, v: [-0.6, 2.4, 3.8, 34.5, -14.6, 12] }, { t: 0.72, v: [-0.2, 2.4, 4.3, 36, -16.5, 12] }, { t: 1, v: shellTilt, s: true }],
  parts: { shell: [{ t: 0, v: [0.5, 5.5, -9, 40, 60, 0], show: true, s: true }, { t: 0.42, v: [2.6, 0.3, -1.6, 0, 78, 0] }, { t: 0.56, v: [3.2, 0, -0.35, 0, 90, 0], s: true }, { t: 0.72, v: [6.0, 0, 0.25, 0, 90, 0], s: true }, { t: 0.74, v: [6.0, 0, 0.4, 0, 90, 0], show: false }] },
  lh: [{ t: 0, at: 'shell' }, { t: 0.74, at: 'shell' }, { t: 1, at: 'low' }], ev: [[0.68, 'shellIn']],
});
export const shellEnd = (id: string, dur: number, pump: boolean): Clip => { const c = pump ? pumpClip(id, dur) : clip(dur, {}); return { ...c, gun: [{ t: 0, v: shellTilt }, ...(pump ? c.gun.slice(1) : [k(0.7, 0.2, 0, -0.1, 1, 0.6, 0), end(1)])], parts: { ...c.parts, shell: [{ t: 0, v: Z, show: false }] }, lh: [{ t: 0, at: 'low' }, { t: pump ? 0.2 : 0.6, at: 'fore' }] }; };

export function inspectClip(style: AnimStyle, dur: number): Clip {
  switch (style.inspect) {
    case 'twirl': return clip(dur, { gun: [k(0), k(0.1, -1, 1.6, 1.4, -10, -20, 10), k(0.17, -1.2, 2.2, 2.2, -12, -50, 16), k(0.27, -1.2, 2.4, 2.4, -12, -230, 18), k(0.36, -1.2, 2.4, 2.4, -14, -378, 20), k(0.4, -1.2, 2.5, 2.2, -14, -366, 22), k(0.5, -1.4, 3.0, 2.0, -38, -370, 44, true), k(0.62, -1.4, 3.1, 2.1, -44, -372, 47), k(0.76, -1.0, 2.2, 2.2, 52, -372, -26, true), k(0.86, -0.8, 2.0, 2.0, 56, -371, -28), k(0.95, 0.2, 0.1, 0, 2, -360, -0.5), { t: 1, v: [0, 0, 0, 0, -360, 0], s: true }], lh: [{ t: 0, at: 'fore' }, { t: 0.1, at: 'low' }, { t: 0.86, at: 'low' }, { t: 0.97, at: 'fore' }], ev: [[0.02, 'cloth'], [0.2, 'rattle'], [0.38, 'grab'], [0.7, 'cloth'], [0.93, 'grab']] });
    case 'sights': return clip(dur, { gun: [k(0), k(0.12, -1.4, 1.4, 1.2, -4, -10, 6), k(0.24, -3.2, 3.0, 1.9, 14, -7, 24), k(0.38, -3.4, 3.2, 1.9, 18, -6, 27, true), k(0.5, -2.6, 2.4, 2.2, -10, -12, 12), k(0.62, -2.6, 2.2, 1.6, -42, -8, -14), k(0.78, -2.8, 2.3, 1.7, -46, -7, -17, true), k(0.92, 0.3, 0, -0.1, 2, 1, 0), end(1)], ev: [[0.02, 'cloth'], [0.2, 'rattle'], [0.55, 'cloth'], [0.88, 'grab']] });
    case 'blade': return clip(dur, { gun: [k(0), k(0.1, 0, 1.6, 1.0, -30, 10, 6), k(0.2, 0.3, 3.0, 1.8, 40, 30, 34), k(0.3, 0.3, 3.4, 2.0, 200, 40, 40), k(0.42, 0.2, 3.4, 1.7, 340, 36, 52, true), k(0.58, 0, 3.6, 1.9, 352, 28, 62), k(0.7, 0, 3.0, 2.0, 290, 34, 40), k(0.84, 0.3, 1.2, 1.0, 350, 6, 8), { t: 1, v: [0, 0, 0, 360, 0, 0], s: true }], ev: [[0.02, 'cloth'], [0.22, 'knifeSpin'], [0.66, 'cloth']] });
    case 'toss': return clip(dur, { gun: [k(0), k(0.12, 0, 1.6, -0.6, 10, 10, 8), k(0.24, 0, 2.4, 3.6, 120, 60, 20), k(0.36, 0, 2.4, 5.2, 300, 200, 20), k(0.48, 0, 2.4, 2.4, 360, 330, 20), k(0.54, 0, 2.3, 1.2, 360, 366, 20, true), k(0.76, 0, 2.6, 1.8, 360, 372, 46, true), { t: 1, v: [0, 0, 0, 360, 360, 0], s: true }], lh: [{ t: 0, at: 'low' }], ev: [[0.05, 'cloth'], [0.5, 'grab']] });
    default: return clip(dur, { gun: [k(0), k(0.09, -0.8, 1.2, 0.9, -10, -7, 6), k(0.2, -1.9, 3.6, 1.6, -42, -9, 38), k(0.36, -2.1, 3.9, 1.7, -50, -8, 43, true), k(0.46, -1.9, 2.8, 2.6, -14, -18, 16), k(0.57, -1.9, 1.4, 2.6, 48, -14, -30), k(0.75, -2.1, 1.3, 2.7, 55, -13, -34, true), k(0.87, -0.8, 0.6, 1.2, 14, -7, -6), k(0.94, 0.3, 0, -0.12, -1.5, 1, 0), end(1)], lh: [{ t: 0, at: 'fore' }, { t: 0.42, at: 'fore' }, { t: 0.55, at: 'low' }, { t: 0.76, at: 'low' }, { t: 0.92, at: 'fore' }], ev: [[0.02, 'cloth'], [0.17, 'rattle'], [0.5, 'cloth'], [0.9, 'grab']] });
  }
}

// ---- throwables
export const pinClip = (dur: number, bottle: boolean): Clip => clip(dur, {
  gun: [k(0), k(0.3, -0.6, 1.8, 1.2, -6, 4, 14), k(0.62, -0.9, 2.0, 1.4, -10, 2, 16), k(0.75, -1.2, 1.2, 1.2, -4, -4, 10), { t: 1, v: [-2.4, -0.6, 1.9, 8, -16, -4], s: true }],
  parts: bottle ? { flame: [{ t: 0, v: Z, show: false }, { t: 0.55, v: Z, show: false }, { t: 0.56, v: Z, show: true }] } : { ring: [k(0), k(0.55, 0, 0, 0, 0, 0, 0, true), k(0.68, -1.6, 4.0, 1.4, 20, 0, 40), { t: 0.8, v: [-4, 9, -4, 60, 0, 60], show: false }] },
  lh: [{ t: 0, at: 'low' }, { t: 0.12, at: 'low' }, { t: 0.42, at: 'fore' }, { t: bottle ? 0.68 : 0.74, at: 'fore' }, { t: 0.98, at: 'low' }], ev: bottle ? [[0.1, 'cloth'], [0.5, 'lighter']] : [[0.1, 'cloth'], [0.58, 'pin']],
});
/** Waiting with the arm drawn back. */
export const heldClip = (bottle: boolean): Clip => clip(1, { gun: [{ t: 0, v: [-2.4, -0.6, 1.9, 8, -16, -4] }, { t: 0.5, v: [-2.5, -0.6, 2.05, 8, -16.6, -4] }, { t: 1, v: [-2.4, -0.6, 1.9, 8, -16, -4] }], parts: bottle ? { flame: [{ t: 0, v: Z, show: true }] } : { ring: [{ t: 0, v: Z, show: false }] }, lh: [{ t: 0, at: 'low' }] });
export const throwClip = (dur: number, under: boolean): Clip => clip(dur, {
  gun: under ? [{ t: 0, v: [-2.4, -0.6, 1.9, 8, -16, -4] }, k(0.16, -4.5, -0.8, -4.5, 6, 34, -4), k(0.34, 1.5, 0.6, -3.6, 0, -8, 2), k(0.46, 6, 1.6, 0.4, -6, -46, 6), k(0.7, 3, 1.5, -6, -6, -10, 8), k(1, -3, 2, -14, 0, 20, 8, true)] : [{ t: 0, v: [-2.4, -0.6, 1.9, 8, -16, -4] }, k(0.15, -5.2, -2.2, 4.4, 20, -48, -14), k(0.27, 1.5, -0.4, 6.0, 8, -20, -4), k(0.38, 7.5, 2.4, 2.4, -16, 34, 14), k(0.6, 5, 5, -7, -30, 60, 30), k(1, -3, 4, -15, -20, 60, 20, true)],
  parts: { body: [{ t: 0, v: Z }, { t: under ? 0.4 : 0.34, v: Z, show: false }], ring: [{ t: 0, v: Z, show: false }], spoon: [{ t: 0, v: Z }, { t: under ? 0.4 : 0.34, v: Z, show: false }], rag: [{ t: 0, v: Z }, { t: under ? 0.4 : 0.34, v: Z, show: false }], flame: [{ t: 0, v: Z, show: true }, { t: under ? 0.4 : 0.34, v: Z, show: false }] },
  lh: [{ t: 0, at: 'low' }], rh: [{ t: 0, at: 'main' }, { t: under ? 0.4 : 0.34, at: 'main' }, { t: under ? 0.52 : 0.46, at: 'main', pose: 'open' }], ev: [[0.1, 'swing'], [under ? 0.4 : 0.34, 'throw']],
});
// ---- blade
export const slashClip = (dur: number, n: number): Clip => clip(dur, { gun: n % 2 ? [k(0), k(0.12, -1, 5.2, 2.6, 46, -6, 46), k(0.26, 5.5, 2.0, 1.4, 70, 10, 10), k(0.4, 4.0, -4.6, -1.2, 74, 24, -44), k(0.6, 0.5, -3.4, -2.4, 40, 14, -22), end(1)] : [k(0), k(0.12, -1.6, -3.0, 3.2, -30, -20, -34), k(0.26, 5.5, 0.6, 1.6, -62, 10, 6), k(0.4, 4.2, 5.6, -0.6, -78, 26, 52), k(0.62, 0.8, 3.0, -2.2, -34, 14, 24), end(1)], lh: [{ t: 0, at: 'low' }], ev: [[0.1, 'swing']] });
export const stabClip = (dur: number): Clip => clip(dur, { gun: [k(0), k(0.2, -4.5, -0.6, 3.6, 30, 36, 6), k(0.32, -4.8, -0.4, 4.2, 34, 40, 6), k(0.42, 8.5, 3.0, 2.4, 20, 30, 12), k(0.55, 7.2, 3.0, 1.0, 16, 34, 12), k(0.8, 0.6, 0.4, -1.4, 4, 8, 2), end(1)], lh: [{ t: 0, at: 'low' }], ev: [[0.3, 'swing']] });
// ---- objective
export const plantClip = (dur: number): Clip => { const taps: HandKey[] = [{ t: 0, at: 'main' }, { t: 0.12, at: 'keys', pose: 'point' }], ev: [number, string][] = [[0.02, 'cloth']]; for (let i = 0; i < 7; i++) { const t = 0.17 + i * 0.1; taps.push({ t, at: 'keys', v: [0, (i % 4) * 0.42 - 0.6, 0.5, 0, 0, 0], pose: 'point' }, { t: t + 0.035, at: 'keys', v: [0.35, (i % 4) * 0.42 - 0.6, -0.15, 0, 0, 0], pose: 'point' }); ev.push([t + 0.035, 'key']); } taps.push({ t: 0.9, at: 'main' }); return clip(dur, { gun: [k(0), k(0.1, 0.5, 0, 1.6, 0, -8, 0), k(0.88, 0.5, 0, 1.5, 0, -8, 0, true), k(1, 3, 0, -8, 0, 30, 0, true)], rh: taps, ev }); };
export const defuseClip = (dur: number): Clip => clip(dur, { gun: [k(0), k(0.08, 3, 2.6, -1.6, 10, 22, 14, true), ...Array.from({ length: 10 }, (_, i) => k(0.14 + i * 0.08, 3 + (i % 2) * 0.5, 2.6, -1.8 + (i % 3) * 0.12, i % 2 ? -24 : 26, 23, 14 + (i % 3), true)), end(1)], lh: [{ t: 0, at: 'low' }, { t: 0.1, at: 'steady' }, { t: 0.92, at: 'steady' }, { t: 1, at: 'low' }], ev: [[0.02, 'cloth'], [0.2, 'tool'], [0.36, 'tool'], [0.52, 'tool'], [0.68, 'tool'], [0.84, 'tool']] });
/** Stands with the weapon lowered before the body and breathes. `n`: one of two ways to do so. */
export function guardClip(way: 'long' | 'short' | 'blade', left: boolean, n: number): Clip {
  const v = way === 'long' ? [[-4, 3, -14, -20, 40, 35], [-3, 2, -11, 10, 30, 25]] : way === 'short' ? [[-10, 2, -13, 0, 38, 24], [-9, 2.5, -12, 4, 34, 20]] : [[-4, 1.5, -9, 0, 10, 12], [-4, 1.5, -9, 0, 10, 12]], [x, y, z, a, b, c] = v[n % 2] as [number, number, number, number, number, number];
  return clip(4.7, { gun: [k(0, x, y, z, a, b, c), k(0.5, x, y, z + 0.55, a, b - 1.8, c + 0.8), k(1, x, y, z, a, b, c)], lh: [{ t: 0, at: left ? 'fore' : 'low' }] });
}
export const idleClip = (left: boolean): Clip => clip(1, { lh: [{ t: 0, at: left ? 'fore' : 'low' }] });
