/** Small helpers for building the page. */
import type { Area } from '../Input/layout.ts';
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, name = '', ...inside: (Node | string | null)[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (name) e.className = name; e.append(...inside.filter((x) => x !== null)); return e; }
/** A button; `what` is read out when the button shows only a picture. */
export function button(name: string, act: () => void, ...inside: (Node | string | null)[]): HTMLButtonElement { const b = el('button', name, ...inside); b.type = 'button'; b.addEventListener('click', act); return b; }
/** Width of a strip at the edge of the screen that a notch or the bar of an app covers. */
export const edge = (side: 'l' | 't' | 'r' | 'b'): number => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--edge-${side}`)) || 0;
export const area = (): Area => ({ w: innerWidth, h: innerHeight, l: edge('l'), t: edge('t'), r: edge('r'), b: edge('b') });
/** Follows one finger at a time on an element; `down` refuses it with false. What comes back lets go of it, then `up` gets no event. */
export function finger(e: HTMLElement, down: (e: PointerEvent) => boolean | void, move: (e: PointerEvent) => void, up: (e?: PointerEvent) => void): () => void {
  let id = -1, mine = false; const end = (p?: PointerEvent): void => { if (id < 0) return; id = -1; up(p); }; e.addEventListener('pointerdown', (p) => { if (id >= 0 || !(mine = down(p) !== false)) return; id = p.pointerId; try { e.setPointerCapture(id); } catch { /* the finger is gone already; the end follows */ } });
  e.addEventListener('pointermove', (p) => { if (p.pointerId === id) move(p); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) e.addEventListener(t, (p) => { if (p.pointerId === id) end(p); });
  // browsers follow a tap with a click, and that would hit what has opened under the finger meanwhile
  e.addEventListener('touchend', (t) => { if (mine && t.cancelable) t.preventDefault(); }, { passive: false }); return () => end();
}
/** Acts on a tap. While another finger lies on the glass, and shortly after one has slid over it, browsers make no click of that. */
export function press(b: HTMLElement, act: () => void): void { b.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); const t = e.changedTouches[0]; if (t && b.contains(document.elementFromPoint(t.clientX, t.clientY))) act(); }, { passive: false }); b.addEventListener('click', act); }
/** Changes the words of an element only if they are other ones. */
export const put = (e: HTMLElement, s: string | number): void => { const t = String(s); if (e.textContent !== t) e.textContent = t; };
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
