/** Opens a page of the dev server in headless Chromium and saves a screenshot. Usage: node tools/shot.ts <path> <out.png> [w] [h] [timeoutSeconds] */
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const require = createRequire(import.meta.url);
interface Page { on(e: 'console', f: (m: { text(): string; type(): string }) => void): void; on(e: 'pageerror', f: (e: Error) => void): void; goto(u: string): Promise<unknown>; waitForFunction(f: string, a: undefined, o: { timeout: number }): Promise<unknown>; screenshot(o: { path: string }): Promise<unknown>; evaluate(s: string): Promise<unknown> }
const { chromium } = require('playwright') as { chromium: { launch(o: object): Promise<{ newPage(o: object): Promise<Page>; close(): Promise<void> }> } };
const [path = '/', out = 'shot.png', w = '1280', h = '720', to = '180'] = process.argv.slice(2);
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls!.local[0]!.replace(/\/$/, '');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning' || process.env.LOG) console.log(`[${m.type()}] ${t.slice(0, 1500)}`); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message, e.stack?.split('\n').slice(0, 4).join('\n')));
await page.goto(base + path);
try { await page.waitForFunction('window.__ready === true', undefined, { timeout: +to * 1000 }); } catch { console.log('timeout waiting for __ready'); }
await page.screenshot({ path: out });
console.log('saved', out);
// further views of the same page: VIEWS="x,y,z,yaw,pitch;..." writes out-1.png, out-2.png ...
for (const [i, v] of (process.env.VIEWS?.split(';') ?? []).entries()) {
  await page.evaluate(`window.__view(${JSON.stringify(v)})`);
  await page.screenshot({ path: out.replace(/\.png$/, `-${i + 1}.png`) });
}
await browser.close(); await server.close();
process.exit(0);
