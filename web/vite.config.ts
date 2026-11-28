import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const API_PORT = process.env.PORT ?? '4317';

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': `http://127.0.0.1:${API_PORT}` },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Served from 127.0.0.1 only, so transfer size is irrelevant and nearly all
    // code is needed on first paint; route splitting wouldn't pay off (bundle is
    // ~620 KB / ~190 KB gzip). The limit stays as a tripwire for heavy new deps.
    // Revisit with code splitting if the app is ever hosted remotely.
    chunkSizeWarningLimit: 800,
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
  },
});
