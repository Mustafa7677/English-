import { expect } from 'vitest';
import { BOMB, DT } from '../Config/index.ts';
import type { Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import { Match } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { lookOf, type Siege } from '../Game/siege.ts';
import { B } from '../Input/buttons.ts';
import { loadMap } from '../Maps/registry.ts';
import { dist, v3, type V3 } from '../Physics/vec.ts';
import { newMoveState } from '../Player/moveState.ts';
import { insert } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { navOf } from './helpers.ts';

const REST = { buttons: 0, pressed: 0, yaw: 90, pitch: 0, select: null };
/** A match of bots in which the player only counts as somebody who has fallen: so many attackers and so many defenders. */
export class Field {
  readonly m: Match; log: GameEvent[] = []; /** The player takes part. */ here = false; keys = 0; yaw = 0; private prev = 0;
  constructor(town: string, att: number, def: number, seed = 5, level = 1) {
    this.m = new Match(loadMap(town), kitOf('qasqyr', 'tulki'), { mode: 'bomb', bots: att + def, level, goal: 99 }, seed, navOf(town)); const { m } = this; m.siege!.balance = () => {}; /* uneven on purpose */ m.me.team = def && !att ? 1 : 2; m.me.look = lookOf(m.me.team); m.people.forEach((f, i) => { f.team = i < att ? 1 : 2; f.look = lookOf(f.team); }); m.restart(); m.emit = (e) => this.log.push(e);
  }
  get s(): Siege { return this.m.siege!; }
  tick(): void { if (!this.here) this.m.me.dead = 1e9; this.m.tick({ ...REST, buttons: this.keys, pressed: this.keys & ~this.prev, yaw: this.yaw }); this.prev = this.keys; }
  /** Runs until something is true; seconds that it has taken, or Infinity. */
  until(f: () => boolean, most: number, each: () => void = () => {}): number { for (let t = 0; t < most; t += DT) { if (f()) return t; this.tick(); each(); } return f() ? most : Infinity; }
  put(f: Fighter, p: V3): this { Object.assign(f.player, newMoveState(v3(p.x, p.y, p.z + 0.05))); return this; }
  bomb(what: string): Extract<GameEvent, { type: 'bomb' }>[] { return this.log.filter((e): e is Extract<GameEvent, { type: 'bomb' }> => e.type === 'bomb' && e.what === what); }
  /** A free place on a site. */
  at(id: 'A' | 'B'): V3 { const { m } = this, s = m.map.sites.find((x) => x.id === id)!, n = m.nav!, c = v3((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, s.z0); return n.areas.filter((a) => a.x1 - a.x0 > 50 && a.y1 - a.y0 > 50).map((a) => n.center(a)).filter((p) => m.siege!.siteAt(p) === id).sort((a, b) => dist(a, c) - dist(b, c))[0]!; }
  /** The player plants the bomb and falls. */
  plant(id: 'A' | 'B'): this { this.here = true; this.m.asleep = true; this.until(() => this.s.stage === 'hunt', BOMB.ready + 1); const { m } = this; m.me.team = 1; this.s.bomb.by = m.me; this.put(m.me, this.at(id)); for (let i = 0; i < 20; i++) this.tick(); this.keys = B.USE; expect(this.until(() => this.s.stage === 'ticking', 6)).toBeLessThan(6); this.keys = 0; this.here = this.m.asleep = false; return this; }
  /** The player takes part from the beginning of a round on, on this side, and stands somewhere. */
  join(team: 1 | 2, p?: V3): this { this.here = true; const { m } = this; m.me.team = team; m.me.look = lookOf(team); m.restart(); this.until(() => this.s.stage === 'hunt', BOMB.ready + 2); expect(this.s.lonely).toBe(false); if (p) this.put(m.me, p); return this; }
  /** Somebody gets something without paying for it. */
  give(f: Fighter, ...ids: string[]): this { for (const id of ids) { const w = weapon(id); insert(f.arms, { w, mag: w.grenade ? 1 : w.mag, reserve: w.reserve }, w.slot === 1); } return this; }
  /** The bots of a side that stand. */
  side(team: number): Fighter[] { return this.m.people.filter((f) => f.team === team && f.dead <= 0); }
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e): e is Extract<GameEvent, { type: T }> => e.type === t); }
}
