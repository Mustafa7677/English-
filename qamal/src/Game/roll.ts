/** Notices when a side has only one left in a round with the bomb. */
import type { Match } from './match.ts';
import { ATTACK, DEFEND } from './siege.ts';

/** The player themselves, a mate of theirs, or somebody of the other side. */
export type Left = 'me' | 'mate' | 'foe';

export class Roll {
  private round = ''; /** The most that each side has had in this round, and whether its last one has been told. */ private most = [0, 0]; private told = [false, false];
  /** Call after every step. Tells it once a round for each side, and not where one alone has begun. */
  look(m: Match): Left | null {
    const s = m.siege; if (!s || (s.stage !== 'hunt' && s.stage !== 'ticking')) return null; const now = `${s.match} ${s.round}`; if (now !== this.round) { this.round = now; this.most = [0, 0]; this.told = [false, false]; }
    for (const t of [m.me.team, ATTACK + DEFEND - m.me.team]) {
      const i = t - 1, up = m.all.filter((f) => f.team === t && f.dead <= 0); this.most[i] = Math.max(this.most[i]!, up.length); if (up.length !== 1 || this.most[i]! < 2 || this.told[i]) continue;
      this.told[i] = true; return t !== m.me.team ? 'foe' : up[0] === m.me ? 'me' : 'mate';
    }
    return null;
  }
}
