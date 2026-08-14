import { defineConfig } from 'vitest/config';

// The sim under src/sim/ imports no rendering or audio library, so the tests that
// matter need no DOM (design doc §12).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});