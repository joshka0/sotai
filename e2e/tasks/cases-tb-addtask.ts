// TB09-TB11 (F9-F11 of the task board spec): the Add task button of a board column.
import assert from 'node:assert/strict';
import { type World, until } from './client.ts';
import { type Case } from './evidence.ts';
import { as, pagesIn, boardYaml, workspace } from './fixtures.ts';
import { userFrontMatter } from './tb-ui.ts';
import { addTask, addTaskButton, boardOver, column, inFolder, ONE_FOLDER, ONE_FOLDER_MD } from './tb-board.ts';

/** Waits for the board to draw and the lazy folder and rights queries to settle, then counts the Add task controls. */
async function addTaskControls(w: World, who: { cookie: string }, space: { slug: string }, base: string) {
  const ui = w.ui!;
  const page = await ui.page(who as any);
  await ui.board(page, space.slug, base);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);

  return { page, buttons: await addTaskButton(page).count(), anywhere: await page.getByText('Add task').count(), titled: await page.locator('[title="Add task"], [aria-label="Add task"]').count(), columns: await page.locator('[data-board-column]').count() };
}

export function addTaskCases(w: World): Case[] {
  const seed = async () => {
    const space = await workspace(w);
    await w.task(space, 'Draft changelog', { state: 'Todo' });
    await w.task(space, 'Review pricing page', { state: 'In progress' });
    await w.task(space, 'Unsorted idea');

    return space;
  };

  return [
    { id: 'TB09', name: 'TB09_add_task_shows_in_every_column_for_an_editor_on_a_one_folder_note_board_and_on_the_same_board_anded_with_ext_md', browser: true, run: async () => {
      const space = await seed();

      for (const [label, filters] of [['one folder', ONE_FOLDER], ['one folder and md', ONE_FOLDER_MD]] as const) {
        const base = await w.makeBase(space, `Board ${label}`, boardOver(filters, 'note.state'));
        const seen = await addTaskControls(w, w.admin, space, base);
        assert.ok(seen.columns >= 3, `${label}: the board draws its columns`);
        assert.equal(seen.buttons, seen.columns, `${label}: every column has an Add task button`);
        await w.ui!.shot(seen.page, `tb09-${label.replaceAll(' ', '-')}`);
      }
    } },

    { id: 'TB09', name: 'TB09_add_task_is_not_drawn_when_the_base_lists_two_folders_no_folder_or_groups_by_a_formula_or_a_file_field', browser: true, run: async () => {
      const space = await seed();

      for (const title of ['Login loop', 'Slow export']) w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Bugs', title, kind: 'doc' }, as(w.admin)), `seed ${title}`);
      const formula = ['formulas:', '  phase: \'if(note.state == "Done", "closed", "open")\''];

      const variants: Array<[string, string]> = [
        ['two folders in an or', boardOver(['  or:', inFolder('Tasks'), inFolder('Bugs')], 'note.state')],
        ['no filter', boardOver([], 'note.state')],
        ['groupBy a formula', boardOver(ONE_FOLDER, 'formula.phase', formula)],
        ['groupBy a file field', boardOver(ONE_FOLDER, 'file.ext')],
      ];

      // Control: the same fixture with a valid board shows the button, so a missing button is the rule and not a slow page.
      const control = await addTaskControls(w, w.admin, space, await w.makeBase(space, 'Control board', boardOver(ONE_FOLDER, 'note.state')));
      assert.ok(control.buttons > 0, 'control: the valid board has Add task buttons');

      for (const [label, source] of variants) {
        const seen = await addTaskControls(w, w.admin, space, await w.makeBase(space, `Board ${label}`, source));
        assert.ok(seen.columns > 0, `${label}: the board drew its columns`);
        assert.deepEqual([seen.buttons, seen.titled, seen.anywhere], [0, 0, 0], `${label}: no Add task button, disabled button or tooltip`);
      }
    } },

    { id: 'TB09', name: 'TB09_add_task_is_not_drawn_for_a_viewer_or_a_commenter_and_is_for_an_editor', browser: true, run: async () => {
      const space = await seed();
      const base = await w.makeBase(space, 'Delivery board', boardYaml());
      const viewer = await w.member(space, 'vic', 'viewer');
      const commenter = await w.member(space, 'cora', 'commenter');
      const editor = await w.member(space, 'ana', 'editor');
      const asEditor = await addTaskControls(w, editor, space, base);
      assert.ok(asEditor.buttons > 0, 'control: an editor gets Add task');

      for (const [label, who] of [['viewer', viewer], ['commenter', commenter]] as const) {
        const seen = await addTaskControls(w, who, space, base);
        assert.ok(seen.columns > 0, `${label}: the board draws`);
        assert.deepEqual([seen.buttons, seen.titled, seen.anywhere], [0, 0, 0], `${label}: no Add task button, disabled button or tooltip`);
      }
    } },

    { id: 'TB10', name: 'TB10_add_task_creates_a_doc_page_in_the_boards_folder_with_the_column_value_as_state_and_nothing_else', browser: true, run: async () => {
      const space = await seed();
      const base = await w.makeBase(space, 'Delivery board', boardOver(ONE_FOLDER_MD, 'note.state', []));
      const page = await w.ui!.page(w.admin);
      await w.ui!.board(page, space.slug, base);
      const before = await pagesIn(w, space, 'Tasks');
      await addTask(page, 'In progress', 'Migrate the billing webhooks');
      await until(async () => (await pagesIn(w, space, 'Tasks')).length === before.length + 1, 20_000, 'one page is created');
      const [made] = (await pagesIn(w, space, 'Tasks')).filter((p) => !before.some((b) => b.id === p.id));
      assert.ok(made.path.startsWith('Tasks/') && made.path.endsWith('.md'), `a doc page in the board's folder (${made.path})`);
      assert.equal(made.title, 'Migrate the billing webhooks');
      await until(async () => (await w.frontMatter(made.id)).state === 'In progress', 15_000, 'the page has the column value');
      assert.deepEqual(await userFrontMatter(w, made.id), { state: 'In progress' }, 'the column key is the only property');
    } },

    { id: 'TB10', name: 'TB10_add_task_in_a_board_over_a_nested_folder_creates_the_page_in_that_folder', browser: true, run: async () => {
      const space = await workspace(w);
      await w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Projects/Alpha', title: 'Kick-off notes', kind: 'doc' }, { cookie: w.admin.cookie }), 'seed');
      await w.setProps((await pagesIn(w, space, 'Projects/Alpha'))[0].id, { state: 'Todo' }, { cookie: w.admin.cookie });
      const source = boardOver(['  and:', inFolder('Projects/Alpha'), '    - \'file.ext == "md"\''], 'note.state');
      const base = await w.makeBase(space, 'Alpha board', source);
      const page = await w.ui!.page(w.admin);
      await w.ui!.board(page, space.slug, base);
      await addTask(page, 'Todo', 'Book the design review');
      await until(async () => (await pagesIn(w, space, 'Projects/Alpha')).some((p) => p.title === 'Book the design review'), 20_000, 'the page is created in Projects/Alpha');
      const made = (await pagesIn(w, space, 'Projects/Alpha')).find((p) => p.title === 'Book the design review')!;
      assert.ok(made.path.startsWith('Projects/Alpha/'), made.path);
      assert.equal((await w.frontMatter(made.id)).state, 'Todo');
      assert.equal((await pagesIn(w, space, 'Tasks')).length, 0, 'nothing was written to Tasks/');
    } },

    { id: 'TB10', name: 'TB10_add_task_keeps_the_type_of_a_number_and_a_boolean_column_and_writes_no_key_in_the_no_value_column', browser: true, run: async () => {
      const space = await workspace(w);
      await w.task(space, 'Estimate A', { effort: 3, blocked: true });
      await w.task(space, 'Estimate B', { effort: 5, blocked: false });
      await w.task(space, 'Estimate C');
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      const effort = await w.makeBase(space, 'By effort', boardOver(ONE_FOLDER_MD, 'note.effort'));
      await ui.board(page, space.slug, effort);
      await addTask(page, '5', 'Cost the migration');
      await addTask(page, 'No value', 'Triage the inbox');
      const blocked = await w.makeBase(space, 'By blocked', boardOver(ONE_FOLDER_MD, 'note.blocked'));
      await ui.board(page, space.slug, blocked);

      // A checkbox column has no text label: the columns run false, true, No value.
      const nth = async (index: number, title: string) => {
        await addTaskButton(page.locator('[data-board-column]').nth(index)).click();
        await page.getByLabel('Task title').fill(title);
        await page.getByLabel('Task title').press('Enter');
      };

      await nth(1, 'Unblock the vendor');
      await nth(0, 'Plan the rollout');
      const created = (title: string) => until(async () => (await pagesIn(w, space, 'Tasks')).some((p) => p.title === title), 20_000, `${title} is created`).then(async () => (await pagesIn(w, space, 'Tasks')).find((p) => p.title === title)!);
      const fm = async (title: string) => userFrontMatter(w, (await created(title)).id);
      assert.deepEqual(await fm('Cost the migration'), { effort: 5 }, 'a number column writes a number');
      assert.deepEqual(await fm('Unblock the vendor'), { blocked: true }, 'a boolean column writes true as a boolean');
      assert.deepEqual(await fm('Plan the rollout'), { blocked: false }, 'the false column writes false as a boolean');
      assert.deepEqual(await fm('Triage the inbox'), {}, 'the No value column writes no key');
    } },

    { id: 'TB11', name: 'TB11_new_card_appears_in_its_column_only_and_raises_its_count_without_a_page_reload', browser: true, run: async () => {
      const space = await seed();
      const base = await w.makeBase(space, 'Delivery board', boardOver(ONE_FOLDER_MD, 'note.state'));
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      await page.evaluate(() => { (window as any).__noReload = 'still the same document'; });
      const countOf = async (label: string) => Number(await column(page, label).locator('header span').last().textContent());
      const before = await countOf('Todo');
      await addTask(page, 'Todo', 'Publish the status page');
      await column(page, 'Todo').getByText('Publish the status page').waitFor({ timeout: 20_000 }).catch(() => assert.fail('the new card does not appear in the Todo column without a reload'));
      assert.equal(await page.evaluate(() => (window as any).__noReload), 'still the same document', 'the page was not reloaded');
      await until(async () => (await countOf('Todo')) === before + 1, 10_000, 'the column count rises by one');
      assert.equal(await column(page, 'In progress').getByText('Publish the status page').count(), 0, 'the card is in no other column');
      await ui.shot(page, 'tb11-after');
    } },
  ];
}
