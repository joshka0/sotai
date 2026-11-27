// Real-browser cases for the native grid's windowing and layout (GR-01 to GR-12), on 10,000 rows and on a wide table with frozen columns.
import assert from 'node:assert/strict';
import { expect as check } from '@playwright/test';
import { note, save } from '../theme/evidence.ts';
import { ADD_ROW_LINE_PX } from '../../web/src/tables/gridHeight.ts';
import { Gate } from './gate.ts';
import {
  type Fixture,
  COLUMNS,
  blankBand,
  bodyRows,
  cellAt,
  editorInput,
  makeTable,
  open,
  plainRow,
  rowName,
  scroller,
  session,
  settled,
  storedAt,
  visibleRowCount,
  watch,
} from './table-native-fixture.ts';

const columnIds = (page: import('@playwright/test').Page) =>
  page.evaluate(() => [...new Set([...document.querySelectorAll('[role="gridcell"][data-col-id]')].map((cell) => cell.getAttribute('data-col-id')))]);

const box = (page: import('@playwright/test').Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();

      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    });

export function nativeTableWindowing(g: Gate, fixture: () => Fixture) {
  g.test('A5', 'GR-01/02/03 10,000 rows render only a window, the scroll height is true, and no blank band stays after a jump', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      watch(page, fx.big);
      await open(g, page, fx, fx.big);
      await check(page.getByText('10000 of 10000', { exact: true })).toBeVisible();
      const rendered = await bodyRows(page).count();
      const visible = await visibleRowCount(page);
      const cells = await page.getByRole('gridcell').count();
      note(`10,000 rows: ${rendered} rows and ${cells} cells in the DOM, ${visible} rows fit`);
      assert.ok(rendered >= visible && rendered <= visible + 60, `rendered ${rendered} rows for ${visible} visible`);

      const extent = await scroller(page).evaluate((el) => ({
        scrollHeight: el.scrollHeight,
        head: document.querySelector('[role="row"][aria-rowindex="1"]')!.getBoundingClientRect().height,
        row: document.querySelector('[role="row"][aria-rowindex="2"]')!.getBoundingClientRect().height,
      }));

      assert.equal(
        extent.scrollHeight - extent.head - ADD_ROW_LINE_PX,
        10_000 * extent.row,
        'scroll height is the header plus every row plus the add-row line',
      );
      const jumps = [320_000, 0, 123_456, 160_000, ...Array.from({ length: 25 }, (_, n) => (n * 7_919 * 32) % 320_000), 0];

      for (const top of jumps) {
        await scroller(page).evaluate((el, value) => {
          el.scrollTop = value;
        }, top);
        await check
          .poll(
            async () => {
              const band = await blankBand(page);

              return band.gap <= 1 && band.uncoveredAtBottom <= 1;
            },
            { timeout: 5000, message: `a blank band after a jump to ${top}` },
          )
          .toBe(true);
      }

      await scroller(page).evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await check(page.getByText(rowName(10_000), { exact: true })).toBeVisible();
      await scroller(page).evaluate((el) => {
        el.scrollTop = 0;
      });
      await check(page.getByText(rowName(1), { exact: true })).toBeVisible();
      save(g.c.folder, 'native-table-windowing.json', { rendered, cells, visible, extent });
      await g.browser.shot(page, 'native-table-10000');
    }),
  );

  g.test('A5', 'GR-06 a row keeps its DOM element across a scroll that keeps it in view and across an edit elsewhere', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.big);

      const mark = () =>
        page.locator('[role="row"][aria-rowindex="12"]').evaluate((el) => {
          (el as HTMLElement & { gateMark?: number }).gateMark = 1;
        });

      const marked = () => page.locator('[role="row"][aria-rowindex="12"]').evaluate((el) => (el as HTMLElement & { gateMark?: number }).gateMark === 1);
      await mark();
      await scroller(page).evaluate((el) => {
        el.scrollTop = 64;
      });
      await settled(page);
      await check(page.getByText(rowName(1), { exact: true })).toBeVisible();
      assert.equal(await marked(), true, 'the row was replaced by a scroll that kept it in view');
      await cellAt(page, 15, 0).dblclick();
      await check(editorInput(page)).toBeFocused();
      await page.keyboard.insertText('Edited far away');
      await page.keyboard.press('Enter');
      await check.poll(() => storedAt(g.admin, fx.big, 15, 'name'), { timeout: 15_000 }).toBe('Edited far away');
      await check(page.getByText('Edited far away', { exact: true })).toBeVisible();
      assert.equal(await marked(), true, 'the row was replaced by an edit of another row');
    }),
  );

  g.test('A5', 'GR-04 and GR-07 columns outside the viewport render no cells, frozen columns stay, and the header follows the columns', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.frozen);
      const first = await columnIds(page);
      note(`columns rendered at the left edge: ${first.length}`);
      assert.ok(first.length >= 5 && first.length <= 14, `${first.length} of 20 columns rendered at the left edge`);
      const nameLeft = async () => (await box(page, '[role="gridcell"][data-col-id="name"]')).left - (await box(page, '[data-grid-scroller]')).left;
      const before = await nameLeft();
      await scroller(page).evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      await settled(page);
      await check(page.locator('[role="gridcell"][data-col-id="c20"]').first()).toBeVisible();
      const after = await columnIds(page);
      note(`columns rendered at the right edge: ${after.length}`);
      assert.ok(after.includes('name') && after.includes('qty'), 'the frozen columns keep their cells');
      assert.ok(
        after.length <= 14 && ['due', 'done', 'status', 'c06'].every((id) => !after.includes(id)),
        `columns outside the viewport still render: ${after.join(',')}`,
      );
      assert.ok(Math.abs((await nameLeft()) - before) <= 1, 'the frozen column moved with the scroll');
      assert.equal(
        await page
          .locator('[role="gridcell"][data-col-id="name"]')
          .first()
          .evaluate((el) => getComputedStyle(el).position),
        'sticky',
      );
      const head = await box(page, '[role="columnheader"]:has-text("Column 20")');
      const body = await box(page, '[role="gridcell"][data-col-id="c20"]');
      assert.ok(Math.abs(head.left - body.left) <= 1 && Math.abs(head.width - body.width) <= 1, 'the header column is not over its cells');
      const top = (await box(page, '[data-grid-scroller]')).top;
      const headTop = async () => (await box(page, '[role="row"][aria-rowindex="1"]')).top;
      await scroller(page).evaluate((el) => {
        el.scrollTop = 1500;
      });
      await settled(page);
      assert.ok(Math.abs((await headTop()) - top) <= 1, 'the header left the top of the grid during a vertical scroll');
      await g.browser.shot(page, 'native-table-frozen-scrolled');
    }),
  );

  g.test('A5', 'GR-08 below 768 px a frozen column scrolls away like the others', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.frozen);
      await page.setViewportSize({ width: 700, height: 800 });
      await settled(page);
      await scroller(page).evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      await settled(page);
      await check(page.locator('[role="gridcell"][data-col-id="c20"]').first()).toBeVisible();
      await check(page.locator('[role="gridcell"][data-col-id="name"]')).toHaveCount(0);
    }),
  );

  g.test('A5', 'GR-05 a viewport resize recomputes the rows and columns that render', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.big);
      const count = async () => bodyRows(page).count();
      const tall = await count();
      await page.setViewportSize({ width: 1440, height: 400 });
      await check.poll(count, { timeout: 5000 }).toBeLessThan(tall);
      const short = await count();
      await page.setViewportSize({ width: 1440, height: 1500 });
      await check.poll(count, { timeout: 5000 }).toBeGreaterThan(tall);
      const columns = (await columnIds(page)).length;
      await page.setViewportSize({ width: 500, height: 1500 });
      await check.poll(async () => (await columnIds(page)).length, { timeout: 5000 }).toBeLessThan(columns);
      note(`rows at 900/400/1500 px: ${tall}/${short}/${await count()}`);
    }),
  );

  g.test('A5', 'GR-09/10/11/12 column widths, row height, column order, hidden columns and long text', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      const long = 'A very long task name that must stay inside its cell and never grow the row or cover the next column. '.repeat(4);
      const withWidth = COLUMNS.map((column) => (column.id === 'qty' ? { ...column, width: 200 } : column));

      const table = await makeTable(g, fx.space, 'Native layout table', withWidth, [plainRow(1, { name: long }), plainRow(2)], {
        columns: { hidden: ['site', 'starts'], order: ['qty', 'name'], width: { name: 300 } },
        rowHeight: 'tall',
      });

      await open(g, page, fx, table);
      // The window draws the columns that fit beside the sidebar: read the left end, then scroll to the right end for the rest.
      const heads = async () => (await page.getByRole('columnheader').allInnerTexts()).filter(Boolean);
      const ids: Record<string, string> = { Name: 'name', Quantity: 'qty', Due: 'due', Done: 'done', Status: 'status', Notes: 'notes' };
      const width = async (name: string) => Math.round((await page.locator(`[data-grid-head][data-col-id="${ids[name]}"]`).boundingBox())!.width);
      const left = await heads();
      const leftWidths = [await width('Name'), await width('Quantity'), await width('Due'), await width('Done'), await width('Status')];
      await scroller(page).evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
      });
      await check(page.locator('[data-grid-head][data-col-id="notes"]')).toBeVisible();
      const right = await heads();
      assert.deepEqual(
        [...left, ...right.filter((name) => !left.includes(name))],
        ['Quantity', 'Name', 'Due', 'Done', 'Status', 'Stage', 'Labels', 'Owner', 'Notes'],
      );
      assert.deepEqual([...leftWidths, await width('Notes')], [300, 200, 130, 80, 160, 240]);
      await scroller(page).evaluate((el) => {
        el.scrollLeft = 0;
      });
      await check(page.locator('[data-grid-head][data-col-id="qty"]')).toBeVisible();
      assert.equal(Math.round((await page.locator('[role="row"][aria-rowindex="2"]').boundingBox())!.height), 64, 'tall rows are 64 px');
      const name = await cellAt(page, 0, 1).boundingBox();
      const next = await cellAt(page, 0, 2).boundingBox();

      const text = await cellAt(page, 0, 1)
        .locator('span')
        .first()
        .evaluate((el) => ({ clipped: el.scrollWidth > el.clientWidth, right: el.getBoundingClientRect().right }));

      assert.ok(
        name && next && text.clipped && text.right <= name.x + name.width + 0.5 && name.x + name.width <= next.x + 0.5,
        'long text spilled out of its cell',
      );
      await g.admin.json(`/api/tables/${table.id}/views/${table.viewId}`, 'PATCH', { rowHeight: 'short' });
      await page.reload();
      await check(bodyRows(page).first()).toBeVisible();
      assert.equal(Math.round((await page.locator('[role="row"][aria-rowindex="2"]').boundingBox())!.height), 32, 'short rows are 32 px');
      assert.equal(Math.round((await cellAt(page, 0, 1).boundingBox())!.height), 32, 'long text grew a short row');
    }),
  );
}
