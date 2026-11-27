import { defineConfig } from '@playwright/test';

const evidence = process.env.FOLDKIT_TEST_EVIDENCE;

if (!evidence) throw new Error('Set FOLDKIT_TEST_EVIDENCE to an external evidence directory');

export default defineConfig({
  testDir: import.meta.dirname, testMatch: 'foldkit.browser.ts', workers: 1, retries: 0, timeout: 60_000,
  outputDir: `${evidence}/browser-artifacts`,
  reporter: [['line'], ['json', { outputFile: `${evidence}/browser.json` }]],
  use: { baseURL: `http://127.0.0.1:${process.env.FOLDKIT_TEST_PORT ?? 24871}`, browserName: 'chromium',
    headless: true, trace: 'on', screenshot: 'on', actionTimeout: 12_000, viewport: { width: 1440, height: 900 } },
});
