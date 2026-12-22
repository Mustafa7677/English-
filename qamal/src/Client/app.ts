/** The whole program: loads the town, shows the pages on the wall, runs the game between them. */
import { BrowserInput } from '../Input/browser.ts';
import { Controls } from '../Input/controls.ts';
import { GameRenderer, QUALITY, type QualityName } from '../Rendering/renderer.ts';
import { Match, type Mode } from '../Game/match.ts';
import { SPOTS } from '../Game/spots.ts';
import { calm, el } from '../UI/dom.ts';
import { Hud } from '../UI/hud.ts';
import { Menu } from '../UI/menu.ts';
import type { TextKey } from '../UI/text.ts';
import { TouchPad } from '../UI/touch.ts';
import { WallView } from '../UI/wall.ts';
import { weapon } from '../Weapons/defs.ts';
import { breathe, loadAssets } from './assets.ts';
import { Client } from './client.ts';
import { Pace } from './pace.ts';
import { guessQuality, Memory, type Settings } from './settings.ts';

const MAP = 'sarai';
/** Most device pixels per CSS pixel that are drawn. */
const DENSITY: Record<QualityName, number> = { low: 1, medium: 1.25, high: 1.5, ultra: 2 };
/** Where the first screen looks from: up silk street to the gate of the bazaar, which stands right of the wall with the words. */
const VIEW = { x: -350, y: -1560, z: 84, yaw: 108, pitch: -4, fov: 50 };
type State = 'laying' | 'menu' | 'play' | 'pause' | 'trouble';
/** Falls that win a round. */
const GOAL: Record<Mode, number> = { free: 20, teams: 40, together: 40 };
interface KeyboardLock { lock?(keys?: string[]): Promise<void>; unlock?(): void }

/** Name of the graphics card as far as the browser gives it away; null when it cannot draw in three dimensions. */
function graphics(): string | null { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null; const e = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return name; }

export class App {
  client: Client | null = null; mode: State = 'laying'; private turn = 0; readonly settings: Settings; readonly controls = new Controls(); readonly input: BrowserInput; readonly menu: Menu; readonly wall = new WallView(); hud: Hud | null = null; private memory = new Memory(() => localStorage); private pad: TouchPad | null = null; private stage = el('div', 'stage'); private view = el('canvas'); private pace = new Pace(); private quality: QualityName = 'medium'; private last = 0; private t = 0; private still = true; private touch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0; private wish: QualityName | null; private card = ''; /** Frames in a row that failed. */ private falls = 0; /** The graphics card gave up once, so a quality that the game picks itself stays low. */ private weak = false;

  constructor(root: HTMLElement, wish: QualityName | null) {
    this.settings = this.memory.load(); this.wish = wish; this.view.id = 'view'; this.stage.append(this.view); const s = this.settings;
    const deeds = {
      play: () => void this.play(), practise: () => this.practise(), fight: () => this.fight(), leave: () => this.home(), goal: (m: Mode) => GOAL[m], now: () => (this.client?.match ? 'match' as const : 'practice' as const), again: () => { this.client?.game.restart(); void this.play(); }, take: (id: string) => this.take(id), change: (c: Partial<Settings>) => this.change(c), apply: () => void this.load(), reload: () => location.reload(), full: () => void this.full(), isFull: () => !!document.fullscreenElement, canFull: !!document.fullscreenEnabled && !this.touch, signal: (k: 'press' | 'hover') => this.client?.sound.signal(k), cover: (y: boolean, two: boolean) => { this.wall.sheets(two); void this.wall.uncover(!y); },
    };
    this.menu = new Menu(s, deeds, this.touch, SPOTS[MAP]?.length ?? 0); this.input = new BrowserInput(window, document, this.stage, this.controls); this.input.onStop = () => this.pause(); this.input.onKey = (k) => { if (k !== 'KeyB') return false; this.rack(); return true; }; this.input.onTable = (on) => { if (this.hud) this.hud.match.table = on; }; root.append(this.stage, this.wall.canvas, this.menu.root, this.menu.rack); this.change({});
    this.wall.onResize = () => this.fit(); addEventListener('pointerdown', () => this.client?.sound.start(), true); addEventListener('keydown', () => this.client?.sound.start(), true); document.addEventListener('visibilitychange', () => this.client?.sound.sleep(document.hidden)); addEventListener('beforeunload', (e) => { if (this.mode === 'play' && !this.touch) e.preventDefault(); });
    document.addEventListener('fullscreenchange', () => { const k = (navigator as { keyboard?: KeyboardLock }).keyboard, on = !!document.fullscreenElement; this.input.keysLocked = false; if (on) k?.lock?.(['ControlLeft', 'KeyW', 'KeyS', 'KeyD', 'KeyR', 'KeyC', 'KeyF', 'KeyE', 'KeyA', 'KeyQ']).then(() => { this.input.keysLocked = true; }, () => {}); else k?.unlock?.(); if (this.menu.page === 'main' || this.menu.page === 'pause') this.menu.show(this.menu.page); });
  }

  /** Builds the town. May be called again to change the quality. */
  async load(): Promise<void> {
    // files that are still on their way when something went wrong must not cover the message about it
    const turn = ++this.turn, on = (): boolean => this.turn === turn && this.mode === 'laying', tell = (key: TextKey, share: number): void => { if (on()) { this.menu.laying(key, share); this.wall.raise(share); } }; this.mode = 'laying'; this.menu.hide(); tell('files', 0); await this.wall.uncover(false); await breathe(); this.leave();
    const card = graphics(); if (card === null) { this.trouble('noWebgl'); return; } this.card = card; let gone = false; this.quality = this.wish ?? (this.settings.quality === 'auto' ? this.weak ? 'low' : guessQuality({ gpu: card, touch: this.touch, cores: navigator.hardwareConcurrency || 4 }) : this.settings.quality); this.menu.loaded = this.settings.quality;
    try {
      const g = new GameRenderer(this.view, { ...QUALITY[this.quality] }); const view = this.view; view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gone = true; if (this.view === view && this.client && this.mode !== 'laying') this.lost(); }); this.pace.reset();
      const assets = await loadAssets(g, MAP, import.meta.env.BASE_URL, (k, n) => tell(k === 'ready' ? 'warm' : k, n)).catch((e: unknown) => { throw e instanceof TypeError || /\d{3}$/.test((e as Error).message) ? new Offline((e as Error).message) : e; });
      tell('level', 0.88); await breathe(); const s = this.settings, c = (this.client = new Client(g, assets, this.controls, [s.primary, s.sidearm, 'qanjar'])); this.hud = new Hud(c, assets.baked.radar, this.touch); this.hud.root.hidden = true; this.stage.append(this.hud.root); if (this.touch) { this.pad = new TouchPad(this.controls, { pause: () => { this.input.stop(); this.pause(); }, rack: () => this.rack(), table: (on) => { this.hud!.match.table = on; } }); this.pad.root.hidden = true; this.stage.append(this.pad.root); }
      c.onEvent = (e) => this.hud?.on(e); this.change({}); this.fit(); tell('warm', 0.92); await breathe(); c.scenery(VIEW, 0); await breathe(); c.warm(); tell('warm', 1); await breathe(); c.scenery(VIEW, 0);
    } catch (e) { console.error(e); if (gone) this.lost(); else this.trouble(e instanceof Offline ? 'noFiles' : 'broken', e); return; }
    if (gone) { this.lost(); return; } if (on()) { this.mode = 'menu'; this.menu.show('main'); }
  }
  /** Throws away the town that was there. */
  private leave(): void {
    const old = this.client; this.client = null; old?.dispose(); this.hud?.root.remove(); this.pad?.root.remove(); this.hud = this.pad = null; const fresh = el('canvas'); fresh.id = 'view'; this.view.replaceWith(fresh); this.view = fresh;
  }
  /** The graphics card stopped. With a quality of its own choice the game tries again with less, otherwise it asks. */
  private lost(): void { if (this.quality !== 'low' && !this.wish && this.settings.quality === 'auto') { this.weak = true; this.input.stop(); document.documentElement.classList.remove('playing'); void this.load(); } else this.trouble('lost'); }
  private trouble(key: TextKey, why: unknown = ''): void {
    if (this.mode === 'trouble') return; this.mode = 'trouble'; this.input.stop(); document.documentElement.classList.remove('playing'); this.wall.canvas.hidden = false; this.wall.raise(1); this.menu.trouble(key, [why instanceof Offline ? why.message : String(why), this.card && `${this.card}, ${this.quality}`].filter(Boolean).join(' · ').slice(0, 260));
  }

  // ---------------------------------------------------------------- between game and pages
  async play(): Promise<void> {
    const c = this.client; if (!c || this.mode === 'play' || this.mode === 'laying') return; this.mode = 'play'; c.sound.start(); c.paused = false; this.controls.clear(); if (this.still) { this.still = false; this.controls.yaw = c.game.spawnYaw; this.controls.pitch = 0; c.first.reset(); this.hud?.tip(); }
    document.documentElement.classList.add('playing'); (document.activeElement as HTMLElement | null)?.blur(); this.menu.hide(); this.wall.canvas.hidden = true; void this.wall.uncover(true, true); this.hud!.root.hidden = false; this.hud!.relabel(); if (this.pad) { this.pad.reset(); this.pad.root.hidden = false; }
    c.g.post.cut(); if (this.touch) { this.input.playing = true; if (!document.fullscreenElement) await this.full().catch(() => {}); } else await this.input.start();
  }
  /** Targets, nobody else. */
  private practise(): void { const c = this.client; if (!c) return; if (c.game !== c.practice) this.back(c); void this.play(); }
  private back(c: Client): void { const s = this.settings; for (const id of [s.sidearm, s.primary]) c.practice.give(id); c.begin(c.practice); this.still = true; }
  /** A match with bots, as it was chosen. */
  private fight(): void { const c = this.client, s = this.settings; if (!c) return; c.begin(new Match(c.arena, [s.primary, s.sidearm, 'qanjar'], { mode: s.mode, bots: s.bots, level: s.level, goal: GOAL[s.mode] }, (Date.now() & 0xffffff) + 1, c.nav, s.name)); this.still = true; void this.play(); }
  /** Back to the first page. */
  private home(): void { const c = this.client; if (!c || this.mode !== 'pause') return; if (c.match) this.back(c); this.still = true; this.mode = 'menu'; this.menu.show('main'); }
  private leavePlay(): void { this.mode = 'pause'; this.client!.paused = true; this.controls.clear(); document.documentElement.classList.remove('playing'); this.wall.canvas.hidden = false; this.hud!.root.hidden = true; if (this.pad) this.pad.root.hidden = true; }
  private pause(): void { if (this.mode !== 'play') return; this.leavePlay(); this.menu.show('pause'); }
  private rack(): void { if (this.mode !== 'play') return; this.input.stop(); this.leavePlay(); this.menu.show('pause'); this.menu.show('rack'); }
  private take(id: string): void { const c = this.client; if (!c) return; c.game.give(id); c.sound.weapon(id); this.change(weapon(id).slot === 1 ? { primary: id } : { sidearm: id }); }
  private async full(): Promise<void> { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (this.touch) await (screen.orientation as { lock?(o: string): Promise<void> }).lock?.('landscape').catch(() => {}); } }
  /** Takes over new settings and keeps them. */
  private change(n: Partial<Settings>): void {
    const s = Object.assign(this.settings, n), c = this.client; this.memory.save(s); this.controls.sensitivity = s.sensitivity; this.controls.invertY = s.invertY; if (c) { c.sound.levels = { master: s.master, effects: s.effects, ambience: s.ambience }; if (n.brightness !== undefined || !Object.keys(n).length) { c.g.setBrightness(s.brightness); if (this.mode === 'pause') c.draw(); } }
  }
  private fit(): void { const c = this.client; if (!c) return; const d = Math.min(DENSITY[this.quality], devicePixelRatio || 1); c.g.q.scale = QUALITY[this.quality].scale * this.pace.scale; c.g.setSize(innerWidth * d, innerHeight * d); this.menu.fit(this.wall.cell); if (this.mode === 'pause') c.draw(); }

  // ---------------------------------------------------------------- the loop
  run(): void { const step = (now: number): void => { requestAnimationFrame(step); const dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000)); if (this.mode === 'menu' && dt < 1 / 33) return; this.last = now; try { this.frame(dt); this.falls = 0; } catch (e) { console.error(e); if (++this.falls > 4) this.trouble('broken', e); } }; requestAnimationFrame(step); }
  frame(dt: number): void {
    const c = this.client; if (!c) return; if (this.mode === 'play') { this.input.frame(dt); c.frame(dt); this.hud!.frame(dt); if (this.pace.push(dt)) this.fit(); return; }
    if (this.mode === 'pause') { c.sound.frame(dt); this.menu.gallery.work(); return; }
    if (this.mode === 'menu') { if (this.menu.gallery.work()) return; if (this.menu.page !== 'rack' && !document.hidden) { this.t += calm() ? 0 : dt; const a = this.t * 0.13; c.scenery({ ...VIEW, x: VIEW.x + 30 * Math.sin(a), yaw: VIEW.yaw - 5 * Math.sin(a * 0.7) }, dt); } }
  }
}
/** The files could not be fetched. */
class Offline extends Error {}
