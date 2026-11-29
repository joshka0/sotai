import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { BASE } from './env.ts';

const folder = import.meta.dirname;

// One worker: the specs share one server port and one database. A hang fails fast: no case waits longer than `timeout`.
export default defineConfig({
  testDir: folder,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  outputDir: path.join(folder, 'artifacts/test-results'),
  reporter: [['list'], ['json', { outputFile: path.join(folder, 'artifacts/results.json') }]],
  use: { baseURL: BASE, browserName: 'chromium', headless: true, trace: 'on', screenshot: 'on', viewport: { width: 1280, height: 800 }, actionTimeout: 8_000, navigationTimeout: 20_000 },
  projects: [
    { name: 'api', testMatch: ['api-*.spec.ts', 'retention.spec.ts', 'source.spec.ts'] },
    { name: 'ui', testMatch: 'ui-*.spec.ts' },
  ],
});
