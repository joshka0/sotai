import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: import.meta.dirname, testMatch: '*.spec.ts', workers: 1, fullyParallel: false, retries: 0,
  timeout: 45_000, expect: { timeout: 5000 }, outputDir: 'artifacts/test-results',
  reporter: [['list'], ['json', { outputFile: 'e2e/access-history-only-me/artifacts/results.json' }]],
  use: { baseURL: 'http://127.0.0.1:4899', headless: true, actionTimeout: 5000, navigationTimeout: 15000, launchOptions: { executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium', args: ['--no-sandbox'] }, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  webServer: [
    { command: 'npx tsx server/index.ts', cwd: '../..', url: 'http://127.0.0.1:4898/api/health', timeout: 90_000, reuseExistingServer: false, env: { PORT: '4898', PUBLIC_URL: 'http://127.0.0.1:4899', FOLIO_SECRET: 'access-history-browser-local-only-secret-0123456789', FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'bootstrap@example.com', ASSET_BACKEND: 'local' } },
    { command: 'npx vite --config e2e/access-history-only-me/vite.config.ts', cwd: '../..', url: 'http://127.0.0.1:4899', timeout: 60_000, reuseExistingServer: false },
  ],
});
