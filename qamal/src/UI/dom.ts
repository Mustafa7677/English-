/** Small helpers for building the page. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, name = '', ...inside: (Node | string | null)[]): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (name) e.className = name; e.append(...inside.filter((x) => x !== null)); return e; }
/** A button; `what` is read out when the button shows only a picture. */
export function button(name: string, act: () => void, ...inside: (Node | string | null)[]): HTMLButtonElement { const b = el('button', name, ...inside); b.type = 'button'; b.addEventListener('click', act); return b; }
export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
