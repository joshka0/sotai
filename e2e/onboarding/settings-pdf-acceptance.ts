import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { createSpace, flatten, tree } from './api.ts';
import { Gate } from './gate.ts';
import { field, heading, saveBar, saveButton, settingsRoute, stored, tag } from './settings-acceptance.ts';
import { save } from '../theme/evidence.ts';

const header = (page: Page) => page.getByRole('textbox', { name: 'Header', exact: true });

const testPdf = (page: Page) => page.getByRole('button', { name: 'Test PDF', exact: true });

/** Every `window.open` of the page, with whether the press that caused it still counted as a user action. */
const watchOpens = (page: Page) =>
  page.addInitScript(() => {
    const real = window.open.bind(window);
    const opens: Array<{ url: string; active: boolean }> = [];
    (window as unknown as { __opens: typeof opens }).__opens = opens;
    window.open = (...args: Parameters<typeof window.open>) => {
      opens.push({ url: String(args[0] ?? ''), active: navigator.userActivation.isActive });

      return real(...args);
    };
  });

const opensOf = (page: Page) => page.evaluate(() => (window as unknown as { __opens: Array<{ url: string; active: boolean }> }).__opens);

const exportRequests = (page: Page) => {
  const seen: string[] = [];
  page.context().on('request', (request) => {
    const url = new URL(request.url());

    if (/\/export\.pdf$/.test(url.pathname)) seen.push(`${request.method()} ${url.pathname}`);

    if (url.pathname.endsWith('/appearance') && request.method() === 'PUT') seen.push('PUT appearance');
  });

  return seen;
};

export function settingsPdfAcceptance(g: Gate) {
  g.test('A5', 'SS-61/63 Test PDF with an unsaved header saves it, then opens the PDF of the home page in a new tab that the press opened', async () => {
    const slug = await createSpace(g.admin, `Settings pdf ${tag}`);
    const home = flatten(await tree(g.admin, slug)).find((item) => item.path === 'index.md');
    assert.ok(home, 'a new space starts with a root index.md');
    await g.withPage(g.admin, async (page) => {
      await watchOpens(page);
      const seen = exportRequests(page);
      await g.browser.goto(page, settingsRoute(slug, 'pdf'));
      await check(heading(page)).toBeVisible();
      await check(testPdf(page)).toBeEnabled();
      await header(page).click();
      await page.keyboard.type('Lab ');
      await page.getByRole('group', { name: 'Header: placeholders', exact: true }).getByRole('button', { name: '{{page}}', exact: true }).click();
      await check(saveBar(page)).toHaveText('1 unsaved change: pdf-header.html');
      await Promise.all([page.waitForEvent('popup'), testPdf(page).click()]);
      await check.poll(() => seen.filter((entry) => entry !== 'PUT appearance')).toEqual([`GET /api/pages/${home.id}/export.pdf`]);
      assert.equal(seen[0], 'PUT appearance', 'the header was saved before the PDF was asked for');
      assert.equal((await stored(g.admin, slug)).text('pdf-header.html'), 'Lab {{page}}');
      const opens = await opensOf(page);
      save(g.c.folder, 'settings-test-pdf-opens.json', opens);
      assert.equal(opens.length, 1, 'one tab');
      assert.equal(opens[0]!.active, true, 'the tab opened while the press still counted as a user action');
      await check(saveBar(page)).toHaveText(/^Saved at/);
    });
  });

  g.test('A5', 'SS-63 a refused save opens no PDF and closes the tab it opened; with no changes the PDF opens without a save', async () => {
    const slug = await createSpace(g.admin, `Settings pdf refused ${tag}`);
    await g.withPage(g.admin, async (page) => {
      const seen = exportRequests(page);
      await g.browser.goto(page, settingsRoute(slug, 'pdf'));
      await check(testPdf(page)).toBeEnabled();
      const isPut = (url: URL) => url.pathname === `/api/spaces/${slug}/appearance`;
      await page.route(isPut, (route) =>
        route.request().method() === 'PUT' ? route.fulfill({ status: 500, json: { error: 'repository is locked' } }) : route.continue(),
      );
      await header(page).click();
      await page.keyboard.type('x');
      const [opened] = await Promise.all([page.waitForEvent('popup'), testPdf(page).click()]);
      await check.poll(() => opened.isClosed()).toBe(true);
      await check(saveBar(page)).toContainText('Not saved:');
      assert.deepEqual(
        seen.filter((entry) => entry.endsWith('export.pdf')),
        [],
      );
      await page.unroute(isPut);
      await page.getByRole('button', { name: 'Discard', exact: true }).dispatchEvent('click');
      await check(saveBar(page)).toContainText('No unsaved changes');

      for (const close of await page.locator('[data-slot="toast-close"]').all()) await close.click({ force: true });
      await testPdf(page).click();
      await check.poll(() => seen.filter((entry) => entry.endsWith('export.pdf')).length).toBe(1);
      assert.equal(seen.includes('PUT appearance'), true, 'only the refused save was sent');
      assert.equal(seen.filter((entry) => entry === 'PUT appearance').length, 1);
    });
  });

  g.test('A5', 'SS-64 Test PDF in a space with no pages shows the no pages toast and opens no tab', async () => {
    const slug = await createSpace(g.admin, `Settings pdf empty ${tag}`);

    for (const item of flatten(await tree(g.admin, slug)).filter((item) => item.kind !== 'folder')) await g.admin.json(`/api/pages/${item.id}`, 'DELETE');
    await g.withPage(g.admin, async (page) => {
      await watchOpens(page);
      const seen = exportRequests(page);
      await g.browser.goto(page, settingsRoute(slug, 'pdf'));
      await check(testPdf(page)).toBeEnabled();
      await testPdf(page).click();
      await check(page.getByText('The space has no pages to print yet.')).toBeVisible();
      assert.deepEqual(await opensOf(page), []);
      assert.deepEqual(seen, []);
      await check(field(page, 'Site title')).toHaveCount(0);
    });
  });
}
