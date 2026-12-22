/** Joins the session with everything the player sees and hears, and keeps it running. */
import type { Controls } from '../Input/controls.ts';
import { Practice, type GameEvent } from '../Game/practice.ts';
import { DummyView } from '../Rendering/dummyView.ts';
import type { CameraState, GameRenderer } from '../Rendering/renderer.ts';
import { DEG } from '../Physics/vec.ts';
import { CAM } from '../Config/index.ts';
import type { Assets } from './assets.ts';
import { Effects } from './effects.ts';
import { FirstPerson } from './firstPerson.ts';
import { Sound } from './sound.ts';
import { Ticker } from './ticker.ts';

export class Client {
  readonly g: GameRenderer; readonly game: Practice; readonly controls: Controls; readonly first: FirstPerson; readonly dummies: DummyView; readonly fx: Effects; readonly sound: Sound; /** The interface listens here. */ onEvent: (e: GameEvent) => void = () => {}; paused = true;
  private ticker = new Ticker(); private since = 0;
  constructor(g: GameRenderer, assets: Assets, controls: Controls, loadout: readonly string[]) {
    this.g = g; this.controls = controls; this.game = new Practice(assets.map, loadout, (Date.now() & 0xffff) + 1); this.game.emit = (e) => this.on(e);
    this.first = new FirstPerson(g, assets.arrays.layer, assets.arms, this.game); this.dummies = new DummyView(g, assets.arrays.layer, this.game.dummies); this.sound = new Sound(this.game, this.first.cam, g.q.particles >= 0.8); this.fx = new Effects(g, assets.arrays.layer, this.game, this.first, this.dummies, this.sound.case); this.first.hands.vm.onEvent = (n) => this.motion(n); controls.yaw = this.game.spawnYaw; controls.pitch = 0; this.tick();
  }
  private on(e: GameEvent): void {
    this.sound.on(e); this.onEvent(e);
    switch (e.type) {
      case 'draw': case 'fire': case 'dry': case 'cycle': case 'reload': case 'shellStart': case 'shell': case 'shellEnd': case 'break': case 'swing': case 'strike': case 'zoom': case 'inspect': this.first.onArms(e); break;
      case 'shot': this.fx.shot(e.w, e.flights, e.tracer); if (!e.w.time.cycle) this.fx.eject(e.w); break;
      case 'cut': this.fx.cut(e.p, e.n, e.surface, e.body); break;
      case 'glass': this.fx.pane(e.pane, e.p, e.dir); break;
      case 'thud': this.fx.puff(e.p, 2, Math.min(1.4, e.speed / 3)); break;
      case 'rise': this.dummies.mend(e.id); break;
      case 'splash': this.fx.wade(Math.min(2.2, e.speed / 200)); break;
      case 'footstep': if (this.game.player.water) this.fx.wade(e.loud ? 0.4 : 0.15); break;
      case 'land': this.first.onLand(e.speed); if (e.speed > 320 && !this.game.player.water) this.fx.puff(this.game.player.pos, e.surface, e.speed / 520); break;
      case 'restart': this.fx.clear(); break;
      case 'spawn': this.controls.yaw = this.game.spawnYaw; this.controls.pitch = 0; this.first.reset(); break;
      default:
    }
  }
  /** Something happens in the motion of the hands: a magazine clicks, a case flies out. */
  private motion(name: string): void { this.sound.hands(name); if (name === 'case') this.fx.eject(this.game.arms.items[this.game.arms.active]!.w); }
  /** One step of the simulation with the input gathered so far. */
  tick(): void {
    const c = this.controls, a = this.game.arms, i = c.take(); c.slots = a.items.map((x) => x.w.slot); this.game.tick({ ...i, yaw: c.yaw, pitch: c.pitch }); c.slot = a.items[a.active]!.w.slot; c.lastSlot = a.items[a.previous]?.w.slot ?? c.slot; this.first.tick(); this.dummies.tick();
  }
  /** Moves everything on by a part of a second; nothing is drawn. */
  advance(dt: number): void {
    if (!this.paused) for (let n = this.ticker.advance(dt); n > 0; n--) this.tick();
    const c = this.controls, step = this.paused ? 0 : dt, cam = this.first.frame(c.yaw, c.pitch, this.ticker.alpha, step); c.zoom = Math.tan((cam.fov / 2) * DEG) / Math.tan((CAM.fovVertical / 2) * DEG); this.fx.frame(step); this.sound.frame(dt); this.since += step;
  }
  draw(): void { const cam = this.first.cam; this.first.draw(); this.dummies.update(cam, this.ticker.alpha); this.fx.draw(); this.g.render(cam, this.since, this.first.armsVisible); this.since = 0; }
  frame(dt: number): void { this.advance(dt); this.draw(); }
  /** The town from any place, without the player; the session goes on with nobody at the keys. */
  scenery(cam: Partial<CameraState>, dt: number): void {
    for (let n = this.ticker.advance(dt); n > 0; n--) { this.controls.take(); this.game.tick({ buttons: 0, pressed: 0, select: null, yaw: this.controls.yaw, pitch: this.controls.pitch }); this.dummies.tick(); }
    Object.assign(this.first.cam, { roll: 0, fov: CAM.fovVertical }, cam); this.sound.frame(dt); this.dummies.update(this.first.cam, this.ticker.alpha); this.fx.draw(); this.g.render(this.first.cam, dt, false);
  }
  /** Gives everything back to the graphics card. */
  dispose(): void { this.paused = true; this.sound.close(); this.fx.dispose(); this.dummies.dispose(); this.first.rig.dispose(); this.g.dispose(); this.g.r.forceContextLoss(); }
  /** Draws once what will be needed later, so that the first shot does not wait for the graphics card. */
  warm(): void { this.first.frame(this.controls.yaw, this.controls.pitch, 1, 0); this.fx.rehearse(); this.draw(); this.fx.clear(); }
}
