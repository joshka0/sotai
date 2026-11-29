/** Real app, real browser and real HTTP: no route interception or component stand-ins. */
import { test, expect, type Page, type Locator } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const password = 'Local-acceptance-password-2048!';

async function session(page: Page) {
  const credentials = { email: 'bootstrap@example.com', password };
  let signed = await page.request.post('/api/auth/sign-in/email', { data: credentials });

  if (!signed.ok()) signed = await page.request.post('/api/auth/sign-up/email', { data: { ...credentials, name: 'Example Administrator' } });
  expect(signed.ok(), await signed.text()).toBe(true);
  const state = await page.request.get('/api/auth/state');
  const user = (await state.json()).user;

  const made = await page.request.post('/api/spaces', {
    headers: { 'x-sotai-expected-principal': `user:${user.id}` },
    data: { name: `Access acceptance ${Date.now()}` },
  });

  expect(made.ok(), await made.text()).toBe(true);
  const space = await made.json();
  const slug = space.slug ?? space.space?.slug;
  expect(slug).toBeTruthy();

  const notes = await page.request.post('/api/folders', {
    headers: { 'x-sotai-expected-principal': `user:${user.id}` },
    data: { parent: slug, name: 'Personal working notes with a long descriptive folder name', restricted: true },
  });

  expect(notes.ok(), await notes.text()).toBe(true);

  return slug;
}

async function theme(page: Page, mode: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: mode });
  await page.addInitScript((mode) => {
    localStorage.setItem('sotai:theme', JSON.stringify(mode));
    localStorage.setItem('i18nextLng', 'en');
  }, mode);
}

async function readable(page: Page, dialog: Locator) {
  // Visibility starts before the opening fade ends; measure the settled dialog and its backdrop.
  await dialog.evaluate(async (el) => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const animations = new Set(el.getAnimations({ subtree: true }));

    for (let ancestor = el.parentElement; ancestor; ancestor = ancestor.parentElement)
      for (const animation of ancestor.getAnimations()) animations.add(animation);
    await Promise.all(
      [...animations]
        .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });

  const violations = await dialog.evaluate(async (el) => {
    const result = await (window as any).axe.run(el, { runOnly: ['color-contrast'] });

    return result.violations.map((v: any) => ({ id: v.id, nodes: v.nodes.map((n: any) => n.failureSummary) }));
  });

  expect(violations).toEqual([]);

  for (const control of await dialog.getByRole('button').all())
    if (await control.isVisible()) {
      const box = await control.boundingBox();
      expect(box?.width).toBeGreaterThan(0);
      expect(box?.height).toBeGreaterThan(0);
    }
}

test('H19 Access history is readable in both themes and fits phone width', async ({ page }) => {
  const space = await session(page);

  for (const mode of ['light', 'dark'] as const) {
    await theme(page, mode);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/s/${space}`);
    await page.getByRole('button', { name: 'Access', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: /Access history/i }).click();
    await readable(page, dialog);

    const geometry = await dialog.evaluate((el) => {
      const r = el.getBoundingClientRect();

      return { left: r.left, right: r.right, width: innerWidth, scroll: el.scrollWidth, client: el.clientWidth };
    });

    expect(geometry.left).toBeGreaterThanOrEqual(0);
    expect(geometry.right).toBeLessThanOrEqual(geometry.width);
    expect(geometry.scroll).toBeLessThanOrEqual(geometry.client + 1);
    await page.screenshot({ path: test.info().outputPath(`history-${mode}.png`), fullPage: true });
  }
});

test('O11 Only me switch and explanation are readable in both themes', async ({ page }) => {
  const space = await session(page);

  for (const mode of ['light', 'dark'] as const) {
    await theme(page, mode);
    await page.goto(`/s/${space}`);
    await page.getByRole('button', { name: 'New folder', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'New folder' });
    await expect(dialog.getByRole('switch', { name: /^Only me/ })).toBeVisible();
    await readable(page, dialog);
    await page.screenshot({ path: test.info().outputPath(`only-me-${mode}.png`), fullPage: true });
  }
});
