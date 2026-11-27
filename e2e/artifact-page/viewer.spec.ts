// Browser cases: the shared viewer on the normal page route: frame attributes, outside label, Stop. Titles start with the failure-list id; README.md maps them to plants.
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { anonymous, type Person } from './appInterface.ts';
import { counterBase, foreignBase, proxyBase } from './env.ts';
import { probeHtml } from './probe.ts';
import { as, counts, direct, framed, log, ran, threw, useGate, world } from './harness.ts';

useGate();

test('[AF02] the shared viewer frames an artifact with sandbox allow-scripts only, an empty allow and no referrer', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  await page.goto(`${proxyBase}${fx.pageRoute}`);
  await expect(page.locator(`iframe[src*="/a/${fx.id}"]`), 'the artifact page must mount the artifact frame').toHaveCount(1, { timeout: 30_000 });
  await page.waitForTimeout(500);
  const attrs = await page.locator('iframe[src*="/a/"]').evaluateAll(list => list.map(f => ({ sandbox: f.getAttribute('sandbox'), allow: f.getAttribute('allow'), referrer: f.getAttribute('referrerpolicy'), srcdoc: f.hasAttribute('srcdoc') })));

  for (const f of attrs) {
    expect((f.sandbox ?? '').split(/\s+/).filter(Boolean), 'sandbox tokens').toEqual(['allow-scripts']);
    expect(f.allow ?? '', 'allow attribute').toBe('');
    expect(f.referrer, 'referrerpolicy').toBe('no-referrer');
    expect(f.srcdoc, 'srcdoc').toBe(false);
  }
});

test('[AF04b] the application draws its own label outside the artifact frame', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  await page.goto(`${proxyBase}${fx.pageRoute}`);
  const viewer = page.getByTestId('html-artifact-viewer');
  await expect(viewer, 'the viewer section').toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('html-artifact-frame'), 'harness: the frame must be mounted').toBeVisible();
  await expect(viewer.getByText(/sandboxed content/i).first(), 'the label outside the frame').toBeVisible();
});

test('[AF12] the Stop control removes the frame and disables itself', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  await page.goto(`${proxyBase}${fx.pageRoute}`);
  await expect(page.getByTestId('html-artifact-frame'), 'harness: the frame must be mounted').toBeVisible({ timeout: 30_000 });
  const stop = page.getByTestId('html-artifact-viewer').getByRole('button', { name: 'Stop' });
  await stop.click();
  await expect(page.getByTestId('html-artifact-frame'), 'the frame after Stop').toHaveCount(0);
  await expect(stop, 'the Stop button after use').toBeDisabled();
});
