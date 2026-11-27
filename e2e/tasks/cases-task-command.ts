// T19-T22: the /task command of the editor.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, pagesIn, setBody, workspace } from './fixtures.ts';
import { openHost, slashTask } from './slash.ts';

export function taskCommandCases(w: World): Case[] {
  const open = (who: { cookie: string }, space: { slug: string }, host: string) => openHost(w, who, space, host);
  const hostHolds = async (host: string, needle: string) => (await w.stored(host)).includes(needle);
  const waitLink = (host: string, needle: string) => until(() => hostHolds(host, needle), 45_000, `the host page stores ${needle}`);

  return [
    { id: 'T19', name: 'T19_slash_task_creates_a_todo_page_in_tasks_titled_with_the_typed_text_and_links_it', browser: true, run: async () => {
      const space = await workspace(w);
      const host = await w.page(w.admin.cookie, space.id, `Planning meeting ${marker('h')}`, 'Agenda for the Monday planning meeting.\n');
      const before = await pagesIn(w, space, 'Tasks');
      const page = await open(w.admin, space, host);
      const title = await slashTask(page);
      assert.equal(await title.inputValue(), '', 'no selection: the dialog starts empty');
      const box = await page.locator('.sotai-modal__panel').boundingBox();
      assert.ok(box && box.height < 300, `the dialog of one field is sized to its content, not ${box?.height} px tall`);
      await w.ui!.shot(page, 't19-dialog');
      await page.keyboard.type('Ship the beta to design partners');
      await page.keyboard.press('Enter');
      await until(async () => (await pagesIn(w, space, 'Tasks')).length === before.length + 1, 20_000, 'one page is created in Tasks');
      const [created] = (await pagesIn(w, space, 'Tasks')).filter((p) => !before.some((b) => b.id === p.id));
      assert.ok(created.path.startsWith('Tasks/'), `the page is in Tasks/ (${created.path})`);
      assert.equal(created.title, 'Ship the beta to design partners', 'the page title is the typed text');
      await until(async () => (await w.frontMatter(created.id)).state === 'Todo', 15_000, 'the page has state Todo');
      const fm = await w.frontMatter(created.id);
      assert.equal(fm.state, 'Todo');
      assert.equal(fm.assignee, undefined, 'no assignee is invented');
      await waitLink(host, '|Ship the beta to design partners]]');
      const text = await w.stored(host);
      assert.ok(text.includes(`[[${created.path.replace(/\.md$/, '')}|Ship the beta to design partners]]`), 'the host holds a wikilink to the created page path');
      assert.ok(!text.includes('/task'), 'the typed trigger is gone from the text');
      assert.deepEqual(await w.taskRows({ page: created.id }), [], 'creating the task notified nobody');
      await w.ui!.shot(page, 't19-after');
    } },

    { id: 'T19', name: 'T19_slash_task_with_selected_text_uses_it_as_the_title_and_replaces_it_with_the_link', browser: true, run: async () => {
      const space = await workspace(w);
      const host = await w.page(w.admin.cookie, space.id, `Planning meeting ${marker('h')}`, 'Agenda for the Monday planning meeting.\n');
      const before = await pagesIn(w, space, 'Tasks');
      const page = await open(w.admin, space, host);
      await page.keyboard.type('Rotate the signing keys');
      await page.keyboard.press('Shift+Home');
      await page.locator('.cm-sotai-toolbar button[aria-label="More commands"]').click();
      await page.getByText('Task page', { exact: true }).first().click();
      const title = page.getByLabel('Task title');
      await title.waitFor({ timeout: 15_000 });
      assert.equal(await title.inputValue(), 'Rotate the signing keys', 'the selected text is filled in');
      await page.keyboard.press('Enter');
      await until(async () => (await pagesIn(w, space, 'Tasks')).length === before.length + 1, 20_000, 'one page is created');
      const [created] = (await pagesIn(w, space, 'Tasks')).filter((p) => !before.some((b) => b.id === p.id));
      assert.equal(created.title, 'Rotate the signing keys');
      assert.ok(created.path.startsWith('Tasks/'));
      await until(async () => (await w.frontMatter(created.id)).state === 'Todo', 15_000, 'state Todo');
      await waitLink(host, '|Rotate the signing keys]]');
      assert.ok(!/^Rotate the signing keys$/m.test(await w.stored(host)), 'the selected text was replaced by the link, not kept beside it');
    } },

    { id: 'T19', name: 'T19_cancelled_or_empty_dialog_creates_no_page_and_inserts_no_link', browser: true, run: async () => {
      const space = await workspace(w);
      const host = await w.page(w.admin.cookie, space.id, `Planning meeting ${marker('h')}`, 'Agenda for the Monday planning meeting.\n');
      const before = await pagesIn(w, space, 'Tasks');
      const page = await open(w.admin, space, host);
      await slashTask(page);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(1500);
      assert.ok(await page.getByLabel('Task title').isVisible(), 'an empty title keeps the dialog open');
      await page.keyboard.type('Draft the changelog');
      await page.keyboard.press('Escape');
      await page.getByLabel('Task title').waitFor({ state: 'detached', timeout: 10_000 });
      await page.waitForTimeout(2500);
      assert.deepEqual((await pagesIn(w, space, 'Tasks')).map((p) => p.id), before.map((p) => p.id), 'no page is created');
      assert.ok(!(await hostHolds(host, 'Draft the changelog')) && !(await hostHolds(host, '[[Tasks/')), 'no link is inserted');
    } },

    { id: 'T20', name: 'T20_slash_task_with_an_existing_title_creates_a_second_page_and_leaves_the_first_untouched', browser: true, run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');
      const first = await w.task(space, 'Ship the beta', { state: 'Done', assignee: [`@${ana.username}`], team: 'platform' });
      await setBody(w, first, `Launch notes. ${marker('body')}\n`, w.admin.cookie);
      const firstStored = await w.stored(first);
      const host = await w.page(w.admin.cookie, space.id, `Planning meeting ${marker('h')}`, 'Agenda.\n');
      const page = await open(w.admin, space, host);

      for (const [i, typed] of ['Ship the beta', 'Ship the Beta'].entries()) {
        await slashTask(page);
        await page.keyboard.type(typed);
        await page.keyboard.press('Enter');
        await until(async () => (await pagesIn(w, space, 'Tasks')).length === 2 + i, 20_000, `the page for "${typed}" is created`);
        await page.waitForTimeout(1500);
        await page.keyboard.press('End');
        await page.keyboard.press('Enter');
      }

      await until(async () => (await pagesIn(w, space, 'Tasks')).length === 3, 30_000, 'two new pages beside the first');
      assert.equal(await w.stored(first), firstStored, 'the first page is byte for byte as before');
      const pages = await pagesIn(w, space, 'Tasks');
      assert.equal(new Set(pages.map((p) => p.path)).size, 3, 'three different files');
      const fresh = pages.filter((p) => p.id !== first);

      for (const created of fresh) {
        await until(async () => (await w.frontMatter(created.id)).state === 'Todo', 15_000, `state Todo on ${created.path}`);
        assert.equal((await w.frontMatter(created.id)).assignee, undefined, 'the new page does not inherit the old assignee');
      }

      await waitLink(host, fresh[1].path.replace(/\.md$/, ''));
      const text = await w.stored(host);

      for (const created of fresh) assert.ok(text.includes(`[[${created.path.replace(/\.md$/, '')}|`), `the host links ${created.path}`);
      assert.ok(!text.includes(`[[${pages.find((p) => p.id === first)!.path.replace(/\.md$/, '')}|`), 'no link points at the first page');
      await w.ui!.shot(page, 't20-duplicates');
    } },

    { id: 'T21', name: 'T21_user_without_the_right_to_create_pages_in_the_space_cannot_create_a_task_page_and_the_editor_offers_no_task_command', browser: true, run: async () => {
      const space = await workspace(w);
      const vic = await w.member(space, 'vic', 'viewer');
      const cora = await w.member(space, 'cora', 'commenter');
      const gina = await w.member(space, 'gina', 'viewer'); // may edit one page, not create pages
      const olga = await w.person('olga'); // in no space
      const host = await w.page(w.admin.cookie, space.id, `Team notes ${marker('h')}`, 'Notes that Gina may edit.\n');
      await w.grant(host, gina, 'editor');
      const before = await pagesIn(w, space, 'Tasks');

      for (const [label, who] of [['viewer', vic], ['commenter', cora], ['page editor without a space role to create', gina], ['non-member', olga]] as const) {
        const res = await w.http('/api/pages', 'POST', { space: space.slug, parentPath: 'Tasks', title: `By a ${label}`, kind: 'doc' }, as(who));
        assert.ok(res.status === 403 || res.status === 404, `${label}: the create-page API refuses (got ${res.status} ${res.text.slice(0, 120)})`);
      }

      assert.deepEqual((await pagesIn(w, space, 'Tasks')).map((p) => p.id), before.map((p) => p.id), 'no page was created by any of them');
          const page = await w.ui!.page(vic);
      await page.goto(w.ui!.pageUrl(space.slug, host));
      await page.getByText('Read-only', { exact: true }).waitFor({ timeout: 15_000 }).catch(() => assert.fail('a viewer sees the page as read-only'));
      assert.equal(await page.getByText('Live edit', { exact: true }).count(), 0, 'a viewer has no Live edit mode');
      assert.equal(await page.locator('.cm-content[contenteditable="true"]').count(), 0, 'a viewer has no editable text, so no way to type /task');
      await page.keyboard.type('/task');
      await page.waitForTimeout(1500);
      assert.equal(await page.getByLabel('Task title').count(), 0, 'no title dialog opens for a viewer');
      assert.deepEqual((await pagesIn(w, space, 'Tasks')).map((p) => p.id), before.map((p) => p.id), 'still no page');
      assert.ok(!(await hostHolds(host, '/task')), 'nothing was typed into the page');
      await w.ui!.shot(page, 't21-viewer');
    } },

    { id: 'T22', name: 'T22_inserted_wikilink_opens_the_created_page_and_not_a_same_titled_page_elsewhere', browser: true, run: async () => {
      const { space, host, decoy, created } = await linked();
      const reader = await w.ui!.page(w.admin);
      const target = new RegExp(`/p/${created.id}$`);
      // The link may need a moment before the server resolves it: try for 30 s, opening the page afresh each time.
      const deadline = Date.now() + 30_000;

      for (;;) {
        await reader.goto(w.ui!.pageUrl(space.slug, host));
        await reader.getByText('Prepare the launch checklist', { exact: true }).first().click();

        if (await reader.waitForURL(target, { timeout: 4000 }).then(() => true, () => false)) break;

        if (Date.now() > deadline) {
          const indexed = (await w.pool.query('SELECT count(*)::int AS n FROM page_links WHERE source_page_id = $1', [host])).rows[0].n;
          assert.fail(`the link did not open the created page (at ${reader.url()}; created page ${created.id}, host ${host}, same-titled page elsewhere ${decoy}); links of the host in the link index: ${indexed}; stored link: ${(await w.stored(host)).match(/\[\[[^\]]*\]\]/)?.[0]}`);
        }
      }

      await w.ui!.shot(reader, 't22-opened');
    } },

  ];

  /** A host page in which /task created "Prepare the launch checklist", with a same-titled decoy page in the space root. */
  async function linked() {
    const space = await workspace(w);
    const decoy = await w.page(w.admin.cookie, space.id, 'Prepare the launch checklist', 'A page with the same title in the space root.\n');
    const host = await w.page(w.admin.cookie, space.id, `Planning meeting ${marker('h')}`, 'Agenda.\n');
    const before = await pagesIn(w, space, 'Tasks');
    const page = await open(w.admin, space, host);
    await slashTask(page);
    await page.keyboard.type('Prepare the launch checklist');
    await page.keyboard.press('Enter');
    await until(async () => (await pagesIn(w, space, 'Tasks')).length === before.length + 1, 20_000, 'the task page is created');
    const [created] = (await pagesIn(w, space, 'Tasks')).filter((p) => !before.some((b) => b.id === p.id));
    await waitLink(host, '|Prepare the launch checklist]]');

    return { space, host, decoy, created };
  }
}
