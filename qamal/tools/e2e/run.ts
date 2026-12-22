/**
 * Plays the built game in headless Chromium the way a person does: with keys and mouse, with fingers, against bots, and
 * where things go wrong, all at the same time. Usage: node tools/e2e/run.ts [folder for pictures] [keys | fingers |
 * bots | trouble]. Draws in software, so the picture is small and only what happens is judged, not the speed.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { build, preview } from 'vite';
const require = createRequire(import.meta.url);
type Value = string | number | boolean | null | undefined;
interface Finger { x: number; y: number; id: number }
/** Strips of the screen that a notch, rounded corners or the bar of an app may cover. */
interface Edges { left: number; top: number; right: number; bottom: number }
interface Page {
  on(e: 'console', f: (m: { text(): string; type(): string }) => void): void; on(e: 'pageerror', f: (e: Error) => void): void; goto(u: string): Promise<unknown>; evaluate<T>(f: string): Promise<T>; waitForFunction(f: string, a: undefined, o: { timeout: number }): Promise<unknown>;
  click(s: string): Promise<void>; textContent(s: string): Promise<string | null>; screenshot(o: { path: string }): Promise<unknown>; waitForTimeout(ms: number): Promise<void>; keyboard: { down(k: string): Promise<void>; up(k: string): Promise<void>; press(k: string): Promise<void> }; mouse: { down(o?: object): Promise<void>; up(o?: object): Promise<void> };
  close(): Promise<void>; route(u: string, f: (r: { fulfill(o: { status: number; body: string }): Promise<void> }) => Promise<void>): Promise<void>; unroute(u: string): Promise<void>; addInitScript(f: string): Promise<void>;
  context(): { newCDPSession(p: Page): Promise<{ send(m: 'Input.dispatchTouchEvent', o: { type: 'touchStart' | 'touchMove' | 'touchEnd'; touchPoints: Finger[] }): Promise<unknown>; send(m: 'Emulation.setSafeAreaInsetsOverride', o: { insets: Edges }): Promise<unknown> }> };
}
interface Browser { newPage(o: object): Promise<Page>; close(): Promise<void> }
let chromium: { launch(o: object): Promise<Browser> }; try { ({ chromium } = require('playwright') as { chromium: typeof chromium }); } catch { console.error('This check needs Playwright: npm install --no-save playwright && npx playwright install chromium'); process.exit(2); }

const [out, only] = process.argv.slice(2); if (out) mkdirSync(out, { recursive: true }); const begun = Date.now(), clock = (): string => `${((Date.now() - begun) / 1000).toFixed(0).padStart(3)} s`; let failed = 0;

/** One visitor with a page of their own. */
class Visitor {
  readonly page: Page; readonly name: string; readonly wrong: string[] = [];
  constructor(page: Page, name: string) { this.page = page; this.name = name; page.on('console', (m) => { if (m.type() === 'error') this.wrong.push(m.text().slice(0, 400)); }); page.on('pageerror', (e) => this.wrong.push(`${e.message}\n${e.stack?.split('\n').slice(0, 4).join('\n')}`)); }
  say(ok: boolean, what: string, more: Value = ''): void { if (!ok) failed++; console.log(`${clock()}  ${ok ? 'ok  ' : 'FAIL'}  ${this.name}: ${what}${ok || more === '' ? '' : `: ${more}`}`); }
  ask<T extends Value>(f: string): Promise<T> { return this.page.evaluate<T>(f); }
  async until(what: string, f: string, sec = 15): Promise<void> { const ok = await this.page.waitForFunction(f, undefined, { timeout: sec * 1000 }).then(() => true, () => false); this.say(ok, what, ok ? '' : `still ${await this.ask<string>('JSON.stringify([app.mode, app.menu.page])')}`); }
  async shot(name: string): Promise<void> { if (out) await this.page.screenshot({ path: join(out, `${this.name}-${name}.png`) }); }
  /** Opens the game and waits for the first page. */
  async arrive(base: string): Promise<void> {
    await this.page.goto(`${base}/?test&quality=low`); await this.until('the wall says how far loading is, in Kazakh', "document.querySelector('.laying p')?.textContent.length > 3 && document.documentElement.lang === 'kk'"); await this.shot('1-loading');
    await this.until('the town loads and the first page opens', "document.querySelector('.go')?.textContent === 'Боттармен ойнау'", 120); await this.page.waitForTimeout(1200); await this.shot('2-first-page');
    // a jump is over in 0.7 s, which may be less than two looks at a slow picture, so jumps are counted
    await this.ask('(() => { const g = qamal.game, emit = g.emit; window.jumps = 0; g.emit = (e) => { if (e.type === "jump") window.jumps++; emit(e); }; return 1; })()');
  }
  /** `calm`: nothing may go wrong in the browser's own opinion either. The page is closed at the end, or it would go on playing and take the time of the others. */
  async play(scenario: (v: Visitor) => Promise<void>, calm: boolean): Promise<void> { try { await scenario(this); } catch (e) { this.say(false, 'the check itself', (e as Error).message); } if (calm) this.say(this.wrong.length === 0, 'the browser has nothing to complain about', this.wrong.join('\n')); await this.page.close(); }
}
/** A phone plays at 48000 Hz unless it is asked for something else; a computer without a sound card says 44100. */
const PHONE_SOUND = '(() => { const A = AudioContext; window.AudioContext = class extends A { constructor(o) { super({ sampleRate: 48000, ...o }); } }; })()';
const EDGES: Edges = { left: 50, top: 40, right: 50, bottom: 21 };
/** Names what reaches into those strips; the glazed plates do so on purpose, but not what is written on them. */
const COVERED = `(() => {
  const e = ${JSON.stringify(EDGES)}, name = { className: 'the name on the wall', getBoundingClientRect: () => app.wall.name, getClientRects: () => (app.wall.canvas.hidden ? [] : [1]) };
  return [name, ...document.querySelectorAll('.menu, .rack, .map canvas, .map p, .score div, .health > *, .ammo > *, .tips, .belt.shown, .feed li > *, .board, .pad button:not(.b-table)')].filter((p) => p.getClientRects().length).filter((p) => { const r = p.getBoundingClientRect(); return r.left < e.left - 0.5 || r.top < e.top - 0.5 || r.right > innerWidth - e.right + 0.5 || r.bottom > innerHeight - e.bottom + 0.5; }).map((p) => p.className || p.tagName + ' of ' + p.parentElement.className).join(', ');
})()`;
/** Names the parts of the display and the buttons that lie on each other. */
const CROWDED = `(() => {
  const on = [...document.querySelectorAll('.hud .plate, .hud .hint, .hud .tips, .hud .news, .hud .feed li, .hud .told, .hud .board, .pad button:not(.b-table)')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible' && !e.matches('.belt:not(.shown)')).map((e) => [e.className, e.getBoundingClientRect()]);
  return on.flatMap(([n, a], i) => on.slice(0, i).filter(([, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(([m]) => m + ' and ' + n)).join('; ');
})()`;
const PLACE = 'qamal.game.player.pos.x + 7 * qamal.game.player.pos.y', STILL = 'Math.hypot(qamal.game.player.vel.x, qamal.game.player.vel.y) < 1', NAME = "document.querySelector('.ammo span').textContent";

/** `act` brings `sel` into view, and nothing may lie on anything then. The page itself watches for it, because some parts are gone before one can ask. */
const apart = async (v: Visitor, what: string, sel: string, act: () => Promise<unknown>): Promise<void> => {
  await v.ask(`(window.crowd = null, (function look() { if (document.querySelector('${sel}')?.hidden === false) window.crowd = ${CROWDED}; else requestAnimationFrame(look); })(), 1)`);
  await act(); await v.until(what, 'window.crowd !== null'); const on = await v.ask<string>('window.crowd'); v.say(!on, 'and no part of the display lies on another', on);
};

const clear = async (v: Visitor, where: string): Promise<void> => { const on = await v.ask<string>(COVERED); v.say(!on, `the edges of the phone cover nothing ${where}`, on); };

async function keys(v: Visitor): Promise<void> {
  const { page } = v, programs = await v.ask<number>('qamal.g.r.info.programs.length');
  await apart(v, 'a click on “Жаттығу” leads to the first steps', '.tips', () => page.click('[data-to=practice]')); await v.until('the game runs', "app.mode === 'play' && !document.querySelector('.hud').hidden && document.querySelector('.menu').hidden"); await v.until('the pointer belongs to the game', 'app.input.locked'); await v.until('sound is on', "qamal.sound.mixer?.ctx.state === 'running'"); await page.waitForTimeout(1200); await v.shot('3-start');
  const at = await v.ask<number>(PLACE); await page.keyboard.down('KeyW'); await v.until('W walks', `Math.abs(${PLACE} - ${at}) > 150`); await page.keyboard.up('KeyW'); await v.until('and stops when the key is up', STILL);
  // what headless Chromium itself reports about a locked pointer cancels out, so the page is told directly
  const yaw = await v.ask<number>('qamal.controls.yaw'); await v.ask("(dispatchEvent(new MouseEvent('mousemove', { movementX: 0 })), dispatchEvent(new MouseEvent('mousemove', { movementX: 90, movementY: 0 })), 1)"); await v.until('the mouse turns the view', `Math.abs(qamal.controls.yaw - ${yaw}) > 1`); await page.keyboard.press('Space'); await v.until('Space jumps', 'window.jumps === 1'); await v.until('and the player lands again', 'qamal.game.player.onGround');

  // stand in front of a dummy; only this is done from outside. Headless Chromium moves a locked pointer when a button goes down, so aim after that
  const aim = (): Promise<number> => v.ask<number>(`(() => { const q = qamal, g = q.game, d = g.dummies.find((x) => !x.spot.to && x.spot.x === 110), e = { x: d.pos.x - 190, y: d.pos.y - 20, z: d.pos.z + 1 }; Object.assign(g.player.pos, e); Object.assign(g.player.vel, { x: 0, y: 0, z: 0 }); q.controls.yaw = Math.atan2(20, 190) * 57.29578; q.controls.pitch = Math.atan2(65 - 50, 190) * 57.29578; q.first.reset(); return 1; })()`); await aim(); await page.waitForTimeout(500);
  await v.ask('(window.loud = 0, window.ear = setInterval(() => { window.loud = Math.max(window.loud, qamal.sound.mixer.level); }, 15), 1)'); await page.mouse.down(); await aim(); await v.until('the left button fires and hits', 'qamal.game.stats.hits > 0 && qamal.game.stats.kills > 0'); await v.shot('4-firing'); await page.mouse.up(); await page.waitForTimeout(200);
  v.say((await v.ask<number>('window.loud')) > 0.1, 'the shots can be heard', await v.ask<number>('window.loud')); v.say(/\d.*%/.test((await page.textContent('.score')) ?? ''), 'the score shows the accuracy', await page.textContent('.score')); const mag = await v.ask<number>('qamal.game.arms.items[0].mag'); v.say(mag < 30 && (await page.textContent('.ammo b')) === String(mag), 'the display counts the rounds', mag);
  await page.keyboard.press('KeyR'); await v.until('R reloads', 'qamal.game.arms.items[0].mag === 30'); await apart(v, '2 lists the three weapons', '.belt.shown', () => page.keyboard.press('Digit2')); await v.until('and takes the pistol', `${NAME} === 'TULKI'`); await page.keyboard.press('KeyQ'); await v.until('Q takes the weapon before', `${NAME} === 'QASQYR-762'`);

  await page.keyboard.press('KeyB'); await v.until('B opens the rack and gives the pointer back', "app.menu.page === 'rack' && !document.pointerLockElement"); await v.until('the drawings are there', "[...document.querySelectorAll('.gun canvas')].every((c) => c.width > 9)", 20); await v.shot('5-rack');
  await page.click('.gun[data-id=naizagai]'); v.say((await page.textContent('.title h2')) === 'NAIZAGAI', 'a click takes a weapon and tells about it'); await page.keyboard.press('KeyB'); await v.until('B leads back into the game', `app.mode === 'play' && ${NAME} === 'NAIZAGAI'`); await v.until('the pointer comes back', 'app.input.locked'); await v.until('the rifle is ready', "qamal.game.arms.phase === 'ready'");
  await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await v.until('the right button looks through the scope', "!document.querySelector('.lens').hidden"); await v.shot('6-scope'); await page.mouse.down(); await page.mouse.up(); await v.until('the rifle fires', 'qamal.game.arms.items[0].mag === 4');

  await v.ask('(document.exitPointerLock(), 1)'); await v.until('leaving the pointer pauses', "app.mode === 'pause' && app.menu.page === 'pause' && qamal.paused"); const t = await v.ask<number>('qamal.game.time'); await page.waitForTimeout(400); v.say((await v.ask<number>('qamal.game.time')) === t, 'time stands still in the pause'); await v.shot('7-pause');
  await page.click('[data-to=settings]'); await page.click('.choice button:nth-child(3)'); await v.until('another language changes every word at once', "document.querySelector('.title h2').textContent === 'Settings' && document.documentElement.lang === 'en'"); await v.shot('8-settings'); await page.keyboard.press('Escape'); await v.until('Escape goes back', "app.menu.page === 'pause' && document.querySelector('.go').textContent === 'Continue'");
  v.say((await v.ask<string>("JSON.parse(localStorage.getItem('qamal.settings')).language + JSON.parse(localStorage.getItem('qamal.settings')).primary")) === 'ennaizagai', 'language and weapon are kept for the next visit'); await page.click('[data-to=again]'); await v.until('“Start over” clears the score', "app.mode === 'play' && qamal.game.stats.shots === 0");
  const now = await v.ask<number>('qamal.g.r.info.programs.length'); v.say(now === programs, 'nothing had to be prepared for the graphics card while playing', `${now - programs} programs more: ${await v.ask<string>(`qamal.g.r.info.programs.slice(${programs}).map((p) => p.name || p.cacheKey.slice(0, 80)).join(' | ')`)}`);
}

async function fingers(v: Visitor): Promise<void> {
  const { page } = v, hand = await page.context().newCDPSession(page), on = new Map<number, Finger>(), all = (): Finger[] => [...on.values()];
  const down = async (id: number, x: number, y: number): Promise<void> => { on.set(id, { id, x, y }); await hand.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: all() }); }, move = async (id: number, x: number, y: number): Promise<void> => { on.set(id, { id, x, y }); await hand.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: all() }); }, up = async (id: number): Promise<void> => { on.delete(id); await hand.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: all() }); };
  const middle = (s: string): Promise<[number, number]> => page.evaluate<[number, number]>(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`), press = async (id: number, s: string): Promise<void> => { const [x, y] = await middle(s); await down(id, x, y); }, tap = async (s: string): Promise<void> => { await press(1, s); await up(1); };
  v.say(!(await v.ask<boolean>("!!document.querySelector('.keys') || /null|undefined/.test(document.querySelector('.menu').textContent)")), 'the first page speaks of no keys'); await clear(v, 'on the first page'); await apart(v, 'a tap on “Жаттығу” leads to the first steps', '.tips', () => tap('[data-to=practice]')); await v.until('stick and buttons are there', "app.mode === 'play' && !document.querySelector('.pad').hidden"); await page.waitForTimeout(1500); await v.shot('3-start');
  await clear(v, 'in the game'); const at = await v.ask<number>(PLACE), yaw = await v.ask<number>('qamal.controls.yaw'); await down(1, 120, 260); await move(1, 120, 215); await v.until('the left thumb walks', `Math.abs(${PLACE} - ${at}) > 150`); await down(2, 460, 150); await move(2, 500, 152); await v.until('the right one turns the view meanwhile', `Math.abs(qamal.controls.yaw - ${yaw}) > 3 && !(${STILL})`); await v.shot('4-walking'); await up(2); await up(1); await v.until('and all stops without fingers', STILL);
  await press(1, '.b-fire'); await v.until('the big button fires as long as it is held', 'qamal.game.stats.shots > 2'); await up(1); await page.waitForTimeout(300); const shots = await v.ask<number>('qamal.game.stats.shots'); await page.waitForTimeout(400); v.say((await v.ask<number>('qamal.game.stats.shots')) === shots, 'and no longer');
  await press(1, '.b-jump'); await v.until('the arrow up jumps', 'window.jumps === 1'); await up(1); await v.until('and the player lands', 'qamal.game.player.onGround'); await tap('.b-duck'); await v.until('the arrow down crouches', 'qamal.game.player.duck > 0.9'); await tap('.b-duck'); await v.until('and stands up again', 'qamal.game.player.duck < 0.1');
  await tap('.b-reload'); await v.until('the round arrow reloads', 'qamal.game.arms.items[0].mag === 30'); await apart(v, 'the two arrows name another weapon', '.belt.shown', () => tap('.b-swap')); await v.until('and change to it', `${NAME} === 'TULKI'`);
  await tap('.b-rack'); await v.until('the rack opens', "app.menu.page === 'rack' && document.querySelector('.pad').hidden"); await tap('.gun[data-id=ayu]'); await v.until('a tap takes a weapon', "document.querySelector('.title h2').textContent === 'AYU-12'"); await clear(v, 'in front of the rack'); await v.shot('5-rack'); await tap('.go'); await v.until('and gives the weapon', `app.mode === 'play' && ${NAME} === 'AYU-12'`);
  await tap('.b-pause'); await v.until('the two bars pause and the town stays in sight', "app.mode === 'pause' && app.menu.page === 'pause' && app.wall.open === 1"); await v.shot('6-pause'); await tap('.go'); await v.until('a tap goes on', "app.mode === 'play'");
  // the graphics card of a phone may give up; with a quality of its own choice the game starts again with less
  await v.ask("(app.wish = null, app.settings.quality = 'auto', app.quality = 'medium', qamal.g.r.forceContextLoss(), 1)"); await v.until('a graphics card that gives up gets an easier picture', "app.mode === 'menu' && app.quality === 'low' && app.menu.page === 'main'", 60);
}

/** Puts the player before somebody of the other side, `far` HU away in the open, looking at them. */
const FACE = (far: number): string => `(() => { const q = qamal, m = q.match, p = m.player, f = m.people.filter((x) => x.team !== m.me.team && x.dead <= 0).find((x) => { for (let a = 0; a < 6.28; a += 0.2) { const o = x.player.pos, e = { x: o.x + ${far} * Math.cos(a), y: o.y + ${far} * Math.sin(a), z: o.z + 64 }; const n = m.nav.find({ ...e, z: o.z }, 20), z = n && m.nav.height(n, e.x, e.y); if (n && Math.abs(z - o.z) < 20 && e.x > n.x0 && e.x < n.x1 && e.y > n.y0 && e.y < n.y1 && m.world.visible(e, { ...o, z: o.z + 50 })) { Object.assign(p.pos, { x: e.x, y: e.y, z: z + 1 }); return true; } } return false; }); if (!f) return 0; Object.assign(p.vel, { x: 0, y: 0, z: 0 }); const o = f.player.pos; q.controls.yaw = Math.atan2(o.y - p.pos.y, o.x - p.pos.x) * 57.29578; q.controls.pitch = Math.atan2(64 - 44, ${far}) * 57.29578; q.first.reset(); return f.id; })()`;
async function bots(v: Visitor): Promise<void> {
  const { page } = v, programs = await v.ask<number>('qamal.g.r.info.programs.length'), rules = 'JSON.stringify([qamal.match?.rules.mode, qamal.match?.people.length, qamal.match?.rules.level])'; await page.click('[data-to=bots]'); await v.until('“Боттармен ойнау” asks how', "app.menu.page === 'bots'");
  await page.click('.choice button:nth-child(2)'); await v.ask("(() => { const i = document.querySelector('input[type=range]'); i.value = 5; i.dispatchEvent(new Event('input')); return 1; })()"); await page.click('.settings .choice:last-child button:nth-child(3)'); await v.shot('3-choice'); await page.click('.go'); await v.until('the match begins as it was chosen', `app.mode === 'play' && ${rules} === '["teams",5,2]'`); await v.until('the pointer belongs to the game', 'app.input.locked');
  const spots = 'JSON.stringify(qamal.match.people.map((f) => Math.round(f.player.pos.x + 7 * f.player.pos.y)))', at = await v.ask<string>(spots); await v.until('everybody sets out', `(() => { const a = ${at}, b = JSON.parse(${spots}); return b.every((n, i) => Math.abs(n - a[i]) > 100); })()`); v.say(/Біздің жақ/.test((await page.textContent('.score')) ?? ''), 'the score names the two sides', await page.textContent('.score'));
  // both stand still for a moment, so that a slow picture is no matter; the shots are the player's own
  await v.ask('(qamal.match.asleep = true, qamal.match.me.safe = 99, 1)'); const foe = await v.ask<number>(FACE(150)); v.say(foe > 0, 'there is a place in front of somebody'); await page.mouse.down(); await v.ask<number>(FACE(150)); await v.until('the player brings one down', 'qamal.match.me.kills > 0'); await page.mouse.up(); await v.until('and is told so', "document.querySelector('.feed .mine') && !document.querySelector('.told').hidden"); await v.shot('4-one-down'); const on = await v.ask<string>(CROWDED); v.say(!on, 'no part of the display lies on another', on);
  await page.keyboard.down('Tab'); await v.until('Tab shows the table', "document.querySelectorAll('.board:not([hidden]) tbody tr').length === 6"); await v.shot('5-table'); await page.keyboard.up('Tab'); await v.until('as long as it is held', "document.querySelector('.board').hidden");
  let down = false; await v.ask('(qamal.match.asleep = false, 1)'); for (let i = 0; i < 6 && !down; i++) { await v.ask('(qamal.match.me.safe = 0, qamal.match.me.hp = 1, 1)'); await v.ask<number>(FACE(260)); down = await page.waitForFunction('qamal.match.dead > 0', undefined, { timeout: 4000 }).then(() => true, () => false); } v.say(down, 'a bot brings the player down'); await v.until('and the display says who it was', "/құлатты/.test(document.querySelector('.board h2')?.textContent ?? '') || qamal.match.dead <= 0"); await v.shot('6-down'); await v.until('soon the player is back with all their health', 'qamal.match.dead <= 0 && qamal.match.me.hp === 100');
  const now = await v.ask<number>('qamal.g.r.info.programs.length'); v.say(now === programs, 'nothing had to be prepared for the graphics card while playing', `${now - programs} programs more: ${await v.ask<string>(`qamal.g.r.info.programs.slice(${programs}).map((p) => p.name || p.cacheKey.slice(0, 80)).join(' | ')`)}`);
  await v.ask('(document.exitPointerLock(), 1)'); await v.until('leaving the pointer pauses', "app.mode === 'pause'"); await page.click('[data-to=leave]'); await v.until('the match can be left', "app.mode === 'menu' && app.menu.page === 'main' && !qamal.match"); await page.waitForTimeout(700); await v.shot('7-left'); await page.click('[data-to=practice]'); await v.until('and practice is as it was', "app.mode === 'play' && qamal.game === qamal.practice && qamal.game.dummies.some((d) => d.state === 'up')");
}

const ALERT = "document.querySelector('[role=alert]')?.textContent ?? ''", WHY = "document.querySelector('.why')?.textContent ?? ''";
async function trouble(v: Visitor, base: string): Promise<void> {
  const { page } = v; await page.route('**/*.qmap', (r) => r.fulfill({ status: 404, body: '' })); await page.goto(`${base}/?test&quality=low`); await v.until('a missing file is told in Kazakh', `/файл/i.test(${ALERT}) && document.documentElement.lang === 'kk'`);
  await page.waitForTimeout(2500); v.say((await v.ask<string>(ALERT)).length > 9, 'and that stays, although other files still arrive', await v.ask<string>("document.querySelector('.menu').textContent")); v.say(/sarai\.qmap: 404/.test(await v.ask<string>(WHY)), 'the exact reason stands below, for a picture of the screen', await v.ask<string>(WHY)); await v.shot('1-no-files');
  await page.click('.tongues [lang=ru]'); await v.until('in another language if one likes', `/файл/i.test(${ALERT}) && document.documentElement.lang === 'ru'`); await page.unroute('**/*.qmap'); await page.click('.go'); await v.until('the button tries again', "app.mode === 'laying'");
  await page.addInitScript("(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return k === 'webgl2' ? null : get.call(this, k, o); }; })()"); await page.goto(`${base}/?test&quality=low`); await v.until('a browser without WebGL 2 is told what it needs', `/WebGL 2/.test(${ALERT})`); await v.shot('2-no-webgl');
}

await build({ logLevel: 'error' }); const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }), base = server.resolvedUrls!.local[0]!.replace(/\/$/, ''), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const parts = [{ name: 'trouble', run: trouble, screen: { viewport: { width: 640, height: 360 } } }, { name: 'keys', run: keys, screen: { viewport: { width: 640, height: 360 } } }, { name: 'bots', run: bots, screen: { viewport: { width: 640, height: 360 } } }, { name: 'fingers', run: fingers, screen: { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true } }].filter((p) => !only || p.name === only);
await Promise.all(parts.map(async (p) => new Visitor(await browser.newPage({ ...p.screen, deviceScaleFactor: 1 }), p.name).play(async (v) => { if (p.run === fingers) await v.page.addInitScript(PHONE_SOUND); if (p.run === fingers) await (await v.page.context().newCDPSession(v.page)).send('Emulation.setSafeAreaInsetsOverride', { insets: EDGES }); if (p.run !== trouble) await v.arrive(base); await p.run(v, base); }, p.run !== trouble)));
await browser.close(); await server.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
