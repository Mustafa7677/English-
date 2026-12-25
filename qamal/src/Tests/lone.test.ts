import { describe, expect, it } from 'vitest';
import { otherSite } from '../Bots/ground.ts';
import { zonesFor } from '../Bots/memory.ts';
import { planOf, STYLES } from '../Bots/plan.ts';
import { BOMB, DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { ATTACK, DEFEND } from '../Game/siege.ts';
import { loneSite, TERMS } from '../Game/terms.ts';
import { MAP_IDS } from '../Maps/registry.ts';
import { Pilot } from './pilot.ts';

const { pairs, light } = TERMS;
/** Two against two; the player stands about as one of the bots would. */
const pair = (seed: number, town = 'sarai', side = 1, level = 2): Pilot => { const p = new Pilot({ kind: 'pairs', bots: 3, goal: pairs.goal, level }, seed, town, side); p.m.asleep = false; return p; };
/** Another round begins, and nobody has fallen. */
const again = (p: Pilot): void => { for (const stage of ['over', 'half'] as const) { if (stage === 'half' && p.s.stage !== stage) return; p.s.stage = stage; p.s.left = 0; p.tick(0, 2); } };

describe('bots with only one site', () => {
  it('bring the bomb nowhere else, and never pretend that they would', () => {
    for (const town of ['sarai', 'tortbaq']) { const one = loneSite(town), styles = new Set<string>(); for (let seed = 1; seed <= 6; seed++) { const p = pair(seed, town, 2); for (let i = 0; i < 6; i++) { const plan = planOf(p.m), lanes = plan.ground.lanes[one]; expect(plan.att.target, town).toBe(one); styles.add(plan.att.style); expect(plan.att.parts.size).toBe(2); for (const part of plan.att.parts.values()) { expect(lanes).toContain(part.lane); expect(part.lure).toBe(false); } for (const l of plan.att.lanes()) expect(lanes).toContain(l); again(p); } } expect(styles.has('feint'), town).toBe(false); for (const s of STYLES) if (s !== 'feint') expect(styles.has(s), `${town} ${s}`).toBe(true); }
  }, 60000);
  it('come from two sides at times, although they are only two', () => { let apart = 0; for (let seed = 1; seed <= 8; seed++) { const p = pair(seed, 'sarai', 2); for (let i = 0; i < 4; i++) { const { att } = planOf(p.m); if (new Set([...att.parts.values()].map((x) => x.lane)).size === 2) apart++; again(p); } } expect(apart).toBeGreaterThan(5); expect(apart).toBeLessThan(28); }, 60000);
  it('hold it, and one of them sometimes stands before it', () => {
    const one = loneSite('sarai'), seen = new Map<string, number>(); for (let seed = 1; seed <= 6; seed++) { const p = pair(seed); for (let i = 0; i < 6; i++) { const { def } = planOf(p.m), homes = [...def.guards.values()].map((g) => g.home).sort().join(''); seen.set(homes, (seen.get(homes) ?? 0) + 1); again(p); } } expect([...seen.keys()].sort()).toEqual([`${one}${one}`, [one, 'M'].sort().join('')].sort()); expect(seen.get(`${one}${one}`)!).toBeGreaterThan([...seen.values()].reduce((a, b) => a + b, 0) / 2);
    const rng = new Rng(4); for (let n = 1; n <= 5; n++) for (let i = 0; i < 40; i++) { const l = zonesFor(n, rng.range(-1, 1), rng.next(), null, () => rng.next(), one); expect(l).toHaveLength(n); expect(l).not.toContain(otherSite(one)); expect(l[0], 'somebody is always at the site').toBe(one); }
  }, 60000);
  it('know no other site, wherever they meet somebody', () => { const p = pair(3), one = loneSite('sarai'), plan = planOf(p.m); expect(plan.siteOf(p.at(one))).toBe(one); expect(plan.siteOf(p.at(otherSite(one)))).toBeNull(); plan.att.order(otherSite(one)); expect(plan.att.target).toBe(one); plan.def.order(otherSite(one)); for (const g of plan.def.guards.values()) expect(g.home).not.toBe(otherSite(one)); });
  it('go in with the player who carries the bomb there', () => { const p = pair(4), one = loneSite('sarai'), { m, s } = p; m.asleep = true; for (let i = 0; i < 20 / DT && s.stage !== 'hunt'; i++) p.tick(); s.bomb.by = m.me; const plan = planOf(m); plan.att.style = 'storm'; expect(plan.att.on).toBe(false); const l = plan.ground.lanes[one][0]!, at = l.way[Math.floor(l.way.length * 0.75)]!; p.put(m.me, at).wait(0.5); expect(planOf(m).att.on).toBe(true); });
  it('do everything sooner when a round is shorter, and look for what is done with the money in time', () => {
    const p = pair(5, 'sarai', 2), { s } = p; expect(planOf(p.m).passed).toBe(0); for (let i = 0; i < 20 / DT && s.stage !== 'hunt'; i++) p.tick(); p.wait(1); expect(planOf(p.m).passed).toBeCloseTo(1, 0);
    // in a light match five seconds have to be enough for buying
    const q = new Pilot({ kind: 'light', bots: 9, goal: light.goal, level: 3 }, 5); q.wait(light.ready + 0.2).fell(...q.side(DEFEND)).tick(0, 2); q.wait(BOMB.shown + 0.05); expect(q.s).toMatchObject({ round: 2, stage: 'ready' }); for (const f of q.m.all) f.money = 9000; q.m.asleep = false; q.wait(light.ready - 0.2); expect(q.s.stage).toBe('ready'); for (const f of q.m.people) expect(f.arms.items.some((x) => x.w.slot === 1), f.name).toBe(true); expect(q.m.me.team).toBe(ATTACK); expect(q.side(DEFEND)).toHaveLength(5);
  });
  it('have rounds that either side can win, in every town', () => {
    for (const town of MAP_IDS) { const wins = [0, 0]; let set = 0, rounds = 0; for (let seed = 1; seed <= 3 && !(wins[0]! > 0 && wins[1]! > 0 && set > 0 && rounds > 5); seed++) { const p = pair(seed * 7, town, 1 + (seed % 2), 2), { m, s } = p; m.me.kind = 'bot'; let was = ''; for (let i = 0; i < 6 * 170 / DT && rounds < seed * 6 && m.phase === 'play'; i++) { p.tick(); const k = `${s.match} ${s.round}`; if (s.stage === 'over' && was !== k) { was = k; rounds++; wins[s.winner - 1]!++; if (s.bomb.set || s.cause === 'blown' || s.cause === 'defused') set++; } } } expect(wins[0], `${town}: ${wins} of ${rounds}, planted ${set}`).toBeGreaterThan(0); expect(wins[1], `${town}: ${wins} of ${rounds}, planted ${set}`).toBeGreaterThan(0); expect(set, town).toBeGreaterThan(0); }
  }, 240000);
});
