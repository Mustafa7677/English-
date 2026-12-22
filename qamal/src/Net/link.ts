/** The way between the pages of one room. How it is made - by the page around the game or from browser to browser - is no matter to the game. */
export interface Link {
  /** Label of this page; the others know it by the same. */ readonly me: string;
  /** Shows everybody else the whole state of this page; only the newest one counts, and any of them may get lost. */ send(state: Record<string, unknown>): void;
  /** The state of another page. */ onState: (from: string, state: unknown) => void;
  /** Another page has gone. */ onLeave: (who: string) => void;
  /** The line is broken, or good again. */ onLine: (good: boolean) => void;
  /** The room is closed for this page and stays so. */ onEnd: () => void;
  /** Goes away. */ leave(): void;
}

/** Why one is not in a room, as the key of a text for the player: rooms do not work here; something went wrong; nobody has opened this room; the code is used by others. */
export type Why = 'roomsOff' | 'roomTrouble' | 'nobody' | 'codeTaken';
export class RoomTrouble extends Error { readonly key: Why; constructor(key: Why, why: unknown = '') { super(`${key} ${why instanceof Error ? why.message : String(why)}`.trim()); this.key = key; } }

/** Five digits are easy to say and to type. */
export const CODE = 5;
export const newCode = (): string => String(10000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 90000));
export const isCode = (s: string): boolean => /^[0-9]{5}$/.test(s);
/** Name of a room among all others. */
export const roomName = (code: string): string => `qamal-${code}`;
