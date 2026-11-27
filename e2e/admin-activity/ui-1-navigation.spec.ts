// Admin Activity gate, browser cases U01, A07, A06 and V04: the route, the navigation entry, paging, filters, CSV and refusal. The shared setup is ui-fixture.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { test, expect, type Page } from '@playwright/test';
import { until } from './harness.ts';
import { parseCsv, CSV_HEADER } from './world.ts';
import { BASE } from './env.ts';
import { stack, w, viewer, spaceAdmin, admin2, NAME, LISTING, LISTING_PLAIN, control, exportControl, nextControl, allControls, signIn, setFilter, recordListRequests, openActivity, setUpUiFixture } from './ui-fixture.ts';

setUpUiFixture();

test('[U01] [A07] the Activity route, the admin navigation, the filters, next page and CSV download work for an instance admin who is in no space', async ({ page, context }) => {
  const requests = recordListRequests(page);
  await openActivity(page, context, admin2);

  for (const [name, locator] of allControls(page)) await expect(locator, `${name} control`).toBeVisible();
  await expect(page.getByText('person-row')).toBeVisible();
  await expect(page.getByText('bulk-000')).toBeVisible();

  // paging: 5 special rows and 45 bulk rows fill the first page of 50
  await expect(page.getByText('bulk-049')).toHaveCount(0);
  await nextControl(page).click();
  await expect(page.getByText('bulk-049')).toBeVisible();
  await expect(page.getByText('bulk-000')).toHaveCount(0);
  assert.ok(requests.at(-1)!.searchParams.get('cursor'), 'the next page request carries the cursor');

  // filters
  await setFilter(page, 'action', 'gate.ui.person');
  await expect(page.getByText('person-row')).toBeVisible();
  await expect(page.getByText('bulk-049')).toHaveCount(0);
  assert.equal(requests.at(-1)!.searchParams.get('action'), 'gate.ui.person');
  assert.equal(requests.at(-1)!.searchParams.get('cursor'), null, 'a filter change starts a new traversal');
  await setFilter(page, 'action', '');
  await expect(page.getByText('bulk-000')).toBeVisible();
  assert.ok(!requests.at(-1)!.searchParams.get('action'), 'clearing the filter leaves a hidden constraint');

  // the person filter, by the person's name
  await setFilter(page, 'person', viewer.id, viewer.name);
  await expect(page.getByText('person-row')).toBeVisible();
  assert.equal(requests.at(-1)!.searchParams.get('actorId'), viewer.id);
  await setFilter(page, 'person', '');
  assert.ok(!requests.at(-1)!.searchParams.get('actorId'), 'clearing the person leaves a hidden constraint');

  // CSV download of the filtered list
  await setFilter(page, 'action', 'gate.ui.person');
  await expect(page.getByText('bulk-000')).toHaveCount(0);
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15_000 }), exportControl(page).click()]);
  assert.match(download.suggestedFilename(), /\.csv$/i);
  const rows = parseCsv(fs.readFileSync((await download.path())!, 'utf8'));
  assert.deepEqual(rows[0], CSV_HEADER);
  assert.ok(rows.slice(1).some((r) => r[5] === 'gate.ui.person' && r[6] === 'person-row'), 'the file lacks the filtered row');
  assert.ok(rows.slice(1).every((r) => r[5] !== 'gate.ui.bulk'), 'the file ignores the selected filter');
});

test('[U01] the admin navigation shows Activity to an instance admin and not to a viewer or a space admin', async ({ page, context }) => {
  // Today's admin entries (Users, Spaces, Assistant analytics, General) are menu items of the "User menu" button.
  const openMenu = async (p: Page) => { await p.getByRole('button', { name: /user menu/i }).click(); await expect(p.getByRole('menuitem').first()).toBeVisible(); };

  const entry = (p: Page) => p.getByRole('menuitem', { name: NAME.nav });
  await signIn(context, admin2);
  await page.goto('/');
  await openMenu(page);
  await expect(page.getByRole('menuitem', { name: /assistant analytics/i }), 'control: the other admin entries are in this menu').toBeVisible();
  await expect(entry(page), 'an admin finds Activity in the admin navigation').toBeVisible();
  await entry(page).click();
  await expect(page).toHaveURL(/\/admin\/activity\/?$/);
  await expect(page.getByRole('heading', { name: NAME.heading }).first()).toBeVisible();

  for (const person of [viewer, spaceAdmin]) {
    await signIn(context, person);
    await page.goto('/');
    await openMenu(page);
    await expect(page.getByRole('menuitem', { name: /sign out/i }), 'control: the menu is open').toBeVisible();
    expect(await entry(page).count(), `${person.name} sees an Activity entry`).toBe(0);
  }
});

test('[A06] a non-admin gets no Activity rows by direct navigation, and nothing stays after sign-out and back', async ({ page, context }) => {
  const statuses: number[] = [];
  const bodies: string[] = [];
  page.on('response', async (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/admin/activity')) { statuses.push(r.status()); bodies.push(await r.text().catch(() => '')); }
  });

  for (const person of [viewer, spaceAdmin]) {
    await signIn(context, person);
    await page.goto('/admin/activity');
    await delay(2500);
    const text = (await page.locator('body').innerText()).toLowerCase();
    assert.ok(!/bulk-\d|gate\.ui|person-row/.test(text), `${person.name} sees Activity rows`);
    assert.ok(!text.includes(w.admin.email.toLowerCase()), `${person.name} sees an admin address`);
  }

  assert.ok(statuses.every((s) => s === 403), `non-admin Activity requests answered ${statuses}`);
  assert.ok(bodies.every((b) => !b.includes('items')), 'a refusal carried rows');

  // An admin opens Activity and signs out; the back button and a reload must not show the rows again.
  const leaver = await w.otherAdmin('uileaver');
  await openActivity(page, context, leaver);
  await expect(page.getByText('person-row')).toBeVisible();
  const out = await context.request.post('/api/auth/sign-out', { headers: { Origin: BASE, 'x-sotai-expected-principal': `user:${leaver.id}`, 'content-type': 'application/json' }, data: {} });
  assert.ok(out.ok(), `sign-out answered ${out.status()}`);
  await page.goto('/');
  await page.goBack();
  await delay(2500);
  assert.ok(!/bulk-\d|person-row/.test(await page.locator('body').innerText()), 'rows are visible after sign-out and back');
  await page.reload();
  await delay(2000);
  assert.ok(!/bulk-\d|person-row/.test(await page.locator('body').innerText()), 'rows are visible after sign-out and reload');
});

test('[V04] opening the page leaves a bounded, stable number of view events', async ({ page, context }) => {
  await signIn(context, w.admin);
  await delay(1500);
  const before = (await stack.viewEvents(w.admin.id)).length;
  await page.goto('/admin/activity');
  await expect(page.getByText('person-row')).toBeVisible();
  await until(async () => (await stack.viewEvents(w.admin.id)).length > before, 10_000, 'a view event after the page opened');
  const counts: number[] = [];

  for (let i = 0; i < 6; i++) { await delay(600); counts.push((await stack.viewEvents(w.admin.id)).length - before); }

  assert.equal(new Set(counts).size, 1, `view events keep growing without a request: ${counts}`);
  assert.ok(counts[0]! >= 1 && counts[0]! <= 4, `one page open left ${counts[0]} view events`);
});
