import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Files end in .gate.ts, so `npm test` never picks them up. Only run.ts starts this configuration.
export default defineConfig({
  resolve: { alias: { '@shared': path.resolve(import.meta.dirname, '../../shared') } },
  test: {
    include: ['e2e/viewer-refusal/*.gate.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 90_000,
    hookTimeout: 90_000,
    retry: 0,
    reporters: ['default', 'json'],
    outputFile: { json: 'e2e/viewer-refusal/artifacts/vitest.json' },
  },
});
