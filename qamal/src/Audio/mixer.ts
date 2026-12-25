/** The way of a sound to the ears: its place in space, walls in between, the answer of the room, loudness by kind. */
import type { V3 } from '../Physics/vec.ts';
import type { Cue } from './cues.ts';
import type { Shelf } from './shelf.ts';
import { RATE, type AmbienceKind, type RoomKind } from './synth.ts';
import type { Note } from './tune.ts';
import type { Saying } from './voice.ts';

export interface Levels { master: number; effects: number; ambience: number; music: number; voice: number }
export interface Ear { x: number; y: number; z: number; fx: number; fy: number; fz: number; ux: number; uy: number; uz: number }
export interface Loop { gain: AudioParam; dull: AudioParam; stop(): void }
interface Voice { src: AudioBufferSourceNode; loud: number; end: number }
/** Sounds at the same time; more only cost time and blur each other. */
const VOICES = 36, OPEN = 20000, WALL = 850, DEAF = 420;
/** What is told has to be understood through shots. */
const CLEAR = 1.15;
/** Seconds after its time for which a sound that is still being made is worth playing. */
const LATE = 0.25;

export class Mixer {
  readonly ctx: AudioContext; readonly meter: AnalyserNode; private master: GainNode; private world: GainNode; private signals: GainNode; private air: GainNode; private songs: GainNode; private voice: GainNode; /** The tune is wanted, and how loud the player likes it. */ private sings = false; private song = 0; /** All that comes from the world passes here. */ private ears: BiquadFilterNode; private dull = 0; private send: GainNode; /** The way into the answer of each room that was entered so far. */ private halls = new Map<RoomKind, GainNode>(); /** The room that answers, and the one the listener is in: its answer may still be in the making. */ private room: RoomKind | null = null; private wish: RoomKind | null = null; private voices: Voice[] = []; private shelf: Shelf; private hrtf: boolean;
  constructor(shelf: Shelf, hrtf: boolean) {
    this.shelf = shelf;
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive', /* the answer of a room is refused at any other rate, and phones like 48000 */ sampleRate: RATE })), gain = (to: AudioNode, v = 1): GainNode => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.hrtf = hrtf;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -9; limit.knee.value = 7; limit.ratio.value = 9; limit.attack.value = 0.002; limit.release.value = 0.16; limit.connect(c.destination);
    this.meter = c.createAnalyser(); this.meter.fftSize = 2048; this.master = gain(limit, 0.8); this.master.connect(this.meter); this.ears = c.createBiquadFilter(); this.ears.type = 'lowpass'; this.ears.Q.value = 0.3; this.ears.frequency.value = OPEN; this.ears.connect(this.master); this.world = gain(this.ears); this.signals = gain(this.master); this.air = gain(this.ears); this.songs = gain(this.master, 0); this.voice = gain(this.master); this.send = c.createGain();
  }
  levels(l: Levels): void { const t = this.ctx.currentTime, set = (g: GainNode, v: number): void => { g.gain.setTargetAtTime(v * v, t, 0.03); }; set(this.master, l.master); set(this.world, l.effects); set(this.signals, l.effects); set(this.air, l.ambience); set(this.voice, l.voice * CLEAR); this.song = l.music ** 2; if (this.sings) this.songs.gain.setTargetAtTime(this.song, t, 0.03); }

  // ---------------------------------------------------------------- playing
  play(q: Cue, behindWall = false): void {
    const c = this.ctx; if (c.state !== 'running' || q.gain < 0.004) return; const t = c.currentTime + (q.delay ?? 0), b = this.shelf.pick(q.key, (late) => { if (c.state === 'running' && c.currentTime < t + LATE) this.emit(q, late, Math.max(t, c.currentTime), behindWall); }); if (b) this.emit(q, b, t, behindWall);
  }
  private emit(q: Cue, sound: AudioBuffer, t: number, behindWall: boolean): void {
    const c = this.ctx, now = c.currentTime; this.voices = this.voices.filter((v) => v.end > now);
    if (this.voices.length >= VOICES) { const v = this.voices.reduce((a, b) => (b.loud < a.loud ? b : a)); if (v.loud > q.gain) return; v.src.stop(); this.voices.splice(this.voices.indexOf(v), 1); }
    const src = c.createBufferSource(), g = c.createGain(); src.buffer = sound; src.playbackRate.value = (q.rate ?? 1) * (q.signal ? 1 : 0.97 + 0.06 * Math.random()); g.gain.value = q.gain * (behindWall ? 0.75 : 1); src.connect(g); let out: AudioNode = g;
    if (behindWall) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = WALL; out = out.connect(f); }
    if (q.at) out = out.connect(this.panner(q.at, 'inverse', q.near ?? 120, 6000)); out.connect(q.signal ? this.signals : this.world); if (q.send) { const s = c.createGain(); s.gain.value = q.send; out.connect(s).connect(this.send); }
    src.start(t); this.voices.push({ src, loud: q.gain, end: t + sound.duration / src.playbackRate.value }); src.onended = () => { src.disconnect(); out.disconnect(); };
  }
  /** The tune of the menu comes up slowly, and goes away quickly when a match begins. */
  sing(on: boolean): void { if (on === this.sings) return; this.sings = on; this.songs.gain.setTargetAtTime(on ? this.song : 0, this.ctx.currentTime, on ? 0.6 : 0.18); }
  /** One note of it, at a time of the device's clock. */
  note(n: Note, when: number): void { this.shelf.when(`string:${n.string}`, (b) => { if (when >= this.ctx.currentTime) this.pluck(n, when, b); }); }
  private pluck(n: Note, when: number, b: AudioBuffer): void { const c = this.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = b; src.playbackRate.value = n.rate; g.gain.value = n.gain; src.connect(g).connect(this.songs); src.onended = () => { src.disconnect(); g.disconnect(); }; src.start(when); }
  decode(file: ArrayBuffer): Promise<AudioBuffer> { return this.ctx.decodeAudioData(file); }
  /** One saying, cut out of the recording of the voice. */
  speak(words: AudioBuffer, s: Saying): void { const c = this.ctx; if (c.state !== 'running') return; const src = c.createBufferSource(); src.buffer = words; src.connect(this.voice); src.onended = () => src.disconnect(); src.start(s.at, s.from, s.sec); }
  private panner(p: V3, distanceModel: DistanceModelType, refDistance: number, maxDistance: number): PannerNode { return new PannerNode(this.ctx, { panningModel: this.hrtf ? 'HRTF' : 'equalpower', distanceModel, refDistance, maxDistance, rolloffFactor: 1, positionX: p.x, positionY: p.y, positionZ: p.z }); }
  /** An endless sound: at a place, or everywhere when `at` is null. `deed`: it belongs to what happens in the game, not to the town. */
  loop(kind: AmbienceKind, seed: number, at: V3 | null, radius: number, level: number, deed = false): Loop {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); let runs = false, off = false; src.loop = true; g.gain.value = level; f.type = 'lowpass'; f.frequency.value = OPEN;
    const out = src.connect(f).connect(g); (at ? out.connect(this.panner(at, 'linear', radius * 0.12, radius)) : out).connect(deed ? this.world : this.air); this.shelf.when(`air:${kind}`, (b) => { if (off) return; src.buffer = b; src.start(0, (seed * 1.37) % b.duration); runs = true; }); return { gain: g.gain, dull: f.frequency, stop: () => { off = true; if (runs) src.stop(); src.disconnect(); g.disconnect(); } };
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
  /** The listener is in another kind of room. */
  enter(kind: RoomKind): void { if (kind === this.wish) return; this.wish = kind; if (this.halls.has(kind)) this.answer(kind); else this.shelf.when(`room:${kind}`, (b) => { if (this.wish === kind) this.answer(kind, b); }); }
  /** The old answer dies away while the new one comes up. Each is set up only once: that takes the device a while. */
  private answer(kind: RoomKind, b: AudioBuffer | null = null): void {
    if (kind === this.room) return; const c = this.ctx, t = c.currentTime; let way = this.halls.get(kind); if (!way) { const at = c.createConvolver(); at.buffer = b; way = c.createGain(); way.gain.value = 0; this.send.connect(way); way.connect(at); at.connect(this.world); this.halls.set(kind, way); }
    if (this.room) this.halls.get(this.room)!.gain.setTargetAtTime(0, t, 0.12); way.gain.setTargetAtTime(1, t, 0.12); this.room = kind;
  }
  /** Loudness right now, 0..1; for checks. */
  get level(): number { const a = new Float32Array(this.meter.fftSize); this.meter.getFloatTimeDomainData(a); return a.reduce((m, x) => Math.max(m, Math.abs(x)), 0); }
}
