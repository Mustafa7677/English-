/** Makes the pictures by which one chooses a town. Usage: node tools/picture.ts <map...>; writes public/maps/<map>.webp */
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { MAPS } from '../src/Maps/registry.ts';
const require = createRequire(import.meta.url);
interface Page { on(e: 'pageerror', f: (e: Error) => void): void; goto(u: string): Promise<unknown>; waitForFunction(f: string, a: undefined, o: { timeout: number }): Promise<unknown>; screenshot(o: { timeout: number }): Promise<Buffer>; evaluate<T>(s: string): Promise<T>; close(): Promise<void> }
const { chromium } = require('playwright') as { chromium: { launch(o: object): Promise<{ newPage(o: object): Promise<Page>; close(): Promise<void> }> } };
/** Drawn twice as large as it is kept, so that edges are smooth. */
const W = 960, H = 600;

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen(); const base = server.resolvedUrls!.local[0]!.replace(/\/$/, ''), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const id of process.argv.slice(2)) {
  const p = MAPS[id]?.view; if (!p) throw new Error(`Unknown map "${id}"`); const page = await browser.newPage({ viewport: { width: 2 * W, height: 2 * H }, deviceScaleFactor: 1 }); page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${base}/tools/dev/view.html?map=${id}&q=high&at=${[p.x, p.y, p.z, p.yaw, p.pitch].join()}&fov=${p.fov}&frames=4`); await page.waitForFunction('window.__ready === true', undefined, { timeout: 240000 }); const png = await page.screenshot({ timeout: 180000 });
  const url = await page.evaluate<string>(`(async () => { const i = new Image(); i.src = 'data:image/png;base64,${png.toString('base64')}'; await i.decode(); const c = document.createElement('canvas'); c.width = ${W}; c.height = ${H}; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, ${W}, ${H}); let u = ''; for (let q = 0.8; q > 0.5; q -= 0.04) { u = c.toDataURL('image/webp', q); if (u.length * 0.75 < 59000) break; } return u; })()`);
  const file = Buffer.from(url.split(',')[1]!, 'base64'), out = `public/maps/${id}.webp`; writeFileSync(out, file); console.log(out, `${(file.length / 1024).toFixed(0)} KB`); await page.close();
}
await browser.close(); await server.close(); process.exit(0);
