/**
 * A room from browser to browser. The one who opens it can be found by its code; whoever comes is told who is there already
 * and calls them too. So everybody talks to everybody directly, and the room lives on when its opener leaves.
 */
import { roomName, RoomTrouble, type Link } from './link.ts';

/** A connection to one other page. */
export interface Pipe { readonly to: string; onData: (x: unknown) => void; onClose: () => void; send(x: unknown): void; close(): void }
/** An address at which other pages can call this one. */
export interface Post { readonly me: string; /** Somebody calls. */ onPipe: (p: Pipe) => void; /** Calls somebody. */ call(to: string): Promise<Pipe>; close(): void }

/** Most pages that are called, milliseconds between calls after a line has broken, and how often. */
const MOST = 12, AGAIN = 1500, TRIES = 20;

class Mesh implements Link {
  readonly me: string; onState: Link['onState'] = () => {}; onLeave: Link['onLeave'] = () => {}; onLine: Link['onLine'] = () => {}; onEnd: Link['onEnd'] = () => {};
  private post: Post; private pipes = new Map<string, Pipe>(); private left = false; private again: number;
  constructor(post: Post, opener: boolean, again: number) { this.post = post; this.me = post.me; this.again = again; post.onPipe = (p) => { if (opener) p.send({ all: [...this.pipes.keys()] }); this.take(p, false); }; }

  /** `mine`: this page has called, so it calls again if the line breaks. */
  take(p: Pipe, mine: boolean): void {
    this.pipes.get(p.to)?.close(); this.pipes.set(p.to, p); let bye = false; p.onData = (x) => { const m = (x && typeof x === 'object' ? x : {}) as { s?: unknown; all?: unknown; bye?: unknown }; if (m.bye) bye = true; else if (m.s !== undefined) this.onState(p.to, m.s); else if (mine && Array.isArray(m.all)) this.meet(m.all); };
    p.onClose = () => { if (this.pipes.get(p.to) !== p) return; this.pipes.delete(p.to); this.onLeave(p.to); if (mine && !bye) this.recall(p.to, TRIES); };
  }
  /** Calls those of whom the opener has told. */
  private meet(all: unknown[]): void { for (const to of all.slice(0, MOST)) if (typeof to === 'string' && /^[\w-]{1,64}$/.test(to) && to !== this.me && !this.pipes.has(to)) this.recall(to, 2, 0); }
  private recall(to: string, tries: number, wait = this.again): void { setTimeout(() => { if (this.left || this.pipes.has(to)) return; this.post.call(to).then((p) => { if (this.left) p.close(); else this.take(p, true); }, () => { if (tries > 1) this.recall(to, tries - 1); }); }, wait); }
  send(state: Record<string, unknown>): void { for (const p of this.pipes.values()) p.send({ s: state }); }
  leave(): void { this.left = true; for (const p of this.pipes.values()) p.send({ bye: 1 }); const all = [...this.pipes.values()]; this.pipes.clear(); for (const p of all) p.close(); this.post.close(); }
}

/** Opens the room with this code (`mine`), or comes into it. `open` gives an address: the one asked for, or any. */
export async function meshLink(open: (id: string | null) => Promise<Post>, code: string, mine: boolean, again = AGAIN): Promise<Link> {
  const post = await open(mine ? roomName(code) : null), m = new Mesh(post, mine, again); if (mine) return m; try { m.take(await post.call(roomName(code)), true); return m; } catch (e) { post.close(); throw e instanceof RoomTrouble ? e : new RoomTrouble('roomTrouble', e); }
}
