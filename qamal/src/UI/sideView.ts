/** A weapon as a drawing in two glazes, made from the very model that is held in the game. */
import type { PartKit } from '../Models/weapons/parts.ts';

export interface Picture { w: number; h: number; /** Weapon space of the lower left corner, and pixels per unit. */ x0: number; z0: number; k: number; /** RGBA. */ data: Uint8ClampedArray<ArrayBuffer> }

/** From the shade to the light. */
const METAL = [[13, 26, 68], [25, 45, 105], [44, 76, 150], [96, 133, 190], [178, 203, 226]], WOOD = [[70, 34, 20], [112, 58, 30], [156, 88, 42], [196, 128, 68], [232, 182, 120]];
const WARM = new Set(['gunwood', 'leather', 'wood', 'nylon']);
/** Parts that are only seen while the hands work. */
const HIDDEN = new Set(['shell', 'flash', 'round']);
/** Steps toward the shade or the light, by what a part is made of. */
const SHADE: Record<string, number> = { gunmetal: -1, polymer: -1, darkglass: -2, nylon: -1, bright: 1 };
/** Two surfaces so far apart, in units, get a line between them. */
const FOLD = 0.22;
/** Samples along each side of a pixel. */
const FINE = 2;

/** Longest weapon with some air around it, in units, and the smallest scale of a drawing. */
const LONGEST = 52, LEAST = 1;
/** CSS pixels per unit at which the longest weapon fits into its half of the rack in a window of this size; `u` is a course of the wall. While an upright phone shows its keyboard, the window is wider than high and yet has no room beside the menu. */
export const scaleIn = (width: number, height: number, u: number): number => Math.max(LEAST, Math.min(u * 0.8, (width > height ? width - 85 * u : width - 10 * u) / 2 / LONGEST));

export function sideView(g: PartKit, k: number): Picture {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const kits = [...g.parts].filter(([n]) => !HIDDEN.has(n)).map(([, p]) => p.kit);
  for (const { pos } of kits) for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]!); x1 = Math.max(x1, pos[i]!); z0 = Math.min(z0, pos[i + 2]!); z1 = Math.max(z1, pos[i + 2]!); }
  const rim = 1.5 / k; x0 -= rim; z0 -= rim; const w = Math.ceil((x1 + rim - x0) * k), h = Math.ceil((z1 + rim - z0) * k), W = w * FINE, H = h * FINE, s = k * FINE, near = new Float32Array(W * H).fill(Infinity), tone = new Uint8Array(W * H);
  for (const { pos, nor, idx, mats } of kits) for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t]!, b = idx[t + 1]!, c = idx[t + 2]!, ax = (pos[a * 3]! - x0) * s, ay = H - (pos[a * 3 + 2]! - z0) * s, bx = (pos[b * 3]! - x0) * s, by = H - (pos[b * 3 + 2]! - z0) * s, cx = (pos[c * 3]! - x0) * s, cy = H - (pos[c * 3 + 2]! - z0) * s;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-6) continue;
    const ny = (nor[a * 3 + 1]! + nor[b * 3 + 1]! + nor[c * 3 + 1]!) / 3, nz = (nor[a * 3 + 2]! + nor[b * 3 + 2]! + nor[c * 3 + 2]!) / 3, lit = 0.42 + 0.62 * nz - 0.12 * Math.min(0, ny), v = 1 + (WARM.has(mats[a]!) ? 5 : 0) + Math.max(0, Math.min(4, (lit > 0.93 ? 4 : lit > 0.72 ? 3 : lit > 0.4 ? 2 : lit > 0.12 ? 1 : 0) + (SHADE[mats[a]!] ?? 0)));
    const da = pos[a * 3 + 1]!, db = pos[b * 3 + 1]!, dc = pos[c * 3 + 1]!, u0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), u1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), v0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), v1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = v0; y <= v1; y++) for (let x = u0; x <= u1; x++) {
      const px = x + 0.5, py = y + 0.5, wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area, wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area, wa = 1 - wb - wc; if (wa < -1e-4 || wb < -1e-4 || wc < -1e-4) continue;
      const d = da * wa + db * wb + dc * wc, i = y * W + x; if (d < near[i]!) { near[i] = d; tone[i] = v; }
    }
  }
  // a dark line where a near part ends in front of a far one
  const line = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (!tone[i]) continue; const d = near[i]! + FOLD; if ((tone[i + 1] && near[i + 1]! > d) || (tone[i - 1] && near[i - 1]! > d) || (tone[i + W] && near[i + W]! > d) || (tone[i - W] && near[i - W]! > d)) line[i] = 1; }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, gr = 0, b = 0, n = 0; for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) { const at = (y * FINE + j) * W + x * FINE + i, v = tone[at]!; if (!v) continue; const c = (v > 5 ? WOOD : METAL)[line[at] ? 0 : (v - 1) % 5]!; r += c[0]!; gr += c[1]!; b += c[2]!; n++; }
    if (n) { const o = (y * w + x) * 4; data[o] = r / n; data[o + 1] = gr / n; data[o + 2] = b / n; data[o + 3] = (255 * n) / (FINE * FINE); }
  }
  return { w, h, x0, z0, k, data };
}
