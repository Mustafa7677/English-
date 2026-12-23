/**
 * What bots do in the mode with the bomb. Each side has a plan that all its bots know: where the bomb is to go, when the
 * attack begins, who fetches a bomb that lies about, who defuses it. Every bot asks for its own part of it.
 */
import { BOMB } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Match } from '../Game/match.ts';
import { ATTACK, DEFEND, type Siege, type SiteId } from '../Game/siege.ts';
import type { MapData } from '../Maps/types.ts';
import { DEG, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import type { HoldSpot, NavMesh } from './navmesh.ts';
import { quartersOf } from './quarters.ts';

/** What a bot is to do now. */
export interface Order { to: V3; /** So near counts as there, HU. */ near: number; /** Where to look from there, degrees. */ gaze: number | null; /** Hold the key there. */ work: boolean; /** How far it may leave its way for somebody whom it hears, HU. */ chase: number }

/** Seconds that a bot takes from a place `d` HU away, about. */
const PACE = 215, eta = (d: number): number => d / PACE;
/** With so many seconds left everybody runs from the bomb; so many are left for getting to a site and planting. */
const RUN = 10, HURRY = 34;
/** So near to the bomb defenders meet before they go for it together, along the ways, HU. */
const MEET = 1050;
/** Attackers so near to a site mean that they are coming there, HU. */
const ALARM = 1000;
/** Attackers do not all come at once: the last ones so many seconds after the first. */
const STRAGGLE = 10
/** Where defenders stand when both sites are equally easy to reach. */
const EVEN = ['A', 'B', 'M', 'A', 'B'] as const;
/** Eyes above the feet of somebody who stands at a post; the bomb is seen a little above the ground. */
const EYE = 60, LID = 9;

interface Post { spot: HoldSpot; p: V3; /** Way to it from each site and from the home of each side. */ a: number; b: number; att: number; def: number }
/** What is always the same in a town. */
interface Ground { posts: Post[]; /** Where a bomb can be planted. */ places: Record<SiteId, V3[]>; /** Where each side comes from. */ home: { att: V3; def: V3 }; /** From the home of the attackers to each site. */ far: Record<SiteId, number>; /** Where defenders are needed, the most urgent place first; null when both sites are alike. */ need: (SiteId | 'M')[] | null }
const KNOWN = new WeakMap<NavMesh, Ground>();

function groundOf(map: MapData, n: NavMesh, w: CollisionWorld): Ground {
  let g = KNOWN.get(n); if (g) return g; const places = { A: [], B: [] } as Record<SiteId, V3[]>, mid = {} as Record<SiteId, V3>;
  for (const s of map.sites) {
    const c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0), all = n.areas.filter((a) => !a.crouch).map((a) => ({ p: n.center(a), size: Math.min(a.x1 - a.x0, a.y1 - a.y0) })).filter(({ p }) => p.x > s.x0 + 14 && p.x < s.x1 - 14 && p.y > s.y0 + 14 && p.y < s.y1 - 14 && p.z > s.z0 - 8 && p.z < s.z1), wide = all.filter((x) => x.size >= 40);
    places[s.id] = (wide.length ? wide : all).map((x) => x.p); mid[s.id] = [...places[s.id]].sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0] ?? c;
  }
  const homeOf = (t: number): V3 => map.spawns.find((s) => s.team === t)?.pos ?? v3(), home = { att: homeOf(ATTACK), def: homeOf(DEFEND) }, from = [mid.A, mid.B, home.att, home.def].map((p) => n.distances(p)), at = (i: number, p: V3): number => { const a = n.find(p); return a ? from[i]![a.id]! : Infinity; };
  const early = (p: V3): number => at(3, p) - at(2, p), gap = early(mid.A) - early(mid.B), weak: SiteId = gap > 0 ? 'A' : 'B', other: SiteId = gap > 0 ? 'B' : 'A';
  g = { places, home, far: { A: at(2, mid.A), B: at(2, mid.B) }, need: Math.abs(gap) > 300 ? [weak, other, weak, other, weak, 'M'] : null, posts: quartersOf(map, n, w).posts.map((spot) => { const p = v3(spot.x, spot.y, spot.z); return { spot, p, a: at(0, p), b: at(1, p), att: at(2, p), def: at(3, p) }; }).filter((q) => Number.isFinite(q.a + q.b + q.att + q.def)) }; KNOWN.set(n, g); return g;
}

/** What the bots of a match have agreed on for this round. */
class Plan {
  readonly m: Match; readonly s: Siege; readonly ground: Ground; private key = ''; private seen = -1;
  /** The site to which the bomb goes, and the place on it. */ target: SiteId = 'A'; place = v3(); /** Seconds after the start at which the attack begins. */ rush = 0; /** Who fetches the bomb that lies about, or defuses the one that ticks. */ chosen: Fighter | null = null; /** Where each bot stands or goes, so that no two go to the same place. */ readonly taken = new Map<Fighter, V3>(); /** When attackers have been seen at each site first and last, and whether the bomb was among them. */ readonly heat: Record<SiteId, { from: number; to: number; bomb: boolean }> = { A: { from: -99, to: -99, bomb: false }, B: { from: -99, to: -99, bomb: false } }; /** The defenders are together and go for the bomb that ticks. */ storm = false;
  /** Posts from which one sees the bomb. */ views: { p: V3; yaw: number }[] = []; /** Way from the bomb to everywhere. */ private ways: Float64Array | null = null; private lies = v3(1e9); private toSite: Record<SiteId, Float64Array | null> = { A: null, B: null };
  constructor(m: Match, s: Siege) { this.m = m; this.s = s; this.ground = groundOf(m.map, m.nav!, m.world); }
  get passed(): number { return BOMB.round - this.s.left; }

  /** Looks at how things are; often enough when it is done a few times a second. */
  refresh(): this {
    const { m, s } = this, key = `${s.match} ${s.round}`; if (key !== this.key) { this.key = key; this.begin(); } if (m.time - this.seen < 0.2 && m.time >= this.seen) return this; this.seen = m.time;
    const b = s.bomb, by = b.by; if (by && by.kind !== 'bot' && s.stage === 'hunt') this.go(by); if (!by && Math.hypot(b.p.x - this.lies.x, b.p.y - this.lies.y) > 30) { this.lies = { ...b.p }; this.ways = m.nav!.distances(b.p); this.chosen = null; if (b.set) this.look(); } if (by) this.chosen = null; else this.choose(); if (b.set && !this.storm) this.gather(); return this;
  }
  private begin(): void {
    const r = this.m.rng, first: SiteId = r.chance(0.5) ? 'A' : 'B'; this.target = this.ground.places[first].length ? first : first === 'A' ? 'B' : 'A'; this.place = r.pick(this.ground.places[this.target]); this.rush = r.chance(0.4) ? r.range(0, 3) : r.range(6, 20); this.chosen = null; this.taken.clear(); for (const h of [this.heat.A, this.heat.B]) Object.assign(h, { from: -99, to: -99, bomb: false }); this.storm = false; this.views = []; this.lies = v3(1e9);
  }
  /** One after another they would all fall, so they wait for each other as long as there is time. */
  private gather(): void { const mine = this.m.all.filter((f) => f.team === DEFEND && f.dead <= 0), near = mine.filter((f) => this.way(f) < MEET).length; this.storm = near >= Math.min(3, mine.length) || this.s.left < BOMB.fuse - 13; }
  /** Somebody has seen an attacker near a site. */
  alarm(site: SiteId, bomb: boolean): void { const h = this.heat[site], t = this.m.time; if (t - h.to > 9) { h.from = t; h.bomb = false; } h.to = t; h.bomb ||= bomb; }
  /** Where somebody who comes from there appears first to one who stands at `p`, degrees; null when that cannot be said. */
  outlook(p: V3, from: V3): number | null {
    const way = this.m.nav!.path(from, p), eye = v3(p.x, p.y, p.z + EYE); if (!way) return null; let a: V3 = from, last: number | null = null;
    for (const b of way) { const l = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(l / 70)); for (let i = 1; i <= n; i++) { const q = v3(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, a.z + ((b.z - a.z) * i) / n + 50), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 60) return last; last = Math.atan2(q.y - p.y, q.x - p.x) / DEG; if (d < 1800 && this.m.world.visible(eye, q)) return last; } a = b; } return last;
  }
  /** The bots go where a person takes the bomb. */
  private go(f: Fighter): void { const n = this.m.nav!, a = n.find(f.player.pos), way = (id: SiteId): number => (a ? (this.toSite[id] ??= n.distances(this.ground.places[id][0] ?? v3()))[a.id]! : Infinity), da = way('A'), db = way('B'), to: SiteId = da < db ? 'A' : 'B'; if (Math.min(da, db) < Math.max(da, db) * 0.6 && to !== this.target) { this.target = to; this.place = this.m.rng.pick(this.ground.places[to]); this.rush = Math.min(this.rush, this.passed); } }
  /** From where one sees the bomb. */
  private look(): void {
    const { m, ground } = this, b = this.s.bomb.p, lid = v3(b.x, b.y, b.z + LID), n = m.nav!, sees = (p: V3): boolean => { const d = Math.hypot(p.x - b.x, p.y - b.y); return d > 130 && d < 1150 && m.world.visible(v3(p.x, p.y, p.z + EYE), lid); }, yaw = (p: V3): number => Math.atan2(b.y - p.y, b.x - p.x) / DEG;
    this.views = ground.posts.filter((q) => sees(q.p)).map((q) => ({ p: q.p, yaw: yaw(q.p) })); if (this.views.length < 6) for (const a of n.areas) { if (a.crouch || Math.min(a.x1 - a.x0, a.y1 - a.y0) < 44) continue; const p = n.center(a); if (Math.hypot(p.x - b.x, p.y - b.y) < 800 && sees(p)) this.views.push({ p, yaw: yaw(p) }); }
  }
  /** Way from a place, or from somebody, to the bomb that lies or stands somewhere. */
  from(p: V3): number { const a = this.m.nav!.find(p); return a && this.ways ? this.ways[a.id]! : Infinity; }
  way(f: Fighter): number { return this.from(f.player.pos); }
  /** The nearest bot does it, and stays with it unless another one is much nearer. */
  private choose(): void {
    const team = this.s.bomb.set ? DEFEND : ATTACK, now = this.chosen && this.chosen.dead <= 0 && this.chosen.team === team ? this.chosen : null; let best = now, near = now ? this.way(now) * 0.6 : Infinity; for (const f of this.m.people) if (f.kind === 'bot' && f.team === team && f.dead <= 0 && f !== now) { const d = this.way(f); if (d < near) { near = d; best = f; } } this.chosen = best;
  }
}
const PLANS = new WeakMap<Siege, Plan>();
const planOf = (m: Match): Plan => { const s = m.siege!; let p = PLANS.get(s); if (!p) PLANS.set(s, (p = new Plan(m, s))); return p.refresh(); };

export class Mission {
  private f: Fighter; private m: Match; private rng: Rng; /** What it is doing, and where. */ private duty = ''; private post: { p: V3; yaw: number } | null = null; /** When it looks for another place to do the same. */ private until = 0; private asked = -1; private last: Order | null = null; /** Where it belongs as a defender. */ private zone: SiteId | 'M' = 'M'; private round = ''; /** Seconds until it leaves its place for a site in danger, and whether it does so for less than the bomb. */ private slow = 2; private stays = false; /** Seconds after the others at which it comes along in an attack. */ private late = 0;
  constructor(f: Fighter, m: Match, rng: Rng) { this.f = f; this.m = m; this.rng = rng; }

  /** What to do now; null when it may do as it likes. */
  order(): Order | null {
    const s = this.m.siege; if (!s || s.stage === 'over' || !this.m.nav || !this.f.team) return null; const t = this.m.time; if (this.last && t >= this.asked && t - this.asked < 0.15) return this.last; this.asked = t;
    const plan = planOf(this.m), key = `${s.match} ${s.round}`; if (key !== this.round) { this.round = key; this.duty = ''; this.post = null; const mine = this.m.people.filter((x) => x.kind === 'bot' && x.team === this.f.team); const list = plan.ground.need, i = mine.indexOf(this.f); this.zone = (list ?? EVEN)[(list ? i : i + s.round) % (list ?? EVEN).length]!; this.slow = this.rng.range(0.8, 3.2); this.late = this.rng.range(0, STRAGGLE); this.stays = this.rng.chance(0.5); } return (this.last = this.f.team === ATTACK ? this.attack(s, plan) : this.defend(s, plan));
  }
  /** Is it worth to stop working for an enemy in view? */
  sticks(): boolean { const s = this.m.siege, j = s?.job; if (!s || j?.who !== this.f) return false; const rest = j.of - j.t; return rest < 1 || (j.what === 'defuse' && s.left > rest && s.left < j.of + 2.5); }

  // ---------------------------------------------------------------- the attackers
  private attack(s: Siege, plan: Plan): Order {
    const f = this.f, b = s.bomb; if (b.set) return this.guard(s, plan); const { target } = plan, on = target === 'A' ? 'a' as const : 'b' as const, far = plan.ground.far[target], short = s.left < HURRY + eta(far) * 0.5;
    if (!b.by && plan.chosen === f && s.stage !== 'ready') return this.straight('fetch', b.p, 0, false);
    if (b.by === f) { if (s.siteAt(f.player.pos) && s.left < BOMB.plant + 6) return this.straight('plant', f.player.pos, 40, true); if (short || plan.passed > plan.rush + 1.5 + STRAGGLE * 0.7) return this.straight('plant', plan.place, 22, true); return this.stand('stay', plan, (q) => (q.att > far * 0.15 && q.att < far * 0.45 && q[on] < far ? q.att * 0.5 + q[on] : Infinity), [30, 40], 0); }
    if (!short && plan.passed < plan.rush + this.late) return this.stand('gather', plan, (q) => (q.att > far * 0.3 && q.att < far * 0.75 && q[on] < far * 0.8 ? q[on] * 0.6 : Infinity), [30, 40], 500);
    return this.stand(`push ${target}`, plan, (q) => (q[on] < 800 ? Math.abs(q[on] - 260) * 0.7 : Infinity), [3, 8], 550);
  }
  /** The bomb ticks: keep everybody away from it, and be gone when it goes off. */
  private guard(s: Siege, plan: Plan): Order {
    if (s.left < RUN) return this.flee(s, plan); const j = s.job, b = s.bomb.p; if (j?.what === 'defuse' && plan.way(this.f) < 1500) return this.straight('hinder', b, 90, false);
    return this.view('guard', plan, [12, 22], 420, 1150, plan.ground.home.def);
  }

  // ---------------------------------------------------------------- the defenders
  private defend(s: Siege, plan: Plan): Order {
    const f = this.f, b = s.bomb; if (b.set) {
      const d = plan.way(f), need = eta(d) + BOMB.defuse + 0.4, busy = s.job?.what === 'defuse' && s.job.who !== f; if (s.left < Math.max(need, s.job?.who === f ? 0 : BOMB.defuse) && !(s.job?.who === f && s.left > s.job.of - s.job.t) && !busy) return this.flee(s, plan); if (busy && s.left < 3) return this.flee(s, plan);
      if (!plan.storm) return this.stand('meet', plan, (q) => { const w = plan.from(q.p); return w > 420 && w < MEET - 80 ? w * 0.2 + Math.hypot(q.p.x - f.player.pos.x, q.p.y - f.player.pos.y) * 0.7 : Infinity; }, [20, 20], 500, b.p);
      return plan.chosen === f && !busy ? this.straight('defuse', b.p, 40, true) : this.view('cover', plan, [8, 14], 700, 700);
    }
    const t = this.m.time, hot = (['A', 'B'] as const).find((id) => { const h = plan.heat[id]; return t - h.to < 9 && t - h.from > this.slow; }), zone = hot && (!this.stays || this.zone === 'M' || plan.heat[hot].bomb) ? hot : this.zone, on = zone === 'A' ? 'a' as const : 'b' as const;
    return zone === 'M' ? this.stand('mid', plan, (q) => (q.def < q.att * 1.1 && q.a > 500 && q.b > 500 ? Math.abs(q.att - q.def) * 0.4 + 200 : Infinity), [14, 30], 120) : this.stand(`keep ${zone}`, plan, (q) => (q[on] < 850 && q.def < q.att ? q[on] * 0.4 + (q.spot.zone === zone ? 0 : 250) : Infinity), [25, 60], hot ? 120 : 60);
  }
  /** A defender has seen an attacker: its friends hear where. */
  report(o: Fighter): void { const s = this.m.siege; if (!s || s.stage !== 'hunt' || this.f.team !== DEFEND || !this.m.nav) return; const plan = planOf(this.m); for (const site of this.m.map.sites) { const p = o.player.pos; if (Math.hypot(p.x - (site.x0 + site.x1) / 2, p.y - (site.y0 + site.y1) / 2) < ALARM) plan.alarm(site.id, s.bomb.by === o); } }

  // ---------------------------------------------------------------- what it comes down to
  private straight(duty: string, to: V3, near: number, work: boolean): Order { this.duty = duty; this.post = null; return { to, near, gaze: null, work, chase: 0 }; }
  /** Goes to one of the posts and holds it for a while; the lower the score the better. */
  private stand(duty: string, plan: Plan, score: (q: Post) => number, hold: [number, number], chase: number, from: V3 = this.f.team === ATTACK ? plan.ground.home.def : plan.ground.home.att): Order { return this.hold(duty, plan, () => plan.ground.posts.map((q) => ({ p: q.p, yaw: q.spot.yaw, k: score(q) })), hold, chase, from); }
  /** Goes where it sees the bomb. */
  private view(duty: string, plan: Plan, hold: [number, number], chase: number, most = 1150, from: V3 | null = null): Order { const b = plan.s.bomb.p, p = this.f.player.pos; return this.hold(duty, plan, () => plan.views.map((v) => { const d = Math.hypot(v.p.x - b.x, v.p.y - b.y); return { ...v, k: d > most ? Infinity : Math.abs(d - 420) * 0.5 + Math.hypot(v.p.x - p.x, v.p.y - p.y) * 0.6 }; }), hold, chase, from); }
  /** Away from the bomb, as far as one gets. */
  private flee(s: Siege, plan: Plan): Order { const b = s.bomb.p, p = this.f.player.pos, now = Math.hypot(p.x - b.x, p.y - b.y); return now > BOMB.blast + 60 ? { to: p, near: 40, gaze: null, work: false, chase: 0 } : this.hold('flee', plan, () => { const n = this.m.nav!, own = n.distances(p); return plan.ground.posts.map((q) => { const d = Math.hypot(q.p.x - b.x, q.p.y - b.y), a = n.find(q.p); return { p: q.p, yaw: q.spot.yaw, k: (d < 950 ? (950 - d) * 3 + 1500 : 0) + (a ? own[a.id]! : Infinity) - d * 0.1 }; }); }, [60, 60], 0); }
  private hold(duty: string, plan: Plan, list: () => { p: V3; yaw: number; k: number }[], hold: [number, number], chase: number, from: V3 | null = null): Order {
    const f = this.f, t = this.m.time; if (duty !== this.duty || !this.post || t > this.until) {
      const used = [...plan.taken].filter(([o]) => o !== f && o.dead <= 0 && o.team === f.team).map(([, p]) => p), was = duty === this.duty ? this.post : null; let best: { p: V3; yaw: number } | null = null, low = Infinity;
      for (const q of list()) { if (!Number.isFinite(q.k)) continue; const k = q.k + this.rng.range(0, 420) + (used.some((p) => Math.hypot(p.x - q.p.x, p.y - q.p.y) < 70) ? 2500 : 0) + (was && was.p === q.p ? 600 : 0); if (k < low) { low = k; best = q; } }
      const p = f.player.pos, to = best ?? { p: { ...p }, yaw: f.yaw }; this.post = { p: to.p, yaw: (from && plan.outlook(to.p, from)) ?? to.yaw }; plan.taken.set(f, to.p); this.duty = duty; this.until = t + eta(Math.hypot(to.p.x - p.x, to.p.y - p.y) * 1.3) + this.rng.range(...hold);
    }
    return { to: this.post.p, near: 26, gaze: this.post.yaw, work: false, chase };
  }
}
