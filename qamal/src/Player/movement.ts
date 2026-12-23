import { DT, MOVE, PHYS } from '../Config/index.ts';
import { B } from '../Input/buttons.ts';
import { C, MASK } from '../Physics/surfaces.ts';
import { angleVectors, approach, clamp, cross, dot, len, len2D, norm, v3, type V3 } from '../Physics/vec.ts';
import { clipToBody, emptyTrace, type CollisionWorld, type HullBody, type Trace } from '../Physics/world.ts';
import { hullHeight, type MoveState } from './moveState.ts';

export type MoveEvent =
  | { type: 'footstep'; surface: number; loud: boolean; left: boolean }
  | { type: 'ladderstep' }
  | { type: 'jump'; surface: number }
  | { type: 'land'; speed: number; surface: number }
  | { type: 'falldamage'; amount: number }
  | { type: 'splash'; speed: number };

export interface MoveContext {
  world: CollisionWorld;
  bodies: readonly HullBody[];
  /** Top speed with the current weapon, HU/s. */
  maxSpeed: number;
  buttons: number;
  /** Buttons that went down since the previous tick, so quick taps are never lost. */
  pressed: number;
  yaw: number;
  pitch: number;
  autoBhop: boolean;
  noclip: boolean;
  /** Freeze time: looking around is allowed, moving is not. */
  frozen: boolean;
  emit: (e: MoveEvent) => void;
}

const HALF = PHYS.hullWidth / 2;
const DUCK_DROP = PHYS.standHeight - PHYS.crouchHeight;
const NON_JUMP_VELOCITY = 140;
const GROUND_PROBE = 2;

/** Sweeps the player's hull from one feet position to another. */
export function traceHull(ctx: MoveContext, from: V3, to: V3, height: number, grow = 0): Trace {
  const hz = height / 2;
  const a = v3(from.x, from.y, from.z + hz), b = v3(to.x, to.y, to.z + hz);
  const t = ctx.world.sweep(a, b, HALF + grow, HALF + grow, hz + grow, MASK.PLAYER, emptyTrace());
  for (const body of ctx.bodies) clipToBody(body, a, b, HALF, HALF, hz, t);
  t.end.z -= hz;
  return t;
}

const fits = (ctx: MoveContext, pos: V3, height: number, grow = 0): boolean =>
  !ctx.world.overlaps(v3(pos.x, pos.y, pos.z + height / 2), HALF + grow, HALF + grow, height / 2 + grow, MASK.PLAYER);

/** Advances one player by exactly one tick. Pure function of state and context: identical on client and server. */
export function stepPlayer(s: MoveState, ctx: MoveContext): void {
  s.tick++;
  s.eyeLag = approach(s.eyeLag, 0, Math.max(20, Math.abs(s.eyeLag) * 12) * DT);
  if (ctx.noclip) { noclipMove(s, ctx); return; }

  unstick(s, ctx);
  updateDuck(s, ctx);
  const wasOnGround = s.onGround;
  let fall = Math.max(0, -s.vel.z);
  categorize(s, ctx);
  const landedEarly = !wasOnGround && s.onGround;
  if (landedEarly) { onLand(s, ctx, fall); recordLanding(s, s.tick, fall); }

  updateWater(s, ctx);
  s.ladderBlock = Math.max(0, s.ladderBlock - DT);
  if (ctx.frozen || !ladderMove(s, ctx)) s.onLadder = false;

  const walking = (ctx.buttons & B.WALK) !== 0 && (ctx.buttons & B.DUCK) === 0 && s.duck === 0;
  const maxSpeed = currentMaxSpeed(s, ctx, walking);
  if (!ctx.frozen) checkJump(s, ctx, maxSpeed);

  const wish = wishDirection(ctx);
  const wishSpeed = wish ? maxSpeed : 0;
  const dir = wish ?? v3();

  const startZ = s.pos.z, startVz = s.vel.z;
  const h = hullHeight(s);

  if (s.onLadder) {
    slideMove(s, ctx, h);
  } else if (s.water >= 2) {
    waterMove(s, ctx, maxSpeed, h);
  } else if (s.onGround) {
    s.vel.z = 0;
    const v0x = s.vel.x, v0y = s.vel.y;
    applyFriction(s, MOVE.friction, MOVE.stopSpeed);
    groundAccelerate(s, dir, wishSpeed, ctx.maxSpeed, walking);
    // Move with the mid-tick velocity; add the second half afterwards. Second-order accurate at 64 Hz.
    const dx = (s.vel.x - v0x) / 2, dy = (s.vel.y - v0y) / 2;
    if (Math.hypot(s.vel.x, s.vel.y) < 1) { s.vel.x = 0; s.vel.y = 0; } else {
      s.vel.x -= dx; s.vel.y -= dy;
      groundMove(s, ctx, h);
      stayOnGround(s, ctx, h);
      if (s.vel.x !== 0 || s.vel.y !== 0) { s.vel.x += dx; s.vel.y += dy; }
    }
    s.walkedSinceJump = true;
  } else {
    const v0x = s.vel.x, v0y = s.vel.y;
    airAccelerate(s, dir, wishSpeed);
    const dx = (s.vel.x - v0x) / 2, dy = (s.vel.y - v0y) / 2, dz = -MOVE.gravity * DT * 0.5;
    s.vel.x -= dx; s.vel.y -= dy; s.vel.z += dz;
    fall = Math.max(fall, -s.vel.z);
    slideMove(s, ctx, h);
    if (s.vel.x !== 0 || s.vel.y !== 0) { s.vel.x += dx; s.vel.y += dy; }
    s.vel.z += dz;
  }

  const speed = len(s.vel);
  if (speed > MOVE.maxVelocity) { const k = MOVE.maxVelocity / speed; s.vel.x *= k; s.vel.y *= k; s.vel.z *= k; }

  const groundedBefore = s.onGround;
  categorize(s, ctx);
  if (!landedEarly && !groundedBefore && s.onGround) {
    // Solve when inside the tick the feet touched down, for exact landing speed and jump timing.
    const drop = s.pos.z - startZ;
    let frac = 1, vz = fall;
    const disc = startVz * startVz - 2 * MOVE.gravity * drop;
    if (drop < 0 && startVz < 0 && disc >= 0) {
      const t = clamp((startVz + Math.sqrt(disc)) / MOVE.gravity, 0, DT);
      frac = t / DT; vz = MOVE.gravity * t - startVz;
    }
    onLand(s, ctx, fall);
    recordLanding(s, s.tick + frac, vz);
  }
  updateFootsteps(s, ctx, walking);
}

function noclipMove(s: MoveState, ctx: MoveContext): void {
  const { fwd, right } = angleVectors(ctx.pitch, ctx.yaw);
  const f = axis(ctx.buttons, B.FWD, B.BACK), r = axis(ctx.buttons, B.RIGHT, B.LEFT);
  const u = axis(ctx.buttons, B.JUMP, B.DUCK);
  const sp = ctx.buttons & B.WALK ? 1400 : 600;
  const want = v3((fwd.x * f + right.x * r) * sp, (fwd.y * f + right.y * r) * sp, (fwd.z * f + right.z * r + u) * sp);
  const k = 1 - Math.exp(-12 * DT);
  s.vel.x += (want.x - s.vel.x) * k; s.vel.y += (want.y - s.vel.y) * k; s.vel.z += (want.z - s.vel.z) * k;
  s.pos.x += s.vel.x * DT; s.pos.y += s.vel.y * DT; s.pos.z += s.vel.z * DT;
  s.onGround = false; s.onLadder = false; s.duck = 0; s.ducked = false;
}

const axis = (b: number, plus: number, minus: number): number => ((b & plus) !== 0 ? 1 : 0) - ((b & minus) !== 0 ? 1 : 0);

function wishDirection(ctx: MoveContext): V3 | null {
  if (ctx.frozen) return null;
  const f = axis(ctx.buttons, B.FWD, B.BACK), r = axis(ctx.buttons, B.RIGHT, B.LEFT);
  if (f === 0 && r === 0) return null;
  const { fwd, right } = angleVectors(0, ctx.yaw);
  // Normalised, so diagonals are never faster than straight lines.
  return norm(v3(fwd.x * f + right.x * r, fwd.y * f + right.y * r, 0));
}

// ---------------------------------------------------------------- crouching

function updateDuck(s: MoveState, ctx: MoveContext): void {
  const held = (ctx.buttons & B.DUCK) !== 0;
  if (held !== s.wantedDuck) { s.wantedDuck = held; s.duckRate = Math.max(0, s.duckRate - MOVE.duckSpamPenalty); }
  s.sinceDuck += DT;
  const canStart = s.duckRate >= MOVE.duckRateMin && (s.ducked || s.duck > 0 || s.sinceDuck >= MOVE.timeBetweenDucks);
  s.duckRate = approach(s.duckRate, MOVE.duckRate, DT * 3);
  if (held && canStart) {
    if (s.duck < 1 || !s.ducked) {
      s.duck = approach(s.duck, 1, s.duckRate * MOVE.duckDownFactor * DT);
      if (s.duck >= 1 || !s.onGround) finishDuck(s, ctx);
    }
  } else if (s.duck > 0) {
    if (canStand(s, ctx)) {
      s.duck = approach(s.duck, 0, Math.max(MOVE.duckRateMin, s.duckRate) * DT);
      if (s.ducked) {
        s.ducked = false;
        if (!s.onGround && !s.onLadder) { s.pos.z -= DUCK_DROP / 2; s.eyeLag += DUCK_DROP / 2; }
      }
      if (!s.onGround) s.duck = 0;
    } else { s.duck = 1; s.ducked = true; }
  }
}

function finishDuck(s: MoveState, ctx: MoveContext): void {
  if (!s.ducked) {
    s.ducked = true;
    // In the air the legs tuck up, which is what makes a crouch jump clear higher ledges.
    if (!s.onGround && !s.onLadder) {
      const before = s.duck;
      s.pos.z += DUCK_DROP / 2;
      s.eyeLag += DUCK_DROP / 2 * (1 - before);
      for (let i = 0; i < DUCK_DROP && !fits(ctx, s.pos, PHYS.crouchHeight, -0.03); i++) s.pos.z += 1;
    }
  }
  s.duck = 1;
  s.sinceDuck = 0;
}

function canStand(s: MoveState, ctx: MoveContext): boolean {
  if (!s.ducked) return true;
  const p = v3(s.pos.x, s.pos.y, s.pos.z);
  if (!s.onGround && !s.onLadder) p.z -= DUCK_DROP / 2;
  if (!fits(ctx, p, PHYS.standHeight, 0.01)) return false;
  for (const b of ctx.bodies) {
    if (b.mins.x < p.x + HALF && b.maxs.x > p.x - HALF && b.mins.y < p.y + HALF && b.maxs.y > p.y - HALF &&
      b.mins.z < p.z + PHYS.standHeight && b.maxs.z > p.z + PHYS.crouchHeight) return false;
  }
  return true;
}

// ---------------------------------------------------------------- ground state

function categorize(s: MoveState, ctx: MoveContext): void {
  if (s.vel.z > NON_JUMP_VELOCITY) { s.onGround = false; return; }
  const h = hullHeight(s);
  const down = v3(s.pos.x, s.pos.y, s.pos.z - GROUND_PROBE);
  const t = traceHull(ctx, s.pos, down, h);
  if (t.hit && !t.startSolid && t.normal.z >= MOVE.walkableNormalZ) { land(s, t); return; }
  if (t.hit && !t.startSolid) {
    // The first contact may be a steep edge while a corner of the hull still has footing.
    for (const [qx, qy] of QUADRANTS) {
      const q = v3(s.pos.x + qx * HALF / 2, s.pos.y + qy * HALF / 2, s.pos.z + h / 2);
      const qt = ctx.world.sweep(q, v3(q.x, q.y, q.z - GROUND_PROBE), HALF / 2, HALF / 2, h / 2, MASK.PLAYER);
      if (qt.hit && !qt.startSolid && qt.normal.z >= MOVE.walkableNormalZ) { land(s, qt); return; }
    }
  }
  s.onGround = false;
}
const QUADRANTS = [[-1, -1], [1, 1], [-1, 1], [1, -1]] as const;

function land(s: MoveState, t: Trace): void {
  s.onGround = true;
  s.groundSurface = t.surface;
}

function onLand(s: MoveState, ctx: MoveContext, speed: number): void {
  if (speed > MOVE.landSoundSpeed) ctx.emit({ type: 'land', speed, surface: s.groundSurface });
  if (speed > MOVE.fallSafeSpeed && s.water < 2) {
    const amount = ((speed - MOVE.fallSafeSpeed) * 100) / (MOVE.fallFatalSpeed - MOVE.fallSafeSpeed);
    ctx.emit({ type: 'falldamage', amount: Math.round(amount) });
  }
}

function recordLanding(s: MoveState, at: number, fall: number): void {
  s.landedAt = at;
  s.landedVel.x = s.vel.x; s.landedVel.y = s.vel.y; s.landedVel.z = -fall;
}

const landingFactor = (s: MoveState): number => clamp(1 + s.landedVel.z * MOVE.landingPenaltyPerSpeed, 0.2, 1);

function currentMaxSpeed(s: MoveState, ctx: MoveContext, walking: boolean): number {
  let max = ctx.maxSpeed;
  const walk = max * MOVE.walkMultiplier;
  if (walking && walk + 25 > len2D(s.vel)) max = walk;
  if (s.onGround) {
    const f = landingFactor(s);
    max *= Math.min(1, Math.floor(s.tick - s.landedAt) * DT * MOVE.landingSpeedRecoveryRate + f * f);
  }
  if (s.water === 1) max *= MOVE.waterSlow;
  return max * (1 + (MOVE.crouchMultiplier - 1) * s.duck);
}

// ---------------------------------------------------------------- jumping

function checkJump(s: MoveState, ctx: MoveContext, maxSpeed: number): void {
  const win = MOVE.bhopTimeWindow / DT / 2;
  const inWindow = (t: number): boolean => t >= s.landedAt - win && t < s.landedAt + win;
  let pressed = (ctx.pressed & B.JUMP) !== 0;
  if (pressed) {
    const since = s.tick - s.lastJumpPress;
    s.lastJumpPress = s.tick;
    if (since <= 1) pressed = false; // scroll-wheel spam does not help
    else if (!inWindow(s.usableJump)) s.usableJump = s.tick;
  }
  const auto = ctx.autoBhop && (ctx.buttons & B.JUMP) !== 0;
  const buffered = s.usableJump >= s.landedAt - win && s.usableJump < s.landedAt + 1;
  if (!pressed && !auto && !buffered) { s.usableJump = -Infinity; return; }
  if (!s.onGround || s.onLadder) return;

  let jumpTime = s.tick;
  const landedSpeedSq = s.landedVel.x ** 2 + s.landedVel.y ** 2;
  const perfect = inWindow(s.usableJump) || (auto && s.tick <= s.landedAt + 1);
  if (perfect && (ctx.autoBhop || landedSpeedSq > maxSpeed * maxSpeed)) {
    jumpTime = s.landedAt;
    s.vel.x = s.landedVel.x; s.vel.y = s.landedVel.y;
  } else if (s.tick < s.landedAt + 1) return;
  s.usableJump = -Infinity;

  if (!ctx.autoBhop) {
    const cap = MOVE.bhopMaxSpeedFactor * ctx.maxSpeed, sp = len(s.vel);
    if (sp > cap) { s.vel.x *= cap / sp; s.vel.y *= cap / sp; }
  }
  const standing = s.duck === 0 && !s.ducked;
  const impulse = MOVE.jumpImpulse - (standing ? MOVE.gravity * DT * MOVE.standingJumpGravityLossTicks : 0);
  const recovery = Math.min(1, landingFactor(s) + (jumpTime - s.landedAt + 1) * DT * MOVE.landingJumpRecoveryRate);
  s.vel.z = impulse * recovery;
  s.onGround = false;
  s.walkedSinceJump = false;
  ctx.emit({ type: 'jump', surface: s.groundSurface });
}

// ---------------------------------------------------------------- acceleration

function applyFriction(s: MoveState, friction: number, stop: number): void {
  const speed = len(s.vel);
  if (speed < 0.1) return;
  const drop = Math.max(speed, stop) * friction * DT;
  const k = Math.max(0, speed - drop) / speed;
  s.vel.x *= k; s.vel.y *= k; s.vel.z *= k;
}

function groundAccelerate(s: MoveState, dir: V3, wishSpeed: number, weaponSpeed: number, walking: boolean): void {
  if (wishSpeed <= 0) return;
  const current = dot(s.vel, dir), missing = wishSpeed - current;
  if (missing <= 0) return;
  // Heavier weapons and slower stances reach their own top speed in about the same time.
  let ref = Math.max(MOVE.knifeSpeed, wishSpeed) * Math.min(1, weaponSpeed / MOVE.knifeSpeed);
  ref *= 1 + (MOVE.crouchMultiplier - 1) * s.duck;
  let accel = MOVE.accelerate;
  if (walking) {
    ref *= MOVE.walkMultiplier;
    accel *= clamp(1 - Math.max(0, current - (ref - 5)) / 5, 0, 1);
  }
  const gain = Math.min(missing, accel * DT * ref);
  s.vel.x += dir.x * gain; s.vel.y += dir.y * gain;
}

function airAccelerate(s: MoveState, dir: V3, wishSpeed: number): void {
  if (wishSpeed <= 0) return;
  const missing = Math.min(wishSpeed, MOVE.airMaxWishSpeed) - dot(s.vel, dir);
  if (missing <= 0) return;
  const gain = Math.min(missing, MOVE.airAccelerate * wishSpeed * DT);
  s.vel.x += dir.x * gain; s.vel.y += dir.y * gain;
}

// ---------------------------------------------------------------- moving

/** Slides the hull along whatever it touches, up to four bumps in one tick. */
function slideMove(s: MoveState, ctx: MoveContext, h: number): void {
  let left = DT;
  const planes: V3[] = [];
  const primal = v3(s.vel.x, s.vel.y, s.vel.z);
  let base = v3(s.vel.x, s.vel.y, s.vel.z);
  for (let bump = 0; bump < 4; bump++) {
    if (s.vel.x === 0 && s.vel.y === 0 && s.vel.z === 0) return;
    const to = v3(s.pos.x + s.vel.x * left, s.pos.y + s.vel.y * left, s.pos.z + s.vel.z * left);
    const t = traceHull(ctx, s.pos, to, h);
    if (t.allSolid) { s.vel = v3(); return; }
    if (t.fraction > 0) { s.pos.x = t.end.x; s.pos.y = t.end.y; s.pos.z = t.end.z; planes.length = 0; base = v3(s.vel.x, s.vel.y, s.vel.z); }
    if (!t.hit || t.fraction === 1) return;
    left -= left * t.fraction;
    if (planes.length >= PHYS.maxClipPlanes) { s.vel = v3(); return; }
    planes.push(t.normal);
    let ok = false;
    for (let i = 0; i < planes.length && !ok; i++) {
      const v = clipVelocity(base, planes[i]!);
      ok = true;
      for (let j = 0; j < planes.length; j++) if (j !== i && dot(v, planes[j]!) < 0) { ok = false; break; }
      if (ok) s.vel = v;
    }
    if (!ok) {
      if (planes.length !== 2) { s.vel = v3(); return; }
      const crease = norm(cross(planes[0]!, planes[1]!));
      const d = dot(crease, s.vel);
      s.vel = v3(crease.x * d, crease.y * d, crease.z * d);
    }
    // Never bounce back against the original direction in a tight corner.
    if (dot(s.vel, primal) <= 0) { s.vel = v3(); return; }
  }
}

function clipVelocity(v: V3, n: V3): V3 {
  const back = dot(v, n);
  const o = v3(v.x - n.x * back, v.y - n.y * back, v.z - n.z * back);
  const adj = dot(o, n);
  if (adj < 0) { o.x -= n.x * adj; o.y -= n.y * adj; o.z -= n.z * adj; }
  return o;
}

/** Walks along the ground, climbing anything up to one step high. */
function groundMove(s: MoveState, ctx: MoveContext, h: number): void {
  const to = v3(s.pos.x + s.vel.x * DT, s.pos.y + s.vel.y * DT, s.pos.z);
  const direct = traceHull(ctx, s.pos, to, h);
  if (direct.fraction === 1 && !direct.startSolid) { s.pos.x = direct.end.x; s.pos.y = direct.end.y; s.pos.z = direct.end.z; return; }

  const p0 = v3(s.pos.x, s.pos.y, s.pos.z), v0 = v3(s.vel.x, s.vel.y, s.vel.z);
  slideMove(s, ctx, h);
  const pA = v3(s.pos.x, s.pos.y, s.pos.z), vA = v3(s.vel.x, s.vel.y, s.vel.z);

  s.pos = v3(p0.x, p0.y, p0.z); s.vel = v3(v0.x, v0.y, v0.z);
  const up = traceHull(ctx, s.pos, v3(s.pos.x, s.pos.y, s.pos.z + MOVE.stepSize + PHYS.surfaceEpsilon), h);
  if (!up.startSolid && !up.allSolid) s.pos = v3(up.end.x, up.end.y, up.end.z);
  slideMove(s, ctx, h);
  const down = traceHull(ctx, s.pos, v3(s.pos.x, s.pos.y, s.pos.z - MOVE.stepSize - PHYS.surfaceEpsilon - (s.pos.z - p0.z - MOVE.stepSize)), h);
  const stepOk = !(down.hit && down.normal.z < MOVE.walkableNormalZ) && !down.startSolid;
  if (stepOk) s.pos = v3(down.end.x, down.end.y, down.end.z);
  const dA = (pA.x - p0.x) ** 2 + (pA.y - p0.y) ** 2;
  const dB = (s.pos.x - p0.x) ** 2 + (s.pos.y - p0.y) ** 2;
  if (!stepOk || dA >= dB) { s.pos = pA; s.vel = vA; } else s.vel.z = vA.z;
}

/** Keeps feet glued to stairs and slopes on the way down. */
function stayOnGround(s: MoveState, ctx: MoveContext, h: number): void {
  const up = traceHull(ctx, s.pos, v3(s.pos.x, s.pos.y, s.pos.z + 2), h);
  const t = traceHull(ctx, up.end, v3(s.pos.x, s.pos.y, s.pos.z - MOVE.stepSize), h);
  if (t.fraction > 0 && t.fraction < 1 && !t.startSolid && t.normal.z >= MOVE.walkableNormalZ && Math.abs(s.pos.z - t.end.z) > PHYS.surfaceEpsilon / 2) {
    s.pos.x = t.end.x; s.pos.y = t.end.y; s.pos.z = t.end.z;
  }
}

/** Gets a body out of a wall, and away from one that it exactly touches: along that one it could not move either. */
function unstick(s: MoveState, ctx: MoveContext): void {
  const h = hullHeight(s);
  if (fits(ctx, s.pos, h)) return;
  for (const r of [PHYS.surfaceEpsilon, 0.5, 1, 2, 4, 8, 16]) {
    for (const [x, y, z] of NUDGES) {
      const p = v3(s.pos.x + x * r, s.pos.y + y * r, s.pos.z + z * r);
      if (fits(ctx, p, h, 0)) { s.pos = p; return; }
    }
  }
}
const NUDGES: [number, number, number][] = [];
for (const z of [0, 1, -1]) for (const x of [0, 1, -1]) for (const y of [0, 1, -1]) if (x || y || z) NUDGES.push([x, y, z]);

// ---------------------------------------------------------------- ladders and water

function ladderMove(s: MoveState, ctx: MoveContext): boolean {
  const { fwd, right } = angleVectors(ctx.pitch, ctx.yaw);
  const f = axis(ctx.buttons, B.FWD, B.BACK), r = axis(ctx.buttons, B.RIGHT, B.LEFT);
  let probe: V3;
  if (s.onLadder) probe = v3(-s.ladderN.x, -s.ladderN.y, -s.ladderN.z);
  else {
    if (f === 0 && r === 0) return false;
    probe = norm(v3(fwd.x * f + right.x * r, fwd.y * f + right.y * r, 0));
  }
  const h = hullHeight(s), reach = s.onLadder ? 10 : 2;
  const c = v3(s.pos.x, s.pos.y, s.pos.z + h / 2);
  const t = ctx.world.sweep(c, v3(c.x + probe.x * reach, c.y + probe.y * reach, c.z + probe.z * reach), HALF, HALF, h / 2, C.LADDER);
  let n: V3;
  if (t.hit && !t.startSolid && Math.abs(t.normal.z) < 0.9) n = t.normal;
  else if (t.startSolid && s.onLadder) n = s.ladderN;
  else return false;
  if (!s.onLadder) {
    // Do not grab a ladder while standing on the floor and backing away from it.
    if (s.onGround && (fwd.x * f + right.x * r) * n.x + (fwd.y * f + right.y * r) * n.y > 0) return false;
    s.ladderBlock = 0.2;
  }
  s.onLadder = true;
  s.ladderN = v3(n.x, n.y, n.z);
  const onFloor = s.onGround;
  if ((ctx.pressed & B.JUMP) !== 0 && s.ladderBlock <= 0) {
    s.onLadder = false;
    s.vel = v3(n.x * MOVE.ladderJumpSpeed, n.y * MOVE.ladderJumpSpeed, n.z * MOVE.ladderJumpSpeed);
    s.onGround = false;
    return true;
  }
  const slow = (ctx.buttons & (B.DUCK | B.WALK)) !== 0 ? MOVE.crouchMultiplier : 1;
  const sp = MOVE.ladderSpeed * slow;
  if (f === 0 && r === 0) { s.vel = v3(); return true; }
  const want = v3((fwd.x * f + right.x * r) * sp, (fwd.y * f + right.y * r) * sp, (fwd.z * f + right.z * r) * sp);
  const side = norm(v3(-n.y, n.x, 0));
  const press = dot(n, want);
  const lat = v3(want.x - n.x * press, want.y - n.y * press, want.z - n.z * press);
  const face = cross(n, side);
  const alongFace = dot(face, lat), alongSide = dot(side, lat);
  const a = norm(v3(side.x * alongSide + n.x * press, side.y * alongSide + n.y * press, side.z * alongSide + n.z * press));
  const damp = MOVE.ladderAngle > dot(n, a) ? MOVE.ladderDampen : 1;
  // Pressing into the ladder climbs it, looking along it slides along it.
  s.vel = v3(
    (side.x * alongSide * damp + face.x * alongFace - face.x * press) * MOVE.ladderScale,
    (side.y * alongSide * damp + face.y * alongFace - face.y * press) * MOVE.ladderScale,
    (side.z * alongSide * damp + face.z * alongFace - face.z * press) * MOVE.ladderScale,
  );
  if (onFloor && press > 0) { s.vel.x += n.x * MOVE.ladderSpeed; s.vel.y += n.y * MOVE.ladderSpeed; }
  const before = Math.floor(s.gait * 2);
  s.gait += (Math.abs(s.vel.z) * DT) / 96;
  if (Math.floor(s.gait * 2) !== before) ctx.emit({ type: 'ladderstep' });
  return true;
}

function updateWater(s: MoveState, ctx: Pick<MoveContext, 'world' | 'emit'>): void {
  const was = s.water, h = hullHeight(s);
  const wet = (z: number): boolean => (ctx.world.contentsAt(v3(s.pos.x, s.pos.y, s.pos.z + z)) & C.WATER) !== 0;
  s.water = wet(1) ? (wet(h * 0.5) ? (wet(h - 10) ? 3 : 2) : 1) : 0;
  if (was === 0 && s.water > 0 && s.vel.z < -100) ctx.emit({ type: 'splash', speed: -s.vel.z });
}

function waterMove(s: MoveState, ctx: MoveContext, maxSpeed: number, h: number): void {
  const { fwd, right } = angleVectors(ctx.pitch, ctx.yaw);
  const f = ctx.frozen ? 0 : axis(ctx.buttons, B.FWD, B.BACK), r = ctx.frozen ? 0 : axis(ctx.buttons, B.RIGHT, B.LEFT);
  const w = v3(fwd.x * f + right.x * r, fwd.y * f + right.y * r, fwd.z * f + right.z * r);
  if ((ctx.buttons & B.JUMP) !== 0) w.z += 1; else if (f === 0 && r === 0) w.z -= 0.25;
  const l = len(w), speed = Math.min(1, l) * maxSpeed * 0.8;
  applyFriction(s, MOVE.waterFriction * 3, 0);
  if (l > 0.01) {
    const d = v3(w.x / l, w.y / l, w.z / l), add = speed - dot(s.vel, d);
    if (add > 0) { const g = Math.min(add, MOVE.waterAccelerate * speed * DT); s.vel.x += d.x * g; s.vel.y += d.y * g; s.vel.z += d.z * g; }
  }
  if (s.onGround && s.vel.z <= 0) { groundMove(s, ctx, h); } else slideMove(s, ctx, h);
  // Climbing out: a push up when swimming against a ledge.
  if ((ctx.buttons & B.JUMP) !== 0 && s.water === 2 && f > 0) {
    const ahead = v3(s.pos.x + fwd.x * 6, s.pos.y + fwd.y * 6, s.pos.z);
    if (traceHull(ctx, s.pos, ahead, h).hit) s.vel.z = Math.max(s.vel.z, 260);
  }
}

// ---------------------------------------------------------------- moved from elsewhere

/** What another page says about a body: where it is and how it goes. */
export interface Carriage { pos: V3; vel: V3; duck: number; ground: boolean; ladder: boolean }
/** Puts a body where another page says it is, and adds what follows from that: legs, footsteps, landings (after a fall of `fall` HU/s), water. */
export function placePlayer(s: MoveState, to: Carriage, fall: number, ctx: Pick<MoveContext, 'world' | 'emit'>): void {
  const was = s.onGround || s.onLadder, now = to.ground || to.ladder; s.tick++; s.pos.x = to.pos.x; s.pos.y = to.pos.y; s.pos.z = to.pos.z; s.vel.x = to.vel.x; s.vel.y = to.vel.y; s.vel.z = to.vel.z; s.duck = to.duck; s.ducked = to.duck > 0.5; s.onGround = to.ground; s.onLadder = to.ladder;
  if (to.ground) { const t = ctx.world.ray(v3(s.pos.x, s.pos.y, s.pos.z + 8), v3(s.pos.x, s.pos.y, s.pos.z - 10), MASK.PLAYER); if (t.hit) s.groundSurface = t.surface; }
  updateWater(s, ctx); if (!was && to.ground) { if (fall > MOVE.landSoundSpeed) ctx.emit({ type: 'land', speed: fall, surface: s.groundSurface }); recordLanding(s, s.tick, fall); } else if (was && !now && to.vel.z > 100) ctx.emit({ type: 'jump', surface: s.groundSurface });
  if (s.onLadder) { const before = Math.floor(s.gait * 2); s.gait += (Math.abs(s.vel.z) * DT) / 96; if (Math.floor(s.gait * 2) !== before) ctx.emit({ type: 'ladderstep' }); } else updateFootsteps(s, ctx, false);
}

// ---------------------------------------------------------------- footsteps

/** Distance covered by one full gait cycle (two steps) at a given speed. */
export const strideLength = (speed: number): number => 2 * (20 + 0.26 * speed);

function updateFootsteps(s: MoveState, ctx: Pick<MoveContext, 'emit'>, walking: boolean): void {
  if (!s.onGround || s.onLadder) return;
  const speed = len2D(s.vel);
  if (speed < 12) { s.gait = Math.round(s.gait * 2) / 2; return; }
  const before = Math.floor(s.gait * 2);
  s.gait += (speed * DT) / strideLength(speed);
  const after = Math.floor(s.gait * 2);
  if (after === before) return;
  // Walking and crouching are silent, as the genre expects.
  const loud = !walking && s.duck < 0.5 && speed > MOVE.knifeSpeed * MOVE.walkMultiplier + 6;
  if (loud || s.water > 0) ctx.emit({ type: 'footstep', surface: s.water > 0 ? 6 : s.groundSurface, loud, left: (after & 1) === 0 });
  if (s.gait > 4096) s.gait -= 4096;
}
