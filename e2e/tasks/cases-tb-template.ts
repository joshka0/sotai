// TB01-TB05 (F1-F5 of the task board spec): the Task board kind of the New page dialog and what it writes.
import assert from 'node:assert/strict';
import * as yamlNS from 'js-yaml';
import { type World, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { pagesIn, as } from './fixtures.ts';
import { allPaths, clickBodyNewPage, createTaskBoardInDialog, nameField, openNewPage, pickKind, propertyTypes, TASK_BOARD_YAML_FILTER } from './tb-ui.ts';

const yaml = ((yamlNS as unknown as { default?: typeof yamlNS }).default ?? yamlNS) as typeof yamlNS;

const boardLabels = (columns: Array<{ label: string }>) => columns.map((c) => c.label).filter((l) => l !== 'No value' && l !== '(no value)');

export function taskBoardTemplateCases(w: World): Case[] {
  return [
    { id: 'TB01', name: 'TB01_new_page_dialog_task_board_defaults_its_title_hides_the_place_and_opens_the_new_base_on_its_board_view', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      const page = await ui.page(w.admin);
      const dialog = await openNewPage(w, page, space);
      await pickKind(dialog, 'Task board');
      assert.equal(await nameField(dialog).inputValue(), 'Task board', 'the title defaults to "Task board"');
      assert.equal(await dialog.getByText('Location', { exact: true }).count(), 0, 'the place picker is hidden for a task board');
      await ui.shot(page, 'tb01-dialog');
      await nameField(dialog).press('Enter');
      await page.waitForURL(/\/p\/[^/?#]+$/, { timeout: 30_000 });
      const opened = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);
      const created = (await pagesIn(w, space, 'Tasks'));
      assert.deepEqual(created.map((p) => p.path), ['Tasks/Task board.base'], 'one base is written, in the root folder Tasks/');
      assert.equal(created[0].id, opened, 'the browser opens the new base');
      assert.deepEqual((await allPaths(w, space)).filter((p) => p.endsWith('.base')), ['Tasks/Task board.base'], 'no base outside Tasks/');
      await page.locator('[data-board-column]').first().waitFor({ timeout: 30_000 });
      assert.deepEqual(boardLabels(await ui.columns(page)), ['Todo', 'In progress', 'Done'], 'it opens on the Board view with the three columns');
      await ui.shot(page, 'tb01-opened');
    } },

    { id: 'TB01', name: 'TB01_task_board_with_a_changed_title_goes_to_tasks_under_the_file_name_of_that_title_even_when_the_dialog_was_opened_in_another_folder', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Meeting notes', title: 'Minutes', kind: 'doc' }, { cookie: w.admin.cookie }), 'a page in the folder, so the folder exists');
      const page = await ui.page(w.admin);
      await page.goto(new URL(`/s/${encodeURIComponent(space.slug)}/d/${encodeURIComponent('Meeting notes')}`, w.base).href);
      await clickBodyNewPage(page);
      const dialog = page.getByRole('dialog', { name: 'New page' });
      await dialog.waitFor();
      await pickKind(dialog, 'Task board');
      await nameField(dialog).fill('Sprint planning');
      await nameField(dialog).press('Enter');
      await page.waitForURL(/\/p\/[^/?#]+$/, { timeout: 30_000 });
      assert.deepEqual((await allPaths(w, space)).filter((p) => p.endsWith('.base')), ['Tasks/Sprint planning.base'], 'the base is Tasks/<title>.base like any page file, not in the folder the dialog opened in');
    } },

    { id: 'TB02', name: 'TB02_task_board_file_has_the_spec_filter_board_view_columns_order_and_an_all_tasks_table_and_lists_only_tasks_pages', browser: true, run: async () => {
      const space = await w.space('Delivery');
      await w.task(space, 'Draft changelog', { state: 'Todo' });
      await w.task(space, 'Review pricing page', { state: 'In progress' });
      await w.task(space, 'Ship the beta', { state: 'Done' });
      await w.task(space, 'Unsorted idea');
      const elsewhere = await w.page(w.admin.cookie, space.id, 'Roadmap notes');
      await w.setProps(elsewhere, { state: 'Todo' }, as(w.admin));
      const { id } = await createTaskBoardInDialog(w, w.admin, space);
      const file = yaml.load(await w.stored(id), { schema: yaml.CORE_SCHEMA }) as any;
      assert.deepEqual(file.filters, { and: TASK_BOARD_YAML_FILTER }, 'the filter is inFolder("Tasks") AND ext == "md"');
      assert.equal(file.views.length, 2, 'two views');
      const [board, table] = file.views;
      assert.equal(board.type, 'board');
      assert.equal(board.name, 'Board');
      assert.deepEqual(board.groupBy, { property: 'note.state', direction: 'ASC' });
      assert.deepEqual(board.columns, ['Todo', 'In progress', 'Done']);
      assert.deepEqual(board.order, ['file.name', 'note.assignee', 'note.due']);
      assert.equal(table.type, 'table');
      assert.equal(table.name, 'All tasks');
      // The base answers as the spec says: tasks only, grouped by state, and never itself.
      const columns = await w.board(id, as(w.admin), 'Board');
      assert.deepEqual(columns.slice(0, 3).map((c) => [c.label, c.titles]), [['Todo', ['Draft changelog']], ['In progress', ['Review pricing page']], ['Done', ['Ship the beta']]]);
      const everyTitle = columns.flatMap((c) => c.titles).sort();
      assert.deepEqual(everyTitle, ['Draft changelog', 'Review pricing page', 'Ship the beta', 'Unsorted idea'], 'the pages of Tasks/ only: not the base itself, not a page elsewhere');
      const all = w.ok(await w.query(id, as(w.admin), 'All tasks'), 'query All tasks');
      assert.equal(all.error, undefined);
      assert.equal(all.layout, 'table');
      assert.equal(all.total, 4);
    } },

    { id: 'TB03', name: 'TB03_creating_a_task_board_leaves_every_existing_page_of_tasks_unchanged', browser: true, run: async () => {
      const space = await w.space('Delivery');
      const ids = [await w.task(space, 'Rotate the signing keys', { state: 'In progress', due: '2026-11-30' }), await w.task(space, 'Draft the changelog', { state: 'Todo' }), await w.task(space, 'Plain note without properties')];
      await w.ok(await w.setup(`/api/pages/${ids[2]}`, 'PUT', { markdown: 'Body text that must stay.\n' }, { cookie: w.admin.cookie }), 'write body');
      const snapshot = async () => ({ pages: await pagesIn(w, space, 'Tasks'), text: await Promise.all(ids.map((id) => w.stored(id))) });
      const before = await snapshot();
      const { id } = await createTaskBoardInDialog(w, w.admin, space);
      const after = await snapshot();
      assert.deepEqual(after.text, before.text, 'the stored text of every task page is unchanged');
      assert.deepEqual(after.pages.filter((p) => p.id !== id), before.pages, 'no task page was moved, renamed, or removed');
      assert.equal(after.pages.length, before.pages.length + 1, 'exactly one page was added');
      const trash = w.ok(await w.http('/api/trash', 'GET', undefined, as(w.admin)), 'trash').items as Array<{ pageId: string }>;
      assert.ok(!trash.some((t) => ids.includes(t.pageId)), 'no task page went to the trash');
    } },

    { id: 'TB04', name: 'TB04_second_task_board_with_the_same_title_shows_the_clash_error_and_writes_nothing', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      const title = `Sprint board ${marker('t')}`;
      const { id } = await createTaskBoardInDialog(w, w.admin, space, title);
      const before = { pages: await pagesIn(w, space, 'Tasks'), file: await w.stored(id), types: await propertyTypes(w, space, w.admin) };
      const page = await ui.page(w.admin);
      const dialog = await openNewPage(w, page, space);
      await pickKind(dialog, 'Task board');
      await nameField(dialog).fill(title);
      await dialog.getByRole('alert').filter({ hasText: 'already exists' }).waitFor({ timeout: 15_000 }).catch(() => assert.fail('the dialog shows its clash error for the second board'));
      assert.equal(await dialog.getByRole('button', { name: 'Create', exact: true }).isDisabled(), true, 'Create is off while the name clashes');
      await nameField(dialog).press('Enter');
      await page.waitForTimeout(2500);
      assert.equal(await dialog.isVisible(), true, 'the dialog stays open: no crash, no navigation');
      assert.deepEqual(await pagesIn(w, space, 'Tasks'), before.pages, 'nothing was written');
      assert.equal(await w.stored(id), before.file, 'the first board is unchanged');
      assert.deepEqual(await propertyTypes(w, space, w.admin), before.types, 'the property types are unchanged');
      await ui.shot(page, 'tb04-clash');
    } },

    { id: 'TB05', name: 'TB05_space_admin_board_declares_assignee_as_person_and_keeps_the_other_declared_types', browser: true, run: async () => {
      const space = await w.space('Delivery');
      await w.declare(space, { owners: 'person', effort: 'number' });
      assert.equal((await propertyTypes(w, space, w.admin)).assignee, undefined, 'control: assignee has no declared type');
      await createTaskBoardInDialog(w, w.admin, space);
      assert.deepEqual(await propertyTypes(w, space, w.admin), { owners: 'person', effort: 'number', assignee: 'person' }, 'assignee is declared as a person; the other types are as they were');
    } },

    { id: 'TB05', name: 'TB05_non_admin_editor_board_is_created_and_the_declared_types_do_not_change', browser: true, run: async () => {
      const space = await w.space('Delivery');
      await w.declare(space, { owners: 'person', effort: 'number' });
      const ana = await w.member(space, 'ana', 'editor');
      const before = await propertyTypes(w, space, w.admin);
      const { id } = await createTaskBoardInDialog(w, ana, space);
      assert.ok((await pagesIn(w, space, 'Tasks')).some((p) => p.id === id), 'the editor got the board');
      assert.deepEqual(await propertyTypes(w, space, w.admin), before, 'the types are untouched');
      assert.equal((await propertyTypes(w, space, w.admin)).assignee, undefined, 'assignee is still undeclared');
    } },

    { id: 'TB05', name: 'TB05_space_admin_board_keeps_an_already_declared_assignee_type', browser: true, run: async () => {
      const space = await w.space('Delivery');
      await w.declare(space, { assignee: 'text', owners: 'person' });
      const before = await propertyTypes(w, space, w.admin);
      assert.equal(before.assignee, 'text', 'control: assignee is declared as text');
      const { id } = await createTaskBoardInDialog(w, w.admin, space);
      assert.ok((await pagesIn(w, space, 'Tasks')).some((p) => p.id === id));
      assert.deepEqual(await propertyTypes(w, space, w.admin), before, 'the declared assignee type and the other types are unchanged');
    } },
  ];
}
