import { describe, expect, it } from 'vitest';
import { DEFAULTS, rulesOf, type Settings } from '../Client/settings.ts';
import { Rng } from '../Engine/random.ts';
import { Match } from '../Game/match.ts';
import { BOT_NAMES, castOf } from '../Game/names.ts';
import { loadMap } from '../Maps/registry.ts';

const rules = (n: Partial<Settings>): NonNullable<ReturnType<typeof rulesOf>> => rulesOf({ ...DEFAULTS, ...n }, false)!;

describe('who plays, as it is told while the town is made ready', () => {
  it('is as many as the match has places, every name once', () => {
    for (const [n, mates, rivals] of [[{ mode: 'bomb' }, 4, 5], [{ mode: 'light' }, 4, 5], [{ mode: 'pairs' }, 1, 2], [{ mode: 'teams', bots: 6 }, 3, 3], [{ mode: 'teams', bots: 9 }, 4, 5], [{ mode: 'free', bots: 7 }, 7, 0], [{ mode: 'snipers', bots: 1 }, 1, 0]] as [Partial<Settings>, number, number][]) { const c = castOf(rules(n), new Rng(4)), all = [...c.mates, ...c.rivals]; expect([c.mates.length, c.rivals.length], n.mode).toEqual([mates, rivals]); expect(new Set(all).size).toBe(all.length); expect(all.every((x) => BOT_NAMES.includes(x))).toBe(true); }
    expect(castOf(rules({ mode: 'bomb' }), new Rng(4))).toEqual(castOf(rules({ mode: 'bomb' }), new Rng(4))); expect(castOf(rules({ mode: 'bomb' }), new Rng(5))).not.toEqual(castOf(rules({ mode: 'bomb' }), new Rng(4)));
  });
  it('is who stands there then, whichever side one chooses', () => {
    const map = loadMap('sarai'); for (const [n, side] of [[{ mode: 'bomb' }, 1], [{ mode: 'bomb' }, 2], [{ mode: 'pairs' }, 2], [{ mode: 'teams', bots: 5 }, 1], [{ mode: 'race', bots: 4 }, 1]] as [Partial<Settings>, number][]) { const r = rules(n), c = castOf(r, new Rng(11)), m = new Match(map, ['qasqyr', 'tulki'], r, 3, null, 'Мен', side, c), of = (own: boolean): string[] => m.people.filter((f) => (f.team === m.me.team) === own).map((f) => f.name).sort(); expect(of(true), `${n.mode} ${side}`).toEqual([...c.mates].sort()); expect(of(false), `${n.mode} ${side}`).toEqual([...c.rivals].sort()); }
  });
  it('leaves the names to chance where nobody was told any', () => { const m = new Match(loadMap('sarai'), ['qasqyr', 'tulki'], rules({ mode: 'bomb' }), 3); expect(new Set(m.people.map((f) => f.name)).size).toBe(9); });
});
