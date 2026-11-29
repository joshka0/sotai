// Admin Activity gate, browser case U03 for the people list (GET /api/users) that feeds the Person filter: a failed
// request is an error with a Retry button, never an empty option list, and a stale answer never replaces a newer one.
// The page may show one page-level error and Retry for either required request (the list or the people): the
// tests only need an alert and a Retry button while the people request fails. The shared setup is ui-fixture.ts.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test, expect, type Page, type Route } from '@playwright/test';
import { until } from './harness.ts';
import { w, viewer, NAME, signIn, setUpUiFixture } from './ui-fixture.ts';

setUpUiFixture();

const isPeople = (url: URL) => url.pathname === '/api/users';

const option = (page: Page, name: string) => page.getByRole('option', { name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });

const retryButton = (page: Page) => page.getByRole('button', { name: NAME.retry }).first();

test('[U03] a failed people request (network error, then 500) shows an alert with Retry instead of an empty Person list, and Retry loads the people', async ({ page, context }) => {
  await signIn(context, w.admin);
  let mode: 'network' | 'error' | 'ok' = 'network';
  let calls = 0;
  await page.route(isPeople, async (route: Route) => {
    if (route.request().method() !== 'GET') return route.continue();
    calls += 1;

    if (mode === 'network') return route.abort('connectionrefused');

    if (mode === 'error') return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal server error' }) });

    return route.continue();
  });
  await page.goto('/admin/activity');

  // A network error: an error that assistive technology announces, a way to retry, and no people.
  await expect(page.getByRole('alert').first(), 'a failed people request shows an alert').toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole('alert').first()).not.toBeEmpty();
  await expect(retryButton(page), 'a failed people request offers Retry').toBeVisible();
  await expect(option(page, viewer.name), 'the Person list shows people that never loaded').toHaveCount(0);

  // A 500 on Retry: the error stays, and Retry did ask for the people again.
  mode = 'error';
  const before = calls;
  await retryButton(page).click();
  await expect.poll(() => calls, { message: 'Retry did not request the people again', timeout: 25_000 }).toBeGreaterThan(before);
  await expect(page.getByRole('alert').first(), 'a 500 on the people request shows an alert').toBeVisible({ timeout: 25_000 });
  await expect(retryButton(page)).toBeVisible();
  await expect(option(page, viewer.name)).toHaveCount(0);

  // The server is back: Retry loads the people, and the error goes away.
  mode = 'ok';
  await retryButton(page).click();
  await expect(option(page, viewer.name), 'Retry did not load the people').toHaveCount(1, { timeout: 25_000 });
  await expect(page.getByRole('alert'), 'the error stays after the people loaded').toHaveCount(0);
});

test('[U03] a stale people response that arrives after a newer request is ignored', async ({ page, context }) => {
  await signIn(context, w.admin);
  await page.goto('/');
  const userMenu = page.getByRole('button', { name: /user menu/i });
  const openActivity = async () => { await userMenu.click(); await page.getByRole('menuitem', { name: NAME.nav }).click(); await expect(page).toHaveURL(/\/admin\/activity\/?$/); };

  // The first people request of the Activity page is held back and answered late with a different list.
  let calls = 0;
  let release!: () => void;
  const released = new Promise<void>((resolve) => { release = resolve; });
  let staleSent = false;
  await page.route(isPeople, async (route: Route) => {
    if (route.request().method() !== 'GET') return route.continue();
    calls += 1;

    if (calls > 1) return route.continue();
    const real = await route.fetch();
    const body = await real.json() as { users: { id: string; name: string; email: string }[] };
    await released;
    staleSent = true;
    await route.fulfill({ response: real, json: { users: [{ ...body.users[0]!, id: '00000000-0000-4000-8000-00000000dead', name: 'Stale Person', email: 'stale@example.com' }] } });
  });

  const aborted: string[] = [];
  page.on('requestfailed', (r) => { if (isPeople(new URL(r.url()))) aborted.push(r.failure()?.errorText ?? 'failed'); });
  await openActivity(); // request 1: held
  await expect.poll(() => calls, { timeout: 15_000 }).toBe(1);
  await page.goBack(); // leave the page; its request is still open
  await expect(page).not.toHaveURL(/\/admin\/activity/);
  await openActivity(); // request 2: answered at once with the real list
  await expect.poll(() => calls, { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
  await expect(option(page, viewer.name), 'the newer request did not load the people').toHaveCount(1, { timeout: 25_000 });

  release(); // the older answer arrives now
  await until(async () => staleSent, 10_000, 'the stale answer was sent');
  await delay(1500);
  await expect(option(page, 'Stale Person'), 'a stale people response replaced the newer one').toHaveCount(0);
  await expect(option(page, viewer.name), 'the stale people response removed the loaded people').toHaveCount(1);
  assert.equal(await page.getByRole('alert').count(), 0, 'a stale response raised an error');
  // Whether the page cancelled the old request (an acceptable way to ignore it) or let its answer arrive is in the report.
  test.info().annotations.push({ type: 'old people request', description: aborted.length ? `cancelled by the page (${aborted.join(', ')})` : 'answered late and ignored' });
});
