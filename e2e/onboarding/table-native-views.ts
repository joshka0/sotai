// Real-browser cases for saved views, drafts, the keyboard and the focus a layer gives back (TP-03, TP-12, TP-18, TP-21, TP-22, TP-31, TP-32, TP-148, TP-183, TP-188).
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { Gate } from './gate.ts';
import { type Fixture, COLUMNS, active, addView, cellAt, openEditors, scroller, gridFocused, gridOf, makeTable, open, plainRow, session, snapshot, watch, writeClipboard } from './table-native-fixture.ts';

const tableRows = () => Array.from({ length: 30 }, (_, n) => plainRow(n));

const draftLabel = (page: Page) => page.getByText('Draft', { exact: true });

const rowHeightPx = async (page: Page) => Math.round((await page.locator('[role="row"][aria-rowindex="2"]').boundingBox())!.height);

const emptyView = (name: string) => ({ name, columns: { hidden: [], order: [], width: {} }, sort: [], filter: { op: 'and', rules: [] }, frozen: 0, rowHeight: 'short' });

const views = async (g: Gate, table: { id: string }) => (await snapshot(g.admin, table)).views;

export function nativeTableViews(g: Gate, fixture: () => Fixture) {
  g.test('A5', 'TP-18/21/22/12 a draft survives a reload, Save changes writes it to the view, Save as a new view adds and activates a view, and Delete view asks first', async () => {
    const fx = fixture(); const table = await makeTable(g, fx.space, 'Native views table', COLUMNS, tableRows());
    await session(g, g.admin, async page => {
      await open(g, page, fx, table); assert.equal(await rowHeightPx(page), 32); await check(draftLabel(page)).toHaveCount(0);
      await page.getByRole('combobox', { name: 'Row height' }).selectOption('tall'); await check(draftLabel(page)).toBeVisible(); assert.equal(await rowHeightPx(page), 64);
      assert.equal((await views(g, table))[0].rowHeight, 'short', 'a draft reached the saved view');
      await page.reload(); await check(gridOf(page)).toBeVisible({ timeout: 30_000 }); await check(draftLabel(page)).toBeVisible(); assert.equal(await rowHeightPx(page), 64);
      await page.getByRole('button', { name: 'Save changes' }).click(); await check(draftLabel(page)).toHaveCount(0);
      await check.poll(async () => (await views(g, table))[0].rowHeight, { timeout: 15_000 }).toBe('tall');
      await page.reload(); await check(gridOf(page)).toBeVisible({ timeout: 30_000 }); await check(draftLabel(page)).toHaveCount(0); assert.equal(await rowHeightPx(page), 64);
      await page.getByRole('combobox', { name: 'Row height' }).selectOption('short'); await page.getByRole('button', { name: 'Save as a new view' }).click();
      const ask = page.getByRole('dialog', { name: 'Save as a new view' }); await check(ask.getByLabel('View name')).toHaveValue('New view');
      await ask.getByLabel('View name').fill('Compact'); await ask.getByRole('button', { name: 'Save' }).click();
      await check.poll(async () => (await views(g, table)).length, { timeout: 15_000 }).toBe(2);
      await check(page.getByRole('tab', { name: 'Compact' })).toHaveAttribute('aria-selected', 'true'); assert.equal(await rowHeightPx(page), 32);
      assert.equal((await views(g, table))[0].rowHeight, 'tall', 'the first view changed');
      await page.reload(); await check(gridOf(page)).toBeVisible({ timeout: 30_000 }); await check(page.getByRole('tab')).toHaveCount(2);
      await page.getByRole('tab').first().click(); await check(draftLabel(page)).toHaveCount(0); assert.equal(await rowHeightPx(page), 64);
      await page.getByRole('button', { name: /^View menu for/ }).click(); await page.getByRole('menuitem', { name: 'Delete view' }).click();
      const confirm = page.getByRole('dialog', { name: 'Delete view' }); await check(confirm).toContainText('Delete the view');
      await confirm.getByRole('button', { name: 'Cancel' }).click(); await check(confirm).toHaveCount(0); assert.equal((await views(g, table)).length, 2);
      await page.getByRole('button', { name: /^View menu for/ }).click(); await page.getByRole('menuitem', { name: 'Delete view' }).click();
      await page.getByRole('dialog', { name: 'Delete view' }).getByRole('button', { name: 'Delete view' }).click();
      await check.poll(async () => (await views(g, table)).length, { timeout: 15_000 }).toBe(1);
      await check(page.getByRole('tab')).toHaveCount(1); await check(page.getByRole('tab', { name: 'Compact' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  g.test('A5', 'TP-03/04 the arrow keys move between tabs and wrap, Home and End go to the ends, and the focused tab becomes active', async () => {
    const fx = fixture(); const table = await makeTable(g, fx.space, 'Native tabs table', COLUMNS, tableRows());
    await addView(g, table, emptyView('Second')); await addView(g, table, emptyView('Third'));
    await session(g, g.admin, async page => {
      await open(g, page, fx, table); const tabs = page.getByRole('tab'); await check(tabs).toHaveCount(3);
      const selected = () => tabs.evaluateAll(nodes => nodes.findIndex(node => node.getAttribute('aria-selected') === 'true'));
      const tabbable = () => tabs.evaluateAll(nodes => nodes.map(node => (node as HTMLElement).tabIndex));
      assert.deepEqual(await tabbable(), [0, -1, -1]); await tabs.nth(0).focus();

      for (const [key, expected] of [['ArrowRight', 1], ['ArrowRight', 2], ['ArrowRight', 0], ['ArrowLeft', 2], ['Home', 0], ['End', 2]] as const) {
        await page.keyboard.press(key); await check.poll(selected, { message: `after ${key}` }).toBe(expected);
      }

      assert.deepEqual(await tabbable(), [-1, -1, 0]);
    });
  });

  g.test('A5', 'TP-31/32/183/188 a panel gives the focus back to its button, a picker closes before its panel, the column editor and the paste preview give back the focus they took, and the controls work from the keyboard', async () => {
    const fx = fixture(); const table = await makeTable(g, fx.space, 'Native focus table', COLUMNS, tableRows());
    await session(g, g.admin, async page => {
      await open(g, page, fx, table); const filter = page.getByRole('button', { name: 'Filter', exact: true });
      await cellAt(page, 2, 1).click(); await page.getByRole('button', { name: 'Columns', exact: true }).click(); await check(page.getByRole('dialog', { name: 'Columns' })).toBeVisible(); await check(page.getByRole('dialog', { name: 'Columns' })).toBeFocused();

      for (const key of ['ArrowDown', 'ArrowRight', 'x', 'Delete']) await page.keyboard.press(key);
      assert.deepEqual(await active(page), { row: 2, col: 1 }, 'a key in an open panel moved the active cell'); await check(openEditors(page)).toHaveCount(0);
      await page.keyboard.press('Escape'); await check(page.getByRole('dialog', { name: 'Columns' })).toHaveCount(0);
      await filter.focus(); await page.keyboard.press('Enter'); const panel = page.getByRole('dialog', { name: 'Filter' }); await check(panel).toBeVisible(); await check(panel).toBeFocused();
      await page.getByRole('button', { name: 'Add filter' }).focus(); await page.keyboard.press('Enter');
      await page.getByRole('combobox', { name: 'Column' }).selectOption('status'); await page.getByRole('combobox', { name: 'Condition' }).selectOption('is_any_of');
      await page.getByRole('button', { name: 'Pick values' }).click(); const picker = page.getByRole('listbox'); await check(picker).toBeVisible();
      await page.keyboard.press('Escape'); await check(picker).toHaveCount(0); await check(panel).toBeVisible(); await check(page.getByRole('button', { name: 'Pick values' })).toBeFocused();
      await page.keyboard.press('Escape'); await check(panel).toHaveCount(0); await check(page.getByRole('button', { name: /^Filter/ })).toBeFocused();
      const sort = page.getByRole('button', { name: 'Sort', exact: true }); await sort.focus(); await page.keyboard.press('Space');
      await check(page.getByRole('dialog', { name: 'Sort' })).toBeVisible(); await check(page.getByRole('dialog', { name: 'Sort' })).toBeFocused(); await page.keyboard.press('Escape'); await check(sort).toBeFocused();

      await page.getByRole('button', { name: 'Column menu for “Name”' }).focus(); await page.keyboard.press('Enter');
      const columnMenu = page.getByRole('menu'); await check(columnMenu).toBeVisible(); await check.poll(() => columnMenu.evaluate(el => el.contains(document.activeElement)), { message: 'the column menu never took focus' }).toBe(true);
      await page.keyboard.press('h'); await check(columnMenu.getByRole('menuitem', { name: /^Hide/ })).toHaveClass(/kit-menu-item--active/); await page.keyboard.press('Enter');
      await check(page.getByRole('button', { name: 'Columns (1)' })).toBeVisible(); await check(page.locator('[data-grid-head][data-col-id="name"]')).toHaveCount(0);

      await page.locator('[data-grid-head][data-col-id="qty"]').dblclick({ position: { x: 20, y: 10 } });
      const editor = page.getByRole('dialog', { name: 'Column “Quantity”' }); await check(editor).toBeVisible(); await check(editor.getByLabel('Name')).toBeFocused();
      await page.keyboard.press('Escape'); await check(editor).toHaveCount(0); await check.poll(() => gridFocused(page), { message: 'the editor kept the focus' }).toBe(true);

      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: g.stack.base });
      const add = page.getByRole('button', { name: 'Add row', exact: true }); await add.focus(); await writeClipboard(page, 'a\tb\n1\t2');
      await page.keyboard.press('ControlOrMeta+v'); const preview = page.getByRole('dialog', { name: 'Paste from clipboard' }); await check(preview).toBeVisible();
      await page.keyboard.press('Escape'); await check(preview).toHaveCount(0); await check(add).toBeFocused();

      const box = page.getByRole('checkbox', { name: 'Select row', exact: true }).first(); await box.focus(); await page.keyboard.press('Space');
      await check(page.getByText('Selected: 1')).toBeVisible(); await page.getByRole('button', { name: 'Clear selection' }).focus(); await page.keyboard.press('Enter');
      await check(page.getByText('Selected: 1')).toHaveCount(0);
    });
  });

  g.test('A5', 'TP-148 a press on a button outside the table menu only closes the menu and does not run the button', async () => {
    const fx = fixture(); const table = await makeTable(g, fx.space, 'Native menu table', COLUMNS, tableRows());
    await session(g, g.admin, async page => {
      const w = watch(page, table); await open(g, page, fx, table);
      await cellAt(page, 2, 1).click({ button: 'right' }); const menu = page.getByRole('menu', { name: 'Table actions' }); await check(menu).toBeVisible();
      await page.getByRole('button', { name: 'Add row', exact: true }).click(); await check(menu).toHaveCount(0);
      await page.waitForTimeout(800); assert.equal((await snapshot(g.admin, table)).rows.length, 30, 'the press ran the Row button');
      await cellAt(page, 2, 1).click({ button: 'right' }); await check(menu).toBeVisible(); await page.keyboard.press('Escape'); await check(menu).toHaveCount(0);
      await cellAt(page, 2, 1).click({ button: 'right' }); await menu.getByRole('menuitem', { name: 'Insert row below' }).click(); await check(menu).toHaveCount(0);
      await check.poll(async () => (await snapshot(g.admin, table)).rows.length, { timeout: 15_000 }).toBe(31);
      assert.deepEqual(w.errors, []); await check(page.getByText('31 of 31')).toBeVisible();
    });
  });

  g.test('A5', 'TP-30/63/71/114/126 a press on another button closes a panel, a tooltip opens on keyboard focus and closes on Escape and on scroll, a right click on a header opens the table menu, and exports are named after the table', async () => {
    const fx = fixture(); const table = await makeTable(g, fx.space, 'Native export table', COLUMNS, tableRows());
    await session(g, g.admin, async page => {
      await open(g, page, fx, table);
      await page.getByRole('button', { name: 'Sort', exact: true }).click(); await check(page.getByRole('dialog', { name: 'Sort' })).toBeVisible();
      await page.getByRole('button', { name: 'Filter', exact: true }).click(); await check(page.getByRole('dialog', { name: 'Sort' })).toHaveCount(0);
      const filterPanel = page.getByRole('dialog', { name: 'Filter' }); await check(filterPanel).toBeFocused(); await page.keyboard.press('Escape'); await check(filterPanel).toHaveCount(0); await check(page.getByRole('button', { name: /^Filter/ })).toBeFocused();
      const hint = page.getByRole('button', { name: 'Hint for column “Status”' }); const tip = page.getByRole('tooltip');
      await hint.focus(); await check(tip).toBeVisible(); await check(tip).toContainText('Doing'); await page.keyboard.press('Escape'); await check(tip).toHaveCount(0);
      await hint.blur(); await hint.focus(); await check(tip).toBeVisible(); await hint.blur(); await check(tip).toHaveCount(0);
      await hint.hover(); await check(tip).toBeVisible(); await scroller(page).evaluate(el => { el.scrollTop = 10; el.dispatchEvent(new Event('scroll')); }); await check(tip).toHaveCount(0);
      await page.locator('[data-grid-head][data-col-id="qty"]').click({ button: 'right' }); const menu = page.getByRole('menu', { name: 'Table actions' });
      await check(menu).toBeVisible(); await check(menu.getByRole('menuitem', { name: 'Configure' })).toBeVisible(); await page.keyboard.press('Escape');
      await page.locator('[data-native-table]').getByRole('button', { name: 'Export', exact: true }).click();
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'CSV' }).click()]);
      assert.match(download.suggestedFilename(), /^Native.export.table\.csv$/i); await page.keyboard.press('Escape');
      await page.getByRole('checkbox', { name: 'Select row', exact: true }).first().check();
      const [selection] = await Promise.all([page.waitForEvent('download'), page.getByRole('status').filter({ has: page.getByRole('button', { name: 'Set value' }) }).getByRole('button', { name: 'Export', exact: true }).click()]);
      assert.match(selection.suggestedFilename(), /^Native.export.table-selection\.csv$/i);
    });
  });
}
