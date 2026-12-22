import { defineConfig } from 'vitest/config';

// Relative base so the build can be hosted from any folder (static host, LAN server, itch-like embeds).
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    assetsInlineLimit: 0,
  },
  server: { port: 5173, host: true },
  test: {
    environment: 'node',
    include: ['src/Tests/**/*.test.ts'],
    testTimeout: 60000,
  },
});
