// TB12 (F12) and TB18 (F18) of the task board spec: the starter view of a new Base, and the docs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { type World } from './client.ts';
import { type Case } from './evidence.ts';
import { as, boardYaml } from './fixtures.ts';
import { ROOT } from './stack.ts';
import { openSwitcher } from './tb-ui.ts';

const titlesOf = (answer: any) => (answer.rows as Array<{ title: string }>).map((r) => r.title).sort();

export function taskBoardMiscCases(w: World): Case[] {
  return [
    { id: 'TB12', name: 'TB12_new_base_made_by_the_server_in_a_folder_lists_only_md_pages_never_itself_or_another_base', browser: false, run: async () => {
      const space = await w.space('Delivery');

      for (const title of ['Alpha plan', 'Beta notes']) w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Projects', title, kind: 'doc' }, as(w.admin)), `seed ${title}`);
      await w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Projects', title: 'Sprint board', kind: 'base', base: boardYaml() }, as(w.admin)), 'seed another base');
      const made = w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Projects', title: 'Project index', kind: 'base' }, as(w.admin)), 'create a base without a source');
      const answer = w.ok(await w.query(String(made.id), as(w.admin)), 'query the new base');
      assert.equal(answer.error, undefined);
      assert.deepEqual(titlesOf(answer), ['Alpha plan', 'Beta notes'], 'it lists the two pages of the folder, not itself and not the other base');
      // At the space root it lists pages of the space, still no .base file.
      const root = w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, title: 'Everything', kind: 'base' }, as(w.admin)), 'create a root base');
      const rootTitles = titlesOf(w.ok(await w.query(String(root.id), as(w.admin)), 'query the root base'));
      assert.ok(rootTitles.includes('Alpha plan') && rootTitles.includes('Beta notes'), 'the root base lists the pages');
      assert.ok(!rootTitles.includes('Everything') && !rootTitles.includes('Project index') && !rootTitles.includes('Sprint board'), `the root base lists no .base file: ${rootTitles.join(', ')}`);
    } },

    { id: 'TB12', name: 'TB12_new_base_dialog_creates_a_base_that_lists_the_pages_and_no_base_file', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');

      for (const title of ['Alpha plan', 'Beta notes']) w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, title, kind: 'doc' }, as(w.admin)), `seed ${title}`);
      await w.makeBase(space, 'Sprint board', boardYaml());
      const page = await ui.page(w.admin);
      await page.goto(new URL(`/s/${encodeURIComponent(space.slug)}`, w.base).href);
      await openSwitcher(page);
      await page.keyboard.type('New base');
      await page.getByText('New base', { exact: true }).first().click();
      const dialog = page.getByRole('dialog', { name: 'New base' });
      await dialog.waitFor();
      await dialog.getByRole('button', { name: 'Create base' }).click();
      await page.waitForURL(/\/p\/[^/?#]+$/, { timeout: 30_000 });
      const id = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);
      const titles = titlesOf(w.ok(await w.query(id, as(w.admin)), 'query the new base'));
      assert.ok(titles.includes('Alpha plan') && titles.includes('Beta notes'), `the starter view lists the pages: ${titles.join(', ')}`);
      assert.ok(!titles.includes('New base') && !titles.includes('Sprint board'), `the starter view lists no .base file: ${titles.join(', ')}`);
      await ui.shot(page, 'tb12-new-base');
    } },

    { id: 'TB18', name: 'TB18_adr_0018_amendment_says_tasks_use_state_not_the_publish_key_status_and_names_the_task_board_and_add_task', browser: false, run: async () => {
      const adr = fs.readFileSync(path.join(ROOT, 'docs/adr/0018-tasks-as-pages.md'), 'utf8');
      const amendments = adr.split(/^## /m).filter((s) => /^Amendment \d+/.test(s));
      const mine = amendments.find((s) => /task board/i.test(s) && /add task/i.test(s));
      assert.ok(mine, 'an amendment of ADR 0018 names the task board and Add task');
      assert.match(mine, /`state`/, 'it says tasks use `state`');
      assert.match(mine, /`status`/, 'it names `status`');
      assert.match(mine, /publish/i, 'it says why: `status` is the publish key');
      assert.match(mine, /^Amendment \d+, 20\d\d-\d\d-\d\d/, 'it carries a number and a date');
    } },

    { id: 'TB18', name: 'TB18_help_shows_a_task_boards_entry_with_the_steps_new_page_task_board_add_task_and_drag_a_card', browser: true, run: async () => {
      const ui = w.ui!;
      const space = await w.space('Delivery');
      const page = await ui.page(w.admin);
      await page.goto(new URL(`/s/${encodeURIComponent(space.slug)}`, w.base).href);
      await openSwitcher(page);
      await page.keyboard.type('Tips');
      await page.getByText('Tips', { exact: true }).first().click();
      const help = page.getByRole('dialog').filter({ hasText: 'Task boards' });
      await help.waitFor({ timeout: 15_000 }).catch(() => assert.fail('the help has no "Task boards" entry'));
      const text = (await help.textContent()) ?? '';

      for (const needle of ['New page', 'Task board', 'Add task', 'drag']) assert.ok(text.toLowerCase().includes(needle.toLowerCase()), `the Task boards entry mentions "${needle}"`);
      await ui.shot(page, 'tb18-help');
    } },
  ];
}
