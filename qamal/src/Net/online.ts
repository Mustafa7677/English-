/**
 * A match with friends. Every page plays its own player and shows the others a moment late. One page keeps the room: it
 * plays the bots, ends the rounds and begins them; when it goes, another one takes over. Whoever shoots says whom the bullet
 * has hit; whoever is hit says whether that was the end. So nothing needs a server, and nobody waits for anybody.
 */
import { Brain } from '../Bots/brain.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { BOMB, DT } from '../Config/index.ts';
import type { Arena } from '../Game/arena.ts';
import { absorb } from '../Game/armor.ts';
import { bruise, foes, newFighter, type Fighter } from '../Game/fighter.ts';
import { reachOf } from '../Game/hearing.ts';
import { kitOf } from '../Game/kit.ts';
import { AGAIN, alone, Match, type Rules } from '../Game/match.ts';
import { BOT_NAMES } from '../Game/names.ts';
import type { Thing } from '../Game/loot.ts';
import { voiceOf } from '../Game/lure.ts';
import type { Command, GameEvent, Word } from '../Game/session.ts';
import type { BeaconKind } from '../Game/signals.ts';
import { Pace, worded } from '../Game/words.ts';
import { partOf } from '../Game/format.ts';
import { startOf, turn } from '../Game/siege.ts';
import { seatsOf } from '../Game/terms.ts';
import type { MapData } from '../Maps/types.ts';
import { add, ma, scale, v3, type V3 } from '../Physics/vec.ts';
import { eyePos } from '../Player/moveState.ts';
import { carried, fromBelow, inHand, insert, newArms, usable, type ArmsState, type Carried } from '../Weapons/arms.ts';
import type { HitGroup } from '../Weapons/ballistics.ts';
import { weapon, type WeaponDef } from '../Weapons/defs.ts';
import type { Launch } from '../Weapons/lob.ts';
import type { Link } from './link.ts';
import { Puppet } from './puppet.ts';
import { Timeline } from './timeline.ts';
import { pack, unpack, type Fall, type Hit, type Laid, type Line, type News, type Person, type Said, type Toss } from './wire.ts';

/** Ticks between two messages; seconds after which a page that says nothing is taken out; seconds for which hits and falls are repeated. */
const EVERY = 3, SILENT = 3, REPEAT = 1.2;
/** Seconds after the first news within which all pages of a room have been heard. */
const HEARD = 0.3;
/** Seconds within which every page has told where its player stands: only then it counts that a side has nobody. */
const SOON = 1;
/** A line that is broken for a shorter time is not worth a word, seconds. */
const BLINK = 2;
/** Of a grenade that has gone off nothing is left after so many seconds more; smoke that hangs is told of in every so many messages only, for those who come later. Seconds that a message is on its way, about. */
const SPENT = 5, SELDOM = 8, WAY = 0.04;
/** Seconds for which words of a page that has gone may still be on their way. */
const ECHO = 1;
/** So many of the own messages are remembered with the time at which they went out; a new measure of the way there and back counts for so much. */
const MEMORY = 64, FRESH = 0.3;
/** Somebody writes a line after so many seconds at the soonest, and no more than so many of them in such a time; of another page a little more is taken. */
const WRITES = [0.7, 5, 10] as const, READS = [0.2, 8, 10] as const;
/** What a page knows before it has heard from whoever keeps the room. */
const NOTHING: Rules = { mode: 'free', bots: 0, level: 0, goal: 1 };

export interface Entry { link: Link; /** For the one who opens the room. Without rules the page joins a room that is there. */ rules: Rules | null; /** The same room in the town from which everybody comes. */ before?: Online; name: string; seed: number; nav: NavMesh | null; /** Clock of the page, seconds. */ now?: () => number }
/** Another page. `at`: when its last words came; `ping`: milliseconds there and back, once that is known. */
interface Peer { label: string; line: Timeline<News>; last: News; at: number; ping: number | null; heard: number; here: boolean; /** Numbers of the last hit, fall, word and line of text that have counted. */ hit: number; fall: number; word: number; text: number; pace: Pace }
/** What the others have to know about the weapon of somebody who is played here. */
interface Deeds { uses: number; stab: boolean; empty: boolean }
/** Everything on a list of names, and the blade, as somebody carries it. */
function kitted(l: readonly string[]): ArmsState { const a = newArms([weapon('qanjar')]); for (const id of l) { const w = weapon(id), g = a.items.find((i) => i.w === w); if (!g) insert(a, { ...carried(w), ...(w.grenade ? { mag: 1 } : {}) }); else if (w.grenade) g.mag++; } return a; }

export class Online extends Match {
  readonly link: Link; private now: () => number; private peers = new Map<string, Peer>(); /** When pages have gone. */ private gone = new Map<string, number>(); /** Everybody whom other pages move. */ private folk = new Map<number, Puppet>();
  /** How often the room has had a keeper, if this page is it; otherwise 0. */ private term = 0; /** Who keeps the room, if it is another page, and that page's term. */ private boss: string | null = null; private bossTerm = 0; /** Number of the round, 0 as long as nothing is known. */ private round = 0;
  /** The number of bots in the rules with which this round has begun. */ private manned = 0; /** Seconds for which all people have been on one side and the player has to go over. */ private alike = 0;
  /** Where the player would like to stand, in a mode with two sides to choose from; 0 until they or this page have chosen. */ side = 0; /** Seconds since the first news. */ private known = 0; /** The player has not come in yet. */ absent = true; /** The player is not at the keys: once down, they stay down. */ away = false; /** So a round has begun without them. */ private missed = false; /** The town in which the room plays, if this page has another one; nobody can come in from here. */ abroad: string | null = null; /** The town in which it will go on. */ private next: string | null = null; /** Since when the line is broken, and whether for good. */ private cut: number | null = null; private shut = false; private hits: (Hit & { at: number })[] = []; private falls: (Fall & { at: number })[] = []; /** What people who are played here have said and at what they have pointed, and what the player has written. */ private said: (Said & { at: number })[] = []; private lines: (Line & { at: number })[] = []; private writes = new Pace(...WRITES); /** Things that people who are played here have let go or taken. */ private laid: (Laid & { at: number })[] = []; private taken: { id: number; at: number }[] = []; /** Grenades of those who are played here. */ private thrown: (Toss & { at: number; /** Seconds for which it is worth a word. */ long: number })[] = []; /** Numbers of the grenades of other pages that have been shown. */ private shown = new Map<string, Set<number>>(); private tells = 0; /** The own messages of the last seconds: what the clock said in them, and when they went out. */ private sent: { t: number; at: number }[] = []; private count = 0; private quiet = 0; private was: number; private deeds = new WeakMap<Fighter, Deeds>(); private struck: Extract<GameEvent, { type: 'hit' }> | null = null; /** What people who are played elsewhere carry. */ private packs = new Map<number, string[]>(); /** Kills of people who have left. */ private past = new Map<number, { team: number; kills: number }>(); /** The same as the keeper of the room says. */ private told: [number, number] = [0, 0];

  constructor(place: MapData | Arena, loadout: readonly string[], o: Entry) {
    super(place, loadout, o.rules ?? NOTHING, o.seed, o.nav, o.name); this.link = o.link; this.now = o.now ?? ((): number => performance.now() / 1000); this.was = this.now(); this.me.dead = Infinity; this.side = o.before?.stands ?? (o.rules ? 1 : 0); if (o.rules) { this.term = o.before ? o.before.term + 2 : 1; this.round = 1; } // more than somebody who has begun to keep the room meanwhile, because they had not heard where it goes
    o.link.onState = (from, x) => this.hear(from, x); o.link.onLeave = (who) => { this.gone.set(who, this.now()); this.lose(who); }; o.link.onLine = (good) => { this.cut = good ? null : this.cut ?? this.now(); }; o.link.onEnd = () => { this.shut = true; };
  }
  /** This page keeps the room. */
  get keeper(): boolean { return this.term > 0; }
  override get decides(): boolean { return this.term > 0; }
  protected override get present(): boolean { return !this.absent && !(this.away && this.siege); }
  /** The rules are known, so one can come in. */
  get open(): boolean { return this.round > 0 && !this.abroad; }
  /** What is wrong with the line to the others, as the key of a text. */
  get trouble(): 'lineLost' | 'roomShut' | null { return this.shut ? 'roomShut' : this.cut !== null && this.now() - this.cut > BLINK ? 'lineLost' : null; }
  /** Where the player is, or would like to be. */
  get stands(): number { return this.absent ? this.side : this.me.team; }
  /** The other pages: whether their player has come in, on which side they are or would like to be, and whether they are ready. */
  get guests(): { name: string; here: boolean; side: number; ready: boolean }[] { return [...this.peers.values()].filter((p) => p.here).map(({ last: n }) => { const f = n.people.find((x) => x.id === n.me); return { name: n.name, here: !!f, side: n.side, ready: !!f?.ready }; }); }
  override get warmth(): number { return BOMB.warm; } override get awaits(): boolean { return this.takers.length < 2; }
  /** Two sides, and only people on them. */
  private get bare(): boolean { const { mode, bots } = this.rules; return !bots && (mode === 'bomb' || mode === 'teams'); }
  /** Nothing is being fought for, so whoever goes or comes harms nobody. */
  private get loose(): boolean { const s = this.siege; return !s || s.stage === 'warm' || s.stage === 'ready'; }
  /** The people who have come in, also those who are not at the keys. */
  private get inside(): Fighter[] { return this.all.filter((f) => !this.bot(f) && (f !== this.me || !this.absent)); }
  override get vacant(): boolean { const s = this.siege; if (!s || !this.bare || !this.loose || (s.stage === 'ready' && s.left > s.terms.ready - SOON)) return false; const l = this.inside.filter((f) => s.stage === 'warm' || f.dead <= 0); return [1, 2].some((t) => !l.some((f) => f.team === t)); }
  /** The bots of a round stay until it is over, whatever the rules say by now: it must not be won because somebody was sent home. */
  protected override get crew(): readonly [number, number] { const now = this.wants(this.rules.bots); if (this.loose) return [now, now]; const then = this.wants(this.manned); return [Math.min(now, then), Math.max(now, then)]; }
  /** The rules say something else about the bots than when this round began, so it changes with the next one. */
  get due(): boolean { return !this.loose && this.wants(this.rules.bots) !== this.wants(this.manned); }
  /** Whoever keeps the room says how many bots there are beside one person: at once before the match and before a round, otherwise from the next round on. */
  staff(n: number): void { if (!this.term) return; const s = this.siege, had = new Set(this.people); this.rules = { ...this.rules, bots: n }; if (!this.loose) return; this.fill(); if (s?.stage !== 'ready') return; s.deal(); for (const f of this.people) if (!had.has(f)) this.place(f, true); }
  /** Before the match: somebody who still looks at the page of the room would like to stand there. */
  private meant(team: number): boolean { return this.warm && this.guests.some((g) => !g.here && g.side === team); }
  /** Where only people play nobody should be without somebody to play against. If all of them are on one side, one goes over: somebody who wants to, otherwise the last by number, and if possible not one who has just come. */
  private odd(came?: ReadonlySet<Fighter>): Fighter | null {
    if (!this.bare || !this.loose || this.phase === 'end') return null; const l = this.inside, at = l[0]?.team; if (l.length < 2 || l.some((f) => f.team !== at)) return null; const keen = l.filter((f) => f.wish && f.wish !== at), q = l.filter((f) => !came?.has(f));
    return !keen.length && this.meant(3 - at!) ? null : (keen.length ? keen : q.length ? q : l).reduce((a, b) => (b.id > a.id ? b : a));
  }
  /** Every page finds the same one. */
  protected override even(came: ReadonlySet<Fighter>): void { const f = this.odd(came); if (f) this.swap(f); }
  override get sides(): [number, number] { if (this.siege) return super.sides; const s = super.sides, p = this.before; return [s[0] + p[0], s[1] + p[1]]; }
  /** What people who have left had done for the two sides. */
  private get before(): [number, number] { if (!this.term) return this.told; const n: [number, number] = [0, 0]; for (const o of this.past.values()) if (o.team) n[o.team - 1]! += o.kills; return n; }

  /** The player comes in: with the bomb on the side that they like, otherwise on the smaller one, away from enemies, in a race where the last one is. */
  enter(): void {
    if (!this.absent || !this.open || this.full) return; const m = this.me, mode = this.rules.mode; this.absent = false; m.team = 0; m.team = alone(mode) ? 0 : mode === 'together' ? 1 : this.siege ? this.seat() : this.smaller(); if (this.siege) { m.money = 0; m.money = this.purse(m.team); this.strip(m); } if (mode === 'race' && this.people.length) m.kills = Math.max(m.kills, Math.min(...this.people.map((f) => f.kills))); m.look = m.team ? (m.team === 1 ? 'att' : 'def') : [...this.folk.values()].filter((p) => !p.bot).length % 2 ? 'def' : 'att'; this.place(m, true); if (this.siege && !this.siege.open) m.dead = Infinity; this.missed = false; this.quiet = 0;
  }
  override get chats(): boolean { return !this.absent && this.open && [...this.peers.values()].some((p) => p.here); }
  override write(text: string, all: boolean): boolean {
    const t = worded(text), f = this.me; if (!t || !this.chats || !this.writes.may(this.time)) return false; const x = { n: ++this.count, text: t, all: all || !f.team, down: f.dead > 0 }; this.lines.push({ ...x, at: this.time }); this.emit({ type: 'chat', who: f, text: t, all: x.all }); return true;
  }
  /** Whoever has fallen tells nothing to enemies who still stand, as long as the round is not decided. */
  private reads(f: Fighter, x: Line): boolean { const s = this.siege; return (f.team > 0 && f.team === this.me.team) || (x.all && (!x.down || this.me.dead > 0 || !s || (s.stage !== 'hunt' && s.stage !== 'ticking'))); }
  override bot(f: Fighter): boolean { return f.kind === 'bot' || (this.folk?.get(f.id)?.bot ?? false); }
  override ping(f: Fighter): number | null { const o = this.folk.get(f.id), p = o && !o.bot ? this.peers.get(o.by) : undefined; return p?.here && p.ping !== null ? Math.round(p.ping) : null; }
  override belongings(f: Fighter): readonly Carried[] { const l = f.kind === 'far' ? this.packs.get(f.id) : undefined; return l ? kitted(l).items : super.belongings(f); }
  /** Bots make room, but where only people are there is no place for one more. Without bots an empty side comes first, if nobody else is about to take it. */
  private seat(): number { const want = (this.side ||= this.lighter()), n = (t: number): number => this.people.filter((f) => f.team === t && !this.bot(f)).length; return n(want) >= seatsOf(this.rules) || (this.bare && n(want) && !n(3 - want) && !this.meant(3 - want)) ? 3 - want : want; }
  /** Nobody else can come in with the bomb: people have taken all the places. */
  get full(): boolean { return this.absent && !!this.siege && [1, 2].every((t) => this.people.filter((f) => f.team === t && !this.bot(f)).length >= seatsOf(this.rules)); }
  /** Where fewer of the others are or would like to be. */
  private lighter(): number { const n = [0, 0]; for (const p of this.peers.values()) if (p.here && p.last.side) n[p.last.side - 1]!++; return n[1]! < n[0]! ? 2 : 1; }
  leave(): void { this.release().leave(); }
  /** Stops listening and gives the line back, for a room that goes on in another town. */
  release(): Link { const l = this.link; l.onState = l.onLeave = l.onLine = l.onEnd = () => {}; return l; }
  /** Tells everybody in which town the room will go on; only the keeper can. To be said again and again until this page is there, because words may get lost. */
  move(id: string): void { if (!this.term) return; this.next = id; this.time += DT; this.tell(); } // later than the last words, or they would count as old

  // ---------------------------------------------------------------- one tick
  override tick(c: Command): void {
    const now = this.now(); if (now - this.was > 0.5) for (const p of this.peers.values()) if (p.here) p.heard = Math.max(p.heard, now - 0.1); this.was = now; // this page has slept, not the others
    this.watch(now); this.follow(now); if (!this.side && this.open && (this.known += DT) > HEARD) this.side = this.lighter(); if (this.away && this.me.dead > 0) this.me.dead = Math.max(this.me.dead, 0.4); if (this.missed && this.present) { this.missed = false; if (this.siege?.open) { this.place(this.me, true); this.emit({ type: 'spawn' }); } }
    if (this.loose) this.manned = this.rules.bots; this.alike = this.odd() === this.me ? this.alike + DT : 0; if (this.alike > SOON) { this.alike = this.me.wish = 0; this.swap(this.me); if (this.present) { this.place(this.me, true); this.emit({ type: 'spawn' }); } }
    super.tick(c); if (this.term && this.phase === 'play' && !this.siege) for (const f of this.all) { const n = f.team ? this.sides[f.team - 1]! : f.kills; if (n >= this.rules.goal) { super.judge(f); break; } } const bots = this.people.filter((f) => f.kind === 'bot').length, [few, many] = this.crew; if (this.term && this.siege?.open && (bots > many || (this.warm && bots < few))) this.fill(); if (--this.quiet <= 0) { this.quiet = EVERY; this.tell(); }
  }
  /** Only the keeper ends a round, and once in every tick is enough. */
  protected override judge(): void {}
  protected override over(): void { if (this.term) this.restart(); else this.left = 0; }
  /** Begins anew for everybody; only the keeper can. */
  override restart(): void { if (this.term) super.restart(); }
  override renew(clean = false): void { if (this.term) this.round++; this.hits = []; this.falls = []; this.thrown = []; this.laid = []; this.taken = []; if (clean) { this.past.clear(); this.told = [0, 0]; for (const p of this.folk.values()) p.f.kills = p.f.heads = p.f.deaths = p.f.assists = p.f.stars = p.f.dealt = 0; } super.renew(clean); this.missed = !this.absent && !this.present; }

  // ---------------------------------------------------------------- what others do
  /** Puts everybody whom other pages play where they were a moment ago. */
  private follow(now: number): void {
    const seen = new Set<number>(); for (const p of this.peers.values()) {
      const m = p.here ? p.line.look(now, DT) : null; if (!m) continue; for (const b of m.b.people) { if (!this.may(p, m.b, b)) continue; const o = this.puppet(p, b, m.b); if (!o) continue; seen.add(b.id); this.packs.set(b.id, b.pack); const f = o.f, had = f.works; f.works = b.works && !b.down; if (had && !f.works) f.arms.phase = 'none'; f.sheds = b.sheds ? DT : 0; if (m.b.round === this.round) { Object.assign(f, { team: b.team, look: b.look, kills: b.kills, heads: b.heads, deaths: b.deaths, rounds: [b.mag, b.reserve], wish: b.wish ? 3 - b.team : 0, asks: b.asks, money: b.money, armor: b.armor, helmet: b.helmet, tools: b.tools, ready: b.ready, assists: b.assists, stars: b.stars, dealt: b.dealt }); }
        if (o.step(m.a.people.find((x) => x.id === b.id) ?? b, b, m.k, m.ahead, { world: this.world, bodies: [], rng: this.rng, frozen: false, emit: (e) => this.does(f, e) })) { f.harmed.clear(); this.emit({ type: 'revive', who: f }); } }
    }
    // bots stay as they are until somebody keeps the room again
    for (const [id, o] of this.folk) if (!seen.has(id) && !(o.bot && (!this.boss || !this.peers.get(this.boss)?.here))) this.out(o);
  }
  /** Every page speaks for its own player, the keeper also for the bots. */
  private may(p: Peer, n: News, x: Person): boolean { return x.bot < 0 ? x.id === n.me : p.label === this.boss && n.term > 0; }
  private puppet(p: Peer, x: Person, n: News): Puppet | null {
    const o = this.folk.get(x.id), name = x.bot < 0 ? n.name : BOT_NAMES[x.bot]!; if (o) { if (o.by !== p.label) { if (!o.bot) return null; o.by = p.label; } o.f.name = name; return o; } if (this.all.some((f) => f.id === x.id)) return null;
    const f = newFighter({ id: x.id, name, team: x.team, look: x.look, kind: 'far' }, [x.weapon]), q = new Puppet(f, p.label, x.bot >= 0); f.dead = Infinity; this.folk.set(x.id, q); this.people.push(f); this.past.delete(x.id); if (!q.bot) this.emit({ type: 'visit', who: f, here: true }); return q;
  }
  private out(o: Puppet): void { this.folk.delete(o.f.id); this.drop(o.f); if (o.bot) return; if (o.f.kills) this.past.set(o.f.id, { team: o.f.team, kills: o.f.kills }); this.emit({ type: 'visit', who: o.f, here: false }); }
  /** What somebody does who is played elsewhere: it can be seen and heard, but it hurts nobody here. */
  private does(f: Fighter, e: GameEvent): void {
    this.voice(f)(e); const far = reachOf(e); if (far) this.noise(f, far); if (e.type === 'fire') this.voice(f)({ type: 'shot', w: e.w, flights: this.arena.volley(eyePos(f.player), e.dirs, e.w, this.all.filter((o) => o !== f && o.dead <= 0)), tracer: e.tracer || f.arms.shots % 2 === 0 });
    else if (e.type === 'strike') this.arena.slash(eyePos(f.player), f.yaw, f.pitch, e.w, e.stab, this.all.filter((o) => o !== f && o.dead <= 0), this.voice(f), true);
  }

  /** Counts what the others have to be shown again. */
  protected override voice(f: Fighter): (e: GameEvent) => void {
    const say = super.voice(f); if (f.kind === 'far') return say; let d = this.deeds.get(f); if (!d) this.deeds.set(f, (d = { uses: 0, stab: false, empty: false })); const own = d; return (e) => { if (e.type === 'fire' || e.type === 'swing' || e.type === 'throw') { own.uses++; if (e.type === 'swing') own.stab = e.stab; else if (e.type === 'throw') own.stab = fromBelow(e.power); } else if (e.type === 'reload') own.empty = e.empty; say(e); };
  }
  protected override strike(f: Fighter, o: Fighter, damage: number, group: HitGroup, w: WeaponDef, dir: V3, p: V3, from?: V3, how = 0): void { if (f === this.me) this.struck = { type: 'hit', id: o.id, group, damage: Math.min(o.hp, absorb(o, damage, group, w).health), killed: false, p, ...(!foes(f, o) && { mate: true }) }; super.strike(f, o, damage, group, w, dir, p, from, how); }
  protected override toss(f: Fighter, w: WeaponDef, l: Launch): void { const g = w.grenade!; this.thrown.push({ n: ++this.count, by: f.id, w: w.id, age: 0, pos: l.pos, vel: l.vel, at: this.time, long: g.trigger === 'time' ? REPEAT : SPENT + (g.duration ?? 0) + (g.fade ?? 0) }); super.toss(f, w, l); }
  /** Blows to people who are played elsewhere are sent there. */
  override hurt(o: Fighter, damage: number, by: Fighter | null, group: HitGroup, w: WeaponDef | null, dir: V3, from?: V3, how = 0): boolean {
    if (o.kind !== 'far') return super.hurt(o, damage, by, group, w, dir, from, how); if (o.dead > 0 || o.safe > 0 || this.phase !== 'play' || !by || !w) return false; if (!this.siege?.still && foes(by, o)) { const lost = Math.min(o.hp, absorb(o, damage, group, w).health); by.dealt += lost; bruise(o, by.id, lost, w); } this.hits.push({ n: ++this.count, who: o.id, by: by.id, w: w.id, group, damage, dir, how, at: this.time }); return false;
  }
  protected override fell(o: Fighter, by: Fighter | null, w: WeaponDef | null, head: boolean, dir: V3, how = 0): void { this.falls.push({ n: ++this.count, who: o.id, by: by?.id ?? 0, w: w?.id ?? null, head, dir, how, aid: this.aid(o, by)?.id ?? 0, at: this.time }); super.fell(o, by, w, head, dir, how); }
  protected override lay(f: Fighter, c: Carried | null, far: number, turn = 0): Thing | null { const t = super.lay(f, c, far, turn); if (t) this.laid.push({ ...this.lying(t), at: this.time }); return t; }
  override utter(w: Word): void { if (w.who.kind !== 'far') this.said.push({ n: ++this.count, by: w.who.id, what: w.what, mark: null, alone: false, site: w.site, many: w.n, p: { ...w.p }, at: this.time }); super.utter(w); }
  protected override marked(f: Fighter, kind: BeaconKind, p: V3, alone: boolean): void { if (f.kind !== 'far') this.said.push({ n: ++this.count, by: f.id, what: null, mark: kind, alone, site: null, many: 0, p: { ...p }, at: this.time }); super.marked(f, kind, p, alone); }
  override take(f: Fighter, t: Thing): void { this.taken.push({ id: t.id, at: this.time }); super.take(f, t); }
  private lying(t: Thing): Laid { return { id: t.id, w: t.w?.id ?? null, mag: t.mag, reserve: t.reserve, p: t.p, yaw: t.yaw, by: t.by }; }

  // ---------------------------------------------------------------- messages
  private tell(): void {
    const t = this.time, fresh = <T extends { at: number }>(l: T[]): T[] => l.filter((x) => t - x.at < REPEAT); this.hits = fresh(this.hits); this.falls = fresh(this.falls); this.thrown = this.thrown.filter((x) => t - x.at < x.long); this.laid = fresh(this.laid); this.taken = fresh(this.taken); this.said = fresh(this.said); this.lines = fresh(this.lines); const old = ++this.tells % SELDOM === 0, lie = this.loot.things, all = old && this.term > 0 && lie.length ? Array.from({ length: Math.min(8, lie.length) }, (_, i) => this.lying(lie[((this.tells / SELDOM) * 8 + i) % lie.length]!)).filter((x) => !this.laid.some((y) => y.id === x.id)) : []; const gone = this.next !== null, own = gone ? [] : this.all.filter((f) => f.kind === 'bot' || (f === this.me && !this.absent)), w = this.winner;
    const now = this.now(), echoes = old ? [...this.peers.values()].filter((p) => p.here).map((p) => ({ to: p.last.me, t: p.last.t, held: now - p.at })) : []; this.sent.push({ t, at: now }); if (this.sent.length > MEMORY) this.sent.shift();
    this.link.send(pack({ t, me: this.me.id, name: this.me.name, side: this.stands, term: this.term, round: gone ? 0 : this.round, people: own.map((f) => this.report(f)), hits: this.hits, falls: this.falls, throws: this.thrown.filter((x) => old || t - x.at < REPEAT).map((x) => ({ ...x, age: t - x.at })), said: gone ? [] : this.said, lines: gone ? [] : this.lines, laid: gone ? [] : [...all, ...this.laid], taken: gone ? [] : this.taken.map((x) => x.id), glass: this.arena.broken, echoes, keeper: this.term ? { map: this.next ?? this.map.meta.id, over: this.phase === 'end', left: Math.max(0, this.left), winner: w === null ? 0 : typeof w === 'number' ? -w : w.id, rules: this.rules, past: this.before } : null, siege: this.term && !gone ? this.siege?.state ?? null : null }));
  }
  private report(f: Fighter): Person {
    const s = f.player, a = f.arms, d = this.deeds.get(f), loads = a.phase === 'reload' || a.phase === 'shellStart' || a.phase === 'shell' || a.phase === 'pin' || a.phase === 'held'; return { id: f.id, team: f.team, look: f.look, pos: s.pos, vel: s.vel, yaw: f.yaw, pitch: f.pitch, duck: s.duck, ground: s.onGround, ladder: s.onLadder, down: f.dead > 0, safe: f.safe > 0, reload: loads ? (a.phase === 'reload' && d?.empty ? 'full' : 'part') : 'no', weapon: inHand(a).w.id, hp: f.hp, uses: d?.uses ?? 0, stab: d?.stab ?? false, zoom: a.zoom, mag: inHand(a).mag, reserve: inHand(a).reserve, kills: f.kills, heads: f.heads, deaths: f.deaths, life: f.life, bot: f.kind === 'bot' ? BOT_NAMES.indexOf(f.name) : -1, works: f.works, sheds: f.sheds > 0, wish: f.wish !== 0, asks: f.asks, money: f.money, armor: f.armor, helmet: f.helmet, tools: f.tools, ready: f.ready, assists: f.assists, stars: f.stars, dealt: f.dealt, pack: this.siege ? a.items.flatMap((x) => (x.w.melee || !usable(x) ? [] : x.w.grenade ? Array<string>(x.mag).fill(x.w.id) : [x.w.id])) : [] };
  }
  private hear(from: string, x: unknown): void {
    const n = unpack(x), now = this.now(); if (!n || from === this.link.me || now - (this.gone.get(from) ?? -ECHO) < ECHO) return; let p = this.peers.get(from); if (p && p.last.me !== n.me) { this.lose(from); p = undefined; }
    if (!p) { p = { label: from, line: new Timeline(), last: n, at: now, ping: null, heard: now, here: true, hit: Math.max(0, ...n.hits.map((h) => h.n)), fall: Math.max(0, ...n.falls.map((h) => h.n)), word: Math.max(0, ...n.said.map((h) => h.n)), text: Math.max(0, ...n.lines.map((h) => h.n)), pace: new Pace(...READS) }; this.peers.set(from, p); } if (!p.line.push(n, now)) return; p.last = n; p.heard = p.at = now; p.here = true; this.clock(p, n, now); this.obey(p, n);
    // hits and falls count once, and only in the round in which they happen
    const same = n.round === this.round; for (const h of n.hits) if (h.n > p.hit) { p.hit = h.n; if (same) this.struckBy(p, h); } for (const d of n.falls) if (d.n > p.fall) { p.fall = d.n; if (same) this.fallen(p, d); }
    for (const x of n.said) if (x.n > p.word) { p.word = x.n; this.says(p, x, same); } for (const x of n.lines) if (x.n > p.text) { p.text = x.n; const f = this.of(p, n.me); if (f && this.reads(f, x) && p.pace.may(now)) this.emit({ type: 'chat', who: f, text: x.text, all: x.all }); }
    if (same && this.siege) { for (const id of n.taken) { const t = this.loot.take(id); if (t) this.emit({ type: 'loot', what: 'taken', thing: t, who: null }); } for (const x of n.laid) this.lies(x); }
    if (same) for (const x of n.throws) this.fly(p, x); if (same && n.glass) this.map.glass.forEach((g, i) => { if (n.glass & (1 << i) && !(this.arena.broken & (1 << i))) this.arena.break(i, scale(g.corners.reduce((s, c) => add(s, c), v3()), 1 / g.corners.length), g.n); });
  }
  /** That page says when it has heard which words of this one, so the way there and back is known without a clock that both share. */
  private clock(p: Peer, n: News, now: number): void { for (const e of n.echoes) { const s = e.to === this.me.id ? this.sent.find((x) => Math.abs(x.t - e.t) < 6e-4) : undefined; if (!s) continue; const ms = Math.max(0, now - s.at - e.held) * 1000; p.ping = p.ping === null ? ms : p.ping + (ms - p.ping) * FRESH; } }
  /** Somebody who is played by that page. */
  private of(p: Peer, id: number): Fighter | null { const o = this.folk.get(id); return o && o.by === p.label ? o.f : null; }
  /** Somebody who is played by that page says something, or points at something. The bots of this page listen to people. */
  private says(p: Peer, x: Said, same: boolean): void {
    const f = this.of(p, x.by); if (!f) return; if (x.mark) { if (same) { this.signals.put(f, x.mark, x.p); this.marked(f, x.mark, x.p, x.alone); } return; } const w: Word = { who: f, what: x.what!, site: x.site, n: x.many, p: x.p }; if (this.bot(f)) this.utter(w); else this.spoken(w);
  }
  /** A grenade of another page takes the same way here. */
  private fly(p: Peer, x: Toss): void { let s = this.shown.get(p.label); if (!s) this.shown.set(p.label, (s = new Set())); if (s.has(x.n)) return; s.add(x.n); const by = this.of(p, x.by); this.air.toss(weapon(x.w), { pos: x.pos, vel: x.vel }, by, this.onAir, x.age + WAY, by && voiceOf(this.belongings(by))); }
  /** Something lies there that somebody elsewhere has let go. */
  private lies(x: Laid): void { const who = this.all.find((f) => f.id === x.by) ?? null, at = who?.player.pos ?? x.p, t: Thing = { ...x, w: x.w ? weapon(x.w) : null, from: v3(at.x, at.y, at.z + 40), age: 0 }; if (this.loot.lay(t)) this.emit({ type: 'loot', what: 'laid', thing: t, who }); }
  private struckBy(p: Peer, h: Hit): void { const by = this.of(p, h.by), o = this.all.find((f) => f.id === h.who && f.kind !== 'far'), w = weapon(h.w); if (by && o && this.share(by, o, w)) this.hurt(o, h.damage, by, h.group, w, h.dir, w.grenade ? ma(o.player.pos, h.dir, -100) : undefined, h.how); }
  private fallen(p: Peer, d: Fall): void {
    const o = this.of(p, d.who), q = this.folk.get(d.who); if (!o || !q || o.dead > 0) return; const by = d.by ? this.all.find((f) => f.id === d.by) ?? null : null, w = d.w ? weapon(d.w) : null; q.over = o.life; o.dead = Infinity; o.hp = 0; o.deaths++; const aid = d.aid ? this.all.find((f) => f.id === d.aid) ?? null : null; if (this.phase === 'play') { if (by && by !== o) this.charge(by, o, w, d.head); if (aid && aid.kind !== 'far') aid.assists++; }
    this.emit({ type: 'kill', who: o, by, w, head: d.head, dir: d.dir, aid, how: d.how }); if (by === this.me && this.struck?.id === o.id) this.emit({ ...this.struck, killed: true });
  }

  // ---------------------------------------------------------------- who keeps the room
  /** Listens to whoever keeps the room, if this page does not do it better. */
  private obey(p: Peer, n: News): void {
    if (!n.term) { if (this.boss === p.label) this.boss = null; return; } const mine = this.term || this.bossTerm, who = this.term ? this.link.me : this.boss ?? '\uffff'; if (this.boss !== p.label && (n.term < mine || (n.term === mine && p.label > who))) return; if (this.term) this.resign(p.label); this.boss = p.label; this.bossTerm = n.term;
    const k = n.keeper; if (!k) return; this.abroad = k.map === this.map.meta.id ? null : k.map; if (this.abroad) return; this.rules = { ...k.rules }; this.told = k.past; const first = !this.round, x = n.siege; if (first) this.arrange(); const s = this.siege;
    if (n.round !== this.round) { this.round = n.round; if (first) this.arena.mend(); else { if (s && x) { const part = partOf(x.round, this.rules.goal, s.kind); s.settle(x); if ((x.turns - s.turns) % 2) { turn(this.me); this.side = 3 - this.side; } if (x.match === s.match && part.n !== s.part.n) this.anew(startOf(part, this.terms)); } this.renew(!s || !x || x.match !== s.match); } if (s && x) { s.follow(x, this.carrier(x.by), first); if (!first && !s.open) this.me.dead = Infinity; } } else if (s && x) s.follow(x, this.carrier(x.by));
    if (k.over && this.phase !== 'end') { this.phase = 'end'; this.winner = k.winner < 0 ? -k.winner : this.all.find((f) => f.id === k.winner) ?? null; this.emit({ type: 'round', phase: 'end' }); } if (this.phase === 'end') this.left = k.left;
  }
  private carrier(id: number): Fighter | null { return id ? this.all.find((f) => f.id === id) ?? null : null; }
  private lose(who: string): void { this.peers.delete(who); for (const o of [...this.folk.values()]) if (o.by === who && !o.bot) this.out(o); if (this.boss === who) this.boss = null; }
  private watch(now: number): void {
    for (const p of this.peers.values()) if (p.here && now - p.heard > SILENT) { p.here = false; if (this.boss === p.label) this.boss = null; }
    // the first of those who know the room keeps it from now on
    if (this.term || this.boss || !this.round) return; for (const p of this.peers.values()) if (p.here && p.last.round && p.label < this.link.me) return; this.term = this.bossTerm + 1;
    for (const o of [...this.folk.values()]) if (o.bot) { const f = o.f; this.folk.delete(f.id); f.kind = 'bot'; f.dead = f.dead > 0 ? (this.siege && !this.warm ? Infinity : AGAIN) : 0; const w = inHand(f.arms).w; if (this.siege) { f.arms = kitted(this.packs.get(f.id) ?? []); f.arms.active = Math.max(0, f.arms.items.findIndex((i) => i.w === w)); const c = inHand(f.arms); if (f.rounds && !w.grenade && c.w === w) [c.mag, c.reserve] = f.rounds; this.keep(f); } else f.arms = newArms(kitOf(w.slot === 1 ? w.id : 'qasqyr', w.slot === 2 ? w.id : 'tulki').map(weapon)); f.rounds = null; this.deeds.set(f, { uses: o.uses ?? 0, stab: false, empty: false }); if (this.nav) this.brains.set(f, new Brain(f, this, this.rng.int(1, 1e9))); } this.manned = Math.max(this.manned, this.people.filter((f) => f.kind === 'bot').length + Math.max(1, this.takers.length) - 1); /* they have been in this round, also if this page has only just come */ this.fill();
  }
  /** Another page keeps the room, and its bots are the right ones. */
  private resign(to: string): void { this.term = 0; for (const f of this.people) if (f.kind === 'bot') { f.kind = 'far'; this.brains.delete(f); const o = new Puppet(f, to, true); o.uses = this.deeds.get(f)?.uses ?? null; this.folk.set(f.id, o); } }
}
