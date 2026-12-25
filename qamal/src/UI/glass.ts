/** The size of the window in CSS pixels. What draws in every picture reads it here: a phone works out the whole page anew when the window itself is asked. */
export const glass = { w: 0, h: 0, /** How often it has changed. */ n: 0 };
/** Once, before anybody else listens to the window. */
export function track(w: EventTarget & { readonly innerWidth: number; readonly innerHeight: number }): void { const read = (): void => { glass.w = w.innerWidth; glass.h = w.innerHeight; glass.n++; }; read(); w.addEventListener('resize', read); }

/** Something on the page whose size changes only with the window. It is measured again when that has another size, and as long as it measures nothing because it is hidden. */
export class Fitted {
  private size = 0; private n = -1; private measure: () => number;
  constructor(measure: () => number) { this.measure = measure; }
  get now(): number { if (this.n !== glass.n || !this.size) { const s = this.measure(); if (s) { this.size = s; this.n = glass.n; } } return this.size; }
}
