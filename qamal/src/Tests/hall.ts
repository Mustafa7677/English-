/** Rooms without a network, for the checks: pages in one process that talk over a slow and unreliable wire. */
import { DT } from '../Config/index.ts';
import { Rng } from '../Engine/random.ts';
import { Arena } from '../Game/arena.ts';
import type { Fighter } from '../Game/fighter.ts';
import { kitOf } from '../Game/kit.ts';
import type { Rules } from '../Game/match.ts';
import type { GameEvent } from '../Game/session.ts';
import { loadMap } from '../Maps/registry.ts';
import type { MapData } from '../Maps/types.ts';
import type { Link } from '../Net/link.ts';
import { Online } from '../Net/online.ts';
import { v3, vecToAngles, type V3 } from '../Physics/vec.ts';
import { eyePos, newMoveState } from '../Player/moveState.ts';
import { navOf } from './helpers.ts';

/** What one page says reaches the others `lag` seconds later, sometimes up to `jitter` later still, and a share `lost` of it never. */
export class Hall {
  now = 50; lag = 0.05; jitter = 0.03; lost = 0; most = 0; private r = new Rng(9); private air: { at: number; to: Wire; from: string; text: string }[] = []; readonly wires = new Map<string, Wire>();
  link(me: string): Wire { const w = new Wire(this, me); this.wires.set(me, w); return w; }
  say(from: string, state: unknown): void { const text = JSON.stringify(state); this.most = Math.max(this.most, new TextEncoder().encode(text).length); for (const w of this.wires.values()) if (w.me !== from && !this.r.chance(this.lost)) this.air.push({ at: this.now + this.lag + this.r.range(0, this.jitter), to: w, from, text }); }
  run(): void { const due = this.air.filter((m) => m.at <= this.now).sort((a, b) => a.at - b.at); if (!due.length) return; this.air = this.air.filter((m) => m.at > this.now); for (const m of due) if (this.wires.get(m.to.me) === m.to) m.to.onState(m.from, JSON.parse(m.text)); }
}
export class Wire implements Link {
  readonly me: string; private hall: Hall; /** Nothing goes out. */ mute = false; onState: Link['onState'] = () => {}; onLeave: Link['onLeave'] = () => {}; onLine: Link['onLine'] = () => {}; onEnd: Link['onEnd'] = () => {};
  constructor(hall: Hall, me: string) { this.hall = hall; this.me = me; }
  send(s: Record<string, unknown>): void { if (!this.mute) this.hall.say(this.me, s); }
  leave(): void { if (!this.hall.wires.delete(this.me)) return; for (const w of this.hall.wires.values()) w.onLeave(this.me); }
}

/** One page with its own town and its own player. Its bots stand still unless they are woken. */
export class Page {
  readonly m: Online; readonly wire: Wire; log: GameEvent[] = []; yaw = 90; pitch = 0; keys = 0; /** Nobody looks at this page, so its time stands still. */ hidden = false; private prev = 0;
  constructor(hall: Hall, label: string, name: string, rules: Partial<Rules> | null, primary = 'qasqyr', town = 'sarai', /** The page as it was in another town. */ before?: Page) {
    const map = loadMap(town), own: MapData = { ...map, brushes: map.brushes.map((b) => ({ ...b, enabled: true })) }; this.wire = before?.wire ?? hall.link(label);
    this.m = new Online(new Arena(own), kitOf(primary, 'tulki'), { link: this.wire, rules: rules && { mode: 'free', bots: 0, level: 1, goal: 25, ...rules }, before: before?.m, name, seed: label.charCodeAt(0) * 77 + 5, nav: navOf(town), now: () => hall.now }); this.m.asleep = true; this.m.emit = (e) => this.log.push(e);
  }
  tick(): void { if (this.hidden) return; this.m.tick({ buttons: this.keys, pressed: this.keys & ~this.prev, yaw: this.yaw, pitch: this.pitch, select: null }); this.prev = this.keys; }
  /** Puts the player of this page somewhere. */
  put(x: number, y: number, z: number, yaw = 90): this { Object.assign(this.m.me.player, newMoveState(v3(x, y, z))); this.yaw = yaw; this.pitch = 0; this.m.me.safe = 0; return this; }
  look(p: V3): this { const e = eyePos(this.m.player), a = vecToAngles(v3(p.x - e.x, p.y - e.y, p.z - e.z)); this.yaw = a.yaw; this.pitch = a.pitch; return this; }
  at(f: Fighter, up = 50): this { const p = f.player.pos; return this.look(v3(p.x, p.y, p.z + up)); }
  /** Somebody by name, as this page sees them. */
  who(name: string): Fighter { const f = this.m.all.find((x) => x.name === name); if (!f) throw new Error(`${name} is not here`); return f; }
  of<T extends GameEvent['type']>(t: T): Extract<GameEvent, { type: T }>[] { return this.log.filter((e) => e.type === t) as never; }
  /** What somebody else has done. */
  done<T extends GameEvent['type']>(who: Fighter, t: T): Extract<GameEvent, { type: T }>[] { return this.of('person').filter((e) => e.who === who && e.e.type === t).map((e) => e.e) as never; }
}
export class Room {
  readonly hall = new Hall(); readonly pages: Page[] = [];
  add(label: string, name: string, rules: Partial<Rules> | null = null, primary?: string, town?: string): Page { const p = new Page(this.hall, label, name, rules, primary, town); this.pages.push(p); return p; }
  /** The same page after it has gone to another town; it does not let go of the line. */
  move(p: Page, town: string, rules: Partial<Rules> | null = null): Page { p.m.release(); const q = new Page(this.hall, p.wire.me, p.m.me.name, rules, 'qasqyr', town, p); this.pages.splice(this.pages.indexOf(p), 1, q); return q; }
  tick(n = 1, each: () => void = () => {}): this { for (let i = 0; i < n; i++) { this.hall.now += DT; this.hall.run(); for (const p of this.pages) p.tick(); each(); } return this; }
  wait(sec: number, each?: () => void): this { return this.tick(Math.ceil(sec / DT), each); }
  /** Lets a page go. */
  drop(p: Page): void { this.pages.splice(this.pages.indexOf(p), 1); p.m.leave(); }
}
