// R19-R22 (rules 120 to 122) and the display name of a local group in the matrix.
import assert from 'node:assert/strict';
import { type World, as, marker, until } from './client.ts';
import { type Case } from './evidence.ts';
import { room, pageIn, expectReads, expectNoReads, open, matrix, audit } from './helpers.ts';

const comment = (w: World, page: string, who: { cookie: string }, body: string) => w.http(`/api/pages/${page}/comment-threads`, 'POST', { body }, as(who));

const notices = async (w: World, who: { cookie: string }, page: string) => {
  const feed = w.ok(await w.http('/api/notifications', 'GET', undefined, as(who)), 'notifications').items as any[];

  return feed.filter((n) => /^comment_/.test(n.kind) && n.comment?.pageId === page);
};

export function followupCases(w: World): Case[] {
  return [
    { id: 'R19', name: 'R19_reading_page_meta_as_an_admin_writes_one_entry_and_a_read_by_grant_writes_none', run: async () => {
      const r = await room(w);
      const tag = marker('r19');
      const page = await pageIn(w, r, 'Meta page', `# Heading ${tag}\n\nBody text.\n`);
      await w.restrict(page, as(r.mona));
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}/meta`, [`Heading ${tag}`], 'meta'), 'R19 admin-only meta');
      await w.grant(page, w.admin, 'viewer', 'user', as(r.mona));
      await expectNoReads(w, r, () => open(w, `/api/pages/${page}/meta`, [`Heading ${tag}`], 'meta by grant'), 'R19 meta by grant');
    } },

    { id: 'R20', name: 'R20_reading_comment_threads_as_an_admin_writes_one_entry_and_a_read_by_grant_writes_none', run: async () => {
      const r = await room(w);
      const tag = marker('r20');
      const page = await pageIn(w, r, 'Commented page', `Commented page ${tag}\n`);
      await w.restrict(page, as(r.mona));
      w.ok(await comment(w, page, r.mona, `Salary question ${tag}`), 'mona starts a thread');
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}/comment-threads`, [`Salary question ${tag}`], 'threads'), 'R20 admin-only threads');
      await w.grant(page, w.admin, 'viewer', 'user', as(r.mona));
      await expectNoReads(w, r, () => open(w, `/api/pages/${page}/comment-threads`, [`Salary question ${tag}`], 'threads by grant'), 'R20 threads by grant');
    } },

    { id: 'R21', name: 'R21_admin_read_alone_never_makes_an_admin_a_recipient_and_the_feed_hides_notices_of_pages_read_only_as_admin', run: async () => {
      const r = await room(w);
      const tag = marker('r21');
      const second = await w.otherAdmin('notified');
      const page = await pageIn(w, r, 'Mention page', `Mention page ${tag}\n`);
      await w.restrict(page, as(r.mona));
      // Admin read alone: a mention does not reach the admin.
      w.ok(await comment(w, page, r.mona, `Please look @${second.username} ${tag}-one`), 'mention of the admin-only reader');
      const bystander = await w.person('bystander');
      await w.grant(page, bystander, 'viewer', 'user', as(r.mona));
      w.ok(await comment(w, page, r.mona, `Control mention @${bystander.username} ${tag}-ctl`), 'control mention');
      await until(async () => (await notices(w, bystander, page)).length >= 1, 10_000, 'control: a reader by grant gets the mention');
      await quiet();
      assert.deepEqual(await notices(w, second, page), [], 'an admin who reads only as admin gets no notice');
      // A grant makes the admin a recipient; losing it removes the notice from the feed, and the feed writes no entry.
      await w.grant(page, second, 'viewer', 'user', as(r.mona));
      w.ok(await comment(w, page, r.mona, `Again @${second.username} ${tag}-two`), 'mention after the grant');
      await until(async () => (await notices(w, second, page)).length >= 1, 10_000, 'control: with a grant the mention arrives');
      await w.revoke(page, second, 'user', as(r.mona));
      await expectNoReads(w, r, async () => {
        assert.deepEqual(await notices(w, second, page), [], 'the notice of a page that is now read only as admin leaves the feed');
      }, 'R21 feed');
      // A reply does not reach a former participant who now reads only as admin.
      await w.grant(page, second, 'editor', 'user', as(r.mona));
      const thread = w.ok(await comment(w, page, second, `Admin thread ${tag}-three`), 'the admin comments while granted').thread;
      await w.revoke(page, second, 'user', as(r.mona));
      w.ok(await w.http(`/api/pages/${page}/comment-threads/${thread.id}/comments`, 'POST', { body: `Reply ${tag}-four` }, as(r.mona)), 'mona replies');
      await quiet();
      assert.ok(!(await w.http('/api/notifications', 'GET', undefined, as(second))).text.includes(`${tag}-four`), 'the reply does not reach the former participant');
    } },

    { id: 'R22', name: 'R22_an_admin_without_a_granted_read_on_a_space_gets_not_found_for_its_change_history_and_no_entry', run: async () => {
      const own = await w.space('History');
      const mona = await w.person('mona');
      await w.grant(own.id, mona, 'manager');
      const page = await w.page(w.admin.cookie, own.id, `Admin page ${marker('r22')}`, 'Written by the admin.\n');
      const control = await w.http(`/api/spaces/${own.slug}/changes`, 'GET', undefined, as(w.admin));
      assert.equal(control.status, 200, 'control: with a granted read the history answers');
      assert.ok(control.text.includes(page), 'control: the history lists the admin change');
      await w.revoke(own.id, w.admin);
      const wire = await w.http(`/api/spaces/${own.slug}/changes`, 'GET', undefined, as(w.admin));
      assert.equal(wire.status, 404, `an admin without a granted read gets not found (got ${wire.status})`);
      assert.ok(!wire.text.includes(page), 'no change leaks');
      const trail = await audit(w, own.id, mona);
      assert.deepEqual(trail.reads, [], 'the history route wrote no admin-read entry');
    } },

    { id: 'M02', name: 'M02_a_local_group_shows_the_name_it_was_created_with_in_the_matrix_and_a_rename_updates_it', run: async () => {
      const key = `finance-${marker('g')}`;
      const name = `Finance team ${marker('n')}`;
      w.ok(await w.http('/api/groups', 'POST', { key, name }, as(w.admin)), 'create group');
      assert.equal((await matrix(w)).groups.find((g) => g.id === key)?.name, name, 'the matrix names the group as it was created');
      const renamed = `Treasury ${marker('n')}`;
      w.ok(await w.http(`/api/groups/${key}`, 'PATCH', { name: renamed }, as(w.admin)), 'rename group');
      assert.equal((await matrix(w)).groups.find((g) => g.id === key)?.name, renamed, 'a rename updates the matrix');
    } },
  ];
}

const quiet = () => new Promise((resolve) => setTimeout(resolve, 1500));
