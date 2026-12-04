import { defineConfig } from 'vitest/config';

// The quickstart's end-to-end check against the real auth server: `docker compose up` first.
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['**/*.smoke-spec.ts'],
    testTimeout: 60_000,
    // The tests share the issuer found by the first one.
    sequence: { concurrent: false },
  },
});
