/**
 * Closes the fingers of every hold on the real weapon mesh and stores the joint angles in src/Config/grasp.json.
 * Joints turn one after the other, as in a real grip, until a finger segment touches the surface.
 */
import { writeFileSync } from 'node:fs';
import { euler, Xf } from '../../src/Animation/xf.ts';
import { FINGERS, fingerJoints, FIST, mirror, newPose, OPEN, PINCH, POINT, RELAX, type HandPose } from '../../src/Models/hand.ts';
import { HOLDS, type HandAt } from '../../src/Models/weapons/holds.ts';
import { weaponModel } from '../../src/Models/weapons/index.ts';

type T3 = [number, number, number];
interface Tri { a: T3; b: T3; c: T3; lo: T3; hi: T3 }
function trisOf(id: string): Tri[] {
  const o: Tri[] = []; for (const [name, p] of weaponModel(id, 1).parts) { if (name === 'ring' || name === 'spoon' || name === 'trigger') continue; const k = p.kit; for (let i = 0; i < k.idx.length; i += 3) { const v = [0, 1, 2].map((j) => { const q = k.idx[i + j]! * 3; return [k.pos[q]!, k.pos[q + 1]!, k.pos[q + 2]!] as T3; }) as [T3, T3, T3]; o.push({ a: v[0], b: v[1], c: v[2], lo: [0, 1, 2].map((d) => Math.min(v[0][d]!, v[1][d]!, v[2][d]!)) as T3, hi: [0, 1, 2].map((d) => Math.max(v[0][d]!, v[1][d]!, v[2][d]!)) as T3 }); } }
  return o;
}
const sub = (a: T3, b: T3): T3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: T3, b: T3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Distance of a point to a triangle (Ericson, Real-Time Collision Detection). */
function pointTri(p: T3, t: Tri): number {
  const ab = sub(t.b, t.a), ac = sub(t.c, t.a), ap = sub(p, t.a), d1 = dot(ab, ap), d2 = dot(ac, ap), L = (q: T3): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), at = (o: T3, u: T3, s: number, v?: T3, w = 0): T3 => [o[0] + u[0] * s + (v ? v[0] * w : 0), o[1] + u[1] * s + (v ? v[1] * w : 0), o[2] + u[2] * s + (v ? v[2] * w : 0)];
  if (d1 <= 0 && d2 <= 0) return L(t.a); const bp = sub(p, t.b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return L(t.b);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return L(at(t.a, ab, d1 / (d1 - d3))); const cp = sub(p, t.c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return L(t.c);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return L(at(t.a, ac, d2 / (d2 - d6))); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return L(at(t.b, sub(t.c, t.b), (d4 - d3) / (d4 - d3 + d5 - d6)));
  const k = 1 / (va + vb + vc); return L(at(t.a, ab, vb * k, ac, vc * k));
}
function dist(p: T3, tris: Tri[], max: number): number { let d = max; for (const t of tris) { if (p[0] < t.lo[0] - d || p[0] > t.hi[0] + d || p[1] < t.lo[1] - d || p[1] > t.hi[1] + d || p[2] < t.lo[2] - d || p[2] > t.hi[2] + d) continue; const q = pointTri(p, t); if (q < d) d = q; } return d; }

const J = Array.from({ length: 15 }, () => new Xf()), W = new Xf();
type Cap = { a: T3; b: T3; r: number };
/** Finger segments of a posed hand, as obstacles for the other hand. */
function caps(h: HandAt, pose: HandPose): Cap[] { const hand = new Xf(...h.p).rot(euler(...h.r)), o: Cap[] = []; fingerJoints(pose, J); for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) { W.mul(hand, J[f * 3 + j]!); o.push({ a: [W.x, W.y, W.z], b: W.point(FINGERS[f]!.len[j]!, 0, 0) as T3, r: FINGERS[f]!.r[j]! * 0.9 }); } return o; }
const capDist = (p: T3, c: Cap): number => { const d = sub(c.b, c.a), t = Math.max(0, Math.min(1, dot(sub(p, c.a), d) / dot(d, d))); return Math.hypot(p[0] - c.a[0] - d[0] * t, p[1] - c.a[1] - d[1] * t, p[2] - c.a[2] - d[2] * t) - c.r; };
function close(id: string, h: HandAt, left: boolean, block: Cap[] = []): HandPose {
  const named = { open: OPEN, relax: RELAX, point: POINT, pinch: PINCH, fist: FIST }; if (h.pose) return newPose(named[h.pose]);
  const hand = new Xf(...h.p).rot(euler(...h.r)), all = trisOf(id), near = all.filter((t) => Math.hypot(Math.max(t.lo[0] - hand.x, 0, hand.x - t.hi[0]), Math.max(t.lo[1] - hand.y, 0, hand.y - t.hi[1]), Math.max(t.lo[2] - hand.z, 0, hand.z - t.hi[2])) < 9), pose = newPose(OPEN); pose.s = [0, 1, 0, -1, -2];
  const touches = (f: number, from: number): boolean => {
    fingerJoints(pose, J); const F = FINGERS[f]!;
    for (let j = from; j < 3; j++) { const b = J[f * 3 + j]!.clone(); if (left) mirror(b); W.mul(hand, b); for (const s of j === 2 ? [0.3, 0.65, 1] : [0.35, 0.7, 1]) { const p = W.point(F.len[j]! * s, 0, 0) as T3, r = (F.r[j]! + (F.r[j + 1]! - F.r[j]!) * s) * 0.86; if (dist(p, near, r + 0.02) < r || block.some((c) => capDist(p, c) < r)) return true; } }
    return false;
  };
  for (let f = 0; f < 5; f++) {
    const fixed = h.set?.[f as 0]; if (fixed) { pose.c.splice(f * 3, 3, fixed[0], fixed[1], fixed[2]); pose.s[f] = fixed[3]; continue; }
    const max = f === 0 ? [40, 50, 60] : [88, 104, 74], step = 1.5; pose.c.splice(f * 3, 3, f === 0 ? -8 : -6, 4, 4);
    for (let j = 0; j < 3; j++) while (pose.c[f * 3 + j]! < max[j]!) { pose.c[f * 3 + j]! += step; if (j < 2) pose.c[f * 3 + j + 1]! += step * (j === 0 ? 0.32 : 0.45); if (touches(f, j)) { pose.c[f * 3 + j]! -= step; if (j < 2) pose.c[f * 3 + j + 1]! -= step * (j === 0 ? 0.32 : 0.45); break; } }
    if (process.env.LOG) console.log(id, left ? 'L' : 'R', f, pose.c.slice(f * 3, f * 3 + 3).map((v) => v.toFixed(0)).join(' '));
  }
  pose.c = pose.c.map((v) => Math.round(v * 10) / 10); return pose;
}
const only = process.argv.slice(2), out: Record<string, Record<string, HandPose>> = {}, t0 = Date.now();
for (const [id, h] of Object.entries(HOLDS)) { if (only.length && !only.includes(id)) continue; const o: Record<string, HandPose> = (out[id] = {}); o.main = close(id, h.main, false); for (const k of ['fore', 'mag', 'bolt', 'cover'] as const) if (h[k]) o[k] = close(id, h[k], k === 'bolt' && (id === 'naizagai' || id === 'jebe') ? false : true, k === 'fore' && h[k]!.on === 'body' && Math.abs(h[k]!.p[0] - h.main.p[0]) < 5 ? caps(h.main, o.main!) : []); }
if (!only.length) { writeFileSync(new URL('../../src/Config/grasp.json', import.meta.url), `${JSON.stringify(out).replace(/\},"/g, '},\n"')}\n`); } console.log(`${Object.keys(out).length} weapons, ${Date.now() - t0} ms`);
