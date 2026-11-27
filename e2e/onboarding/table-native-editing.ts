// Real-browser cases for text editing and its lifecycle (GR-27 to GR-35): start, commit, cancel, other people's changes and composition.
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { note } from '../theme/evidence.ts';
import { Gate } from './gate.ts';
import {
  type Fixture,
  begin,
  type Table,
  type Watch,
  active,
  cellAt,
  editorInput,
  gridFocused,
  makeTable,
  open,
  openEditors,
  plainRow,
  session,
  snapshot,
  storedAt,
  watch,
  COLUMNS,
  rowName,
} from './table-native-fixture.ts';

const rows = (count: number) => Array.from({ length: count }, (_, n) => plainRow(n));

const quiet = async (page: Page, w: Watch, run: () => Promise<void>) => {
  const before = w.sent;
  await run();
  await page.waitForTimeout(700);

  return w.sent - before;
};

export function nativeTableEditing(g: Gate, fixture: () => Fixture) {
  let table: Table;

  const fresh = async (title: string, count = 30) => {
    table = await makeTable(g, fixture().space, title, COLUMNS, rows(count));

    return table;
  };

  const edit = async (run: (page: Page, w: Watch) => Promise<void>, title: string) =>
    session(g, g.admin, async (page) => {
      const t = await fresh(title);
      const w = watch(page, t);
      await open(g, page, fixture(), t);
      await run(page, w);
      assert.deepEqual(w.errors, [], 'the page threw');
    });

  g.test('A5', 'GR-27/28 Enter, a double click and a typed key start an edit, and Enter, Tab and a click elsewhere commit it', async () =>
    edit(async (page) => {
      await cellAt(page, 3, 0).click();
      await page.keyboard.press('Enter');
      await check(editorInput(page)).toBeFocused();
      await check(editorInput(page)).toHaveValue(rowName(3));
      await page.keyboard.insertText('Renamed task');
      await page.keyboard.press('Enter');
      await check.poll(() => storedAt(g.admin, table, 3, 'name'), { timeout: 15_000 }).toBe('Renamed task');
      await check(openEditors(page)).toHaveCount(0);
      await check.poll(() => active(page)).toEqual({ row: 4, col: 0 });
      assert.equal(await gridFocused(page), true);
      await cellAt(page, 5, 0).click();
      await page.keyboard.type('ko');
      await check(editorInput(page)).toHaveValue('ko');
      await page.keyboard.press('Escape');
      await check(openEditors(page)).toHaveCount(0);
      await cellAt(page, 6, 0).click();
      await begin(page);
      await page.keyboard.insertText('Tabbed');
      await page.keyboard.press('Tab');
      await check.poll(() => storedAt(g.admin, table, 6, 'name'), { timeout: 15_000 }).toBe('Tabbed');
      await check.poll(() => active(page)).toEqual({ row: 6, col: 1 });
      await cellAt(page, 7, 0).dblclick();
      await check(editorInput(page)).toBeFocused();
      await page.keyboard.insertText('Clicked away');
      await cellAt(page, 9, 2).click();
      await check.poll(() => storedAt(g.admin, table, 7, 'name'), { timeout: 15_000 }).toBe('Clicked away');
      await check(openEditors(page)).toHaveCount(0);
      assert.equal(await storedAt(g.admin, table, 5, 'name'), rowName(5), 'an Escape kept the old value');
      assert.equal(await storedAt(g.admin, table, 3, 'qty'), 3, 'a commit wrote a cell it did not change');
    }, 'Native edit lifecycle'),
  );

  g.test('A5', 'GR-29/30/31 Escape and an unchanged commit send nothing, a real commit sends a change, and focus returns to the grid', async () =>
    edit(async (page, w) => {
      await cellAt(page, 4, 0).click();
      await begin(page);
      await page.keyboard.insertText('Never saved');
      assert.equal(await quiet(page, w, () => page.keyboard.press('Escape')), 0, 'Escape sent a patch');
      await check(openEditors(page)).toHaveCount(0);
      assert.equal(await gridFocused(page), true, 'focus did not return to the grid');
      assert.equal(await storedAt(g.admin, table, 4, 'name'), rowName(4));
      await begin(page);
      assert.equal(await quiet(page, w, () => page.keyboard.press('Enter')), 0, 'a commit with no change sent a patch');
      await cellAt(page, 4, 0).click();
      await begin(page);
      await page.keyboard.insertText(rowName(4));
      assert.equal(await quiet(page, w, () => page.keyboard.press('Enter')), 0, 'a commit of an equal value sent a patch');
      await cellAt(page, 8, 0).click();
      await begin(page);
      await page.keyboard.insertText('Changed');
      const sent = await quiet(page, w, () => page.keyboard.press('Enter'));
      note(`frames sent by one real commit: ${sent}`);
      assert.ok(sent >= 1, 'a real commit sent nothing');
      await check.poll(() => storedAt(g.admin, table, 8, 'name'), { timeout: 15_000 }).toBe('Changed');
    }, 'Native edit cancel'),
  );

  g.test('A5', "GR-32/33 another person's change keeps the draft, the caret and the editor, and the commit goes to the row by id after rows move", async () =>
    edit(async (page) => {
      const before = (await snapshot(g.admin, table)).rows;
      const fx = fixture();
      await cellAt(page, 8, 0).click();
      await begin(page);
      await page.keyboard.insertText('abcdef');
      await editorInput(page).evaluate((el) => {
        const input = el as HTMLInputElement & { gateMark?: number };
        input.gateMark = 1;
        input.setSelectionRange(2, 2);
      });
      await fx.editor.json(`/api/tables/${table.id}/rows/${before[12].id}`, 'PATCH', { values: { qty: 4242 } });
      await check(cellAt(page, 12, 1)).toHaveText('4242', { timeout: 15_000 });
      assert.deepEqual(
        await editorInput(page).evaluate((el) => {
          const input = el as HTMLInputElement & { gateMark?: number };

          return { value: input.value, caret: input.selectionStart, same: input.gateMark === 1, focused: document.activeElement === input };
        }),
        { value: 'abcdef', caret: 2, same: true, focused: true },
      );
      await fx.editor.json(`/api/tables/${table.id}/rows/${before[2].id}`, 'DELETE');
      await check(cellAt(page, 8, 0)).toHaveText(rowName(9), { timeout: 15_000 });
      await check(editorInput(page)).toHaveValue('abcdef');
      await page.keyboard.press('Enter');
      await check
        .poll(async () => (await snapshot(g.admin, table)).rows.find((row) => row.id === before[8].id)?.values.name, { timeout: 15_000 })
        .toBe('abcdef');
      assert.equal(
        (await snapshot(g.admin, table)).rows.find((row) => row.id === before[9].id)?.values.name,
        rowName(9),
        'the commit went to the row at the old index',
      );
    }, 'Native edit and remote change'),
  );

  g.test('A5', 'GR-34 a row deleted by another person during an edit closes the draft, sends no patch and does not crash', async () =>
    edit(async (page, w) => {
      const before = (await snapshot(g.admin, table)).rows;
      await cellAt(page, 6, 0).click();
      await begin(page);
      await page.keyboard.insertText('doomed');
      await fixture().editor.json(`/api/tables/${table.id}/rows/${before[6].id}`, 'DELETE');
      await check(openEditors(page)).toHaveCount(0, { timeout: 15_000 });
      await check(page.getByRole('grid', { name: 'Table', exact: true })).toBeVisible();
      assert.equal(
        await quiet(page, w, async () => {
          await page.keyboard.press('Enter');
          await page.keyboard.press('Tab');
        }),
        0,
        'a key after the delete sent a patch',
      );
      const names = (await snapshot(g.admin, table)).rows.map((row) => row.values.name);
      assert.ok(!names.includes('doomed') && names.length === before.length - 1, 'the draft was written somewhere');
    }, 'Native edit and remote delete'),
  );

  g.test('A5', 'GR-35 key events flagged as composing start, commit and cancel nothing, and keep Enter for the composition', async () =>
    edit(async (page, w) => {
      const composing = (selector: string, key: string) =>
        page
          .locator(selector)
          .first()
          .evaluate((el, name) => {
            const event = new KeyboardEvent('keydown', { key: name, isComposing: true, bubbles: true, cancelable: true });

            return { notPrevented: el.dispatchEvent(event) };
          }, key);

      await cellAt(page, 4, 0).click();
      assert.equal((await composing('[role="grid"]', 'k')).notPrevented, true);
      assert.equal((await composing('[role="grid"]', 'Enter')).notPrevented, true);
      await check(openEditors(page)).toHaveCount(0);
      await begin(page);
      await page.keyboard.insertText('かな');

      for (const key of ['Enter', 'Tab', 'Escape'])
        assert.equal((await composing('[data-grid-editor] input', key)).notPrevented, true, `${key} during composition was taken from the IME`);
      await check(openEditors(page)).toHaveCount(1);
      await check(editorInput(page)).toHaveValue('かな');
      assert.equal(await quiet(page, w, async () => undefined), 0);
      await page.keyboard.press('Enter');
      await check.poll(() => storedAt(g.admin, table, 4, 'name'), { timeout: 15_000 }).toBe('かな');
    }, 'Native edit composition'),
  );

  g.notRun(
    'A5',
    'GR-35 a real IME composition session',
    'Playwright cannot start a platform IME; the case above sends composing key events but does not prove a real IME session keeps its keys.',
    async () => undefined,
  );
}
