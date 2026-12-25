/** The way of a sound to the ears: its place in space, walls in between, the answer of the room, loudness by kind. */
import type { V3 } from '../Physics/vec.ts';
import { compose, variants } from './bank.ts';
import type { Cue } from './cues.ts';
import { Rng } from '../Engine/random.ts';
import { ambience, RATE, room, type AmbienceKind, type RoomKind, type Wave } from './synth.ts';
import type { Note } from './tune.ts';
import type { Saying } from './voice.ts';

export interface Levels { master: number; effects: number; ambience: number; music: number; voice: number }
export interface Ear { x: number; y: number; z: number; fx: number; fy: number; fz: number; ux: number; uy: number; uz: number }
export interface Loop { gain: AudioParam; dull: AudioParam; stop(): void }
interface Voice { src: AudioBufferSourceNode; loud: number; end: number }
interface Hall { at: ConvolverNode; in: GainNode; kind: RoomKind | null }
/** Sounds at the same time; more only cost time and blur each other. */
const VOICES = 36, OPEN = 20000, WALL = 850, DEAF = 420;
/** What is told has to be understood through shots. */
const CLEAR = 1.15;

const buffer = (w: Wave | [Wave, Wave]): AudioBuffer => { const c = Array.isArray(w) ? w : [w], b = new AudioBuffer({ length: c[0]!.length, sampleRate: RATE, numberOfChannels: c.length }); c.forEach((x, i) => b.copyToChannel(x, i)); return b; };

/** All recordings that exist so far. They can be made before the browser allows any sound. */
export class Shelf {
  private store = new Map<string, (AudioBuffer | undefined)[]>(); private last = new Map<string, number>(); private jobs: string[] = [];
  /** Makes these in quiet moments. */
  prepare(keys: readonly string[]): void { for (const k of keys) for (let i = 0; i < variants(k); i++) this.jobs.push(`${k}|${i}`); }
  /** Works through what was ordered for about `ms` milliseconds. Returns how much is left. */
  work(ms: number): number { const end = performance.now() + ms; while (this.jobs.length && performance.now() < end) { const [k, i] = this.jobs.shift()!.split('|') as [string, string]; if (k.startsWith('air:')) this.air(k.slice(4) as AmbienceKind); else this.take(k, +i); } return this.jobs.length; }
  private take(key: string, i: number, make: () => Wave = () => compose(key, i)): AudioBuffer { let l = this.store.get(key); if (!l) this.store.set(key, (l = [])); return (l[i] ??= buffer(make())); }
  /** One of the recordings behind a name, not the same twice in a row. */
  pick(key: string): AudioBuffer { const n = variants(key), l = this.last.get(key) ?? -1, have = this.store.get(key); let i = Math.floor(Math.random() * n); if (i === l) i = (i + 1) % n; if (have && !have[i]) { const k = have.findIndex((x) => x); if (k >= 0) i = k; } this.last.set(key, i); return this.take(key, i); }
  air(kind: AmbienceKind): AudioBuffer { return this.take(`air:${kind}`, 0, () => ambience(kind, new Rng(41))); }
}

export class Mixer {
  readonly ctx: AudioContext; readonly meter: AnalyserNode; private master: GainNode; private world: GainNode; private signals: GainNode; private air: GainNode; private songs: GainNode; private voice: GainNode; /** The tune is wanted, and how loud the player likes it. */ private sings = false; private song = 0; /** All that comes from the world passes here. */ private ears: BiquadFilterNode; private dull = 0; private send: GainNode; private halls: Hall[] = []; private hall = 0; private voices: Voice[] = []; private shelf: Shelf; private rooms = new Map<RoomKind, AudioBuffer>(); private hrtf: boolean;
  constructor(shelf: Shelf, hrtf: boolean) {
    this.shelf = shelf;
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive', /* the answer of a room is refused at any other rate, and phones like 48000 */ sampleRate: RATE })), gain = (to: AudioNode, v = 1): GainNode => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.hrtf = hrtf;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -9; limit.knee.value = 7; limit.ratio.value = 9; limit.attack.value = 0.002; limit.release.value = 0.16; limit.connect(c.destination);
    this.meter = c.createAnalyser(); this.meter.fftSize = 2048; this.master = gain(limit, 0.8); this.master.connect(this.meter); this.ears = c.createBiquadFilter(); this.ears.type = 'lowpass'; this.ears.Q.value = 0.3; this.ears.frequency.value = OPEN; this.ears.connect(this.master); this.world = gain(this.ears); this.signals = gain(this.master); this.air = gain(this.ears); this.songs = gain(this.master, 0); this.voice = gain(this.master); this.send = c.createGain();
    for (let i = 0; i < 2; i++) { const at = c.createConvolver(), g = gain(at, 0); this.send.connect(g); at.connect(this.world); this.halls.push({ at, in: g, kind: null }); }
  }
  levels(l: Levels): void { const t = this.ctx.currentTime, set = (g: GainNode, v: number): void => { g.gain.setTargetAtTime(v * v, t, 0.03); }; set(this.master, l.master); set(this.world, l.effects); set(this.signals, l.effects); set(this.air, l.ambience); set(this.voice, l.voice * CLEAR); this.song = l.music ** 2; if (this.sings) this.songs.gain.setTargetAtTime(this.song, t, 0.03); }

  // ---------------------------------------------------------------- playing
  play(q: Cue, behindWall = false): void {
    const c = this.ctx; if (c.state !== 'running' || q.gain < 0.004) return; const now = c.currentTime, t = now + (q.delay ?? 0); this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= VOICES) { const v = this.voices.reduce((a, b) => (b.loud < a.loud ? b : a)); if (v.loud > q.gain) return; v.src.stop(); this.voices.splice(this.voices.indexOf(v), 1); }
    const src = c.createBufferSource(), g = c.createGain(); src.buffer = this.shelf.pick(q.key); src.playbackRate.value = (q.rate ?? 1) * (q.signal ? 1 : 0.97 + 0.06 * Math.random()); g.gain.value = q.gain * (behindWall ? 0.75 : 1); src.connect(g); let out: AudioNode = g;
    if (behindWall) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = WALL; out = out.connect(f); }
    if (q.at) out = out.connect(this.panner(q.at, 'inverse', q.near ?? 120, 6000)); out.connect(q.signal ? this.signals : this.world); if (q.send) { const s = c.createGain(); s.gain.value = q.send; out.connect(s).connect(this.send); }
    src.start(t); this.voices.push({ src, loud: q.gain, end: t + src.buffer.duration / src.playbackRate.value }); src.onended = () => { src.disconnect(); out.disconnect(); };
  }
  /** The tune of the menu comes up slowly, and goes away quickly when a match begins. */
  sing(on: boolean): void { if (on === this.sings) return; this.sings = on; this.songs.gain.setTargetAtTime(on ? this.song : 0, this.ctx.currentTime, on ? 0.6 : 0.18); }
  /** One note of it, at a time of the device's clock. */
  note(n: Note, when: number): void { const c = this.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = this.shelf.pick(`string:${n.string}`); src.playbackRate.value = n.rate; g.gain.value = n.gain; src.connect(g).connect(this.songs); src.onended = () => { src.disconnect(); g.disconnect(); }; src.start(when); }
  decode(file: ArrayBuffer): Promise<AudioBuffer> { return this.ctx.decodeAudioData(file); }
  /** One saying, cut out of the recording of the voice. */
  speak(words: AudioBuffer, s: Saying): void { const c = this.ctx; if (c.state !== 'running') return; const src = c.createBufferSource(); src.buffer = words; src.connect(this.voice); src.onended = () => src.disconnect(); src.start(s.at, s.from, s.sec); }
  private panner(p: V3, distanceModel: DistanceModelType, refDistance: number, maxDistance: number): PannerNode { return new PannerNode(this.ctx, { panningModel: this.hrtf ? 'HRTF' : 'equalpower', distanceModel, refDistance, maxDistance, rolloffFactor: 1, positionX: p.x, positionY: p.y, positionZ: p.z }); }
  /** An endless sound: at a place, or everywhere when `at` is null. `deed`: it belongs to what happens in the game, not to the town. */
  loop(kind: AmbienceKind, seed: number, at: V3 | null, radius: number, level: number, deed = false): Loop {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); src.buffer = this.shelf.air(kind); src.loop = true; g.gain.value = level; f.type = 'lowpass'; f.frequency.value = OPEN;
    const out = src.connect(f).connect(g); (at ? out.connect(this.panner(at, 'linear', radius * 0.12, radius)) : out).connect(deed ? this.world : this.air); src.start(0, (seed * 1.37) % src.buffer.duration); return { gain: g.gain, dull: f.frequency, stop: () => { src.stop(); src.disconnect(); g.disconnect(); } };
  }
  muffle(l: Loop, behindWall: boolean): void { l.dull.setTargetAtTime(behindWall ? WALL : OPEN, this.ctx.currentTime, 0.15); }

  // ---------------------------------------------------------------- the listener
  /** 0: the ears are well, 1: only dull sounds come through. */
  deafen(k: number): void { if (Math.abs(k - this.dull) < 0.02 && (k > 0 || !this.dull)) return; this.dull = k; this.ears.frequency.setTargetAtTime(OPEN * (DEAF / OPEN) ** k, this.ctx.currentTime, 0.04); }
  listen(e: Ear): void {
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) { const s = (p: AudioParam, v: number): void => { p.setTargetAtTime(v, t, 0.012); }; s(l.positionX, e.x); s(l.positionY, e.y); s(l.positionZ, e.z); s(l.forwardX, e.fx); s(l.forwardY, e.fy); s(l.forwardZ, e.fz); s(l.upX, e.ux); s(l.upY, e.uy); s(l.upZ, e.uz); }
    else { l.setPosition(e.x, e.y, e.z); l.setOrientation(e.fx, e.fy, e.fz, e.ux, e.uy, e.uz); } // Firefox
  }
  /** The listener is in another kind of room: the old answer dies away while the new one comes up. */
  enter(kind: RoomKind): void {
    const a = this.halls[this.hall]!; if (a.kind === kind) return; const t = this.ctx.currentTime; this.hall ^= 1; const b = this.halls[this.hall]!; if (b.kind !== kind) { let r = this.rooms.get(kind); if (!r) this.rooms.set(kind, (r = buffer(room(kind, new Rng(9))))); b.at.buffer = r; b.kind = kind; } a.in.gain.setTargetAtTime(0, t, 0.12); b.in.gain.setTargetAtTime(1, t, 0.12);
  }
  /** Loudness right now, 0..1; for checks. */
  get level(): number { const a = new Float32Array(this.meter.fftSize); this.meter.getFloatTimeDomainData(a); return a.reduce((m, x) => Math.max(m, Math.abs(x)), 0); }
}
