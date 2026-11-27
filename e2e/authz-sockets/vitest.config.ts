import { defineConfig } from 'vitest/config';

// The gate files end in .gate.ts, so the repository's `npm test` never picks
// them up. Only e2e/authz-sockets/run.ts starts this configuration.
export default defineConfig({
  test: {
    include: ['e2e/authz-sockets/*.gate.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 90_000,
    hookTimeout: 90_000,
    retry: 0,
    reporters: ['default', 'json'],
    outputFile: { json: 'e2e/authz-sockets/artifacts/results.json' },
  },
});
