import { afterEach, describe, expect, it, vi } from 'vitest';
import { Practice } from '../Game/practice.ts';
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
  it('leaves the game running in silence when the answer of the room is refused', () => {
    const told = vi.spyOn(console, 'error').mockImplementation(() => {}); device('buffer'); const s = session(); expect(() => { s.start(); for (let i = 0; i < 5; i++) s.frame(0.2); s.start(); s.signal('press'); s.sleep(true); s.levels = { master: 1, effects: 1, ambience: 1 }; }).not.toThrow(); expect(s.mixer).toBeNull(); expect(told).toHaveBeenCalledTimes(1);
  });
});
