import { defineConfig } from '@playwright/test';
import { base } from './env.ts';

// One worker; the machine is loaded, so cases get generous time and a bounded hang.
export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.spec.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 150_000,
  expect: { timeout: 20_000 },
  outputDir: 'artifacts/test-results',
  reporter: [['list'], ['json', { outputFile: 'artifacts/playwright.json' }]],
  use: {
    baseURL: base,
    browserName: 'chromium',
    headless: true,
    trace: 'on',
    screenshot: 'on',
    video: 'retain-on-failure',
    viewport: { width: 1280, height: 800 },
    actionTimeout: 20_000,
  },
});
