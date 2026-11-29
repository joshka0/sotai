import { defineConfig } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

const origin = process.env.TOUR_TESTS_ORIGIN;
const evidence = process.env.TOUR_TESTS_EVIDENCE ?? path.join(os.tmpdir(), 'effect-folio-tour-tests');

if (!origin) throw new Error('Run node e2e/welcome-tour/run.mjs');

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: ['tour.browser.ts', 'tours.browser.ts'],
  workers: 1,
  retries: 0,
  timeout: 45_000,
  outputDir: `${evidence}/browser-artifacts`,
  reporter: [['line'], ['json', { outputFile: `${evidence}/browser.json` }]],
  use: {
    baseURL: origin,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] },
    headless: true,
    actionTimeout: 8000,
    viewport: { width: 1280, height: 800 },
  },
});
