/** Calls a thread that makes the recordings beside the game, where there is such a thing. */
import type { Answer, Order } from './maker.ts';
import type { Hire } from './shelf.ts';

export const maker: Hire | null = typeof Worker === 'undefined' ? null : (answer, lost) => {
  const w = new Worker(new URL('./maker.ts', import.meta.url), { type: 'module' }); w.onmessage = (e: MessageEvent<Answer>) => answer(...e.data); w.onmessageerror = lost; w.onerror = (e) => { e.preventDefault(); lost(); };
  return { ask: (...o: Order) => w.postMessage(o), close: () => w.terminate() };
};
