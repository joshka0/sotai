// Real-browser cases for the table on its routes: the host, the share and public pages, the header's presence and export menu, deep links, the phone, and the language (TP-164 to TP-182, TP-189 to TP-198, TP-202).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { createSpace } from './api.ts';
import { Gate } from './gate.ts';
import { followDocumentLink } from './root-observation.ts';
import { note } from '../theme/evidence.ts';
import {
  type Fixture,
  COLUMNS,
  addView,
  bodyRows,
  cellAt,
  clipboardText,
  editorInput,
  gridOf,
  makeTable,
  open,
  openEditors,
  plainRow,
  rowName,
  scroller,
  search,
  session,
  snapshot,
  storedAt,
  watch,
} from './table-native-fixture.ts';

const tableRows = (count = 30) => Array.from({ length: count }, (_, n) => plainRow(n));

const header = (page: Page) => page.locator('header');

const presence = (page: Page, text: RegExp) => header(page).getByRole('button', { name: text });

const mentionable = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (/mentionable/.test(request.url())) seen.push(request.url());
  });

  return seen;
};

const viewOnly = (page: Page) => page.getByText('View only', { exact: true });

async function readOnlyChrome(page: Page) {
  await check(viewOnly(page)).toBeVisible();
  await check(page.getByRole('button', { name: 'Add column' })).toHaveCount(0);
  await check(page.getByRole('button', { name: 'Add row', exact: true })).toHaveCount(0);
  await check(page.getByRole('button', { name: /^Column menu for/ })).toHaveCount(0);
  await check(page.locator('[data-resize-handle]')).toHaveCount(0);
  await check(page.getByRole('button', { name: 'Add view' })).toHaveCount(0);
}

export function nativeTableSurfaces(g: Gate, fixture: () => Fixture) {
  g.test(
    'A5',
    'TP-164/165/166 the host starts with views, toolbar and grid, edits a cell, and starts again after leaving the route and coming back',
    async () => {
      const fx = fixture();
      const table = await makeTable(g, fx.space, 'Native host table', COLUMNS, tableRows());
      await session(g, g.admin, async (page) => {
        const w = watch(page, table);
        await open(g, page, fx, table);

        for (const name of ['Filter', 'Sort', 'Columns', 'Add view']) await check(page.getByRole('button', { name, exact: true })).toBeVisible();
        await check(page.getByRole('tablist', { name: 'Views' })).toBeVisible();
        await check(search(page)).toBeVisible();
        assert.equal(
          await page.locator('[data-onboarding-table]').evaluate((el) => el.classList.contains('ph-mask')),
          true,
          'the table area is not masked in recordings',
        );
        await check(page.getByRole('navigation', { name: 'Outline' })).toHaveCount(0);
        await cellAt(page, 2, 0).dblclick();
        await check(editorInput(page)).toBeFocused();
        await page.keyboard.insertText('Edited in the host');
        await page.keyboard.press('Enter');
        await check.poll(() => storedAt(g.admin, table, 2, 'name'), { timeout: 15_000 }).toBe('Edited in the host');
        await (
          await followDocumentLink(page, `/s/${fx.space}`)
        ).evaluate((el) => {
          if (el instanceof HTMLAnchorElement) el.click();
        });
        await check(gridOf(page)).toHaveCount(0, { timeout: 15_000 });
        await check.poll(() => w.closed, { timeout: 10_000 }).toBe(1);
        await (
          await followDocumentLink(page, `/s/${fx.space}/p/${table.id}`)
        ).evaluate((el) => {
          if (el instanceof HTMLAnchorElement) el.click();
        });
        await check(gridOf(page)).toBeVisible({ timeout: 20_000 });
        await check(cellAt(page, 2, 0)).toHaveText('Edited in the host');
        await cellAt(page, 3, 0).dblclick();
        await check(editorInput(page)).toBeFocused();
        await page.keyboard.insertText('Edited again');
        await page.keyboard.press('Enter');
        await check.poll(() => storedAt(g.admin, table, 3, 'name'), { timeout: 15_000 }).toBe('Edited again');
        assert.deepEqual([w.opened, w.errors], [2, []]);
        note(`sockets opened ${w.opened}, closed ${w.closed}`);
      });
    },
  );

  g.test(
    'A5',
    'TP-179/180/181 a share link opens the table read-only, joins with the token, asks for no people, and still filters, sorts, searches, exports and copies',
    async () => {
      const fx = fixture();
      const table = await makeTable(g, fx.space, 'Native share table', COLUMNS, tableRows());
      const token = z.string().parse((await g.admin.json(`/api/nodes/${table.id}/share-links`, 'POST', {})).token);
      const context = await g.browser.context(null);
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: g.stack.base });

      try {
        const page = await context.newPage();
        const asked = mentionable(page);
        const sockets: string[] = [];
        page.on('websocket', (socket) => {
          sockets.push(socket.url());
        });
        await g.browser.goto(page, `/share/${token}`);
        await check(gridOf(page)).toBeVisible({ timeout: 30_000 });
        await readOnlyChrome(page);
        assert.ok(
          sockets.some((url) => url.includes(`/collab/${table.id}`) && url.includes(`share=${token}`)),
          `no room socket with the token: ${sockets.join(' ')}`,
        );
        assert.deepEqual(asked, [], 'the guest asked for the people list');
        await cellAt(page, 2, 0).click();
        await page.keyboard.press('Enter');
        await page.keyboard.press('x');
        await page.keyboard.press('Delete');
        await page.waitForTimeout(700);
        await check(openEditors(page)).toHaveCount(0);
        assert.equal(await storedAt(g.admin, table, 2, 'name'), rowName(2));
        await page.keyboard.press('ControlOrMeta+c');
        await check.poll(() => clipboardText(page)).toBe(rowName(2));
        await page.getByRole('button', { name: 'Sort', exact: true }).click();
        await page.getByRole('button', { name: 'Add sort' }).click();
        await page.getByRole('combobox', { name: 'Direction' }).selectOption('desc');
        await page.keyboard.press('Escape');
        await check(cellAt(page, 0, 0)).toHaveText(rowName(29));
        await check(page.getByText('Draft', { exact: true })).toBeVisible();
        await check(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
        await search(page).fill('Row 00007');
        await check(bodyRows(page)).toHaveCount(1);
        await page.locator('[data-native-table]').getByRole('button', { name: 'Export', exact: true }).click();
        await check(page.getByRole('menu', { name: 'Export formats' })).toBeVisible();
        await g.browser.shot(page, 'native-table-share');
      } finally {
        await context.close();
      }
    },
  );

  g.test('A5', 'TP-182 a table on a public site page opens read-only without asking for the people list', async () => {
    const space = await createSpace(g.admin, 'Native public workspace');
    const table = await makeTable(g, space, 'Native public table', COLUMNS, tableRows());
    await g.admin.json(`/api/nodes/${space}/publication`, 'PUT', {});
    await g.admin.json(`/api/spaces/${space}/public-settings`, 'PUT', {
      subdomain: null,
      domain: 'table.localhost',
      allowDownload: false,
      allowAssistant: false,
      indexing: false,
      primaryHost: 'path',
    });
    const context = await g.browser.context(null);

    try {
      const page = await context.newPage();
      const asked = mentionable(page);
      const sockets: string[] = [];
      page.on('websocket', (socket) => {
        sockets.push(socket.url());
      });
      await g.browser.goto(page, `/public/${space}/p/${table.id}`);
      await check(gridOf(page)).toBeVisible({ timeout: 30_000 });
      await readOnlyChrome(page);
      assert.ok(sockets.some((url) => url.includes(`/collab/${table.id}`)));
      assert.deepEqual(asked, []);
      await check(page.getByRole('button', { name: 'User menu' })).toHaveCount(0);
      await cellAt(page, 1, 0).click();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
      await check(openEditors(page)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  g.test(
    'A5',
    'TP-172/173 the header counts the people in the room, a share guest included, and its export menu lists the views and follows the active view and a rename',
    async () => {
      const fx = fixture();
      const table = await makeTable(g, fx.space, 'Native header table', COLUMNS, tableRows());

      const second = await addView(g, table, {
        name: 'Open work',
        columns: { hidden: [], order: [], width: {} },
        sort: [],
        filter: { op: 'and', rules: [] },
        frozen: 0,
        rowHeight: 'short',
      });

      const [firstView] = (await snapshot(g.admin, table)).views;
      const first = firstView.id;
      const firstName = String(firstView.name);
      const token = z.string().parse((await g.admin.json(`/api/nodes/${table.id}/share-links`, 'POST', {})).token);
      await session(g, g.admin, async (mine) => {
        await open(g, mine, fx, table);
        const guest = await g.browser.context(null);
        const guestPage = await guest.newPage();
        await session(g, fx.editor, async (theirs) => {
          await open(g, theirs, fx, table);
          await check(presence(mine, /2 people here now/)).toBeVisible({ timeout: 20_000 });
          await g.browser.goto(guestPage, `/share/${token}`);
          await check(gridOf(guestPage)).toBeVisible({ timeout: 30_000 });
          await check(presence(mine, /3 people here now/)).toBeVisible({ timeout: 20_000 });
          await (
            await followDocumentLink(theirs, `/s/${fx.space}`)
          ).evaluate((el) => {
            if (el instanceof HTMLAnchorElement) el.click();
          });
          await check(presence(mine, /2 people here now/)).toBeVisible({ timeout: 20_000 });
        });
        await guest.close();
        await check(presence(mine, /here now/)).toHaveCount(0, { timeout: 20_000 });
        const views = () => mine.getByRole('combobox', { name: /Table view/ });
        const exportButton = header(mine).getByRole('button', { name: 'Export', exact: true });
        await exportButton.click();
        await check(views()).toBeVisible();
        assert.deepEqual(await views().locator('option').allInnerTexts(), [firstName, 'Open work']);
        await check(views()).toHaveValue(first);
        await mine.keyboard.press('Escape');
        await mine.getByRole('tab', { name: /Open work/ }).click();
        await exportButton.click();
        await check(views()).toHaveValue(second);
        await mine.keyboard.press('Escape');
        await mine.getByRole('button', { name: /^View menu for/ }).click();
        await mine.getByRole('menuitem', { name: 'Rename' }).click();
        await mine.getByLabel('View name').fill('Active work');
        await mine.keyboard.press('Enter');
        await exportButton.click();
        await check(views().locator('option').nth(1)).toHaveText('Active work');
        await mine.keyboard.press('Escape');
      });
    },
  );

  // Russian: none of these toolbar words is spelled as in English (German writes "Filter" too).
  g.test('A5', 'TP-197 a change of interface language changes the table texts without a reload', async () => {
    const fx = fixture();
    const table = await makeTable(g, fx.space, 'Native language table', COLUMNS, tableRows());
    const bundle = z.object({ _language: z.string() }).parse(JSON.parse(fs.readFileSync(new URL('../../web/src/app/i18n/ru.json', import.meta.url), 'utf8')));

    const words = z
      .object({ toolbar: z.object({ filter: z.string(), sort: z.string() }), view: z.object({ add: z.string() }) })
      .parse(JSON.parse(fs.readFileSync(new URL('../../web/src/tables/i18n/ru.json', import.meta.url), 'utf8')));

    try {
      await session(g, g.admin, async (page) => {
        await open(g, page, fx, table);
        await check(page.getByRole('button', { name: 'Filter', exact: true })).toBeVisible();
        await page.evaluate(() => {
          (window as unknown as { gateKept: number }).gateKept = 1;
          const row = document.querySelector('[role="row"][aria-rowindex="3"]') as (HTMLElement & { gateRow?: number }) | null;

          if (row) row.gateRow = 1;
        });
        await page.getByRole('button', { name: 'User menu', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
        await page.getByRole('dialog', { name: 'Personal settings', exact: true }).getByRole('button', { name: bundle._language, exact: true }).click();
        await page.keyboard.press('Escape');
        await check(page.getByRole('button', { name: words.toolbar.filter, exact: true })).toBeVisible();
        await check(page.getByRole('button', { name: words.view.add, exact: true })).toBeVisible();
        await check(page.getByRole('button', { name: 'Filter', exact: true })).toHaveCount(0);
        await check(page.getByRole('button', { name: 'Add view', exact: true })).toHaveCount(0);
        assert.equal(await page.evaluate(() => (window as unknown as { gateKept?: number }).gateKept), 1, 'the language change reloaded the page');
        assert.equal(
          await page.locator('[role="row"][aria-rowindex="3"]').evaluate((el) => (el as HTMLElement & { gateRow?: number }).gateRow === 1),
          true,
          'the grid was rebuilt',
        );
        await g.browser.shot(page, 'native-table-russian');
      });
    } finally {
      await g.admin.json('/api/me/preferences', 'PATCH', { lang: 'en' });
    }
  });
}
