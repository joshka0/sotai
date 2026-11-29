// Real-browser cases for Add row and row selection (GR-53 to GR-57).
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { Gate } from './gate.ts';
import { type Fixture, type Table, type Watch, COLUMNS, active, cellAt, makeTable, open, plainRow, rowName, search, session, snapshot, watch } from './table-native-fixture.ts';

const COUNT = 30;

const withDefaults = COLUMNS.map(column => column.id === 'status' ? { ...column, default: 'Doing' } : column.id === 'qty' ? { ...column, default: 5 } : column);

const rowBox = (page: Page, row: number) => page.locator(`[role="row"][aria-rowindex="${row + 2}"]`).getByRole('checkbox', { name: 'Select row', exact: true });

const checkedRows = (page: Page) => page.getByRole('checkbox', { name: 'Select row', exact: true, checked: true });

export function nativeTableRows(g: Gate, fixture: () => Fixture) {
  const open30 = async (title: string, run: (page: Page, table: Table, w: Watch) => Promise<void>, view?: Record<string, unknown>) => session(g, g.admin, async page => {
    const table = await makeTable(g, fixture().space, title, withDefaults, Array.from({ length: COUNT }, (_, n) => plainRow(n)), view); const w = watch(page, table); await open(g, page, fixture(), table); await run(page, table, w);
  });

  const add = (page: Page) => page.getByRole('button', { name: 'Add row', exact: true });

  g.test('A5', 'GR-53 Add row appends one row with the column defaults, and is disabled with an active sort', async () => {
    await open30('Native add row', async (page, table) => {
      await add(page).click(); await check.poll(async () => (await snapshot(g.admin, table)).rows.length, { timeout: 15_000 }).toBe(COUNT + 1);
      const rows = (await snapshot(g.admin, table)).rows; assert.deepEqual(rows[COUNT].values, { ...rows[COUNT].values, status: 'Doing', qty: 5, done: false, name: null });
      assert.equal(rows[COUNT - 1].values.name, rowName(COUNT - 1)); await page.waitForTimeout(500); assert.equal((await snapshot(g.admin, table)).rows.length, COUNT + 1, 'Add row added more than one row');
    });
    await open30('Native add row sorted', async page => { await check(add(page)).toBeDisabled(); }, { sort: [{ column: 'qty', dir: 'desc' }] });
  });

  g.test('A5', 'GR-54/55/56 a row checkbox selects without a patch or a move, the header checkbox selects and clears every row, and a row that leaves the view is dropped', async () => {
    await open30('Native row selection', async (page, _table, w) => {
      await cellAt(page, 6, 2).click(); await check.poll(() => active(page)).toEqual({ row: 6, col: 2 }); const sent = w.sent;
      await rowBox(page, 3).check(); await check(checkedRows(page)).toHaveCount(1); await page.waitForTimeout(600);
      assert.deepEqual(await active(page), { row: 6, col: 2 }, 'a row checkbox moved the active cell'); assert.equal(w.sent, sent, 'a row checkbox sent a patch');
      await rowBox(page, 3).uncheck(); await check(checkedRows(page)).toHaveCount(0);
      const all = page.getByRole('checkbox', { name: 'Select all rows', exact: true });
      // The grid draws only the rows that fit, so the selection of all thirty shows in the bar and in every drawn box, not as thirty boxes.
      const drawn = page.getByRole('checkbox', { name: 'Select row', exact: true });
      await all.check(); await check(page.getByText(`Selected: ${COUNT}`)).toBeVisible(); await check(checkedRows(page)).toHaveCount(await drawn.count()); await all.uncheck(); await check(checkedRows(page)).toHaveCount(0);
      await check(page.getByText('Selected:')).toHaveCount(0);
      await rowBox(page, 5).check(); await rowBox(page, 15).check(); await check(page.getByText('Selected: 2')).toBeVisible(); await search(page).fill('Row 0001');
      await check(drawn).toHaveCount(10); await check(checkedRows(page)).toHaveCount(1); await check(page.getByText('Selected: 1')).toBeVisible();
      await search(page).fill(''); await check(page.getByText(`${COUNT} of ${COUNT}`)).toBeVisible();
      await check(page.getByText('Selected: 1')).toBeVisible(); await check(rowBox(page, 15)).toBeChecked(); await check(rowBox(page, 5)).not.toBeChecked();
    });
  });

  g.notRun('A5', 'GR-57 a remote insert above keeps the selection and the active cell on their row', 'The app\'s REST API only appends rows; a row inserted above another needs a second collaborating editor, which has no row-insert control in this slice. The Vitest story test covers the model.', async () => undefined);
}
