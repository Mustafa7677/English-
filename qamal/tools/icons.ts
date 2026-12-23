/** Makes the pictures by which a phone shows the game among its apps: the first letter of the name in glazed brick. Usage: node tools/icons.ts; writes public/icons/*.png */
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const LETTER = ['##...###', '##..###.', '##.###..', '#####...', '#####...', '##.###..', '##..###.', '##...###', '......##'], CLAY = [198, 156, 109], GLAZE = [29, 52, 120], MORTAR = [162, 122, 82];
/** Half of a joint between two bricks, in heights of a brick. */
const JOINT = 0.06;
interface Brick { x: number; y: number; w: number; glazed: boolean }
/** A wall of `n` courses with the letter `right` and `down` from its corner. Where a brick lies across the edge of the letter, two halves are laid. */
function wall(n: number, right: number, down: number): Brick[] {
  const glazed = (x: number, y: number): boolean => LETTER[y - down]?.[x - right] === '#', out: Brick[] = [];
  for (let y = 0; y < n; y++) for (let x = -(y % 2); x < n; x += 2) { const a = glazed(x, y); if (x >= 0 && x + 1 < n && a === glazed(x + 1, y)) out.push({ x, y, w: 2, glazed: a }); else for (const c of [x, x + 1]) if (c >= 0 && c < n) out.push({ x: c, y, w: 1, glazed: glazed(c, y) }); }
  return out;
}
/** Colours of all pixels; one on the edge of a brick takes from both sides as much as it covers. */
function paint(bricks: readonly Brick[], n: number, size: number): Uint8Array {
  const px = new Uint8Array(size * size * 3), k = size / n; for (let i = 0; i < px.length; i++) px[i] = MORTAR[i % 3]!;
  for (const b of bricks) {
    const x0 = (b.x + JOINT) * k, x1 = (b.x + b.w - JOINT) * k, y0 = (b.y + JOINT) * k, y1 = (b.y + 1 - JOINT) * k, c = b.glazed ? GLAZE : CLAY;
    for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) { const share = (Math.min(x + 1, x1) - Math.max(x, x0)) * (Math.min(y + 1, y1) - Math.max(y, y0)), at = (y * size + x) * 3; for (let i = 0; i < 3; i++) px[at + i] = Math.round(px[at + i]! + (c[i]! - px[at + i]!) * share); }
  }
  return px;
}
function png(px: Uint8Array, size: number): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8); const rows = Buffer.alloc(size * (size * 3 + 1)); for (let y = 0; y < size; y++) rows.set(px.subarray(y * size * 3, (y + 1) * size * 3), y * (size * 3 + 1) + 1);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('public/icons', { recursive: true });
// what may be cut to a circle has more wall around the letter
for (const [name, size, n, right, down] of [['192', 192, 12, 2, 1], ['512', 512, 12, 2, 1], ['180', 180, 12, 2, 1], ['round', 512, 16, 4, 3]] as const) { const b = png(paint(wall(n, right, down), n, size), size); writeFileSync(`public/icons/${name}.png`, b); console.log(`public/icons/${name}.png`, `${(b.length / 1024).toFixed(1)} KB`); }
