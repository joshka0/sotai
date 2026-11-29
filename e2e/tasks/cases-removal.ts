// T18: notices and user removal.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, quiet, workspace } from './fixtures.ts';

export function removalCases(w: World): Case[] {
  const feedHolds = async (who: { cookie: string }, needle: string) => (await w.http('/api/notifications', 'GET', undefined, as(who))).text.includes(needle);

  return [
    { id: 'T18', name: 'T18_removing_an_assigned_user_through_the_admin_path_succeeds_and_deletes_their_notices', run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');
      const rowan = await w.member(space, 'rowan', 'viewer');
      const pages: string[] = [];

      for (const title of ['Fix login redirect', 'Write onboarding guide', 'Ship the beta']) {
        const page = await w.task(space, `${title} ${marker('t')}`, { state: 'Todo' });
        w.ok(await w.setProps(page, { state: 'Todo', assignee: [`@${rowan.username}`] }, as(ana)), 'assign');
        pages.push(page);
      }

      w.ok(await w.http('/api/notifications/read', 'POST', { ids: [(await w.taskFeed(rowan))[0].id] }, as(rowan)), 'rowan reads one notice');
      assert.equal((await w.taskRows({ user: rowan.id })).length, 3, 'precondition: three rows, one of them read');
      const removed = await w.removeUser(rowan);
      assert.equal(removed.status, 204, `the removal succeeds with 204 (got ${removed.status} ${removed.text.slice(0, 200)})`);
      assert.deepEqual(await w.taskRows({ user: rowan.id }), [], 'every notice of the removed user is gone from the table, read and unread');
      const { rows } = await w.pool.query('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1', [rowan.id]);
      assert.equal(rows[0].n, 0, 'the removed user has no notification row of any kind');
      assert.equal((await w.http('/api/notifications', 'GET', undefined, as(rowan))).status, 401, 'the session of the removed user is dead');
      // Assigning the removed user's old handle afterwards stores nothing.
      const after = await w.task(space, `Plan the retrospective ${marker('t')}`, { state: 'Todo' });
      assert.equal((await w.setProps(after, { state: 'Todo', assignee: [`@${rowan.username}`] }, as(ana))).status, 200, 'the save with the old handle still succeeds');
      await quiet();
      assert.deepEqual(await w.taskRows({ page: after }), [], 'nothing is stored for a removed user');
      assert.equal((await w.pool.query('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1', [rowan.id])).rows[0].n, 0);
      // The other assignees' notices are not touched.
      const other = await w.member(space, 'omar', 'viewer');
      const keep = await w.task(space, `Rotate signing keys ${marker('t')}`, { state: 'Todo' });
      w.ok(await w.setProps(keep, { state: 'Todo', assignee: [`@${other.username}`] }, as(ana)), 'assign omar');
      assert.equal((await w.taskRows({ user: other.id })).length, 1);
    } },

    { id: 'T18', name: 'T18_removing_the_user_who_assigned_succeeds_and_keeps_the_assignees_notice_without_the_saver_identity', run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');
      const rowan = await w.member(space, 'rowan', 'viewer');
      const title = `Review pricing page ${marker('t')}`;
      const page = await w.task(space, title, { state: 'Todo' });
      w.ok(await w.setProps(page, { state: 'Todo', assignee: [`@${rowan.username}`] }, as(ana)), 'assign');
      assert.equal((await w.taskRows({ user: rowan.id })).length, 1, 'precondition');
      const removed = await w.removeUser(ana);
      assert.equal(removed.status, 204, `removing the saver succeeds (got ${removed.status} ${removed.text.slice(0, 200)})`);
      const feed = await w.http('/api/notifications', 'GET', undefined, as(rowan));
      assert.equal(feed.status, 200, 'the feed of the assignee still loads');
      assert.equal((await w.taskFeed(rowan, page)).length, 1, 'the assignment is still in the feed of the assignee');
      assert.ok(!feed.text.includes(ana.name) && !feed.text.includes(ana.email), 'the removed saver is no longer named or shown by email');
      assert.equal((await w.taskRows({ user: rowan.id })).length, 1, 'the row of the assignee is kept');
    } },

    { id: 'T18', name: 'T18_removal_racing_a_save_that_assigns_the_user_never_leaves_a_notice_for_the_removed_user', run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');

      for (let round = 0; round < 8; round++) {
        const doomed = await w.member(space, 'doomed', 'viewer');
        const page = await w.task(space, `Race ${round} ${marker('r')}`, { state: 'Todo' });

        const [removed, saved] = await Promise.all([
          w.removeUser(doomed),
          w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { state: 'Todo', assignee: [`@${doomed.username}`] } }, as(ana)),
        ]);

        assert.equal(removed.status, 204, `round ${round}: the removal succeeds (got ${removed.status} ${removed.text.slice(0, 200)})`);
        assert.equal(saved.status, 200, `round ${round}: the save succeeds (got ${saved.status} ${saved.text.slice(0, 200)})`);
        await until(async () => (await w.pool.query('SELECT disabled FROM users WHERE id = $1', [doomed.id])).rows[0]?.disabled === true, 10_000, 'the user row is disabled');
        const { rows } = await w.pool.query('SELECT count(*)::int AS n FROM notifications WHERE user_id = $1', [doomed.id]);
        assert.equal(rows[0].n, 0, `round ${round}: a notice for the removed user was stored`);
        assert.ok(!(await feedHolds(w.admin, doomed.username)), 'no feed shows the removed handle');
      }
    } },
  ];
}
