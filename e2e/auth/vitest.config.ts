import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['e2e/auth/*.test.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 60_000,
    hookTimeout: 85_000,
    retry: 0,
    reporters: ['default', 'json'],
    outputFile: { json: 'e2e/auth/artifacts/results.json' },
  },
});
