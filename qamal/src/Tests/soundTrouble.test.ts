import { afterEach, describe, expect, it, vi } from 'vitest';
import { Practice } from '../Game/practice.ts';
import type { Saying } from '../Audio/voice.ts';
import { Sound } from '../Client/sound.ts';
import { loadMap } from '../Maps/registry.ts';

/** Any part of a sound device: takes every setting and every call, except that `refuse` cannot be set. */
const part = (refuse: string): object => { const values: Record<string | symbol, unknown> = { currentTime: 0, state: 'running', duration: 1, fftSize: 2048 }, self: object = new Proxy(function () {}, { get: (_, k) => values[k] ?? (k === Symbol.toPrimitive ? () => 0 : self), set: (_, k, v) => { if (k === refuse && v !== null) throw new Error('NotSupportedError'); values[k] = v; return true; }, apply: () => self }); return self; };
const device = (refuse: string): void => {
  vi.stubGlobal('AudioContext', class { constructor() { return new Proxy({}, { get: (_, k) => (k === 'currentTime' ? 0 : k === 'state' ? 'running' : k === 'sampleRate' ? 48000 : k === 'resume' || k === 'close' || k === 'suspend' ? async () => {} : k === 'listener' || k === 'destination' ? part('') : () => part(refuse)) }); } });
  vi.stubGlobal('AudioBuffer', class { duration = 1; copyToChannel(): void {} }); vi.stubGlobal('PannerNode', class { constructor() { return part(''); } });
};
const session = (): Sound => { const game = new Practice(loadMap('sarai'), ['qasqyr', 'tulki', 'qanjar'], 1); return new Sound({ game }, { x: 0, y: 0, z: 60, yaw: 0, pitch: 0, roll: 0, fov: 74, viewFov: 54 }, false); };

describe('a device that cannot play', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('is heard when it can', () => { device(''); const s = session(); s.start(); expect(s.mixer).not.toBeNull(); s.frame(0.2); expect(s.mixer).not.toBeNull(); });
  it('is deaf for a while after a flash, and the ears ring once', () => {
    device(''); const s = session(), g = (Reflect.get(s, 'stage') as { game: Practice }).game; s.start(); s.frame(0.02); const m = s.mixer!, played: string[] = [], deaf: number[] = []; m.play = (c) => { played.push(c.key); }; m.deafen = (k) => { deaf.push(k); };
    s.frame(0.02); expect(deaf.at(-1)).toBe(0); g.blind = 4; s.frame(0.02); expect(played).toEqual(['ringing']); expect(deaf.at(-1)).toBeGreaterThan(0.9); g.blind = 3.9; s.frame(0.02); g.blind = 0.4; s.frame(0.02); expect(played).toHaveLength(1); expect(deaf.at(-1)).toBeLessThan(0.5); g.blind = 2; s.frame(0.02); expect(played).toHaveLength(2);
  });
  it('is deaf with whoever lends the player their eyes', () => { device(''); const s = session(); s.start(); s.frame(0.02); const deaf: number[] = []; s.mixer!.deafen = (k) => { deaf.push(k); }; let blind = 3; s.dull = () => blind; s.frame(0.02); expect(deaf.at(-1)).toBeGreaterThan(0.9); blind = 0; s.frame(0.02); expect(deaf.at(-1)).toBe(0); });
  it('plays its tune only behind the pages, and not at all when the player wants none', () => { device(''); const s = session(); s.start(); const struck: number[] = [], sings: boolean[] = [], m = s.mixer!; m.note = (_, when) => { struck.push(when); }; m.sing = (on) => { sings.push(on); }; s.frame(0.02); expect(struck).toEqual([]); s.tune = true; s.frame(0.02); expect(struck.length).toBeGreaterThan(1); expect(sings.at(-1)).toBe(true); s.tune = false; s.frame(0.02); expect(sings.at(-1)).toBe(false); s.tune = true; s.levels = { master: 1, effects: 1, ambience: 1, music: 0, voice: 1 }; const n = struck.length; s.frame(0.02); expect(struck).toHaveLength(n); expect(sings.at(-1)).toBe(false); });
  it('fetches the voice only when somebody wants to hear it, once, and lets it say what happens', async () => {
    device(''); const asked: string[] = [], said: Saying[] = [], s = session(), loud = (voice: number): void => { s.levels = { master: 1, effects: 1, ambience: 1, music: 1, voice }; }; vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) }; });
    s.start(); const m = s.mixer!; m.decode = async () => ({}) as AudioBuffer; m.speak = (_, w) => { said.push(w); }; loud(0); s.frame(0.02); expect(asked).toEqual([]); loud(1); s.on({ type: 'last', who: 'me' }); expect(said, 'nothing to say it with yet').toEqual([]); s.frame(0.02); s.frame(0.02); await new Promise((r) => setTimeout(r, 5)); s.frame(0.02); expect(asked).toHaveLength(1); expect(asked[0]).toMatch(/voice\/kk\.mp3$/);
    s.on({ type: 'last', who: 'me' }); expect(said).toHaveLength(1); s.on({ type: 'spawn' }); expect(said).toHaveLength(1); loud(0); s.on({ type: 'last', who: 'foe' }); expect(said).toHaveLength(1);
  });
  it('goes on without the voice when its recording cannot be had', async () => {
    const told = vi.spyOn(console, 'error').mockImplementation(() => {}); device(''); let n = 0; vi.stubGlobal('fetch', async () => { n++; throw new TypeError('no way there'); }); const s = session(); s.start(); for (let i = 0; i < 4; i++) { s.frame(0.02); await new Promise((r) => setTimeout(r, 2)); } expect(n, 'and does not ask all the time').toBe(1); s.on({ type: 'last', who: 'me' }); s.frame(0.02); expect(s.mixer).not.toBeNull(); expect(told).not.toHaveBeenCalled(); told.mockRestore();
  });
  it('leaves the game running in silence when the answer of the room is refused', () => {
    const told = vi.spyOn(console, 'error').mockImplementation(() => {}); device('buffer'); const s = session(); expect(() => { s.start(); for (let i = 0; i < 5; i++) s.frame(0.2); s.start(); s.signal('press'); s.sleep(true); s.levels = { master: 1, effects: 1, ambience: 1, music: 1, voice: 1 }; s.tune = true; s.frame(0.2); }).not.toThrow(); expect(s.mixer).toBeNull(); expect(told).toHaveBeenCalledTimes(1);
  });
});
