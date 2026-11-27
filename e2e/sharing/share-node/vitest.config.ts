import { defineConfig } from 'vitest/config';
import path from 'node:path';

// One worker, one file at a time, short per-test timeouts. The server and the database are shared by the
// files of one run (global-setup.ts); every test creates its own people and pages, so tests do not depend on order.
export default defineConfig({
  resolve: { alias: { '@shared': path.resolve(import.meta.dirname, '../../../shared') } },
  test: {
    root: path.resolve(import.meta.dirname, '../../..'),
    include: ['e2e/sharing/share-node/*.case.ts'],
    globalSetup: [path.resolve(import.meta.dirname, 'global-setup.ts')],
    pool: 'forks',
    maxWorkers: 1,
    fileParallelism: false,
    testTimeout: 90_000,
    hookTimeout: 240_000,
    teardownTimeout: 60_000,
    env: { SOTAI_SECRET: 'share-node-gate-local-fixture-only-32-bytes-minimum' },
    reporters: ['default', 'json'],
    outputFile: { json: path.resolve(import.meta.dirname, 'artifacts/vitest-report.json') },
  },
});
