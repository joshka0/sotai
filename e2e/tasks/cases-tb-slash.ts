// TB13-TB14 (F13-F14 of the task board spec): typing / in Reading.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { pagesIn, workspace } from './fixtures.ts';
import { lines, modeRadio, openReading } from './tb-editor.ts';

/** Diagnostic for a red run: what in the page could have taken the key (open dialogs, the focused element). */
const whatTookTheKey = (page: import('@playwright/test').Page) => page.evaluate(() => JSON.stringify({
  active: document.activeElement?.outerHTML.slice(0, 120),
  dialogs: [...document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"]')].map((e) => e.outerHTML.slice(0, 160)),
  editable: [...document.querySelectorAll('.sotai-editor__reading [contenteditable], .sotai-editor__reading input, .sotai-editor__reading a[href]')].length,
}));

/** Diagnostic: removes the hidden dialogs from the page and types / again; says whether the editor then opens. */
async function slashWithoutHiddenDialogs(page: import('@playwright/test').Page) {
  await page.evaluate(() => document.querySelectorAll('[role="dialog"][hidden]').forEach((e) => e.remove()));
  await page.keyboard.press('/');

  return page.locator('.cm-content').waitFor({ timeout: 5000 }).then(() => 'with the hidden dialogs removed, / opens Live edit', () => 'with the hidden dialogs removed, / still does nothing');
}

const TEXT = 'Agenda for the Monday planning meeting.\n';

export function slashFromReadingCases(w: World): Case[] {
  const room = async (text = TEXT) => {
    const space = await workspace(w);
    const host = await w.page(w.admin.cookie, space.id, `Planning meeting ${marker('h')}`, text);

    return { space, host };
  };

  return [
    { id: 'TB13', name: 'TB13_slash_in_reading_switches_an_editor_to_live_edit', browser: true, run: async () => {
      const { space, host } = await room();
      const ana = await w.member(space, 'ana', 'editor');
      const page = await openReading(w, ana, space, host);
      await page.locator('.sotai-editor__reading').getByText('Agenda for the Monday').click();
      await page.keyboard.press('/');
      await page.locator('.cm-content').waitFor({ timeout: 15_000 }).catch(async () => assert.fail(`/ in Reading did not switch an editor to Live edit. ${await whatTookTheKey(page)} ${await slashWithoutHiddenDialogs(page)}`));
      assert.equal(await modeRadio(page, 'Live edit').isChecked(), true, 'the mode is Live edit');
    } },

    { id: 'TB13', name: 'TB13_slash_in_reading_changes_nothing_for_a_viewer', browser: true, run: async () => {
      const { space, host } = await room();
      const vic = await w.member(space, 'vic', 'viewer');
      const before = await w.stored(host);
      const page = await openReading(w, vic, space, host);
      await page.locator('.sotai-editor__reading').getByText('Agenda for the Monday').click();
      await page.keyboard.press('/');
      await page.waitForTimeout(2000);
      assert.equal(await page.locator('.cm-content').count(), 0, 'a viewer gets no editor');
      assert.equal(await modeRadio(page, 'Live edit').count(), 0, 'a viewer has no mode to switch to');
      assert.equal(await page.locator('.sotai-editor__reading').isVisible(), true, 'the page stays in Reading');
      assert.equal(await w.stored(host), before, 'nothing was written');
    } },

    { id: 'TB13', name: 'TB13_slash_typed_in_the_comment_box_of_a_reading_page_stays_in_the_box_and_does_not_switch_mode', browser: true, run: async () => {
      const { space, host } = await room();
      const ana = await w.member(space, 'ana', 'editor');
      const page = await openReading(w, ana, space, host);
      const panel = page.getByLabel('Page comments');

      if (!(await panel.isVisible().catch(() => false))) await page.getByRole('button', { name: /^Comments/ }).first().click();
      await panel.waitFor();
      await panel.getByRole('button', { name: 'New comment', exact: true }).click();
      const box = panel.getByRole('textbox', { name: 'Comment', exact: true });
      await box.click();
      await page.keyboard.type('Check 1/2 of the agenda');
      assert.equal(await box.inputValue(), 'Check 1/2 of the agenda', 'the slash is typed into the box');
      await page.waitForTimeout(1000);
      assert.equal(await page.locator('.cm-content').count(), 0, 'the page did not leave Reading');
      assert.equal(await modeRadio(page, 'Reading').isChecked(), true);
    } },

    { id: 'TB14', name: 'TB14_slash_in_reading_opens_the_slash_menu_on_a_new_empty_last_line_and_task_page_creates_a_task', browser: true, run: async () => {
      const { space, host } = await room();
      const before = await pagesIn(w, space, 'Tasks');
      const page = await openReading(w, w.admin, space, host);
      await page.locator('.sotai-editor__reading').getByText('Agenda for the Monday').click();
      await page.keyboard.press('/');
      await page.locator('.cm-content').waitFor({ timeout: 15_000 });
      await page.getByText('Task page', { exact: true }).first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('the slash menu is not open after / from Reading'));
      const shown = await lines(page);
      assert.equal(shown.at(-1), '/', `the last line holds only the typed slash: ${JSON.stringify(shown)}`);
      assert.ok(shown.includes('Agenda for the Monday planning meeting.'), 'the text line was not touched by the slash');

      const caret = await page.evaluate(() => {
        const sel = window.getSelection();
        const line = sel?.anchorNode instanceof Element ? sel.anchorNode.closest('.cm-line') : sel?.anchorNode?.parentElement?.closest('.cm-line');
        const all = [...document.querySelectorAll('.cm-content .cm-line')];

        return { collapsed: sel?.isCollapsed, onLast: line === all.at(-1), focused: document.activeElement === document.querySelector('.cm-content') };
      });

      assert.deepEqual(caret, { collapsed: true, onLast: true, focused: true }, 'the caret is on the last line and the editor has focus');
      await w.ui!.shot(page, 'tb14-menu');
      await page.getByText('Task page', { exact: true }).first().click();
      const title = page.getByLabel('Task title');
      await title.waitFor({ timeout: 15_000 }).catch(() => assert.fail('picking Task page in the menu after / from Reading opened no title dialog'));
      await page.keyboard.type('Send the agenda to the partners');
      await page.keyboard.press('Enter');
      await until(async () => (await pagesIn(w, space, 'Tasks')).length === before.length + 1, 20_000, 'one task page is created');
      const [created] = (await pagesIn(w, space, 'Tasks')).filter((p) => !before.some((b) => b.id === p.id));
      assert.equal(created.title, 'Send the agenda to the partners');
      await until(async () => (await w.frontMatter(created.id)).state === 'Todo', 15_000, 'state Todo');
      await until(async () => (await w.stored(host)).includes('|Send the agenda to the partners]]'), 45_000, 'the host holds the link');
      assert.ok(!(await w.stored(host)).includes('/task'), 'the typed trigger is gone');
    } },

    { id: 'TB14', name: 'TB14_filtering_the_menu_opened_from_reading_by_typing_task_and_pressing_enter_opens_the_title_dialog', browser: true, run: async () => {
      const { space, host } = await room();
      const page = await openReading(w, w.admin, space, host);
      await page.locator('.sotai-editor__reading').getByText('Agenda for the Monday').click();
      await page.keyboard.press('/');
      await page.getByText('Task page', { exact: true }).first().waitFor({ timeout: 15_000 });
      await page.keyboard.type('task', { delay: 120 });
      await page.waitForTimeout(500);
      await page.keyboard.press('Enter');
      await page.getByLabel('Task title').waitFor({ timeout: 15_000 }).catch(async () => assert.fail(`typing "task" in the menu opened from Reading and pressing Enter opened no title dialog; the editor shows ${JSON.stringify(await lines(page))}`));
    } },

    { id: 'TB14', name: 'TB14_slash_in_reading_on_an_empty_page_puts_the_slash_on_the_only_line', browser: true, run: async () => {
      const { space, host } = await room('');
      const page = await openReading(w, w.admin, space, host);
      await page.locator('body').click({ position: { x: 5, y: 400 } });
      await page.keyboard.press('/');
      await page.locator('.cm-content').waitFor({ timeout: 15_000 }).catch(() => assert.fail('/ with the body focused did not open Live edit'));
      await page.getByText('Task page', { exact: true }).first().waitFor({ timeout: 15_000 });
      const shown = await lines(page);
      assert.equal(shown.at(-1), '/', `the last line holds only the typed slash: ${JSON.stringify(shown)}`);
      assert.ok(shown.slice(0, -1).every((line) => !line.endsWith('/')), 'the slash is not glued to an earlier line');
    } },
  ];
}
