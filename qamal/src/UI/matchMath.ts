/** What the display of a match shows, worked out apart from the page so that it can be tested. */
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { angleDelta, DEG, forwardVec, ma, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import { LADDER } from '../Game/kit.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import type { CameraState } from '../Rendering/renderer.ts';
import { say } from './text.ts';

/** Names are read up to here, HU. */
const READ = 3200;

export type Standing = Pick<Match, 'me' | 'all' | 'table' | 'rules' | 'sides' | 'winner'>;
/** Falls of enemies that somebody has brought about; in a race the number of the weapon at which they are. */
const reached = (m: Standing, f: Fighter): number => (m.rules.mode === 'race' ? Math.min(f.kills + 1, m.rules.goal) : f.kills);
/** Own falls of enemies against the best other person or the other side. */
export interface Score { mine: number; theirs: number; /** Null when sides play. */ rival: string | null; goal: number }
export function scoreOf(m: Standing): Score {
  const goal = m.rules.goal; if (m.me.team) { const i = m.me.team - 1; return { mine: m.sides[i]!, theirs: m.sides[1 - i]!, rival: null, goal }; }
  const o = m.table.find((f) => f !== m.me); return { mine: reached(m, m.me), theirs: o ? reached(m, o) : 0, rival: o?.name ?? null, goal };
}
/** Lines of the plate. In a race everybody is somewhere on the way to the last weapon, and the next one is named. */
export function linesOf(m: Standing): [string, string | number][] {
  const s = scoreOf(m), of = `/${s.goal}`; if (m.me.team) return [[say('ourSide'), s.mine], [say('theirSide'), s.theirs], [say('goal'), s.goal]]; const rival = s.rival ?? say('rival');
  if (m.rules.mode !== 'race') return [[say('you'), s.mine], [rival, s.theirs], [say('goal'), s.goal]]; const next = LADDER[s.mine]; return [[say('you'), s.mine + of], [rival, s.theirs + of], [say('nextGun'), next ? weapon(next).name : say('victory')]];
}
/** Whoever has only the last weapon of a race left. */
export const atLast = (m: Standing): Fighter[] => (m.rules.mode === 'race' ? m.all.filter((f) => f.kills >= m.rules.goal - 1) : []);
export interface Row { name: string; kills: number; deaths: number; me: boolean; bot: boolean; down: boolean }
/** One list for everybody, or one for each side with the own one first. */
export function rowsOf(m: Standing): Row[][] {
  const row = (f: Fighter): Row => ({ name: f.name, kills: reached(m, f), deaths: f.deaths, me: f === m.me, bot: f.kind === 'bot', down: f.dead > 0 }), all = m.table; if (!m.me.team) return [all.map(row)]; return [all.filter((f) => f.team === m.me.team).map(row), all.filter((f) => f.team !== m.me.team).map(row)];
}
/** Is it the player or their side? Otherwise the name, null for the other side. */
export function wonBy(m: Standing): { mine: boolean; name: string | null } { const w = m.winner; if (typeof w === 'number') return { mine: w === m.me.team, name: null }; return { mine: w === m.me, name: w === m.me ? null : w?.name ?? null }; }

/** Direction in which something lies, degrees clockwise from straight ahead, for a view turned to `yaw`. */
export const woundAt = (yaw: number, at: V3, from: V3): number => angleDelta(Math.atan2(from.y - at.y, from.x - at.x) / DEG, yaw);
/** Place on the screen as shares of its width and height, and the distance; null for what is behind. */
export function onScreen(c: CameraState, aspect: number, p: V3): { x: number; y: number; d: number } | null {
  const f = forwardVec(c.pitch, c.yaw), u = forwardVec(c.pitch - 90, c.yaw), dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = dx * f.x + dy * f.y + dz * f.z; if (d < 4) return null; const t = Math.tan((c.fov / 2) * DEG), r = dx * Math.sin(c.yaw * DEG) - dy * Math.cos(c.yaw * DEG), h = dx * u.x + dy * u.y + dz * u.z;
  return { x: 0.5 + r / d / t / aspect / 2, y: 0.5 - h / d / t / 2, d };
}
/** Which of several names in the picture are written: of those that would cover each other only the nearest one; `d` is how far away each is. */
export function foremost(l: readonly { x: number; y: number; d: number }[], w: number, h: number): boolean[] {
  const on = l.map(() => false), first = l.map((_, i) => i).sort((a, b) => l[a]!.d - l[b]!.d); for (const i of first) on[i] = first.every((j) => !on[j] || Math.abs(l[j]!.x - l[i]!.x) >= w || Math.abs(l[j]!.y - l[i]!.y) >= h); return on;
}
/** What is said of whoever has planted or defused the bomb; `mine`: it was the player. */
export const deedOf = (what: 'planted' | 'defused', mine: boolean): 'youPlanted' | 'youDefused' | 'hePlanted' | 'heDefused' => (what === 'planted' ? (mine ? 'youPlanted' : 'hePlanted') : mine ? 'youDefused' : 'heDefused');
/** What to say to whoever has fallen. */
export const endOf = (by: { f: Fighter | null; w: WeaponDef | null }, me: Fighter): 'downedBy' | 'ownNade' | 'bombedYou' | 'fellFar' => (by.f && by.f !== me ? 'downedBy' : by.w?.grenade ? 'ownNade' : by.w ? 'bombedYou' : 'fellFar');
/** Whoever stands in the middle of the picture. `w` knows whether one point is seen from another. */
export function aimedAt(w: Pick<CollisionWorld, 'visible'>, eye: V3, yaw: number, pitch: number, people: readonly Fighter[]): Fighter | null {
  const end = ma(eye, forwardVec(pitch, yaw), READ); let near = 1, best: Fighter | null = null; for (const f of people) { const h = f.dead > 0 ? null : f.hit(eye, end); if (h && h.fraction < near) { near = h.fraction; best = f; } }
  if (!best) return null; const p = v3(eye.x + (end.x - eye.x) * near * 0.99, eye.y + (end.y - eye.y) * near * 0.99, eye.z + (end.z - eye.z) * near * 0.99); return w.visible(eye, p) ? best : null;
}
