/**
 * The mode with the bomb. The attackers bring it to a site and keep it there until it goes off, the defenders hinder them or
 * defuse it. Round after round: whoever falls waits for the next one. In a room every page runs this for the eyes and ears
 * of its player, but only the page that keeps the room decides.
 */
import { BOMB, DT } from '../Config/index.ts';
import type { Site } from '../Maps/types.ts';
import { MASK } from '../Physics/surfaces.ts';
import { DEG, dist, norm, v3, type V3 } from '../Physics/vec.ts';
import { weapon } from '../Weapons/defs.ts';
import type { Fighter } from './fighter.ts';
import type { Match } from './match.ts';

/** Nobody may move yet; the bomb is on its way; it ticks; the round is decided. */
export type Stage = 'ready' | 'hunt' | 'ticking' | 'over';
/** What has decided a round: one side has fallen, the time was up, the bomb has gone off or has been defused. */
export type Cause = 'fallen' | 'time' | 'blown' | 'defused';
export const STAGES: readonly Stage[] = ['ready', 'hunt', 'ticking', 'over'], CAUSES: readonly Cause[] = ['fallen', 'time', 'blown', 'defused'];
export type SiteId = Site['id'];
export interface Bomb { /** Who carries it. */ by: Fighter | null; /** Where it is. */ p: V3; yaw: number; /** It has been planted, and where. */ set: boolean; site: SiteId | null }
/** Somebody plants or defuses it: seconds so far, and seconds that it takes. */
export interface Job { who: Fighter; what: 'plant' | 'defuse'; t: number; of: number }
export type SiegeEvent = { type: 'siege'; stage: Stage; /** At the end of a round: has the side of the player won it? */ ours: boolean | null }
  | { type: 'bomb'; what: 'taken' | 'dropped' | 'planting' | 'planted' | 'defusing' | 'defused' | 'beep' | 'blown'; who: Fighter | null; p: V3; site: SiteId | null };

/** All of it in plain values, for pages that do not decide. */
export interface SiegeState { stage: Stage; left: number; round: number; match: number; wins: [number, number]; flipped: boolean; /** How often everybody has changed sides so far. */ turns: number; lonely: boolean; winner: number; cause: Cause | null; /** Number of the one who carries the bomb, or 0. */ by: number; p: V3; yaw: number; set: boolean; site: SiteId | null }

/** The side that brings the bomb, and the one that waits for it. */
export const ATTACK = 1, DEFEND = 2;
/** Seconds between two beeps, by the share of the time that is left. */
export const beepGap = (left: number): number => 0.14 + 0.96 * Math.max(0, Math.min(1, left)) ** 0.75;

export class Siege {
  stage: Stage = 'ready'; /** Seconds until this stage is over. */ left: number = BOMB.ready; /** Number of the round in this match, from 1 on. */ round = 0; /** How many matches there have been. */ match = 1; /** Rounds that each side has won. */ wins: [number, number] = [0, 0]; /** Both have changed sides already. */ flipped = false; /** How often they have done so since the beginning. */ turns = 0; /** Somebody is still missing, so the match begins anew when they come. */ lonely = false;
  /** The side that has won the last round. */ winner = 0; cause: Cause | null = null; readonly bomb: Bomb = { by: null, p: v3(), yaw: 0, set: false, site: null }; job: Job | null = null;
  private m: Match; /** Whose turn it is to carry the bomb. */ private turn = 0; private beep = 0; /** Most people that each side has had in this round. */ private had: [number, number] = [0, 0]; /** A person has taken part, not only bots. */ private real = false; /** Who has put it down, and for how long they do not get it back. */ private last: Fighter | null = null; private keep = 0; /** Where its carrier has stood firmly last. */ private firm = v3();
  constructor(m: Match) { this.m = m; }

  /** A new match: everybody stays on their side. */
  reset(): void { this.round = 0; this.match++; this.wins = [0, 0]; this.flipped = false; }
  /** Somebody who comes now still takes part in this round. */
  get open(): boolean { return this.stage === 'ready' || (this.lonely && this.stage !== 'over') || (this.stage === 'hunt' && (this.round <= 1 || BOMB.round - this.left < BOMB.fresh)); }
  /** Bots change sides until both have about as many people. */
  balance(): void { for (;;) { const n = [ATTACK, DEFEND].map((t) => this.m.all.filter((f) => f.team === t).length), many = n[0]! > n[1]! ? ATTACK : DEFEND; if (Math.abs(n[0]! - n[1]!) < 2) return; const f = this.m.all.find((o) => o.kind === 'bot' && o.team === many); if (!f) return; turn(f); } }
  /** Everybody stands at home, and a round begins. */
  begin(): void {
    const home = this.m.map.spawns.find((s) => s.team === ATTACK); this.round++; this.winner = 0; this.cause = this.job = this.last = null; this.had = [0, 0]; this.keep = 0; Object.assign(this.bomb, { by: null, p: { ...(home?.pos ?? v3()) }, yaw: home?.yaw ?? 0, set: false, site: null }); this.firm = { ...this.bomb.p }; this.enter('ready', BOMB.ready); if (this.m.decides && this.m.all.every((f) => f.kind !== 'far')) this.hand();
  }
  private enter(stage: Stage, left: number): void { this.stage = stage; this.left = left; this.m.emit({ type: 'siege', stage, ours: stage === 'over' ? this.winner === this.m.me.team : null }); }
  private say(what: Extract<SiegeEvent, { type: 'bomb' }>['what'], who: Fighter | null = null): void { this.m.emit({ type: 'bomb', what, who, p: { ...this.bomb.p }, site: this.bomb.site }); }

  // ---------------------------------------------------------------- who has the bomb
  /** One of the attackers gets it: people in turn, a bot only when there are none. */
  private hand(): void { const mine = this.m.all.filter((f) => f.team === ATTACK && f.dead <= 0), real = mine.filter((f) => f.kind !== 'bot').sort((a, b) => a.id - b.id), f = real.length ? real[this.turn++ % real.length]! : mine.length ? this.m.rng.pick(mine) : null; if (f) this.take(f); }
  private take(f: Fighter): void { this.bomb.by = f; this.firm = { ...f.player.pos }; this.say('taken', f); }
  /** It falls to the ground where its carrier stands, or (`ahead`) is put down in front of them for others. */
  drop(ahead = false): void { const b = this.bomb, f = b.by; if (!f) return; b.by = null; b.p = this.ground(f, ahead); b.yaw = f.yaw; this.last = f; this.keep = BOMB.keep; this.say('dropped', f); }
  /** A place on the ground that others can reach. */
  private ground(f: Fighter, ahead: boolean): V3 {
    const { world, nav } = this.m, p = f.player.pos, firm = f.player.onGround ? p : this.firm, down = (x: number, y: number, z: number): V3 | null => { const t = world.ray(v3(x, y, z), v3(x, y, z - 640), MASK.PLAYER); return t.hit && !t.startSolid && t.end.z > this.m.map.bounds.z0 + 8 ? { ...t.end } : null; }, fits = (q: V3 | null): q is V3 => !!q && (!nav || nav.find(q, 28) !== null);
    if (ahead) { const e = v3(p.x, p.y, p.z + 24), to = this.before(f, e, BOMB.toss), q = down(to.x, to.y, to.z); if (fits(q) && Math.abs(q.z - p.z) < 60) return q; } const under = f.player.onGround ? null : down(p.x, p.y, p.z + 4); return fits(under) ? under : { ...firm };
  }
  /** A point so far ahead of somebody, but not behind a wall. */
  private before(f: Fighter, from: V3, far: number): V3 { const x = Math.cos(f.yaw * DEG), y = Math.sin(f.yaw * DEG), t = this.m.world.ray(from, v3(from.x + x * far, from.y + y * far, from.z), MASK.PLAYER), d = Math.max(0, far * t.fraction - (t.hit ? 8 : 0)); return v3(from.x + x * d, from.y + y * d, from.z); }
  private carried(): void {
    const b = this.bomb, f = b.by; this.keep = Math.max(0, this.keep - DT); if (f) { if (!this.m.all.includes(f) || f.dead > 0) { if (this.m.decides) this.drop(); return; } if (f.player.onGround) this.firm = { ...f.player.pos }; b.p = { ...f.player.pos }; b.yaw = f.yaw; if (f.sheds > 0 && this.m.decides) this.drop(true); return; }
    if (b.set || !this.m.decides) return; const near = this.m.all.filter((o) => o.team === ATTACK && o.dead <= 0 && !(o === this.last && this.keep > 0) && Math.hypot(o.player.pos.x - b.p.x, o.player.pos.y - b.p.y) < BOMB.grab && Math.abs(o.player.pos.z - b.p.z) < 50); if (near.length) this.take(near[0]!);
  }

  // ---------------------------------------------------------------- planting and defusing
  siteAt(p: V3): SiteId | null { return this.m.map.sites.find((s) => p.x >= s.x0 && p.x <= s.x1 && p.y >= s.y0 && p.y <= s.y1 && p.z >= s.z0 - 8 && p.z <= s.z1)?.id ?? null; }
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
    let j = was; if (!j || j.who !== who) { const what = does(who)!; j = this.job = { who, what, t: 0, of: what === 'plant' ? BOMB.plant : BOMB.defuse }; this.late = 0; this.say(what === 'plant' ? 'planting' : 'defusing', who); }
    if ((j.t = Math.min(j.of, j.t + DT)) < j.of - DT / 2) return; this.late += DT; if (!this.m.decides) return; this.job = null; if (j.what === 'plant') this.plant(who); else { this.say('defused', who); this.win(DEFEND, 'defused'); }
  }
  private plant(f: Fighter): void { const b = this.bomb, p = f.player.pos, q = this.before(f, v3(p.x, p.y, p.z + 20), BOMB.ahead), t = this.m.world.ray(q, v3(q.x, q.y, q.z - 44), MASK.PLAYER); Object.assign(b, { by: null, p: t.hit && !t.startSolid ? { ...t.end } : { ...p }, yaw: f.yaw, set: true, site: this.siteAt(p) }); this.beep = 0; this.say('planted', f); this.enter('ticking', BOMB.fuse); }

  // ---------------------------------------------------------------- the round
  /** Everybody has moved. */
  tick(): void {
    if (this.m.phase === 'end') return; this.left = Math.max(0, this.left - DT); const { decides } = this.m;
    if (decides && this.awaited()) return;
    if (this.stage === 'ready') { if (decides && !this.bomb.by && this.left < BOMB.ready - 0.8) this.hand(); this.carried(); if (this.left <= 0) { if (decides) this.lonely = !this.real || !this.standing(ATTACK) || !this.standing(DEFEND); this.enter('hunt', BOMB.round); } return; } if (this.stage === 'over') { if (this.left <= 0 && decides) this.next(); return; }
    for (const t of [ATTACK, DEFEND]) this.had[t - 1] = Math.max(this.had[t - 1]!, this.standing(t)); this.carried(); this.labour(); if (this.stage === 'ticking' && (this.beep -= DT) <= 0 && this.left > 0.1) { this.beep += beepGap(this.left / BOMB.fuse); this.say('beep'); } if (decides) this.judge();
  }
  /** Whoever was missing has come, and the match begins anew. */
  private awaited(): boolean {
    const first = !this.real && this.m.all.some((f) => f.kind !== 'bot' && f.dead <= 0); this.real ||= first; if (this.stage === 'ready' ? !first || this.round <= 1 : this.stage === 'over' || !this.lonely || !this.real || !this.standing(ATTACK) || !this.standing(DEFEND)) return false; this.m.restart(); return true;
  }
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
  private win(side: number, cause: Cause): void { this.winner = side; this.cause = cause; this.job = null; const n = ++this.wins[side - 1]!; this.enter('over', BOMB.shown); if (n >= this.m.rules.goal) this.m.finish(side); }
  // ---------------------------------------------------------------- pages that do not decide
  get state(): SiegeState { const b = this.bomb; return { stage: this.stage, left: this.left, round: this.round, match: this.match, wins: [...this.wins], flipped: this.flipped, turns: this.turns, lonely: this.lonely, winner: this.winner, cause: this.cause, by: b.by?.id ?? 0, p: { ...b.p }, yaw: b.yaw, set: b.set, site: b.site }; }
  /** Takes over how things stand on the page that decides, and tells what is new as if it had happened here. `by`: who carries the bomb there; `first`: nothing was known before. */
  follow(x: SiegeState, by: Fighter | null, first = false): void {
    const b = this.bomb, was = { by: b.by, set: b.set, stage: this.stage }, back = x.stage === 'ready' && was.stage === 'hunt' && x.round === this.round && x.match === this.match && !first, worker = this.job?.who ?? null; for (const k of ['round', 'match', 'flipped', 'turns', 'lonely', 'winner', 'cause'] as const) (this as Record<typeof k, unknown>)[k] = x[k]; this.wins = [...x.wins]; Object.assign(b, { by, yaw: x.yaw, set: x.set, site: x.site }); if (!by) b.p = { ...x.p }; else if (by !== was.by) this.firm = { ...by.player.pos };
    if (first || !x.by) { if (!first && this.told && !x.set) this.say('dropped', was.by); this.told = x.by; } else if (by && this.told !== x.by) { this.told = x.by; this.say('taken', by); }
    if (!first) { if (x.set && !was.set) { this.beep = 0; this.say('planted', was.by ?? worker); } if (x.stage === 'over' && was.stage !== 'over') { if (x.cause === 'blown') this.blow(); else if (x.cause === 'defused') this.say('defused', worker); } }
    if (back) return; if (x.stage !== was.stage) { if (x.stage !== 'hunt') this.job = null; if (first) { this.stage = x.stage; this.left = x.left; } else this.enter(x.stage, x.left); } else if (Math.abs(x.left - this.left) > 0.25) this.left = x.left;
  }

  /** On to the next round. When one side could win with the next one at the earliest, everybody changes sides. */
  private next(): void { if (!this.flipped && this.m.rules.goal > 1 && this.round >= this.m.rules.goal - 1) this.flip(); this.m.renew(); }
  private flip(): void { this.flipped = true; this.turns++; this.wins.reverse(); for (const f of this.m.all) turn(f); }
}
/** Somebody goes to the other side. */
export function turn(f: Fighter): void { if (!f.team) return; f.team = 3 - f.team; f.look = lookOf(f.team); }
export const lookOf = (team: number): Fighter['look'] => (team === ATTACK ? 'att' : 'def');
