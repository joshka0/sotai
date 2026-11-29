import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { base, harnessBase, harnessPort } from './env.js';

const root = path.resolve(import.meta.dirname, '../..');

// One worker: the app cases reset the single server instance.
export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  // A hang must fail fast: no case waits longer than this.
  timeout: 45_000,
  expect: { timeout: 10_000 },
  outputDir: 'artifacts/test-results',
  reporter: [['list'], ['json', { outputFile: 'artifacts/results.json' }]],
  use: { browserName: 'chromium', headless: true, trace: 'on', screenshot: 'on', viewport: { width: 1280, height: 800 }, actionTimeout: 10_000 },
  projects: [
    // The server restart in beforeEach counts against the case timeout.
    { name: 'app', testMatch: 'app.spec.ts', timeout: 300_000, use: { baseURL: base } },
    { name: 'module', testMatch: 'module.spec.ts', use: { baseURL: harnessBase } },
  ],
  webServer: {
    command: `node_modules/.bin/vite --config e2e/offline-open-blocked/harness/vite.config.ts --port ${harnessPort} --strictPort --host 127.0.0.1`,
    cwd: root,
    url: `${harnessBase}/index.html`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
