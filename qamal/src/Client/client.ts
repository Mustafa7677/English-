/** Joins the session with everything the player sees and hears, and keeps it running. The town stays; what is played in it can change. */
import { CAM } from '../Config/index.ts';
import type { NavMesh } from '../Bots/navmesh.ts';
import { Arena } from '../Game/arena.ts';
import type { Fighter } from '../Game/fighter.ts';
import type { Helper } from '../Game/helper.ts';
import { Match } from '../Game/match.ts';
import { Practice } from '../Game/practice.ts';
import type { GameEvent, Session, Stage } from '../Game/session.ts';
import type { Controls } from '../Input/controls.ts';
import { DEG, dist, smooth, v3, type V3 } from '../Physics/vec.ts';
import { AirView } from '../Rendering/airView.ts';
import { DummyView } from '../Rendering/dummyView.ts';
import { PeopleView } from '../Rendering/peopleView.ts';
import type { CameraState, GameRenderer } from '../Rendering/renderer.ts';
import { codeOf, inHand, usable } from '../Weapons/arms.ts';
import { WEAPONS } from '../Weapons/defs.ts';
import type { MaterialArrays } from '../Textures/synth.ts';
import type { Assets, Town } from './assets.ts';
import { Crowd } from './crowd.ts';
import { Effects } from './effects.ts';
import { FirstPerson } from './firstPerson.ts';
import { shockOf } from './quake.ts';
import { Sound } from './sound.ts';
import { Ticker } from './ticker.ts';

/** The white of a flash goes over its last seconds. A practised eye turns away from most of one. */
const WHITE = 1.6, SHADE = 0.25;

export class Client implements Stage {
  readonly g: GameRenderer; arena: Arena; nav: NavMesh; /** Goes on whenever no match is played. */ practice: Practice; game: Session; readonly controls: Controls; readonly first: FirstPerson; dummies!: DummyView; readonly people: PeopleView; readonly crowd: Crowd; fx!: Effects; airy!: AirView; readonly sound: Sound; readonly arrays: MaterialArrays; /** The interface listens here. */ onEvent: (e: GameEvent) => void = () => {}; paused = true; /** A practised hand beside the player's own. */ helper: Helper | null = null;
  /** Seconds since the last picture. */ private step = 0;
  private ticker = new Ticker(); private since = 0;
  constructor(g: GameRenderer, assets: Assets, controls: Controls, loadout: readonly string[]) {
    this.g = g; this.controls = controls; this.arrays = assets.arrays; this.nav = assets.nav; this.arena = new Arena(assets.map); this.game = this.practice = new Practice(this.arena, loadout, (Date.now() & 0xffff) + 1); const layer = assets.arrays.layer;
    this.first = new FirstPerson(g, layer, assets.arms, this); this.people = new PeopleView(g, layer, assets.people); this.crowd = new Crowd(this.people, this, g.q.dynShadow > 0); this.sound = new Sound(this, this.first.cam, g.q.particles >= 0.8); this.furnish();
    // what other people may carry is made in quiet moments
    this.sound.shelf.prepare(WEAPONS.filter((w) => w.slot < 3).map((w) => `shot:${w.id}`)); this.first.hands.vm.onEvent = (n) => this.motion(n); this.crowd.onHands = (f, n) => this.motionOf(f, n); this.begin(this.practice);
  }
  /** What belongs to one town: its targets, panes, pools and signs. */
  private furnish(): void { const l = this.arrays.layer; this.dummies = new DummyView(this.g, l, this.practice.dummies); this.fx = new Effects(this.g, l, this, this.first, this.dummies, this.sound.case); this.airy = new AirView(this.g, l, this); }
  /** Goes to another town, which the renderer shows already. Hands, people and sounds of weapons stay. */
  move(t: Town, loadout: readonly string[]): void {
    const { fx, dummies, airy } = this; this.game.emit = () => {}; this.crowd.clear(); this.nav = t.nav; this.arena = new Arena(t.map); this.game = this.practice = new Practice(this.arena, loadout, (Date.now() & 0xffff) + 1); this.furnish(); fx.dispose(); dummies.dispose(); airy.dispose(); this.sound.move(); this.begin(this.practice);
  }
  /** The match that is played, or nothing while somebody practises. */
  get match(): Match | null { return this.game instanceof Match ? this.game : null; }
  /** Another session takes over the town. */
  begin(s: Session): void {
    this.game.emit = () => {}; this.crowd.clear(); this.game = s; s.emit = (e) => this.on(e); this.arena.onGlass = (pane, p, dir) => this.on({ type: 'glass', pane, p, dir }); this.arena.mend(); this.dummies.show(s === this.practice); this.fx.clear();
    s.arms.phase = 'none'; this.controls.yaw = s.spawnYaw; this.controls.pitch = 0; this.first.reset(); this.tick();
  }

  private on(e: GameEvent): void {
    this.sound.on(e); this.onEvent(e); if (e.type === 'hurt' && e.from) this.helper?.feel(e.from);
    switch (e.type) {
      case 'draw': case 'fire': case 'dry': case 'cycle': case 'reload': case 'shellStart': case 'shell': case 'shellEnd': case 'break': case 'swing': case 'strike': case 'zoom': case 'inspect': case 'pin': case 'throw': this.first.onArms(e); break;
      case 'shot': this.fx.shot(e.w, e.flights, e.tracer); if (!e.w.time.cycle) this.fx.eject(e.w); break;
      case 'cut': this.fx.cut(e.p, e.n, e.surface, e.body); break;
      case 'glass': this.fx.pane(e.pane, e.p, e.dir); break;
      case 'burst': this.fx.burst(e.w, e.p); if (e.w.damage) this.first.quake.hit(shockOf(dist(e.p, this.first.cam), e.w.grenade!.radius)); break;
      case 'bounce': if (e.wet) this.fx.splash(e.p, Math.min(1.6, e.speed / 260)); else if (e.speed > 180 && e.n.z > 0.5) this.fx.puff(e.p, e.surface, Math.min(0.6, e.speed / 900)); break;
      case 'thud': this.fx.puff(e.p, 2, Math.min(1.4, e.speed / 3)); break;
      case 'rise': this.dummies.mend(e.id); break;
      case 'splash': this.fx.wade(Math.min(2.2, e.speed / 200)); break;
      case 'footstep': if (this.game.player.water) this.fx.wade(e.loud ? 0.4 : 0.15); break;
      case 'land': this.first.onLand(e.speed); if (e.speed > 320 && !this.game.player.water) this.fx.puff(this.game.player.pos, e.surface, e.speed / 520); break;
      case 'person': this.other(e.who, e.e); break;
      case 'kill': if (e.who.kind === 'me') this.first.fall(e.by ? { ...e.by.player.pos } : null); else { this.crowd.fall(e.who, e.w, e.dir, e.head); } break;
      case 'died': if (!this.match) this.first.fall(null); break;
      case 'restart': this.fx.clear(); this.crowd.clear(); break;
      case 'spawn': this.controls.yaw = this.game.spawnYaw; this.controls.pitch = 0; this.first.reset(); break;
      default:
    }
  }
  /** What somebody else does, seen from here. */
  private other(f: Fighter, e: GameEvent): void {
    const p = f.player;
    switch (e.type) {
      case 'draw': case 'fire': case 'dry': case 'cycle': case 'reload': case 'shellStart': case 'shell': case 'shellEnd': case 'break': case 'swing': case 'strike': case 'zoom': case 'inspect': case 'pin': case 'throw': this.crowd.on(f, e); break;
      case 'shot': this.fx.shot(e.w, e.flights, e.tracer, { p: this.crowd.muzzle(f), v: p.vel }); if (!e.w.time.cycle) this.motionOf(f, 'case'); break;
      case 'cut': this.fx.cut(e.p, e.n, e.surface, e.body); break;
      case 'splash': this.fx.wade(Math.min(2.2, e.speed / 200), p.pos); break;
      case 'footstep': if (p.water) this.fx.wade(e.loud ? 0.4 : 0.15, p.pos); break;
      case 'land': if (e.speed > 320 && !p.water) this.fx.puff(p.pos, e.surface, e.speed / 520); break;
      default:
    }
  }
  /** Something happens in the motion of the hands: a magazine clicks, a case flies out. */
  private motion(name: string): void { this.sound.hands(name); if (name === 'case') this.fx.eject(inHand(this.game.arms).w); }
  private motionOf(f: Fighter, name: string): void { const p = f.player.pos; this.sound.handsAt(name, v3(p.x, p.y, p.z + 48)); if (name !== 'case') return; const o = this.crowd.port(f, this.first.cam); if (o) this.fx.ejectAt(inHand(f.arms).w, o, f.player.vel); }

  /** One step of the simulation with the input gathered so far. */
  tick(): void {
    const c = this.controls, i = c.take(), a = this.game.arms; c.slots = a.items.filter(usable).map((x) => codeOf(x.w)); this.game.shade = this.helper ? SHADE : 1; this.helper?.help(this.game, c, i, this.g.aspect); this.game.tick({ ...i, yaw: c.yaw, pitch: c.pitch }); this.after();
  }
  private after(): void { const c = this.controls, a = this.game.arms; c.slot = codeOf(a.items[a.active]!.w); c.lastSlot = codeOf((a.items[a.previous] ?? a.items[a.active]!).w); this.first.tick(); this.dummies.tick(); this.crowd.tick(); }
  /** Moves everything on by a part of a second; nothing is drawn. */
  advance(dt: number): void {
    if (!this.paused) for (let n = this.ticker.advance(dt); n > 0; n--) this.tick();
    const c = this.controls, step = (this.step = this.paused ? 0 : dt), v = this.helper?.shown(c, this.ticker.alpha) ?? c, cam = this.first.frame(v.yaw, v.pitch, this.ticker.alpha, step); c.zoom = Math.tan((cam.fov / 2) * DEG) / Math.tan((CAM.fovVertical / 2) * DEG); this.crowd.draw(cam, this.ticker.alpha, step, this.g.aspect); this.fx.frame(step); this.sound.frame(dt); this.since += step;
  }
  /** Grenades, smoke and all small things that fly, and the white of a flash. */
  private hang(cam: V3): void { this.airy.update(cam, this.ticker.alpha, this.step); this.fx.draw(this.airy.veil(cam)); }
  draw(): void { const cam = this.first.cam; this.first.draw(); this.dummies.update(cam, this.ticker.alpha); this.hang(cam); this.g.post.fx.flash = smooth(this.game.blind / WHITE); this.g.render(cam, this.since, this.first.armsVisible); this.since = 0; }
  frame(dt: number): void { this.advance(dt); this.draw(); }
  /** Time goes on with nobody at the keys, and nothing is drawn. */
  pass(dt: number): void { for (let n = this.ticker.advance(dt); n > 0; n--) { this.controls.take(); this.game.tick({ buttons: 0, pressed: 0, select: null, yaw: this.controls.yaw, pitch: this.controls.pitch }); this.dummies.tick(); this.crowd.tick(); } this.sound.frame(dt); }
  /** The town from any place, without the player, and whoever plays in it. */
  scenery(cam: Partial<CameraState>, dt: number, mid = 0): void {
    this.pass(dt); Object.assign(this.first.cam, { roll: 0, fov: CAM.fovVertical }, cam); this.crowd.draw(this.first.cam, this.ticker.alpha, dt, this.g.aspect); this.fx.frame(dt); this.dummies.update(this.first.cam, this.ticker.alpha); this.step = dt; this.hang(this.first.cam); this.g.post.fx.flash = 0; this.g.render(this.first.cam, dt, false, mid);
  }
  /** Gives everything back to the graphics card. */
  dispose(): void { this.paused = true; this.sound.close(); this.fx.dispose(); this.airy.dispose(); this.dummies.dispose(); this.crowd.dispose(); this.first.rig.dispose(); this.g.dispose(); this.g.r.forceContextLoss(); }
  /** Draws once what will be needed later, so that neither the first shot nor the first enemy waits for the graphics card. */
  warm(): void { this.first.frame(this.controls.yaw, this.controls.pitch, 1, 0); this.fx.rehearse(); this.people.rehearse(this.first.cam); this.airy.rehearse(this.first.cam); this.draw(); this.fx.clear(); this.people.rested(); this.airy.rested(); }
}
