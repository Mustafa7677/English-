/**
 * Draws the outlines of all weapons for the display, the stall and the list of falls: white shapes with fine gaps where one part
 * ends in front of another. They are traced from the very models that are held in the game.
 * node tools/shapes.ts → src/UI/shapes.json
 */
import { writeFileSync } from 'node:fs';
import { weaponModel } from '../src/Models/weapons/index.ts';
import { WEAPONS } from '../src/Weapons/defs.ts';

/** Pixels per unit while tracing; two surfaces so far apart get a gap; units that a line may be off; numbers in the file per unit. */
const K = 20, FOLD = 0.3, OFF = 0.055, GRAIN = 20;
/** Smallest island and smallest hole, square units. */
const ISLAND = 0.12, HOLE = 0.1;
const HIDDEN = new Set(['shell', 'flash', 'round']);
type P = [number, number];

function raster(id: string): { w: number; h: number; ink: Float32Array } {
  const kits = [...weaponModel(id).parts].filter(([n]) => !HIDDEN.has(n)).map(([, p]) => p.kit); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const { pos } of kits) for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]!); x1 = Math.max(x1, pos[i]!); z0 = Math.min(z0, pos[i + 2]!); z1 = Math.max(z1, pos[i + 2]!); }
  const rim = 3 / K; x0 -= rim; z0 -= rim; const W = Math.ceil((x1 + rim - x0) * K), H = Math.ceil((z1 + rim - z0) * K), near = new Float32Array(W * H).fill(Infinity), owner = new Uint8Array(W * H);
  kits.forEach(({ pos, idx }, part) => { for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!], at = (i: number): [number, number, number] => [(pos[i * 3]! - x0) * K, H - (pos[i * 3 + 2]! - z0) * K, pos[i * 3 + 1]!], [ax, ay, ad] = at(a), [bx, by, bd] = at(b), [cx, cy, cd] = at(c), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(H - 1, Math.ceil(Math.max(ay, by, cy))); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
      const px = x + 0.5, py = y + 0.5, wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area, wa = 1 - wb - wc; if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue; const d = ad * wa + bd * wb + cd * wc, i = y * W + x; if (d < near[i]!) { near[i] = d; owner[i] = part + 1; }
    }
  } });
  const gap = new Uint8Array(W * H); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) { const i = y * W + x; if (!owner[i]) continue; const d = near[i]! + FOLD; for (const j of [1, -1, W, -W]) if (owner[i + j] && near[i + j]! > d) { for (const q of [0, 1, -1, W, -W]) gap[i + q] = 1; break; } }
  // a little blur, so that the outline runs between the pixels
  const raw = owner.map((o, i) => (o && !gap[i] ? 1 : 0)), ink = new Float32Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += raw[(y + j) * W + x + i]! * (i && j ? 1 : i || j ? 2 : 4); ink[y * W + x] = s / 16; } return { w: W, h: H, ink };
}
/** Closed lines along which the ink is half there. */
function trace(w: number, h: number, ink: Float32Array): P[][] {
  const next = new Map<string, P[]>(), key = (p: P): string => `${Math.round(p[0] * 64)},${Math.round(p[1] * 64)}`, from = new Map<string, P>(); const add = (a: P, b: P): void => { const k = key(a), l = next.get(k); from.set(k, a); if (l) l.push(b); else next.set(k, [b]); };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = ink[y * w + x]!, b = ink[y * w + x + 1]!, c = ink[(y + 1) * w + x + 1]!, d = ink[(y + 1) * w + x]!, n = (a > 0.5 ? 8 : 0) | (b > 0.5 ? 4 : 0) | (c > 0.5 ? 2 : 0) | (d > 0.5 ? 1 : 0); if (!n || n === 15) continue; const m = (p: number, q: number): number => (0.5 - p) / (q - p), T: P = [x + m(a, b), y], R: P = [x + 1, y + m(b, c)], B: P = [x + m(d, c), y + 1], L: P = [x, y + m(a, d)];
    const lines: Record<number, [P, P][]> = { 1: [[L, B]], 2: [[B, R]], 3: [[L, R]], 4: [[R, T]], 5: [[L, T], [R, B]], 6: [[B, T]], 7: [[L, T]], 8: [[T, L]], 9: [[T, B]], 10: [[T, R], [B, L]], 11: [[T, R]], 12: [[R, L]], 13: [[R, B]], 14: [[B, L]] }; for (const [p, q] of lines[n]!) add(p, q);
  }
  const out: P[][] = []; for (const [k, l] of next) while (l.length) { const loop: P[] = [from.get(k)!]; let p = l.pop()!; while (key(p) !== k) { loop.push(p); const m = next.get(key(p)); if (!m?.length) break; p = m.pop()!; } if (loop.length > 6) out.push(loop); } return out;
}
const areaOf = (l: P[]): number => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** Leaves out points that change nothing (Douglas and Peucker). */
function thin(l: P[], off: number): P[] {
  const keep = (i: number, j: number): P[] => { const a = l[i]!, b = l[j]!, dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1e-9; let far = 0, at = -1; for (let k = i + 1; k < j; k++) { const p = l[k]!, d = n < 1e-6 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / n; if (d > far) { far = d; at = k; } } return far > off ? [...keep(i, at), ...keep(at, j)] : [a]; };
  let far = 0, half = Math.floor(l.length / 2); l.forEach((p, i) => { const d = Math.hypot(p[0] - l[0]![0], p[1] - l[0]![1]); if (d > far) { far = d; half = i; } }); l = [...l, l[0]!]; return [...keep(0, half), ...keep(half, l.length - 1)];
}
export function shapeOf(id: string): { w: number; h: number; d: string } {
  const { w, h, ink } = raster(id), s = GRAIN / K, loops = trace(w, h, ink).map((l) => [areaOf(l) / K / K, thin(l, OFF * K)] as const).filter(([a, l]) => l.length > 2 && Math.abs(a) > (a > 0 ? ISLAND : HOLE)); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [, l] of loops) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const d = loops.map(([, l]) => { let px = 0, py = 0; return l.map(([x, y], i) => { const X = Math.round((x - x0) * s), Y = Math.round((y - y0) * s), out = i ? `${X - px} ${Y - py}` : `M${X} ${Y}l`; px = X; py = Y; return out; }).join(' ').replace('l ', 'l').replace(/ -/g, '-') + 'z'; }).join(''); return { w: Math.ceil((x1 - x0) * s), h: Math.ceil((y1 - y0) * s), d };
}
if (process.argv[1]?.endsWith('shapes.ts')) { const all = Object.fromEntries([...WEAPONS.map((w) => w.id), 'kit'].map((id) => [id, shapeOf(id)])); const text = `{\n${Object.entries(all).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`; writeFileSync(new URL('../src/UI/shapes.json', import.meta.url), text); for (const [k, v] of Object.entries(all)) console.log(k, v.w, v.h, v.d.length); console.log('all', text.length); }
