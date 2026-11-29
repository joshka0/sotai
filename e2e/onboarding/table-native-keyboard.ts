// Real-browser cases for the active cell, the keyboard and range selection (GR-13 to GR-26), on a 200-row, 20-column table with two frozen columns.
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { Gate } from './gate.ts';
import {
  type Fixture,
  active,
  bodyRows,
  cellAt,
  gridFocused,
  open,
  openEditors,
  scroller,
  search,
  selectedCells,
  session,
  storedAt,
  visibleRowCount,
} from './table-native-fixture.ts';

const LAST_ROW = 199;

const LAST_COL = 19;

const expectActive = (page: Page, row: number, col: number) =>
  check.poll(() => active(page), { timeout: 5000, message: `the active cell is not row ${row}, column ${col}` }).toEqual({ row, col });

/** Whether the active cell lies fully inside the grid's viewport, clear of the sticky header and of the frozen columns. */
const clearOfChrome = (page: Page) =>
  page.evaluate(() => {
    const id = document.querySelector('[role="grid"]')?.getAttribute('aria-activedescendant');
    const cell = id ? document.getElementById(id) : null;
    const box = document.querySelector<HTMLElement>('[data-grid-scroller]');
    const head = document.querySelector('[role="row"][aria-rowindex="1"]');

    if (!cell || !box || !head) return { ok: false, why: 'no active cell, scroller or header' };
    const r = cell.getBoundingClientRect();
    const view = box.getBoundingClientRect();
    const top = head.getBoundingClientRect().bottom;
    const sticky = [...cell.closest('[role="row"]')!.children].filter((el) => el !== cell && getComputedStyle(el).position === 'sticky');
    const frozenRight = Math.max(view.left, ...sticky.map((el) => el.getBoundingClientRect().right));
    const isFrozen = getComputedStyle(cell).position === 'sticky';
    const bottom = view.top + box.clientHeight;
    const right = view.left + box.clientWidth;

    const problems = [
      r.top < top - 0.5 && 'under the header',
      r.bottom > bottom + 0.5 && 'below the viewport',
      !isFrozen && r.left < frozenRight - 0.5 && 'under a frozen column',
      r.right > right + 0.5 && 'right of the viewport',
    ].filter(Boolean);

    return { ok: problems.length === 0, why: problems.join(', ') };
  });

const visibleCell = async (page: Page) => {
  const result = await clearOfChrome(page);
  assert.ok(result.ok, `the active cell is ${result.why}`);
};

export function nativeTableKeyboard(g: Gate, fixture: () => Fixture) {
  const grid = async (run: (page: Page) => Promise<void>) =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.frozen);
      await run(page);
    });

  g.test('A5', 'GR-13/14/15/16 a click makes a cell active and visibly so, and the arrows, Tab, Home and End move it without wrapping', async () =>
    grid(async (page) => {
      await cellAt(page, 3, 2).click();
      await expectActive(page, 3, 2);

      const outline = (row: number, col: number) =>
        cellAt(page, row, col).evaluate((el) => {
          const s = getComputedStyle(el);

          return s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) > 0;
        });

      assert.equal(await outline(3, 2), true, 'the active cell has no visible outline');
      assert.equal(await outline(3, 3), false);
      await page.keyboard.press('ArrowRight');
      await expectActive(page, 3, 3);
      await page.keyboard.press('ArrowDown');
      await expectActive(page, 4, 3);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowUp');
      await expectActive(page, 3, 2);
      await page.keyboard.press('Home');
      await expectActive(page, 3, 0);
      await page.keyboard.press('ArrowLeft');
      await expectActive(page, 3, 0);
      await page.keyboard.press('End');
      await expectActive(page, 3, LAST_COL);
      await page.keyboard.press('ArrowRight');
      await expectActive(page, 3, LAST_COL);
      await page.keyboard.press('Tab');
      await expectActive(page, 4, 0);
      await page.keyboard.press('Shift+Tab');
      await expectActive(page, 3, LAST_COL);
      await page.keyboard.press('Shift+Tab');
      await expectActive(page, 3, LAST_COL - 1);
      await page.keyboard.press('Tab');
      await expectActive(page, 3, LAST_COL);
      await page.keyboard.press('ControlOrMeta+Home');
      await expectActive(page, 0, 0);
      await page.keyboard.press('ArrowUp');
      await expectActive(page, 0, 0);
      await page.keyboard.press('ControlOrMeta+End');
      await expectActive(page, LAST_ROW, LAST_COL);
      await page.keyboard.press('ArrowDown');
      await expectActive(page, LAST_ROW, LAST_COL);
      await page.keyboard.press('Tab');
      await expectActive(page, LAST_ROW, LAST_COL);
    }),
  );

  g.test('A5', 'GR-17/18 Page Up and Page Down move by the visible row count, and every move leaves the cell fully in view', async () =>
    grid(async (page) => {
      const rows = await visibleRowCount(page);
      assert.ok(rows >= 10, `${rows} visible rows`);
      await cellAt(page, 0, 3).click();
      await page.keyboard.press('PageDown');
      await expectActive(page, rows, 3);
      await visibleCell(page);
      await page.keyboard.press('PageDown');
      await expectActive(page, 2 * rows, 3);
      await visibleCell(page);
      await page.keyboard.press('PageUp');
      await expectActive(page, rows, 3);
      await visibleCell(page);

      for (let n = 0; n < rows + 2; n += 1) await page.keyboard.press('ArrowDown');
      await expectActive(page, 2 * rows + 2, 3);
      await visibleCell(page);
      await page.keyboard.press('End');
      await expectActive(page, 2 * rows + 2, LAST_COL);
      await visibleCell(page);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('Home');
      await expectActive(page, 2 * rows + 2, 0);
      await visibleCell(page);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await visibleCell(page);

      for (let n = 0; n < 6; n += 1) await page.keyboard.press('ArrowUp');
      await visibleCell(page);
      await page.keyboard.press('ControlOrMeta+End');
      await expectActive(page, LAST_ROW, LAST_COL);
      await visibleCell(page);
      await page.keyboard.press('ControlOrMeta+Home');
      await expectActive(page, 0, 0);
      await visibleCell(page);
    }),
  );

  g.test(
    'A5',
    'GR-19 a scroll that removes the active row from the DOM keeps the active cell, and the next key moves from it with focus in the grid',
    async () =>
      grid(async (page) => {
        await cellAt(page, 3, 5).click();
        await expectActive(page, 3, 5);
        await scroller(page).evaluate((el) => {
          el.scrollTop = 4000;
        });
        await check(page.locator('[role="row"][aria-rowindex="5"]')).toHaveCount(0);
        assert.equal(await gridFocused(page), true, 'focus left the grid when the active row left the DOM');
        await page.keyboard.press('ArrowDown');
        await expectActive(page, 4, 5);
        await visibleCell(page);
        assert.equal(await gridFocused(page), true);
        await check(bodyRows(page).first()).toBeVisible();
      }),
  );

  g.test('A5', 'GR-22 keys pressed in the search box do nothing in the grid, and the box keeps its own keys', async () =>
    grid(async (page) => {
      const fx = fixture();
      const before = await storedAt(g.admin, fx.frozen, 3, 'name');
      await cellAt(page, 2, 1).click();
      await expectActive(page, 2, 1);
      await search(page).click();
      const top = await scroller(page).evaluate((el) => el.scrollTop);

      for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'Delete', 'Backspace', 'PageDown', 'ControlOrMeta+a', 'Escape']) await page.keyboard.press(key);
      await check(openEditors(page)).toHaveCount(0);
      await expectActive(page, 2, 1);
      assert.equal(await scroller(page).evaluate((el) => el.scrollTop), top, 'a key in the search box scrolled the grid');
      await page.keyboard.type('abc');
      await page.keyboard.press('ArrowLeft');
      await check(search(page)).toHaveValue('abc');
      assert.equal(await search(page).evaluate((el) => (el as HTMLInputElement).selectionStart), 2, 'the box lost its own arrow key');
      await check(openEditors(page)).toHaveCount(0);
      assert.equal(await storedAt(g.admin, fx.frozen, 3, 'name'), before, 'a key outside the grid changed data');
    }),
  );

  g.test('A5', 'GR-23 Shift with the arrows extends a range from the anchor, and a move without Shift clears it', async () =>
    grid(async (page) => {
      await cellAt(page, 2, 1).click();
      await page.keyboard.press('Shift+ArrowDown');
      await page.keyboard.press('Shift+ArrowDown');
      await page.keyboard.press('Shift+ArrowRight');
      await check(selectedCells(page)).toHaveCount(6);

      for (const [row, col] of [
        [2, 1],
        [4, 2],
        [3, 1],
      ])
        await check(cellAt(page, row, col)).toHaveAttribute('aria-selected', 'true');
      await check(cellAt(page, 5, 1)).toHaveAttribute('aria-selected', 'false');
      await check(cellAt(page, 2, 3)).toHaveAttribute('aria-selected', 'false');
      await page.keyboard.press('Shift+ArrowUp');
      await check(selectedCells(page)).toHaveCount(4);
      await page.keyboard.press('ArrowDown');
      await check.poll(() => selectedCells(page).count(), { timeout: 3000 }).toBeLessThanOrEqual(1);
    }),
  );

  g.test('A5', 'GR-24 a pointer drag selects a range and ends on pointer up, even when the pointer leaves the grid', async () =>
    grid(async (page) => {
      const center = async (row: number, col: number) => {
        const b = await cellAt(page, row, col).boundingBox();
        assert.ok(b);

        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      };

      const from = await center(2, 1);
      const to = await center(5, 3);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 8 });
      await page.mouse.up();
      await check(selectedCells(page)).toHaveCount(12);
      const start = await center(6, 1);
      const mid = await center(8, 2);
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(mid.x, mid.y, { steps: 5 });
      await page.mouse.move(3, 3);
      await page.mouse.up();
      await check(selectedCells(page)).toHaveCount(6);
      const away = await center(12, 5);
      await page.mouse.move(away.x, away.y);
      await page.waitForTimeout(300);
      await check(selectedCells(page)).toHaveCount(6);
    }),
  );

  g.test('A5', 'GR-25/26 Ctrl or Cmd+A, and a Shift jump to the last cell, select past the rendered window', async () =>
    grid(async (page) => {
      await cellAt(page, 2, 1).click();
      await page.keyboard.press('ControlOrMeta+a');
      const rendered = await page.locator('[data-grid-cell]').count();
      await check(selectedCells(page)).toHaveCount(rendered);
      await cellAt(page, 0, 0).click();
      await page.keyboard.press('ControlOrMeta+Shift+End');
      await check(cellAt(page, LAST_ROW, LAST_COL)).toHaveAttribute('aria-selected', 'true');
      await check(cellAt(page, LAST_ROW, 0)).toHaveAttribute('aria-selected', 'true');
      await check(cellAt(page, LAST_ROW - 15, 15)).toHaveAttribute('aria-selected', 'true');
    }),
  );
}
