/**
 * A match: the player among bots, and friends if a room is open. Everybody comes back a few seconds after a fall; the first
 * to reach the goal wins the round. Knows nothing about screens or networks.
 */
import { BOMB, CAM, DT, HEAR, LOB, MONEY, SHOOT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { TEAM, type MapData } from '../Maps/types.ts';
import type { Look } from '../Models/wear.ts';
import { angleDelta, DEG, v3, type V3 } from '../Physics/vec.ts';
import type { CollisionWorld } from '../Physics/world.ts';
import { Brain, LEVELS } from '../Bots/brain.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { Orders } from '../Bots/orders.ts';
import { planOf } from '../Bots/plan.ts';
import { B } from '../Input/buttons.ts';
import { widest } from '../Bots/quarters.ts';
import { eyePos, hullHeight, newMoveState, type MoveState } from '../Player/moveState.ts';
import { carried, inHand, insert, newArms, remove, usable, type ArmsEvent, type ArmsState, type Carried } from '../Weapons/arms.ts';
import type { Flight, HitGroup } from '../Weapons/ballistics.ts';
import { isWeapon, weapon, type WeaponDef } from '../Weapons/defs.ts';
import { launchOf, type Launch } from '../Weapons/lob.ts';
import { chestOf } from './aim.ts';
import { blastOn, dazzleOf, type Airborne, type AirEvent } from './airborne.ts';
import { Arena, equip, issue } from './arena.ts';
import { absorb } from './armor.ts';
import { bruise, foes, newFighter, roomOf, stepFighter, strayOf, type Fighter } from './fighter.ts';
import { singe } from './flames.ts';
import { reachOf } from './hearing.ts';
import { kitFor, kitOf } from './kit.ts';
import { legacy, Loot, restOf, type Thing } from './loot.ts';
import { voiceOf } from './lure.ts';
import { BOT_NAMES, type Cast } from './names.ts';
import { HOW, type Call, type Command, type GameEvent, type Mark, type Session, type Word } from './session.ts';
import { basket, buy, pocketsOf, refuse, sell, startKit } from './shop.ts';
import { lookOf, Siege, turn, type SiteId } from './siege.ts';
import { Signals, type Beacon, type BeaconKind } from './signals.ts';
import { termsOf, type Named, type Terms } from './terms.ts';

/**
 * Everybody for themselves, two sides, all people together against the bots, or two sides with a bomb. In a race every fall
 * of an enemy gives the next weapon, and snipers all have the same rifle; there, too, everybody is on their own.
 */
export type Mode = 'free' | 'teams' | 'together' | 'bomb' | 'race' | 'snipers';
export const MODES: readonly Mode[] = ['free', 'teams', 'together', 'bomb', 'race', 'snipers'];
/** Are there no sides in this mode? */
export const alone = (m: Mode): boolean => m === 'free' || m === 'race' || m === 'snipers';
export interface Rules extends Named { mode: Mode; /** With the bomb: beside one person. Others who come take the places of bots. */ bots: number; /** Strength of the bots, 0..3. */ level: number; /** Falls of enemies that win a round, in a race the number of weapons; with the bomb: rounds that win the match. */ goal: number; /** With the bomb: weapons hurt the own side too, though less. */ friendly?: boolean; /** With the bomb: everybody warms up before the match. */ warm?: boolean }

/** Seconds until the next life, seconds of protection after it, seconds for which the result of a round is shown. */
export const AGAIN = 3, SAFE = 1.6, RESULT = 9;
/** Seconds for which a page repeats that somebody has put the bomb down. */
const SHED = 0.3;
/** Seconds until healing begins, health per second. */
const HEAL_AFTER = 5, HEAL = 14;
/** What bots like to carry; the more often a name stands here, the more often it is seen. */
const TASTE = ['qasqyr', 'qasqyr', 'qasqyr', 'qasqyr', 'qasqyr', 'sunqar', 'sunqar', 'sunqar', 'sunqar', 'sunqar', 'tarlan', 'tarpan', 'burkit', 'lashyn', 'lashyn', 'saryshaian', 'ara', 'qarlygash', 'borsyq', 'shegirtke', 'ayu', 'kirpi', 'qodas', 'nar', 'jebe', 'jebe'], HANDS = ['tulki', 'torgai', 'susar', 'aibalta', 'bodene', 'qarsaq'];
/** How many of those who warm up have the long rifle. */
const LONG = 0.15;
/** So far a gun is thrown to somebody, and so near to them it has to come to lie, HU. */
const THROWN = 420, FEET = 36;
const REST: Command = { buttons: 0, pressed: 0, yaw: 0, pitch: 0, select: null };

export class Match implements Session {
  readonly arena: Arena; readonly map: MapData; readonly world: CollisionWorld; readonly dummies = []; readonly me: Fighter; people: Fighter[] = []; readonly nav: NavMesh | null; rules: Rules;
  time = 0; phase: 'play' | 'end' = 'play'; /** Seconds until the next round, while the result is shown. */ left = 0; /** Who won the round: a person, or the number of a side. */ winner: Fighter | number | null = null;
  spawnYaw = 90; shade = 1; emit: (e: GameEvent) => void = () => {}; /** Bots do nothing. */ asleep = false; /** Decides instead of the bots themselves. */ command: ((f: Fighter) => Command) | null = null; /** The rounds with the bomb, if that is what is played. */ siege: Siege | null = null; /** What lies about on the ground meanwhile. */ readonly loot = new Loot();
  /** Who still has what they had: they have survived the last round. */ private keeps = new Set<Fighter>();
  readonly brains = new Map<Fighter, Brain>(); /** How often bots have come into each quarter of the town. */ readonly outings: number[] = []; readonly rng: Rng; /** What people of a side point at. */ readonly signals = new Signals(this); /** What they ask of its bots. */ readonly orders = new Orders(this);

  /** Bots whose names were told before. */ private cast: Cast | null;

  /** `side`: where the player wants to stand, if there are two sides to choose from. */
  constructor(place: MapData | Arena, loadout: readonly string[], rules: Rules, seed = 1, nav: NavMesh | null = null, name = '', side = 1, cast: Cast | null = null) {
    this.cast = cast; this.arena = place instanceof Arena ? place : new Arena(place); this.map = this.arena.map; this.world = this.arena.world; this.nav = nav; this.rules = { ...rules }; this.rng = new Rng(seed); this.arena.mend(); this.arena.onGlass = (pane, p, dir) => this.emit({ type: 'glass', pane, p, dir });
    const team = alone(rules.mode) ? 0 : rules.mode === 'together' ? 1 : side; this.me = newFighter({ id: this.newId(), name, team, look: team === 2 ? 'def' : 'att', kind: 'me' }, loadout); this.me.money = this.terms.start; this.arrange(); this.fill(); for (const f of this.all) this.place(f, true); if (!this.warm) this.siege?.begin();
  }
  /** The numbers of this kind of a match with the bomb. */
  get terms(): Terms { return termsOf(this.rules); }
  /** The player takes part. */
  protected get present(): boolean { return true; }
  /** This page says how a round goes; in a room only one does. */
  get decides(): boolean { return true; }
  /** Gets ready for the mode that the rules ask for. */
  protected arrange(): void { if (this.rules.mode !== 'bomb') this.siege = null; else this.siege ??= new Siege(this); }
  protected newId(): number { return this.rng.int(1, 0x3fffffff); }
  get all(): Fighter[] { return [this.me, ...this.people]; }
  get player(): MoveState { return this.me.player; } get look(): Look { return this.me.look; } get arms(): ArmsState { return this.me.arms; } get hp(): number { return this.me.hp; } get dead(): number { return this.me.dead; } get blind(): number { return this.me.blind; } get air(): Airborne { return this.arena.air; }
  get cone(): number { return strayOf(this.me); }
  /** Falls that each of the two sides has brought about, or the rounds that it has won. */
  get sides(): [number, number] { if (this.siege) return [...this.siege.wins]; const n: [number, number] = [0, 0]; for (const f of this.all) if (f.team) n[f.team - 1]! += f.kills; return n; }
  /** Best first. */
  get table(): Fighter[] { return this.all.sort((a, b) => b.kills - a.kills || (this.siege ? b.assists - a.assists : 0) || a.deaths - b.deaths || a.id - b.id); }
  /** A bot, whoever moves it. */
  bot(f: Fighter): boolean { return f.kind === 'bot'; }
  /** How long words take to the page that plays somebody and back, milliseconds; null when no other page does. */
  ping(_: Fighter): number | null { return null; }
  /** Everything that somebody has with them. */
  belongings(f: Fighter): readonly Carried[] { return f.arms.items; }
  /** The people who take part, wherever they are played: no bots, and nobody who only looks at the pages. */
  get takers(): Fighter[] { return this.all.filter((f) => !this.bot(f) && (f !== this.me || this.present)); }
  /** Can somebody be heard by others of their side? */
  speaks(f: Fighter): boolean { return f.team > 0 && f.dead <= 0 && this.phase === 'play'; }
  /** Somebody says something to their side: people read it, and bots act on it. False when they may not speak now. */
  call(f: Fighter, what: Call, site: SiteId | null = null): boolean {
    if (!this.speaks(f) || (site && this.siege && !this.siege.sites.some((x) => x.id === site)) || !this.signals.speak(f)) return false; if (what === 'to' && this.orders.again(f.team, site)) what = 'go'; const b = what === 'foe' || what === 'here' ? this.point(f, what === 'foe' ? 'foe' : 'bomb') : null; this.spoken({ who: f, what, site, n: 0, p: { ...(b?.p ?? f.player.pos) } }); return true;
  }
  /** Somebody points at what they look at, or says what there is. An enemy to whom they point is known to the bots as well. */
  point(f: Fighter, want: BeaconKind | null = null): Beacon | null { const b = this.speaks(f) ? this.signals.point(f, want) : null; if (b) this.marked(f, b.kind, b.p, !want); return b; }
  /** A mark of a person stands there now; `alone`: no word tells what it is. */
  protected marked(f: Fighter, kind: BeaconKind, p: V3, alone: boolean): void { this.emit({ type: 'beacon', who: f, kind, p: { ...p } }); if (alone && kind === 'foe') this.orders.hear({ who: f, what: 'foe', site: null, n: 0, p }); }
  get beacons(): readonly Beacon[] { return this.signals.list; }
  /** What a person has said, here or on another page. */
  protected spoken(w: Word): void { this.utter(w); this.orders.hear(w); }
  /** Everybody on this page reads it who is meant. */
  utter(w: Word): void { this.emit({ type: 'radio', ...w }); }
  /** There are people on other pages who can read what one writes. */
  get chats(): boolean { return false; }
  /** Writes a line to everybody, or to the own side. False when it does not go out. */
  write(_text: string, _all: boolean): boolean { return false; }
  /** Everybody warms up before the match: weapons cost nothing, whoever falls comes back, and nothing counts. */
  get warm(): boolean { return this.siege?.stage === 'warm'; }
  /** How long that lasts, seconds, and whether it waits for somebody. */
  get warmth(): number { return BOMB.alone; } get awaits(): boolean { return false; }
  /** Only people play, and one side has none of them: nothing begins before somebody is there. */
  get vacant(): boolean { return false; }
  /** How many bots there are if the rules say `n`: with the bomb people take their places. */
  protected wants(n: number): number { return this.rules.mode === 'bomb' ? Math.max(0, n + 1 - Math.max(1, this.takers.length)) : n; }
  /** There should not be fewer bots now than the first number, nor more than the second. */
  protected get crew(): readonly [number, number] { const n = this.wants(this.rules.bots); return [n, n]; }

  /** Brings as many bots as the rules want, on the side that has fewer people. */
  fill(): void {
    const [few, many] = this.crew, siege = this.rules.mode === 'bomb', mine = this.people.filter((f) => f.kind === 'bot'); for (; mine.length > many;) { const fuller = 3 - this.smaller(), side = siege ? mine.filter((f) => f.team === fuller) : mine, f = side.find((o) => siege && o.dead > 0) ?? side.at(-1) ?? mine.at(-1)!; mine.splice(mine.indexOf(f), 1); this.drop(f); }
    for (let n = mine.length; n < few; n++) {
      const used = new Set(this.all.map((f) => f.name)), team = alone(this.rules.mode) ? 0 : this.rules.mode === 'together' ? 2 : this.smaller(), told = this.cast?.[team === this.me.team ? 'mates' : 'rivals'].find((x) => !used.has(x)), name = told ?? this.rng.pick(BOT_NAMES.filter((x) => !used.has(x))) ?? `Бот ${n + 1}`, look = team ? lookOf(team) : n % 3 === 1 ? 'att' : 'def';
      const f = newFighter({ id: this.newId(), name, team, look, kind: 'bot' }, siege ? startKit(team) : kitOf(this.rng.pick(TASTE), this.rng.pick(HANDS))); f.dead = this.siege && !this.warm ? Infinity : 0.01; if (siege) f.money = this.purse(team); this.people.push(f); if (this.nav) this.brains.set(f, new Brain(f, this, this.rng.int(1, 1e9)));
    }
  }
  drop(f: Fighter): void { this.people = this.people.filter((x) => x !== f); this.brains.delete(f); this.keeps.delete(f); }
  /** What somebody who comes in the middle of a match has: as much as the others of their side, on average, or as much as their enemies if they are alone there. */
  protected purse(team: number): number { const all = this.all.filter((f) => f.money > 0), own = all.filter((f) => f.team === team), l = own.length ? own : all; return Math.max(this.terms.start, l.length ? Math.round(l.reduce((s, f) => s + f.money, 0) / l.length / 50) * 50 : 0); }
  /** Everybody who is played here begins with nothing but a pistol and some money: a new match, or another half. */
  anew(money: number = this.terms.start): void { for (const f of this.all) if (f.kind !== 'far') { f.money = money; this.keeps.delete(f); } }
  /** Somebody may keep what they have for the next round. */
  protected keep(f: Fighter): void { if (f.dead <= 0) this.keeps.add(f); }
  /** Somebody goes to the other side and leaves their things behind. */
  swap(f: Fighter): void { turn(f); this.strip(f); }
  /** Looks whether both sides still have somebody when some have come over as they wished. */
  protected even(_came: ReadonlySet<Fighter>): void {}
  /** Next time they come they have what the others of their side begin with. */
  protected strip(f: Fighter): void { this.keeps.delete(f); }
  /** The side with fewer people. */
  smaller(): number { const n = [0, 0]; for (const f of this.all) if (f.team) n[f.team - 1]!++; return n[1]! < n[0]! ? 2 : 1; }

  /** A few more places to come back at, so that it can happen in every quarter; one looks to where the view is widest. */
  private elsewhere(): { pos: V3; yaw: number }[] {
    const n = this.nav; if (!n) return []; return Array.from({ length: 12 }, () => { const pos = n.anywhere(this.rng.next(), true); return { pos, yaw: widest(this.world, pos).yaw }; });
  }
  /** Puts somebody on their feet: far from enemies, out of their sight, not where they fell. */
  place(f: Fighter, first = false): void {
    const home = first && f.team ? this.map.spawns.filter((s) => s.team === (f.team === 1 ? TEAM.ATT : TEAM.DEF)) : null, all: { pos: V3; yaw: number }[] = home ?? [...this.map.spawns, ...(this.nav?.spots ?? []).map((s) => ({ pos: v3(s.x, s.y, s.z), yaw: s.yaw })), ...this.elsewhere()], near = this.all.filter((o) => o !== f && o.dead <= 0 && o.life > 0), foe = near.filter((o) => foes(f, o)), was = f.life ? f.player.pos : null;
    const list = all.filter((s) => near.every((o) => Math.hypot(o.player.pos.x - s.pos.x, o.player.pos.y - s.pos.y) > 56)).map((s) => { let d = 1500; for (const o of foe) d = Math.min(d, Math.hypot(o.player.pos.x - s.pos.x, o.player.pos.y - s.pos.y) + Math.abs(o.player.pos.z - s.pos.z)); return { s, k: (d < 600 ? d * 4 - 2000 : d) + this.rng.range(0, 700) - (was && Math.hypot(was.x - s.pos.x, was.y - s.pos.y) < 700 ? 900 : 0) }; }).sort((a, b) => b.k - a.k);
    // a place in sight of an enemy is only taken when everything else is far worse
    let at = list[0]?.s ?? all[0]!, best = -Infinity; if (!home) for (const { s, k } of list) { if (k <= best) break; const e = v3(s.pos.x, s.pos.y, s.pos.z + CAM.standEye), score = foe.some((o) => this.world.visible(e, eyePos(o.player))) ? k - 1800 : k; if (score > best) { best = score; at = s; } }
    f.player = newMoveState(v3(at.pos.x, at.pos.y, at.pos.z + 0.05)); f.yaw = at.yaw; f.pitch = 0; f.hp = 100; f.dead = f.blind = f.sheds = f.dazed = 0; f.works = false; f.slow = 1; f.safe = SAFE; f.life++; f.harmed.clear(); this.outfit(f); this.brains.get(f)?.wake(); if (f === this.me) { this.spawnYaw = at.yaw; if (!first) this.emit({ type: 'spawn' }); } else if (!first) this.emit({ type: 'revive', who: f });
  }
  /** What somebody has at the beginning of a life. With the bomb that is what they have saved from the last round, with new rounds in it, or a pistol; before the match everything that one can wish for, and then what they had. */
  private outfit(f: Fighter): void {
    if (this.rules.mode !== 'bomb') { f.arms = newArms(kitFor(this.rules.mode, f.kills)?.map(weapon) ?? f.arms.items.map((i) => i.w)); return; }
    const { warm } = this, had = this.keeps.has(f) && !(warm && f.kind === 'bot'); if (f.bought.length && !warm) f.before = f.bought.map((r) => r.id); f.bought = []; if (!warm) f.ready = false; this.keeps.add(f); if (!had) { f.arms = newArms(startKit(f.team).map(weapon)); f.armor = 0; f.helmet = f.tools = false; if (!warm) { this.gear(f); return; } f.money = this.terms.most; for (const id of basket(pocketsOf(f), 'full', { n: this.rng.int(0, 999), sniper: this.rng.chance(LONG) })) buy(f, id); f.bought = []; }
    const l = f.arms.items.filter(usable).map((i) => ({ ...carried(i.w), ...(i.w.grenade ? { mag: i.mag } : {}) })); f.arms = newArms([]); f.arms.items = l; f.arms.previous = Math.min(1, l.length - 1); if (warm) { f.armor = 100; f.helmet = true; f.money = this.terms.most; } else this.gear(f);
  }
  /** In a light match nobody has to pay for what keeps them alive. */
  private gear(f: Fighter): void { if (!this.terms.geared) return; f.armor = 100; f.helmet = true; f.tools = f.team === TEAM.DEF; }
  /** The rules choose the weapons, not the player. */
  get drops(): boolean { return !!this.siege && !this.warm; }
  get issued(): boolean { return this.rules.mode === 'bomb' || kitFor(this.rules.mode, 0) !== null; }
  /** Takes something from the stall, if it is open for them and they can pay. */
  buy(f: Fighter, id: string): boolean { const w = isWeapon(id) ? weapon(id) : null, old = w && w.slot <= 2 ? f.arms.items.find((x) => x.w.slot === w.slot) : undefined; if (!this.siege?.sells(f) || !buy(f, id)) return false; if (this.warm) f.money = this.terms.most; else if (old) this.lay(f, old, 34); this.emit({ type: 'bought', who: f, id, back: false }); return true; }
  /** Buys a gun for somebody else and throws it to their feet, for nobody can walk before the round. False when it cannot come to lie there. */
  gift(f: Fighter, o: Fighter, id: string): boolean {
    if (!this.siege?.sells(f) || !isWeapon(id) || refuse({ ...pocketsOf(f), guns: [null, null] }, id)) return false; const w = weapon(id), a = f.player.pos, b = o.player.pos; if (w.slot > 2) return false; const d = Math.hypot(b.x - a.x, b.y - a.y), far = Math.max(34, d - 22), turn = angleDelta(f.yaw, Math.atan2(b.y - a.y, b.x - a.x) / DEG), p = d > THROWN ? null : restOf(this, f, far, turn); if (!p || Math.hypot(p.x - b.x, p.y - b.y) > FEET || Math.abs(p.z - b.z) > 40 || !this.lay(f, carried(w), far, turn)) return false; f.money -= w.price; this.emit({ type: 'bought', who: f, id, back: false }); return true;
  }
  /** Something falls to the ground near somebody. It is lost where nobody can go. */
  protected lay(f: Fighter, c: Carried | null, far: number, turn = 0): Thing | null { const p = restOf(this, f, far, turn), at = f.player.pos; if (!p) return null; const t: Thing = { id: this.newId(), w: c?.w ?? null, mag: c?.mag ?? 0, reserve: c?.reserve ?? 0, p, yaw: f.yaw + turn + 70, from: v3(at.x, at.y, at.z + 40), by: f.id, age: 0 }; this.loot.lay(t); this.emit({ type: 'loot', what: 'laid', thing: t, who: f }); return t; }
  /** Somebody takes something from the ground. A gun goes into the hands if it is better than what is there. */
  take(f: Fighter, t: Thing): void {
    if (!this.loot.take(t.id)) return; const { w } = t; if (!w) f.tools = true; else if (w.grenade) { const old = f.arms.items.find((x) => x.w === w); if (old) old.mag++; else insert(f.arms, { w, mag: 1, reserve: 0 }); } else { const old = insert(f.arms, { w, mag: t.mag, reserve: t.reserve }, w.slot < inHand(f.arms).w.slot || w.slot === inHand(f.arms).w.slot); if (old) this.lay(f, old, 30); }
    this.emit({ type: 'loot', what: 'taken', thing: t, who: f });
  }
  /** The gun on the ground for which somebody could exchange their own with the key. */
  near(f: Fighter): Thing | null { return f.dead > 0 ? null : this.loot.near(f); }
  /** Lays down what is in the hands, for somebody else. */
  private shed(f: Fighter): void { const a = f.arms, c = inHand(a); if (c.w.melee || (c.w.grenade && (a.phase !== 'ready' || !c.mag))) return; const one = { ...c, ...(c.w.grenade ? { mag: 1 } : {}) }; if (c.w.grenade && c.mag > 1) c.mag--; else remove(a, a.active); this.lay(f, one, BOMB.toss); }
  /** Gives something back. */
  sell(f: Fighter, id: string): boolean { if (!this.siege?.sells(f) || !sell(f, id, this.terms.most)) return false; this.emit({ type: 'bought', who: f, id, back: true }); return true; }
  give(id: string): void { if (!this.issued) equip(this.me.arms, id); }
  marks(): Mark[] { return this.phase === 'end' ? [] : this.people.filter((f) => f.dead <= 0 && f.safe <= 0 && foes(this.me, f)).map((f) => { const p = f.player.pos; return { id: f.id, head: f.head(), chest: v3(p.x, p.y, p.z + chestOf(f)), feet: { ...p }, yaw: f.yaw }; }); }
  /** A new round with a clean table. */
  restart(): void { this.siege?.reset(); this.renew(true); }
  /** Everybody stands at home again, and everything is whole. */
  renew(clean = false): void {
    this.arena.mend(); this.loot.clear(); this.signals.clear(); this.phase = 'play'; this.winner = null; this.left = 0; if (clean) this.anew(); if (this.siege) { this.siege.stage = 'ready'; /* nobody warms up any more */ const came = new Set<Fighter>(); for (const f of this.all) { if (f.wish && f.wish !== f.team) { this.swap(f); came.add(f); } f.wish = 0; } this.even(came); if (this.decides) { this.fill(); this.siege.balance(); } }
    for (const f of this.all) if (f.kind !== 'far') { if (clean) { f.kills = f.heads = f.deaths = f.assists = f.stars = f.dealt = 0; f.bought = []; f.before = []; } f.dead = 1; } this.emit({ type: 'restart' }); for (const f of this.all) if (f.kind !== 'far') { this.place(f, true); if (f === this.me && !this.present) f.dead = Infinity; this.emit(f === this.me ? { type: 'spawn' } : { type: 'revive', who: f }); } this.siege?.begin(); this.emit({ type: 'round', phase: 'play' });
  }

  /** The result has been shown long enough. */
  protected over(): void { this.restart(); }

  tick(c: Command): void {
    this.time += DT; if (this.phase === 'end' && (this.left -= DT) <= 0) this.over();
    this.signals.tick(); this.orders.tick(); this.air.tick(this.onAir); this.scorch(); for (const f of this.all) { if (f.kind === 'far') continue; const want = f === this.me ? c : this.asleep ? { ...REST, yaw: f.yaw, pitch: f.pitch } : this.command ? this.command(f) : this.brains.get(f)?.think() ?? { ...REST, yaw: f.yaw, pitch: f.pitch }; this.step(f, want); }
    if (c.pressed & B.MARK) this.point(this.me); this.loot.tick(); this.siege?.tick();
  }
  protected step(f: Fighter, c: Command): void {
    if (f.dead > 0) { f.blind = Math.max(0, f.blind - DT); f.dead -= DT; if (f.dead <= 0) { f.dead = 0; this.place(f); } return; }
    const kit = kitFor(this.rules.mode, f.kills); if (kit && kit[0] !== f.arms.items[0]!.w.id) issue(f.arms, kit); // whoever has got further has the next weapon at once
    const s = this.siege, had = f.works; f.works = !!s && s.works(f, (c.buttons & B.USE) !== 0); if (had && !f.works) f.arms.phase = 'none'; const loose = !!(s && c.pressed & B.DROP), back = loose && s!.bomb.by === f && s!.stage !== 'ready'; f.sheds = back ? SHED : Math.max(0, f.sheds - DT); if (s && this.phase === 'play') { if (loose && !back && !f.works) this.shed(f); if (c.pressed & B.USE && !s.may(f)) { const t = this.near(f); if (t) this.take(f, t); } const t = this.loot.under(f); if (t) this.take(f, t); } if (f.works) c = { ...c, buttons: B.DUCK, pressed: 0, select: null };
    const p = f.player.pos, out = this.voice(f), bodies = []; for (const o of this.all) if (o.dead <= 0 && foes(f, o) && Math.abs(o.player.pos.x - p.x) < 120 && Math.abs(o.player.pos.y - p.y) < 120) bodies.push(roomOf(o));
    f.safe = Math.max(0, f.safe - DT); f.blind = Math.max(0, f.blind - DT); stepFighter(f, c, { world: this.world, bodies, rng: this.rng, frozen: this.phase === 'end' || !!s?.still, busy: f.works, scarce: !!s && !this.warm, emit: (e) => { out(e); if (e.type === 'falldamage') this.hurt(f, e.amount, null, 'leg', null, v3(0, 0, -1)); else if (e.type === 'fire' || e.type === 'strike') this.use(f, e); else if (e.type === 'toss') this.lob(f, e.w, e.power, c); const far = reachOf(e); if (far) this.noise(f, far); } });
    if (f.player.pos.z < this.map.bounds.z0) this.hurt(f, 1000, null, 'leg', null, v3(0, 0, -1)); if (!s && f.dead <= 0 && f.hp < 100 && this.time - f.hurtAt > HEAL_AFTER) f.hp = Math.min(100, f.hp + HEAL * DT);
  }
  /** Where the events of somebody go. */
  protected voice(f: Fighter): (e: GameEvent) => void { return f === this.me ? this.emit : (e) => this.emit({ type: 'person', who: f, e }); }
  /** Bots prick up their ears. */
  noise(f: Fighter, reach: number, lure: { n: number; p: V3 } | null = null): void { for (const [o, b] of this.brains) if (foes(f, o)) b.hear(f, reach, lure); }

  /** How much of a blow counts: all of it for an enemy, for somebody of the own side nothing or a part. */
  protected share(by: Fighter, o: Fighter, w: WeaponDef): number { return foes(by, o) ? 1 : this.siege && this.rules.friendly && !this.warm && by !== o ? (w.grenade ? SHOOT.mateBlast : w.melee ? SHOOT.mateBlade : SHOOT.mateBullet) : 0; }
  /** A weapon goes off or a blade reaches out. */
  private use(f: Fighter, e: Extract<ArmsEvent, { type: 'fire' | 'strike' }>): void {
    f.safe = 0; const others = this.all.filter((o) => o !== f && o.dead <= 0);
    if (e.type === 'fire') { const flights = this.arena.volley(eyePos(f.player), e.dirs, e.w, others); this.voice(f)({ type: 'shot', w: e.w, flights, tracer: e.tracer || (f !== this.me && f.arms.shots % 2 === 0) }); this.land(f, flights, e.w); return; }
    const b = this.arena.slash(eyePos(f.player), f.yaw, f.pitch, e.w, e.stab, others, this.voice(f)), k = b ? this.share(f, b.body, e.w) : 0; if (b && k) this.strike(f, b.body, b.damage * k, 'chest', e.w, b.dir, b.p);
  }
  /** A grenade leaves somebody's hand. */
  private lob(f: Fighter, w: WeaponDef, power: number, c: Command): void { f.safe = 0; this.toss(f, w, c.lob?.(w, power) ?? launchOf(this.world, eyePos(f.player), f.yaw, f.pitch, power, f.player.vel)); }
  protected toss(f: Fighter, w: WeaponDef, l: Launch): void { this.air.toss(w, l, f, this.onAir, 0, voiceOf(this.belongings(f))); }
  protected readonly onAir = (e: AirEvent): void => { this.emit(e); if (e.type === 'burst') this.burst(e.w, e.p, e.by); else if (e.type === 'lure' && e.by) this.noise(e.by, HEAR.shot, e); };
  /** A grenade goes off: a blast wounds enemies, the thrower and perhaps their own side, a flash blinds enemies and the thrower, on every page, so that others can see it through their eyes. */
  private burst(w: WeaponDef, p: V3, by: Fighter | null): void {
    if (w.grenade!.trigger === 'impact') return; /* fire burns for some time, see scorch */ if (w.damage && w.grenade!.trigger !== 'lure') this.arena.blast(p, w.grenade!.radius); if (!by) return;
    for (const o of this.all) {
      const k = o === by ? 1 : w.damage ? this.share(by, o, w) : +foes(by, o); if (o.dead > 0 || !k) continue; if (!w.damage) { if (w.grenade!.trigger === 'time' && o.safe <= 0) { const sec = dazzleOf(this.air, p, w, eyePos(o.player), o.yaw, o.pitch) * (o === this.me ? this.shade : 1); if (sec > o.blind) { o.blind = sec; o.dazed = by.id; } } continue; }
      const b = by.kind === 'far' ? null : blastOn(this.world, p, w, o.player.pos, hullHeight(o.player)); if (b) { if (o === by) this.hurt(o, b.damage, by, 'chest', w, b.dir, p); else this.strike(by, o, b.damage * k, 'chest', w, b.dir, b.p, p); }
    }
  }
  private beat = 0;
  /** Fire takes health from enemies, from whoever has thrown it and perhaps from their own side, a little several times a second. */
  private scorch(): void { if (!this.air.fires.length) { this.beat = 0; return; } if ((this.beat += DT) < LOB.beat) return; this.beat -= LOB.beat; for (const f of [...this.air.fires]) { const { by, w } = f; if (!by || !w || by.kind === 'far') continue; for (const o of this.all) { const k = o === by ? 1 : this.share(by, o, w); if (o.dead > 0 || !k) continue; const p = o.player.pos, n = singe(w, f.at(p)); if (n <= 0) continue; const dir = v3(0, 0, 1); if (o === by) this.hurt(o, n, by, 'leg', w, dir, f.pos); else this.strike(by, o, n * k, 'leg', w, dir, v3(p.x, p.y, p.z + 20), f.pos); } } }
  /** Sends one bullet of the weapon in somebody's hands from any point. */
  shoot(f: Fighter, from: V3, dir: V3): void { const w = inHand(f.arms).w, flights = this.arena.volley(from, [dir], w, this.all.filter((o) => o !== f && o.dead <= 0)); this.voice(f)({ type: 'shot', w, flights, tracer: false }); this.land(f, flights, w); }
  /** All pellets of one shot count together. */
  private land(f: Fighter, flights: readonly Flight[], w: WeaponDef): void {
    const sum = new Map<number, { damage: number; group: HitGroup; dir: V3; p: V3; how: number }>(), own = (f.blind > 0.4 ? HOW.BLIND : 0) | (w.class === 'sniper' && !f.arms.zoom ? HOW.BARE : 0); this.arena.spend(flights, (id, damage, group, dir, p, how) => { const o = sum.get(id); if (o) { o.damage += damage; if (group === 'head') o.group = group; } else sum.set(id, { damage, group, dir, p, how: how | own }); });
    for (const [id, h] of sum) { const o = this.all.find((x) => x.id === id), k = o ? this.share(f, o, w) : 0; if (o && k) this.strike(f, o, h.damage * k, h.group, w, h.dir, h.p, undefined, h.how); }
  }
  protected strike(f: Fighter, o: Fighter, damage: number, group: HitGroup, w: WeaponDef, dir: V3, p: V3, from?: V3, how = 0): void { if (this.phase !== 'play' || o.dead > 0) return; if (f.kind === 'bot') damage = Math.max(1, Math.round(damage * (LEVELS[this.rules.level]?.harm ?? 1))); const safe = o.safe > 0, lost = Math.min(o.hp, absorb(o, damage, group, w).health), killed = this.hurt(o, damage, f, group, w, dir, from, how); if (f === this.me && !safe) this.emit({ type: 'hit', id: o.id, group, damage: lost, killed, p, ...(!foes(f, o) && { mate: true }) }); }

  /** Takes health, or what vest and helmet let through of it. True when that was the last. `from`: where it came from, if that is not where `by` stands. */
  hurt(o: Fighter, damage: number, by: Fighter | null, group: HitGroup, w: WeaponDef | null, dir: V3, from?: V3, how = 0): boolean {
    if (o.dead > 0 || (o.safe > 0 && by) || this.phase !== 'play' || this.siege?.still) return false; const a = absorb(o, damage, group, w), lost = Math.min(o.hp, a.health); o.hp -= lost; o.armor -= a.armor; o.hurtAt = this.time; if (w && !w.grenade && !w.melee) o.slow = SHOOT.slowTo; if (by && foes(by, o)) { bruise(o, by.id, lost, w); if (by.kind !== 'far') by.dealt += lost; this.brains.get(o)?.feel(by); } if (o === this.me) this.emit({ type: 'hurt', amount: a.health, ...(by ? { from: { ...(from ?? by.player.pos) } } : {}) });
    if (o.hp > 0) return false; this.fell(o, by, w, group === 'head', dir, how); return true;
  }
  protected fell(o: Fighter, by: Fighter | null, w: WeaponDef | null, head: boolean, dir: V3, how = 0): void {
    const aid = this.aid(o, by), real = !!this.siege && !this.warm; if (real) legacy(o).forEach((c, i) => this.lay(o, c, 26 + i * 4, i * 110)); o.dead = real ? Infinity : AGAIN; o.deaths++; if (!this.warm) this.keeps.delete(o); if (aid && aid.kind !== 'far') aid.assists++; if (by && by !== o) this.charge(by, o, w, head); if (this.rules.mode === 'race' && by && by !== o && w?.melee && o.kills > 0) o.kills--; // the blade sets back
    if (real && this.nav && this.brains.size) planOf(this).fell(o, by); if (by && foes(by, o)) for (const [f, b] of this.brains) if (f !== o && f.team && f.team === o.team) b.grieve(o, by);
    this.emit({ type: 'kill', who: o, by, w, head, dir, aid, how }); if (o === this.me) this.emit({ type: 'died', w }); if (by) this.judge(by);
  }
  /** Somebody has brought somebody else down: that is worth something, or costs something if it was one of their own. */
  protected charge(by: Fighter, o: Fighter, w: WeaponDef | null, head: boolean): void { if (foes(by, o)) { this.siege?.note(by); if (by.kind !== 'far') this.credit(by, w, head); } else if (by.kind !== 'far') { const had = by.money; by.kills = Math.max(0, by.kills - 1); by.money = Math.max(0, had - MONEY.mateFell); if (by.money < had) this.emit({ type: 'paid', who: by, sum: by.money - had, why: 'mate' }); } }
  protected credit(by: Fighter, w: WeaponDef | null, head: boolean): void { by.kills++; if (head) by.heads++; if (this.siege) by.money = Math.min(this.terms.most, by.money + (w?.killReward ?? 0)); }
  /** Who else has done much to bring somebody down: has taken a good part of their health, or has blinded them. */
  protected aid(o: Fighter, by: Fighter | null): Fighter | null { if (!by || !foes(by, o)) return null; let id = 0, most = MONEY.helped - 1; for (const [k, n] of o.harmed) if (n.lost > most && k !== by.id) { id = k; most = n.lost; } if (!id && o.blind > 0.3 && o.dazed !== by.id) id = o.dazed; const f = id ? this.all.find((x) => x.id === id) : null; return f && f !== o && foes(o, f) ? f : null; }
  /** Has somebody reached the goal? */
  protected judge(by: Fighter): void { if (this.siege) return; const n = by.team ? this.sides[by.team - 1]! : by.kills; if (n >= this.rules.goal && this.phase !== 'end') this.finish(by.team || by); }
  /** Somebody, or a side, has won. */
  finish(winner: Fighter | number): void { this.phase = 'end'; this.left = this.siege ? BOMB.result : RESULT; this.winner = winner; this.emit({ type: 'round', phase: 'end' }); }
}
