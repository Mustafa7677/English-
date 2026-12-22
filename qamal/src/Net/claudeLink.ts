/** A room of the page that surrounds the game on claude.ai: whoever may open that page can meet here. Every page shows its state as its presence. */
import { roomName, RoomTrouble, type Link } from './link.ts';

interface Person { readonly peer: string; readonly sameTab: boolean; readonly presence: Readonly<Record<string, unknown>> }
interface Change { readonly peers: readonly Person[]; readonly joined: readonly Person[]; readonly left: readonly Person[]; readonly updated: readonly Person[] }
interface Room { presence(patch: Record<string, unknown>): Promise<void>; onPeers(f: (c: Change) => void, bad?: (e: { code: string }) => void): () => void; onConnection(f: (on: boolean) => void): () => void; leave(): Promise<void> }
/** What is used here of the rooms that the platform offers. */
export interface Space { join(name: string): Promise<Room> }

/** After these the platform lets this page into no room any more. */
const FOREVER = ['not_granted', 'not_permitted', 'revoked', 'capability_disabled', 'capability_removed', 'transform_error'];
const codeOf = (e: unknown): string => String((e as { code?: unknown } | null)?.code ?? '');
/** Seconds to wait for the first answer. */
const PATIENCE = 12;

class ClaudeLink implements Link {
  me = ''; onLeave: Link['onLeave'] = () => {}; onLine: Link['onLine'] = () => {}; onEnd: Link['onEnd'] = () => {};
  private space: Space; private name: string; private again: number; private room: Room | null = null; private off: (() => void)[] = []; private left = false; private tell: Link['onState'] | null = null; /** What the others had said before anybody listened here. */ private early = new Map<string, unknown>();
  constructor(space: Space, name: string, again: number) { this.space = space; this.name = name; this.again = again; }

  get onState(): Link['onState'] { return this.tell ?? (() => {}); }
  set onState(f: Link['onState']) { this.tell = f; const l = [...this.early]; this.early.clear(); for (const [who, state] of l) f(who, state); }
  private pass(who: string, state: unknown): void { if (this.tell) this.tell(who, state); else this.early.set(who, state); }

  /** Comes in, and waits until the platform has said how this page is called. */
  async enter(): Promise<void> {
    const r = await this.space.join(this.name); if (this.left) { void r.leave(); return; } this.room = r;
    await new Promise<void>((ok, no) => { const late = setTimeout(() => no(new Error('no answer')), PATIENCE * 1000); this.off = [r.onPeers((c) => { this.hear(c); if (this.me) { clearTimeout(late); ok(); } }, (e) => { clearTimeout(late); no(e); this.ended(e.code); }), r.onConnection((on) => this.onLine(on))]; });
  }
  private hear(c: Change): void {
    for (const p of [...c.joined, ...c.updated]) if (p.sameTab) this.me = p.peer; else if (p.presence.s !== undefined) this.pass(p.peer, p.presence.s); for (const p of c.left) if (!p.sameTab) { this.early.delete(p.peer); this.onLeave(p.peer); }
  }
  /** The platform has closed the room for this page; often one can come back. */
  private ended(code: string): void {
    if (this.left) return; this.quit(); this.onLine(false); if (FOREVER.includes(code)) { this.left = true; this.onEnd(); return; } setTimeout(() => { if (!this.left) this.enter().catch((e: unknown) => this.ended(codeOf(e))); }, this.again);
  }
  private quit(): Room | null { for (const f of this.off) f(); this.off = []; const r = this.room; this.room = null; return r; }
  send(state: Record<string, unknown>): void { this.room?.presence({ s: state }).catch(() => {}); }
  leave(): void { this.left = true; this.quit()?.leave().catch(() => {}); }
}

/** Comes into the room with this code, opening it if nobody is there. `again`: milliseconds until the next try after the platform has closed the room. */
export async function claudeLink(space: Space, code: string, again = 1500): Promise<Link> {
  const l = new ClaudeLink(space, roomName(code), again); try { await l.enter(); return l; } catch (e) { l.leave(); throw new RoomTrouble(FOREVER.includes(codeOf(e)) ? 'roomsOff' : 'roomTrouble', e); }
}
