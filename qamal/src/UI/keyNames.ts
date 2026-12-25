/** How keys are called on the screen. Hints name the keys that the player has chosen. */
import { actionOf, USUAL_KEYS, type Action, type Keys } from '../Input/keys.ts';
import { say, type TextKey } from './text.ts';

const SIGNS: Readonly<Record<string, string>> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Shift', ShiftRight: 'Shift →', ControlLeft: 'Ctrl', ControlRight: 'Ctrl →', AltLeft: 'Alt', AltRight: 'Alt →', CapsLock: 'Caps Lock', PageUp: 'Page Up', PageDown: 'Page Down', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/', IntlBackslash: '\\', IntlRo: '\\', IntlYen: '¥',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num .', NumpadComma: 'Num ,', NumpadEqual: 'Num =', NumpadEnter: 'Num Enter',
};
/** What stands on a key, by its place on the keyboard. `mid`: in the middle of a sentence. */
export function keyName(code: string, mid = false): string {
  const word = code === 'Space' ? say('space') : code === 'Mouse0' ? say('leftButton') : code === 'Mouse2' ? say('rightButton') : code === 'Mouse1' ? say('wheelButton') : code.startsWith('Mouse') ? say('mouseButton', +code.slice(5) + 1) : ''; if (word) return mid ? word[0]!.toLowerCase() + word.slice(1) : word;
  return SIGNS[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}

let now: Keys = USUAL_KEYS;
/** Another choice of keys counts from now on. */
export const setKeys = (k: Keys): void => { now = k; };
/** What a key does now. */
export const doing = (code: string): Action | null => actionOf(now, code);
/** The key for an action, as it is called on the screen. */
export const keyOf = (a: Action): string => keyName(now[a][0]!);
/** All keys for it. */
export const keysOf = (a: Action): string => now[a].map((c) => keyName(c)).join(', ');

/** Hints that name keys, and the actions in the order in which they name them. */
const NAMED: Partial<Record<TextKey, readonly Action[]>> = { rackHint: ['stall'], matchHint: ['table', 'stall'], issuedHint: ['table'], siegeHint: ['stall', 'drop', 'mark', 'words', 'table'], keyThrow: ['fire', 'aim'], plantHint: ['use'], defuseHint: ['use'], takeHint: ['use'], reloadHint: ['reload'], readyHint: ['ready'] };
/** A hint with the keys that the player has chosen; what else it tells comes after them. */
export function told(key: TextKey, ...more: (string | number)[]): string { const s = say(key, ...(NAMED[key] ?? []).map((a) => keyName(now[a][0]!, true)), ...more); return s.slice(0, 1).toUpperCase() + s.slice(1); }
