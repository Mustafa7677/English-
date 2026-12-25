/** What keys and the buttons of the mouse can do, and which of them the player has chosen for it. Keys are named by their place (KeyboardEvent.code), so they work with every keyboard layout. */

export const ACTIONS = ['fwd', 'back', 'left', 'right', 'jump', 'duck', 'walk', 'use', 'fire', 'aim', 'reload', 'inspect', 'drop', 'last', 'hand', 'gun', 'pistol', 'blade', 'nade', 'he', 'flash', 'smoke', 'burn', 'decoy', 'mark', 'words', 'all', 'own', 'ready', 'rest', 'stall', 'kit', 'again', 'table'] as const;
export type Action = (typeof ACTIONS)[number];
/** Every action has a key, and no key does two things. */
export type Keys = Readonly<Record<Action, readonly string[]>>;
/** In the order in which hints name them: what stands first is what one is told. */
export const USUAL_KEYS: Keys = {
  fwd: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['Space'], duck: ['KeyC', 'ControlLeft'], walk: ['ShiftLeft'], use: ['KeyE'],
  fire: ['Mouse0'], aim: ['Mouse2'], reload: ['KeyR'], inspect: ['KeyF'], drop: ['KeyG'], last: ['KeyQ'], hand: ['KeyH'],
  gun: ['Digit1', 'Numpad1'], pistol: ['Digit2', 'Numpad2'], blade: ['Digit3', 'Numpad3'], nade: ['Digit4', 'Numpad4'], he: ['Digit6'], flash: ['Digit7'], smoke: ['Digit8'], burn: ['Digit0', 'Numpad0'], decoy: ['Digit9', 'Numpad9'],
  mark: ['KeyZ', 'Mouse1'], words: ['KeyX'], all: ['KeyY'], own: ['KeyU'], ready: ['Enter', 'NumpadEnter'], rest: ['F1'], stall: ['KeyB'], kit: ['F3'], again: ['F4'], table: ['Tab'],
};
/** How they stand on the page. */
export const GROUPS: readonly { id: 'keysMove' | 'keysFight' | 'keysGuns' | 'keysTeam' | 'keysMore'; actions: readonly Action[] }[] = [
  { id: 'keysMove', actions: ['fwd', 'back', 'left', 'right', 'jump', 'duck', 'walk', 'use'] }, { id: 'keysMore', actions: ['stall', 'kit', 'again', 'table'] }, { id: 'keysFight', actions: ['fire', 'aim', 'reload', 'inspect', 'drop', 'last', 'hand'] },
  { id: 'keysTeam', actions: ['mark', 'words', 'all', 'own', 'ready', 'rest'] }, { id: 'keysGuns', actions: ['gun', 'pistol', 'blade', 'nade', 'he', 'flash', 'smoke', 'burn', 'decoy'] },
];
/** Most keys for one action; who gets none of those that were meant for it takes the first of these that is free. */
const MOST = 2, SPARE = ['KeyI', 'KeyO', 'KeyP', 'KeyJ', 'KeyK', 'KeyL', 'KeyN', 'KeyM', 'KeyT', 'KeyV', 'KeyH', 'Digit5', 'F2', 'F6', 'F7', 'F8', 'F9', 'F10', 'Comma', 'Period', 'Slash', 'Semicolon', 'Quote', 'BracketLeft', 'BracketRight', 'Minus', 'Equal', 'Insert', 'Delete', 'Home', 'End', 'PageUp', 'PageDown', 'Numpad5', 'Numpad6', 'Numpad7'];

const KNOWN = /^(Key[A-Z]|Digit\d|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal|Enter|Comma|Equal)|Arrow(Up|Down|Left|Right)|F([1-9]|10)|Space|Tab|Enter|Backspace|CapsLock|(Shift|Control|Alt)(Left|Right)|Minus|Equal|Bracket(Left|Right)|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash|Intl(Backslash|Ro|Yen)|Insert|Delete|Home|End|Page(Up|Down)|Mouse[0-4])$/;
/** Can this key be chosen? Escape leads to the pause, and some others belong to the browser. */
export const fit = (code: string): boolean => KNOWN.test(code) && code !== 'F5';

export const actionOf = (k: Keys, code: string): Action | null => ACTIONS.find((a) => k[a].includes(code)) ?? null;

/** From now on `code` does `a`, and nothing else does. What the key has done before gets the old key instead, if it has no other. */
export function bind(k: Keys, a: Action, code: string): Keys {
  if (!fit(code)) return k; const n = { ...k }, other = actionOf(k, code); if (other && other !== a) { const rest = k[other].filter((c) => c !== code); n[other] = rest.length ? rest : [k[a][0]!]; } n[a] = [code]; return n;
}

/** Makes valid keys of whatever was stored. */
export function mendKeys(raw: unknown): Keys {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<Action, unknown>>, taken = new Set<string>(), out = {} as Record<Action, readonly string[]>, take = (l: readonly string[]): string[] => { const o: string[] = []; for (const c of l) if (o.length < MOST && !taken.has(c)) { taken.add(c); o.push(c); } return o; };
  // first what the player has chosen, then the usual keys for everything else
  for (const a of ACTIONS) { const l = r[a]; if (Array.isArray(l)) { const o = take(l.filter((c): c is string => typeof c === 'string' && fit(c))); if (o.length) out[a] = o; } }
  for (const a of ACTIONS) if (!out[a]) { const o = take(USUAL_KEYS[a]); out[a] = o.length ? o : take([SPARE.find((c) => !taken.has(c))!]); } return out;
}
