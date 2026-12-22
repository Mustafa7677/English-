import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { NavMesh } from '../Bots/navmesh.ts';
import { unpackBaked } from '../Maps/lightData.ts';
import { boxBrush, brushFromPoly, type Brush } from '../Physics/brush.ts';
import { C } from '../Physics/surfaces.ts';
import { v3, type V3 } from '../Physics/vec.ts';
import { CollisionWorld } from '../Physics/world.ts';
import { newMoveState, type MoveState } from '../Player/moveState.ts';
import { stepPlayer, type MoveContext, type MoveEvent } from '../Player/movement.ts';

export const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, contents: number = C.SOLID): Brush =>
  boxBrush(x0, y0, z0, x1, y1, z1, contents, 0);
export const floor = (): Brush => box(-4000, -4000, -64, 4000, 4000, 0);

/** Ramp rising along +x from x0 to x1. */
export function ramp(x0: number, x1: number, y0: number, y1: number, rise: number): Brush {
  return brushFromPoly(
    [v3(x0, y0, 0), v3(x1, y0, 0), v3(x1, y1, 0), v3(x0, y1, 0), v3(x1, y0, rise), v3(x1, y1, rise)],
    [[0, 3, 2, 1], [0, 1, 4], [3, 5, 2], [1, 2, 5, 4], [0, 4, 5, 3]], C.SOLID, 0,
  );
}

export class Rig {
  world: CollisionWorld;
  s: MoveState;
  events: MoveEvent[] = [];
  yaw = 0; pitch = 0; maxSpeed = 250; autoBhop = false;
  bodies: MoveContext['bodies'] = [];
  private prev = 0;
  constructor(brushes: Brush[], pos: V3 = v3(0, 0, 0.03125)) {
    this.world = new CollisionWorld(brushes);
    this.s = newMoveState(pos);
  }
  tick(buttons = 0, n = 1): this {
    for (let i = 0; i < n; i++) {
      stepPlayer(this.s, {
        world: this.world, bodies: this.bodies, maxSpeed: this.maxSpeed, buttons, pressed: buttons & ~this.prev,
        yaw: this.yaw, pitch: this.pitch, autoBhop: this.autoBhop, noclip: false, frozen: false, emit: (e) => this.events.push(e),
      });
      this.prev = buttons;
    }
    return this;
  }
  get speed(): number { return Math.hypot(this.s.vel.x, this.s.vel.y); }
}

/** Ways of a baked map, read from its file once. */
const navs = new Map<string, NavMesh>();
export function navOf(id: string): NavMesh { let n = navs.get(id); if (!n) navs.set(id, (n = NavMesh.fromFile(unpackBaked(new Uint8Array(gunzipSync(readFileSync(new URL(`../../public/maps/${id}.qmap`, import.meta.url))))).nav!))); return n; }
