/**
 * What the bots of a match have agreed on. Each side knows what its own have seen and remembers how the others play. The
 * attackers choose a site, a way and a manner; the defenders share out the town, come to each other's help and take a site back.
 * A person who carries the bomb is followed. Every bot asks for its own part, see mission.ts.
 */
import { BOMB } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import type { Call } from '../Game/session.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import { clamp, DEG, dist, v3, type V3 } from '../Physics/vec.ts';
import { inHand, usable } from '../Weapons/arms.ts';
import { LEVELS, type Skill } from './brain.ts';
import { purseOf } from './buyer.ts';
import { groundOf, otherSite, SITE_IDS, type Ground, type Lane, type Post, type SiteId } from './ground.ts';
import { Memory, zonesFor, type Zone } from './memory.ts';
import { Talk } from './talk.ts';
import type { Plan as Budget } from '../Game/economy.ts';
import { bestOf, Book, coversSight, kindOf, placeKey, sightsOf, wayKey, type Kind, type Line, type Sight } from './throws.ts';

/** How an attack is made: look about first and then decide, run in at once, wait for each other and go in behind smoke, come from two sides, or make noise at the other site before that. */
export type Style = 'spread' | 'rush' | 'storm' | 'split' | 'feint';
export const STYLES: readonly Style[] = ['spread', 'rush', 'storm', 'split', 'feint'];

/** Seconds that a bot takes from a place `d` HU away, about. */
const PACE = 215;
export const eta = (d: number): number => d / PACE;
/** With so many seconds left everybody goes for a site, wherever they are. */
export const HURRY = 34;
/** So near to the bomb defenders meet before they go for it together, along the ways, HU. */
export const MEET = 1050;
/** So near to a site somebody counts as being there, HU. */
const THERE = 1150;
/** Eyes above the feet of somebody who stands at a post; the bomb is seen a little above the ground. */
const EYE = 60, LID = 9;
/** Seconds after which somebody says what is done with the money of a round, and how. */
const MONEYED = 1.6, KINDS: Readonly<Partial<Record<Budget, Call>>> = { eco: 'eco', force: 'force', full: 'buy', last: 'buy' };
const flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y), eye = (p: V3): V3 => v3(p.x, p.y, p.z + EYE);

/** Somebody throws something at a certain time. */
export interface Task { readonly line: Line; readonly by: Fighter; readonly at: number; state: 'open' | 'done' }
/** Seconds after which nobody waits for a throw any more. */
const STALE = 7;

/** What is known about throws in a town: for each way of the attackers, and for each place to hold. */
const BOOKS = new WeakMap<Ground, { ways: Map<Lane, Book>; places: Map<string, Book> }>(), NOTHING = new Book();
const WATCHES = new WeakMap<Lane, Set<Post>>();
const MEMORIES = new WeakMap<Siege, [Memory, Memory]>();
/** What the people who are on this side now remember of the others. It stays with them when they change sides. */
export function memoryOf(s: Siege, team: number): Memory { let l = MEMORIES.get(s); if (!l) MEMORIES.set(s, (l = [new Memory(), new Memory()])); return l[(team + s.turns) % 2]!; }
export const hasKind = (f: Fighter, k: Kind): boolean => f.arms.items.some((i) => usable(i) && kindOf(i.w) === k);

/** Where somebody looks, degrees. */
export interface Look { yaw: number; pitch: number }

export class Plan {
  readonly m: Match; readonly s: Siege; readonly ground: Ground; readonly rng: Rng; readonly att: Attack; readonly def: Defence; readonly talk: Readonly<Record<number, Talk>> = { [ATTACK]: new Talk(), [DEFEND]: new Talk() }; tasks: Task[] = [];
  /** Who fetches the bomb that lies about, or defuses the one that ticks. */ chosen: Fighter | null = null; /** Where each bot stands or goes, so that no two go to the same place. */ readonly taken = new Map<Fighter, V3>(); /** The defenders are together and go for the bomb that ticks. */ storm = false;
  /** Posts from which one sees the bomb. */ views: { p: V3; yaw: number }[] = []; /** What each side remembers, in this round. */ mem: Readonly<Record<number, Memory>>;
  private key = ''; private seen = -1; private odd = 0; /** Second of the round at which everybody has last looked. */ private clock = 0; private turns = 0; private stood = new Set<Fighter>(); /** Way from the bomb to everywhere. */ private ways: Float64Array | null = null; private lies = v3(1e9); private toSite: Record<SiteId, Float64Array | null> = { A: null, B: null }; private said = new Map<string, number>(); private spoke: Record<number, number> = { [ATTACK]: -9, [DEFEND]: -9 }; /** It has been said what is done with the money. */ private counted = false;

  constructor(m: Match, s: Siege) { this.m = m; this.s = s; this.rng = new Rng(m.rng.int(1, 1e9)); this.ground = groundOf(m.map, m.nav!, m.world); this.mem = { [ATTACK]: memoryOf(s, ATTACK), [DEFEND]: memoryOf(s, DEFEND) }; this.att = new Attack(this); this.def = new Defence(this); }
  get skill(): Skill { return LEVELS[clamp(this.m.rules.level, 0, LEVELS.length - 1)]!; }
  /** Seconds since everybody may move. */
  get passed(): number { return this.s.stage === 'ready' ? 0 : this.s.terms.round - this.s.left; }
  /** How much time a round has, as a share of a usual one. */
  get pace(): number { return this.s.terms.round / BOMB.round; }
  /** The only site in use; null when there are two. */
  get lone(): SiteId | null { const { sites } = this.s; return sites.length === 1 ? sites[0]!.id : null; }
  /** Is this site in use? */
  uses(id: SiteId): boolean { return (this.lone ?? id) === id; }
  /** The bots of a side that stand and are not needed by a person for something else. */
  bots(team: number): Fighter[] { return this.m.people.filter((f) => f.kind === 'bot' && f.team === team && f.dead <= 0 && !this.m.orders.busy(f)); }

  /** Looks at how things are; often enough when it is done a few times a second. */
  refresh(): this {
    const { m, s } = this, key = `${s.match} ${s.round}`; if (key !== this.key) { if (this.key) this.learn(); this.key = key; this.begin(); } if (m.time - this.seen < 0.2 && m.time >= this.seen) return this; this.seen = m.time;
    const b = s.bomb, by = b.by; if (s.stage === 'hunt') this.clock = this.passed; if (b.set && b.site) this.att.sets(b.site, this.clock); if (!by && flat(b.p, this.lies) > 30) { this.lies = { ...b.p }; this.ways = m.nav!.distances(b.p); this.chosen = null; if (b.set) this.look(); } if (by) this.chosen = null; else this.choose(); if (b.set && !this.storm) this.gather();
    this.tasks = this.tasks.filter((t) => t.state === 'open' && t.by.dead <= 0 && m.time < t.at + STALE); if (s.stage === 'hunt') { const ahead = by && by.kind !== 'bot' ? by : this.m.orders.head(ATTACK); if (ahead) this.follow(ahead); this.att.refresh(); this.def.refresh(); } else if (s.stage === 'ready' && !this.counted && s.left < s.terms.ready - (MONEYED * s.terms.ready) / BOMB.ready) { this.counted = true; for (const t of [ATTACK, DEFEND]) { const l = this.bots(t), p = l.length ? purseOf(m, t) : null, w = p && !p.turn ? KINDS[p.plan] : null; if (w) this.say(this.rng.pick(l), w, null); } } return this;
  }
  private begin(): void { const { s } = this; this.turns = s.turns; this.mem = { [ATTACK]: memoryOf(s, ATTACK), [DEFEND]: memoryOf(s, DEFEND) }; this.chosen = null; this.taken.clear(); this.tasks = []; this.storm = false; this.views = []; this.lies = v3(1e9); this.said.clear(); this.counted = false; this.talk[ATTACK]!.clear(); this.talk[DEFEND]!.clear(); this.stood = new Set(this.m.all.filter((f) => f.dead <= 0)); this.def.begin(); this.att.begin(); }
  /** What the last round has shown. Its winner is written down for the sides on which people are now. */
  private learn(): void {
    const { s, att, def } = this, last = s.past.at(-1); if (!last) return; const won = (s.turns !== this.turns ? 3 - last.side : last.side) === ATTACK, set = att.planted, hit = def.hit, site = set ? { id: set.id, at: hit?.id === set.id ? Math.min(hit.at, set.at) : set.at } : hit, a = this.mem[ATTACK]!, d = this.mem[DEFEND]!;
    if (site) d.came(site.id, site.at, eta(this.ground.lanes[site.id][0]?.gateAt ?? 2200)); for (const id of SITE_IDS) if (att.near[id]) a.stood(id, att.met[id].size); a.tried(`${att.style} ${att.target}`, won); a.fade(); d.fade();
  }

  // ---------------------------------------------------------------- what is said
  siteOf(p: V3): SiteId | null { let id: SiteId | null = null, near = THERE; for (const s of this.s.sites) { const d = Math.hypot(p.x - (s.x0 + s.x1) / 2, p.y - (s.y0 + s.y1) / 2); if (d < near && Math.abs(p.z - s.z0) < 300) { near = d; id = s.id; } } return id; }
  /** Somebody has seen somebody of the other side; `silent`: they have said so themselves. */
  report(f: Fighter, o: Fighter, silent = false): void {
    const { s, m } = this, p = o.player.pos, site = this.siteOf(p), bomb = s.bomb.by === o; if (s.stage !== 'hunt' && s.stage !== 'ticking') return; this.talk[f.team]!.tell(o, p, m.time, site, bomb); if (Math.hypot(o.player.vel.x, o.player.vel.y) < 60) this.mem[f.team]!.saw(p); if (s.stage !== 'hunt') return;
    if (!site) return; if (f.team === DEFEND) this.def.hits(site); else this.att.met[site].add(o); if (silent) return; if (bomb && f.team === DEFEND) this.say(f, 'bomb', site); else this.say(f, 'seen', site, this.talk[f.team]!.count(site, m.time));
  }
  /** A person has only said that others are near a place, or the bomb. */
  hint(team: number, p: V3, bomb: boolean): void { const id = this.siteOf(p); if (!id) return; this.talk[team]!.hint(id, this.m.time, bomb); if (team === DEFEND && this.s.stage === 'hunt') this.def.hits(id); }
  /** Somebody has heard steps or shots of the other side near them; that is told only by those who play well together. */
  noise(f: Fighter, o: Fighter, p: V3): void { const { wits } = this.skill; if (wits < 0.3 || (this.odd++ % 4) / 4 > wits - 0.1) return; const id = this.siteOf(p); this.talk[f.team]!.tell(o, p, this.m.time, id, false); if (f.team === DEFEND && id) this.def.hits(id); }
  /** One of a side has fallen: where, and from where they were hit. */
  fell(o: Fighter, by: Fighter | null): void { if (!this.stood.delete(o) || !o.team) return; const { m } = this, p = o.player.pos, site = this.siteOf(p); this.talk[o.team]!.falls.push({ p: { ...p }, at: m.time, site }); this.mem[o.team]!.fell(p); if (by && by.team && by.team !== o.team) { this.mem[o.team]!.saw(by.player.pos); if (this.s.stage === 'hunt') { const at = this.siteOf(by.player.pos); if (o.team === ATTACK && at) this.att.met[at].add(by); else if (o.team === DEFEND && at) this.def.hits(at); } } }
  /** Somebody else has just said it. */
  hush(team: number, what: Call, site: SiteId | null, n = 0): void { this.said.set(`${team} ${what} ${site ?? ''} ${n}`, this.m.time); }
  /** Calls something out to the others, but not all the time. */
  say(who: Fighter, what: Call, site: SiteId | null, n = 0): void { const t = this.m.time, k = `${who.team} ${what} ${site ?? ''} ${n}`; if (t - (this.said.get(k) ?? -99) < 9 || t - this.spoke[who.team]! < 0.8) return; this.said.set(k, t); this.spoke[who.team] = t; this.m.utter({ who, what, site, n, p: { ...who.player.pos } }); }

  // ---------------------------------------------------------------- throws
  private books(): { ways: Map<Lane, Book>; places: Map<string, Book> } {
    let b = BOOKS.get(this.ground); if (b) return b; const d = this.m.nav?.drills; b = { ways: new Map(), places: new Map(Object.entries(d?.places ?? {}).map(([k, rows]) => [k, Book.read(rows)])) }; for (const id of SITE_IDS) this.ground.lanes[id].forEach((l, i) => { const rows = d?.ways[wayKey(id, i)]; if (rows) b!.ways.set(l, Book.read(rows)); }); BOOKS.set(this.ground, b); return b;
  }
  book(l: Lane): Book { return this.books().ways.get(l) ?? NOTHING; }
  shelf(p: V3): Book { return this.books().places.get(placeKey(p)) ?? NOTHING; }
  taskOf(f: Fighter): Task | null { return this.tasks.find((t) => t.by === f && t.state === 'open') ?? null; }

  // ---------------------------------------------------------------- the bomb
  /** One after another they would all fall, so they wait for each other as long as there is time. */
  private gather(): void { const mine = this.m.all.filter((f) => f.team === DEFEND && f.dead <= 0), near = mine.filter((f) => this.way(f) < MEET).length, long = mine.some((f) => f.tools) ? BOMB.tools : BOMB.defuse; this.storm = near >= Math.min(3, mine.length) || this.s.left < long + 17; }
  /** Where the head of somebody who comes from there appears first to one who stands at `p`, degrees; null when that cannot be said. */
  outlook(p: V3, from: V3): Look | null {
    const way = this.m.nav!.path(from, p), e = eye(p); if (!way) return null; let a: V3 = from, last: Look | null = null;
    for (const b of way) { const l = flat(b, a), n = Math.max(1, Math.ceil(l / 70)); for (let i = 1; i <= n; i++) { const q = v3(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, a.z + ((b.z - a.z) * i) / n + 62), d = flat(q, p); if (d < 60) return last; last = { yaw: Math.atan2(q.y - p.y, q.x - p.x) / DEG, pitch: Math.atan2(e.z - q.z, d) / DEG }; if (d < 1800 && this.m.world.visible(e, q)) return last; } a = b; } return last;
  }
  /** The bots go where a person takes the bomb. */
  private follow(f: Fighter): void { const n = this.m.nav!, a = n.find(f.player.pos), way = (id: SiteId): number => (a ? (this.toSite[id] ??= n.distances(this.ground.places[id][0] ?? v3()))[a.id]! : Infinity), { lone } = this; if (lone) { if (way(lone) < (this.ground.lanes[lone][0]?.len ?? 0) * 0.6) this.att.along(lone); return; } const da = way('A'), db = way('B'), to: SiteId = da < db ? 'A' : 'B'; if (Math.min(da, db) < Math.max(da, db) * 0.6) this.att.along(to); }
  /** From where one sees the bomb. */
  private look(): void {
    const { m, ground } = this, b = this.s.bomb.p, lid = v3(b.x, b.y, b.z + LID), n = m.nav!, sees = (p: V3): boolean => { const d = flat(p, b); return d > 130 && d < 1150 && m.world.visible(eye(p), lid); }, yaw = (p: V3): number => Math.atan2(b.y - p.y, b.x - p.x) / DEG;
    this.views = ground.posts.filter((q) => sees(q.p)).map((q) => ({ p: q.p, yaw: yaw(q.p) })); if (this.views.length < 6) for (const a of n.areas) { if (a.crouch || Math.min(a.x1 - a.x0, a.y1 - a.y0) < 44) continue; const p = n.center(a); if (flat(p, b) < 800 && sees(p)) this.views.push({ p, yaw: yaw(p) }); }
  }
  /** Where somebody goes next who comes along a way: to a point farther on, or to where they want to get in the end when that is near. */
  via(l: Lane, p: V3, to: V3): V3 { const next = (q: V3): number => { let i = 0, least = Infinity; for (let k = 0; k < l.way.length; k++) { const w = l.way[k]!, d = flat(w, q) + Math.abs(w.z - q.z) * 2; if (d < least) { least = d; i = k; } } off = least; return i; }; let off = 0; const j = next(to), i = next(p); if (off > 520 || j <= i || l.at[j]! - l.at[i]! < 520) return to; let k = i; while (k < j && l.at[k]! - l.at[i]! < 620) k++; return l.way[k]!; }
  /** Posts from which one sees where somebody comes out of a way. */
  watch(l: Lane): ReadonlySet<Post> { let s = WATCHES.get(l); if (!s) { const g = v3(l.gate.x, l.gate.y, l.gate.z + 56); s = new Set(this.ground.posts.filter((q) => { const d = flat(q.p, l.gate); return d > 160 && d < 1900 && this.m.world.visible(eye(q.p), g); })); WATCHES.set(l, s); } return s; }
  /** Way from a place, or from somebody, to the bomb that lies or stands somewhere. */
  from(p: V3): number { const a = this.m.nav!.find(p); return a && this.ways ? this.ways[a.id]! : Infinity; }
  way(f: Fighter): number { return this.from(f.player.pos); }
  /** The nearest bot does it, and stays with it unless another one is much nearer. Whoever has tools comes first when there is a bomb to defuse. */
  private choose(): void {
    const set = this.s.bomb.set, team = set ? DEFEND : ATTACK, far = (f: Fighter): number => this.way(f) + (set && !f.tools ? 900 : 0), now = this.chosen && this.chosen.dead <= 0 && this.chosen.team === team ? this.chosen : null; let best = now, near = now ? far(now) * 0.6 : Infinity; for (const f of this.bots(team)) if (f !== now) { const d = far(f); if (d < near) { near = d; best = f; } } this.chosen = best;
  }
}
const PLANS = new WeakMap<Siege, Plan>();
export const planOf = (m: Match): Plan => { const s = m.siege!; let p = PLANS.get(s); if (!p) PLANS.set(s, (p = new Plan(m, s))); return p.refresh(); };

// ==================================================================== the attackers
/** The part of one of them: its way, where it waits, how many go in before it, and whether it only makes noise at the other site. */
export interface Part { lane: Lane; camp: V3; /** Where it stays at first, about halfway. */ rest: V3; turn: number; lure: boolean }
/** How gladly each manner is chosen: with pistols, with little money, and when they have everything. */
const GLAD: Readonly<Record<'pistol' | 'poor' | 'rich', Readonly<Record<Style, number>>>> = { pistol: { spread: 2, rush: 3, storm: 1.2, split: 1.8, feint: 0.5 }, poor: { spread: 1, rush: 4, storm: 0.8, split: 2, feint: 0.3 }, rich: { spread: 3, rush: 1.3, storm: 3, split: 2.4, feint: 1.5 } };
/** Seconds after the start at which they decide where to go after all; the latest time at which they go in; how long the first one waits for the others. */
const DECIDE = [13, 26] as const, LATEST = 52, PATIENCE = 7;
/** Seconds for which they stay halfway at first, so that nobody can tell from the clock when they come. */
const RESTS: Readonly<Record<Style, readonly [number, number]>> = { spread: [0, 9], rush: [0, 0], storm: [5, 24], split: [5, 20], feint: [4, 16] };
/** Seconds between two who go in one after the other, and before the one with the bomb. */
const APART = 0.95, BEHIND = 2;
/** Seconds from the first smoke until it hides somebody, and from a flash that is wanted until it goes off. */
const SMOKY = 4.4, FLASHY = 2.6;

export class Attack {
  private plan: Plan; style: Style = 'spread'; /** The site to which the bomb goes, and the place on it. */ target: SiteId = 'A'; place = v3(); lane: Lane | null = null; second: Lane | null = null; readonly parts = new Map<Fighter, Part>();
  /** They have been told to go in, and at which second of the round they do. */ on = false; go = Infinity; /** Where and when the bomb has been planted. */ planted: { id: SiteId; at: number } | null = null; /** Whom they have met near each site, and whether anybody has been there. */ met: Record<SiteId, Set<Fighter>> = { A: new Set(), B: new Set() }; near: Record<SiteId, boolean> = { A: false, B: false };
  private decide = 0; /** Until then they stay halfway. */ rests = 0; private first = Infinity; private turned = false; private lured = false; private told = false; /** A person has said where to go. */ private fixed = false;
  constructor(plan: Plan) { this.plan = plan; }
  private get rng(): Rng { return this.plan.rng; }
  /** The bot that carries the bomb. */
  private get carrier(): Fighter | null { const f = this.plan.s.bomb.by; return f?.kind === 'bot' ? f : null; }

  begin(): void { this.on = this.turned = this.lured = this.told = this.fixed = false; this.go = this.first = Infinity; this.planted = null; this.met = { A: new Set(), B: new Set() }; this.near = { A: false, B: false }; this.pick(); const { pace } = this.plan; this.rests = this.rng.range(...RESTS[this.style]) * (0.4 + 0.6 * Math.min(1, this.plan.skill.wits * 1.5)) * pace; this.decide = this.rng.range(...DECIDE) * pace + this.rests * 0.6; this.deal(); }
  /** How they mean to do it: what has worked is liked, a site that is held strongly is not, and nobody can be sure of it. */
  private pick(): void {
    const { plan, rng } = this, { ground, skill } = plan, n = plan.bots(ATTACK).length, mem = plan.mem[ATTACK]!, purse = n ? purseOf(plan.m, ATTACK).plan : 'pistol', glad = GLAD[purse === 'pistol' ? 'pistol' : purse === 'eco' || purse === 'force' ? 'poor' : 'rich'], all: { style: Style; id: SiteId; k: number }[] = [];
    for (const id of SITE_IDS) { if (!plan.uses(id) || !ground.places[id].length || !ground.lanes[id].length) continue; const site = Math.exp(skill.wits * 0.75 * (mem.held(otherSite(id)) - mem.held(id))) * (ground.need?.[0] === id ? 1.2 : 1); for (const style of STYLES) { if ((style === 'split' && (n < (plan.lone ? 2 : 3) || ground.lanes[id].length < 2)) || (style === 'feint' && (n < 4 || plan.lone)) || (skill.wits < 0.3 && style !== 'rush' && style !== 'spread')) continue; all.push({ style, id, k: glad[style] * site * Math.exp(skill.wits * 1.3 * mem.luck(`${style} ${id}`)) }); } }
    let k = rng.range(0, all.reduce((s, x) => s + x.k, 0)); const x = all.find((o) => (k -= o.k) <= 0) ?? all[0]; if (x) this.aim(x.style, x.id);
  }
  /** Settles the manner and the site. */
  aim(style: Style, id: SiteId): void {
    const { plan, rng } = this, l = plan.ground.lanes[id], mem = plan.mem[ATTACK]!, grave = (x: Lane): number => x.way.reduce((s, p, i) => s + (i % 3 ? 0 : mem.grave(p)), 0), sorted = [...l].sort((a, b) => a.len / 900 + grave(a) * plan.skill.wits + rng.range(0, 1.6) - (b.len / 900 + grave(b) * plan.skill.wits + rng.range(0, 1.6)));
    this.style = style; this.target = id; this.lane = (style === 'rush' ? l[0] : sorted[0]) ?? null; this.second = style === 'split' || style === 'spread' ? l.find((x) => x !== this.lane) ?? null : null; this.settleAt(this.spot(id)); const at = this.place; this.wary = [...mem.haunts(6).filter((p) => flat(p, at) < 1300), ...plan.ground.stands[id].map((q) => q.p)].slice(0, 26);
  }
  /** Another place, because this one burns. */
  elsewhere(): void { this.settleAt(this.plan.ground.places[this.target].find((p) => !this.plan.m.air.burns(p, 70)) ?? this.place); }
  private eyesOn = new Map<Post, boolean>(); /** Where the others may stand who hold the site, the likeliest first. */ wary: V3[] = [];
  /** Is the bomb in view from a post, once it stands? */
  sees(q: Post): boolean { let v = this.eyesOn.get(q); if (v === undefined) this.eyesOn.set(q, (v = this.plan.m.world.visible(eye(q.p), v3(this.place.x, this.place.y, this.place.z + 30)))); return v; }
  private settleAt(p: V3): void { this.place = p; this.eyesOn.clear(); }
  /** A place for the bomb that its own watch easily and the others see late. */
  private spot(id: SiteId): V3 { const { plan, rng } = this, w = plan.m.world, g = plan.ground, all = g.places[id]; if (!all.length) return v3(); let best = rng.pick(all), most = -Infinity; if (plan.skill.wits > 0.3) for (let i = 0; i < 7; i++) { const p = rng.pick(all), e = v3(p.x, p.y, p.z + 40), k = g.lanes[id].filter((l) => l.camps.slice(0, 1).concat(l.gate).some((q) => w.visible(eye(q), e))).length - g.veils[id].filter((q) => w.visible(eye(q), e)).length * 0.8 + rng.range(0, 1.5); if (k > most) { most = k; best = p; } } return best; }
  /** Everybody gets their part. */
  deal(): void {
    const { plan, rng, lane } = this, bomb = this.carrier, mine = rng.shuffle(plan.bots(ATTACK).filter((f) => f !== bomb)); this.parts.clear(); if (!lane) return; if (bomb) mine.push(bomb); const n = mine.length, used = new Map<Lane, number>(), put = (f: Fighter, l: Lane, turn: number, lure = false): void => { const i = used.get(l) ?? 0; used.set(l, i + 1); this.parts.set(f, { lane: l, camp: l.camps[i % l.camps.length]!, rest: l.rests[i % l.rests.length]!, turn, lure }); };
    // with only one site they come from two sides, however few they are
    const { lone } = plan, k = lone ? 1 : 0, other = lone ? this.second ?? lane : plan.ground.lanes[otherSite(this.target)][0] ?? lane; mine.forEach((f, i) => { const last = f === bomb; if (this.style === 'feint' && i < 2) put(f, other, i, true); else if (this.style === 'split') put(f, this.second && (i + k) % 2 === 1 && !last ? this.second : lane, Math.floor(i / 2)); else if (this.style === 'spread') put(f, last ? lane : [lane, other, this.second ?? lane, other][(i + k) % 4]!, i); else put(f, lane, this.style === 'feint' ? i - 2 : i); if (last) this.parts.get(f)!.turn = n; });
  }
  /** A person has said where to go: they wait for each other there and go in together. Said again: at once. */
  order(id: SiteId): void {
    if (this.planted || !this.plan.uses(id)) return; const { plan } = this, still = plan.s.stage !== 'hunt'; if (this.fixed && id === this.target) { if (still) { this.aim('rush', id); this.deal(); } else if (!this.on) { plan.hush(ATTACK, 'go', id); this.enter(0, true); } return; } this.fixed = this.turned = true;
    if (id === this.target && this.style !== 'spread' && this.style !== 'feint') return; this.aim(this.on ? 'rush' : 'storm', id); this.deal(); this.on = false; this.first = this.go = Infinity; this.rests = Math.min(this.rests, plan.passed + 6); plan.tasks = [];
  }
  /** Every way that may matter in this round. */
  lanes(): Lane[] { const { lane, second, plan, style } = this; return lane ? [lane, lane, ...(second ? [second] : []), ...(!plan.lone && (style === 'spread' || style === 'feint') ? plan.ground.lanes[otherSite(this.target)].slice(0, 1) : [])] : []; }
  /** A person carries the bomb to this site: everybody goes there. */
  along(id: SiteId): void { if (this.planted || this.fixed) return; if (id !== this.target) { this.aim(this.on ? 'rush' : this.style === 'spread' ? 'storm' : this.style, id); this.deal(); this.on = false; } if (!this.on) this.enter(0); }

  refresh(): void {
    const { plan } = this, { s, m } = plan, t = plan.passed; for (const f of plan.bots(ATTACK)) { const id = plan.siteOf(f.player.pos); if (id) this.near[id] = true; const p = this.parts.get(f); if (!p && this.lane) this.parts.set(f, { lane: this.lane, camp: this.lane.camps[0]!, rest: this.lane.rests[0]!, turn: 3, lure: false }); } const lane = this.lane; if (!lane) return;
    if (!this.told && t > 1.2) { this.told = true; const f = plan.bots(ATTACK)[0]; if (f) plan.say(f, this.style, this.style === 'spread' ? null : this.target); }
    const short = s.left < HURRY + eta(lane.len) * 0.5, all = plan.bots(ATTACK);
    if (!this.on) { if (short || this.style === 'rush') { this.enter(0); return; } if (this.style === 'spread') { if (t > this.decide || plan.talk[ATTACK]!.falls.length > (plan.lone ? 0 : 1)) this.settle(); return; } if (this.gathered(all, t) || t > LATEST * plan.pace) this.enter(this.style === 'feint' ? 5 : 0); else if (this.surprised(all)) this.enter(0, true); return; }
    // they have been thrown back, and there is time for the other site
    if (!this.turned && !plan.lone && plan.skill.wits > 0.4 && t > this.go + 9 && s.left > HURRY + 26 && all.length > 1 && !s.siteAt(s.bomb.p) && plan.talk[ATTACK]!.falls.filter((f) => f.site === this.target).length >= 2 && plan.talk[ATTACK]!.strength(this.target, m.time, 0).n >= all.length + 1) { this.turned = true; this.on = false; this.first = this.go = Infinity; this.aim('storm', otherSite(this.target)); this.deal(); plan.tasks = []; if (all[0]) plan.say(all[0], 'turn', this.target); }
  }
  /** After looking about: to the site where they have met fewer of the others. */
  private settle(): void {
    const { plan, rng } = this, talk = plan.talk[ATTACK]!, t = plan.m.time, mem = plan.mem[ATTACK]!, wits = plan.skill.wits, bad = (id: SiteId): number => talk.strength(id, t, 0, 30).n * wits + mem.held(id) * 0.5 * wits + rng.range(0, 1.6), to: SiteId = plan.lone ? plan.lone : plan.ground.places.A.length && (!plan.ground.places.B.length || bad('A') < bad('B')) ? 'A' : 'B', all = plan.bots(ATTACK);
    this.aim(plan.ground.lanes[to].length > 1 && all.length > (plan.lone ? 1 : 2) && rng.chance(0.4) ? 'split' : 'storm', to); this.deal();
    // whoever waits at one of the ways already stays there
    const near = [...this.parts].filter(([f, p]) => !p.lure && f !== this.carrier), lanes = [this.lane!, ...(this.style === 'split' && this.second ? [this.second] : [])], used = new Map<Lane, number>(); for (const [f, p] of near) { const l = [...lanes].sort((a, b) => flat(a.camps[0]!, f.player.pos) - flat(b.camps[0]!, f.player.pos))[0]!, i = used.get(l) ?? 0; used.set(l, i + 1); this.parts.set(f, { ...p, lane: l, camp: l.camps[i % l.camps.length]!, rest: l.rests[i % l.rests.length]! }); } const f = all[0]; if (f) plan.say(f, this.style, to);
  }
  /** Has somebody got to where they wait, or farther? */
  there(f: Fighter, p: Part): boolean { const q = f.player.pos; return (flat(q, p.camp) < 120 && Math.abs(q.z - p.camp.z) < 90) || p.lane.camps.some((c) => flat(q, c) < 50); }
  private gathered(all: readonly Fighter[], t: number): boolean { if (t < this.rests) return false; const main = all.filter((f) => { const p = this.parts.get(f); return p && !p.lure; }), here = main.filter((f) => this.there(f, this.parts.get(f)!)).length; if (here && t < this.first) this.first = t; const lanes = new Set(main.map((f) => this.parts.get(f)!.lane)), apart = [...lanes].some((l) => !main.some((f) => { const p = this.parts.get(f)!; return p.lane === l && this.there(f, p); })); /* nobody has come to one of the ways yet */ return here > 0 && (here >= main.length || (here >= main.length * 0.75 && !apart && t > this.first + 2.5) || t > this.first + PATIENCE + (this.style === 'split' ? 5 : 0)); }
  /** Those who wait have been found. */
  private surprised(all: readonly Fighter[]): boolean { const { plan } = this, t = plan.m.time; return plan.talk[ATTACK]!.heard(t, 0, 1.5).some(({ w }) => all.filter((f) => { const p = this.parts.get(f); return p && !p.lure && this.there(f, p) && flat(f.player.pos, w.p) < 900; }).length >= 2); }
  /** Now. Smoke and flashes first, if they have any and there is time; `more` seconds later for those who make noise elsewhere. */
  private enter(more: number, now = false): void {
    const { plan } = this, t = plan.passed, m = plan.m, all = plan.bots(ATTACK); this.on = true; this.go = t + more; const lead = all.find((f) => !this.parts.get(f)?.lure); if (this.style !== 'rush' && lead) plan.say(lead, 'go', this.target);
    if (now || this.style === 'rush' || plan.skill.wits < 0.3 || !this.lane || plan.s.left < HURRY) { this.flashes(all, m.time + 0.2, [this.lane!]); return; }
    if (more) { this.lure(all, m.time); this.lured = true; } const ways = [this.lane, ...(this.style === 'split' && this.second ? [this.second] : [])], smokes = this.smokes(all, m.time + more, ways), rest = smokes ? SMOKY : 0; this.go += rest; const hot = this.heat(all, m.time + more + rest - 3.2, ways), flashes = this.flashes(all, m.time + more + Math.max(0, rest + 0.5 - FLASHY), ways); if (!smokes && (flashes || hot)) this.go += FLASHY - 0.6;
  }
  private free(all: readonly Fighter[], k: Kind, at: V3): Fighter | null { let best: Fighter | null = null, near = 420; for (const f of all) { if (f === this.carrier || !hasKind(f, k) || this.plan.tasks.some((t) => t.by === f && (t.line.kind === k || this.plan.tasks.filter((x) => x.by === f).length > 1))) continue; const d = flat(f.player.pos, at); if (d < near) { near = d; best = f; } } return best; }
  private give(l: Line, by: Fighter, at: number): void { this.plan.tasks.push({ line: l, by, at, state: 'open' }); }
  private smokes(all: readonly Fighter[], at: number, ways: readonly Lane[]): number {
    const { plan } = this, w = plan.m.world; let n = 0; for (const lane of ways) { const lines = plan.book(lane).of('smoke'); let left = sightsOf(w, plan.ground, this.target, lane, plan.mem[ATTACK]!.haunts(5)); const sum = left.reduce((k, q) => k + q.k, 0); for (let i = 0; i < 2 && left.length; i++) { const now: readonly Sight[] = left, l = bestOf(lines, (p) => now.reduce((k, q) => k + (coversSight(p, q.a, q.b) ? q.k : 0), 0) / sum, 0.1), f = l && this.free(all, 'smoke', l.from); if (!l || !f) break; this.give(l, f, at); n++; left = left.filter((q) => !coversSight(l.to, q.a, q.b)); } } return n;
  }
  /** Where the others may stand who watch over the last part of a way. */
  private eyes(lane: Lane): { p: V3; k: number }[] { const { plan } = this, out: { p: V3; k: number }[] = []; for (const q of sightsOf(plan.m.world, plan.ground, this.target, lane, plan.mem[ATTACK]!.haunts(5))) if (!out.some((o) => o.p === q.a)) out.push({ p: q.a, k: q.k }); return out; }
  private flashes(all: readonly Fighter[], at: number, ways: readonly (Lane | null)[]): number { const { plan } = this, w = plan.m.world; let n = 0; for (const lane of ways) { if (!lane) continue; const eyes = this.eyes(lane), sum = eyes.reduce((k, e) => k + e.k, 0); if (!sum) continue; for (let i = 0; i < 2; i++) { const l = bestOf(plan.book(lane).of('flash'), (p) => eyes.reduce((k, e) => { const d = dist(e.p, p); return k + (d < 1500 && w.visible(e.p, v3(p.x, p.y, p.z + 4)) ? e.k * (1 - d / 2200) : 0); }, 0) / sum + (i ? this.rng.range(0, 0.2) : 0), 0.15), f = l && this.free(all, 'flash', l.from); if (!l || !f) break; this.give(l, f, at + i * 0.9); n++; } } return n; }
  /** Fire and blasts to where somebody probably stands. */
  private heat(all: readonly Fighter[], at: number, ways: readonly Lane[]): number { const { plan } = this; let n = 0; for (const lane of ways) { const eyes = this.eyes(lane), top = Math.max(1, ...eyes.map((e) => e.k)); for (const k of ['fire', 'blast'] as const) { const wide = k === 'fire' ? 130 : 190, l = bestOf(plan.book(lane).of(k), (p) => eyes.reduce((s, e) => s + (e.k / top) * Math.max(0, 1 - flat(e.p, p) / wide), 0), 0.45), f = l && this.free(all, k, l.from); if (l && f) { this.give(l, f, at); n++; } } } return n; }
  /** Noise at the other site. */
  private lure(all: readonly Fighter[], at: number): void { const { plan } = this, id = otherSite(this.target), lane = plan.ground.lanes[id][0]; if (!lane) return; for (const f of all) { if (!this.parts.get(f)?.lure) continue; for (const k of ['smoke', 'flash', 'blast', 'fire'] as const) { const l = hasKind(f, k) ? bestOf(plan.book(lane).of(k), (p) => 1 - Math.min(...plan.ground.places[id].map((q) => flat(q, p))) / 1400, 0.2) : null; if (l) { this.give(l, f, at + this.rng.range(0, 1.5)); break; } } } }
  /** Seconds of the round at which somebody goes in. */
  when(f: Fighter): number { const p = this.parts.get(f); return !this.on ? Infinity : this.go + (p ? (p.lure ? 3 : p.turn * APART) : 0) + (f === this.carrier ? BEHIND : 0); }
  /** The bomb stands. */
  sets(id: SiteId, at: number): void { this.planted ??= { id, at }; }
}

// ==================================================================== the defenders
/** The part of one of them: where it belongs, which way it watches, whether it stays there as long as it can, and how slowly it leaves. */
export interface Guard { home: Zone; lane: number; anchor: boolean; slow: number }
/** Seconds for which a site stays in danger after the last word of it. */
const HOT = 10;
/** The way from site to site is long, so nobody waits for certainty: they set out after this share of the time that word takes to be believed. */
const HASTE = 0.5;
/** A way is closed before anybody has been seen from so many seconds before the first of them can be there until so many after. */
const EARLY = [3, 5] as const;

export class Defence {
  private plan: Plan; readonly guards = new Map<Fighter, Guard>(); /** Where attackers have come first in earnest, and when. */ hit: { id: SiteId; at: number } | null = null; private counted: Record<SiteId, number> = { A: 0, B: 0 }; private shared = false; /** The site to which a person has sent them. */ private sent: SiteId | null = null; private spent: Record<SiteId, number> = { A: 0, B: 0 }; /** Sites whose way they close before anybody has been seen: the more often, the more the others like to run in at once. */ private early: Record<SiteId, boolean> = { A: false, B: false };
  constructor(plan: Plan) { this.plan = plan; }
  begin(): void {
    const { plan } = this, { rng } = plan, mine = rng.shuffle(plan.bots(DEFEND)), all = plan.m.all.filter((f) => f.team === DEFEND && f.dead <= 0).length, zones = zonesFor(Math.max(mine.length, all), plan.mem[DEFEND]!.lean, plan.skill.wits, plan.ground.need, () => rng.next(), plan.lone), at: Record<Zone, number> = { A: 0, B: 0, M: 0 }; this.guards.clear(); this.hit = null; this.counted = { A: 0, B: 0 }; this.shared = false; this.sent = null; this.spent = { A: 0, B: 0 }; this.tosses.clear(); for (const id of SITE_IDS) this.early[id] = rng.next() < plan.skill.wits * (0.75 + 0.25 * plan.mem[DEFEND]!.soon);
    mine.forEach((f, i) => { const home = zones[i] ?? 'M', n = at[home]++; this.guards.set(f, { home, lane: n, anchor: n === 0 && home !== 'M', slow: rng.range(0.1, 0.9) }); });
  }
  guardOf(f: Fighter): Guard { let g = this.guards.get(f); if (!g) this.guards.set(f, (g = { home: 'M', lane: 0, anchor: false, slow: 1 })); return g; }
  /** A person has said to which site they shall go: one stays at the other, until it is said again. */
  order(id: SiteId): void {
    if (!this.plan.uses(id)) return; const l = [...this.guards].filter(([f]) => f.dead <= 0 && f.team === DEFEND), away = l.filter(([, g]) => g.home !== id).sort((a, b) => Number(b[1].home !== 'M') - Number(a[1].home !== 'M') || Number(b[1].anchor) - Number(a[1].anchor)), stays = this.sent === id || l.length < 3 ? null : away[0]; this.sent = id; this.shared = true; let n = l.length - away.length;
    for (const x of away) if (x === stays) Object.assign(x[1], { home: otherSite(id), lane: 0, anchor: true }); else Object.assign(x[1], { home: id, lane: n, anchor: n++ === 0 });
  }
  /** The way of the attackers that somebody watches. */
  laneOf(f: Fighter, zone: Zone = this.guardOf(f).home): Lane | null { if (zone === 'M') return null; const l = this.plan.ground.lanes[zone]; return l.length ? l[this.guardOf(f).lane % Math.min(2, l.length)]! : null; }
  /** The way that matters to them now: the one by which the others have just been seen to come, so that two look at the same place, otherwise their own. */
  faces(f: Fighter, zone: SiteId): Lane | null { const { plan } = this, seen = plan.skill.wits < 0.3 ? [] : plan.talk[DEFEND]!.heard(plan.m.time, plan.skill.tell * 0.4, 6).filter(({ w }) => w.site === zone); return seen.length ? this.expected(zone, seen.map(({ w }) => w.p)) : this.laneOf(f, zone); }
  /** Attackers have been met near a site. */
  hits(id: SiteId): void { if (this.hit) return; const { plan } = this, { n, bomb } = plan.talk[DEFEND]!.strength(id, plan.m.time, 0); if (bomb || n >= 2) this.hit = { id, at: plan.passed }; }

  /** Where somebody is needed now: at home, or at a site that is in danger. */
  zoneOf(f: Fighter): Zone {
    const { plan } = this, g = this.guardOf(f), t = plan.m.time, { wits, tell } = plan.skill, late = (tell + g.slow) * HASTE, talk = plan.talk[DEFEND]!, weight = (id: SiteId): number => { const x = talk.strength(id, t, late, HOT); return x.n + (x.bomb ? 2 : 0); }, a = weight('A'), b = weight('B'), to: SiteId = a >= b ? 'A' : 'B', most = Math.max(a, b), own = g.home === 'M' ? 0 : g.home === 'A' ? a : b;
    if (to === g.home || most <= own + 0.5) return g.home; const need = (g.home !== 'M' && g.anchor ? 3 : 1) + (wits < 0.3 ? 1 : 0); return most >= need ? to : g.home;
  }
  /** Has it been told that others are near a place? */
  busy(z: Zone): boolean { const { plan } = this; return z !== 'M' && plan.talk[DEFEND]!.strength(z, plan.m.time, 0, 7).n > 0; }
  refresh(): void {
    const { plan } = this, t = plan.passed, { s } = plan; if (s.stage !== 'hunt') return;
    // people choose their place themselves; bots fill the gaps
    if (!this.shared && t > 9) { this.shared = true; const real = plan.m.all.filter((f) => f.team === DEFEND && f.dead <= 0 && f.kind !== 'bot'), n: Record<SiteId, number> = { A: 0, B: 0 }; for (const f of real) { const id = plan.siteOf(f.player.pos); if (id) n[id]++; } for (const g of this.guards.values()) if (g.home !== 'M') n[g.home]++; for (const id of SITE_IDS) if (plan.uses(id) && real.length && n[id] === 0) { const x = [...this.guards].find(([, g]) => g.home === 'M' || n[g.home] > 1); if (x) Object.assign(x[1], { home: id, lane: 0, anchor: true }); } }
    if (plan.skill.wits < 0.3) return; const talk = plan.talk[DEFEND]!, mem = plan.mem[DEFEND]!;
    // smoke, fire and blasts into the way by which they come: when they are seen there, or when they usually come at once
    for (const id of SITE_IDS) { if (!plan.uses(id) || this.spent[id] >= 3) continue; const seen = talk.heard(plan.m.time, plan.skill.tell * 0.6, 4).filter(({ w }) => w.site === id), lane = this.expected(id, seen.map(({ w }) => w.p)); if (!lane) continue; const soon = this.early[id] && (plan.lone || (id === 'A' ? mem.lean : -mem.lean) > -0.4) && t > eta(lane.gateAt) - EARLY[0] && t < eta(lane.gateAt) + EARLY[1] && this.spent[id] < 2; if (seen.length < 2 && !soon) continue; this.spent[id] += this.bar(id, lane, seen.length < 2); }
  }
  /** The way by which they come to a site. */
  private expected(id: SiteId, seen: readonly V3[]): Lane | null { const l = this.plan.ground.lanes[id]; if (!seen.length) return l[0] ?? null; return [...l].sort((a, b) => Math.min(...seen.map((p) => flat(p, a.gate))) - Math.min(...seen.map((p) => flat(p, b.gate))))[0] ?? null; }
  /** Somebody throws something at the way by which they come, from wherever they are. */ readonly tosses = new Map<Fighter, { p: V3; kinds: readonly Kind[]; key: string }>();
  /** Whoever stands at their post and knows a good throw closes the way; others who are near enough try it at once, unless nobody has been seen yet. */
  private bar(id: SiteId, lane: Lane, early: boolean): number { const { plan } = this; let n = 0; for (const f of plan.bots(DEFEND)) { const at = plan.taken.get(f), d = flat(f.player.pos, lane.gate); if (n > 1 || !at || this.zoneOf(f) !== id || plan.taskOf(f) || this.tosses.has(f)) continue; if (flat(f.player.pos, at) > 40) { if (!early && d > 420 && d < 1250 && (['smoke', 'fire', 'blast'] as const).some((k) => hasKind(f, k))) { this.tosses.set(f, { p: lane.gate, kinds: plan.rng.shuffle(['smoke', 'fire', 'blast'] as Kind[]), key: `bar ${plan.s.round}` }); n++; } continue; } for (const k of plan.rng.shuffle(['smoke', 'fire', 'blast'] as Kind[])) { if (!hasKind(f, k)) continue; const l = bestOf(plan.shelf(at).of(k), (p) => 1 - Math.min(flat(p, lane.gate), ...lane.camps.slice(0, 2).map((c) => flat(p, c))) / (k === 'smoke' ? 200 : 260), 0.2); if (!l) continue; plan.tasks.push({ line: l, by: f, at: plan.m.time, state: 'open' }); n++; break; } } return n; }
}
/** Has somebody a gun that is worth keeping for the next round? */
export const worthy = (f: Fighter): boolean => f.arms.items.some((i) => i.w.slot === 1 && i.w.price >= 1800) || inHand(f.arms).w.price >= 1800;
