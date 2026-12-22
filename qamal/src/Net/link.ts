/** The way between the pages of one room. How it is made - by the page around the game or from browser to browser - is no matter to the game. */
export interface Link {
  /** Label of this page; the others know it by the same. */ readonly me: string;
  /** Shows everybody else the whole state of this page; only the newest one counts, and any of them may get lost. */ send(state: Record<string, unknown>): void;
  /** The state of another page. */ onState: (from: string, state: unknown) => void;
  /** Another page has gone. */ onLeave: (who: string) => void;
  /** The line is broken, or good again. */ onLine: (good: boolean) => void;
  /** Goes away. */ leave(): void;
}
