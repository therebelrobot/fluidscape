import { defineConfig } from 'vite';

export default defineConfig({
  root: 'docs',
  // GitHub Pages serves this project from a subpath.
  base: '/fluidscape/',
  build: {
    outDir: '../docs-dist',
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
  },
});
