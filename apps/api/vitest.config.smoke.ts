import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.smoke-spec.ts'],
    testTimeout: 60_000,
    sequence: { concurrent: false },
  },
});
