/** What can be played, as the pages offer it: a card for each. */
import { goalOf, type Play, type Settings } from '../Client/settings.ts';
import type { SignName } from './signs.ts';
import { say, type TextKey } from './text.ts';

export interface Card { play: Play; icon: SignName; /** One line about it. */ line: TextKey; /** The rules in full. */ rule: TextKey }
/** In the order in which it is offered: the bomb, its two lighter relatives, what goes without it, and at the end what is only for one alone or only for friends. */
const CARDS: readonly Card[] = [
  { play: 'bomb', icon: 'bomb', line: 'bombLine', rule: 'bombRule' }, { play: 'light', icon: 'vest', line: 'lightLine', rule: 'lightRule' }, { play: 'pairs', icon: 'duel', line: 'pairsLine', rule: 'pairsRule' },
  { play: 'teams', icon: 'people', line: 'teamsLine', rule: 'teamRule' }, { play: 'free', icon: 'skull', line: 'freeLine', rule: 'freeRule' }, { play: 'race', icon: 'steps', line: 'raceLine', rule: 'raceRule' }, { play: 'snipers', icon: 'scope', line: 'snipersLine', rule: 'sniperRule' },
  { play: 'practice', icon: 'target', line: 'practiceLine', rule: 'practiceRule' }, { play: 'together', icon: 'shield', line: 'togetherLine', rule: 'togetherRule' },
];
/** Minutes that a match took between bots of middling strength, rounded to fives. A short competitive match takes half of it. */
export const MINUTES: Readonly<Record<Play, number>> = { bomb: 30, light: 15, pairs: 10, teams: 5, together: 5, free: 5, race: 5, snipers: 5, practice: 0 };

/** The cards for one alone, or for a room with friends. */
export const cardsOf = (room: boolean): readonly Card[] => CARDS.filter((c) => c.play !== (room ? 'practice' : 'together'));
export const cardOf = (play: Play): Card => CARDS.find((c) => c.play === play)!;
/** What wins, and how long that takes. */
export function lengthOf(play: Play, s: Pick<Settings, 'length'>): string {
  if (play === 'practice') return say('endless'); const goal = goalOf(play, s); return say(play === 'race' ? 'toGuns' : play === 'bomb' || play === 'light' || play === 'pairs' ? 'toWins' : 'toPoints', goal, play === 'bomb' && s.length === 'short' ? MINUTES.bomb / 2 : MINUTES[play]);
}
