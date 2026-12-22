/** An address on the public exchange of PeerJS, where browsers find each other; what they say afterwards goes from one to the other directly. */
import type { DataConnection, Peer, PeerOptions } from 'peerjs';
import { RoomTrouble } from './link.ts';
import type { Pipe, Post } from './meshLink.ts';

/** Seconds to wait for an answer, seconds until this page signs on again, and bytes on their way after which a state is left out. */
const PATIENCE = 15, BACK = 2, FULL = 24000;
/** Another place for the exchange, for checks on one machine: `?exchange=127.0.0.1:9000`. */
const elsewhere = (): PeerOptions => { const at = new URLSearchParams(location.search).get('exchange')?.match(/^(127\.0\.0\.1|localhost):(\d+)$/); return at ? { host: at[1]!, port: +at[2]!, path: '/', secure: false, config: { iceServers: [] } } : {}; };

const pipe = (c: DataConnection): Pipe => {
  const p: Pipe = { to: c.peer, onData: () => {}, onClose: () => {}, send: (x) => { if (c.open && (c.dataChannel?.bufferedAmount ?? 0) < FULL) void c.send(x); }, close: () => c.close({ flush: true }) }; c.on('data', (x) => p.onData(x)); c.on('close', () => p.onClose()); c.on('error', () => c.close()); return p;
};

/** Signs on under `id`, or under any free address. */
export async function peerPost(id: string | null): Promise<Post> {
  const { Peer } = await import('peerjs'), o = elsewhere(), me: Peer = id === null ? new Peer(o) : new Peer(id, o), calls = new Map<string, (e: RoomTrouble) => void>(); let closed = false;
  await new Promise<void>((ok, no) => { const late = setTimeout(() => { no(new RoomTrouble('roomTrouble', 'no answer')); me.destroy(); }, PATIENCE * 1000); me.on('open', () => { clearTimeout(late); ok(); }); me.on('error', (e) => { const to = e.type === 'peer-unavailable' ? [...calls.keys()].find((k) => e.message.includes(k)) : undefined; if (to) { calls.get(to)!(new RoomTrouble('nobody')); return; } clearTimeout(late); no(new RoomTrouble(e.type === 'unavailable-id' ? 'codeTaken' : 'roomTrouble', e.type)); }); });
  // the exchange is only needed for those who come later, so a broken line to it stops nobody
  me.on('disconnected', () => { if (!closed) setTimeout(() => { if (!closed && !me.destroyed && me.disconnected) me.reconnect(); }, BACK * 1000); });
  const post: Post = {
    me: me.id, onPipe: () => {}, close: () => { closed = true; setTimeout(() => me.destroy(), 300); },
    call: (to) => new Promise<Pipe>((ok, no) => { const c = me.connect(to, { reliable: false, serialization: 'json' }), end = (e: RoomTrouble | null): void => { clearTimeout(late); calls.delete(to); if (e) { c?.close(); no(e); } }, late = setTimeout(() => end(new RoomTrouble('roomTrouble', 'no answer')), PATIENCE * 1000); calls.set(to, end); if (!c) { end(new RoomTrouble('roomTrouble')); return; } const p = pipe(c); c.on('open', () => { end(null); ok(p); }); c.on('error', (e) => end(new RoomTrouble('roomTrouble', e.type))); }),
  };
  me.on('connection', (c) => { const p = pipe(c); if (c.open) post.onPipe(p); else c.on('open', () => post.onPipe(p)); }); return post;
}
