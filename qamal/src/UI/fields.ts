/** Lines of a page of settings: what each is about, and what one changes it with. */
import { button, el } from './dom.ts';
import { say, type TextKey } from './text.ts';

/** `named`: the part of the control that takes the name, if it is not the whole. */
export function line(box: HTMLElement, key: TextKey, control: HTMLElement, named: HTMLElement = control): void { const l = el('span', '', say(key)); l.id = `set-${key}`; named.setAttribute('aria-labelledby', l.id); box.append(el('div', 'line', l, control)); }
export function slider([lo, hi]: readonly [number, number], step: number, value: number, show: (v: number) => string, put: (v: number) => void): { root: HTMLElement; input: HTMLInputElement; set(v: number): void } {
  const input = el('input'), out = el('output'), see = (): void => { input.style.setProperty('--share', `${((+input.value - lo) / (hi - lo)) * 100}%`); out.textContent = show(+input.value); }, set = (v: number): void => { input.value = String(v); see(); };
  input.type = 'range'; input.min = String(lo); input.max = String(hi); input.step = String(step); set(value); input.addEventListener('input', () => { see(); put(+input.value); }); return { root: el('div', 'slide', input, out), input, set };
}
/** A switch. */
export function tick(on: boolean, put: (on: boolean) => void): HTMLInputElement { const i = el('input'); i.type = 'checkbox'; i.checked = on; i.addEventListener('change', () => put(i.checked)); return i; }
/** Several buttons of which one is chosen. */
export function choice<T extends string | number>(all: readonly (readonly [T, string])[], now: () => T, pick: (v: T) => void): HTMLElement {
  const box = el('div', 'choice'), see = (): void => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === String(now())))); box.setAttribute('role', 'group'); box.append(...all.map(([v, name]) => { const b = button('', () => { pick(v); see(); }, name); b.dataset.value = String(v); return b; })); see(); return box;
}
