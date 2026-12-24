/**
 * Whoever is out of a round looks over the shoulders of the own side until the next one begins, or at the bomb when nobody
 * of them is left. The player may turn the view; after a while it follows the watched one again.
 */
import { CAM } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { Match } from '../Game/match.ts';
import type { Stage } from '../Game/session.ts';
import { MASK } from '../Physics/surfaces.ts';
import { angleDelta, clamp, damp, dist, forwardVec, saturate, v3, type V3 } from '../Physics/vec.ts';
import type { CameraState } from '../Rendering/renderer.ts';

/** Seconds: from the own fall until others are watched, for which one stays where the watched one has fallen, and until a view that the player has turned comes back. */
const FALL = 2.2, LINGER = 1.1, FREE = 2.6;
/** The eye goes so far up from the head and then so far back, for a person and for the bomb, and keeps so far off the walls; HU. */
const PERSON = { up: 26, back: 92 }, BOMB = { up: 54, back: 150 }, OFF = 7;
/** How fast the view follows, per second, and how it looks at the bomb, degrees. */
const FOLLOW = 7, DOWN = 24;

export class Watch {
  /** Others are seen, no longer the own end. */ on = false; /** Who is watched; null for the bomb. */ who: Fighter | null = null;
  private stage: Stage; private eyes: (f: Fighter, alpha: number) => V3 | null; private wait = 0; private linger = 0; private free = 0; private yaw = 0; private pitch = 0; private far = 0; private at = v3(); private was = { yaw: 0, pitch: 0 };
  /** `eyes`: where the eyes of somebody are in this picture; null for whoever has fallen. */
  constructor(stage: Stage, eyes: (f: Fighter, alpha: number) => V3 | null) { this.stage = stage; this.eyes = eyes; }

  /** The player has just fallen. */
  fell(): void { this.wait = FALL; }
  /** Somebody else is wanted; before that, not to wait any longer. */
  next(step = 1): void { if (!this.on) { this.wait = 0; return; } const l = this.mates(), i = this.who ? l.indexOf(this.who) : -1; if (l.length) this.take(l[i < 0 ? 0 : (i + step + l.length) % l.length]!); }
  private mates(): Fighter[] { const m = this.stage.game as Match; return m.people.filter((f) => f.team === m.me.team && f.dead <= 0).sort((a, b) => a.id - b.id); }
  /** Whoever has the bomb is worth watching most, then a friend, then whoever is near. */
  private choose(from: V3): void { const m = this.stage.game as Match, rank = (f: Fighter): number => (m.siege!.bomb.by === f ? -1e6 : f.kind === 'bot' ? 1e5 : 0) + dist(f.player.pos, from); this.take(this.mates().sort((a, b) => rank(a) - rank(b))[0] ?? null); }
  private take(f: Fighter | null): void { const same = f === this.who; this.who = f; this.linger = this.free = 0; if (same) return; this.far = Infinity; if (f) { this.yaw = f.yaw; this.pitch = this.slope(f); } else this.pitch = DOWN; }
  private slope(f: Fighter): number { return clamp(f.pitch * 0.6 + 7, -22, 46); }

  /** Call for every picture when the own eyes have had their say. `hand`: where the player turns. */
  frame(cam: CameraState, hand: { yaw: number; pitch: number }, alpha: number, dt: number): void {
    const { game } = this.stage, m = game instanceof Match && game.siege && !game.warm && game.me.dead > 0 ? game : null, turn = angleDelta(this.was.yaw, hand.yaw), tilt = hand.pitch - this.was.pitch; this.was.yaw = hand.yaw; this.was.pitch = hand.pitch;
    if (!m) { this.on = false; this.who = null; this.wait = 0; return; } if (this.wait > 0) { this.wait -= dt; return; } if (!this.on) { this.on = true; this.yaw = cam.yaw; this.pitch = DOWN; this.far = Infinity; this.at = v3(cam.x, cam.y, cam.z); this.who = null; this.choose(m.player.pos); }
    const f = this.who, b = m.siege!.bomb, e = f && m.people.includes(f) ? this.eyes(f, alpha) : null; if (e) this.at = e; else if (f) { if ((this.linger += dt) > LINGER) this.choose(this.at); } else if (this.mates().length) this.choose(this.at); else if (b.set || !b.by) this.at = v3(b.p.x, b.p.y, b.p.z + 12);
    if (turn || tilt) { this.free = FREE; this.yaw += turn; this.pitch = clamp(this.pitch + tilt, -60, 80); } else if (this.free > 0) this.free = Math.max(0, this.free - dt); if (e) { const k = damp(FOLLOW * saturate(1 - this.free), dt); this.yaw += angleDelta(this.yaw, f!.yaw) * k; this.pitch += (this.slope(f!) - this.pitch) * k; }
    // first up, then back, so that whoever leans against a wall is seen from above
    const { up, back } = this.who ? PERSON : BOMB, go = (a: V3, to: V3): number => { const t = m.world.sweep(a, to, OFF, OFF, OFF, MASK.SHOT); return t.startSolid ? 0 : t.fraction; }, a = this.at, top = v3(a.x, a.y, a.z + up * go(a, v3(a.x, a.y, a.z + up))), d = forwardVec(this.pitch, this.yaw), free = back * go(top, v3(top.x - d.x * back, top.y - d.y * back, top.z - d.z * back));
    this.far = free < this.far ? free : this.far + (free - this.far) * damp(5, dt); Object.assign(cam, { x: top.x - d.x * this.far, y: top.y - d.y * this.far, z: top.z - d.z * this.far, yaw: this.yaw, pitch: this.pitch, roll: 0, fov: CAM.fovVertical });
  }
}
