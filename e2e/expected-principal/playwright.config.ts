import { defineConfig } from '@playwright/test';
import path from 'node:path';

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '*.browser.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  outputDir: '../../artifacts/expected-principal-browser/test-results',
  reporter: [['list'], ['json', { outputFile: path.resolve(import.meta.dirname, '../../artifacts/expected-principal-browser/results.json') }]],
  use: { browserName: 'chromium', headless: true, trace: 'on', screenshot: 'on', viewport: { width: 1440, height: 900 }, actionTimeout: 12_000 },
});
