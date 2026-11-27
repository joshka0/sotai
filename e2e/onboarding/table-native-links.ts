// Real-browser cases for deep links, the phone layout and moving between tables (TP-174 to TP-178, TP-189 to TP-194, TP-202, TP-203).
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

/** An editor sees two Add column buttons: the header's and the one in the add-row line. */
const addColumnInLine = (page: Page) => page.locator('.fk-grid__add-row').getByRole('button', { name: 'Add column', exact: true });

const viewOnly = (page: Page) => page.getByText('View only', { exact: true });

async function readOnlyChrome(page: Page) {
  await check(viewOnly(page)).toBeVisible();
  await check(page.getByRole('button', { name: 'Add column' })).toHaveCount(0);
  await check(page.getByRole('button', { name: 'Add row', exact: true })).toHaveCount(0);
  await check(page.getByRole('button', { name: /^Column menu for/ })).toHaveCount(0);
  await check(page.locator('[data-resize-handle]')).toHaveCount(0);
  await check(page.getByRole('button', { name: 'Add view' })).toHaveCount(0);
}

export function nativeTableLinks(g: Gate, fixture: () => Fixture) {
  g.test(
    'A5',
    'TP-174/175/176/177/178 a ?row= link opens the row, an in-app jump opens another without a reload, a hidden row opens with the filters off, a missing row says so, and Copy link keeps the path',
    async () => {
      const fx = fixture();
      const table = await makeTable(g, fx.space, 'Native deep link table', COLUMNS, tableRows());
      const rows = (await snapshot(g.admin, table)).rows;
      const base = `/s/${fx.space}/p/${table.id}`;
      await session(g, g.admin, async (page) => {
        const w = watch(page, table);
        await g.browser.goto(page, `${base}?row=${rows[4].id}`);
        const panel = page.getByRole('dialog', { name: 'Row panel' });
        await check(panel).toBeVisible({ timeout: 30_000 });
        await check(panel).toContainText('Row 5 of 30');
        await page.evaluate(() => {
          (window as unknown as { gateLoaded: number }).gateLoaded = 1;
        });
        await (
          await followDocumentLink(page, `${base}?row=${rows[9].id}`)
        ).evaluate((el) => {
          if (el instanceof HTMLAnchorElement) el.click();
        });
        await check(panel).toContainText('Row 10 of 30');
        assert.equal(await page.evaluate(() => (window as unknown as { gateLoaded?: number }).gateLoaded), 1, 'the jump reloaded the page');
        assert.equal(w.opened, 1);
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: g.stack.base });
        await g.browser.goto(page, `${base}?foo=1&row=${rows[4].id}`);
        await check(panel).toBeVisible({ timeout: 30_000 });
        await panel.getByRole('button', { name: 'Copy a link to this row' }).click();
        await check.poll(() => clipboardText(page)).toBe(`${g.stack.base}${base}?row=${rows[4].id}`);
        await page.keyboard.press('Escape');
        await check(panel).toHaveCount(0);
        await g.browser.goto(page, `${base}?row=gone-row`);
        await check(page.getByText('The row this link points at is no longer in the table.')).toBeVisible({ timeout: 30_000 });
        await check(panel).toHaveCount(0);
      });

      const filtered = await makeTable(g, fx.space, 'Native hidden row table', COLUMNS, tableRows(), {
        filter: { op: 'and', rules: [{ column: 'qty', operator: 'gt', value: 10 }] },
      });

      const hidden = (await snapshot(g.admin, filtered)).rows[3].id;
      await session(g, g.admin, async (page) => {
        await g.browser.goto(page, `/s/${fx.space}/p/${filtered.id}?row=${hidden}`);
        await check(page.getByRole('dialog', { name: 'Row panel' })).toBeVisible({ timeout: 30_000 });
        await check(page.getByText('Show without filters')).toBeVisible();
        await check(bodyRows(page).first()).toBeVisible();
        assert.ok((await page.getByText(rowName(3), { exact: true }).count()) >= 1, 'the filters still hide the linked row');
        await page.getByRole('button', { name: 'Apply the filters again' }).click();
        await check(page.getByText('Show without filters')).toHaveCount(0);
        await check(page.getByRole('dialog', { name: 'Row panel' })).toHaveCount(0);
      });
    },
  );

  g.test(
    'A5',
    'TP-190/191/192/193/194 on a phone Filter opens a sheet that a press on the dimmed area closes, the row panel fills the screen, buttons are 40 px tall, and Column adds a column in place',
    async () => {
      const fx = fixture();
      const table = await makeTable(g, fx.space, 'Native phone table', COLUMNS, tableRows());
      await session(g, g.admin, async (page) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await open(g, page, fx, table);

        for (const name of ['Filter', 'Sort', 'Columns', 'Add column']) {
          const box = await (name === 'Add column' ? addColumnInLine(page) : page.getByRole('button', { name, exact: true }).last()).boundingBox();
          assert.ok(box && box.height >= 40, `${name} is ${box?.height} px tall`);
        }

        const filter = page.getByRole('button', { name: 'Filter', exact: true });
        const sheet = page.getByRole('dialog', { name: 'Filter' });
        await filter.click();
        await check(sheet).toBeVisible();
        const box = await sheet.boundingBox();
        assert.ok(
          box && Math.round(box.width) === 390 && box.height <= 844 * 0.8 + 1 && Math.round(box.y + box.height) === 844,
          `the sheet is ${JSON.stringify(box)}`,
        );
        await sheet.click({ position: { x: 20, y: 15 } });
        await check(sheet).toBeVisible();
        await page.locator('[data-sheet-backdrop]').click({ position: { x: 200, y: 200 } });
        await check(sheet).toHaveCount(0);
        await page.locator('[data-row-expand]').first().click();
        const row = page.getByRole('dialog', { name: 'Row panel' });
        await check(row).toBeVisible();
        const full = await row.boundingBox();
        assert.ok(full && Math.round(full.width) === 390 && Math.round(full.height) === 844, `the row panel is ${JSON.stringify(full)}`);
        await row.getByRole('button', { name: 'Close' }).click();
        await check(row).toHaveCount(0);
        const before = await scroller(page).evaluate((el) => el.scrollLeft);
        await addColumnInLine(page).click();
        await page.getByRole('option', { name: 'Number' }).click();
        await check.poll(async () => (await snapshot(g.admin, table)).columns.length, { timeout: 15_000 }).toBe(COLUMNS.length + 1);
        assert.equal(await scroller(page).evaluate((el) => el.scrollLeft), before, 'adding a column scrolled the grid');
      });
    },
  );

  g.test(
    'A5',
    'TP-189/192 the layout follows the window at once: a panel is a sheet below 768 px, and the row panel is a 20 rem column beside the grid above it',
    async () => {
      const fx = fixture();
      const table = await makeTable(g, fx.space, 'Native resize table', COLUMNS, tableRows());
      await session(g, g.admin, async (page) => {
        await page.setViewportSize({ width: 1000, height: 800 });
        await open(g, page, fx, table);
        await page.getByRole('button', { name: 'Filter', exact: true }).click();
        const panel = page.getByRole('dialog', { name: 'Filter' });
        await check(panel).toBeVisible();
        assert.ok((await panel.boundingBox())!.width < 500, 'a wide screen shows a popover (the Filter panel is 26 rem wide)');
        await page.setViewportSize({ width: 700, height: 800 });
        await check.poll(async () => Math.round((await panel.boundingBox())?.width ?? 0), { timeout: 5000 }).toBe(700);
        await page.setViewportSize({ width: 1000, height: 800 });
        await check.poll(async () => Math.round((await panel.boundingBox())?.width ?? 0), { timeout: 5000 }).toBeLessThan(500);
        await panel.getByRole('button', { name: 'Close' }).click();
        await check(panel).toHaveCount(0);
        await page.locator('[data-row-expand]').first().click();
        const wide = await page.getByRole('dialog', { name: 'Row panel' }).boundingBox();
        const grid = await gridOf(page).boundingBox();
        assert.ok(
          wide && grid && Math.round(wide.width) === 320 && wide.x >= grid.x + grid.width - 1,
          `the row panel is ${JSON.stringify(wide)} beside ${JSON.stringify(grid)}`,
        );
      });
    },
  );

  g.test(
    'A5',
    'TP-202/203 moving to another table shows nothing of the first one (search, row panel, active view, draft), each table keeps its own draft, and leaving the route clears the header',
    async () => {
      const fx = fixture();
      const first = await makeTable(g, fx.space, 'Native table A', COLUMNS, tableRows());
      const second = await makeTable(g, fx.space, 'Native table B', COLUMNS, tableRows());
      await addView(g, first, {
        name: 'Open work',
        columns: { hidden: [], order: [], width: {} },
        sort: [],
        filter: { op: 'and', rules: [] },
        frozen: 0,
        rowHeight: 'short',
      });

      const go = async (page: Page, url: string) =>
        (await followDocumentLink(page, url)).evaluate((el) => {
          if (el instanceof HTMLAnchorElement) el.click();
        });

      await session(g, g.admin, async (page) => {
        await open(g, page, fx, first);
        await search(page).fill('Row 0001');
        await page.locator('[data-row-expand]').first().click();
        await check(page.getByRole('dialog', { name: 'Row panel' })).toBeVisible();
        await page.getByRole('button', { name: 'Close' }).last().click();
        await page.getByRole('tab', { name: /Open work/ }).click();
        await page.getByRole('combobox', { name: 'Row height' }).selectOption('tall');
        await check(page.getByText('Draft', { exact: true })).toBeVisible();
        await page.locator('[data-row-expand]').first().click();
        await check(page.getByRole('dialog', { name: 'Row panel' })).toBeVisible();
        await go(page, `/s/${fx.space}/p/${second.id}`);
        await check(cellAt(page, 0, 0)).toHaveText(rowName(0), { timeout: 20_000 });
        await check(search(page)).toHaveValue('');
        await check(page.getByRole('dialog', { name: 'Row panel' })).toHaveCount(0);
        await check(page.getByText('Draft', { exact: true })).toHaveCount(0);
        await check(page.getByRole('tab').first()).toHaveAttribute('aria-selected', 'true');
        await check(page.getByText('30 of 30')).toBeVisible();
        await header(page).getByRole('button', { name: 'Export', exact: true }).click();
        await check(page.getByRole('combobox', { name: /Table view/ })).toHaveCount(0);
        await page.keyboard.press('Escape');
        await go(page, `/s/${fx.space}/p/${first.id}`);
        await check(gridOf(page)).toBeVisible({ timeout: 20_000 });
        await check(page.getByText('Draft', { exact: true })).toHaveCount(0);
        await page.getByRole('tab', { name: /Open work/ }).click();
        await check(page.getByText('Draft', { exact: true })).toBeVisible();
        await go(page, `/s/${fx.space}`);
        await check(gridOf(page)).toHaveCount(0, { timeout: 15_000 });
        await check(presence(page, /here now/)).toHaveCount(0);
      });
    },
  );
}
