/**
 * What a person asks the bots of their side for: to come along, to stay somewhere, to help, to go for a site, to save the
 * money or to buy a gun. It comes before what the side has agreed on, until it is done, until the round is over, or until
 * whoever has asked falls. One of those who are asked answers.
 */
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Call, Word } from '../Game/session.ts';
import { ATTACK, DEFEND, type SiteId } from '../Game/siege.ts';
import { DEG, len2D, v3, type V3 } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import { RIFLE } from '../Game/economy.ts';
import { decree } from './buyer.ts';
import type { Order } from './mission.ts';
import { planOf } from './plan.ts';

type What = 'follow' | 'stay' | 'help';
interface Errand { readonly what: What; readonly by: Fighter; /** Where it stays, or where whoever it follows has last stood on firm ground. */ p: V3; yaw: number; readonly pitch: number; /** How near it keeps to them, HU, and to which side it looks meanwhile, degrees from their view. */ readonly gap: number; readonly side: number; /** Second of the match at which it is over. */ readonly until: number; /** It is on its way to them. */ goes: boolean; /** When it looks another way again. */ turns: number }

/** So many come when somebody asks once. */
const PAIR = 2;
/** They come from no farther than this, along the ways, HU. */
const FAR = 4200;
/** The first one keeps so near to whom it follows, every other so much farther; they may go so much farther before it comes after them, HU. */
const GAP = 105, NEXT = 48, SLACK = 75;
/** Where those look who follow: along with the one before them, behind them, and to both sides. */
const SIDES = [20, 175, -75, 75] as const;
/** Somebody who is slower than this does not want to be heard, HU per second. */
const QUIET = 150;
/** Seconds for which somebody stays who has come to help. */
const HELP = 14;
/** With so few seconds left until the bomb goes off everybody does what their side has to do; and attackers do before the time is up. */
const LATE: Readonly<Record<number, number>> = { [ATTACK]: 12, [DEFEND]: 21 }, HURRY = 25;
/** Seconds until somebody answers. */
const ANSWER = [0.45, 1] as const;
/** Who stands so near to a place that is pointed out as an enemy is meant; bots look there from no farther than this, HU. */
const MEANT = 95, WARN = 1100;
/** Guns that somebody buys for a person, the best one first. */
const GIFTS: Readonly<Record<number, readonly string[]>> = { [ATTACK]: [RIFLE[ATTACK]!, 'tarlan', 'ara'], [DEFEND]: [RIFLE[DEFEND]!, 'tarpan', 'qarlygash'] };
/** Seconds for which one still remembers to whom thanks are due. */
const GRATEFUL = 25;
const flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);

export class Orders {
  private m: Match; private readonly errands = new Map<Fighter, Errand>(); private words: { at: number; w: Word }[] = []; private key: string | null = null; private set = false; /** The site to which a person has sent each side in this round. */ private goals: Record<number, SiteId | null> = { [ATTACK]: null, [DEFEND]: null }; /** Who has done something for somebody last. */ private kind: { who: Fighter; at: number } | null = null;
  constructor(m: Match) { this.m = m; }
  private clear(): void { this.errands.clear(); this.words = []; this.goals = { [ATTACK]: null, [DEFEND]: null }; }

  // ---------------------------------------------------------------- what others want to know
  /** The bots that do now what somebody has asked for. */
  asked(by: Fighter): Fighter[] { return [...this.errands].filter(([, e]) => e.by === by).map(([f]) => f); }
  /** Does somebody of its side need it for something else than the plan? */
  busy(f: Fighter): boolean { return this.errands.has(f); }
  /** Whom most of a side follow, if more than one does. */
  head(team: number): Fighter | null { const n = new Map<Fighter, number>(); for (const [f, e] of this.errands) if (e.what === 'follow' && f.team === team) n.set(e.by, (n.get(e.by) ?? 0) + 1); let best: Fighter | null = null, most = 1; for (const [f, k] of n) if (k > most) { most = k; best = f; } return best; }
  /** They have been sent there already in this round, and it has begun: whoever says it again wants them to go in. */
  again(team: number, site: SiteId | null): boolean { return team === ATTACK && site !== null && this.goals[team] === site && this.m.siege?.stage === 'hunt'; }

  // ---------------------------------------------------------------- somebody speaks
  hear({ who: by, what, site, p }: Word): void {
    const { m } = this; if (site && (what === 'to' || what === 'go') && !m.bot(by)) this.goals[by.team] = site; if (!m.nav || !m.brains.size || m.bot(by)) return;
    switch (what) {
      case 'follow': case 'help': this.send(by, what, this.near(by, PAIR), p); break;
      case 'stay': { const own = this.asked(by).filter((f) => this.errands.get(f)!.what !== 'stay'); this.send(by, 'stay', own.length ? own : this.near(by, 1), p); break; }
      case 'to': case 'go': this.lead(by, site); break;
      case 'foe': case 'here': this.spot(by, p, what === 'here'); break;
      case 'eco': case 'buy': { const l = this.mates(by); if (m.siege?.stage !== 'ready' || !l.length) break; decree(m, by.team, what === 'eco'); this.answer(m.rng.pick(l), 'yes'); break; }
      case 'gun': this.arm(by); break;
      case 'thanks': if (this.kind && m.time - this.kind.at < GRATEFUL && this.kind.who.team === by.team) { this.answer(this.kind.who, 'welcome'); this.kind = null; } break;
      default:
    }
  }
  /** The bots of the same side that stand. */
  private mates(by: Fighter): Fighter[] { return this.m.people.filter((f) => f.kind === 'bot' && f.team === by.team && f.dead <= 0); }
  /** Those who have nothing more important to do, the nearest first. */
  private near(by: Fighter, n: number): Fighter[] {
    const { m } = this, s = m.siege, way = m.nav!.distances(by.player.pos), far = (f: Fighter): number => way[m.nav!.find(f.player.pos)?.id ?? -1] ?? Infinity, free = (f: Fighter): boolean => { const e = this.errands.get(f); return s?.bomb.by !== f && s?.job?.who !== f && (!e || (e.by === by && e.what === 'stay')); };
    return this.mates(by).filter(free).map((f) => ({ f, d: far(f) })).filter((x) => x.d < FAR).sort((a, b) => a.d - b.d).slice(0, n).map((x) => x.f);
  }
  private send(by: Fighter, what: What, l: readonly Fighter[], p: V3): void {
    const { m } = this, near = this.mates(by).sort((a, b) => flat(a.player.pos, p) - flat(b.player.pos, p)); if (!l.length) { this.answer(near[0], 'busy'); return; }
    const mark = what === 'stay' ? m.signals.of(by) : null, there = mark?.kind === 'place' ? mark.p : null, spots = what === 'stay' ? this.around(there ?? p, l.length, there ? null : by.player.pos) : [], a = by.player.pos, first = this.asked(by).filter((f) => !l.includes(f)).length;
    l.forEach((f, i) => { const n = first + i, q = spots[i]; this.errands.set(f, { what, by, p: q ?? { ...p }, yaw: there ? this.outward(by, there, Math.atan2(there.y - a.y, there.x - a.x) / DEG) : what === 'stay' ? by.yaw : by.yaw + SIDES[n % 4]!, pitch: what === 'stay' && !there ? Math.max(-20, Math.min(20, by.pitch)) : 0, gap: GAP + NEXT * n, side: SIDES[n % 4]!, until: what === 'help' ? m.time + HELP : Infinity, goes: true, turns: 0 }); });
    this.answer(l[0], 'yes'); if (what === 'help') this.kind = { who: l[0]!, at: m.time };
  }
  /** To where the others come from, as seen from a place. */
  private outward(by: Fighter, p: V3, otherwise: number): number { const { m } = this; if (!m.siege) return otherwise; const { home } = planOf(m).ground; return planOf(m).outlook(p, by.team === ATTACK ? home.def : home.att)?.yaw ?? otherwise; }
  /** Room for so many around a place, all in view of it; nobody stands where `taken` is. */
  private around(p: V3, n: number, taken: V3 | null): V3[] {
    const nav = this.m.nav!, w = this.m.world, a0 = nav.find(p), c = a0 ? v3(Math.min(a0.x1 - 14, Math.max(a0.x0 + 14, p.x)), Math.min(a0.y1 - 14, Math.max(a0.y0 + 14, p.y)), p.z) : { ...p }; if (a0) c.z = nav.height(a0, c.x, c.y); const out: V3[] = taken && flat(taken, c) < 40 ? [] : [c];
    for (const r of [62, 100, 150]) for (let k = 0; k < 8 && out.length < n; k++) { const x = c.x + Math.cos(k * 45 * DEG + r) * r, y = c.y + Math.sin(k * 45 * DEG + r) * r, a = nav.find(v3(x, y, c.z), 1); if (!a || x < a.x0 || x > a.x1 || y < a.y0 || y > a.y1) continue; const q = v3(x, y, nav.height(a, x, y)); if (Math.abs(q.z - c.z) > 40 || out.some((o) => flat(o, q) < 56) || !w.visible(v3(c.x, c.y, c.z + 50), v3(q.x, q.y, q.z + 50))) continue; out.push(q); } return out;
  }
  /** Everybody goes for a site, also those who have been asked for something else before. */
  private lead(by: Fighter, site: SiteId | null): void {
    const { m } = this, s = m.siege, l = this.mates(by); if (!s || !site || !l.length || s.done || s.stage === 'warm') return; if (s.bomb.set) { this.answer(l[0], 'busy'); return; }
    for (const f of this.asked(by)) this.errands.delete(f); const plan = planOf(m); if (by.team === ATTACK) plan.att.order(site); else plan.def.order(site); this.answer(m.rng.pick(l), 'yes');
  }
  /** Somebody has seen or heard one of the others. */
  private spot(by: Fighter, p: V3, bomb: boolean): void {
    const { m } = this, s = m.siege; let o: Fighter | null = null, least = MEANT; for (const x of m.all) if (x.team !== by.team && x.dead <= 0 && Math.abs(x.player.pos.z - p.z) < 90) { const d = flat(x.player.pos, p); if (d < least) { least = d; o = x; } }
    if (s && (s.stage === 'hunt' || s.stage === 'ticking')) { const plan = planOf(m); if (o) plan.report(by, o, true); if (!o || bomb) plan.hint(by.team, p, bomb); } if (o) for (const [f, b] of m.brains) if (f.team === by.team && f !== by && flat(f.player.pos, p) < WARN) b.warn(o, p);
  }
  /** Whoever has most money left buys somebody a gun. */
  private arm(by: Fighter): void {
    const { m } = this, s = m.siege, l = s ? this.mates(by).filter((f) => s.sells(f)).sort((a, b) => b.money - a.money) : []; if (!s || s.stage === 'warm' || !l.length) { this.answer(this.mates(by)[0], 'busy'); return; }
    const own = by.arms.items.find((i) => i.w.slot === 1)?.w.price ?? 0; for (const id of GIFTS[by.team]!) { const { price } = weapon(id); if (price <= own) continue; for (const f of l) if (f.money >= price && m.gift(f, by, id)) { this.answer(f, 'take'); this.kind = { who: f, at: m.time }; return; } } this.answer(l[0], own >= weapon(GIFTS[by.team]![0]!).price ? 'busy' : 'poor');
  }
  private answer(f: Fighter | null | undefined, what: Call): void { if (!f) return; const { m } = this; this.words.push({ at: m.time + m.rng.range(...ANSWER), w: { who: f, what, site: null, n: 0, p: f.player.pos } }); }

  // ---------------------------------------------------------------- what they do
  /** Call in every tick, before anybody moves. */
  tick(): void {
    const { m } = this, s = m.siege, key = s ? `${s.match} ${s.round} ${s.stage === 'warm'}` : m.phase; if (key !== this.key) { if (this.key !== null) this.clear(); this.key = key; } const set = !!s?.bomb.set; if (set !== this.set) { this.set = set; if (set) this.errands.clear(); }
    if (this.errands.size) { const over = !!s && (s.done || (s.stage === 'ticking' ? s.left : Infinity) < 0); for (const [f, e] of this.errands) if (over || f.dead > 0 || e.by.dead > 0 || e.by.team !== f.team || m.time > e.until || !m.all.includes(e.by) || s?.bomb.by === f || (s?.stage === 'ticking' && s.left < LATE[f.team]!) || (e.what === 'stay' && f.team === ATTACK && s?.stage === 'hunt' && s.left < HURRY)) this.errands.delete(f); }
    if (this.words.length) { const due = this.words.filter((x) => x.at <= m.time); if (due.length) { this.words = this.words.filter((x) => x.at > m.time); for (const { w } of due) if (w.who.dead <= 0) m.utter({ ...w, p: { ...w.who.player.pos } }); } }
  }
  /** What one bot is to do for a person now; null when nobody has asked it for anything. */
  order(f: Fighter): Order | null {
    const e = this.errands.get(f), { m } = this; if (!e) return null; if (e.what === 'stay') return { to: e.p, near: 26, gaze: e.yaw, tilt: e.pitch, work: false, chase: 60, hold: true };
    const b = e.by.player, v = len2D(b.vel); if (b.onGround && m.nav!.find(b.pos, 60)) e.p = { ...b.pos }; const d = flat(f.player.pos, b.pos); if (e.goes ? d < e.gap : d > e.gap + SLACK) e.goes = !e.goes; if (m.time > e.turns) { e.turns = m.time + 1.6; e.yaw = e.by.yaw + e.side; }
    return { to: e.p, near: e.goes ? e.gap : e.gap + SLACK, gaze: e.yaw, work: false, chase: e.what === 'help' ? 600 : 320, quiet: v > 5 && v < QUIET && d < 520 };
  }
}
