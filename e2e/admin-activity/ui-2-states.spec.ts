// Admin Activity gate, browser cases U02 to U05 and L15: rows, states, keyboard and layout. The shared setup is ui-fixture.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { test, expect, type Page } from '@playwright/test';
import { until, unique } from './harness.ts';
import { parseCsv, CSV_HEADER } from './world.ts';
import { BASE } from './env.ts';
import {
  stack,
  w,
  viewer,
  spaceAdmin,
  admin2,
  NAME,
  LISTING,
  LISTING_PLAIN,
  control,
  exportControl,
  nextControl,
  allControls,
  signIn,
  setFilter,
  recordListRequests,
  openActivity,
  setUpUiFixture,
} from './ui-fixture.ts';

setUpUiFixture();

test('[U02] [L15] each row shows time, person, action and target; an unknown person or target is not a known one, and an unresolvable target still renders; metadata is text, not HTML', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    (window as any).__xss = undefined;
  });
  await openActivity(page, context, w.admin);

  const rowOf = (marker: string) =>
    page
      .getByText(marker, { exact: false })
      .first()
      .locator('xpath=ancestor-or-self::*[self::tr or @role="row" or self::li or @role="listitem" or self::article][1]');

  const person = rowOf('person-row');
  await expect(person).toContainText('gate.ui.person');
  await expect(person).toContainText(new RegExp(`${viewer.name}|${viewer.email}`));
  await expect(person).toContainText(/2030|2031|Jan/);
  const guest = rowOf('gate.ui.guest');
  const guestText = await guest.innerText();

  for (const known of [viewer, spaceAdmin, w.admin, admin2])
    assert.ok(!guestText.includes(known.name) && !guestText.includes(known.email), 'a guest row names a real person');
  assert.ok(/[^\s]/.test(guestText.replace('gate.ui.guest', '')), 'the guest row shows nothing for its person and time');
  const ghost = rowOf('01M0000000000000000GHOST00');
  await expect(ghost, 'a target that no page has still shows as the stored text').toContainText('gate.ui.ghost');
  await expect(page.getByRole('heading', { name: NAME.heading }).first(), 'an unresolvable target crashed the page').toBeVisible();
  await delay(1000);
  assert.equal(await page.evaluate(() => (window as any).__xss), undefined, 'metadata or a target ran script');
  assert.equal(await page.locator('#xss-target, img[src="x"]').count(), 0, 'metadata or a target became HTML elements');
  assert.equal(await page.locator('b#xss-target').count(), 0);
});

test('[U03] loading, no matches and a failed request each show a state that assistive technology announces, and a failure can be retried', async ({
  page,
  context,
}) => {
  await signIn(context, w.admin);
  // loading
  await page.route(LISTING, async (route) => {
    await delay(2500);
    await route.continue();
  });
  await page.route(LISTING_PLAIN, async (route) => {
    await delay(2500);
    await route.continue();
  });
  await page.goto('/admin/activity');
  await expect(page.locator('[role="status"], [aria-busy="true"], [role="progressbar"]').first(), 'a loading state for assistive technology').toBeVisible({
    timeout: 2000,
  });
  await expect(page.getByText('person-row')).toBeVisible({ timeout: 10_000 });
  assert.equal(await page.locator('[aria-busy="true"]').count(), 0, 'the loading state never ended');
  await page.unroute(LISTING);
  await page.unroute(LISTING_PLAIN);

  // no matches
  await setFilter(page, 'action', `gate.nothing.${unique()}`);
  await expect(page.getByText(NAME.empty).first()).toBeVisible();
  await expect(page.getByText('person-row')).toHaveCount(0);
  await setFilter(page, 'action', '');
  await expect(page.getByText('person-row')).toBeVisible();

  // failure and retry
  const fail = async (route: any) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal server error' }) });
  await page.route(LISTING, fail);
  await page.route(LISTING_PLAIN, fail);
  await page.reload();
  await expect(page.getByRole('alert').first(), 'an error announced as an alert').toBeVisible();
  await expect(page.getByRole('alert').first()).not.toBeEmpty();
  assert.equal(await page.getByText('person-row').count(), 0, 'a stale success is shown beside the error');
  assert.equal(await page.locator('[aria-busy="true"]').count(), 0, 'an endless spinner beside the error');
  await page.unroute(LISTING, fail);
  await page.unroute(LISTING_PLAIN, fail);
  await page.getByRole('button', { name: NAME.retry }).first().click();
  await expect(page.getByText('person-row')).toBeVisible();
});

test('[U04] every control is reachable and named from the keyboard, and shows a visible focus', async ({ page, context }) => {
  await openActivity(page, context, w.admin);
  await expect(page.getByText('bulk-000')).toBeVisible();
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  const seen: { name: string; visible: boolean }[] = [];

  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');

    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;

      if (!el || el === document.body) return null;
      const label = (el as HTMLInputElement).labels?.[0]?.innerText;

      const by = el
        .getAttribute('aria-labelledby')
        ?.split(' ')
        .map((id) => document.getElementById(id)?.innerText ?? '')
        .join(' ');

      const name = (el.getAttribute('aria-label') || by || label || el.innerText || el.getAttribute('title') || '').trim();

      const ring = (node: Element | null) => {
        if (!node) return false;
        const s = getComputedStyle(node);

        return (
          (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) ||
          (s.boxShadow !== 'none' && s.boxShadow !== '') ||
          node.hasAttribute('data-focus-visible')
        );
      };

      return { name, visible: ring(el) || ring(el.parentElement) || ring(el.parentElement?.parentElement ?? null) };
    });

    if (info) seen.push(info);
  }

  const reached = (re: RegExp) => seen.find((s) => re.test(s.name));

  for (const [what, re] of [
    ['person', NAME.person],
    ['action', NAME.action],
    ['space', NAME.space],
    ['page', NAME.page],
    ['from', NAME.from],
    ['to', NAME.to],
    ['next page', NAME.next],
    ['CSV export', NAME.csv],
  ] as const) {
    const hit = reached(re);
    assert.ok(
      hit,
      `${what} is not reachable by Tab with an accessible name (saw: ${seen
        .map((s) => s.name)
        .filter(Boolean)
        .slice(0, 25)
        .join(' | ')})`,
    );
    assert.ok(hit.visible, `${what} shows no focus indicator`);
  }

  assert.ok(
    seen.every((s) => s.name !== ''),
    `a focusable control has no accessible name (${seen.filter((s) => s.name === '').length} found)`,
  );
});

for (const scheme of ['light', 'dark'] as const) {
  test(`[U05] at 390x844 and 1440x900 every control is reachable and nothing overlaps, in ${scheme} mode`, async ({ page, context }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 390, height: 844 });
    await openActivity(page, context, w.admin);
    await expect(page.getByText('bulk-000')).toBeVisible();

    for (const [name, locator] of allControls(page)) {
      await locator.scrollIntoViewIfNeeded();
      const box = await locator.boundingBox();
      assert.ok(box, `${name} has no box at 390 wide`);
      assert.ok(box.x >= -1 && box.x + box.width <= 391, `${name} is clipped at 390 wide (x ${box.x}, width ${box.width})`);
      assert.ok(box.width >= 8 && box.height >= 8, `${name} is collapsed at 390 wide`);
    }

    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
      'the page scrolls sideways at 390 wide',
    );
    await page.screenshot({ path: `e2e/admin-activity/artifacts/test-results/u05-${scheme}-390.png`, fullPage: true });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await expect(page.getByText('bulk-000')).toBeVisible();
    const boxes: [string, { x: number; y: number; width: number; height: number }][] = [];

    for (const [name, locator] of allControls(page)) {
      const box = await locator.boundingBox();
      assert.ok(box, `${name} has no box at 1440 wide`);
      boxes.push([name, box]);
    }

    for (let i = 0; i < 5; i++) {
      const row = await page.getByText(`bulk-00${i}`).first().boundingBox();
      assert.ok(row, `row ${i} has no box`);
      boxes.push([`row ${i}`, row]);
    }

    for (let a = 0; a < boxes.length; a++)
      for (let b = a + 1; b < boxes.length; b++) {
        const [na, A] = boxes[a]!;
        const [nb, B] = boxes[b]!;

        const overlap =
          Math.max(0, Math.min(A.x + A.width, B.x + B.width) - Math.max(A.x, B.x)) * Math.max(0, Math.min(A.y + A.height, B.y + B.height) - Math.max(A.y, B.y));

        assert.ok(overlap < 4, `${na} overlaps ${nb} at 1440 wide`);
      }

    await page.screenshot({ path: `e2e/admin-activity/artifacts/test-results/u05-${scheme}-1440.png`, fullPage: true });
  });
}
