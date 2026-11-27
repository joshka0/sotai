// Real-browser cases for delete, copy, paste and the viewer role (GR-44 to GR-52, GR-58 to GR-60). Clipboard access is granted, as at the browser's prompt.
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { Gate } from './gate.ts';
import {
  type Fixture,
  type Table,
  type Watch,
  COLUMNS,
  active,
  cellAt,
  clipboardText,
  gridOf,
  makeTable,
  open,
  openEditors,
  plainRow,
  reveal,
  rowName,
  selectedCells,
  session,
  snapshot,
  storedAt,
  watch,
  writeClipboard,
} from './table-native-fixture.ts';

const COUNT = 30;

const paste = async (page: Page, text: string) => {
  await writeClipboard(page, text);
  await page.keyboard.press('ControlOrMeta+v');
};

const quiet = async (page: Page, w: Watch, run: () => Promise<void>) => {
  const before = w.sent;
  await run();
  await page.waitForTimeout(700);

  return w.sent - before;
};

const names = async (g: Gate, table: Table) => (await snapshot(g.admin, table)).rows.map((row) => row.values.name);

export function nativeTableClipboard(g: Gate, fixture: () => Fixture) {
  const awkward = 'He said "hi"\tthen\nleft';

  const make = (title: string, columns = COLUMNS, extra: (n: number) => Record<string, unknown> = () => ({}), view?: Record<string, unknown>) =>
    makeTable(
      g,
      fixture().space,
      title,
      columns,
      Array.from({ length: COUNT }, (_, n) => plainRow(n, extra(n))),
      view,
    );

  const clip = async (
    title: string,
    run: (page: Page, table: Table, w: Watch) => Promise<void>,
    options: { columns?: typeof COLUMNS; extra?: (n: number) => Record<string, unknown>; view?: Record<string, unknown> } = {},
  ) =>
    session(
      g,
      g.admin,
      async (page) => {
        const table = await make(title, options.columns, options.extra, options.view);
        const w = watch(page, table);
        await open(g, page, fixture(), table);
        await run(page, table, w);
        assert.deepEqual(w.errors, [], 'the page threw');
      },
      { clipboard: true },
    );

  const select = async (page: Page, from: [number, number], to: [number, number]) => {
    await cellAt(page, ...from).click();

    for (let n = from[0]; n < to[0]; n += 1) await page.keyboard.press('Shift+ArrowDown');

    for (let n = from[1]; n < to[1]; n += 1) await page.keyboard.press('Shift+ArrowRight');
  };

  g.test('A5', 'GR-44/52 Delete and Backspace clear the range, a checkbox to false and the rest to null, and an already empty cell sends nothing', async () =>
    clip(
      'Native delete',
      async (page, table, w) => {
        await select(page, [0, 0], [1, 3]);
        await page.keyboard.press('Delete');

        for (const row of [0, 1])
          await check
            .poll(
              async () => [
                await storedAt(g.admin, table, row, 'name'),
                await storedAt(g.admin, table, row, 'qty'),
                await storedAt(g.admin, table, row, 'due'),
                await storedAt(g.admin, table, row, 'done'),
              ],
              { timeout: 15_000 },
            )
            .toEqual([null, null, null, false]);
        assert.equal(await storedAt(g.admin, table, 2, 'name'), rowName(2), 'Delete reached a row outside the range');
        await cellAt(page, 5, 0).click();
        await page.keyboard.press('Backspace');
        await check.poll(() => storedAt(g.admin, table, 5, 'name'), { timeout: 15_000 }).toBeNull();
        await (await reveal(page, 4, 9)).click();
        assert.equal(await quiet(page, w, () => page.keyboard.press('Delete')), 0, 'Delete on an empty cell sent a patch');
      },
      { extra: (n) => (n < 2 ? { done: true } : {}) },
    ),
  );

  g.test('A5', 'GR-45 a copied range is tab-separated text, and a value with a tab, a newline and quotes survives a copy and a paste back', async () =>
    clip(
      'Native copy',
      async (page, table) => {
        await select(page, [0, 0], [1, 3]);
        await page.keyboard.press('ControlOrMeta+c');
        await check.poll(() => clipboardText(page), { timeout: 5000 }).toBe('Row 00000\t0\t2026-11-02\t[ ]\nRow 00001\t1\t2026-11-02\t[ ]');
        await cellAt(page, 2, 0).click();
        await page.keyboard.press('ControlOrMeta+c');
        await check.poll(() => clipboardText(page), { timeout: 5000 }).toBe('"He said ""hi""\tthen\nleft"');
        await cellAt(page, 7, 0).click();
        await page.keyboard.press('ControlOrMeta+v');
        await check.poll(() => storedAt(g.admin, table, 7, 'name'), { timeout: 15_000 }).toBe(awkward);
      },
      { extra: (n) => (n === 2 ? { name: awkward } : {}) },
    ),
  );

  g.test(
    'A5',
    'GR-47/48/49/51/52 a pasted block writes through the column parsers, extends the table, drops extra columns and keeps numbers numeric',
    async () =>
      clip(
        'Native paste',
        async (page, table, w) => {
          await (await reveal(page, 2, 0)).click();
          await paste(page, 'Alpha\t5\t2026-12-24\nBeta\t3,5\t2027-01-01');
          await check
            .poll(
              async () => [
                await storedAt(g.admin, table, 2, 'name'),
                await storedAt(g.admin, table, 2, 'qty'),
                await storedAt(g.admin, table, 3, 'qty'),
                await storedAt(g.admin, table, 3, 'due'),
              ],
              { timeout: 15_000 },
            )
            .toEqual(['Alpha', 5, 3.5, '2027-01-01']);
          await (await reveal(page, 4, 1)).click();
          await paste(page, 'abc');
          await page.waitForTimeout(700);
          assert.equal(await storedAt(g.admin, table, 4, 'qty'), 4, 'text in a number cell changed the value');
          await (await reveal(page, 5, 8)).click();
          await paste(page, 'https://example.com/a\tA note\tEXTRA\tMORE');
          await check.poll(() => storedAt(g.admin, table, 5, 'notes'), { timeout: 15_000 }).toBe('A note');
          assert.equal(await storedAt(g.admin, table, 5, 'site'), 'https://example.com/a');
          assert.equal((await snapshot(g.admin, table)).rows.length, COUNT, 'a one-line paste created rows');
          await (await reveal(page, 6, 0)).click();
          assert.equal(await quiet(page, w, () => paste(page, `${rowName(6)}\t6`)), 0, 'a paste of the values already there sent a patch');
          await (await reveal(page, COUNT - 2, 0)).click();
          await paste(page, 'Gamma\nDelta\nEpsilon\nZeta');
          await check.poll(async () => (await names(g, table)).length, { timeout: 15_000 }).toBe(COUNT + 2);
          assert.deepEqual((await names(g, table)).slice(COUNT - 2), ['Gamma', 'Delta', 'Epsilon', 'Zeta']);
        },
        { columns: COLUMNS.slice(0, 10) },
      ),
  );

  g.test('A5', 'GR-48 with an active sort a paste past the last row creates no rows', async () =>
    clip(
      'Native sorted paste',
      async (page, table) => {
        await (await reveal(page, COUNT - 2, 0)).click();
        await paste(page, 'Gamma\nDelta\nEpsilon\nZeta');
        await check.poll(() => storedAt(g.admin, table, COUNT - 1, 'name'), { timeout: 15_000 }).toBe('Delta');
        await page.waitForTimeout(700);
        assert.equal((await snapshot(g.admin, table)).rows.length, COUNT);
      },
      { view: { sort: [{ column: 'qty', dir: 'asc' }] } },
    ),
  );

  g.test('A5', 'GR-46 a copy of every row of 10,000 includes the rows out of view', async () =>
    session(
      g,
      g.admin,
      async (page) => {
        const fx = fixture();
        await open(g, page, fx, fx.big);
        await cellAt(page, 2, 1).click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('ControlOrMeta+c');
        await check.poll(async () => (await clipboardText(page)).split('\n').length, { timeout: 20_000 }).toBe(10_000);
        const lines = (await clipboardText(page)).split('\n');
        assert.equal(lines[9_999].split('\t')[0], rowName(10_000));
        assert.equal(lines[4_321].split('\t').length, 20);
      },
      { clipboard: true },
    ),
  );

  g.test('A5', 'GR-58/59/60 a viewer sees all data and can move, select and copy, but no key, pointer or paste path edits', async () => {
    const table = await make('Native viewer table');
    const fx = fixture();
    const before = JSON.stringify((await snapshot(g.admin, table)).rows);
    await session(
      g,
      fx.viewer,
      async (page) => {
        const w = watch(page, table);
        await open(g, page, fx, table);
        await check(cellAt(page, 3, 0)).toHaveText(rowName(3));
        await check(page.getByRole('button', { name: 'Add row', exact: true })).toHaveCount(0);
        await check(gridOf(page)).toHaveAttribute('aria-readonly', 'true');
        await cellAt(page, 3, 0).click();

        const sent = await quiet(page, w, async () => {
          for (const key of ['Enter', 'F2', 'x', 'Delete', 'Backspace', 'Space', 'ControlOrMeta+z', 'ControlOrMeta+Shift+z']) await page.keyboard.press(key);
          await cellAt(page, 3, 0).dblclick();
          await cellAt(page, 3, 3).locator('input[type="checkbox"]').click();
          await paste(page, 'Hacked\t99');
        });

        assert.equal(sent, 0, 'a viewer path sent a patch');
        await check(openEditors(page)).toHaveCount(0);
        await cellAt(page, 3, 0).click();
        await page.keyboard.press('ArrowDown');
        await check.poll(() => active(page)).toEqual({ row: 4, col: 0 });
        await page.keyboard.press('Shift+ArrowRight');
        await check(selectedCells(page)).toHaveCount(2);
        await page.keyboard.press('ControlOrMeta+c');
        await check.poll(() => clipboardText(page), { timeout: 5000 }).toBe(`${rowName(4)}\t4`);
      },
      { clipboard: true },
    );
    assert.equal(JSON.stringify((await snapshot(g.admin, table)).rows), before, 'a viewer changed the table');
  });
}
