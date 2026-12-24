/**
 * Whoever has fallen sees their own end first and then whoever has brought it about. In rounds with the bomb they go on
 * with the round through the eyes of the own side, or from behind their shoulders, until the next one begins; and they see
 * the bomb when nobody of them is left. From behind one may turn the view; after a while it follows the watched one again.
 */
import { CAM } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { Match } from '../Game/match.ts';
import type { Stage } from '../Game/session.ts';
import { MASK } from '../Physics/surfaces.ts';
import { angleDelta, clamp, damp, DEG, dist, forwardVec, lerp, saturate, smooth, v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import type { CameraState } from '../Rendering/renderer.ts';

/** Seconds: of the own end when somebody has brought it about, and when nobody has; for which whoever did it is shown; for which one stays where somebody has fallen at whom one was looking; until a view that the player has turned comes back. Before DEAF a button counts for nothing: the finger was still at the trigger. */
const SOON = 1, FALL = 2.2, SHOW = 2.2, LINGER = 1.1, FREE = 2.6, DEAF = 0.5;
/** From behind the eye goes so far up from the head and then so far back, for a person and for the bomb, and keeps so far off the walls; HU. */
const PERSON = { up: 26, back: 92 }, BOMB = { up: 54, back: 150 }, OFF = 7;
/** How fast the view follows, per second, and how it looks at the bomb, degrees. */
const FOLLOW = 7, DOWN = 24;
/** Whoever did it is seen from this far, a little above their eyes, with the chest in the middle; HU. The eye takes the first of these sides, degrees from the line to where the player has fallen, on which there is at least so much room, and gets there in so many seconds. */
const NEAR = 105, ABOVE = 6, CHEST = 12, SIDES = [0, 35, -35, 70, -70, 110, -110, 180], LEAST = 70, GLIDE = 0.5;

/** What the player may ask for: somebody else, or not to wait any longer, and the other place for the eye. */
export interface Choice { next: boolean; prev: boolean; to: 'eyes' | 'behind' | null }

export class Watch {
  /** Others are seen, no longer the own end. */ on = false; /** Who is watched; null for the bomb. */ who: Fighter | null = null; /** Whoever has brought the player down, while they are shown. */ foe: Fighter | null = null; /** Others are watched through their eyes, not from behind. */ inside = true;
  private stage: Stage; private eyes: (f: Fighter, alpha: number) => V3 | null; private by: Fighter | null = null; /** Seconds since the fall; what is left of the own end and of the look at whoever did it. */ private since = 99; private wait = 0; private show = 0;
  private linger = 0; private free = 0; private yaw = 0; private pitch = 0; private far = 0; private at = v3(); private was = { yaw: 0, pitch: 0 }; /** The last picture through the own eyes, the side from which `foe` is seen, and the seconds on the way there. */ private from: CameraState | null = null; private side = 0; private way = 0;
  /** `eyes`: where the eyes of somebody are in this picture; null for whoever has fallen. */
  constructor(stage: Stage, eyes: (f: Fighter, alpha: number) => V3 | null) { this.stage = stage; this.eyes = eyes; }

  /** The one through whose eyes the round is seen. */
  get seat(): Fighter | null { return this.on && this.inside ? this.who : null; }
  /** The player has just fallen, by the hand of somebody or not. */
  fell(by: Fighter | null): void { const real = by && by !== (this.stage.game as Match).me ? by : null; this.by = real; this.foe = null; this.since = 0; this.wait = real ? SOON : FALL; this.show = real ? SHOW : 0; }
  /** Others can be watched in this kind of round. */
  private get rounds(): boolean { const m = this.stage.game; return m instanceof Match && !!m.siege && !m.warm; }
  /** Null for whoever stands or is back soon. */
  get choice(): Choice | null { if (!this.rounds || this.stage.game.dead <= 0) return null; const many = this.on && !!this.who && this.mates().some((f) => f !== this.who); return { next: many || !this.on, prev: many, to: this.on && this.who ? (this.inside ? 'behind' : 'eyes') : null }; }
  /** Somebody else is wanted; before that, not to wait any longer. */
  next(step = 1): void { if (!this.on) { if (this.rounds && this.since >= DEAF) this.wait = this.show = 0; return; } const l = this.mates(), i = this.who ? l.indexOf(this.who) : -1; if (l.length) this.take(l[i < 0 ? 0 : (i + step + l.length) % l.length]!); }
  /** From behind instead of through their eyes, or the other way round. */
  turn(): void { const f = this.who; if (!this.on || !f) return; this.inside = !this.inside; this.behind(f); }
  private mates(): Fighter[] { const m = this.stage.game as Match; return m.people.filter((f) => f.team === m.me.team && f.dead <= 0).sort((a, b) => a.id - b.id); }
  /** Whoever has the bomb is worth watching most, then a friend, then whoever is near. */
  private choose(from: V3): void { const m = this.stage.game as Match, rank = (f: Fighter): number => (m.siege!.bomb.by === f ? -1e6 : f.kind === 'bot' ? 1e5 : 0) + dist(f.player.pos, from); this.take(this.mates().sort((a, b) => rank(a) - rank(b))[0] ?? null); }
  private take(f: Fighter | null): void { const same = f === this.who; this.who = f; this.linger = this.free = 0; if (same) return; if (f) this.behind(f); else { this.far = Infinity; this.pitch = DOWN; } }
  private behind(f: Fighter): void { this.free = 0; this.far = Infinity; this.yaw = f.yaw; this.pitch = this.slope(f); }
  private slope(f: Fighter): number { return clamp(f.pitch * 0.6 + 7, -22, 46); }

  /** Call before every picture: whom one sees from now on. */
  think(dt: number): void {
    const { game } = this.stage, m = game instanceof Match && game.me.dead > 0 ? game : null; if (!m) { this.on = false; this.who = this.foe = this.by = null; this.wait = this.show = 0; return; } this.since += dt; const { rounds } = this, there = (f: Fighter): boolean => f.dead <= 0 && m.people.includes(f);
    if (!this.on) {
      if (this.wait > 0) { this.wait -= dt; return; } if (this.by && this.show > 0 && !this.foe && there(this.by)) { this.foe = this.by; this.from = null; }
      if (this.foe) { this.show -= dt; if (!there(this.foe)) this.show = Math.min(this.show, LINGER); if (this.show > 0 || !rounds) return; } if (!rounds) return;
      const p = m.player.pos; this.foe = this.who = null; this.on = true; this.far = Infinity; this.pitch = DOWN; this.yaw = m.me.yaw; this.at = v3(p.x, p.y, p.z + 40); this.choose(p);
    }
    const f = this.who; if (f && there(f)) this.linger = 0; else if (f ? (this.linger += dt) > LINGER : this.mates().length > 0) this.choose((f ?? m.me).player.pos);
  }

  /** Call when the eyes have had their say. `hand`: where the player turns. True when the picture is seen from outside. */
  frame(cam: CameraState, hand: { yaw: number; pitch: number }, alpha: number, dt: number): boolean {
    const turn = angleDelta(this.was.yaw, hand.yaw), tilt = hand.pitch - this.was.pitch; this.was.yaw = hand.yaw; this.was.pitch = hand.pitch; if (this.foe) { this.face(cam, this.foe, alpha, dt); return true; } if (!this.on || this.seat) return false;
    const m = this.stage.game as Match, f = this.who, b = m.siege!.bomb, e = f && m.people.includes(f) ? this.eyes(f, alpha) : null; if (e) this.at = e; else if (!f && (b.set || !b.by)) this.at = v3(b.p.x, b.p.y, b.p.z + 12);
    if (turn || tilt) { this.free = FREE; this.yaw += turn; this.pitch = clamp(this.pitch + tilt, -60, 80); } else if (this.free > 0) this.free = Math.max(0, this.free - dt); if (e) { const k = damp(FOLLOW * saturate(1 - this.free), dt); this.yaw += angleDelta(this.yaw, f!.yaw) * k; this.pitch += (this.slope(f!) - this.pitch) * k; }
    // first up, then back, so that whoever leans against a wall is seen from above
    const { up, back } = f ? PERSON : BOMB, a = this.at, top = v3(a.x, a.y, a.z + up * this.go(a, v3(a.x, a.y, a.z + up))), d = forwardVec(this.pitch, this.yaw); this.near(back * this.go(top, v3(top.x - d.x * back, top.y - d.y * back, top.z - d.z * back)), dt);
    Object.assign(cam, { x: top.x - d.x * this.far, y: top.y - d.y * this.far, z: top.z - d.z * this.far, yaw: this.yaw, pitch: this.pitch, roll: 0, fov: CAM.fovVertical }); return true;
  }
  /** The share of a way on which nothing is met. */
  private go(a: V3, b: V3): number { const t = this.stage.game.world.sweep(a, b, OFF, OFF, OFF, MASK.SHOT); return t.startSolid ? 0 : t.fraction; }
  /** Comes nearer at once when a wall demands it, and goes back slowly. */
  private near(free: number, dt: number): void { this.far = free < this.far ? free : this.far + (free - this.far) * damp(5, dt); }
  /** Whoever did it, from the side on which the player has fallen, or from another one when there is no room. */
  private face(cam: CameraState, f: Fighter, alpha: number, dt: number): void {
    const e = this.eyes(f, alpha); if (e) this.at = e; const a = this.at, place = (side: number, far: number): V3 => { const d = forwardVec(0, side); return v3(a.x + d.x * far, a.y + d.y * far, a.z + (ABOVE * far) / NEAR); }, room = (side: number): number => NEAR * this.go(a, place(side, NEAR));
    if (!this.from) { const p = this.stage.game.player.pos, line = Math.atan2(p.y - a.y, p.x - a.x) / DEG; let best = -1; for (const s of SIDES) { const n = room(line + s); if (n > best + 0.01) { best = n; this.side = line + s; } if (n >= LEAST) break; } this.from = { ...cam }; this.far = Infinity; this.way = this.go(cam, place(this.side, best)) < 1 ? GLIDE : 0; }
    this.way += dt; this.near(room(this.side), dt); const o = this.from, k = smooth(this.way / GLIDE), c = place(this.side, this.far), to = vecToAngles(v3(a.x - c.x, a.y - c.y, a.z - CHEST - c.z));
    Object.assign(cam, { x: lerp(o.x, c.x, k), y: lerp(o.y, c.y, k), z: lerp(o.z, c.z, k), yaw: o.yaw + angleDelta(o.yaw, to.yaw) * k, pitch: lerp(o.pitch, to.pitch, k), roll: lerp(o.roll, 0, k), fov: lerp(o.fov, CAM.fovVertical, k) });
  }
}
