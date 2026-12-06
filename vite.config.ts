import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  build: {
    outDir: 'demo-dist',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});
