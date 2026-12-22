import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The typeface is free to use as long as its licence goes with it; `build.license` does the same for the libraries. */
const typefaceLicence: Plugin = {
  name: 'typeface-licence',
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'licenses/rubik.txt', source: readFileSync(new URL('./src/UI/fonts/LICENSE.txt', import.meta.url)) }); },
};

// Relative base so the build can be hosted from any folder (static host, LAN server, itch-like embeds).
export default defineConfig({
  base: './',
  plugins: [typefaceLicence],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: 0,
    license: { fileName: 'licenses/libraries.md' },
  },
  server: { port: 5173, host: true },
  test: {
    environment: 'node',
    include: ['src/Tests/**/*.test.ts'],
    testTimeout: 60000,
  },
});
