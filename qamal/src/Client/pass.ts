/** Signing in without a server. The page carries only a mark that comes from a name and a word, not what they are. */
import { sha256, stretch } from './sha.ts';

export interface Lock { salt: string; /** How often the sum is taken: every try costs a moment. */ rounds: number; mark: string }
export const LOCK: Lock = { salt: '583a1b8fb8c2c04a9c07aea233c1c0b0', rounds: 600000, mark: '8af37ef3fc745fd21ed8359e6063cd67969266dad4ef8f75e43f48013f560ea3' };

const bytes = (s: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(s), hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** The sums of the browser, or nothing on a page that did not come through https. */
const quick = (): SubtleCrypto | undefined => (globalThis.crypto as Partial<Crypto> | undefined)?.subtle;
const sum = async (s: string): Promise<string> => hex((await quick()?.digest('SHA-256', bytes(s))) ?? sha256(bytes(s)));
/** Phones like to write capitals and gaps into a name; in a word every letter counts. */
async function ticket(name: string, word: string, l: Pick<Lock, 'salt' | 'rounds'>): Promise<string> {
  const both = bytes(`${name.normalize('NFKC').replace(/\s+/g, '').toLowerCase()}\n${word.normalize('NFKC').trim()}`), salt = bytes(l.salt), q = quick(); if (!q) return hex(await stretch(both, salt, l.rounds));
  return hex(await q.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: l.rounds }, await q.importKey('raw', both, 'PBKDF2', false, ['deriveBits']), 256));
}

export async function lockFor(name: string, word: string, salt: string, rounds: number): Promise<Lock> { return { salt, rounds, mark: await sum(await ticket(name, word, { salt, rounds })) }; }
/** A ticket for this and the next visits, or nothing when name and word do not belong together. */
export async function enter(name: string, word: string, lock = LOCK): Promise<string | null> { const t = await ticket(name, word, lock); return (await holds(t, lock)) ? t : null; }
export async function holds(t: unknown, lock = LOCK): Promise<boolean> { return typeof t === 'string' && /^[0-9a-f]{64}$/.test(t) && (await sum(t)) === lock.mark; }
