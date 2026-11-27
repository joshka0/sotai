import { defineConfig } from '@playwright/test';

const evidence = process.env.MALLEABLE_EVIDENCE;

if (!evidence) throw new Error('Run node e2e/malleable/run.mjs');

export default defineConfig({
  testDir: import.meta.dirname, testMatch: ['malleable.browser.ts', 'relay.browser.ts', 'relayToolsChanged.browser.ts', 'screens.browser.ts', 'inverses.browser.ts', 'cue.browser.ts', 'personalSpaces.browser.ts'], workers: 1, retries: 0, timeout: 45_000,
  outputDir: `${evidence}/browser-artifacts`,
  reporter: [['line'], ['json', { outputFile: `${evidence}/browser.json` }]],
  use: {
    baseURL: `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`, browserName: 'chromium',
    launchOptions: { executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--no-sandbox'] },
    headless: true, trace: 'on', screenshot: 'on', actionTimeout: 8000, viewport: { width: 1440, height: 1000 },
  },
});
