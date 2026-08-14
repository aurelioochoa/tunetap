import { defineConfig } from 'vite';

// base: './' is load-bearing — the bundle must run unmodified under /g/tunetap/
// on the site as well as at the root in dev (design doc §12).
export default defineConfig({
  base: './',
  server: {
    port: 5176,
    host: true,
  },
  build: {
    target: 'es2020',
  },
});