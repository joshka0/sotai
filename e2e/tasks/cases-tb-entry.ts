// TB06-TB08 (F6-F8 of the task board spec): the other doors to the task board dialog, and the Whiteboard label.
import assert from 'node:assert/strict';
import { type Page } from '@playwright/test';
import { type World, until } from './client.ts';
import { type Case } from './evidence.ts';
import { as, boardYaml, pagesIn } from './fixtures.ts';
import { createTaskBoardInDialog, kindLabels, nameField, openNewPage, openSwitcher, pickKind, propertyTypes, treeNodes } from './tb-ui.ts';

const tableOnly = ['views:', '  - type: table', '    name: Table', '    order: [file.name]', ''].join('\n');

const step = (page: Page) => page.locator('li').filter({ hasText: 'Plan work on a board' });

const stepState = async (page: Page) => (await step(page).first().textContent())?.match(/Plan work on a board\s*:\s*(done|to do)/)?.[1];

export function taskBoardEntryCases(w: World): Case[] {
  return [
    { id: 'TB06', name: 'TB06_cmd_k_new_task_board_opens_the_task_board_dialog_and_creates_the_same_board_as_the_new_page_dialog', browser: true, run: async () => {
      const ui = w.ui!;
      const viaDialog = await w.space('Delivery');
      const viaSwitcher = await w.space('Delivery');
      const { id: fromDialog } = await createTaskBoardInDialog(w, w.admin, viaDialog);
      const page = await ui.page(w.admin);
      await page.goto(new URL(`/s/${encodeURIComponent(viaSwitcher.slug)}`, w.base).href);
      await openSwitcher(page);
      await page.keyboard.type('New task board');
      await page.getByText('New task board', { exact: true }).first().click();
      const dialog = page.getByRole('dialog', { name: 'New page' });
      await dialog.waitFor({ timeout: 15_000 }).catch(() => assert.fail('New task board opens no New page dialog'));
      assert.equal(await nameField(dialog).inputValue(), 'Task board', 'the dialog starts on the task board title');
      assert.equal(await dialog.getByText('Location', { exact: true }).count(), 0, 'it is the task board form: no place picker');
      await ui.shot(page, 'tb06-dialog');
      await nameField(dialog).press('Enter');
      await page.waitForURL(/\/p\/[^/?#]+$/, { timeout: 30_000 });
      const [created] = await pagesIn(w, viaSwitcher, 'Tasks');
      assert.equal(created.path, 'Tasks/Task board.base');
      assert.equal(await w.stored(created.id), await w.stored(fromDialog), 'the base is the one the New page dialog writes');
      assert.deepEqual(await propertyTypes(w, viaSwitcher, w.admin), await propertyTypes(w, viaDialog, w.admin), 'it declares the same property types');
      await page.locator('[data-board-column]').first().waitFor({ timeout: 30_000 });
    } },

    { id: 'TB07', name: 'TB07_get_started_step_plan_work_on_a_board_is_open_without_a_board_view_opens_the_dialog_on_task_board_and_is_done_after_the_board_exists', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      const home = new URL(`/s/${encodeURIComponent(space.slug)}`, w.base).href;
      // A base with only a table view does not complete the step.
      await w.makeBase(space, 'Everything table', tableOnly);
      const page = await ui.page(w.admin);
      await page.goto(home);
      await step(page).first().waitFor({ timeout: 30_000 }).catch(() => assert.fail('the Get started list has no "Plan work on a board" step'));
      assert.equal(await stepState(page), 'to do', 'a space without a board view shows the step as open');
      await ui.shot(page, 'tb07-open');
      await page.getByRole('button', { name: 'Plan work on a board' }).click();
      const dialog = page.getByRole('dialog', { name: 'New page' });
      await dialog.waitFor();
      assert.equal(await nameField(dialog).inputValue(), 'Task board', 'the dialog opens with Task board selected');
      assert.equal(await dialog.getByText('Location', { exact: true }).count(), 0);
      await dialog.getByRole('button', { name: /^Type and location/ }).click();
      const radio = dialog.getByRole('radiogroup', { name: 'Type' }).getByRole('radio', { name: 'Task board', exact: true });
      assert.equal((await radio.getAttribute('aria-checked')) ?? (await radio.getAttribute('aria-pressed')), 'true', 'the Task board kind is the selected one');
      await nameField(dialog).press('Enter');
      await page.waitForURL(/\/p\/[^/?#]+$/, { timeout: 30_000 });
      await page.goto(home);
      await step(page).first().waitFor({ timeout: 30_000 });
      await until(async () => (await stepState(page)) === 'done', 20_000, 'the step is done once the space has a board view');
      await ui.shot(page, 'tb07-done');
    } },

    { id: 'TB07', name: 'TB07_get_started_step_is_done_when_the_space_already_has_a_base_with_a_board_view', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      await w.task(space, 'Draft changelog', { state: 'Todo' });
      await w.makeBase(space, 'Delivery board', boardYaml());
      const page = await ui.page(w.admin);
      await page.goto(new URL(`/s/${encodeURIComponent(space.slug)}`, w.base).href);
      await step(page).first().waitFor({ timeout: 30_000 });
      await until(async () => (await stepState(page)) === 'done', 20_000, 'the step shows done for a space with a board base');
      await ui.shot(page, 'tb07-existing-board');
    } },

    { id: 'TB08', name: 'TB08_the_whiteboard_kind_reads_whiteboard_in_the_dialog_the_sidebar_menu_and_cmd_k_and_still_stores_an_excalidraw_svg_of_kind_board', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      const page = await ui.page(w.admin);
      const dialog = await openNewPage(w, page, space);
      const labels = await kindLabels(dialog);

      for (const wanted of ['Page', 'Whiteboard', 'Table', 'Form', 'Task board']) assert.ok(labels.includes(wanted), `the dialog offers ${wanted} (${labels.join(', ')})`);
      assert.ok(!labels.includes('Board'), `no kind is called "Board": ${labels.join(', ')}`);
      // Creating a Whiteboard keeps the stored kind and file type.
      await pickKind(dialog, 'Whiteboard');
      await nameField(dialog).fill('Architecture sketch');
      await nameField(dialog).press('Enter');
      await until(async () => (await treeNodes(w, space, w.admin)).some((n) => n.title === 'Architecture sketch'), 20_000, 'the whiteboard is created');
      const sketch = (await treeNodes(w, space, w.admin)).find((n) => n.title === 'Architecture sketch')!;
      assert.equal(sketch.kind, 'board', 'the kind id is still "board"');
      assert.match(sketch.path, /\.excalidraw\.svg$/, `the whiteboard is still stored as an .excalidraw.svg file (${sketch.path})`);
      const api = w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, title: 'Flow chart', kind: 'board' }, as(w.admin)), 'the API still takes kind "board"');
      assert.equal(api.kind, 'board', 'the kind id is still "board"');
      // The sidebar's new-page menu.
      await page.goto(ui.pageUrl(space.slug, String(api.id)));
      await page.getByRole('button', { name: 'New page at the space root' }).click();
      const items = await page.getByRole('menuitem').allTextContents();
      assert.ok(items.some((t) => t.trim() === 'New whiteboard'), `the sidebar menu offers "New whiteboard": ${items.join(' | ')}`);
      assert.ok(!items.some((t) => t.trim() === 'New board'), `the sidebar menu has no "New board": ${items.join(' | ')}`);
      await page.keyboard.press('Escape');
      // Cmd+K.
      await openSwitcher(page);
      await page.keyboard.type('whiteboard');
      await page.getByText('Create a whiteboard', { exact: true }).first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('Cmd+K has no "Create a whiteboard"'));
      await page.keyboard.press('Control+a');
      await page.keyboard.type('Create a board');
      await page.waitForTimeout(800);
      assert.equal(await page.getByText('Create a board', { exact: true }).count(), 0, 'Cmd+K lists no "Create a board" action');
      await ui.shot(page, 'tb08-switcher');
    } },
  ];
}
