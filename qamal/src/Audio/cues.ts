/** Decides which sounds an event makes, how loud and where. Knows nothing about the audio device. */
import type { CaseKind } from '../Effects/cases.ts';
import { HEAR } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { reachOf } from '../Game/hearing.ts';
import { DOWN, type Thing } from '../Game/loot.ts';
import type { GameEvent } from '../Game/session.ts';
import { isWeapon, weapon } from '../Weapons/defs.ts';
import type { MapData } from '../Maps/types.ts';
import { surfaceName } from '../Physics/surfaces.ts';
import { clamp, type V3 } from '../Physics/vec.ts';
import { HANDLING, type HandlingSound, type RoomKind } from './synth.ts';

export interface Cue { key: string; gain: number; /** Place in the world; without it the sound is at the player. */ at?: V3; /** Distance up to which it is fully loud, HU. */ near?: number; /** Share sent to the room. */ send?: number; delay?: number; rate?: number; /** Signals are neither in the world nor in a room. */ signal?: boolean }

/** Speed of sound, HU/s. */
const SOUND = 13500, dist = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), SOFT = ['sand', 'dirt', 'grass', 'fabric', 'water', 'flesh'], far = (p: V3, ear: V3): number => dist(p, ear) / SOUND;

export function cuesOf(e: GameEvent, ear: V3): Cue[] {
  switch (e.type) {
    case 'shot': {
      const hits = e.flights.flatMap((f) => f.impacts.slice(0, 2)).filter((i) => !i.wet && (i.kind !== 'exit' || dist(i.p, ear) < 500)).sort((a, b) => a.dist - b.dist).slice(0, e.flights.length > 1 ? 3 : 2), many = e.flights.length > 1 ? 0.6 : 1;
      return [{ key: `shot:${e.w.id}`, gain: e.w.sound.loud, send: 0.3 }, ...hits.map((i): Cue => ({ key: `strike:${i.kind === 'body' ? 'fabric' : i.kind === 'glass' ? 'glass' : surfaceName(i.surface)}`, gain: (i.kind === 'exit' ? 0.4 : 0.85) * many, at: i.p, near: 130, send: 0.35, delay: far(i.p, ear) }))];
    }
    case 'dry': return [{ key: 'dry', gain: 0.55, send: 0.1 }];
    case 'zoom': return [{ key: 'hand:boltUp', gain: 0.16, rate: 1.5 }];
    case 'footstep': return [{ key: `step:${surfaceName(e.surface)}`, gain: e.loud ? 0.5 : 0.16, rate: e.left ? 0.97 : 1.03, send: 0.22 }];
    case 'ladderstep': return [{ key: 'step:wood', gain: 0.42, rate: 1.12, send: 0.2 }];
    case 'jump': return [{ key: 'hand:cloth', gain: 0.4 }, { key: `step:${surfaceName(e.surface)}`, gain: 0.32, rate: 1.06, send: 0.2 }];
    case 'land': { const k = clamp(e.speed / 420, 0.25, 1.7), s = surfaceName(e.surface); return [{ key: `step:${s}`, gain: 0.62 * k, rate: 0.9, send: 0.25 }, { key: `step:${s}`, gain: 0.4 * k, rate: 1.04, delay: 0.035, send: 0.2 }, ...(e.speed > 420 ? [{ key: 'hand:rattle', gain: 0.4 * k }] : [])]; }
    case 'splash': return [{ key: 'step:water', gain: clamp(e.speed / 300, 0.35, 1.2), rate: 0.85, send: 0.3 }];
    case 'hurt': return [{ key: 'hurt', gain: clamp(0.4 + e.amount / 60, 0.4, 1), signal: true }];
    case 'died': return [{ key: 'died', gain: 0.8, signal: true }];
    case 'spawn': return [{ key: 'spawn', gain: 0.5, signal: true }];
    case 'hit': return [{ key: `${e.killed ? 'kill' : 'hit'}:${e.group === 'head' ? 'head' : 'body'}`, gain: e.killed ? 0.5 : 0.42, delay: Math.min(0.06, far(e.p, ear)), signal: true }];
    case 'glass': return [{ key: 'shatter', gain: 1, at: e.p, near: 170, send: 0.4, delay: far(e.p, ear) }];
    case 'cut': return [{ key: `strike:${e.body ? 'fabric' : surfaceName(e.surface)}`, gain: e.body ? 0.7 : 0.4, at: e.p, near: 90, rate: e.body ? 1.08 : 1.25, send: 0.25 }];
    case 'thud': return [{ key: 'thud', gain: clamp(e.speed / 3, 0.4, 1), at: e.p, near: 130, send: 0.35, delay: far(e.p, ear) }];
    case 'rise': return [{ key: 'step:wood', gain: 0.4, at: e.p, near: 90, rate: 0.7, send: 0.3 }];
    case 'bounce': { const hard = !SOFT.includes(surfaceName(e.surface)); return dist(e.p, ear) > HEAR.clink ? [] : [{ key: e.wet ? 'step:water' : `clink:${hard ? 'hard' : 'soft'}`, gain: clamp(e.speed / 420, 0.16, 0.9) * (hard ? 1 : 0.6), at: e.p, near: 110, send: 0.3, delay: far(e.p, ear) }]; }
    case 'burst': { if (e.w.grenade!.trigger === 'impact') return [{ key: e.w.id === 'molotov' ? 'shatter' : `blast:${e.w.id}`, gain: 0.9, at: e.p, near: 150, send: 0.35, delay: far(e.p, ear) }]; const lure = e.w.grenade!.trigger === 'lure', big = !lure && e.w.damage > 0, blinds = !big && e.w.grenade!.trigger === 'time'; return [{ key: `blast:${e.w.id}`, gain: big ? 1.7 : blinds ? 1.35 : 0.75, at: e.p, near: big ? 420 : blinds ? 340 : 130, send: big ? 0.55 : 0.4, delay: far(e.p, ear) }]; }
    case 'lure': return [{ key: `shot:${e.gun.id}`, gain: e.gun.sound.loud, at: e.p, near: 260, send: 0.3, delay: far(e.p, ear) }];
    case 'blaze': return [{ key: 'flare', gain: 1.1, at: e.blaze.pos, near: 260, send: 0.4, delay: far(e.blaze.pos, ear) }];
    case 'bought': return e.who.kind === 'me' ? trade(e.id, e.back) : [];
    case 'loot': return e.what === 'laid' ? falls(e.thing, ear) : e.who?.kind === 'me' ? [...GRIP] : e.who ? near(GRIP, e.who.player.pos, ear) : [];
    case 'bomb': return device(e, ear);
    case 'siege': return e.stage === 'hunt' ? [{ key: 'go', gain: 0.4, signal: true }] : e.stage === 'over' ? [{ key: `round:${e.ours ? 'ours' : 'theirs'}`, gain: 0.6, delay: 0.35, signal: true }] : [];
    case 'beacon': return [{ key: `mark:${e.kind === 'foe' ? 'foe' : 'place'}`, gain: 0.42, signal: true }];
    case 'chat': case 'radio': return [{ key: 'word', gain: 0.2, signal: true }];
    case 'rest': return [{ key: 'go', gain: 0.45, rate: 0.7, signal: true }];
    case 'person': return others(e.who, e.e, ear);
    case 'kill': { if (e.who.kind === 'me') return []; const at = { ...e.who.player.pos }, d = far(at, ear); return dist(at, ear) > HEAR.body ? [] : [{ key: 'thud', gain: 0.7, at, near: 110, send: 0.3, delay: d + 0.42 }, { key: 'hand:rattle', gain: 0.7, at, near: 90, send: 0.25, delay: d + 0.6 }]; }
    default: return [];
  }
}
/** Something is taken into the hands from the ground. */
const GRIP: readonly Cue[] = [{ key: 'hand:grab', gain: 0.6 }, { key: 'hand:rattle', gain: 0.4, delay: 0.05 }];
/** What passes over the counter; what is given back is only put down. */
const trade = (id: string, back: boolean): Cue[] => back ? [{ key: 'hand:cloth', gain: 0.3, rate: 0.85 }] : !isWeapon(id) ? [{ key: 'hand:cloth', gain: 0.7 }, { key: id === 'tools' ? 'hand:tool' : 'hand:rattle', gain: 0.32, delay: 0.12 }] : weapon(id).grenade ? [{ key: 'hand:grab', gain: 0.5 }, { key: 'hand:pin', gain: 0.22, delay: 0.06 }] : [{ key: 'hand:grab', gain: 0.55 }, { key: 'hand:boltForward', gain: 0.42, delay: 0.08 }];
/** A gun, a grenade or the tools come down on the ground. */
function falls(t: Thing, ear: V3): Cue[] { const l: Cue[] = t.w && !t.w.grenade ? [{ key: 'clink:hard', gain: 0.75, rate: 0.7 }, { key: 'hand:rattle', gain: 0.8, delay: 0.03 }] : [{ key: t.w ? 'clink:soft' : 'hand:rattle', gain: 0.6 }]; return dist(t.p, ear) > HEAR.body ? [] : l.map((c) => ({ ...c, at: t.p, near: 110, send: 0.3, delay: (c.delay ?? 0) + DOWN + far(t.p, ear) })); }
/** The same at somebody else's hands, if they are near enough. */
const near = (l: readonly Cue[], p: V3, ear: V3): Cue[] => { const at = { x: p.x, y: p.y, z: p.z + 40 }; return dist(at, ear) > HEAR.load ? [] : l.map((c) => ({ ...c, at, near: 80, send: 0.2, delay: (c.delay ?? 0) + far(at, ear) })); };
/** What the bomb does, and what is done with it. */
function device(e: Extract<GameEvent, { type: 'bomb' }>, ear: V3): Cue[] {
  const at = { ...e.p }, delay = far(at, ear), near = dist(at, ear); switch (e.what) {
    case 'beep': return near > HEAR.beep ? [] : [{ key: 'beep', gain: 0.62, at, near: 170, send: 0.3, delay }];
    case 'blown': return [{ key: 'blast:resonator', gain: 2, at, near: 1100, send: 0.6, delay }];
    case 'planted': return [{ key: 'planted', gain: 0.6, signal: true }, { key: 'hand:boltDown', gain: 0.7, at, near: 120, send: 0.2, delay }];
    case 'defused': return [{ key: 'hand:magOut', gain: 0.8, at, near: 140, send: 0.2, delay }];
    case 'taken': return e.who?.kind === 'me' ? [{ key: 'hand:grab', gain: 0.6 }, { key: 'hand:rattle', gain: 0.4, delay: 0.06 }] : [];
    case 'dropped': return near > HEAR.body ? [] : [{ key: 'clink:soft', gain: 0.8, at, near: 110, send: 0.3, delay }];
    default: return [];
  }
}
/** What somebody else does is heard from where they stand. Signals are for their own ears. */
function others(f: Fighter, e: GameEvent, ear: V3): Cue[] {
  const p = f.player.pos, d = dist(p, ear), up = e.type === 'shot' ? 50 : e.type === 'footstep' || e.type === 'land' ? 2 : 34, at = { x: p.x, y: p.y, z: p.z + up }, reach = e.type === 'shot' || e.type === 'cut' || e.type === 'glass' ? Infinity : reachOf(e); if (d > reach) return [];
  return cuesOf(e, ear).map((c) => (c.at ? c : { ...c, at, near: e.type === 'shot' ? 260 : 100, gain: c.gain * (e.type === 'shot' ? 1 : 1.35), delay: (c.delay ?? 0) + far(at, ear) }));
}
export function caseCue(kind: CaseKind, p: V3, speed: number, surface: number): Cue { const hard = !SOFT.includes(surfaceName(surface)); return { key: `brass:${kind}:${hard ? 'hard' : 'soft'}`, gain: clamp(speed / 260, 0.12, 0.8) * (hard ? 1 : 0.45), at: p, near: 60, send: 0.25 }; }
/** What stays in the ears after a flash that takes the sight for so many seconds. */
export const ringCue = (sec: number): Cue => ({ key: 'ringing', gain: 0.4 * clamp(sec / 4, 0.12, 1), signal: true });
const HAND_GAIN: Partial<Record<HandlingSound, number>> = { cloth: 0.5, swing: 0.9, rattle: 0.5 }, WORK = ['key', 'tool'];
/** Sounds of the hands and the weapon; names without a recording of their own count as a grip. */
export function handCue(name: string): Cue { const n = (HANDLING as readonly string[]).includes(name) ? (name as HandlingSound) : 'grab'; return { key: `hand:${n}`, gain: HAND_GAIN[n] ?? 0.62, send: 0.12 }; }
/** The same for the hands of somebody else; null when they are too far away. */
export function handCueAt(name: string, at: V3, ear: V3): Cue | null { const w = WORK.includes(name); return dist(at, ear) > (w ? HEAR.work : HEAR.load) ? null : { ...handCue(name), at, near: w ? 130 : 80 }; }
export function roomAt(m: MapData, p: V3): RoomKind { const z = m.reverbs.find((r) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1 && p.z > r.z0 && p.z < r.z1); return z?.kind ?? 'court'; }
