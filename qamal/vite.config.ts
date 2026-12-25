import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Licences that have to go with the game but are not found by `build.license`: the typeface, and a library that PeerJS carries inside its own file. */
const LICENCES = { fira: './src/UI/fonts/fira.txt', eventemitter3: './node_modules/eventemitter3/LICENSE', voice: './tools/voice/LICENSE.txt' };
const otherLicences: Plugin = {
  name: 'other-licences',
  generateBundle() { for (const [name, file] of Object.entries(LICENCES)) this.emitFile({ type: 'asset', fileName: `licenses/${name}.txt`, source: readFileSync(new URL(file, import.meta.url)) }); },
};

// Relative base so the build can be hosted from any folder (static host, LAN server, itch-like embeds).
export default defineConfig({
  base: './',
  plugins: [otherLicences],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: 0,
    license: { fileName: 'licenses/libraries.txt' }, // GitHub Pages turns .md into web pages
  },
  server: { port: 5173, host: true },
  test: {
    environment: 'node',
    include: ['src/Tests/**/*.test.ts'],
    testTimeout: 60000,
  },
});
