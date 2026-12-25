/**
 * The tune of the menu, played by a dombra: the lower string beats on like hooves, the upper one tells. It is written
 * down here as notes and struck one by one, so it needs no recording and goes round without an end.
 */
/** Pitch of the strings that are recorded, Hz; every other note is one of them, played faster or slower. */
export const STRINGS = [98, 146.83, 220, 329.63, 493.88] as const;
export const TUNE_KEYS: readonly string[] = STRINGS.map((_, i) => `string:${i}`);
export interface Note { /** Seconds from the beginning. */ at: number; string: number; rate: number; gain: number }

/** Seconds of a sixteenth, and how many make a bar. */
const TICK = 60 / 88 / 4, BAR = 8;
/** What the upper string tells: bars of [sixteenth, half tones above the open string]. */
type Line = readonly (readonly (readonly [number, number])[])[];
const ASKS: Line = [[[0, 7], [4, 10], [6, 7]], [[0, 5], [4, 7]], [[0, 3], [4, 5], [6, 3]], [[0, 0]]], AGAIN: Line = [[[0, 7], [4, 10], [6, 7]], [[0, 5], [3, 7], [6, 5]], [[0, 3], [4, 0], [6, 3]], [[0, 5]]];
const RISES: Line = [[[0, 12], [4, 15], [6, 12]], [[0, 10], [4, 7]], [[0, 10], [3, 7], [4, 5], [6, 3]], [[0, 0]]], CALLS: Line = [[[0, 12], [3, 12], [4, 15]], [[0, 17], [4, 15], [6, 12]], [[0, 15], [4, 12], [6, 10]], [[0, 7]]], HOME: Line = [[[0, 10], [4, 7], [6, 5]], [[0, 7], [4, 5], [6, 3]], [[0, 5], [4, 3], [6, 0]], [[0, 0]]], REST: Line = [[], [], []];
const SONG: Line = [...REST, ...ASKS, ...AGAIN, ...RISES, ...ASKS, ...CALLS, ...HOME, ...REST];
/** Half tones above the open upper string (G) as one of the recorded strings, whichever is nearest. */
function strike(half: number, at: number, gain: number): Note { const f = 196 * 2 ** (half / 12); let string = 0, least = Infinity; STRINGS.forEach((s, i) => { const d = Math.abs(Math.log2(f / s)); if (d < least) { least = d; string = i; } }); return { at, string, rate: f / STRINGS[string]!, gain }; }

/** One round. In a breath only every other hoof is heard. */
const ROUND: readonly Note[] = SONG.flatMap((bar, b) => {
  const still = !bar.length, t = b * BAR, low = (still ? [0, 4] : [0, 2, 3, 4, 6, 7]).filter((k) => still || !bar.some(([at]) => at === k) || k === 0).map((k) => (k === 0 && b % 2 === 0 ? strike(-12, t + k, 0.42) : strike(-5, t + k, k % 4 === 0 ? 0.3 : 0.19)));
  return [...low, ...bar.map(([k, half], i) => strike(half, t + k, i === 0 ? 0.8 : 0.6))];
}).sort((a, b) => a.at - b.at).map((n) => ({ ...n, at: n.at * TICK }));
/** Seconds of one round. */
export const LENGTH = SONG.length * BAR * TICK;
/** All notes that begin from `from` up to but not at `to`. */
export function notes(from: number, to: number): Note[] { const out: Note[] = []; for (let r = Math.floor(from / LENGTH); r * LENGTH < to; r++) for (const n of ROUND) { const at = n.at + r * LENGTH; if (at >= from && at < to) out.push({ ...n, at }); } return out; }
/** Seconds by which the notes are ahead of the ear: a town that is being built may keep the page busy that long. And seconds of silence before the first one. */
const AHEAD = 1.4, PAUSE = 0.5;
/** Hands out the notes in time. */
export class Player {
  private began: number | null = null; private to = 0;
  /** What has to be struck now or soon; `now`: the clock of the sound device, seconds. */
  ask(now: number): (Note & { when: number })[] {
    if (this.began === null) { this.began = now + PAUSE; this.to = 0; } else if (this.began + this.to < now) this.began = now - this.to; // the page was asleep
    const from = this.to; this.to = Math.max(from, now + AHEAD - this.began); return notes(from, this.to).map((n) => ({ ...n, when: this.began! + n.at }));
  }
  stop(): void { this.began = null; }
}
