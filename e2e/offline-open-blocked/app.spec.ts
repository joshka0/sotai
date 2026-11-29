// Cases of FAILURE-LIST.md that the real app must satisfy: the built web client
// served by the real server, real Chromium IndexedDB, and an old tab that holds
// `folio-offline` at version 1. The title starts with the case number.
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import * as h from './app-harness.js';
import { base } from './env.js';
import { legacyDirty, legacyPage, openOldTab, readDatabase, seedLegacyDatabase } from './oldTab.js';

// A page of the app's origin that runs no app code.
const NO_APP = `${base}/api/health`;

test.beforeEach(async () => { await h.reset(); });

const contexts: BrowserContext[] = [];

test.afterEach(async () => { for (const c of contexts.splice(0)) await c.close(); });

async function world(browser: Browser, titles: string[]) {
  const a = await h.admin();
  const spaceId = await h.space(a);
  const ids: string[] = [];

  for (const title of titles) ids.push(await h.docPage(a, spaceId, title));
  const context = await browser.newContext();
  contexts.push(context);
  await h.signedIn(context, a);

  return { spaceId, ids, context };
}

const loading = (page: Page) => page.getByText('Loading the page…');

/**
 * The incident's tab set: an old tab holds version 1, and a first tab of the
 * new app already met the blocked upgrade (it falls back to memory, but its
 * open request stays queued in the browser). The tab under test is the
 * second new tab: Chromium queues its open request behind the first one and
 * fires no event for it.
 */
async function blockedByOldTab(context: BrowserContext, spaceId: string, firstPageId: string, firstTitle: string) {
  await openOldTab(context, NO_APP);
  const first = await context.newPage();
  await first.goto(`/s/${spaceId}/p/${firstPageId}`, { waitUntil: 'commit' });
  await expect(first.getByRole('main'), 'the first new tab must render while memory backs its storage').toContainText(firstTitle, { timeout: 10_000 });

  return context.newPage();
}

test('[01] with an old tab holding version 1, a second new tab renders a server page and requests it', async ({ browser }) => {
  const title = 'Quarterly planning notes';
  const { spaceId, ids, context } = await world(browser, [title]);
  const page = await blockedByOldTab(context, spaceId, ids[0], title);
  const requested: string[] = [];
  page.on('request', r => { if (r.url().includes(`/api/pages/${ids[0]}`)) requested.push(r.url()); });
  await page.goto(`/s/${spaceId}/p/${ids[0]}`, { waitUntil: 'commit' });
  await expect(page.getByRole('main'), 'the page body must render while the old tab holds the database').toContainText(title, { timeout: 10_000 });
  await expect(loading(page)).toHaveCount(0);
  expect(requested.length, 'GET /api/pages/<id> was never sent').toBeGreaterThan(0);
});

test('[03] with an old tab holding version 1, a second new tab renders a page and then navigates to another', async ({ browser }) => {
  const { spaceId, ids, context } = await world(browser, ['Hiring plan', 'Retro actions']);
  const page = await blockedByOldTab(context, spaceId, ids[0], 'Hiring plan');
  await page.goto(`/s/${spaceId}/p/${ids[0]}`, { waitUntil: 'commit' });
  await expect(page.getByRole('main')).toContainText('Hiring plan', { timeout: 10_000 });
  await page.locator(`[data-tree-page-id="${ids[1]}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/p/${ids[1]}$`));
  await expect(page.getByRole('main'), 'the second page must render after navigating').toContainText('Retro actions', { timeout: 10_000 });
  await expect(loading(page)).toHaveCount(0);
});

test('[04] while blocked, the app reports offline storage as unavailable in the retained-work notice', async ({ browser }) => {
  const { spaceId, ids, context } = await world(browser, ['Release checklist']);
  const page = await blockedByOldTab(context, spaceId, ids[0], 'Release checklist');
  await page.goto(`/s/${spaceId}/p/${ids[0]}`, { waitUntil: 'commit' });
  await expect(page.getByRole('main')).toContainText('Release checklist', { timeout: 10_000 });
  const indicator = page.locator('button[data-connectivity]');
  await expect(indicator, 'the connectivity indicator must appear when offline storage is unavailable').toBeVisible({ timeout: 10_000 });
  await indicator.click();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Retained offline storage could not be checked');
});

test('[07] without an old tab, the app opens version 2, keeps legacy records, and renders the page', async ({ browser }) => {
  const title = 'Onboarding guide';
  const { spaceId, ids, context } = await world(browser, [title]);
  await seedLegacyDatabase(context, NO_APP);
  const page = await context.newPage();
  await page.goto(`/s/${spaceId}/p/${ids[0]}`, { waitUntil: 'commit' });
  await expect(page.getByRole('main')).toContainText(title, { timeout: 10_000 });
  await expect(loading(page)).toHaveCount(0);
  await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).find(d => d.name === 'folio-offline')?.version),
    { message: 'the app must upgrade folio-offline to version 2', timeout: 10_000 }).toBe(2);
  const reader = await context.newPage();
  await reader.goto(NO_APP);
  const state = await readDatabase(reader);
  expect(state.stores).toEqual(expect.arrayContaining(['owned-pages', 'owned-dirty', 'pages', 'dirty']));
  expect(state.pages).toEqual([legacyPage]);
  expect(state.dirty).toEqual([legacyDirty]);
});
