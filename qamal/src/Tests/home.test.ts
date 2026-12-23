import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const file = (f: string): URL => new URL(`../../${f}`, import.meta.url), page = readFileSync(file('index.html'), 'utf8');
/** Width and height that a PNG has according to its own head. */
const sizeOf = (b: Buffer): string => { expect(b.subarray(0, 8).toString('latin1')).toBe('\x89PNG\r\n\x1a\n'); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

describe('on the home screen of a phone', () => {
  const app = existsSync(file('public/app.webmanifest')) ? JSON.parse(readFileSync(file('public/app.webmanifest'), 'utf8')) as { name: string; short_name: string; lang: string; display: string; orientation: string; start_url: string; scope: string; background_color: string; theme_color: string; id?: string; icons: { src: string; sizes: string; type: string; purpose: string }[] } : null;
  it('the game opens like an app: without bars around it, lying on its side', () => { expect(app).toMatchObject({ name: 'ҚАМАЛ', short_name: 'ҚАМАЛ', lang: 'kk', display: 'fullscreen', orientation: 'landscape' }); const wall = /name="theme-color" content="(#[0-9a-f]{6})"/.exec(page)![1]; expect(app!.background_color).toBe(wall); expect(app!.theme_color).toBe(wall); });
  it('it stays in its folder, wherever that is', () => { expect(app!.start_url).toBe('./'); expect(app!.scope).toBe('./'); expect(app!.id, 'this would count from the root of the site').toBeUndefined(); for (const i of app!.icons) expect(i.src).toMatch(/^icons\/[\w-]+\.png$/); });
  it('its pictures are as large as it says, and one of them may be cut to a circle', () => { expect(app!.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']); for (const i of app!.icons) { expect(i.type).toBe('image/png'); const b = readFileSync(file(`public/${i.src}`)); expect(sizeOf(b), i.src).toBe(i.sizes); expect(b.length, i.src).toBeLessThan(20000); } });
  it('the page leads there, and tells an iPhone the same in its own words', () => {
    expect(page).toContain('<link rel="manifest" href="/app.webmanifest">'); const apple = /<link rel="apple-touch-icon" href="\/([^"]+)">/.exec(page)?.[1]; expect(apple).toBeTruthy(); expect(sizeOf(readFileSync(file(`public/${apple!}`)))).toBe('180x180');
    for (const m of ['name="mobile-web-app-capable" content="yes"', 'name="apple-mobile-web-app-capable" content="yes"', 'name="apple-mobile-web-app-status-bar-style" content="black-translucent"', 'name="apple-mobile-web-app-title" content="ҚАМАЛ"']) expect(page).toContain(`<meta ${m}>`);
  });
});
