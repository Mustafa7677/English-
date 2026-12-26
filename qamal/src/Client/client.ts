/** Joins the session with everything the player sees and hears, and keeps it running. The town stays; what is played in it can change. */
import { BOMB, CAM } from '../Config/index.ts';
import { soundsOf } from '../Audio/bank.ts';
import { groundOf } from '../Bots/ground.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { Arena } from '../Game/arena.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Helper } from '../Game/helper.ts';
import { issues } from '../Game/kit.ts';
import { Match } from '../Game/match.ts';
import { Practice } from '../Game/practice.ts';
import { Roll } from '../Game/roll.ts';
import type { GameEvent, Session, Stage } from '../Game/session.ts';
import { SHELVES } from '../Game/shop.ts';
import { B } from '../Input/buttons.ts';
import { paceOf, type Controls } from '../Input/controls.ts';
import { dist, smooth, v3, type V3 } from '../Physics/vec.ts';
import { AirView } from '../Rendering/airView.ts';
import { BombView } from '../Rendering/bombView.ts';
import { DummyView } from '../Rendering/dummyView.ts';
import { FireView } from '../Rendering/fireView.ts';
import { LootView } from '../Rendering/lootView.ts';
import { PeopleView } from '../Rendering/peopleView.ts';
import type { CameraState, GameRenderer } from '../Rendering/renderer.ts';
import { codeOf, inHand, usable } from '../Weapons/arms.ts';
import { isWeapon, weapon, WEAPONS } from '../Weapons/defs.ts';
import type { MaterialArrays } from '../Textures/synth.ts';
import type { Assets, Town } from './assets.ts';
import { Crowd } from './crowd.ts';
import type { Parade } from './parade.ts';
import { Effects } from './effects.ts';
import { FirstPerson } from './firstPerson.ts';
import { shockOf } from './quake.ts';
import { Sound } from './sound.ts';
import { Ticker } from './ticker.ts';
import { Watch } from './watch.ts';

/** The white of a flash goes over its last seconds. A practised eye turns away from most of one. */
const WHITE = 1.6, SHADE = 0.25;
/** The bomb makes everything tremble so many times longer than a grenade. */
const LONG = 4;

export class Client implements Stage {
  readonly g: GameRenderer; arena: Arena; nav: NavMesh; /** Goes on whenever no match is played. */ practice: Practice; game: Session; readonly controls: Controls; readonly first: FirstPerson; dummies!: DummyView; readonly people: PeopleView; readonly crowd: Crowd; fx!: Effects; airy!: AirView; bomb!: BombView; fire!: FireView; lying!: LootView; /** What whoever has fallen sees. */ readonly watch: Watch; readonly sound: Sound; readonly arrays: MaterialArrays; /** The interface listens here. */ onEvent: (e: GameEvent) => void = () => {}; paused = true; /** A practised hand beside the player's own. */ helper: Helper | null = null;
  /** Seconds since the last picture. */ private step = 0;
  private ticker = new Ticker(); private since = 0;
  constructor(g: GameRenderer, assets: Assets, controls: Controls, loadout: readonly string[]) {
    this.g = g; this.controls = controls; this.arrays = assets.arrays; this.nav = assets.nav; this.arena = new Arena(assets.map); this.game = this.practice = new Practice(this.arena, loadout, (Date.now() & 0xffff) + 1); const layer = assets.arrays.layer;
    this.first = new FirstPerson(g, layer, assets.arms, this); this.people = new PeopleView(g, layer, assets.people); this.crowd = new Crowd(this.people, this, g.q.dynShadow > 0); this.watch = new Watch(this, (f, k) => this.crowd.eyes(f, k)); this.sound = new Sound(this, this.first.cam, g.q.particles >= 0.8, g.q.takes); this.sound.dull = () => this.first.blind; this.furnish();
    // what other people may carry is made in quiet moments
    this.sound.shelf.prepare(WEAPONS.flatMap(soundsOf)); this.first.hands.vm.onEvent = (n) => this.motion(n); this.crowd.onHands = (f, n) => this.motionOf(f, n); this.begin(this.practice);
  }
  /** What belongs to one town: its targets, panes, pools and signs. What bots have to know of it is found out here as well, or the first round would begin with a halt. */
  private furnish(): void { const l = this.arrays.layer; groundOf(this.arena.map, this.nav, this.arena.world); this.dummies = new DummyView(this.g, l, this.practice.dummies); this.fx = new Effects(this.g, l, this, this.first, this.dummies, this.sound.case); this.airy = new AirView(this.g, l, this); this.bomb = new BombView(this.g, l, this, (f, o) => this.crowd.back(f, o)); this.fire = new FireView(this.g, this); this.lying = new LootView(this.g, l, this); this.larder = [...new Set(['qanjar', 'resonator', 'kit', ...SHELVES.flatMap((s) => s.wares).filter(isWeapon)])]; }
  private get small(): { dispose(): void }[] { return [this.fx, this.dummies, this.airy, this.bomb, this.fire, this.lying]; }
  /** Goes to another town, which the renderer shows already. Hands, people and sounds of weapons stay. */
  move(t: Town, loadout: readonly string[]): void {
    const old = this.small; this.game.emit = () => {}; this.crowd.clear(); this.nav = t.nav; this.arena = new Arena(t.map); this.game = this.practice = new Practice(this.arena, loadout, (Date.now() & 0xffff) + 1); this.furnish(); for (const x of old) x.dispose(); this.sound.move(); this.begin(this.practice);
  }
  /** The match that is played, or nothing while somebody practises. */
  get match(): Match | null { return this.game instanceof Match ? this.game : null; }
  /** Another session takes over the town. */
  begin(s: Session): void {
    this.game.emit = () => {}; this.crowd.clear(); this.game = s; this.roll = new Roll(); s.emit = (e) => this.on(e); this.arena.onGlass = (pane, p, dir) => this.on({ type: 'glass', pane, p, dir }); this.arena.mend(); this.dummies.show(s === this.practice); this.fx.clear();
    s.arms.phase = 'none'; this.controls.yaw = s.spawnYaw; this.controls.pitch = 0; this.home(); this.tick();
  }

  private roll = new Roll();
  /** Back into the player's own body, at another place. */
  private home(): void { this.first.sit(null); this.crowd.hidden = null; this.first.reset(); }
  /** The player, or whoever they watch: health, rounds and the weapon in the picture are theirs. */
  get shown(): Fighter | null { return (this.watch.on ? this.watch.who : null) ?? this.match?.me ?? null; }

  /** All that a match with the bomb may put into a hand or on the ground and that is not made yet for this town. */ private larder: string[] = [];
  /** Makes the next of these things; false when all are there. One after another they are not noticed while somebody looks at the menu, all at once they are a long halt. */
  stock(): boolean { const id = this.larder.shift(); if (!id) return false; this.first.rig.prepare(id); this.lying.prepare(id); return true; }
  /** Builds what will come into the hands all of a sudden, so that nothing has to wait for it later. */
  ready(): void { const m = this.match, goods = m?.siege ? SHELVES.flatMap((s) => s.wares).filter(isWeapon) : []; if (!m) return; this.first.rig.prepare(...issues(m.rules.mode)); if (m.siege) { while (this.stock()) /* whatever is still missing */; this.sound.shelf.prepare(['shatter', 'flare', 'air:fire', ...goods.filter((id) => weapon(id).grenade && id !== 'molotov').map((id) => `blast:${id}`)]); } }

  private on(e: GameEvent): void {
    /* what the other side says to each other is not for these ears */ if ((e.type !== 'radio' && e.type !== 'beacon') || e.who.team === this.match?.me.team) this.sound.on(e); this.onEvent(e);
    switch (e.type) {
      case 'draw': case 'fire': case 'dry': case 'cycle': case 'reload': case 'shellStart': case 'shell': case 'shellEnd': case 'break': case 'swing': case 'strike': case 'zoom': case 'inspect': case 'pin': case 'throw': if (!this.first.who) this.first.onArms(e); break;
      case 'shot': this.volley(e); break;
      case 'cut': this.fx.cut(e.p, e.n, e.surface, e.body); break;
      case 'glass': this.fx.pane(e.pane, e.p, e.dir); break;
      case 'burst': this.fx.burst(e.w, e.p); if (e.w.damage && !['impact', 'lure'].includes(e.w.grenade!.trigger)) this.first.quake.hit(shockOf(dist(e.p, this.first.cam), e.w.grenade!.radius)); break;
      case 'lure': this.fx.pretend(e.p); break;
      case 'bounce': if (e.wet) this.fx.splash(e.p, Math.min(1.6, e.speed / 260)); else if (e.speed > 180 && e.n.z > 0.5) this.fx.puff(e.p, e.surface, Math.min(0.6, e.speed / 900)); break;
      case 'thud': this.fx.puff(e.p, 2, Math.min(1.4, e.speed / 3)); break;
      case 'rise': this.dummies.mend(e.id); break;
      case 'splash': this.fx.wade(Math.min(2.2, e.speed / 200)); break;
      case 'footstep': if (this.game.player.water) this.fx.wade(e.loud ? 0.4 : 0.15); break;
      case 'land': if (!this.first.who) this.first.onLand(e.speed); if (e.speed > 320 && !this.game.player.water) this.fx.puff(this.game.player.pos, e.surface, e.speed / 520); break;
      case 'person': this.other(e.who, e.e); break;
      case 'bomb': this.device(e); break;
      case 'kill': { const mine = e.who.kind === 'me'; if (mine) this.watch.fell(e.by); else this.crowd.fall(e.who, e.w, e.dir, e.head); if (mine || e.who === this.first.who) this.first.fall(e.by && e.by !== e.who ? { ...e.by.player.pos } : null); break; }
      case 'died': if (!this.match) this.first.fall(null); break;
      case 'restart': this.fx.clear(); this.crowd.clear(); break;
      case 'spawn': this.controls.yaw = this.game.spawnYaw; this.controls.pitch = 0; this.home(); break;
      default:
    }
  }
  /** Something happens to the bomb. */
  private device(e: Extract<GameEvent, { type: 'bomb' }>): void {
    switch (e.what) {
      case 'planting': case 'defusing': { const f = e.who, w = e.what === 'planting' ? 'plant' : 'defuse'; if (f && f.kind !== 'me') this.crowd.labour(f, w); if (f && (f.kind === 'me' || f === this.first.who)) this.first.work(w); break; }
      case 'beep': this.bomb.beep(); this.fx.blink(e.p); break;
      case 'dropped': this.fx.puff(e.p, 0, 0.5); break;
      case 'blown': this.fx.erupt(e.p); this.first.quake.hit(shockOf(dist(e.p, this.first.cam), BOMB.blast), LONG); break;
      default:
    }
  }
  /** A shot out of the weapon that is in the picture. */
  private volley(e: Extract<GameEvent, { type: 'shot' }>): void { this.fx.shot(e.w, e.flights, e.tracer); if (!e.w.time.cycle) this.fx.eject(e.w); }
  /** What somebody else does, seen from here, or through their eyes. */
  private other(f: Fighter, e: GameEvent): void {
    const p = f.player, own = f === this.first.who;
    switch (e.type) {
      case 'draw': case 'fire': case 'dry': case 'cycle': case 'reload': case 'shellStart': case 'shell': case 'shellEnd': case 'break': case 'swing': case 'strike': case 'zoom': case 'inspect': case 'pin': case 'throw': this.crowd.on(f, e); if (own) this.first.onArms(e); break;
      case 'shot': if (own) { this.volley(e); break; } this.fx.shot(e.w, e.flights, e.tracer, { p: this.crowd.muzzle(f), v: p.vel }); if (!e.w.time.cycle) this.motionOf(f, 'case'); break;
      case 'cut': this.fx.cut(e.p, e.n, e.surface, e.body); break;
      case 'splash': this.fx.wade(Math.min(2.2, e.speed / 200), p.pos); break;
      case 'footstep': if (p.water) this.fx.wade(e.loud ? 0.4 : 0.15, p.pos); break;
      case 'land': if (own) this.first.onLand(e.speed); if (e.speed > 320 && !p.water) this.fx.puff(p.pos, e.surface, e.speed / 520); break;
      default:
    }
  }
  /** Something happens in the motion of the hands: a magazine clicks, a case flies out. */
  private motion(name: string): void { this.sound.hands(name); if (name === 'case') this.fx.eject(weapon(this.first.weaponId)); }
  private motionOf(f: Fighter, name: string): void { if (f === this.first.who) return; const p = f.player.pos; this.sound.handsAt(name, v3(p.x, p.y, p.z + 48)); if (name !== 'case') return; const o = this.crowd.port(f, this.first.cam); if (o) this.fx.ejectAt(inHand(f.arms).w, o, f.player.vel); }

  /** One step of the simulation with the input gathered so far. */
  tick(): void {
    const c = this.controls, i = c.take(), a = this.game.arms; if (this.game.dead > 0) { if (i.pressed & (B.FIRE | B.ALT)) this.watch.next(i.pressed & B.ALT ? -1 : 1); else if (i.pressed & B.JUMP) this.watch.turn(); } c.slots = a.items.filter(usable).map((x) => codeOf(x.w)); this.game.shade = this.helper ? SHADE : 1; this.helper?.help(this.game, c, i); this.game.tick({ ...i, yaw: c.yaw, pitch: c.pitch }); this.after();
  }
  /** Somebody may be the last one of their side now. */
  private muster(): void { const m = this.match, who = m && this.roll.look(m); if (who) this.on({ type: 'last', who }); }
  private after(): void { this.muster(); const c = this.controls, a = this.game.arms; c.slot = codeOf(a.items[a.active]!.w); c.lastSlot = codeOf((a.items[a.previous] ?? a.items[a.active]!).w); this.first.tick(); this.dummies.tick(); this.crowd.tick(); }
  /** Moves everything on by a part of a second; nothing is drawn. */
  advance(dt: number): void {
    if (!this.paused) for (let n = this.ticker.advance(dt); n > 0; n--) this.tick();
    const c = this.controls, { alpha } = this.ticker, step = (this.step = this.paused ? 0 : dt); this.watch.think(step); const f = this.watch.seat; this.first.sit(f, f ? this.crowd.handsOf(f) : undefined); this.crowd.hidden = f;
    const v = f ? this.crowd.look(f, alpha) : this.helper?.shown(c, alpha) ?? c, cam = this.first.frame(v.yaw, v.pitch, alpha, step), q = this.first.quake; if (this.watch.frame(cam, c, alpha, step)) { cam.x += q.x; cam.y += q.y; cam.z += q.z; cam.roll += q.roll; } c.zoom = paceOf(cam.fov, this.first.scope, c.scoped); this.crowd.draw(cam, alpha, step, this.g.aspect); this.fx.frame(step); this.sound.frame(dt); this.since += step;
  }
  /** The bomb, what lies about, grenades, smoke, fire and all small things that fly. */
  private hang(cam: V3): void { const { alpha } = this.ticker; this.bomb.update(cam, this.step); this.lying.update(cam, alpha); this.airy.update(cam, alpha, this.step); const veil = this.airy.veil(cam); const { flame } = this.first, { rags } = this.airy; if (flame) rags.push({ p: flame, k: 1 }); this.fire.update(rags, veil); this.fx.draw(veil); }
  draw(before: () => void = () => {}): void { const cam = this.first.cam; this.first.draw(); this.dummies.update(cam, this.ticker.alpha); this.hang(cam); before(); this.g.post.fx.flash = smooth(this.first.blind / WHITE); this.g.render(cam, this.since, this.first.armsVisible); this.since = 0; }
  frame(dt: number): void { this.advance(dt); this.draw(); }
  /** Time goes on with nobody at the keys, and nothing is drawn. */
  pass(dt: number): void { for (let n = this.ticker.advance(dt); n > 0; n--) { this.controls.take(); this.game.tick({ buttons: 0, pressed: 0, select: null, yaw: this.controls.yaw, pitch: this.controls.pitch }); this.dummies.tick(); this.crowd.tick(); this.muster(); } this.sound.frame(dt); }
  /** The town from any place, without the player, and whoever plays in it. */
  scenery(cam: Partial<CameraState>, dt: number, mid = 0, guests: Pick<Parade, 'draw'> | null = null): void {
    this.pass(dt); this.crowd.hidden = null; Object.assign(this.first.cam, { roll: 0, fov: CAM.fovVertical }, cam); this.crowd.draw(this.first.cam, this.ticker.alpha, dt, this.g.aspect); guests?.draw(this.arena.map.meta.id, this.first.cam, dt); this.fx.frame(dt); this.dummies.update(this.first.cam, this.ticker.alpha); this.step = dt; this.hang(this.first.cam); this.g.post.fx.flash = 0; this.g.render(this.first.cam, dt, false, mid);
  }
  /** Gives everything back to the graphics card. */
  dispose(): void { this.paused = true; this.sound.close(); for (const x of this.small) x.dispose(); this.crowd.dispose(); this.first.rig.dispose(); this.g.dispose(); this.g.r.forceContextLoss(); }
  /** Draws once what will be needed later, so that neither the first shot nor the first enemy waits for the graphics card. */
  warm(): void { this.first.frame(this.controls.yaw, this.controls.pitch, 1, 0); this.fx.rehearse(); this.people.rehearse(this.first.cam); this.airy.rehearse(this.first.cam); this.lying.rehearse(this.first.cam); this.draw(() => { this.bomb.rehearse(this.first.cam); this.fire.rehearse(this.first.cam); }); this.fx.clear(); this.people.rested(); this.airy.rested(); this.lying.rested(); }
}
