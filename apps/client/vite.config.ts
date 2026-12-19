import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const serverUrl = process.env.VITE_SERVER_URL ?? `http://localhost:${process.env.PORT ?? 3001}`;

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@zomj/game-core': fileURLToPath(new URL('../../packages/game-core/src/index.ts', import.meta.url)) },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/socket.io': { target: serverUrl, ws: true },
      '/ws': { target: serverUrl.replace(/^http/, 'ws'), ws: true },
      '/card-art': serverUrl,
      '/assets': serverUrl,
      '/api': serverUrl,
    },
  },
  build: { outDir: 'dist', emptyOutDir: true, assetsDir: 'static', chunkSizeWarningLimit: 900 },
});
