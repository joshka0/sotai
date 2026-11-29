// T13-T17: assignment notifications.
import assert from 'node:assert/strict';
import { type World, type Person, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, boardYaml, quiet, setBody, workspace } from './fixtures.ts';

const tableYaml = ['filters:', '  and:', '    - \'file.inFolder("Tasks")\'', 'views:', '  - type: table', '    name: Table', '    order: [file.name, note.assignee]', ''].join('\n');

export function assignmentCases(w: World): Case[] {
  /** A space with an editor (the saver) and a viewer (the new assignee). */
  const team = async () => {
    const space = await workspace(w);
    const ana = await w.member(space, 'ana', 'editor');
    const rowan = await w.member(space, 'rowan', 'viewer');

    return { space, ana, rowan };
  };

  const expectOneNotice = async (page: string, title: string, assignee: Person, saver: Person, label: string) => {
    const rows = await w.taskRows({ user: assignee.id, page });
    assert.equal(rows.length, 1, `${label}: exactly one task_assigned row for the new assignee`);
    assert.equal(rows[0].assigned_by, saver.id, `${label}: the row names the saver`);
    assert.equal(rows[0].read_at, null, `${label}: unread`);
    const feed = await w.taskFeed(assignee, page);
    assert.equal(feed.length, 1, `${label}: the feed lists it once`);
    assert.equal(feed[0].task.pageTitle, title, `${label}: the notice carries the page title`);
    assert.equal(feed[0].task.assignedBy?.id, saver.id, `${label}: the notice names the saver`);
    assert.equal(feed[0].task.assignedBy?.name, saver.name);
    assert.equal((await w.notifications(assignee)).unread, 1, `${label}: the unread count is one`);
  };

  const noRowsAt = (page: string) => w.taskRows({ page });

  return [
    { id: 'T13', name: 'T13_properties_api_save_that_adds_a_person_notifies_that_user', run: async () => {
      const { space, ana, rowan } = await team();
      const title = `Fix login redirect ${marker('t')}`;
      const page = await w.task(space, title, { state: 'Todo' });
      assert.deepEqual(await noRowsAt(page), [], 'control: creating the task and its state notified nobody');
      w.ok(await w.setProps(page, { state: 'Todo', assignee: [`@${rowan.username}`] }, as(ana)), 'ana assigns rowan');
      await expectOneNotice(page, title, rowan, ana, 'properties API');
    } },

    { id: 'T13', name: 'T13_properties_panel_save_that_adds_a_person_notifies_that_user', browser: true, run: async () => {
      const { space, ana, rowan } = await team();
      const title = `Rotate signing keys ${marker('t')}`;
      const page = await w.task(space, title, { state: 'Todo', assignee: [] });
      const ui = w.ui!;
      const browser = await ui.page(ana);
      await ui.editPage(browser, space.slug, page);
      const input = browser.getByPlaceholder('Add a person…');
      await input.waitFor({ timeout: 15_000 }).catch(() => assert.fail('the panel offers the person editor for the assignee key'));
      await input.fill(`@${rowan.username}`);
      await input.press('Enter');
      await until(async () => ((await w.frontMatter(page)).assignee ?? []).length === 1, 15_000, 'the panel save reaches the file');
      await until(async () => (await w.taskRows({ page })).length > 0, 10_000, 'the notice is written with the save');
      await expectOneNotice(page, title, rowan, ana, 'properties panel');
      await ui.shot(browser, 't13-panel');
    } },

    { id: 'T13', name: 'T13_mcp_set_page_properties_that_adds_a_person_notifies_that_user', run: async () => {
      const { space, ana, rowan } = await team();
      const token = await w.pat(ana, ['read', 'write']);
      const merged = `Write the onboarding guide ${marker('t')}`;
      const page = await w.task(space, merged, { state: 'Todo' });
      const call = await w.mcp(token, 'sotai_set_page_properties', { id: page, properties: { assignee: [`@${rowan.username}`] }, merge: true });
      assert.equal(call.isError, false, `MCP merge call: ${call.text.slice(0, 200)}`);
      await expectOneNotice(page, merged, rowan, ana, 'MCP merge');
      const whole = `Review the pricing page ${marker('t')}`;
      const other = await w.task(space, whole, { state: 'Todo' });
      const second = await w.mcp(token, 'sotai_set_page_properties', { id: other, properties: { state: 'Todo', assignee: `@${rowan.username}` } });
      assert.equal(second.isError, false, `MCP whole-map call: ${second.text.slice(0, 200)}`);
      assert.equal((await w.taskRows({ user: rowan.id, page: other })).length, 1, 'MCP whole map: one row');
    } },

    { id: 'T13', name: 'T13_base_cell_edit_that_adds_a_person_notifies_that_user', browser: true, run: async () => {
      const { space, ana, rowan } = await team();
      const title = `Draft the changelog ${marker('t')}`;
      const page = await w.task(space, title, { state: 'Todo' });
      const table = await w.makeBase(space, `People ${marker('b')}`, tableYaml);
      const ui = w.ui!;
      const browser = await ui.page(ana);
      await browser.goto(ui.pageUrl(space.slug, table));
      await browser.getByRole('button', { name: 'Edit', exact: true }).click();
      await browser.getByRole('row', { name: new RegExp(title) }).getByRole('cell').nth(1).click();
      await browser.keyboard.type(`@${rowan.username}`);
      await browser.keyboard.press('Enter');
      await until(async () => ((await w.frontMatter(page)).assignee ?? []).length === 1, 15_000, 'the cell save reaches the file');
      await expectOneNotice(page, title, rowan, ana, 'base cell');
      await ui.shot(browser, 't13-cell');
    } },

    { id: 'T13', name: 'T13_key_the_space_does_not_declare_as_person_notifies_nobody', run: async () => {
      const space = await w.space('Undeclared');
      await w.declare(space, { assignee: 'person', status_note: 'text' });
      const ana = await w.member(space, 'ana', 'editor');
      const rowan = await w.member(space, 'rowan', 'viewer');
      const page = await w.task(space, `Fix login redirect ${marker('t')}`, {});
      // A key typed text, a key with no type, and a value that looks like a username in plain text.
      w.ok(await w.setProps(page, { status_note: `@${rowan.username}`, reviewer: [`@${rowan.username}`], owner: `@${rowan.username}`, notes: `Ask @${rowan.username} to look` }, as(ana)), 'save');
      await quiet();
      assert.deepEqual(await noRowsAt(page), [], 'no key is declared person but assignee, so nobody is notified');
      // A space with no declarations at all: not even the key named assignee counts.
      const bare = await w.space('Bare');
      const bareAna = await w.member(bare, 'bana', 'editor');
      const bareRowan = await w.member(bare, 'brow', 'viewer');
      const barePage = await w.task(bare, `Fix login redirect ${marker('t')}`, {});
      w.ok(await w.setProps(barePage, { assignee: [`@${bareRowan.username}`] }, as(bareAna)), 'save in the space without declarations');
      await quiet();
      assert.deepEqual(await noRowsAt(barePage), [], 'without a person declaration the key name alone does not notify');
      // Control: the declared key does.
      w.ok(await w.setProps(page, { assignee: [`@${rowan.username}`] }, as(ana)), 'declared key');
      assert.equal((await noRowsAt(page)).length, 1, 'control: the declared person key notifies');
    } },

    { id: 'T14', name: 'T14_saves_that_keep_an_existing_assignee_send_no_second_notice', run: async () => {
      const { space, ana, rowan } = await team();
      const bashir = await w.member(space, 'bashir', 'viewer');
      const title = `Ship the beta ${marker('t')}`;
      const page = await w.task(space, title, { state: 'Todo' });
      const both = [`@${rowan.username}`, `@${bashir.username}`];
      w.ok(await w.setProps(page, { state: 'Todo', assignee: both }, as(ana)), 'assign two');
      const baseline = await noRowsAt(page);
      assert.equal(baseline.length, 2, 'precondition: one notice each');
      const token = await w.pat(ana, ['read', 'write']);

      const unchanged = async (label: string) => {
        await quiet(600);
        assert.deepEqual((await noRowsAt(page)).map((r) => r.id).sort(), baseline.map((r) => r.id).sort(), `${label}: no new row`);
      };

      w.ok(await w.setProps(page, { state: 'Doing', assignee: both }, as(ana)), 'move on');
      await unchanged('another key changes');
      w.ok(await w.setProps(page, { state: 'Doing', assignee: both }, as(w.admin)), 'same map again, by another saver');
      await unchanged('the same map is saved again');
      w.ok(await w.setProps(page, { state: 'Doing', assignee: [...both].reverse() }, as(ana)), 'reorder');
      await unchanged('the same people in another order');
      w.ok(await w.setProps(page, { state: 'Doing', assignee: both, priority: 2 }, as(ana)), 'add a key');
      await unchanged('a new key is added');
      await setBody(w, page, `Users land on the wrong tab after login. ${marker('body')}\n`, ana.cookie);
      await unchanged('the page body is edited');
      const merge = await w.mcp(token, 'sotai_set_page_properties', { id: page, properties: { priority: 3 }, merge: true });
      assert.equal(merge.isError, false, merge.text.slice(0, 200));
      await unchanged('MCP changes another key');
      // Control: a new name does notify, and only once.
      const mia = await w.member(space, 'mia', 'viewer');
      w.ok(await w.setProps(page, { state: 'Doing', assignee: [...both, `@${mia.username}`] }, as(ana)), 'add a third');
      assert.equal((await noRowsAt(page)).length, 3, 'control: the new assignee gets a notice, the other two get none');
      assert.equal((await w.taskRows({ page, user: mia.id })).length, 1);
    } },

    { id: 'T14', name: 'T14_assigning_again_after_removal_is_a_new_assignment_and_notifies_again', run: async () => {
      const { space, ana, rowan } = await team();
      const page = await w.task(space, `Fix login redirect ${marker('t')}`, { state: 'Todo' });
      w.ok(await w.setProps(page, { state: 'Todo', assignee: [`@${rowan.username}`] }, as(ana)), 'assign');
      w.ok(await w.setProps(page, { state: 'Todo', assignee: [] }, as(ana)), 'unassign');
      assert.equal((await w.taskRows({ page, user: rowan.id })).length, 1, 'removing an assignee sends nothing');
      w.ok(await w.setProps(page, { state: 'Todo', assignee: [`@${rowan.username}`] }, as(ana)), 'assign again');
      assert.equal((await w.taskRows({ page, user: rowan.id })).length, 2, 'the second assignment is a new notice');
    } },

    { id: 'T14', name: 'T14_dragging_the_card_of_an_assigned_task_sends_no_notice', browser: true, run: async () => {
      const { space, ana, rowan } = await team();
      const page = await w.task(space, `Fix login redirect ${marker('t')}`, { state: 'Todo', assignee: [`@${rowan.username}`] });
      const base = await w.makeBase(space, `Board ${marker('b')}`, boardYaml({ columns: '[Todo, Doing, Done]' }));
      assert.equal((await w.taskRows({ page })).length, 1, 'precondition: rowan was notified of the assignment');
      const ui = w.ui!;
      const browser = await ui.page(ana);
      await ui.board(browser, space.slug, base);
      await ui.drag(browser, page, 'Doing');
      await until(async () => (await w.frontMatter(page)).state === 'Doing', 15_000, 'the card moved');
      await quiet();
      assert.equal((await w.taskRows({ page })).length, 1, 'the move sent no second notice');
      assert.equal((await w.taskFeed(rowan, page)).length, 1);
    } },

    { id: 'T15', name: 'T15_the_user_who_saves_is_not_notified_of_assigning_themselves_through_api_mcp_or_panel', browser: true, run: async () => {
      const { space, ana, rowan } = await team();
      const token = await w.pat(ana, ['read', 'write']);
      const viaApi = await w.task(space, `Review pricing page ${marker('t')}`, {});
      w.ok(await w.setProps(viaApi, { assignee: [`@${ana.username}`, `@${rowan.username}`] }, as(ana)), 'ana assigns herself and rowan');
      assert.deepEqual((await noRowsAt(viaApi)).map((r) => r.user_id), [rowan.id], 'only Rowan is notified; Ana is not notified of her own save');
      const viaMcp = await w.task(space, `Plan the offsite ${marker('t')}`, {});
      const call = await w.mcp(token, 'sotai_set_page_properties', { id: viaMcp, properties: { assignee: [`@${ana.username}`] }, merge: true });
      assert.equal(call.isError, false, call.text.slice(0, 200));
      const viaPanel = await w.task(space, `Collect interview notes ${marker('t')}`, { assignee: [] });
      const ui = w.ui!;
      const browser = await ui.page(ana);
      await ui.editPage(browser, space.slug, viaPanel);
      const input = browser.getByPlaceholder('Add a person…');
      await input.fill(ana.username);
      await input.press('Enter');
      await until(async () => ((await w.frontMatter(viaPanel)).assignee ?? []).length === 1, 15_000, 'the panel save reaches the file');
      await quiet();
      assert.deepEqual(await noRowsAt(viaMcp), [], 'MCP: no notice to the token owner');
      assert.deepEqual(await noRowsAt(viaPanel), [], 'panel: no notice to the user who typed their own name');
      assert.deepEqual(await w.taskFeed(ana), [], "Ana's feed holds no assignment");
      assert.equal((await w.notifications(ana)).unread, 0);
    } },

    { id: 'T16', name: 'T16_user_who_cannot_read_the_page_gets_no_notice_and_the_save_still_succeeds', run: async () => {
      const { space, ana } = await team();
      const outsider = await w.person('olga'); // in no space
      const mateo = await w.member(space, 'mateo', 'viewer'); // space member, page restricted
      const title = `Salary review for the platform team ${marker('t')}`;
      const page = await w.task(space, title, { state: 'Todo' });
      await w.restrict(page);
      await w.grant(page, ana, 'editor');
      const res = await w.setProps(page, { state: 'Todo', assignee: [`@${outsider.username}`, `@${mateo.username}`] }, as(w.admin));
      assert.equal(res.status, 200, 'the save succeeds');
      await quiet();
      assert.deepEqual(await noRowsAt(page), [], 'no row for either user who cannot read the page');

      for (const [label, who] of [['a user outside the space', outsider], ['a member of the space without the page', mateo]] as const) {
        const feed = await w.http('/api/notifications', 'GET', undefined, as(who));
        assert.equal(feed.status, 200);
        assert.ok(!feed.text.includes(title) && !feed.text.includes(page), `${label}: the feed reveals nothing of the page`);
        assert.equal(feed.body.unread, 0);
      }
    } },

    { id: 'T16', name: 'T16_notice_leaves_the_feed_when_the_user_loses_access_or_the_page_is_trashed', run: async () => {
      const { space, ana } = await team();
      const title = `Audit the vendor contracts ${marker('t')}`;

      const readerFor = async (label: string) => {
        const who = await w.member(space, label, 'viewer');
        const page = await w.task(space, `${title} ${label}`, { state: 'Todo' });
        w.ok(await w.setProps(page, { state: 'Todo', assignee: [`@${who.username}`] }, as(ana)), 'assign');
        const feed = await w.taskFeed(who, page);
        assert.equal(feed.length, 1, `control (${label}): the notice shows before the change`);
        assert.equal((await w.notifications(who)).unread, 1);

        return { who, page };
      };

      const gone = async (label: string, who: Person, page: string, pageTitle: string) => {
        const wire = await w.http('/api/notifications', 'GET', undefined, as(who));
        assert.equal(wire.status, 200, `${label}: the feed still loads`);
        assert.deepEqual(wire.body.items.filter((n: any) => n.task?.pageId === page), [], `${label}: the notice is gone from the feed`);
        assert.ok(!wire.text.includes(pageTitle), `${label}: the feed holds no title of the page`);
        assert.equal(wire.body.unread, 0, `${label}: the unread count leaves it out`);
      };

      const revoked = await readerFor('revoked');
      w.ok(await w.http(`/api/nodes/${space.id}/grants/user/${revoked.who.id}`, 'DELETE', undefined, as(w.admin)), 'revoke the space grant');
      await gone('after the grant is revoked', revoked.who, revoked.page, `${title} revoked`);
      const closed = await readerFor('closed');
      await w.restrict(closed.page);
      await gone('after the page is restricted', closed.who, closed.page, `${title} closed`);
      const trashed = await readerFor('trashed');
      await w.trash(trashed.page, as(w.admin));
      await gone('after the page is trashed', trashed.who, trashed.page, `${title} trashed`);
    } },

    { id: 'T17', name: 'T17_parallel_saves_that_add_the_same_assignee_send_one_notice', run: async () => {
      const { space, ana, rowan } = await team();
      const bashir = await w.member(space, 'bashir', 'editor');
      const token = await w.pat(ana, ['read', 'write']);

      for (let round = 0; round < 10; round++) {
        const page = await w.task(space, `Race ${round} ${marker('r')}`, { state: 'Todo' });
        const handle = [`@${rowan.username}`];

        // No etag: all three saves are accepted, each one sees the page as it is under the lock.
        const results = await Promise.all([
          w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { state: 'Todo', assignee: handle, by: 'admin' } }, as(w.admin)),
          w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { state: 'Todo', assignee: handle, by: 'bashir' } }, as(bashir)),
          w.mcp(token, 'sotai_set_page_properties', { id: page, properties: { assignee: handle, by: 'ana' }, merge: true }),
          w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { state: 'Todo', assignee: handle, by: 'ana' } }, as(ana)),
        ]);

        const accepted = results.filter((r) => ('status' in r ? r.status === 200 : !r.isError)).length;
        assert.ok(accepted >= 2, `round ${round}: at least two saves were accepted (${accepted})`);
        assert.deepEqual((await w.frontMatter(page)).assignee, handle, `round ${round}: the page holds the assignee`);
        const rows = await w.taskRows({ user: rowan.id, page });
        assert.equal(rows.length, 1, `round ${round}: ${accepted} saves added Rowan at the same moment and he got ${rows.length} notices`);
      }
    } },
  ];
}
