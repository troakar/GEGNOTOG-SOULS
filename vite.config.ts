import { defineConfig } from 'vite';

export default defineConfig({
  base: '/GEGNOTOG-SOULS/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2022',
  },
  server: {
    host: true,
    port: 5173,
  },
});
