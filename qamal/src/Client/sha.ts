/** SHA-256, and a word stretched with it (PBKDF2). Browsers have both, but give them only to pages that came through https. */
const K = new Uint32Array(64), START = new Uint32Array(8), W = new Uint32Array(64);
// parts of the roots of the first primes behind the point
{ const part = (x: number): number => Math.floor((x - Math.floor(x)) * 2 ** 32); let n = 0; for (let p = 2; n < 64; p++) { let d = 2; while (d * d <= p && p % d) d++; if (d * d <= p) continue; if (n < 8) START[n] = part(Math.sqrt(p)); K[n++] = part(Math.cbrt(p)); } }

/** Mixes the 16 words in front of `W` into the state. */
function mix(h: Uint32Array): void {
  for (let i = 16; i < 64; i++) { const a = W[i - 15]!, b = W[i - 2]!; W[i] = (W[i - 16]! + W[i - 7]! + (((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3)) + (((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10))) | 0; }
  let a = h[0]! | 0, b = h[1]! | 0, c = h[2]! | 0, d = h[3]! | 0, e = h[4]! | 0, f = h[5]! | 0, g = h[6]! | 0, k = h[7]! | 0;
  for (let i = 0; i < 64; i++) {
    const x = (k + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K[i]! + W[i]!) | 0, y = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    k = g; g = f; f = e; e = (d + x) | 0; d = c; c = b; b = a; a = (x + y) | 0;
  }
  h[0] = h[0]! + a; h[1] = h[1]! + b; h[2] = h[2]! + c; h[3] = h[3]! + d; h[4] = h[4]! + e; h[5] = h[5]! + f; h[6] = h[6]! + g; h[7] = h[7]! + k;
}
/** Goes on from a state that has already taken `before` bytes. */
function finish(h: Uint32Array, data: Uint8Array, before = 0): Uint32Array {
  const n = data.length, all = new Uint8Array((((n + 8) >> 6) + 1) << 6), v = new DataView(all.buffer); all.set(data); all[n] = 128; v.setUint32(all.length - 8, Math.floor((n + before) / 2 ** 29)); v.setUint32(all.length - 4, (n + before) * 8);
  for (let o = 0; o < all.length; o += 64) { for (let i = 0; i < 16; i++) W[i] = v.getUint32(o + i * 4); mix(h); } return h;
}
function toBytes(h: Uint32Array): Uint8Array<ArrayBuffer> { const b = new Uint8Array(32), v = new DataView(b.buffer); h.forEach((x, i) => v.setUint32(i * 4, x)); return b; }
export const sha256 = (data: Uint8Array): Uint8Array<ArrayBuffer> => toBytes(finish(START.slice(), data));

/** So many rounds are done at a stretch before the page may breathe. */
const AT_ONCE = 20000;
/** 32 bytes that take `rounds` rounds to come by. */
export async function stretch(word: Uint8Array, salt: Uint8Array, rounds: number): Promise<Uint8Array<ArrayBuffer>> {
  const key = new Uint8Array(64); key.set(word.length > 64 ? sha256(word) : word); const [inner, outer] = [0x36, 0x5c].map((x) => { const h = START.slice(), v = new DataView(key.map((b) => b ^ x).buffer); for (let i = 0; i < 16; i++) W[i] = v.getUint32(i * 4); mix(h); return h; }) as [Uint32Array, Uint32Array];
  const first = new Uint8Array(salt.length + 4), h = new Uint32Array(8); first.set(salt); first[salt.length + 3] = 1; const u = finish(outer.slice(), toBytes(finish(inner.slice(), first, 64)), 64), all = u.slice();
  // from here on every message is one state long, so it always fills a single block in the same way
  const turn = (from: Uint32Array, m: Uint32Array, to: Uint32Array): void => { for (let i = 0; i < 8; i++) { W[i] = m[i]!; W[i + 8] = 0; } W[8] = 0x80000000; W[15] = 768; to.set(from); mix(to); };
  for (let i = 1; i < rounds; i++) { turn(inner, u, h); turn(outer, h, u); for (let j = 0; j < 8; j++) all[j] = all[j]! ^ u[j]!; if (i % AT_ONCE === 0) await new Promise((ok) => setTimeout(ok, 0)); } return toBytes(all);
}
