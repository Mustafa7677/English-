/**
 * What one bot does for its side in the mode with the bomb. The plan of the side says who goes where and when (see plan.ts);
 * here every bot makes of it where it stands, what it looks at, what it throws, what it picks up and when it saves its gun.
 */
import { BOMB } from '../Config/index.ts';
import type { Rng } from '../Engine/random.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Thing } from '../Game/loot.ts';
import type { Match } from '../Game/match.ts';
import { ATTACK, DEFEND, type Siege } from '../Game/siege.ts';
import type { V3 } from '../Physics/vec.ts';
import type { Lane, Post, SiteId } from './ground.ts';
import type { Zone } from './memory.ts';
import { eta, HURRY, MEET, planOf, worthy, type Look, type Part, type Plan, type Task } from './plan.ts';
import type { Kind } from './throws.ts';

/** Something is to be thrown to a place, if that can be done; `key`: only once for this reason. */
export interface Toss { p: V3; kinds: readonly Kind[]; key: string }
/** What a bot is to do now. */
export interface Order {
  to: V3; /** So near counts as there, HU. */ near: number; /** Where to look from there, degrees. */ gaze: number | null; /** And how far down. */ tilt?: number; /** Hold the key there. */ work: boolean; /** How far it may leave its way for somebody whom it hears, HU. */ chase: number;
  /** Nobody should hear it come. */ quiet?: boolean; /** It stays there, also when somebody far away is in view. */ hold?: boolean; /** Something lies there that it takes. */ take?: Thing; /** A throw that has been rehearsed is made there. */ task?: Task; /** Something is thrown first. */ toss?: Toss; /** Places where somebody may be. */ wary?: readonly V3[];
}

/** With so many seconds left everybody runs from the bomb. */
const RUN = 10;
/** A thing on the ground is worth a way of so many HU, and so many more for everything that it is better by. */
const DETOUR = 220, FOR_IT = 0.32, MOST = 900;
/** A defender looks a way from a distance between these, HU. */
const WATCH = [350, 1300] as const;
/** Where there is only one site nobody goes farther from it than this to meet the others, HU. */
const NEARBY = 1900;
const flat = (a: V3, b: V3): number => Math.hypot(a.x - b.x, a.y - b.y);

export class Mission {
  private f: Fighter; private m: Match; private rng: Rng; /** What it is doing, and where. */ private duty = ''; private post: ({ p: V3 } & Look) | null = null; /** When it looks for another place to do the same. */ private until = 0; private asked = -1; private last: Order | null = null; private round = ''; private prize: Thing | null = null; private seek = 0; private bold = false; private left: string[] = [];
  constructor(f: Fighter, m: Match, rng: Rng) { this.f = f; this.m = m; this.rng = rng; }

  /** What to do now; null when it may do as it likes. */
  order(): Order | null {
    const s = this.m.siege, asked = s?.stage === 'ready' || s?.stage === 'over' ? null : this.m.orders.order(this.f); if (asked) { this.duty = 'asked'; const p = !s || asked.hold ? null : this.pick(260); this.duty = 'asked'; this.post = null; return (this.last = p ?? asked); } if (!s || s.stage === 'warm' || !this.m.nav || !this.f.team) return null; const t = this.m.time; if (this.last && t >= this.asked && t - this.asked < 0.15) return this.last; this.asked = t; if (s.stage === 'over') return (this.last = this.pick(0)); const plan = planOf(this.m), key = `${s.match} ${s.round}`;
    if (key !== this.round) { this.round = key; this.duty = ''; this.post = this.prize = null; this.seek = 0; this.left = []; this.bold = this.rng.chance(0.22 * plan.skill.wits); } return (this.last = this.f.team === ATTACK ? this.attack(s, plan) : this.defend(s, plan));
  }
  /** Is it worth to stop working for an enemy in view? */
  sticks(): boolean { const s = this.m.siege, j = s?.job; if (!s || j?.who !== this.f) return false; const rest = j.of - j.t; return rest < 1 || (j.what === 'defuse' && s.left > rest && s.left < j.of + 2.5); }
  /** It has seen somebody of the other side, or has been hit by them. */
  report(o: Fighter): void { if (this.m.siege && !this.m.warm && this.m.nav && this.f.team) planOf(this.m).report(this.f, o); }
  /** It has heard somebody near. */
  heard(o: Fighter, p: V3): void { const s = this.m.siege; if (s && this.m.nav && this.f.team && s.stage === 'hunt') planOf(this.m).noise(this.f, o, p); }

  // ---------------------------------------------------------------- the attackers
  private attack(s: Siege, plan: Plan): Order {
    const f = this.f, b = s.bomb, a = plan.att, t = plan.passed; if (b.set) return this.guard(s, plan); if (!b.by && plan.chosen === f && s.stage !== 'ready') return this.straight('fetch', b.p, 0, false);
    const part = a.parts.get(f), mine = b.by === f; if (mine && s.siteAt(f.player.pos) && s.left < BOMB.plant + 6) return this.straight('plant', f.player.pos, 40, true); if (!part) return this.push(plan, null); const throwing = this.throws(plan, s); if (throwing) return throwing;
    if (t < a.when(f) && s.left > HURRY + eta(part.lane.len) * 0.5) return (s.stage === 'hunt' ? this.pick(mine ? 450 : 700) : null) ?? this.wait(plan, part);
    return mine ? this.carry(s, plan, part) : this.push(plan, part.lane);
  }
  /** Out of sight before the site, until all are there. */
  private wait(plan: Plan, part: Part): Order {
    const p = this.f.player.pos, camp = plan.passed < plan.att.rests ? part.rest : part.camp, key = `wait ${Math.round(camp.x)} ${Math.round(camp.y)}`; if (this.duty !== key || !this.post) { this.duty = key; this.post = { p: camp, ...(plan.outlook(camp, plan.ground.home.def) ?? { yaw: Math.atan2(part.lane.gate.y - camp.y, part.lane.gate.x - camp.x) * 57.2958, pitch: 0 }) }; plan.taken.set(this.f, camp); }
    const d = flat(p, camp), slow = plan.skill.wits > 0.3 && plan.att.style !== 'rush' && plan.passed < 34; return { to: d < 160 ? camp : plan.via(part.lane, p, camp), near: 26, gaze: this.post.yaw, tilt: this.post.pitch, work: false, chase: plan.att.style === 'spread' ? 520 : 300, quiet: slow && d < 480, wary: plan.att.wary };
  }
  /** In, along the way that has been agreed on, and to a place on the site from which one can hold it. */
  private push(plan: Plan, lane: Lane | null): Order {
    const id = plan.att.target, on = id === 'A' ? 'a' as const : 'b' as const, o = this.stand(`push ${id}`, plan, (q) => (q[on] < 800 ? Math.abs(q[on] - 260) * 0.7 + (plan.att.sees(q) ? 0 : 160) : Infinity), [4, 9], 550); return { ...o, to: lane && plan.ground.lanes[id].includes(lane) ? plan.via(lane, this.f.player.pos, o.to) : o.to, wary: plan.att.wary };
  }
  /** The bomb: behind the first ones, and down with it as soon as somebody watches over its carrier. */
  private carry(s: Siege, plan: Plan, part: Part): Order {
    const a = plan.att, f = this.f, p = f.player.pos, mates = this.m.all.filter((x) => x !== f && x.team === f.team && x.dead <= 0), inside = mates.filter((x) => plan.siteOf(x.player.pos) === a.target).length, wait = inside < Math.min(2, mates.length) && plan.passed < a.when(f) + 5.5 && s.left > HURRY * 0.8;
    if (wait && flat(p, part.camp) < 700) return this.wait(plan, part); if (this.m.air.burns(a.place, 60)) a.elsewhere(); const lane = plan.ground.lanes[a.target].includes(part.lane) ? part.lane : null; const o = this.straight('plant', a.place, 22, true); return { ...o, to: lane ? plan.via(lane, p, a.place) : a.place, wary: a.wary };
  }
  /** The bomb ticks: keep everybody away from it, and be gone when it goes off. */
  private guard(s: Siege, plan: Plan): Order {
    if (s.left < RUN) return this.flee(s, plan); const j = s.job, b = s.bomb.p, d = flat(this.f.player.pos, b); if (j?.what === 'defuse' && plan.way(this.f) < 1500) { const toss = d > 380 && d < 1300 && plan.skill.wits > 0.3 ? { p: b, kinds: ['blast', 'fire'] as const, key: `hinder ${this.round}` } : null; return { ...this.straight('hinder', b, 90, false), ...(toss ? { toss } : {}), wary: [b] }; }
    const veils = plan.ground.veils[s.bomb.site ?? 'A'], from = veils.length ? veils[Math.max(0, plan.bots(ATTACK).indexOf(this.f)) % veils.length]! : plan.ground.home.def; return { ...(j ? null : this.pick(420)) ?? this.view('guard', plan, [14, 26], 380, 1150, from), hold: true, wary: veils };
  }

  // ---------------------------------------------------------------- the defenders
  private defend(s: Siege, plan: Plan): Order {
    const f = this.f, b = s.bomb, p = f.player.pos; if (b.set) {
      const job = s.job?.what === 'defuse' ? s.job : null, own = job?.who === f, hands = job?.who ?? plan.chosen ?? f, need = job ? job.of - job.t : eta(hands === f ? plan.way(f) : plan.way(hands)) + (hands.tools ? BOMB.tools : BOMB.defuse) + 0.4; if (s.left < need || (!own && job && s.left < 3) || (!job && this.saves(s, plan))) return this.flee(s, plan);
      if (!plan.storm) return { ...this.stand('meet', plan, (q) => { const w = plan.from(q.p); return w > 420 && w < MEET - 80 ? w * 0.2 + flat(q.p, p) * 0.7 : Infinity; }, [20, 20], 500, b.p), quiet: plan.skill.wits > 0.3 && plan.way(f) < 900, wary: plan.views.map((v) => v.p) };
      const d = flat(p, b.p), o = plan.chosen === f && (!job || own) ? this.straight('defuse', b.p, 40, true) : this.view('cover', plan, [8, 14], 700, 700); return { ...o, ...(d > 420 && d < 1200 && !own && plan.skill.wits > 0.3 ? { toss: { p: b.p, kinds: (plan.chosen === f ? ['smoke', 'flash'] : ['flash']) as readonly Kind[], key: `storm ${this.round}` } } : {}), wary: plan.views.map((v) => v.p) };
    }
    const throwing = this.throws(plan, s); if (throwing) return throwing; const home = plan.def.guardOf(f).home, zone = plan.def.zoneOf(f), come = zone !== home, take = s.stage === 'hunt' && !come && !plan.def.busy(zone) ? this.pick(500) : null; if (take) return take;
    if (zone === 'M') return { ...this.stand('mid', plan, (q) => (q.def < q.att && (plan.lone ? q[on(plan.lone)] > 500 && q[on(plan.lone)] < NEARBY : q.a > 500 && q.b > 500) ? q.risk * 500 + (q.sees ? 0 : 500) - Math.min(3, q.sees) * 90 + Math.max(0, q.def - q.att * 0.7) * 0.4 + plan.mem[DEFEND]!.grave(q.p) * 260 : Infinity), [25, 50], 60), hold: true };
    const lane = plan.def.faces(f, zone); const ahead = (q: Post): boolean => q[on(zone)] < 1700 && q.def < q.att * 1.25 && !!lane && plan.watch(lane).has(q); if (this.bold && !come && plan.passed < 24 && lane && plan.ground.posts.some(ahead)) return { ...this.stand(`look ${zone}`, plan, (q) => (ahead(q) ? Math.abs(q.att / Math.max(1, q.def) - 1) * 500 : Infinity), [18, 24], 90), hold: true, wary: lane.camps }; return { ...this.keep(plan, zone, lane, come), wary: lane ? [lane.gate, ...lane.camps.slice(0, 2)] : [] };
  }
  /** At a site, where one sees the way by which the others come. */
  private keep(plan: Plan, zone: SiteId, lane: Lane | null, come: boolean): Order {
    const k = on(zone), stands = plan.ground.stands[zone], toss = plan.def.tosses.get(this.f), mem = plan.mem[DEFEND]!, { wits } = plan.skill, sees = lane ? plan.watch(lane) : null, off = (q: Post): number => { if (!lane) return 0; const d = flat(q.p, lane.gate); return d < WATCH[0] ? (WATCH[0] - d) * 1.2 : d > WATCH[1] ? (d - WATCH[1]) * 0.8 : 0; };
    const now = lane !== plan.def.laneOf(this.f, zone), p = this.f.player.pos; return { ...this.stand(`${come ? 'help' : 'keep'} ${zone} ${lane ? plan.ground.lanes[zone].indexOf(lane) : 0}`, plan, (q) => (stands.includes(q) ? q[k] * 0.2 + (now ? flat(q.p, p) * 0.7 : 0) + Math.max(0, q.def + 250 - q.att) * 1.2 + (sees && !sees.has(q) ? 480 : 0) + off(q) + q.risk * 150 + (q.spot.zone === zone ? 0 : 120) + mem.grave(q.p) * 260 * wits : Infinity), come ? [12, 20] : [25, 60], come ? 200 : 60, lane ? lane.gate : plan.ground.home.att), hold: true, ...(toss ? { toss } : {}) };
  }
  /** Too little hope is left, and the gun is worth more. */
  private saves(s: Siege, plan: Plan): boolean { if (s.final || plan.skill.wits < 0.3 || !worthy(this.f)) return false; const own = s.standing(DEFEND), foe = s.standing(ATTACK), save = own === 1 ? foe >= 3 : own === 2 && foe >= 5; if (save) plan.say(this.f, 'save', null); return save; }

  // ---------------------------------------------------------------- throws and things
  /** A throw that has been rehearsed is due: to the place from where it goes. */
  private throws(plan: Plan, s: Siege): Order | null { const k = plan.taskOf(this.f); if (!k || s.stage !== 'hunt') return null; const at = k.line.from, p = this.f.player.pos; if (k.at - this.m.time > eta(flat(p, at) * 1.3) + 1.2) return null; this.post = null; this.duty = 'throw'; return { to: at, near: 12, gaze: k.line.yaw, work: false, chase: 0, task: k }; }
  /** Something on the ground is better than what it has; `most`: so far it goes for it. */
  private pick(most: number): Order | null {
    const { m, f } = this, t = m.time, far = most || MOST; if (t > this.seek) {
      this.seek = t + 0.5; this.prize = null; let best = 0; const main = f.arms.items.find((i) => i.w.slot === 1), own = main && main.mag + main.reserve > 0 ? main.w.price : 0, p = f.player.pos; for (const x of m.loot.things) {
        const gain = x.w === null ? (f.team === DEFEND && !f.tools ? 1500 : 0) : x.w.slot === 1 && x.mag + x.reserve >= 8 ? x.w.price - own : 0; if (gain < 600 || this.left.includes(String(x.id))) continue; const d = flat(x.p, p), reach = Math.min(far, DETOUR + gain * FOR_IT); if (d > reach || Math.abs(x.p.z - p.z) > 200 || gain - d * 2 < best) continue;
        if (m.people.some((o) => o !== f && o.kind === 'bot' && o.team === f.team && o.dead <= 0 && m.brains.get(o)?.wants(x.id))) continue; const way = m.nav!.path(p, x.p); if (!way || way.reduce((k, q, i) => k + flat(q, i ? way[i - 1]! : p), 0) > reach * 1.4) { this.left.push(String(x.id)); continue; } best = gain - d * 2; this.prize = x;
      }
    } const x = this.prize; if (!x || !m.loot.things.includes(x)) { this.prize = null; return null; } this.post = null; this.duty = 'pick'; return { to: x.p, near: 18, gaze: null, work: false, chase: 0, take: x };
  }
  wants(id: number): boolean { return this.prize?.id === id; }

  // ---------------------------------------------------------------- what it comes down to
  private straight(duty: string, to: V3, near: number, work: boolean): Order { this.duty = duty; this.post = null; return { to, near, gaze: null, work, chase: 0 }; }
  /** Goes to one of the posts and holds it for a while; the lower the score the better. */
  private stand(duty: string, plan: Plan, score: (q: Post) => number, hold: [number, number], chase: number, from: V3 = this.f.team === ATTACK ? plan.ground.home.def : plan.ground.home.att): Order { return this.hold(duty, plan, () => plan.ground.posts.map((q) => ({ p: q.p, yaw: q.spot.yaw, k: score(q) })), hold, chase, from); }
  /** Goes where it sees the bomb. */
  private view(duty: string, plan: Plan, hold: [number, number], chase: number, most = 1150, from: V3 | null = null): Order { const b = plan.s.bomb.p, p = this.f.player.pos; return this.hold(duty, plan, () => plan.views.map((v) => { const d = flat(v.p, b); return { ...v, k: d > most ? Infinity : Math.abs(d - 420) * 0.5 + flat(v.p, p) * 0.6 }; }), hold, chase, from); }
  /** Away from the bomb, as far as one gets. */
  private flee(s: Siege, plan: Plan): Order { const b = s.bomb.p, p = this.f.player.pos, now = flat(p, b); return now > BOMB.blast + 60 ? { to: p, near: 40, gaze: null, work: false, chase: 0, hold: true } : this.hold('flee', plan, () => { const n = this.m.nav!, own = n.distances(p); return plan.ground.posts.map((q) => { const d = flat(q.p, b), a = n.find(q.p); return { p: q.p, yaw: q.spot.yaw, k: (d < 950 ? (950 - d) * 3 + 1500 : 0) + (a ? own[a.id]! : Infinity) - d * 0.1 }; }); }, [60, 60], 0); }
  private hold(duty: string, plan: Plan, list: () => { p: V3; yaw: number; k: number }[], hold: [number, number], chase: number, from: V3 | null = null): Order {
    const f = this.f, t = this.m.time; if (duty !== this.duty || !this.post || t > this.until) {
      const used = [...plan.taken].filter(([o]) => o !== f && o.dead <= 0 && o.team === f.team).map(([, p]) => p), was = duty === this.duty ? this.post : null; let best: { p: V3; yaw: number } | null = null, low = Infinity;
      for (const q of list()) { if (!Number.isFinite(q.k)) continue; const k = q.k + this.rng.range(0, 420) + (used.some((p) => flat(p, q.p) < 70) ? 2500 : 0) + (was && was.p === q.p ? 600 : 0) + (this.m.air.fires.length && this.m.air.burns(q.p, 50) ? 3000 : 0); if (k < low) { low = k; best = q; } }
      const p = f.player.pos, to = best ?? { p: { ...p }, yaw: f.yaw }; this.post = { p: to.p, ...((from && plan.outlook(to.p, from)) ?? { yaw: to.yaw, pitch: 0 }) }; plan.taken.set(f, to.p); this.duty = duty; this.until = t + eta(flat(to.p, p) * 1.3) + this.rng.range(...hold);
    }
    return { to: this.post.p, near: 26, gaze: this.post.yaw, tilt: this.post.pitch, work: false, chase };
  }
}
const on = (zone: Zone): 'a' | 'b' => (zone === 'A' ? 'a' : 'b');
