import { describe, expect, it } from 'vitest';
import { claudeLink, type Space } from '../Net/claudeLink.ts';
import { isCode, newCode, RoomTrouble } from '../Net/link.ts';
import { meshLink, type Pipe, type Post } from '../Net/meshLink.ts';

const soon = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
const failing = (code: string): (() => Promise<never>) => () => Promise.reject(Object.assign(new Error('x'), { code }));

describe('the code of a room', () => {
  it('is five digits that nobody can take for a smaller number', () => { for (let i = 0; i < 300; i++) expect(newCode()).toMatch(/^[1-9]\d{4}$/); expect(new Set(Array.from({ length: 50 }, newCode)).size).toBeGreaterThan(45); for (const s of ['48213', '10000']) expect(isCode(s)).toBe(true); for (const s of ['', '1234', '123456', '12a45', ' 1234', '１２３４５']) expect(isCode(s)).toBe(false); });
});

// ---------------------------------------------------------------- the room of the page around the game
type Who = { peer: string; sameTab: boolean; presence: Readonly<Record<string, unknown>> };
/** The rooms of the platform as its contract describes them, without a platform. */
class Fake {
  rooms = new Map<string, Seat[]>(); n = 0; joins = 0; join: (label: string, name: string) => Promise<Seat> = async (label, name) => { this.joins++; await soon(); const s = new Seat(this, name, label), l = this.rooms.get(name) ?? []; this.rooms.set(name, [...l, s]); this.stir(name); return s; };
  space(): Space { const label = `p${String.fromCharCode(97 + this.n++)}`; return { join: (name: string) => this.join(label, name) } as unknown as Space; }
  stir(name: string): void { for (const s of this.rooms.get(name) ?? []) s.told = false; setTimeout(() => { for (const s of this.rooms.get(name) ?? []) s.tell(); }, 1); }
}
class Seat {
  readonly name: string; readonly label: string; private hall: Fake; presenceNow: Record<string, unknown> = {}; told = true; private was: Who[] = []; private heard = new Set<(c: unknown) => void>(); private broken = new Set<(e: { code: string }) => void>(); private lines = new Set<(on: boolean) => void>(); up = true; frozen = new Map<string, Who>();
  constructor(hall: Fake, name: string, label: string) { this.hall = hall; this.name = name; this.label = label; }
  peers(): Who[] { return (this.hall.rooms.get(this.name) ?? []).map((s) => { const old = this.frozen.get(s.label); if (old && old.presence === s.presenceNow) return old; const w = { peer: s.label, sameTab: s === this, presence: s.presenceNow }; this.frozen.set(s.label, w); return w; }); }
  tell(): void { const now = this.peers(), change = { peers: now, joined: now.filter((p) => !this.was.some((q) => q.peer === p.peer)), left: this.was.filter((p) => !now.some((q) => q.peer === p.peer)), updated: now.filter((p) => this.was.some((q) => q.peer === p.peer && q !== p)) }; this.was = now; for (const f of this.heard) f(change); }
  presence(patch: Record<string, unknown>): Promise<void> { this.presenceNow = { ...this.presenceNow, ...patch }; this.hall.stir(this.name); return Promise.resolve(); }
  onPeers(f: (c: unknown) => void, bad?: (e: { code: string }) => void): () => void { this.heard.add(f); if (bad) this.broken.add(bad); setTimeout(() => this.tell(), 0); return () => { this.heard.delete(f); }; }
  connected(): boolean { return this.up; }
  onConnection(f: (on: boolean) => void): () => void { this.lines.add(f); setTimeout(() => f(this.up), 0); return () => { this.lines.delete(f); }; }
  line(on: boolean): void { this.up = on; for (const f of this.lines) f(on); }
  end(code: string): void { this.hall.rooms.set(this.name, (this.hall.rooms.get(this.name) ?? []).filter((s) => s !== this)); for (const f of this.broken) f({ code }); this.hall.stir(this.name); }
  leave(): Promise<void> { this.hall.rooms.set(this.name, (this.hall.rooms.get(this.name) ?? []).filter((s) => s !== this)); this.hall.stir(this.name); return Promise.resolve(); }
}

describe('a room of the page around the game', () => {
  it('carries the states of the others, and nobody hears themselves', async () => {
    const h = new Fake(), a = await claudeLink(h.space(), '48213'), b = await claudeLink(h.space(), '48213'), other = await claudeLink(h.space(), '99999'), heard: [string, unknown][] = [], own: unknown[] = [], far: unknown[] = []; b.onState = (f, s) => heard.push([f, s]); a.onState = (_, s) => own.push(s); other.onState = (_, s) => far.push(s); expect([a.me, b.me]).toEqual(['pa', 'pb']);
    a.send({ v: 1, t: 1 }); await soon(8); a.send({ v: 1, t: 2 }); await soon(8); await soon(8); expect(heard).toEqual([['pa', { v: 1, t: 1 }], ['pa', { v: 1, t: 2 }]]); expect(own).toEqual([]); expect(far).toEqual([]);
  });
  it('tells whoever comes late what the others have said last, although they are silent now', async () => { const h = new Fake(), a = await claudeLink(h.space(), '48213'); a.send({ v: 1, t: 5 }); await soon(8); const b = await claudeLink(h.space(), '48213'), heard: [string, unknown][] = []; await soon(8); b.onState = (f, s) => heard.push([f, s]); expect(heard).toEqual([['pa', { v: 1, t: 5 }]]); a.send({ v: 1, t: 6 }); await soon(8); expect(heard).toHaveLength(2); });
  it('tells when somebody leaves, and says nothing more once it is left', async () => { const h = new Fake(), a = await claudeLink(h.space(), '48213'), b = await claudeLink(h.space(), '48213'), gone: string[] = [], heard: unknown[] = []; a.onLeave = (w) => gone.push(w); b.onState = (_, s) => heard.push(s); await soon(8); b.leave(); await soon(8); expect(gone).toEqual(['pb']); a.send({ v: 1 }); await soon(8); expect(heard).toEqual([]); });
  it('says whether the line is good', async () => { const h = new Fake(), a = await claudeLink(h.space(), '48213'), line: boolean[] = []; a.onLine = (on) => line.push(on); await soon(5); const s = h.rooms.get('qamal-48213')![0]!; s.line(false); s.line(true); expect(line.slice(-2)).toEqual([false, true]); });
  it('comes back by itself when the platform has closed the room, but not when it may not', async () => {
    const h = new Fake(), a = await claudeLink(h.space(), '48213', 5), line: boolean[] = [], ends: number[] = []; a.onLine = (on) => line.push(on); a.onEnd = () => ends.push(1); await soon(5); h.rooms.get('qamal-48213')![0]!.end('upstream_error'); expect(line.at(-1)).toBe(false); await soon(40); expect(h.joins).toBe(2); expect(line.at(-1)).toBe(true); const b = await claudeLink(h.space(), '48213'), heard: unknown[] = []; b.onState = (_, s) => heard.push(s); a.send({ v: 1, t: 9 }); await soon(8); expect(heard).toEqual([{ v: 1, t: 9 }]);
    h.rooms.get('qamal-48213')![0]!.end('revoked'); await soon(40); expect(h.joins).toBe(3); expect(ends).toEqual([1]); expect(line.at(-1)).toBe(false);
  });
  it('explains why one cannot come in', async () => { const h = new Fake(); for (const [code, key] of [['not_granted', 'roomsOff'], ['not_permitted', 'roomsOff'], ['upstream_error', 'roomTrouble'], ['whatever', 'roomTrouble']] as const) { h.join = failing(code); await expect(claudeLink(h.space(), '48213')).rejects.toMatchObject({ key }); await expect(claudeLink(h.space(), '48213')).rejects.toBeInstanceOf(RoomTrouble); } });
});

// ---------------------------------------------------------------- from browser to browser
/** A place where browsers find each other, and the pipes between them. */
class Exchange {
  posts = new Map<string, FakePost>(); n = 0;
  readonly open = async (id: string | null): Promise<Post> => { await soon(); const me = id ?? `x${this.n++}`; if (this.posts.has(me)) throw new RoomTrouble('codeTaken'); const p = new FakePost(this, me); this.posts.set(me, p); return p; };
}
class FakePost implements Post {
  readonly me: string; private x: Exchange; onPipe: (p: Pipe) => void = () => {}; pipes: FakePipe[] = []; onTrouble: () => void = () => {};
  constructor(x: Exchange, me: string) { this.x = x; this.me = me; }
  async call(to: string): Promise<Pipe> { await soon(); const o = this.x.posts.get(to); if (!o) throw new RoomTrouble('nobody'); const a = new FakePipe(to), b = new FakePipe(this.me); a.end = b; b.end = a; this.pipes.push(a); o.pipes.push(b); o.onPipe(b); return a; }
  close(): void { this.x.posts.delete(this.me); for (const p of this.pipes) p.close(); }
}
class FakePipe implements Pipe { readonly to: string; end: FakePipe | null = null; private open = true; onData: (x: unknown) => void = () => {}; onClose: () => void = () => {}; constructor(to: string) { this.to = to; } send(x: unknown): void { if (!this.open) return; const t = JSON.stringify(x), e = this.end!; setTimeout(() => { if (e.open) e.onData(JSON.parse(t)); }, 1); } close(): void { if (!this.open) return; this.open = false; const e = this.end!; if (e.open) { e.open = false; setTimeout(() => e.onClose(), 1); } } }

describe('a room from browser to browser', () => {
  it('joins everybody with everybody, whoever came first', async () => {
    const x = new Exchange(), a = await meshLink(x.open, '48213', true), b = await meshLink(x.open, '48213', false), c = await meshLink(x.open, '48213', false), got: string[] = []; for (const [l, n] of [[a, 'a'], [b, 'b'], [c, 'c']] as const) l.onState = (from, s) => got.push(`${n}<${from}:${(s as { t: number }).t}`); await soon(12); a.send({ t: 1 }); b.send({ t: 2 }); c.send({ t: 3 }); await soon(8);
    expect(got.sort()).toEqual([`a<${b.me}:2`, `a<${c.me}:3`, `b<${a.me}:1`, `b<${c.me}:3`, `c<${a.me}:1`, `c<${b.me}:2`].sort()); const gone: string[] = []; b.onLeave = (w) => gone.push(w); a.leave(); await soon(8); expect(gone).toEqual([a.me]); got.length = 0; c.send({ t: 4 }); await soon(8); expect(got).toEqual([`b<${c.me}:4`]);
  });
  it('tells that a code is taken or that nobody has opened the room, so that one can try again', async () => { const x = new Exchange(); await expect(meshLink(x.open, '48213', false)).rejects.toMatchObject({ key: 'nobody' }); const a = await meshLink(x.open, '48213', true); await expect(meshLink(x.open, '48213', true)).rejects.toMatchObject({ key: 'codeTaken' }); expect(x.posts.size, 'nothing is left behind').toBe(1); a.leave(); expect(x.posts.size).toBe(0); });
  it('calls again when a line has broken, but not after a farewell', async () => {
    const x = new Exchange(), a = await meshLink(x.open, '48213', true, 5), b = await meshLink(x.open, '48213', false, 5), gone: string[] = [], got: unknown[] = []; a.onLeave = (w) => gone.push(w); a.onState = (_, s) => got.push(s); await soon(8); const p = x.posts.get(b.me)!; p.pipes[0]!.close(); p.pipes[0]!.onClose(); await soon(30); expect(gone).toEqual([b.me]); b.send({ t: 7 }); await soon(8); expect(got).toEqual([{ t: 7 }]); expect(p.pipes).toHaveLength(2); b.leave(); await soon(30); expect(gone).toEqual([b.me, b.me]); expect(p.pipes).toHaveLength(2);
    const c = await meshLink(x.open, '48213', false, 5); await soon(8); a.leave(); await soon(40); expect(x.posts.get(c.me)!.pipes, 'nobody calls those who have said goodbye').toHaveLength(1);
  });
  it('does not follow strangers to anywhere', async () => { const x = new Exchange(), a = await meshLink(x.open, '48213', true), b = await meshLink(x.open, '48213', false); await soon(8); const p = x.posts.get(a.me)!.pipes[0]!; for (const bad of [null, 5, 'x', { all: 'x' }, { all: [5, {}, '', 'x'.repeat(200)] }, { all: Array.from({ length: 500 }, (_, i) => `n${i}`) }, {}]) p.send(bad); await soon(20); const got: unknown[] = []; b.onState = (_, s) => got.push(s); a.send({ t: 1 }); await soon(8); expect(got).toEqual([{ t: 1 }]); });
});
