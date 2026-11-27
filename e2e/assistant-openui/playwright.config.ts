import path from 'node:path';
import { defineConfig } from '@playwright/test';
import { harnessBase, harnessPort, sinkBase, sinkPort } from './env.js';

const root = path.resolve(import.meta.dirname, '../..');

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.pw.ts',
  // Not *.spec.ts: the root Vitest config would collect it with `npm test`.
  // One worker: the request sink is shared by every case.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  outputDir: 'artifacts/test-results',
  reporter: [['list'], ['json', { outputFile: 'artifacts/results.json' }]],
  use: {
    baseURL: harnessBase,
    browserName: 'chromium',
    headless: true,
    trace: 'on',
    screenshot: 'on',
    viewport: { width: 1280, height: 900 },
    actionTimeout: 10_000,
  },
  webServer: [
    {
      command: `node_modules/.bin/vite --config e2e/assistant-openui/harness/vite.config.ts --port ${harnessPort} --strictPort --host 127.0.0.1`,
      cwd: root,
      url: `${harnessBase}/index.html`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `node e2e/assistant-openui/sink.mjs ${sinkPort}`,
      cwd: root,
      url: `${sinkBase}/__hits`,
      reuseExistingServer: false,
      timeout: 10_000,
    },
  ],
});
