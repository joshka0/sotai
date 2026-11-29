// Real-browser cases for typed cells (GR-36 to GR-43): number, date, checkbox, select, status, user, link and longtext.
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { Gate } from './gate.ts';
import {
  type Fixture,
  begin,
  type Table,
  COLUMNS,
  active,
  cellAt,
  editorInput,
  makeTable,
  open,
  openEditors,
  plainRow,
  reveal,
  session,
  snapshot,
  storedAt,
} from './table-native-fixture.ts';

const QTY = 1;

const DUE = 2;

const DONE = 3;

const STATUS = 4;

const STAGE = 5;

const LABELS = 6;

const OWNER = 7;

const SITE = 8;

const NOTES = 9;

const STARTS = 10;

export function nativeTableOptions(g: Gate, fixture: () => Fixture) {
  let table: Table;

  const typed = async (title: string, extra: (n: number) => Record<string, unknown>, run: (page: Page) => Promise<void>) =>
    session(g, g.admin, async (page) => {
      table = await makeTable(
        g,
        fixture().space,
        title,
        COLUMNS,
        Array.from({ length: 30 }, (_, n) => plainRow(n, extra(n))),
      );
      await open(g, page, fixture(), table);
      await run(page);
    });

  const type = async (page: Page, row: number, col: number, text: string, finish = 'Enter') => {
    await (await reveal(page, row, col)).click();
    await page.keyboard.press('Enter');
    await editorInput(page).fill(text);
    await page.keyboard.press(finish);
  };

  const still = async (page: Page, row: number, col: number, column: string, expected: unknown) => {
    await page.waitForTimeout(700);
    assert.deepEqual(await storedAt(g.admin, table, row, column), expected, `${column} of row ${row} changed`);
    await check(openEditors(page)).toHaveCount(0);
    assert.ok(await cellAt(page, row, col).isVisible());
  };

  g.test('A5', 'GR-36 a number cell stores a number, reads a comma decimal, and keeps the old value for text', async () =>
    typed(
      'Native number cells',
      () => ({}),
      async (page) => {
        await type(page, 3, QTY, 'abc');
        await still(page, 3, QTY, 'qty', 3);
        await type(page, 4, QTY, '12 apples', 'Tab');
        await still(page, 4, QTY, 'qty', 4);
        await type(page, 5, QTY, '42');
        await check.poll(() => storedAt(g.admin, table, 5, 'qty'), { timeout: 15_000 }).toBe(42);
        await type(page, 6, QTY, '3,5');
        await check.poll(() => storedAt(g.admin, table, 6, 'qty'), { timeout: 15_000 }).toBe(3.5);
        assert.equal(typeof (await storedAt(g.admin, table, 5, 'qty')), 'number');
      },
    ),
  );

  g.test('A5', "GR-37 a date cell stores YYYY-MM-DD and a date-time cell stores the text React's DateCell stores", async () =>
    typed(
      'Native date cells',
      () => ({}),
      async (page) => {
        await type(page, 3, DUE, '2026-12-24');
        await check.poll(() => storedAt(g.admin, table, 3, 'due'), { timeout: 15_000 }).toBe('2026-12-24');
        await type(page, 4, DUE, '');
        await check.poll(() => storedAt(g.admin, table, 4, 'due'), { timeout: 15_000 }).toBeNull();
        await type(page, 5, STARTS, '2026-12-24T09:30');
        await check.poll(() => storedAt(g.admin, table, 5, 'starts'), { timeout: 15_000 }).toBe('2026-12-24T09:30');
      },
    ),
  );

  g.test('A5', 'GR-38 a checkbox cell toggles on a click and on Space, and never opens a text editor', async () =>
    typed(
      'Native checkbox cells',
      () => ({}),
      async (page) => {
        await cellAt(page, 3, DONE).locator('input[type="checkbox"]').click();
        await check.poll(() => storedAt(g.admin, table, 3, 'done'), { timeout: 15_000 }).toBe(true);
        await page.keyboard.press('Space');
        await check.poll(() => storedAt(g.admin, table, 3, 'done'), { timeout: 15_000 }).toBe(false);
        await page.keyboard.press('Enter');
        await cellAt(page, 3, DONE).dblclick();
        await page.keyboard.press('x');
        await page.waitForTimeout(500);
        await check(openEditors(page)).toHaveCount(0);
        assert.equal(await storedAt(g.admin, table, 3, 'done'), false);
      },
    ),
  );

  g.test('A5', 'GR-39 a status cell offers every option, picks by mouse and by keyboard, and Escape closes without a change', async () =>
    typed(
      'Native status cells',
      (n) => (n >= 10 ? { status: null } : {}),
      async (page) => {
        await cellAt(page, 3, STATUS).click();
        await page.keyboard.press('Enter');
        const options = page.getByRole('listbox', { name: 'Status', exact: true }).getByRole('option');
        await check(options).toHaveText(['Todo', 'Doing', 'Done']);
        await options.filter({ hasText: 'Done' }).click();
        await check.poll(() => storedAt(g.admin, table, 3, 'status'), { timeout: 15_000 }).toBe('Done');
        await check(openEditors(page)).toHaveCount(0);
        await cellAt(page, 12, STATUS).click();
        await begin(page);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await check
          .poll(() => storedAt(g.admin, table, 12, 'status'), { timeout: 15_000, message: 'ArrowDown then Enter did not pick the highlighted option' })
          .toBe('Doing');
        await cellAt(page, 13, STATUS).click();
        await begin(page);
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Escape');
        await still(page, 13, STATUS, 'status', null);
      },
    ),
  );

  g.test('A5', 'GR-40 a new select option is added once through the column, and the cell takes it', async () =>
    typed(
      'Native new options',
      () => ({}),
      async (page) => {
        const stageOptions = async () =>
          (await snapshot(g.admin, table)).columns.find((column) => column.id === 'stage')?.options?.map((option) => option.value);

        await type(page, 3, STAGE, 'Review', 'Tab');
        await check.poll(() => storedAt(g.admin, table, 3, 'stage'), { timeout: 15_000 }).toBe('Review');
        assert.deepEqual(await stageOptions(), ['Backlog', 'Active', 'Review']);
        await type(page, 4, STAGE, 'Review', 'Tab');
        await check.poll(() => storedAt(g.admin, table, 4, 'stage'), { timeout: 15_000 }).toBe('Review');
        await type(page, 5, STAGE, 'Active', 'Tab');
        await check.poll(() => storedAt(g.admin, table, 5, 'stage'), { timeout: 15_000 }).toBe('Active');
        assert.deepEqual(await stageOptions(), ['Backlog', 'Active', 'Review'], 'a duplicate option was added');
      },
    ),
  );

  g.test('A5', 'GR-41 a user cell offers the mentionable people, and a multi-value select keeps all its values', async () =>
    typed(
      'Native people and labels',
      (n) => (n === 8 ? { labels: ['bug', 'feature'] } : {}),
      async (page) => {
        await cellAt(page, 3, OWNER).click();
        await page.keyboard.press('Enter');
        const options = page.getByRole('listbox', { name: 'Owner', exact: true }).getByRole('option');
        await check(options.filter({ hasText: 'tableeditor' })).toHaveCount(1);
        await options.filter({ hasText: 'tableeditor' }).click();
        await check.poll(() => storedAt(g.admin, table, 3, 'owner'), { timeout: 15_000 }).toBe('tableeditor');
        await cellAt(page, 8, LABELS).click();
        await begin(page);
        await page.keyboard.press('Enter');
        await still(page, 8, LABELS, 'labels', ['bug', 'feature']);
        await cellAt(page, 9, LABELS).click();
        await page.keyboard.press('Enter');
        await editorInput(page).fill('bug, feature');
        await page.keyboard.press('Enter');
        await check.poll(() => storedAt(g.admin, table, 9, 'labels'), { timeout: 15_000 }).toEqual(['bug', 'feature']);
      },
    ),
  );

  g.test(
    'A5',
    'GR-42/43 a link shows its label and opens only http or https, and a longtext cell stays one row tall, edits in place in a multi-line box, and Escape cancels',
    async () =>
      typed(
        'Native links and notes',
        (n) =>
          n === 3
            ? { site: '[Design spec](https://example.com/spec)' }
            : n === 4
              ? { site: 'javascript:alert(document.cookie)' }
              : n === 5
                ? { site: '[Click me](javascript:alert(1))' }
                : n === 6
                  ? { notes: 'line one\nline two '.repeat(20) }
                  : {},
        async (page) => {
          const link = (await reveal(page, 3, SITE)).getByRole('link', { name: 'Design spec', exact: true });
          await check(link).toHaveAttribute('href', 'https://example.com/spec');
          await check(link).toHaveAttribute('target', '_blank');

          for (const row of [4, 5]) {
            await check(cellAt(page, row, SITE).locator('a')).toHaveCount(0);
            await check(cellAt(page, row, SITE)).not.toBeEmpty();
          }

          assert.equal(await page.locator('a[href^="javascript:" i]').count(), 0, 'a javascript: address reached an anchor');
          const notes = await reveal(page, 6, NOTES);
          const stored = String(await storedAt(g.admin, table, 6, 'notes'));
          assert.equal(Math.round((await notes.boundingBox())!.height), 32, 'a long text grew its row');
          const box = page.locator('[data-grid-editor] textarea');
          await notes.click();
          await page.keyboard.press('Enter');
          await check(box).toBeFocused();
          await check(box).toHaveValue(stored);
          await page.keyboard.press('ControlOrMeta+End');
          await page.keyboard.insertText('X');
          await page.keyboard.press('Enter');
          await page.keyboard.insertText('Y');
          await check(box).toHaveValue(`${stored}X\nY`);
          await check(openEditors(page)).toHaveCount(1);
          await page.keyboard.press('ControlOrMeta+Enter');
          await check.poll(() => storedAt(g.admin, table, 6, 'notes'), { timeout: 15_000 }).toBe(`${stored}X\nY`);
          await check(openEditors(page)).toHaveCount(0);
          const before = await storedAt(g.admin, table, 7, 'notes');
          await (await reveal(page, 7, NOTES)).click();
          await page.keyboard.press('Enter');
          await check(box).toBeFocused();
          await page.keyboard.insertText('Never saved');
          await page.keyboard.press('Escape');
          await check(openEditors(page)).toHaveCount(0);
          await page.waitForTimeout(700);
          assert.deepEqual(await storedAt(g.admin, table, 7, 'notes'), before, 'Escape saved the text');
        },
      ),
  );
}
