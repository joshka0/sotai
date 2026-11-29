// Admin Activity gate, browser cases U06, L09 and L14: languages, time zones and stale responses. The shared setup is ui-fixture.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { test, expect, type Page } from '@playwright/test';
import { until } from './harness.ts';
import { parseCsv, CSV_HEADER } from './world.ts';
import { BASE } from './env.ts';
import { uiLanguageSchema } from '../../shared/uiLanguage.ts';
import { stack, w, viewer, spaceAdmin, admin2, NAME, LISTING, LISTING_PLAIN, control, exportControl, nextControl, allControls, signIn, setFilter, recordListRequests, openActivity, setUpUiFixture } from './ui-fixture.ts';

setUpUiFixture();

test('[U06] the page is in English with no raw keys, and in each shipped language it shows no raw translation key or placeholder', async ({ browser }) => {
  test.setTimeout(240_000);
  const raw = /^[a-z][A-Za-z0-9_]*(\.[A-Za-z0-9_-]+)+$/;

  for (const locale of ['en', ...uiLanguageSchema.options.filter((code) => code !== 'en')]) {
    const context = await browser.newContext({ locale, baseURL: BASE });

    try {
      const page = await context.newPage();
      await signIn(context, w.admin);
      await page.goto('/admin/activity');
      await expect(page.getByText('person-row')).toBeVisible({ timeout: 15_000 });
      const names = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,button,a,label,th,input,select,[role="tab"],[role="combobox"],[aria-label]')].map((el) => ((el.getAttribute('aria-label') || (el as HTMLElement).innerText || (el as HTMLInputElement).placeholder || '') as string).trim()).filter(Boolean));
      const keyLike = names.filter((n) => raw.test(n) || /\{\{.*\}\}|%\{|\bundefined\b/.test(n));
      assert.deepEqual(keyLike, [], `${locale}: raw keys or placeholders on the page`);

      if (locale === 'en') {
        await expect(page.getByRole('heading', { name: NAME.heading }).first()).toBeVisible();

        for (const key of ['person', 'action', 'space', 'from', 'to'] as const) await expect(control(page, key), `${key} label in English`).toBeVisible();
      } else {
        assert.ok(names.length > 5, `${locale}: the page shows no named controls`);
      }
    } finally { await context.close(); }
  }
});

test('[L09] a browser in another time zone sends the typed UTC days unchanged and lists exactly those days', async ({ browser }) => {
  for (const timezoneId of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    const context = await browser.newContext({ timezoneId, baseURL: BASE });

    try {
      const page = await context.newPage();
      const requests = recordListRequests(page);
      await signIn(context, w.admin);
      await page.goto('/admin/activity');
      await expect(page.getByRole('heading', { name: NAME.heading }).first()).toBeVisible();
      await setFilter(page, 'action', 'gate.ui.day');
      await setFilter(page, 'from', '2024-02-29');
      await setFilter(page, 'to', '2024-02-29');
      await expect(page.getByText('2024-02-29T12:00:00.000Z')).toBeVisible();

      for (const present of ['2024-02-29T00:00:00.000Z', '2024-02-29T23:59:59.999Z']) await expect(page.getByText(present), `${timezoneId}: ${present}`).toBeVisible();

      for (const absent of ['2024-02-28T23:59:59.999Z', '2024-03-01T00:00:00.000Z']) await expect(page.getByText(absent), `${timezoneId}: ${absent}`).toHaveCount(0);
      const last = requests.at(-1)!.searchParams;
      assert.equal(last.get('from'), '2024-02-29', `${timezoneId}: from`);
      assert.equal(last.get('to'), '2024-02-29', `${timezoneId}: to`);
    } finally { await context.close(); }
  }
});

test('[L14] a filter change drops the old cursor, and a slow older response never replaces the latest filter result', async ({ page, context }) => {
  const requests = recordListRequests(page);
  await openActivity(page, context, w.admin);
  await expect(page.getByText('bulk-000')).toBeVisible();
  await nextControl(page).click();
  await expect(page.getByText('bulk-049')).toBeVisible();
  assert.ok(requests.at(-1)!.searchParams.get('cursor'));
  await setFilter(page, 'action', 'gate.ui.guest');
  await expect(page.getByText('bulk-049')).toHaveCount(0);
  assert.equal(requests.at(-1)!.searchParams.get('cursor'), null, 'the old cursor stayed after a filter change');
  await setFilter(page, 'action', '');
  await expect(page.getByText('bulk-000')).toBeVisible();

  // The first filter's answer arrives after the second filter's: only the second may show.
  await page.route(LISTING, async (route) => {
    if (new URL(route.request().url()).searchParams.get('action') === 'gate.ui.slowa') await delay(3500);
    await route.continue();
  });
  await setFilter(page, 'action', 'gate.ui.slowa');
  await setFilter(page, 'action', 'gate.ui.person');
  await expect(page.getByText('person-row')).toBeVisible();
  await delay(4500);
  await expect(page.getByText('slow-a-1'), 'an older response replaced the latest result').toHaveCount(0);
  await expect(page.getByText('person-row')).toBeVisible();
});
