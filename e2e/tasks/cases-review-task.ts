// Findings of the cross-family review (R2, R3, R5): /task links, /task initialisation, per-key assignment.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, bodyOf, pagesIn, setBody, workspace } from './fixtures.ts';
import { openHost, slashTask } from './slash.ts';

export function reviewTaskCases(w: World): Case[] {
  const create = async (space: { slug: string }, parentPath: string, title: string, body: string) => {
    const id = String(w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath, title, kind: 'doc' }, { cookie: w.admin.cookie }), `create ${parentPath}/${title}`).id);
    await setBody(w, id, body, w.admin.cookie);

    return id;
  };

  const trigger = async (condition: string) => {
    await w.pool.query('DROP TRIGGER IF EXISTS tasks_gate_fail ON page_content');
    await w.pool.query('DROP FUNCTION IF EXISTS tasks_gate_fail()');
    await w.pool.query(`CREATE FUNCTION tasks_gate_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF ${condition} THEN RAISE EXCEPTION 'tasks gate: injected failure'; END IF; RETURN NEW; END $$`);
    await w.pool.query('CREATE TRIGGER tasks_gate_fail BEFORE INSERT OR UPDATE ON page_content FOR EACH ROW EXECUTE FUNCTION tasks_gate_fail()');
  };

  const dropTrigger = async () => {
    await w.pool.query('DROP TRIGGER IF EXISTS tasks_gate_fail ON page_content');
    await w.pool.query('DROP FUNCTION IF EXISTS tasks_gate_fail()');
  };

  return [
    { id: 'T22', name: 'T22_link_from_a_page_in_a_folder_opens_the_new_tasks_page_not_a_same_named_page_in_a_tasks_folder_beside_it', browser: true, run: async () => {
      const space = await workspace(w);
      const host = await create(space, 'Projects', `Planning meeting ${marker('h')}`, 'Agenda.\n');
      const lookalike = await create(space, 'Projects/Tasks', 'Ship the beta', 'An older page of the Projects team.\n');
      const before = await pagesIn(w, space, 'Tasks');
      const page = await openHost(w, w.admin, space, host);
      await slashTask(page);
      await page.keyboard.type('Ship the beta');
      await page.keyboard.press('Enter');
      await until(async () => (await pagesIn(w, space, 'Tasks')).length === before.length + 1, 20_000, 'the task page is created in Tasks/');
      const [created] = (await pagesIn(w, space, 'Tasks')).filter((p) => !before.some((b) => b.id === p.id));
      await until(async () => (await w.stored(host)).includes('|Ship the beta]]'), 45_000, 'the host stores the link');
      // The editor's own save does not rebuild the link index (T22 above). Save the same text through REST so the index knows the link.
      await w.ui!.reset();
      await setBody(w, host, bodyOf(await w.stored(host)), w.admin.cookie);
      const linksTo = async (id: string) => (await w.http(`/api/pages/${id}/backlinks`, 'GET', undefined, as(w.admin))).text.includes(host);
      assert.equal(await linksTo(created.id), true, `the inserted link resolves to the new page ${created.path}; it must not resolve to ${lookalike} (Projects/Tasks/...) first (stored link: ${(await w.stored(host)).match(/\[\[[^\]]*\]\]/)?.[0]})`);
      assert.equal(await linksTo(lookalike), false, 'the page in Projects/Tasks/ gets no link from the host');
    } },

    { id: 'T19', name: 'T19_failed_state_write_leaves_no_ordinary_page_in_tasks_and_inserts_no_link', browser: true, run: async () => {
      const space = await workspace(w);
      const host = await create(space, '', `Planning meeting ${marker('h')}`, 'Agenda.\n');
      const page = await openHost(w, w.admin, space, host);
      await slashTask(page);
      await trigger("NEW.body LIKE '%state: Todo%'");

      try {
        await page.keyboard.type('Ship the beta');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(6000);
      } finally {
        await dropTrigger();
      }

      const pages = await pagesIn(w, space, 'Tasks');
      const problems: string[] = [];

      for (const p of pages) if ((await w.frontMatter(p.id)).state !== 'Todo') problems.push(`${p.path} exists without state: Todo after the state write failed`);
      await w.ui!.reset();

      if ((await w.stored(host)).includes('[[Tasks/')) problems.push('a link to the task page was inserted although its state write failed');
      assert.deepEqual(problems, [], 'the failed state write left a half-made task');
    } },

    { id: 'T19', name: 'T19_property_another_user_writes_between_page_creation_and_the_state_write_survives', browser: true, run: async () => {
      const space = await workspace(w);
      const host = await create(space, '', `Planning meeting ${marker('h')}`, 'Agenda.\n');
      const page = await openHost(w, w.admin, space, host);
      let raced: string | undefined;
      await page.route(/\/api\/pages\/[^/]+\/properties$/, async (route) => {
        if (route.request().method() === 'PUT' && !raced) {
          raced = /\/api\/pages\/([^/]+)\/properties$/.exec(route.request().url())![1];
          w.ok(await w.http(`/api/pages/${raced}/properties`, 'PUT', { properties: { priority: 3 } }, as(w.admin)), 'another user writes priority');
        }

        await route.continue();
      });
      await slashTask(page);
      await page.keyboard.type('Ship the beta');
      await page.keyboard.press('Enter');
      await until(async () => (await pagesIn(w, space, 'Tasks')).length === 1, 20_000, 'the task page is created');
      const [created] = await pagesIn(w, space, 'Tasks');
      await until(async () => (await w.frontMatter(created.id)).state === 'Todo', 20_000, 'the page has state Todo');
      await page.waitForTimeout(1500);
      const fm = await w.frontMatter(created.id);
      assert.equal(fm.state, 'Todo');

      if (raced) assert.equal(fm.priority, 3, 'the property the other user wrote before the state write was erased by it');
    } },

    { id: 'T13', name: 'T13_assigning_a_user_who_another_person_key_of_the_page_already_names_notifies_that_user', run: async () => {
      const space = await w.space('Reviews');
      await w.declare(space, { assignee: 'person', reviewer: 'person' });
      const ana = await w.member(space, 'ana', 'editor');
      const alice = await w.member(space, 'alice', 'editor');
      const page = await w.task(space, `Review the pricing page ${marker('t')}`, { state: 'Todo' });
      w.ok(await w.setProps(page, { state: 'Todo', reviewer: `@${alice.username}` }, as(alice)), 'alice names herself reviewer (her own save: no notice)');
      assert.deepEqual(await w.taskRows({ page }), [], 'precondition: no notice yet');
      w.ok(await w.setProps(page, { state: 'Todo', reviewer: `@${alice.username}`, assignee: `@${alice.username}` }, as(ana)), 'ana assigns alice');
      const rows = await w.taskRows({ user: alice.id, page });
      assert.equal(rows.length, 1, 'Alice is newly assigned in assignee and gets one notice, although reviewer already names her');
    } },
  ];
}
