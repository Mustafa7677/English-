/** The whole program: loads the town, shows the pages over it, runs the game between them. */
import { BrowserInput } from '../Input/browser.ts';
import { B } from '../Input/buttons.ts';
import { Controls } from '../Input/controls.ts';
import { ACTIONS, actionOf } from '../Input/keys.ts';
import { Sticks, type Key as PadKey, type PadLike } from '../Input/sticks.ts';
import { Rng } from '../Engine/random.ts';
import { GameRenderer, QUALITY, type PictureName } from '../Rendering/renderer.ts';
import { Helper } from '../Game/helper.ts';
import { kitOf } from '../Game/kit.ts';
import { Match, type Rules } from '../Game/match.ts';
import { castOf, type Cast } from '../Game/names.ts';
import { damp } from '../Physics/vec.ts';
import { isCode, RoomTrouble, type Link } from '../Net/link.ts';
import { Online } from '../Net/online.ts';
import { hosted, invitation, meet, ownAddress } from '../Net/rooms.ts';
import { Arranger } from '../UI/arrange.ts';
import { calm, el, walk } from '../UI/dom.ts';
import { track } from '../UI/glass.ts';
import { Hud, type HudDeeds } from '../UI/hud.ts';
import { setKeys } from '../UI/keyNames.ts';
import { nameOf } from '../UI/lines.ts';
import { Loading } from '../UI/loading.ts';
import { Menu, type Hall, type Page } from '../UI/menu.ts';
import { askOf, type Ask } from '../UI/siegeMath.ts';
import { say, setLanguage, type TextKey } from '../UI/text.ts';
import { IDLE, TouchPad, type Task } from '../UI/touch.ts';
import { codeOf, inHand } from '../Weapons/arms.ts';
import { weapon } from '../Weapons/defs.ts';
import { breathe, loadAssets, loadTown, type Town } from './assets.ts';
import type { Logbook } from './logbook.ts';
import { Client } from './client.ts';
import { finest, Pace } from './pace.ts';
import { midFor, Parade, shotOf } from './parade.ts';
import { enter, holds } from './pass.ts';
import { eased, guessQuality, kindFor, Memory, playOf, rulesOf, Way, type Play, type Settings } from './settings.ts';

type State = 'laying' | 'menu' | 'play' | 'pause' | 'trouble';
/** The game runs as an app from the home screen and has all of the screen anyway. */
const own = (): boolean => !document.fullscreenElement && (matchMedia('(display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true);
/** Seconds that whoever comes into a room waits for a word before it counts as empty. */
const HUSH = 4;
/** Seconds that others may take to load the town into which a room goes. */
const TREK = 40;
/** A graphics card that stops within so many ms after the player has come back to the page has done so while nobody looked. */
const BACK = 3_000;
/** How fast the picture behind the pages moves to where another page wants it, per second. */
const GLIDE = 7;
/** The room with friends, or the way there. */
interface Place { code: string; mine: boolean; match: Online | null; why: TextKey | null; since: number; /** This page had opened it before it was loaded anew, and does so again if nobody else is there. */ again: boolean }
interface KeyboardLock { lock?(keys?: string[]): Promise<void>; unlock?(): void }

/** Name of the graphics card as far as the browser gives it away; null when it cannot draw in three dimensions. */
function graphics(): string | null { const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return null; const e = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return name; }

export class App {
  client: Client | null = null; mode: State = 'laying'; private turn = 0; readonly settings: Settings; readonly controls = new Controls(); readonly input: BrowserInput; readonly menu: Menu; readonly loading = new Loading(); hud: Hud | null = null; /** Two fighters stand behind the pages. */ private parade: Parade | null = null; /** What lies behind the pages has to be drawn anew. */ private stale = false; /** Seconds since the last model was made in advance. */ private rested = 0; /** The bots of the match that begins next. */ private cast: Cast | null = null; private readonly sticks = new Sticks(); /** This page may look for controllers. */ private feels = 'getGamepads' in navigator; /** It shows the table. */ private tabled = false; /** Where the middle of the picture stands now. */ private mid: number | null = null; private memory = new Memory(() => localStorage); private way = new Way(() => sessionStorage); private pad: TouchPad | null = null; /** The player moves the buttons. */ private desk: Arranger | null = null; private stage = el('div', 'stage'); private view = el('canvas'); private pace = new Pace(); private quality: PictureName = 'medium'; private last = 0; private t = 0; private still = true; /** What the player has been told in this visit. */ private known = new Set<string>(); private touch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0; private wish: PictureName | null; /** What this page writes down for the case that it dies. */ private book: Logbook; /** The player knows why the picture is lighter. */ private told = false; private card = ''; /** Frames in a row that failed. */ private falls = 0; /** How often the graphics card has given up before the eyes of the player. */ private losses = 0; /** The graphics card has stopped. */ private gone = false; /** When somebody looked at this page again. */ private seen = -Infinity; private hall: Place | null = null; private signed = false;

  constructor(root: HTMLElement, wish: PictureName | null, book: Logbook) {
    track(window); this.settings = this.memory.load(); this.wish = wish; this.book = book; if (document.hidden) book.rest(true); this.view.id = 'view'; this.stage.append(this.view); const s = this.settings;
    const deeds = {
      play: () => void this.play(), fight: () => void this.fight(), pick: (side: number) => this.pick(side), stand: (side: number) => { const m = this.hall?.match; if (m) m.side = side; }, leave: () => this.home(), now: () => (this.client?.match ? 'match' as const : 'practice' as const), again: () => { this.client?.game.restart(); void this.play(); }, take: (id: string) => this.take(id), issued: () => !!this.client?.match?.issued, change: (c: Partial<Settings>) => this.change(c), side: () => { const m = this.client?.match; return m?.siege ? { team: m.me.team, other: m.me.wish > 0 && m.me.wish !== m.me.team, turn: () => { m.me.wish = m.me.wish > 0 && m.me.wish !== m.me.team ? m.me.team : 3 - m.me.team; } } : null; }, rest: () => { const m = this.client?.match, s = m?.siege; return m && s && s.stage !== 'warm' && m.phase === 'play' ? { left: s.rests[m.me.team - 1] ?? 0, asked: m.me.asks, alone: !m.takers.some((f) => f !== m.me && f.team === m.me.team), turn: () => { m.me.asks = !m.me.asks; } } : null; }, apply: () => { this.book.forgive(); this.losses = 0; void this.load(); }, reload: () => location.reload(), full: () => this.wide(), isFull: () => !!document.fullscreenElement, canFull: () => (this.touch || document.fullscreenEnabled) && !own(), town: () => this.town, travel: (id: string, back: Page) => void this.choose(id, back), meet: (code: string | null, mine: boolean) => void (code === null && mine ? this.open() : this.meet(code, mine)), part: () => { this.part(); this.menu.show('friend'); }, hall: () => this.look(), crowd: () => { const m = this.hall?.match; return m?.keeper && m.open && m.rules.mode !== 'together' ? { on: m.rules.bots > 0, soon: m.due, turn: () => { const roomFill = !m.rules.bots; this.change({ roomFill }); m.staff(rulesOf({ ...this.settings, roomMode: playOf(m.rules), roomFill }, true)!.bots); } } : null; }, share: ownAddress() ? () => this.share() : null, invite: invitation, signed: () => this.signed, signIn: (n: string, w: string) => this.signIn(n, w), signOut: () => { this.change({ ticket: '' }); this.lend(false); }, signal: (k: 'press' | 'hover') => this.client?.sound.signal(k), sample: () => this.client?.sound.tell('go'), arrange: (on: boolean) => this.arrange(on),
    };
    this.menu = new Menu(s, deeds, this.touch); this.input = new BrowserInput(window, document, this.stage, this.controls); if (s.ticket) void holds(s.ticket).then((yes) => { if (!yes) this.change({ ticket: '' }); this.lend(yes); }, () => {}); this.input.onStop = () => this.pause(); this.input.onKey = (k) => this.key(k); this.input.onUp = (k) => { if (actionOf(this.controls.keys, k) === 'words') this.hud?.talk.shut(true); }; this.input.onTable = (on) => { if (this.hud) this.hud.match.table = on; }; root.append(this.stage, this.menu.root, this.loading.root); this.change({});
    addEventListener('resize', () => this.fit()); addEventListener('pointerdown', () => this.client?.sound.start(), true); addEventListener('keydown', () => this.client?.sound.start(), true); document.addEventListener('visibilitychange', () => { this.client?.sound.sleep(document.hidden); this.book.rest(document.hidden); if (!document.hidden) this.seen = performance.now(); }); addEventListener('pagehide', (e) => { this.book.rest(true); if (!e.persisted) this.hall?.match?.leave(); }); addEventListener('pageshow', (e) => { if (e.persisted) this.book.rest(false); }); addEventListener('hashchange', () => this.follow()); addEventListener('beforeunload', (e) => { if (this.mode === 'play' && !this.touch) e.preventDefault(); });
    document.addEventListener('fullscreenchange', () => { this.guard(); this.menu.widened(); });
  }

  /** The town that is there. */
  private get town(): string { return this.client?.arena.map.meta.id ?? this.settings.map; }
  /** Covers everything with the picture of the town that comes, until it is ready. `what` is played there next. */
  private lay(town: string, what: Play | null, sides: readonly (readonly string[])[] = []): { on: () => boolean; tell: (key: TextKey, share: number) => void } {
    // files that are still on their way when something went wrong must not cover the message about it
    const turn = ++this.turn, on = (): boolean => this.turn === turn && this.mode === 'laying', tell = (key: TextKey, share: number): void => { if (!on()) return; if (this.gone) throw new Error('the graphics card has stopped'); this.book.step(`${key} ${Math.round(share * 100)} % ${town}`); this.loading.tell(key, share); }; this.gone = false; this.mode = 'laying'; this.menu.hide(); setLanguage(this.settings.language); this.loading.show(town, what, sides); tell('files', 0); return { on, tell };
  }
  /** Looks at the town for the first time, so that the graphics card has everything ready. */
  private async rouse(c: Client, tell: (key: TextKey, share: number) => void): Promise<void> { tell('warm', 0.92); await breathe(); this.scene(0); await breathe(); c.warm(); tell('warm', 1); await breathe(); this.scene(0); }
  /** What lies behind the pages: the town, and two fighters where nobody else plays. */
  private scene(dt: number): void {
    const c = this.client!, s = this.settings, { page, outfit } = this.menu, rack = page === 'rack', shot = shotOf(this.town, c.g.aspect, (this.t += calm() ? 0 : dt), page === 'side'), aim = rack && outfit.gap !== null ? midFor(outfit.front, outfit.gap, shot, c.g.aspect) : shot.mid, mid = (this.mid = this.mid === null || calm() ? aim : this.mid + (aim - this.mid) * damp(GLIDE, dt)), alone = this.hall?.match ? null : this.parade; if (alone) { const [a, b] = rack ? outfit.held : ['qasqyr', 'sunqar'] as const; alone.hold(0, a); alone.hold(1, b); } else this.parade?.clear(); c.scenery(shot, dt, mid, alone);
  }
  /** The first thing that a page does. Where even a light picture was too much, the player hears of that first. */
  async start(): Promise<void> { if (this.book.asks) await new Promise<void>((deed) => { this.trouble('died', '', { say: 'openLight', deed }); }); await this.load(); }
  /** Builds the game and its town. May be called again to change the quality. */
  async load(): Promise<void> {
    const { on, tell } = this.lay(this.settings.map, null); await breathe(); this.leave();
    const card = graphics(); if (card === null) { this.trouble('noWebgl'); return; } this.card = card; const { view } = this, { quality } = this.settings, { ease } = this.book; this.quality = eased(this.wish ?? (quality === 'auto' ? guessQuality({ gpu: card, touch: this.touch, cores: navigator.hardwareConcurrency || 4 }) : quality), ease); this.menu.loaded = ease ? null : quality;
    try {
      // whoever prevents this event asks the browser for the old card, which nobody here uses any more, and three.js does so
      view.addEventListener('webglcontextlost', (e) => { e.preventDefault = () => {}; if (this.view !== view) return; this.gone = true; if (this.client && this.mode !== 'laying') this.lost(); }, true);
      const g = new GameRenderer(view, { ...QUALITY[this.quality] }); this.grain(); this.pace.reset();
      const assets = await loadAssets(g, this.settings.map, import.meta.env.BASE_URL, tell).catch((e: unknown) => { throw offline(e); });
      tell('level', 0.82); await breathe(); await g.prepare(assets.map); g.setLevel(assets.map, assets.baked, assets.arrays); tell('level', 0.88); await breathe(); const s = this.settings, c = (this.client = new Client(g, assets, this.controls, kitOf(s.primary, s.sidearm))); this.hud = new Hud(c, assets.baked.radar, this.touch, this.trade(c)); this.parade = this.quality === 'lightest' ? null : new Parade(c.people); this.hud.root.hidden = true; this.stage.append(this.hud.root); this.lend(this.signed); if (this.touch) { this.pad = new TouchPad(this.controls, { pause: () => { this.input.stop(); this.pause(); }, rack: () => { if (c.match?.siege) this.stall(true); else this.rack(); }, issued: () => !!c.match?.issued, table: (on) => { this.hud!.match.table = on; }, next: (step) => c.watch.next(step), turn: () => c.watch.turn(), agree: () => { const m = c.match, a = m?.siege && askOf(m.siege, m); if (a) this.agree(a.what); }, task: () => this.task(c), near: this.hud.near, talk: { wheel: this.hud.talk.wheel, tap: () => { this.controls.hold(B.MARK, true); this.controls.hold(B.MARK, false); }, show: (laid) => { this.hud!.talk.show(laid); }, push: (x, y) => this.hud!.talk.push(x, y), drop: () => this.hud!.talk.drop(), shut: () => this.hud!.talk.shut(false) } }); this.pad.root.hidden = true; this.pad.arrange(s.pad); this.stage.append(this.pad.root); }
      c.onEvent = (e) => this.hud?.on(e); this.change({}); this.fit(); await this.rouse(c, tell);
    } catch (e) { console.error(e); if (this.gone) this.lost(); else this.trouble(e instanceof Offline ? this.missing : 'broken', e); return; }
    if (this.gone) { this.lost(); return; } if (!on()) return; this.rest(); if (this.book.fall && !this.book.asks && !this.told) this.menu.sorry = 'eased'; this.told = true; this.menu.show('main'); this.loading.hide(); const back = this.way.last(); if (back) void this.meet(back.code, false, back.mine); else this.follow();
  }
  /** Why files do not come, in words for the player. */
  private get missing(): TextKey { return hosted() ? 'noRight' : 'noFiles'; }
  /** Goes to another town; the graphics card keeps people, weapons and materials. Nothing changes if the town cannot be fetched. */
  private async travel(id: string, what: Play | null, sides: readonly (readonly string[])[] = []): Promise<boolean> {
    const c = this.client; if (!c || this.mode === 'laying') return false; if (this.mode === 'play') { this.input.stop(); this.leavePlay(); } const { on, tell } = this.lay(id, what, sides); await breathe(); let t: Town;
    try { t = await loadTown(id, import.meta.env.BASE_URL, tell); } catch (e) { console.warn(e); if (this.gone) this.lost(); else if (on()) { this.rest(); this.loading.hide(); } return false; }
    try {
      if (!on()) return false; tell('level', 0.6); await breathe(); await c.g.prepare(t.map); if (!on()) return false; c.g.setLevel(t.map, t.baked, c.arrays); tell('level', 0.8); await breathe(); const s = this.settings; c.move(t, kitOf(s.primary, s.sidearm)); c.paused = true; this.hud!.chart(t.baked.radar); this.change({ map: id }); this.still = true; await this.rouse(c, tell);
    } catch (e) { console.error(e); if (this.gone) this.lost(); else this.trouble('broken', e); return false; }
    if (this.gone) { this.lost(); return false; } if (!on()) return false; this.rest(); this.loading.hide(); return true;
  }
  /** Whoever keeps a room takes everybody along to another town. */
  private async choose(id: string, back: Page): Promise<void> { const h = this.hall, m = h?.match; if (id === this.town) this.menu.show(back); else if (h && m?.keeper) { m.move(id); await this.lead(h, m, id, { ...m.rules }); } }
  /** Goes to the town that was chosen, if another one is there. If it cannot be reached, everything stays as it was. */
  private async settle(what: Play): Promise<boolean> {
    const s = this.settings, was = this.town, { page } = this.menu, rules = rulesOf(s, false), cast = (this.cast = rules && castOf(rules, new Rng((Date.now() & 0xffffff) + 1))); if (s.map === was) return true; if (await this.travel(s.map, what, cast ? [[s.name || say('you'), ...cast.mates], cast.rivals] : [])) return true;
    if (this.mode === 'menu') { this.change({ map: was }); this.menu.sorry = this.missing; this.menu.show(page && page !== 'trouble' ? page : 'main'); } return false;
  }
  /** Goes with a room to another town: `rules` for the one who keeps it, the others follow. */
  private async lead(h: Place, m: Online, id: string, rules: Rules | null): Promise<void> {
    const link = m.release(), say = rules ? setInterval(() => m.move(id), 300) : 0; h.match = null; const own = m.all.filter((f) => f.team === m.me.team), there = await this.travel(id, playOf(rules ?? m.rules), [own, m.all.filter((f) => !own.includes(f))].map((l) => l.map(nameOf))); clearInterval(say); if (this.hall !== h) { link.leave(); return; }
    if (there) { h.since = performance.now() + (rules ? 0 : TREK * 1000); this.join(h, link, rules, m); } else { link.leave(); if (this.mode !== 'menu') return; this.back(this.client!); h.why = this.missing; } this.menu.show('room');
  }
  /** Throws away the town that was there. */
  private leave(): void {
    this.hall?.match?.leave(); this.hall = null; const old = this.client; this.client = null; old?.dispose(); this.hud?.root.remove(); this.pad?.root.remove(); this.hud = this.pad = this.parade = null; const fresh = el('canvas'); fresh.id = 'view'; this.view.replaceWith(fresh); this.view = fresh;
  }
  /** The town is there, and pages stand before it. */
  private rest(): void { this.mode = 'menu'; this.book.step(`menu ${this.town}`); }
  /** The graphics card stopped. The first time the game goes on at once with a lighter picture, after that it asks. If nobody looked, somebody else has needed the card, and the picture stays as it was. */
  private lost(away = false): void {
    if (document.hidden) { document.addEventListener('visibilitychange', () => this.lost(true), { once: true }); return; }
    const mine = !away && performance.now() - this.seen > BACK; if (mine) this.book.fell(); if (mine && this.losses++) { this.trouble('lost'); return; } if (mine) this.menu.sorry = 'eased'; this.input.stop(); document.documentElement.classList.remove('playing', 'loose'); void this.load();
  }
  /** `go`: what the button does, if it is not to load the page anew. */
  private trouble(key: TextKey, why: unknown = '', go?: { say: TextKey; deed: () => void }): void {
    if (this.mode === 'trouble') return; this.mode = 'trouble'; this.book.step('trouble'); this.hall?.match?.leave(); this.hall = null; this.input.stop(); document.documentElement.classList.remove('playing', 'loose'); this.loading.hide(); this.menu.trouble(key, [why instanceof Offline ? why.message : String(why), this.book.falls.map((f) => `${f.step} (${f.ease})`).join(' → '), this.card && `${this.card}, ${this.quality}`, `${innerWidth}×${innerHeight}×${Number(devicePixelRatio.toFixed(2))}`, /Version\/[\d.]+|Chrome\/\d+|Firefox\/\d+/.exec(navigator.userAgent)?.[0], /-([\w-]{8})\.js/.exec(import.meta.url)?.[1]].filter(Boolean).join(' · ').slice(0, 320), go);
  }

  // ---------------------------------------------------------------- between game and pages
  async play(): Promise<void> {
    const c = this.client, h = this.hall; if (!c || this.mode === 'play' || this.mode === 'laying' || (h && (!h.match?.open || h.match.full))) return; if (h?.match) { h.match.enter(); h.match.away = false; } this.mode = 'play'; this.book.step(`play ${this.town}`); c.ready(); c.sound.start(); c.paused = false; this.controls.clear(); if (this.still) { this.still = false; this.controls.yaw = c.game.spawnYaw; this.controls.pitch = 0; c.first.reset(); this.hud?.tip(this.known); }
    document.documentElement.classList.add('playing'); (document.activeElement as HTMLElement | null)?.blur(); this.menu.hide(); this.parade?.clear(); this.hud!.root.hidden = false; this.hud!.relabel(); if (this.pad) { this.pad.reset(); this.pad.root.hidden = false; }
    c.g.post.cut(); if (this.touch) { this.input.playing = true; if (!document.fullscreenElement && !own()) await this.full().catch(() => {}); } else await this.input.start();
  }
  private back(c: Client): void { const s = this.settings; for (const id of [s.sidearm, s.primary]) c.practice.give(id); c.begin(c.practice); this.still = true; }
  /** Begins what was chosen, in the town that was chosen. */
  private async fight(): Promise<void> {
    const s = this.settings; if (!this.client || this.mode !== 'menu') return;
    // a browser grants the whole screen only shortly after a tap, and a town may take longer to come
    if (this.touch && s.map !== this.town && !document.fullscreenElement && !own()) void this.full().catch(() => {}); if (!(await this.settle(s.mode))) return; if (kindFor(s.mode)) this.menu.show('side'); else this.pick(1);
  }
  /** Begins on this side; 0 leaves it to chance. */
  private pick(side: number): void {
    const s = this.settings, c = this.client, rules = rulesOf(s, false); if (!c || this.mode !== 'menu') return;
    if (rules) { c.begin(new Match(c.arena, kitOf(s.primary, s.sidearm), rules, (Date.now() & 0xffffff) + 1, c.nav, s.name, side || 1 + Math.round(Math.random()), this.cast)); this.still = true; } else if (c.game !== c.practice) this.back(c); void this.play();
  }
  // ---------------------------------------------------------------- a room with friends
  /** The address may name the room of a friend. */
  private follow(): void { const code = location.hash.slice(1); if (this.mode !== 'menu' || !isCode(code) || code === this.hall?.code) return; this.part(); this.menu.code = code; this.menu.show('friend'); }
  /** Remembers the room in case that the page is loaded anew, and puts it into the address, which can be sent to a friend. */
  private mark(code: string, mine = false): void { this.way.keep(code, mine); try { if (location.hash.slice(1) !== code) location.replace(`${location.href.split('#')[0]}#${code}`); } catch { /* the address is only a help */ } }
  /** Opens a new room in the town that was chosen for it. */
  private async open(): Promise<void> { if (await this.settle(this.settings.roomMode)) await this.meet(null, true); }
  /** Enters the room with this code, or opens it, a new one if there is no code. */
  private async meet(code: string | null, mine: boolean, again = false): Promise<void> {
    const c = this.client, s = this.settings; if (!c) return; this.part(); const h: Place = (this.hall = { code: code ?? '', mine, match: null, why: null, since: 0, again }); this.menu.show('room');
    try {
      const r = await meet(code, mine); if (this.hall !== h || this.client !== c) { r.link.leave(); return; } h.code = r.code; h.since = performance.now(); this.mark(r.code, mine || again); this.join(h, r.link, mine ? rulesOf(s, true) : null);
    } catch (e) { console.warn(e); if (this.hall !== h) return; const key = e instanceof RoomTrouble ? e.key : 'roomTrouble'; if (again && key === 'nobody') void this.meet(code, true); else h.why = key; }
  }
  /** Stands in the room, ready to come in. */
  private join(h: Place, link: Link, rules: Rules | null, before?: Online): void { const c = this.client!, s = this.settings; c.begin((h.match = new Online(c.arena, kitOf(s.primary, s.sidearm), { link, rules, before, name: s.name, seed: crypto.getRandomValues(new Uint32Array(1))[0]! & 0x7fffffff, nav: c.nav }))); this.still = true; }
  /** Leaves the room. */
  private part(): void { const m = this.hall?.match, c = this.client; if (this.hall) this.mark(''); this.hall = null; m?.leave(); if (m && c?.game === m) this.back(c); }
  /** Nobody has said how the room is played, so it is not open. */
  private hushed(h: Place): boolean { return !!h.match && !h.match.open && performance.now() - h.since > HUSH * 1000; }
  /** What the pages tell about the room. */
  private look(): Hall | null {
    const h = this.hall, m = h?.match; if (!h) return null; const open = !!m?.open; return { code: h.code, mine: h.mine, why: h.why, state: h.why ? 'failed' : open ? 'open' : this.hushed(h) ? 'empty' : 'going', rules: m && open ? { ...m.rules } : null, keeper: !!m?.keeper, full: !!m?.full, warm: m?.siege?.stage === 'warm', people: m ? [{ name: this.settings.name, here: !m.absent, me: true, side: m.absent ? m.side : m.me.team, ready: m.me.ready }, ...m.guests.map((g) => ({ ...g, me: false }))] : [] };
  }
  /** Gives a friend the address of the room. */
  private async share(): Promise<boolean> { const url = `${location.origin}${location.pathname}#${this.hall?.code ?? ''}`; if (this.touch && navigator.share) { await navigator.share({ title: 'ҚАМАЛ', url }); return false; } await navigator.clipboard.writeText(url); return true; }

  /** Back to the first page. */
  private home(): void { const c = this.client; if (!c || this.mode !== 'pause') return; if (this.hall) this.part(); else if (c.match) this.back(c); this.still = true; this.rest(); this.menu.show('main'); }
  private leavePlay(): void { const m = this.hall?.match; this.sticks.rest(this.controls); this.stall(false); this.hud?.talk.shut(false); this.mode = 'pause'; this.hud?.talk.quit(); this.client!.paused = !m; if (m) m.away = true; this.controls.clear(); document.documentElement.classList.remove('playing', 'loose'); this.hud!.root.hidden = true; if (this.pad) this.pad.root.hidden = true; }
  private pause(): void { if (this.mode !== 'play') return; this.leavePlay(); this.menu.show('pause'); }
  /** The display and the buttons as in the game; the player can move the buttons. */
  private arrange(on: boolean): void {
    this.desk?.root.remove(); this.desk = null; const { pad, hud } = this; if (!pad || !hud) return; pad.root.hidden = hud.root.hidden = !on; hud.root.classList.toggle('quiet', on); pad.edit(on); if (!on) return;
    if (this.mode === 'menu') hud.frame(1 / 30); this.desk = new Arranger(pad, this.settings.pad, { save: (l) => this.change({ pad: l }), done: () => this.menu.show('settings'), signal: (k) => this.client?.sound.signal(k) }); this.stage.append(this.desk.root); this.desk.fit();
  }
  // ---------------------------------------------------------------- the stall
  private trade(c: Client): HudDeeds {
    return {
      buy: (id) => !!c.match?.buy(c.match.me, id), sell: (id) => !!c.match?.sell(c.match.me, id), gift: (o, id) => !!c.match?.gift(c.match.me, o, id), loadout: () => this.settings.loadout, ready: () => { if (c.match) c.match.me.ready = true; this.stall(false); }, stall: (on) => this.stall(on), signal: (k) => c.sound.signal(k), call: (what, site) => { c.match?.call(c.match.me, what, site); },
      // on a phone the keys to write with need all the room that there is
      writes: (on) => { const { pad } = this; if (!pad) return; pad.reset(); this.controls.clear(); pad.root.hidden = on || this.mode !== 'play'; },
      // whoever takes what they hold already looks at it
      take: (code) => { if (codeOf(inHand(c.game.arms).w) !== code) this.controls.select(code); else { this.controls.hold(B.INSPECT, true); this.controls.hold(B.INSPECT, false); } },
    };
  }
  /** Opens or closes the stall over the game, which goes on. */
  private stall(on: boolean): void {
    const { hud, pad } = this, m = this.client?.match; if (!hud || on === hud.stall.open || this.mode !== 'play' || (on && !m?.siege?.sells(m.me))) return; if (on) hud.stall.show(m!, m!.me); else hud.stall.hide(); document.documentElement.classList.toggle('loose', on);
    if (pad) { pad.reset(); this.controls.clear(); pad.root.hidden = on; } else void this.input.free(on);
  }
  /** Keys that belong to the display and not to the simulation. */
  private key(code: string): boolean {
    const { hud } = this, m = this.client?.match, a = actionOf(this.controls.keys, code); if (!hud) return false; if (hud.stall.open) return hud.stall.key(code); if (hud.talk.key(code)) return true;
    switch (a) {
      case 'words': return hud.talk.show(); case 'all': case 'own': return hud.talk.write(a === 'all'); case 'ready': case 'rest': return this.agree(a);
      case 'kit': case 'again': if (!m?.siege?.sells(m.me)) return false; hud.stall.quick(m, a); return true;
      case 'stall': if (m?.siege) this.stall(true); else this.rack(); return true;
      case 'hand': this.change({ hand: this.settings.hand === 'left' ? 'right' : 'left' }); return true;
      default: return false;
    }
  }
  /** In full screen a browser may leave keys such as Ctrl+W to the game. */
  private guard(): void { const k = (navigator as { keyboard?: KeyboardLock }).keyboard; this.input.keysLocked = false; if (!document.fullscreenElement) k?.unlock?.(); else void k?.lock?.([...new Set(['ControlLeft', ...ACTIONS.flatMap((a) => this.controls.keys[a])])].filter((c) => !/^(Mouse|Alt|Tab)/.test(c))).then(() => { this.input.keysLocked = true; }, () => {}); }
  /** The player needs no more time before the match, before a round or in the break, or a timeout suits them. False when nobody waits for that. */
  private agree(what: Ask['what']): boolean { const m = this.client?.match, s = m?.siege; if (!m || !s) return false; if (what === 'rest') { if (askOf(s, m)?.what !== 'rest') return false; m.me.asks = true; } else { if (!(s.still || s.stage === 'warm') || m.me.ready) return false; m.me.ready = true; } this.client!.sound.signal('press'); return true; }
  /** What fingers could do in a match. */
  private task(c: Client): Task | null {
    const m = c.match, s = m?.siege; if (!m) return null; if (!s) return { ...IDLE, out: m.me.dead > 0, talks: m.speaks(m.me) }; const f = m.me, may = f.works ? s.job?.what ?? s.may(f) : s.may(f), thing = may || s.done ? null : m.near(f), sells = s.sells(f), out = f.dead > 0, ask = askOf(s, m);
    return { may: may ?? (thing ? 'take' : null), thing: thing?.w?.id ?? null, lays: out ? null : s.bomb.by === f && s.stage === 'hunt' ? 'bomb' : sells && s.stage !== 'warm' && inHand(f.arms).w.slot === 1 ? 'gun' : null, out, choice: c.watch.choice, sells, siege: true, ask: ask?.aside || !this.hud?.speaks ? ask : null, talks: m.speaks(f) };
  }
  private rack(): void { if (this.mode !== 'play' || this.client?.match?.issued) return; this.input.stop(); this.leavePlay(); this.menu.show('pause'); this.menu.show('rack'); }
  private take(id: string): void { const c = this.client; if (!c) return; c.game.give(id); c.sound.weapon(id); this.change(weapon(id).slot === 1 ? { primary: id } : { sidearm: id }); }
  /** The same on a wish: false if it is refused. Some apps that show the page do not even answer. */
  private async wide(): Promise<boolean> { const want = !document.fullscreenElement; await Promise.race([this.full().catch(() => {}), new Promise((r) => setTimeout(r, 900))]); return !!document.fullscreenElement === want; }
  private async full(): Promise<void> { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (this.touch) await (screen.orientation as { lock?(o: string): Promise<void> }).lock?.('landscape').catch(() => {}); } }
  private async signIn(name: string, word: string): Promise<boolean> { const ticket = await enter(name, word); if (ticket) { this.change({ ticket }); this.lend(true); } return !!ticket; }
  private lend(on: boolean): void { this.signed = on; if (this.client) this.client.helper = on ? new Helper(crypto.getRandomValues(new Uint32Array(1))[0]! & 0x7fffffff) : null; }
  /** Takes over new settings and keeps them. */
  private change(n: Partial<Settings>): void {
    const s = Object.assign(this.settings, n), c = this.client; this.memory.save(s); this.controls.sensitivity = s.sensitivity; this.controls.scoped = s.scoped; this.controls.invertY = s.invertY; if (this.controls.keys !== s.keys) { this.controls.keys = s.keys; setKeys(s.keys); if (document.fullscreenElement) this.guard(); } this.hud?.dress(s); if (n.pad) this.pad?.arrange(s.pad); if (c) { c.sound.levels = { master: s.master, effects: s.effects, ambience: s.ambience, music: s.music, voice: s.voice }; c.first.calm = s.calm; c.first.hold(s.hand === 'left', this.mode === 'play'); if (n.brightness !== undefined || !Object.keys(n).length) c.g.setBrightness(s.brightness); if (this.mode === 'pause' && (n.brightness !== undefined || n.hand)) c.draw(); }
  }
  /** Between which limits the pace looks for the best picture. A phone begins below its best. */
  private grain(): void { const [least, most] = finest(this.quality, innerWidth, innerHeight, devicePixelRatio || 1); this.pace.range(least, most, this.touch ? least + (most - least) * 0.6 : most); }
  private fit(): void { const c = this.client; if (!c) return; this.grain(); const k = this.pace.scale; c.g.stretch = (devicePixelRatio || 1) / k; c.g.setSize(innerWidth * k, innerHeight * k); this.stale = true; this.menu.fit(); this.desk?.fit(); if (this.mode === 'pause') c.draw(); }

  /** A controller works everywhere: in the game, over the stall and on the pages. */
  private pads(dt: number): void {
    let all: readonly (PadLike | null)[] = []; if (this.feels) try { all = navigator.getGamepads(); } catch { this.feels = false; /* a page in which this one stands does not allow it */ }
    const { sticks: s, menu, hud } = this, keys = s.read(all), m = this.client?.match, stall = this.mode === 'play' && !!hud?.stall.open, way = this.mode === 'play' && !stall ? null : s.step(dt), on = (k: PadKey): boolean => keys.includes(k); if (!s.there) return;
    if (stall) { s.rest(this.controls); const { root } = hud.stall, at = document.activeElement; if (way) walk(root, way); if (on('a') && at instanceof HTMLElement && root.contains(at)) at.click(); if (on('b') || on('menu')) this.stall(false); return; }
    if (this.mode !== 'play') { if (way) menu.step(way); if (on('a')) menu.press(); if (on('b') || (on('menu') && this.mode === 'pause')) menu.back(); return; }
    s.play(this.controls, dt); if (hud && (on('view') || (this.tabled && !s.has('view')))) hud.match.table = this.tabled = s.has('view'); if (on('menu')) { this.input.stop(); this.pause(); } else if (on('up')) { if (!m?.siege) this.rack(); else if (m.siege.sells(m.me)) this.stall(true); else if (!this.agree('ready')) this.agree('rest'); }
  }

  // ---------------------------------------------------------------- the loop
  run(): void { const step = (now: number): void => { requestAnimationFrame(step); const dt = Math.min(0.25, Math.max(0, (now - this.last) / 1000)); if (this.mode === 'menu' && dt < 1 / 33) return; this.last = now; try { this.frame(dt); this.falls = 0; } catch (e) { console.error(e); if (++this.falls > 4) this.trouble('broken', e); } }; requestAnimationFrame(step); }
  frame(dt: number): void {
    const c = this.client, h = this.hall; this.book.beat(); if (!c || this.mode === 'laying' || this.mode === 'trouble') return; this.pads(dt); if (h?.match?.abroad) { void this.lead(h, h.match, h.match.abroad, null); return; } if (h?.again && this.hushed(h)) void this.meet(h.code, true); const m = this.hall?.match; c.sound.tune = this.mode === 'menu'; this.menu.look(); if (this.mode === 'play') { if (this.pace.push(dt)) this.fit(); this.input.frame(dt); c.frame(dt); this.hud!.frame(dt); this.pad?.frame(); return; }
    // in a room time stands still for nobody
    if (this.mode === 'pause') { const rack = this.menu.page === 'rack'; if (!m) c.sound.frame(dt); else { if (rack) c.advance(dt); else c.frame(dt); this.hud!.frame(dt); } if (rack || !m) this.menu.gallery.work(); return; }
    const { page } = this.menu; if ((this.rested += dt) > 0.12 && page !== 'rack') { this.rested = 0; c.stock(); }
    // a page that hides the town needs no new pictures of it
    if (document.hidden || (page === 'rack' && this.menu.gallery.work()) || !(page === 'main' || page === 'side' || page === 'rack' || page === 'room' || this.desk || this.stale)) { c.pass(dt); return; } this.stale = false; this.scene(dt);
  }
}
/** The files could not be fetched. */
class Offline extends Error {}
const offline = (e: unknown): unknown => (e instanceof TypeError || /\d{3}$/.test((e as Error).message) ? new Offline((e as Error).message) : e);
