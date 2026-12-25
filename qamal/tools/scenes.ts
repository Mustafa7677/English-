/** Makes the pictures on the cards of the modes, out of the game itself. Usage: node tools/scenes.ts [play...] [--draft]; writes public/modes/<play>.webp, or to the folder in OUT. TRY names a file with other scenes to be tried. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const require = createRequire(import.meta.url);
interface Page { on(e: 'pageerror' | 'console', f: (e: Error & { text?(): string; type?(): string }) => void): void; goto(u: string): Promise<unknown>; waitForFunction(f: string, a: undefined, o: { timeout: number }): Promise<unknown>; evaluate<T>(s: string): Promise<T>; close(): Promise<void> }
const { chromium } = require('playwright') as { chromium: { launch(o: object): Promise<{ newPage(o: object): Promise<Page>; close(): Promise<void> }> } };
const TRIED = process.env.TRY ? (JSON.parse(readFileSync(process.env.TRY, 'utf8')) as Record<string, object>) : null;
const PLAYS = TRIED ? Object.keys(TRIED) : ['bomb', 'light', 'pairs', 'teams', 'free', 'race', 'snipers', 'practice', 'together'], asked = process.argv.slice(2).filter((a) => !a.startsWith('--')), draft = process.argv.includes('--draft'), out = process.env.OUT ?? 'public/modes'; mkdirSync(out, { recursive: true });

const server = await createServer({ server: { port: 0, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' }); await server.listen(); const base = server.resolvedUrls!.local[0]!.replace(/\/$/, ''), browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 }); page.on('pageerror', (e) => console.log('[pageerror]', e.message)); page.on('console', (m) => { if (m.type?.() === 'error') console.log('[error]', m.text?.().slice(0, 300)); });
await page.goto(`${base}/?test&still&quality=${draft ? 'medium' : 'high'}`); await page.waitForFunction('window.__ready === true', undefined, { timeout: 240000 });
for (const play of asked.length ? asked : PLAYS) {
  // the first card is shown twice as large as the others, the last one is as wide as two of them
  if (!PLAYS.includes(play)) throw new Error(`Unknown mode "${play}"`); const [w, h, most] = play === 'bomb' ? [960, 560, 44000] : play === 'practice' || play === 'together' ? [900, 300, 25000] : [600, 380, 25000], t = Date.now();
  const url = await page.evaluate<string>(`import('/tools/dev/scenes.ts').then((m) => m.take(app, ${TRIED ? JSON.stringify(TRIED[play]) : `m.SCENES.${play}`}, ${w}, ${h}, ${draft ? 1 : 2}, ${most}))`), file = Buffer.from(url.split(',')[1]!, 'base64'), to = `${out}/${play}.webp`; writeFileSync(to, file); console.log(to, `${(file.length / 1024).toFixed(0)} KB, ${((Date.now() - t) / 1000).toFixed(0)} s`);
}
await browser.close(); await server.close(); process.exit(0);
