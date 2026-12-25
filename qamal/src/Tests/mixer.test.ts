/** The way of a sound to the ears, with recordings that may still be in the making. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mixer } from '../Audio/mixer.ts';
import { Shelf, type Hire } from '../Audio/shelf.ts';
import type { AmbienceKind } from '../Audio/synth.ts';
import { v3 } from '../Physics/vec.ts';

type Answer = Parameters<Hire>[0];
/** A piece of the sound device that only remembers what it was told. */
class Piece { [k: string]: unknown; started: number[][] = []; stopped = 0; buffer: unknown = null; to: unknown[] = []; gain = knob(); frequency = knob(); Q = knob(); playbackRate = knob(); threshold = knob(); knee = knob(); ratio = knob(); attack = knob(); release = knob(); positionX = knob(); connect(n: unknown): unknown { this.to.push(n); return n; } disconnect(): void { this.to = []; } start(...a: number[]): void { this.started.push(a); } stop(): void { if (!this.started.length) throw new Error('InvalidStateError'); this.stopped++; } }
interface Knob { value: number; goals: number[]; setTargetAtTime(v: number, at: number, how: number): void }
const knob = (): Knob => ({ value: 1, goals: [], setTargetAtTime(v) { this.goals.push(v); } });

describe('a sound on its way', () => {
  let time = 0, sources: Piece[] = [], halls: Piece[] = [], asked: string[] = [], answer: Answer = () => {};
  const give = (key: string, sec = 1): void => { const n = +asked.splice(asked.findIndex((j) => j.startsWith(`${key}|`)), 1)[0]!.split('|')[1]!; answer(key, n, key.startsWith('room') ? [new Float32Array(44100 * sec), new Float32Array(44100 * sec)] : new Float32Array(44100 * sec)); };
  const hire: Hire = (a) => { answer = a; return { ask: (key, n) => { asked.push(`${key}|${n}`); }, close: () => {} }; };
  beforeEach(() => {
    time = 5; sources = []; halls = []; asked = []; const made = (l?: Piece[]) => (): Piece => { const p = new Piece(); l?.push(p); return p; };
    vi.stubGlobal('AudioBuffer', class { duration: number; constructor(o: { length: number; sampleRate: number }) { this.duration = o.length / o.sampleRate; } copyToChannel(): void {} }); vi.stubGlobal('PannerNode', Piece);
    vi.stubGlobal('AudioContext', class { state = 'running'; destination = new Piece(); listener = {}; get currentTime(): number { return time; } createGain = made(); createBiquadFilter = made(); createDynamicsCompressor = made(); createAnalyser = made(); createConvolver = made(halls); createBufferSource = made(sources); });
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  const shot = { key: 'dry', gain: 0.5, delay: 0.1 };

  it('is played at once when it is there', () => { const m = new Mixer(new Shelf(), false); m.play(shot); expect(sources).toHaveLength(1); expect(sources[0]!.started).toEqual([[5.1]]); });
  it('is played as soon as it is there when that takes a moment, and not after its time', () => {
    const m = new Mixer(new Shelf(hire), false); m.play(shot); m.play({ key: 'hover', gain: 0.5 }); expect(sources.flatMap((s) => s.started)).toEqual([]); time = 5.06; give('dry'); expect(sources).toHaveLength(1); expect(sources[0]!.started[0]![0], 'what is left of its way').toBeCloseTo(5.1); expect(sources[0]!.buffer).not.toBeNull(); time = 6; give('hover'); expect(sources).toHaveLength(1); m.play({ key: 'hover', gain: 0.5 }); expect(sources).toHaveLength(2);
  });
  it('is no reason to wait when the device sleeps', () => { const m = new Mixer(new Shelf(hire), false); m.play(shot); (m.ctx as { state: string }).state = 'suspended'; give('dry'); expect(sources).toEqual([]); });
  it('of a string is struck if its time has not come yet', () => { const m = new Mixer(new Shelf(hire), false), n = { at: 0, string: 0, rate: 1, gain: 1 }; m.note(n, 5.2); m.note(n, 7); time = 6; give('string:0'); expect(sources.flatMap((s) => s.started)).toEqual([[7]]); });

  it('without an end begins when it is there', () => { const m = new Mixer(new Shelf(hire), false), l = m.loop('water' as AmbienceKind, 2, v3(1, 2, 3), 500, 0.4); m.muffle(l, true); expect(sources[0]!.started).toEqual([]); give('air:water', 5); expect(sources[0]!.started).toHaveLength(1); expect(sources[0]!.started[0]![1], 'somewhere in the middle').toBeCloseTo(2.74); l.stop(); expect(sources[0]!.stopped).toBe(1); });
  it('that has been called off does not begin any more', () => { const m = new Mixer(new Shelf(hire), false), l = m.loop('fire' as AmbienceKind, 2, null, 0, 0.4); expect(() => l.stop()).not.toThrow(); give('air:fire', 5); expect(sources[0]!.started).toEqual([]); });

  it('is answered by the old room until the new answer is there', () => {
    const m = new Mixer(new Shelf(hire), false), heard = (): unknown[] => halls.filter((h) => h.buffer).map((h) => h.buffer); m.enter('court'); expect(heard()).toHaveLength(0); give('room:court'); expect(heard()).toHaveLength(1); const [court] = heard(); m.enter('hall'); m.enter('hall'); expect(asked.filter((j) => j.startsWith('room:hall'))).toHaveLength(1); expect(heard()).toEqual([court]); m.enter('court'); give('room:hall'); expect(heard(), 'back before it was there').toEqual([court]); m.enter('hall'); expect(heard()).toHaveLength(2);
  });
  it('sets up the answer of each room once, however often one walks in and out', () => { const s = new Shelf(), m = new Mixer(s, false), set: unknown[] = []; for (const k of ['court', 'hall', 'room', 'court', 'tunnel', 'hall', 'room', 'court'] as const) { m.enter(k); for (const h of halls) if (h.buffer && !set.includes(h)) set.push(h); } expect(set).toHaveLength(4); expect(new Set(halls.map((h) => h.buffer).filter(Boolean)).size).toBe(4); });
});
