/**
 * Plays the built game in headless Chromium the way a person does: clicks, keys and mouse. Usage: node tools/e2e/run.ts
 * [folder for pictures]. Draws in software, so the picture is small and only what happens is judged, not the speed.
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { build, preview } from 'vite';
const require = createRequire(import.meta.url);
type Value = string | number | boolean | null | undefined;
interface Page {
  on(e: 'console', f: (m: { text(): string; type(): string }) => void): void; on(e: 'pageerror', f: (e: Error) => void): void; goto(u: string): Promise<unknown>; evaluate<T>(f: string): Promise<T>; waitForFunction(f: string, a: undefined, o: { timeout: number }): Promise<unknown>;
  click(s: string): Promise<void>; textContent(s: string): Promise<string | null>; screenshot(o: { path: string }): Promise<unknown>; waitForTimeout(ms: number): Promise<void>; keyboard: { down(k: string): Promise<void>; up(k: string): Promise<void>; press(k: string): Promise<void> }; mouse: { move(x: number, y: number): Promise<void>; down(o?: object): Promise<void>; up(o?: object): Promise<void> };
}
const { chromium } = require('playwright') as { chromium: { launch(o: object): Promise<{ newPage(o: object): Promise<Page>; close(): Promise<void> }> } };

const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true }); const begun = Date.now(), clock = (): string => `${((Date.now() - begun) / 1000).toFixed(0).padStart(3)} s`; let failed = 0;
await build({ logLevel: 'error' }); const server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }), base = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }), wrong: string[] = [];
page.on('console', (m) => { if (m.type() === 'error') wrong.push(m.text().slice(0, 400)); }); page.on('pageerror', (e) => wrong.push(`${e.message}\n${e.stack?.split('\n').slice(0, 4).join('\n')}`));

const say = (ok: boolean, what: string, more: Value = ''): void => { if (!ok) failed++; console.log(`${clock()}  ${ok ? 'ok  ' : 'FAIL'}  ${what}${ok || more === '' ? '' : `: ${more}`}`); };
const ask = <T extends Value>(f: string): Promise<T> => page.evaluate<T>(f), until = async (what: string, f: string, sec = 9): Promise<void> => { const ok = await page.waitForFunction(f, undefined, { timeout: sec * 1000 }).then(() => true, () => false); say(ok, what, ok ? '' : `still ${await ask<string>('JSON.stringify([app.mode, app.menu.page])')}`); }, shot = async (name: string): Promise<void> => { if (out) await page.screenshot({ path: join(out, `${name}.png`) }); };

try {
  await page.goto(`${base}/?test&quality=low`); await until('the wall says how far loading is, in Kazakh', "document.querySelector('.laying p')?.textContent.length > 3 && document.documentElement.lang === 'kk'"); await shot('1-loading');
  await until('the town loads and the first page opens', "document.querySelector('.go')?.textContent === 'Ойнау'", 90); await page.waitForTimeout(1500); await shot('2-first-page');
  const programs = await ask<number>('qamal.g.r.info.programs.length');

  await page.click('.go'); await until('a click on “Ойнау” starts the game', "app.mode === 'play' && !document.querySelector('.hud').hidden && document.querySelector('.menu').hidden"); await until('the pointer belongs to the game', 'app.input.locked'); await until('sound is on', "qamal.sound.mixer?.ctx.state === 'running'"); await page.waitForTimeout(1200); await shot('3-start');
  const place = (): Promise<number> => ask<number>('qamal.game.player.pos.y'), y = await place(); await page.keyboard.down('KeyW'); await until('W walks', `Math.abs(qamal.game.player.pos.y - ${y}) > 150`); await page.keyboard.up('KeyW'); await until('and stops when the key is up', 'Math.hypot(qamal.game.player.vel.x, qamal.game.player.vel.y) < 1');
  const yaw = await ask<number>('qamal.controls.yaw'); // what headless Chromium itself reports about a locked pointer cancels out, so the page is told directly
  await ask("(dispatchEvent(new MouseEvent('mousemove', { movementX: 0 })), dispatchEvent(new MouseEvent('mousemove', { movementX: 90, movementY: 0 })), 1)"); await until('the mouse turns the view', `Math.abs(qamal.controls.yaw - ${yaw}) > 1`); await page.keyboard.press('Space'); await until('Space jumps', '!qamal.game.player.onGround'); await until('and the player lands again', 'qamal.game.player.onGround');

  // stand in front of a dummy; only this is done from outside. Headless Chromium moves a locked pointer when a button goes down, so aim after that
  const aim = (): Promise<number> => ask<number>(`(() => { const q = qamal, g = q.game, d = g.dummies.find((x) => !x.spot.to && x.spot.x === 110), e = { x: d.pos.x - 190, y: d.pos.y - 20, z: d.pos.z + 1 }; Object.assign(g.player.pos, e); Object.assign(g.player.vel, { x: 0, y: 0, z: 0 }); q.controls.yaw = Math.atan2(20, 190) * 57.29578; q.controls.pitch = Math.atan2(65 - 50, 190) * 57.29578; q.first.reset(); return 1; })()`); await aim(); await page.waitForTimeout(500);
  await ask('(window.loud = 0, window.ear = setInterval(() => { window.loud = Math.max(window.loud, qamal.sound.mixer.level); }, 15), 1)'); await page.mouse.down(); await aim(); await until('the left button fires and hits', 'qamal.game.stats.hits > 0 && qamal.game.stats.kills > 0'); await shot('4-firing'); await page.mouse.up(); await page.waitForTimeout(200);
  say((await ask<number>('window.loud')) > 0.1, 'the shots can be heard', await ask<number>('window.loud')); say(/\d.*%/.test((await page.textContent('.score')) ?? ''), 'the score shows the accuracy', await page.textContent('.score')); const mag = await ask<number>('qamal.game.arms.items[0].mag'); say(mag < 30 && (await page.textContent('.ammo b')) === String(mag), 'the display counts the rounds', mag);
  await page.keyboard.press('KeyR'); await until('R reloads', 'qamal.game.arms.items[0].mag === 30'); await page.keyboard.press('Digit2'); await until('2 takes the pistol', "document.querySelector('.ammo span').textContent === 'TULKI'"); await page.keyboard.press('KeyQ'); await until('Q takes the weapon before', "document.querySelector('.ammo span').textContent === 'QASQYR-762'");

  await page.keyboard.press('KeyB'); await until('B opens the rack and gives the pointer back', "app.menu.page === 'rack' && !document.pointerLockElement"); await until('the drawings are there', "[...document.querySelectorAll('.gun canvas')].every((c) => c.width > 9)", 20); await shot('5-rack');
  await page.click('.gun[data-id=naizagai]'); say((await page.textContent('.title h2')) === 'NAIZAGAI', 'a click takes a weapon and tells about it'); await page.keyboard.press('KeyB'); await until('B leads back into the game', "app.mode === 'play' && document.querySelector('.ammo span').textContent === 'NAIZAGAI'"); await until('the pointer comes back', 'app.input.locked', 5); await page.waitForTimeout(1500);
  await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await until('the right button looks through the scope', "!document.querySelector('.lens').hidden"); await shot('6-scope'); await page.mouse.down(); await page.mouse.up(); await until('the rifle fires', 'qamal.game.arms.items[0].mag === 4');

  await ask('(document.exitPointerLock(), 1)'); await until('leaving the pointer pauses', "app.mode === 'pause' && app.menu.page === 'pause' && qamal.paused"); const t = await ask<number>('qamal.game.time'); await page.waitForTimeout(400); say((await ask<number>('qamal.game.time')) === t, 'time stands still in the pause'); await shot('7-pause');
  await page.click('[data-to=settings]'); await page.click('.settings [lang], .choice button:nth-child(3)'); await until('another language changes every word at once', "document.querySelector('.title h2').textContent === 'Settings' && document.documentElement.lang === 'en'"); await shot('8-settings'); await page.keyboard.press('Escape'); await until('Escape goes back', "app.menu.page === 'pause' && document.querySelector('.go').textContent === 'Continue'");
  say((await ask<string>("JSON.parse(localStorage.getItem('qamal.settings')).language + JSON.parse(localStorage.getItem('qamal.settings')).primary")) === 'ennaizagai', 'language and weapon are kept for the next visit'); await page.click('.row:nth-child(3)'); await until('“Start over” clears the score', "app.mode === 'play' && qamal.game.stats.shots === 0");
  const now = await ask<number>('qamal.g.r.info.programs.length'); say(now === programs, 'nothing had to be prepared for the graphics card while playing', `${now - programs} programs more: ${await ask<string>(`qamal.g.r.info.programs.slice(${programs}).map((p) => p.name || p.cacheKey.slice(0, 80)).join(' | ')`)}`);
} catch (e) { say(false, 'the check itself', (e as Error).message); }
say(wrong.length === 0, 'the browser has nothing to complain about', wrong.join('\n')); await browser.close(); await server.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
