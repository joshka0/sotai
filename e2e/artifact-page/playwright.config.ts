import { defineConfig } from '@playwright/test';

// One worker: cases share the proxy log and the counter. Chromium only; the sandbox is a browser feature.
export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.spec.ts',
  // The lifecycle cases read the database; the stub has none.
  testIgnore: process.env.AP_TARGET === 'stub' ? ['lifecycle.spec.ts'] : [],
  workers: 1, fullyParallel: false, retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: process.env.AP_OUT ?? 'artifacts/test-results',
  reporter: [['list'], ['json', { outputFile: process.env.AP_JSON ?? 'artifacts/playwright.json' }]],
  use: { browserName: 'chromium', headless: true, trace: 'retain-on-failure', screenshot: 'only-on-failure', viewport: { width: 1100, height: 800 } },
});
