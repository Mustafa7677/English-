/** Plays the mode with the bomb without a screen, for the checks. */
import { BOMB, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import { Match, type Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { newMoveState } from '../Player/moveState.ts';
import { navOf } from './helpers.ts';

/** The bots stand still, and the player is an attacker unless `side` says otherwise. */
export class Pilot {
  readonly m: Match; log: GameEvent[] = []; yaw = 90; pitch = 0; private prev = 0;
  constructor(rules: Partial<Rules> = {}, seed = 3, town = 'sarai', side = 1) { this.m = new Match(loadMap(town), kitOf('qasqyr', 'tulki'), { mode: 'bomb', bots: 5, level: 1, goal: 6, ...rules }, seed, navOf(town), '', side); this.m.asleep = true; this.m.emit = (e) => this.log.push(e); }
  get s(): NonNullable<Match['siege']> { return this.m.siege!; }
  side(t: number): Fighter[] { return this.m.all.filter((f) => f.team === t); }
  tick(buttons = 0, n = 1): this { for (let i = 0; i < n; i++) { this.m.tick({ buttons, pressed: buttons & ~this.prev, yaw: this.yaw, pitch: this.pitch, select: null }); this.prev = buttons; } return this; }
  wait(sec: number, buttons = 0): this { return this.tick(buttons, Math.ceil(sec / DT)); }
  put(f: Fighter, p: V3): this { Object.assign(f.player, newMoveState(v3(p.x, p.y, p.z + 0.05))); return this; }
  /** Everybody may move. */
  go(): this { return this.wait(BOMB.ready + 0.1); }
  fell(...who: Fighter[]): this { for (const f of who) this.m.hurt(f, 500, null, 'chest', null, v3(1, 0, 0)); return this; }
  /** A free place in the middle of a site. */
  at(id: 'A' | 'B' = 'A'): V3 { const s = this.m.map.sites.find((x) => x.id === id)!, n = navOf(this.m.map.meta.id), c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0); return n.areas.filter((a) => a.x1 - a.x0 > 60 && a.y1 - a.y0 > 60).map((a) => n.center(a)).filter((p) => p.x > s.x0 + 20 && p.x < s.x1 - 20 && p.y > s.y0 + 20 && p.y < s.y1 - 20 && Math.abs(p.z - s.z0) < 20).sort((a, b) => dist(a, c) - dist(b, c))[0]!; }
  /** The player plants the bomb. */
  planted(id: 'A' | 'B' = 'A'): this { this.go(); return this.put(this.m.me, this.at(id)).wait(0.2).wait(BOMB.plant + 0.1, B.USE).tick(); }
  bomb(what: Extract<GameEvent, { type: 'bomb' }>['what']): Extract<GameEvent, { type: 'bomb' }>[] { return this.log.filter((e): e is Extract<GameEvent, { type: 'bomb' }> => e.type === 'bomb' && e.what === what); }
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e) => e.type === t) as never; }
}
