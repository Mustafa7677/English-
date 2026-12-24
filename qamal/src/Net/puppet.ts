/** Somebody whom another page moves: stands where that page says, a moment later, and works the weapon again as it is told. */
import { DT } from '../Config/index.ts';
import { equip } from '../Game/arena.ts';
import { stanceOf, type Fighter, type StepContext } from '../Game/fighter.ts';
import { B } from '../Input/buttons.ts';
import { angleDelta, lerp, lerp3, wrap180 } from '../Physics/vec.ts';
import { placePlayer } from '../Player/movement.ts';
import { inHand, newArms, stepArms, type ArmsState } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import type { Person } from './wire.ts';

/** So many shots at once are not made up for. */
const BEHIND = 4;

export class Puppet {
  readonly f: Fighter; /** Label of the page that moves this person. */ by: string; /** A bot, not a person. */ readonly bot: boolean;
  /** Shots and swings that have been shown. */ uses: number | null = null; /** The life that has ended here already, although the other page may not have said so yet. */ over = -1; private load: Person['reload'] = 'no'; private drop = 0;
  constructor(f: Fighter, by: string, bot: boolean) { this.f = f; this.by = by; this.bot = bot; }

  /** Shows the moment that is a share `k` of the way from state `a` to state `b`, or `ahead` seconds after `a`. True when a new life begins. */
  step(a: Person, b: Person, k: number, ahead: number, x: StepContext): boolean {
    const f = this.f, now = k < 1 ? a : b; f.blind = Math.max(0, f.blind - DT); if (now.down || now.life === this.over) { if (f.dead <= 0) { f.dead = Infinity; f.life = now.life; } this.uses = null; return false; }
    const fresh = f.dead > 0 || f.life !== now.life || this.uses === null, one = !fresh && a !== b && a.life === b.life && !b.down; f.dead = 0; f.hp = now.hp; f.safe = now.safe ? 1 : 0; if (fresh) { this.uses = now.uses; this.load = 'no'; this.drop = 0; f.life = now.life; f.blind = 0; f.arms = newArms([weapon(now.weapon)]); f.player.onGround = now.ground; f.player.gait = 0; }
    const vel = one ? lerp3(a.vel, b.vel, k) : { ...now.vel }, pos = one ? lerp3(a.pos, b.pos, k) : { x: now.pos.x + vel.x * ahead, y: now.pos.y + vel.y * ahead, z: now.pos.z + (now.ground ? 0 : vel.z * ahead) }; f.yaw = one ? wrap180(a.yaw + angleDelta(a.yaw, b.yaw) * k) : now.yaw; f.pitch = one ? lerp(a.pitch, b.pitch, k) : now.pitch;
    this.drop = Math.max(this.drop, -now.vel.z); placePlayer(f.player, { pos, vel, duck: one ? lerp(a.duck, b.duck, k) : now.duck, ground: now.ground, ladder: now.ladder }, this.drop, x); if (now.ground || now.ladder) this.drop = 0; this.hands(now, one ? a.uses + Math.floor((b.uses - a.uses) * k + 1e-6) : now.uses, x); return fresh;
  }
  /** Pulls the trigger as often as the other page has done, and loads when it loads. A grenade that leaves this hand is only seen to do so: the one that flies comes from the other page. */
  private hands(now: Person, want: number, x: StepContext): void {
    const f = this.f, s = f.arms; let keys = 0; if (inHand(s).w.id !== now.weapon) { equip(s, now.weapon); this.load = 'no'; } const g = inHand(s); if (want - this.uses! > BEHIND || want < this.uses!) this.uses = want;
    if (g.w.grenade) { if (s.phase === 'throw' && s.loaded && s.t + DT * 1.5 >= s.dur) return; g.mag = 2; if (want > this.uses! && s.phase !== 'none' && s.phase !== 'throw') { ready(s); s.phase = 'held'; s.dur = Infinity; s.power = now.stab ? 0 : 1; } else if (now.reload !== 'no' && s.phase !== 'throw') keys = B.FIRE; } // it stays in the last moment of a throw until something else is in that hand
    else if (want > this.uses! && s.phase !== 'none') { ready(s); g.mag = Math.max(g.mag, 2); keys = g.w.melee && now.stab ? B.ALT : B.FIRE; } else if (now.reload !== 'no' && this.load === 'no') { g.mag = now.reload === 'full' ? 0 : Math.max(1, g.w.mag - 9); s.wantReload = true; }
    if (now.reload === 'no' && this.load !== 'no' && !g.w.grenade) g.mag = g.w.mag; this.load = now.reload;
    stepArms(s, { buttons: keys, pressed: keys, select: null, yaw: f.yaw, pitch: f.pitch, stance: stanceOf(f), rng: x.rng, infinite: true, emit: (e) => { if (e.type === 'fire' || e.type === 'swing' || e.type === 'throw') this.uses!++; x.emit(e); } });
    // the other page says how far they look through the scope; while the bolt is worked nobody does
    const { w } = inHand(s), level = s.cycle > 0 ? 0 : Math.min(now.zoom, w.zoom.length); s.zoomBack = 0; if (level !== s.zoom) { s.zoom = level; x.emit({ type: 'zoom', w, level }); }
  }
}
/** Whatever the hands were doing is over. */
function ready(s: ArmsState): void { if (s.phase !== 'ready') { s.phase = 'ready'; s.t = s.dur = 0; s.wantReload = false; } s.wait = s.cycleIn = s.cycle = 0; }
