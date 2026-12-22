import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { enter, holds, LOCK, lockFor } from '../Client/pass.ts';

const ROUNDS = 1000, lock = await lockFor('Test.Name', 'Kiltti5', 'salt', ROUNDS);

describe('signing in', () => {
  it('opens only with the right name and the right word', async () => {
    expect(await enter('Test.Name', 'Kiltti5', lock)).not.toBe(null); for (const [n, w] of [['Test.Name', 'kiltti5'], ['Test.Name', 'Kiltti'], ['TestName', 'Kiltti5'], ['Test.Nam', 'eKiltti5'], ['', ''], ['Kiltti5', 'Test.Name']] as const) expect(await enter(n, w, lock), `${n} ${w}`).toBe(null);
  });
  it('does not mind how a phone writes the first letter of a name, or gaps at the ends', async () => { for (const n of ['test.name', 'TEST.NAME', ' Test.name  ']) expect(await enter(n, ' Kiltti5 ', lock), n).not.toBe(null); });
  it('gives a ticket for the next visit that opens the same lock and no other one, and that the lock itself does not tell', async () => {
    const t = (await enter('Test.Name', 'Kiltti5', lock))!, other = await lockFor('Test.Name', 'Kiltti6', 'salt', ROUNDS); expect(await holds(t, lock)).toBe(true); expect(await holds(t, other)).toBe(false); expect(JSON.stringify(lock)).not.toContain(t); for (const x of ['', 'x', lock.mark, null, 5, `${t}0`]) expect(await holds(x, lock), String(x)).toBe(false);
  });
  it('keeps nothing readable: the lock of the game is a mark that takes long to try', () => { expect(LOCK.mark).toMatch(/^[0-9a-f]{64}$/); expect(LOCK.salt.length).toBeGreaterThan(15); expect(LOCK.rounds).toBeGreaterThanOrEqual(600000); expect(readFileSync(new URL('../Client/pass.ts', import.meta.url), 'utf8')).not.toMatch(/password|passwort|пароль/i); });
});
