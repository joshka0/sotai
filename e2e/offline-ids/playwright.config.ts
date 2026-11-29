import { defineConfig } from '@playwright/test';
import { base } from './env.js';

// One worker: every case resets the single server instance.
export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  outputDir: 'artifacts/test-results',
  reporter: [['list'], ['json', { outputFile: 'artifacts/results.json' }]],
  use: {
    baseURL: base,
    browserName: 'chromium',
    headless: true,
    trace: 'on',
    screenshot: 'on',
    viewport: { width: 1280, height: 800 },
    actionTimeout: 15_000,
  },
});
