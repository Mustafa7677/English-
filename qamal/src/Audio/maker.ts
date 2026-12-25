/** Runs beside the game, in a thread of its own: makes one recording after another as they are asked for. */
import { make, type Made } from './bank.ts';

/** What goes there, and what comes back. */
export type Order = [key: string, n: number];
export type Answer = [key: string, n: number, made: Made];

self.onmessage = (e: MessageEvent<Order>): void => { const [key, n] = e.data, made = make(key, n), answer: Answer = [key, n, made]; self.postMessage(answer, { transfer: (Array.isArray(made) ? made : [made]).map((w) => w.buffer) }); };
