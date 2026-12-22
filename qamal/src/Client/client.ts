/** Joins the session with everything the player sees and hears, and keeps it running. */
import type { Controls } from '../Input/controls.ts';
import { Practice, type GameEvent } from '../Game/practice.ts';
import { DummyView } from '../Rendering/dummyView.ts';
import type { GameRenderer } from '../Rendering/renderer.ts';
import { DEG } from '../Physics/vec.ts';
import { CAM } from '../Config/index.ts';
import type { Assets } from './assets.ts';
import { FirstPerson } from './firstPerson.ts';
import { Ticker } from './ticker.ts';

export class Client {
  readonly g: GameRenderer; readonly game: Practice; readonly controls: Controls; readonly first: FirstPerson; readonly dummies: DummyView; paused = true;
  private ticker = new Ticker(); private since = 0;
  constructor(g: GameRenderer, assets: Assets, controls: Controls, loadout: readonly string[]) {
    this.g = g; this.controls = controls; this.game = new Practice(assets.map, loadout, (Date.now() & 0xffff) + 1); this.game.emit = (e) => this.on(e);
    this.first = new FirstPerson(g, assets.arrays.layer, assets.arms, this.game); this.dummies = new DummyView(g, assets.arrays.layer, this.game.dummies); controls.yaw = this.game.spawnYaw; controls.pitch = 0; this.tick();
  }
  private on(e: GameEvent): void {
    switch (e.type) {
      case 'draw': case 'fire': case 'dry': case 'cycle': case 'reload': case 'shellStart': case 'shell': case 'shellEnd': case 'break': case 'swing': case 'strike': case 'zoom': case 'inspect': this.first.onArms(e); break;
      case 'land': this.first.onLand(e.speed); break;
      case 'spawn': this.controls.yaw = this.game.spawnYaw; this.controls.pitch = 0; this.first.reset(); break;
      default:
    }
  }
  /** One step of the simulation with the input gathered so far. */
  tick(): void {
    const c = this.controls, a = this.game.arms, i = c.take(); c.slots = a.items.map((x) => x.w.slot); this.game.tick({ ...i, yaw: c.yaw, pitch: c.pitch }); c.slot = a.items[a.active]!.w.slot; c.lastSlot = a.items[a.previous]?.w.slot ?? c.slot; this.first.tick(); this.dummies.tick();
  }
  /** Moves everything on by a part of a second; nothing is drawn. */
  advance(dt: number): void {
    if (!this.paused) for (let n = this.ticker.advance(dt); n > 0; n--) this.tick();
    const c = this.controls, step = this.paused ? 0 : dt, cam = this.first.frame(c.yaw, c.pitch, this.ticker.alpha, step); c.zoom = Math.tan((cam.fov / 2) * DEG) / Math.tan((CAM.fovVertical / 2) * DEG); this.since += step;
  }
  draw(): void { const cam = this.first.cam; this.first.draw(); this.dummies.update(cam, this.ticker.alpha); this.g.render(cam, this.since, this.first.armsVisible); this.since = 0; }
  frame(dt: number): void { this.advance(dt); this.draw(); }
}
