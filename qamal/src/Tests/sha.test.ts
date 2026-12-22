import { describe, expect, it } from 'vitest';
import { enter, holds, lockFor } from '../Client/pass.ts';
import { sha256, stretch } from '../Client/sha.ts';

const bytes = (s: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(s), hex = (b: Uint8Array): string => Buffer.from(b).toString('hex');
describe('sums without the help of the browser', () => {
  it('knows the examples from the standard', () => {
    expect(hex(sha256(bytes('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'); expect(hex(sha256(bytes('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('agrees with the browser at every length around the edges of a block', async () => { for (const n of [1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, 300]) { const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255); expect(hex(sha256(b)), String(n)).toBe(hex(new Uint8Array(await crypto.subtle.digest('SHA-256', b)))); } });
  it('stretches a word just as the browser does', async () => {
    for (const [word, salt, rounds] of [['a', 'b', 1], ['Ә құпия\nсөз', 'тұз', 2], ['x'.repeat(80), 'y'.repeat(70), 77], ['Test\nKiltti5', 'salt', 5000]] as const) {
      const k = await crypto.subtle.importKey('raw', bytes(word), 'PBKDF2', false, ['deriveBits']), want = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: rounds }, k, 256)); expect(hex(await stretch(bytes(word), bytes(salt), rounds)), `${rounds} rounds`).toBe(hex(want));
    }
  });
  it('opens the same lock where a page gets nothing from the browser', async () => {
    const lock = await lockFor('Test.Name', 'Kiltti5', 'salt', 3000), own = Object.getOwnPropertyDescriptor(crypto, 'subtle'); Object.defineProperty(crypto, 'subtle', { value: undefined, configurable: true });
    try { const t = await enter('test.name', 'Kiltti5', lock); expect(t).not.toBe(null); expect(await holds(t, lock)).toBe(true); expect(await enter('test.name', 'kiltti5', lock)).toBe(null); } finally { if (own) Object.defineProperty(crypto, 'subtle', own); else delete (crypto as { subtle?: unknown }).subtle; } expect(crypto.subtle).toBeDefined();
  });
});
