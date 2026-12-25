/**
 * The mode with the bomb. The attackers bring it to a site and keep it there until it goes off, the defenders hinder them or
 * defuse it. Round after round: whoever falls waits for the next one. In a room every page runs this for the eyes and ears
 * of its player, but only the page that keeps the room decides.
 */
import { BOMB, DT, MONEY } from '../Config/index.ts';
import type { Site } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { dist, norm, v3, type V3 } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import { rowAfter, sharesOf, wage, type Plan, type Reason } from './economy.ts';
import type { Fighter } from './fighter.ts';
import { partOf, targetOf, type Part } from './format.ts';
import { kindOf, sitesOf, termsOf, type Kind, type Terms } from './terms.ts';
import { before, below } from './loot.ts';
import type { Match } from './match.ts';

/** Nobody may move yet; the bomb is on its way; it ticks; the round is decided; a break before the sides change or an overtime begins; people warm up before the match. */
export type Stage = 'ready' | 'hunt' | 'ticking' | 'over' | 'half' | 'warm';
/** What has decided a round: one side has fallen, the time was up, the bomb has gone off or has been defused. */
export type Cause = 'fallen' | 'time' | 'blown' | 'defused';
export const STAGES: readonly Stage[] = ['ready', 'hunt', 'ticking', 'over', 'half', 'warm'], CAUSES: readonly Cause[] = ['fallen', 'time', 'blown', 'defused'];
export type SiteId = Site['id'];
export interface Bomb { /** Who carries it. */ by: Fighter | null; /** Where it is. */ p: V3; yaw: number; /** It has been planted, and where. */ set: boolean; site: SiteId | null }
/** Which side has won a round, and how. */
export interface Past { side: number; cause: Cause }
/** What somebody was the best of a round for: they have brought down most of the others, or have done it with the bomb. */
export type Feat = 'falls' | 'planted' | 'defused';
export const FEATS: readonly Feat[] = ['falls', 'planted', 'defused'];
export interface Best { /** Number of the person. */ who: number; feat: Feat; /** Falls in this round. */ n: number }
/** A timeout: which side has asked for it, and for how many seconds the clock before the round still stands. */
export interface Rest { side: number; left: number }
/** Somebody plants or defuses it: seconds so far, and seconds that it takes. */
export interface Job { who: Fighter; what: 'plant' | 'defuse'; t: number; of: number }
export type SiegeEvent = { type: 'siege'; stage: Stage; /** At the end of a round: has the side of the player won it? */ ours: boolean | null }
  | { type: 'rest'; side: number }
  | { type: 'bomb'; what: 'taken' | 'dropped' | 'planting' | 'planted' | 'defusing' | 'defused' | 'beep' | 'blown'; who: Fighter | null; p: V3; site: SiteId | null };

/** All of it in plain values, for pages that do not decide. */
export interface SiegeState { stage: Stage; left: number; round: number; match: number; wins: [number, number]; /** How often everybody has changed sides so far. */ turns: number; lonely: boolean; winner: number; cause: Cause | null; /** Number of the one who carries the bomb, or 0. */ by: number; p: V3; yaw: number; set: boolean; site: SiteId | null; losses: [number, number]; pays: [number, number]; past: Past[]; best: Best | null; plans: [Plan | null, Plan | null]; /** Timeouts that each side has left, and the one that runs. */ rests: [number, number]; rest: Rest | null }

/** The side that brings the bomb, and the one that waits for it. */
export const ATTACK = 1, DEFEND = 2;
/** Seconds between two beeps, by the share of the time that is left. */
export const beepGap = (left: number): number => 0.14 + 0.96 * Math.max(0, Math.min(1, left)) ** 0.75;

export class Siege {
  stage: Stage = 'ready'; /** Seconds until this stage is over. */ left: number; /** Number of the round in this match, from 1 on. */ round = 0; /** How many matches there have been. */ match = 1; /** Rounds that each side has won. */ wins: [number, number] = [0, 0]; /** How often everybody has changed sides since the beginning. */ turns = 0; /** Somebody is still missing, so the match begins anew when they come. */ lonely = false;
  /** Steps of the row of lost rounds of each side. */ losses: [number, number] = [MONEY.lossFirst, MONEY.lossFirst]; /** What the last round was worth to each side. */ pays: [number, number] = [0, 0]; /** All rounds of this match, seen from the sides on which people are now. */ past: Past[] = []; /** The best of the last round. */ best: Best | null = null; /** Falls that everybody has brought about in this round. */ readonly tally = new Map<number, number>();
  /** What each side has agreed on for this round, as far as it is known here. */ plans: [Plan | null, Plan | null] = [null, null]; /** Timeouts that each side has left. */ rests: [number, number] = [BOMB.rests, BOMB.rests]; /** The one that runs now. */ rest: Rest | null = null;
  /** The side that has won the last round. */ winner = 0; cause: Cause | null = null; readonly bomb: Bomb = { by: null, p: v3(), yaw: 0, set: false, site: null }; job: Job | null = null;
  private m: Match; /** Whose turn it is to carry the bomb. */ private turn = 0; private beep = 0; /** Most people that each side has had in this round. */ private had: [number, number] = [0, 0]; /** A person has taken part, not only bots. */ private real = false; /** Who has put it down, and for how long they do not get it back. */ private last: Fighter | null = null; private keep = 0; /** Where its carrier has stood firmly last. */ private firm = v3(); /** The round for which everybody here has been paid. */ private paid = 0; /** Who has planted or defused the bomb. */ private hands = 0;
  constructor(m: Match) { this.m = m; this.left = this.terms.ready; if (m.rules.warm) { this.stage = 'warm'; this.left = m.warmth; } }
  get kind(): Kind { return kindOf(this.m.rules); }
  /** The numbers of this kind of a match. */
  get terms(): Terms { return termsOf(this.m.rules); }
  /** Where the bomb may be planted. */
  get sites(): readonly Site[] { return sitesOf(this.m.map, this.m.rules); }

  /** A new match: everybody stays on their side. */
  reset(): void { this.round = 0; this.match++; this.wins = [0, 0]; this.past = []; this.losses = [MONEY.lossFirst, MONEY.lossFirst]; this.rests = [BOMB.rests, BOMB.rests]; }
  /** Somebody who comes now still takes part in this round. */
  get open(): boolean { return this.stage === 'ready' || this.stage === 'warm' || (this.lonely && !this.done) || (this.stage === 'hunt' && (this.round <= 1 || this.terms.round - this.left < BOMB.fresh)); }
  /** Bots change sides until both have about as many people. */
  balance(): void { for (;;) { const n = [ATTACK, DEFEND].map((t) => this.m.all.filter((f) => f.team === t).length), many = n[0]! > n[1]! ? ATTACK : DEFEND; if (Math.abs(n[0]! - n[1]!) < 2) return; const f = this.m.all.find((o) => o.kind === 'bot' && o.team === many); if (!f) return; this.m.swap(f); } }
  /** Everybody stands at home, and a round begins. */
  begin(): void {
    const home = this.m.map.spawns.find((s) => s.team === ATTACK); this.round++; this.winner = this.hands = 0; this.cause = this.job = this.last = this.best = this.rest = null; this.plans = [null, null]; this.tally.clear(); this.had = [0, 0]; this.keep = 0; Object.assign(this.bomb, { by: null, p: { ...(home?.pos ?? v3()) }, yaw: home?.yaw ?? 0, set: false, site: null }); this.firm = { ...this.bomb.p }; this.enter('ready', this.terms.ready); if (this.m.decides && this.m.all.every((f) => f.kind !== 'far')) this.hand();
  }
  private enter(stage: Stage, left: number): void { this.stage = stage; this.left = left; if (stage === 'half') for (const f of this.m.all) f.ready = false; this.m.emit({ type: 'siege', stage, ours: stage === 'over' ? this.winner === this.m.me.team : null }); }
  private say(what: Extract<SiegeEvent, { type: 'bomb' }>['what'], who: Fighter | null = null): void { this.m.emit({ type: 'bomb', what, who, p: { ...this.bomb.p }, site: this.bomb.site }); }

  // ---------------------------------------------------------------- money
  /** The stall is open for somebody: before a round and a little after it has begun, at home; before the match everywhere. */
  sells(f: Fighter): boolean { const p = f.player.pos; return f.dead <= 0 && this.trade > 0 && this.m.phase === 'play' && (this.stage === 'warm' || this.m.map.buyZones.some((z) => z.team === f.team && p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1 && p.z >= z.z0 - 8 && p.z <= z.z1)); }
  /** Seconds for which it stays open. */
  get trade(): number { const { open, round } = this.terms; return this.stage === 'warm' ? this.left : this.stage === 'ready' ? this.left + open + (this.rest?.left ?? 0) : this.stage === 'hunt' ? Math.max(0, open - (round - this.left)) : 0; }
  /** The half to which this round belongs, or the half of an overtime. */
  get part(): Part { return partOf(this.round, this.m.rules.goal, this.kind); }
  /** Rounds with which a side has won the match. */
  get target(): number { return targetOf(this.round, this.m.rules.goal, this.kind); }
  /** Nobody can move, buy nothing but before a round, or be hurt. */
  get still(): boolean { return this.stage === 'ready' || this.stage === 'half'; }
  /** The clock stands. In the warm-up it waits for a second person, if whoever is there does not want to begin without them; where only people play it also waits as long as one side has nobody. */
  get waits(): boolean { return this.stage === 'warm' ? this.m.vacant || (this.m.awaits && !this.eager()) : this.stage === 'ready' && this.m.vacant; }
  /** The round is decided. */
  get done(): boolean { return this.stage === 'over' || this.stage === 'half'; }
  /** There is no round to save for: everybody begins anew after this one, or it may end the match. */
  get final(): boolean { const { target } = this; return this.wins.some((n) => n >= target - 1) || this.round >= this.part.last; }
  /** The first round of a half, in which everybody has only a pistol. */
  get fresh(): boolean { const { part } = this; return !part.extra && this.round <= part.first; }
  /** Somebody has brought somebody else down. */
  note(by: Fighter): void { if (!this.done) this.tally.set(by.id, (this.tally.get(by.id) ?? 0) + 1); }
  private reward(f: Fighter | null, sum: number, why: Reason): void { if (!f || f.kind === 'far') return; const had = f.money; f.money = Math.min(this.terms.most, had + sum); if (f.money > had || !sum) this.m.emit({ type: 'paid', who: f, sum: f.money - had, why }); }
  /** Everybody who is played here gets what the last round was worth, once. */
  private pay(): void { const key = this.match * 1000 + this.round; if (this.paid === key) return; this.paid = key; for (const f of this.m.all) if (f.team === ATTACK && this.winner === DEFEND && this.cause === 'time' && f.dead <= 0) this.reward(f, 0, 'late'); else if (f.team) for (const x of sharesOf(f.team, this.winner, this.cause!, this.pays[f.team - 1]!)) this.reward(f, x.sum, x.why); if (this.best) for (const f of this.m.all) if (f.id === this.best.who && f.kind !== 'far') f.stars++; }
  /** Who has done most for the side that has won. */
  private choose(): Best | null {
    const mine = this.m.all.filter((f) => f.team === this.winner), falls = (f: Fighter): number => this.tally.get(f.id) ?? 0, hand = mine.find((f) => f.id === this.hands), feat: Feat | null = this.cause === 'blown' ? 'planted' : this.cause === 'defused' ? 'defused' : null;
    if (hand && feat) return { who: hand.id, feat, n: falls(hand) }; const f = mine.sort((a, b) => falls(b) - falls(a) || b.dealt - a.dealt)[0]; return f && falls(f) ? { who: f.id, feat: 'falls', n: falls(f) } : null;
  }

  // ---------------------------------------------------------------- who has the bomb
  /** One of the attackers gets it: people in turn, a bot only when there are none. */
  private hand(): void { const mine = this.m.all.filter((f) => f.team === ATTACK && f.dead <= 0), real = mine.filter((f) => f.kind !== 'bot').sort((a, b) => a.id - b.id), f = real.length ? real[this.turn++ % real.length]! : mine.length ? this.m.rng.pick(mine) : null; if (f) this.take(f); }
  /** Before a round somebody gets it as soon as every page has said who stands: a person if there is one, and somebody else at once when its carrier has gone. */
  deal(): void { const { by } = this.bomb, { all } = this.m, gone = !!by && !all.includes(by); if (gone) this.bomb.by = null; if (gone || (this.left < this.terms.ready - 0.8 && (!by || (by.kind === 'bot' && all.some((f) => f.kind !== 'bot' && f.team === ATTACK && f.dead <= 0))))) this.hand(); }
  private take(f: Fighter): void { this.bomb.by = f; this.firm = { ...f.player.pos }; this.say('taken', f); }
  /** It falls to the ground where its carrier stands, or (`ahead`) is put down in front of them for others. */
  drop(ahead = false): void { const b = this.bomb, f = b.by; if (!f) return; b.by = null; b.p = this.ground(f, ahead); b.yaw = f.yaw; this.last = f; this.keep = BOMB.keep; this.say('dropped', f); }
  /** A place on the ground that others can reach. */
  private ground(f: Fighter, ahead: boolean): V3 {
    const p = f.player.pos, firm = f.player.onGround ? p : this.firm; if (ahead) { const q = below(this.m, before(this.m, f, v3(p.x, p.y, p.z + 24), BOMB.toss)); if (q && Math.abs(q.z - p.z) < 60) return q; } return (f.player.onGround ? null : below(this.m, v3(p.x, p.y, p.z + 4))) ?? { ...firm };
  }
  private carried(): void {
    const b = this.bomb, f = b.by; this.keep = Math.max(0, this.keep - DT); if (f) { if (!this.m.all.includes(f) || f.dead > 0) { if (this.m.decides) this.drop(); return; } if (f.player.onGround) this.firm = { ...f.player.pos }; b.p = { ...f.player.pos }; b.yaw = f.yaw; if (f.sheds > 0 && this.m.decides) this.drop(true); return; }
    if (b.set || !this.m.decides || (this.stage === 'ready' && !this.last)) return; /* before a round it is handed out */ const near = this.m.all.filter((o) => o.team === ATTACK && o.dead <= 0 && !(o === this.last && this.keep > 0) && Math.hypot(o.player.pos.x - b.p.x, o.player.pos.y - b.p.y) < BOMB.grab && Math.abs(o.player.pos.z - b.p.z) < 50); if (near.length) this.take(near[0]!);
  }

  // ---------------------------------------------------------------- planting and defusing
  siteAt(p: V3): SiteId | null { return this.sites.find((s) => p.x >= s.x0 && p.x <= s.x1 && p.y >= s.y0 && p.y <= s.y1 && p.z >= s.z0 - 8 && p.z <= s.z1)?.id ?? null; }
  /** What somebody could do with the bomb where they stand. */
  may(f: Fighter): Job['what'] | null {
    const b = this.bomb, p = f.player.pos; if (f.dead > 0 || !f.player.onGround) return null; if (this.stage === 'hunt') return b.by === f && this.siteAt(p) ? 'plant' : null;
    return this.stage === 'ticking' && f.team === DEFEND && Math.hypot(p.x - b.p.x, p.y - b.p.y) < BOMB.reach && Math.abs(p.z - b.p.z) < 60 ? 'defuse' : null;
  }
  /** Does the key that somebody holds do something? Whoever has finished waits a moment for the word of the page that decides. */
  works(f: Fighter, key: boolean): boolean { const j = this.job; return this.may(f) !== null && (key || (f.works && j?.who === f && j.t >= j.of && !this.m.decides && this.late < 1)); }
  /** Seconds for which finished work has been waiting. */ private late = 0; /** The number of the last carrier who has been told of. */ private told = 0;
  private labour(): void {
    const does = (f: Fighter): Job['what'] | null => (f.works ? this.may(f) : null), was = this.job, who = was && does(was.who) === was.what ? was.who : this.m.all.find((f) => does(f)) ?? null; if (!who) { this.job = null; return; }
    let j = was; if (!j || j.who !== who) { const what = does(who)!; j = this.job = { who, what, t: 0, of: what === 'plant' ? BOMB.plant : who.tools ? BOMB.tools : BOMB.defuse }; this.late = 0; this.say(what === 'plant' ? 'planting' : 'defusing', who); }
    if ((j.t = Math.min(j.of, j.t + DT)) < j.of - DT / 2) return; this.late += DT; if (!this.m.decides) return; this.job = null; if (j.what === 'plant') this.plant(who); else { this.hands = who.id; this.reward(who, MONEY.hand, 'hand'); this.say('defused', who); this.win(DEFEND, 'defused'); }
  }
  private plant(f: Fighter): void { const b = this.bomb, p = f.player.pos, q = before(this.m, f, v3(p.x, p.y, p.z + 20), BOMB.ahead), t = this.m.world.ray(q, v3(q.x, q.y, q.z - 44), MASK.PLAYER); Object.assign(b, { by: null, p: t.hit && !t.startSolid ? { ...t.end } : { ...p }, yaw: f.yaw, set: true, site: this.siteAt(p) }); this.beep = 0; this.hands = f.id; this.reward(f, MONEY.hand, 'hand'); this.say('planted', f); this.enter('ticking', BOMB.fuse); }

  // ---------------------------------------------------------------- the round
  /** Everybody has moved. */
  tick(): void {
    const { m } = this, { decides } = m; if (m.phase === 'end') return; for (const f of m.all) if (f.asks && f.kind !== 'far' && (this.stage === 'warm' || !this.rests[f.team - 1])) f.asks = false; if (this.stage === 'warm') { this.warm(); return; } if (this.stage === 'ready' && (this.paused() || this.waits)) { if (decides) this.deal(); return; } this.left = Math.max(0, this.left - DT);
    if (decides && this.awaited()) return;
    if (this.stage === 'ready') { if (decides && this.left > BOMB.prompt && this.eager()) this.left = BOMB.prompt; if (decides) this.deal(); this.carried(); if (this.left <= 0) { if (decides) this.lonely = !this.real || !this.standing(ATTACK) || !this.standing(DEFEND); this.enter('hunt', this.terms.round); } return; }
    if (this.stage === 'over') { if (this.left <= 0 && decides) { if (this.round >= this.part.last) this.enter('half', BOMB.half); else this.next(); } return; } if (this.stage === 'half') { if (decides && this.left > BOMB.prompt && this.left < BOMB.half - 1 && this.eager()) this.left = BOMB.prompt; if (this.left <= 0 && decides) this.next(); return; }
    for (const t of [ATTACK, DEFEND]) this.had[t - 1] = Math.max(this.had[t - 1]!, this.standing(t)); this.carried(); this.labour(); if (this.stage === 'ticking' && (this.beep -= DT) <= 0 && this.left > 0.1) { this.beep += beepGap(this.left / BOMB.fuse); this.say('beep'); } if (decides) this.judge();
  }
  /** Before the match everybody runs and shoots as they like, with money for everything, and nothing counts. In a room the clock waits for a second person, unless whoever is there wants to begin. */
  private warm(): void {
    const { m } = this, eager = this.eager(); this.real ||= m.takers.length > 0; for (const f of m.all) if (f.kind !== 'far') f.money = this.terms.most; if (this.waits) return; this.left = Math.max(0, this.left - DT); if (!m.decides) return; if (eager && this.left > BOMB.prompt) this.left = BOMB.prompt; if (this.left <= 0) m.restart();
  }
  /** Before a round more than half of the people of a side can stop the clock for a while. True as long as it stands. */
  private paused(): boolean {
    const { m, rest } = this; if (rest) { rest.left = Math.max(0, rest.left - DT); if (m.decides && (rest.left <= 0 || (rest.left < BOMB.rest - 1 && this.eager()))) this.rest = null; return this.rest !== null; } if (!m.decides) return false;
    const side = [ATTACK, DEFEND].find((t) => { const l = m.takers.filter((f) => f.team === t); return this.rests[t - 1]! > 0 && l.filter((f) => f.asks).length * 2 > l.length; }); if (!side) return false; this.rests[side - 1]!--; this.stop({ side, left: BOMB.rest }); return true;
  }
  /** A timeout begins, and whoever was ready is asked again. */
  private stop(x: Rest): void { this.rest = x; for (const f of this.m.all) if (f.kind !== 'far') { f.ready = false; if (f.team === x.side) f.asks = false; } this.m.emit({ type: 'rest', side: x.side }); }
  /** All people who take part are ready to go on; in the break and before the match those who have fallen are asked too. */
  private eager(): boolean { const l = this.m.takers.filter((f) => f.dead <= 0 || this.stage === 'half' || this.stage === 'warm'); return l.length > 0 && l.every((f) => f.ready); }
  /** Whoever was missing has come, and the match begins anew. */
  private awaited(): boolean {
    const first = !this.real && this.m.all.some((f) => f.kind !== 'bot' && f.dead <= 0); this.real ||= first; if (this.stage === 'ready' ? !first || this.round <= 1 : this.done || !this.lonely || !this.real || !this.standing(ATTACK) || !this.standing(DEFEND)) return false; this.m.restart(); return true;
  }
  /** Who has planted or defused the bomb in this round. */
  get deed(): Fighter | null { return this.m.all.find((f) => f.id === this.hands) ?? null; }
  /** How many of a side are on their feet. */
  standing(team: number): number { return this.m.all.filter((f) => f.team === team && f.dead <= 0).length; }
  private judge(): void {
    const lost = (t: number): boolean => this.had[t - 1]! > 0 && !this.standing(t);
    if (this.stage === 'ticking') { if (this.left <= 0) { this.blow(); this.win(ATTACK, 'blown'); } else if (lost(DEFEND)) this.win(ATTACK, 'fallen'); } else if (this.stage === 'hunt') { if (lost(ATTACK)) this.win(DEFEND, 'fallen'); else if (lost(DEFEND)) this.win(ATTACK, 'fallen'); else if (this.left <= 0) this.win(DEFEND, 'time'); }
  }
  /** The bomb goes off. Everybody who is played here and near it is hurt. */
  private blow(): void {
    const b = this.bomb, w = weapon('resonator'), s = BOMB.blast / 3; this.say('blown'); this.m.arena.blast(b.p, BOMB.blast * 0.7);
    for (const f of this.m.all) { const p = f.player.pos, d = dist(p, b.p), harm = d < BOMB.blast ? Math.round(w.damage * Math.exp((-d * d) / (2 * s * s))) : 0; if (f.kind !== 'far' && harm > 0) this.m.hurt(f, harm, null, 'chest', w, norm(v3(p.x - b.p.x, p.y - b.p.y, Math.max(60, d * 0.6))), b.p); }
  }
  private win(side: number, cause: Cause): void {
    const planted = this.bomb.set; this.winner = side; this.cause = cause; this.job = null; const n = ++this.wins[side - 1]!; this.past.push({ side, cause }); this.pays = [ATTACK, DEFEND].map((t) => wage({ side: t, winner: side, cause, planted, losses: this.losses[t - 1]!, alive: false, falls: Math.max(0, this.had[0]! - this.standing(ATTACK)) })) as [number, number]; this.losses = [ATTACK, DEFEND].map((t) => rowAfter(this.losses[t - 1]!, t === side)) as [number, number]; this.best = this.choose(); this.pay(); this.enter('over', BOMB.shown); if (n >= this.target) this.m.finish(side);
  }
  // ---------------------------------------------------------------- pages that do not decide
  get state(): SiegeState { const b = this.bomb; return { stage: this.stage, left: this.left, round: this.round, match: this.match, wins: [...this.wins], turns: this.turns, lonely: this.lonely, winner: this.winner, cause: this.cause, by: b.by?.id ?? 0, p: { ...b.p }, yaw: b.yaw, set: b.set, site: b.site, losses: [...this.losses], pays: [...this.pays], past: this.past.map((x) => ({ ...x })), best: this.best && { ...this.best }, plans: [...this.plans], rests: [...this.rests], rest: this.rest && { ...this.rest } }; }
  /** Before this page goes on to the next round: whoever has missed the end of the last one is paid now. */
  settle(x: SiegeState): void { const p = x.past[this.round - 1]; if (!p || x.match !== this.match || x.round !== this.round + 1 || x.turns !== this.turns) return; this.pays = [...x.pays]; this.winner = p.side; this.cause = p.cause; this.best = null; this.pay(); }
  /** Takes over how things stand on the page that decides, and tells what is new as if it had happened here. `by`: who carries the bomb there; `first`: nothing was known before. */
  follow(x: SiegeState, by: Fighter | null, first = false): void {
    const b = this.bomb, was = { by: b.by, set: b.set, stage: this.stage }, back = x.stage === 'ready' && was.stage === 'hunt' && x.round === this.round && x.match === this.match && !x.rest && !first, worker = this.job?.who ?? null; for (const k of ['round', 'match', 'turns', 'lonely', 'winner', 'cause'] as const) (this as Record<typeof k, unknown>)[k] = x[k]; if (x.round > 1 && !x.lonely) this.real = true; this.wins = [...x.wins]; this.losses = [...x.losses]; this.pays = [...x.pays]; this.past = x.past.map((o) => ({ ...o })); this.best = x.best && { ...x.best }; this.plans = [...x.plans]; this.rests = [...x.rests]; const { rest } = x, runs = this.rest; if (!rest) this.rest = null; else if (first) this.rest = { ...rest }; else if (!runs || runs.side !== rest.side || rest.left > runs.left + 1) this.stop({ ...rest }); else if (Math.abs(rest.left - runs.left) > 0.25) runs.left = rest.left; Object.assign(b, { by, yaw: x.yaw, set: x.set, site: x.site }); if (!by) b.p = { ...x.p }; else if (by !== was.by) this.firm = { ...by.player.pos };
    if (first || !x.by) { if (!first && this.told && !x.set) this.say('dropped', was.by); this.told = x.by; } else if (by && this.told !== x.by) { this.told = x.by; this.say('taken', by); }
    if (!first) { if (x.set && !was.set) { const f = was.by ?? worker; this.beep = 0; this.hands = f?.id ?? 0; this.reward(f, MONEY.hand, 'hand'); this.say('planted', f); } if (x.stage === 'over' && was.stage !== 'over') { if (x.cause === 'blown') this.blow(); else if (x.cause === 'defused') { this.reward(worker, MONEY.hand, 'hand'); this.say('defused', worker); } this.pay(); } } else if (x.stage === 'over') this.paid = x.match * 1000 + x.round;
    if (back) return; if (x.stage !== was.stage) { if (x.stage !== 'hunt') this.job = null; if (first) { this.stage = x.stage; this.left = x.left; } else this.enter(x.stage, x.left); } else if (Math.abs(x.left - this.left) > 0.25) this.left = x.left;
  }

  /** On to the next round, perhaps to another half. */
  private next(): void { const part = partOf(this.round + 1, this.m.rules.goal, this.kind); if (part.first > this.round) this.cross(part); this.m.renew(); }
  /** Everybody begins anew, in every second half on the other side. */
  private cross(part: Part): void { if (part.turn) { this.turns++; this.wins.reverse(); this.rests.reverse(); for (const x of this.past) x.side = 3 - x.side; for (const f of this.m.all) turn(f); } this.losses = [MONEY.lossFirst, MONEY.lossFirst]; this.m.anew(startOf(part, this.terms)); }
}
/** What everybody has at the beginning of a half. */
export const startOf = (part: Part, t: Terms): number => (part.extra ? t.last : t.start);
/** Somebody goes to the other side. */
export function turn(f: Fighter): void { if (!f.team) return; f.team = 3 - f.team; f.look = lookOf(f.team); }
export const lookOf = (team: number): Fighter['look'] => (team === ATTACK ? 'att' : 'def');
