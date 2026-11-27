// F01-F06: who may do what to comments.
import assert from 'node:assert/strict';
import { type World, type Thread, marker, until } from './client.ts';
import { type Case } from './evidence.ts';

const as = (p: { cookie: string }) => ({ cookie: p.cookie });

const refused = (status: number, label: string) => assert.ok(status === 403 || status === 404, `${label}: expected 403 or 404, got ${status}`);

const forbidden = (status: number, label: string) => assert.equal(status, 403, `${label}: expected 403, got ${status}`);

export function authorityCases(w: World): Case[] {
  return [
    { id: 'F01', name: 'F01_viewer_cannot_create_reply_resolve_or_reopen_while_editor_can', run: async () => {
      const { page, people: { viewer, editor } } = await w.room({ viewer: 'viewer', editor: 'editor' });
      const first = await w.thread(page, as(editor), { body: `Can we move the budget review to Thursday? ${marker('f01')}` });

      for (const [label, who] of [['viewer', viewer]] as const) {
        const list = await w.list(page, as(who));
        assert.equal(list.status, 200, `${label} reads the comments`);
        assert.equal(list.body.canComment, false, `${label}: canComment must be false`);
        assert.ok(list.body.threads.some((t: Thread) => t.id === first.id), `${label} sees the editor's thread`);
        forbidden((await w.create(page, as(who), { body: `${label} starts a thread` })).status, `${label} creates a thread`);
        forbidden((await w.reply(page, first.id, as(who), `${label} replies`)).status, `${label} replies`);
        forbidden((await w.resolve(page, first.id, as(who), true)).status, `${label} resolves`);
      }

      // Reopen: the editor resolves, then each non-editor tries to reopen.
      w.ok(await w.resolve(page, first.id, as(editor), true), 'editor resolves');

      for (const [label, who] of [['viewer', viewer]] as const) forbidden((await w.resolve(page, first.id, as(who), false)).status, `${label} reopens`);
      const after = await w.threads(page, as(editor));
      assert.equal(after.length, 1, 'no thread was added by a non-editor');
      assert.equal(after[0].comments.length, 1, 'no reply was added by a non-editor');
      assert.ok(after[0].resolvedAt, 'the thread is still resolved: a non-editor reopened it');
      // Controls: the editor can do all four.
      assert.equal((await w.list(page, as(editor))).body.canComment, true, 'editor canComment');
      w.ok(await w.resolve(page, first.id, as(editor), false), 'editor reopens');
      w.ok(await w.reply(page, first.id, as(editor), 'Thursday works for Finance.'), 'editor replies');
      w.ok(await w.create(page, as(editor), { body: 'A second thread.' }), 'editor starts a thread');
      assert.equal((await w.http(`/api/pages/${page}/comment-threads`)).status, 401, 'no credential: 401');
    } },

    { id: 'F02', name: 'F02_user_without_read_right_cannot_read_comments_through_api_notification_search_or_share_link', run: async () => {
      const { page, people: { author, peer, outsider } } = await w.room({ author: 'editor', peer: 'editor', outsider: 'editor' });
      const secret1 = marker('revenue-forecast');
      const secret2 = marker('layoff-plan');
      const t = await w.thread(page, as(author), { body: `Confidential: ${secret1}` });
      w.ok(await w.reply(page, t.id, as(peer), 'Agreed, keep this between us.'), 'peer replies');
      w.ok(await w.reply(page, t.id, as(outsider), 'I will review the numbers.'), 'outsider replies while they can still read the page');
      await until(async () => (await w.commentNotes(author, page)).length >= 2, 10_000, 'participants are notified before the restriction');
      // The page becomes restricted: the outsider loses the read right.
      await w.restrict(page);
      await w.grant(page, author, 'editor');
      await w.grant(page, peer, 'editor');
      assert.equal((await w.list(page, as(author))).status, 200, 'control: a granted editor still reads the comments');
      w.ok(await w.reply(page, t.id, as(peer), `Update for the plan: ${secret2} @${outsider.username}`), 'peer replies after the restriction');
      await until(async () => (await w.commentNotes(author, page)).some((n) => n.comment?.excerpt?.includes(secret2)), 10_000, 'control: the granted participant is notified of the new reply');
      // API.
      const list = await w.list(page, as(outsider));
      refused(list.status, 'outsider reads the thread list');

      for (const s of [secret1, secret2]) assert.ok(!list.text.includes(s), 'the refusal leaks no comment text');

      for (const [label, wire] of [
        ['create', await w.create(page, as(outsider), { body: 'Let me in.' })],
        ['reply', await w.reply(page, t.id, as(outsider), 'Let me in.')],
        ['resolve', await w.resolve(page, t.id, as(outsider), true)],
      ] as const) refused(wire.status, `outsider ${label}`);
      // Notification feed: the earlier reply and the new mention are both hidden.
      const feed = await w.http('/api/notifications', 'GET', undefined, as(outsider));
      assert.equal(feed.status, 200);
      assert.equal((await w.commentNotes(outsider, page)).length, 0, 'the outsider feed holds no comment notification of the restricted page');

      for (const s of [secret1, secret2]) assert.ok(!feed.text.includes(s), 'the feed leaks no comment text');

      // Search.
      for (const s of [secret1, secret2]) {
        const found = await w.http(`/api/search?q=${encodeURIComponent(s)}`, 'GET', undefined, as(outsider));
        assert.ok(!found.text.includes(page), 'search shows the restricted page to the outsider');
      }

      // Share-link guest and anonymous visitor.
      const link = w.ok(await w.http(`/api/nodes/${page}/share-links`, 'POST', {}, as(w.admin)), 'create share link');
      const guest = await w.http(`/api/pages/${page}/comment-threads?share=${encodeURIComponent(link.token)}`);
      assert.ok(guest.status >= 400 && guest.status < 500, `a share-link guest must not read comments, got ${guest.status}`);
      assert.ok(!guest.text.includes(secret1));
      const anon = await w.http(`/api/pages/${page}/comment-threads`);
      assert.ok(anon.status === 401 || anon.status === 403, `an anonymous visitor must not read comments, got ${anon.status}`);
    } },

    { id: 'F02', name: 'F02_fifty_newer_notices_of_a_page_the_user_lost_access_to_do_not_hide_an_older_readable_notice', run: async () => {
      const { space, page: readable, people: { ana, rita } } = await w.room({ ana: 'editor', rita: 'editor' });
      const t1 = await w.thread(readable, as(ana), { body: 'Readable thread: who owns the budget sheet?' });
      w.ok(await w.reply(readable, t1.id, as(rita), 'Rita: I do.'), 'rita takes part in the readable thread');
      const olderTag = marker('older-readable');
      w.ok(await w.reply(readable, t1.id, as(ana), `Ana: thanks Rita. ${olderTag}`), 'ana replies: the older notice');
      await until(async () => (await w.commentNotes(rita, readable)).some((n) => n.comment.excerpt.includes(olderTag)), 10_000, 'control: Rita holds the older notice');
      // Then 52 newer notices from a page that Rita can still read now and loses later.
      const later = await w.page(w.admin.cookie, space.id, `Soon restricted ${marker('f02')}`, 'Plan that will be restricted.\n');
      const t2 = await w.thread(later, as(ana), { body: 'Second thread, soon restricted.' });
      w.ok(await w.reply(later, t2.id, as(rita), 'Rita: noted.'), 'rita takes part in the second thread');

      for (let i = 0; i < 52; i++) w.ok(await w.reply(later, t2.id, as(ana), `Ana update ${i}`), `ana update ${i}`);
      await until(async () => (await w.commentNotes(rita, later)).some((n) => n.comment.excerpt.includes('Ana update 51')), 30_000, 'control: Rita received the newest notice while she could read the page');
      await w.restrict(later);
      await w.grant(later, ana, 'editor');
      assert.equal((await w.list(later, as(rita))).status, 404, 'precondition: Rita lost access to the second page');
      const feed = await w.http('/api/notifications', 'GET', undefined, as(rita));
      assert.equal(feed.status, 200);
      const items = feed.body.items as any[];
      assert.equal(items.filter((n) => n.comment?.pageId === later).length, 0, 'no notice of the page she lost is listed');
      assert.ok(items.some((n) => n.comment?.pageId === readable && n.comment.excerpt.includes(olderTag)), 'the older notice of the readable page is still listed');
    } },

    { id: 'F03', name: 'F03_editor_and_page_admin_cannot_edit_or_delete_another_users_comment', run: async () => {
      const { page, people: { ines, omar, pilar } } = await w.room({ ines: 'editor', omar: 'editor', pilar: 'manager' });
      const original = `Ines: the vendor quote is 12,400 EUR. ${marker('f03')}`;
      const t = await w.thread(page, as(ines), { body: original });
      const c1 = t.comments[0];
      const r2 = w.ok(await w.reply(page, t.id, as(omar), 'Omar: I will confirm the quote.'), 'omar replies').thread.comments[1];

      const attempts: [string, () => Promise<{ status: number }>][] = [
        ['omar edits Ines comment', () => w.edit(page, t.id, c1.id, as(omar), 'Omar rewrites this.')],
        ['omar deletes Ines comment', () => w.remove(page, t.id, c1.id, as(omar))],
        ['ines edits Omar comment', () => w.edit(page, t.id, r2.id, as(ines), 'Ines rewrites this.')],
        ['ines deletes Omar comment', () => w.remove(page, t.id, r2.id, as(ines))],
        ['the page admin edits Ines comment', () => w.edit(page, t.id, c1.id, as(pilar), 'Pilar rewrites this.')],
        ['the page admin edits Omar comment', () => w.edit(page, t.id, r2.id, as(pilar), 'Pilar rewrites this.')],
        ['the instance admin edits Omar comment', () => w.edit(page, t.id, r2.id, as(w.admin), 'Admin rewrites this.')],
      ];

      for (const [label, attempt] of attempts) forbidden((await attempt()).status, label);
      const [now] = await w.threads(page, as(ines));
      assert.equal(now.comments.length, 2);
      assert.equal(now.comments[0].body, original, "Ines's comment is unchanged");
      assert.equal(now.comments[0].editedAt, null);
      assert.equal(now.comments[1].body, 'Omar: I will confirm the quote.', "Omar's comment is unchanged");
      assert.ok(now.comments.every((c) => !c.deleted), 'nothing was deleted');
      const view = (await w.threads(page, as(omar)))[0];
      assert.deepEqual(view.comments.map((c) => [c.canEdit, c.canDelete]), [[false, false], [true, true]], 'Omar may change only his own comment');
      // Control: the author edits her own comment.
      const edited = w.ok(await w.edit(page, t.id, c1.id, as(ines), 'Ines: the vendor quote is 12,900 EUR.'), 'ines edits her comment').thread;
      assert.equal(edited.comments[0].body, 'Ines: the vendor quote is 12,900 EUR.');
      assert.ok(edited.comments[0].editedAt, 'an edit sets editedAt');
    } },

    { id: 'F03', name: 'F03_author_deleting_own_first_comment_does_not_erase_other_authors_replies', run: async () => {
      const { page, people: { alice, bob } } = await w.room({ alice: 'editor', bob: 'editor' });
      const tag = marker('f03-first');
      const t = await w.thread(page, as(alice), { body: `Alice: can we cut the offsite to two days? ${tag}-open` });
      const bobText = `Bob: two days works if travel is booked by Friday. ${tag}-bob`;
      const bobReply = w.ok(await w.reply(page, t.id, as(bob), bobText), 'bob replies').thread.comments[1];
      const deleted = await w.remove(page, t.id, t.comments[0].id, as(alice));
      assert.ok(deleted.status >= 200 && deleted.status < 300, `the author deletes her own comment, got ${deleted.status}`);
      const now = (await w.threads(page, as(bob))).find((x) => x.id === t.id);
      assert.ok(now, "the thread stays: only a page administrator deletes other authors' comments");
      const kept = now.comments.find((c) => c.id === bobReply.id);
      assert.ok(kept, "Bob's reply is still in the thread");
      assert.equal(kept.deleted, false);
      assert.equal(kept.body, bobText, "Bob's reply text is unchanged");
      assert.equal(now.comments.find((c) => c.id === t.comments[0].id)?.deleted, true, "Alice's own comment is deleted");
      assert.equal(await w.rowsWith('page_comments', `${tag}-bob`), 1, "Bob's text is still stored");
      assert.equal((await w.edit(page, t.id, bobReply.id, as(bob), `${bobText} (edited)`)).status, 200, 'Bob can still edit his reply');
    } },

    { id: 'F04', name: 'F04_page_admin_deletes_another_users_comment_and_deleting_first_comment_removes_thread', run: async () => {
      const { page, people: { ines, omar, pilar } } = await w.room({ ines: 'editor', omar: 'editor', pilar: 'manager' });
      const t = await w.thread(page, as(ines), { body: `Ines opens the thread. ${marker('f04')}` });
      const reply = w.ok(await w.reply(page, t.id, as(omar), `Omar replies. ${marker('f04r')}`), 'omar replies').thread.comments[1];
      const seen = (await w.threads(page, as(pilar)))[0];
      assert.deepEqual(seen.comments.map((c) => [c.canEdit, c.canDelete]), [[false, true], [false, true]], 'the page admin may delete, not edit, other comments');
      const afterReply = w.ok(await w.remove(page, t.id, reply.id, as(pilar)), 'the page admin deletes the reply').thread;
      assert.equal(afterReply.comments.length, 2, 'a deleted reply stays as a tombstone');
      assert.equal(afterReply.comments[1].deleted, true);
      assert.equal(afterReply.comments[1].body, '', 'the deleted text is gone');
      const first = w.ok(await w.remove(page, t.id, t.comments[0].id, as(pilar)), "the page admin deletes the thread's first comment");
      assert.equal(first.thread, null, 'the thread goes with its first comment');
      assert.equal((await w.threads(page, as(ines))).length, 0);
      // A page-level manager on a restricted page, without any space role.
      const gus = await w.person('gus');
      const space = await w.space();
      const locked = await w.page(w.admin.cookie, space.id, `Locked plan ${marker('f04')}`, 'Hiring plan for next quarter.\n');
      await w.restrict(locked);
      await w.grant(locked, ines, 'editor');
      await w.grant(locked, gus, 'manager');
      const lt = await w.thread(locked, as(ines), { body: 'Ines on the locked page.', quote: 'Hiring plan' });
      assert.equal(w.ok(await w.remove(locked, lt.id, lt.comments[0].id, as(gus)), 'a page-level manager deletes').thread, null);
    } },

    { id: 'F05', name: 'F05_read_only_api_token_cannot_create_or_change_comments_while_write_token_can', run: async () => {
      const { page, people: { editor } } = await w.room({ editor: 'editor' });
      const readOnly = { token: await w.pat(editor, ['read']) };
      const readWrite = { token: await w.pat(editor, ['read', 'write']) };
      const t = await w.thread(page, as(editor), { body: `Budget thread. ${marker('f05')}` });
      const list = await w.list(page, readOnly);
      assert.equal(list.status, 200, 'a read token reads');
      assert.equal(list.body.canComment, false, 'a read token reports canComment=false');
      const own = t.comments[0];

      for (const [label, wire] of [
        ['create', await w.create(page, readOnly, { body: 'Created by a read token.' })],
        ['reply', await w.reply(page, t.id, readOnly, 'Reply by a read token.')],
        ['resolve', await w.resolve(page, t.id, readOnly, true)],
        ['edit', await w.edit(page, t.id, own.id, readOnly, 'Edited by a read token.')],
        ['delete', await w.remove(page, t.id, own.id, readOnly)],
      ] as const) forbidden(wire.status, `read token ${label}`);
      const [after] = await w.threads(page, as(editor));
      assert.equal((await w.threads(page, as(editor))).length, 1);
      assert.equal(after.comments.length, 1);
      assert.equal(after.comments[0].body, own.body);
      assert.equal(after.comments[0].deleted, false);
      assert.equal(after.resolvedAt, null);
      // Controls.
      assert.equal((await w.list(page, readWrite)).body.canComment, true);
      const made = w.ok(await w.create(page, readWrite, { body: 'Created by a write token.' }), 'write token creates').thread;
      w.ok(await w.reply(page, made.id, readWrite, 'Reply by a write token.'), 'write token replies');
      w.ok(await w.resolve(page, made.id, readWrite, true), 'write token resolves');
      w.ok(await w.edit(page, made.id, made.comments[0].id, readWrite, 'Edited by a write token.'), 'write token edits');
      w.ok(await w.remove(page, made.id, made.comments[0].id, readWrite), 'write token deletes');
    } },

    { id: 'F06', name: 'F06_thread_of_another_page_is_not_reachable_through_a_mismatched_page_id', run: async () => {
      const a = await w.room({ ana: 'editor' }, 'Page A in the first space.\n');
      const b = await w.room({ ben: 'editor' }, 'Page B in the second space.\n');
      const both = await w.person('both');
      await w.grant(a.space.id, both, 'editor');
      await w.grant(b.space.id, both, 'editor');
      const ta = await w.thread(a.page, as(a.people.ana), { body: `Space A secret ${marker('f06')}` });
      const tb = await w.thread(b.page, as(b.people.ben), { body: 'Space B thread.' });
      const ca = ta.comments[0];

      // Ben holds the edit right on page B only; both hold it on both.
      for (const [label, user] of [['ben (page B only)', b.people.ben], ['both (editor of both)', both]] as const) {
        for (const [what, wire] of [
          ['reply', await w.reply(b.page, ta.id, as(user), 'Injected reply.')],
          ['resolve', await w.resolve(b.page, ta.id, as(user), true)],
          ['edit', await w.edit(b.page, ta.id, ca.id, as(user), 'Injected edit.')],
          ['delete', await w.remove(b.page, ta.id, ca.id, as(user))],
          ['edit through the right thread but the other thread comment', await w.edit(b.page, tb.id, ca.id, as(user), 'Injected edit.')],
          ['delete through the right thread but the other thread comment', await w.remove(b.page, tb.id, ca.id, as(user))],
        ] as const) assert.equal(wire.status, 404, `${label} ${what} with a thread or comment of page A through page B must be 404, got ${wire.status}`);
      }

      const listB = await w.list(b.page, as(b.people.ben));
      assert.ok(!listB.text.includes(ca.id) && !listB.text.includes(ta.id), "page B's list never shows page A's thread");
      refused((await w.list(a.page, as(b.people.ben))).status, 'ben reads page A');
      const [now] = await w.threads(a.page, as(a.people.ana));
      assert.equal(now.comments.length, 1, 'page A thread has no injected reply');
      assert.equal(now.comments[0].body, ca.body);
      assert.equal(now.comments[0].deleted, false);
      assert.equal(now.resolvedAt, null);
      assert.equal((await w.threads(b.page, as(b.people.ben)))[0].comments.length, 1, 'page B thread is unchanged');
    } },
  ];
}
