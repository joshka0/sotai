// F41, F42: page-level threads through trash, restore, purge, user removal and notifications. ADR 0021.
import assert from 'node:assert/strict';
import { type World, type Thread, type PageThread, marker, until } from './client.ts';
import { type Case } from './evidence.ts';
import { as, gone, quiet, commenterHelpers } from './commenter-helpers.ts';

export function pageLevelLifecycleCases(w: World): Case[] {
  const { notes, trashId } = commenterHelpers(w);

  return [
    { id: 'F41', name: 'F41_page_level_thread_follows_its_page_through_trash_restore_purge_and_user_removal', run: async () => {
      // Trash and restore.
      const tag = marker('f41');
      const { space, people: { ana, bashir } } = await w.room({ ana: 'commenter', bashir: 'commenter' });
      const page = await w.page(w.admin.cookie, space.id, `Offsite plan ${tag}`, 'Offsite agenda and venue.\n');
      const level = await w.pageThread(page, as(ana), `Venue budget is 8,000 EUR. ${tag}-secret`);
      w.ok(await w.reply(page, level.id, as(bashir), `Bashir: that fits. ${tag}-reply`), 'reply');
      await until(async () => (await w.commentNotes(ana, page)).length === 1, 10_000, 'control: a notification exists before the trash');
      const before = await w.threads(page, as(w.admin));
      w.ok(await w.http(`/api/pages/${page}`, 'DELETE', undefined, as(w.admin)), 'trash the page');

      for (const [label, who] of [['the author', ana], ['a participant', bashir], ['the instance admin', w.admin]] as const) {
        const list = await w.list(page, as(who));
        gone(list.status, `${label} lists a trashed page`);
        assert.ok(!list.text.includes(`${tag}-secret`), `${label}: no text of the page-level thread leaks`);
      }

      gone((await w.createRaw(page, as(ana), { body: `On a trashed page ${tag}-x1` })).status, 'a page-level thread on a trashed page');
      gone((await w.reply(page, level.id, as(bashir), `On a trashed page ${tag}-x2`)).status, 'a reply on a trashed page');
      assert.deepEqual(await w.commentNotes(ana, page), [], 'the notification of the trashed page is hidden');
      const restored = w.ok(await w.http(`/api/trash/${await trashId(page)}/restore`, 'POST', {}, as(w.admin)), 'restore');
      const restoredId = String(restored.pageId);
      const after = await w.threads(restoredId, as(w.admin));
      assert.equal(JSON.stringify(after), JSON.stringify(before), 'the page-level thread, its reply and its null target are back unchanged');
      assert.equal((await w.reply(restoredId, level.id, as(bashir), `Works after the restore ${tag}-back`)).status, 201);
      // Permanent deletion.
      w.ok(await w.http(`/api/pages/${restoredId}`, 'DELETE', undefined, as(w.admin)), 'trash the page again');
      w.ok(await w.http(`/api/trash/${await trashId(restoredId)}`, 'DELETE', undefined, as(w.admin)), 'purge the page');
      assert.equal(await w.rowsWith('page_comments', tag), 0, 'no comment row survives the purge');
      assert.equal(await w.rowsWith('page_comment_threads', restoredId), 0, 'no thread row survives the purge');
      // User removal.
      const room = await w.room({ leaver: 'commenter', keeper: 'commenter' });
      const own = await w.pageThread(room.page, as(room.people.leaver), `Opened by the user who leaves. ${tag}-open`);
      w.ok(await w.reply(room.page, own.id, as(room.people.keeper), `Keeper reply. ${tag}-keeper`), 'keeper replies');
      const { leaver } = room.people;
      const removal = await w.http(`/api/users/${leaver.id}`, 'DELETE', { confirmSelfRemoval: false }, as(w.admin));
      assert.ok(removal.status >= 200 && removal.status < 300, `removal answers 2xx, got ${removal.status}`);
      const read = await w.list(room.page, as(room.people.keeper));
      assert.equal(read.status, 200, 'the comments still load after the removal');
      const left = (read.body.threads as Thread[]).find((t) => t.id === own.id) as unknown as PageThread;
      assert.ok(left, 'the page-level thread of the removed user stays');
      assert.equal(left.anchor, null);
      assert.equal(left.comments[0].author.name, 'Former member');
      assert.equal(left.comments[0].body, `Opened by the user who leaves. ${tag}-open`);

      for (const leak of [leaver.name, leaver.email, leaver.username]) assert.ok(!read.text.includes(leak), `the response does not contain "${leak}"`);
    } },

    { id: 'F42', name: 'F42_reply_and_mention_notify_on_a_page_level_thread_exactly_as_on_an_anchored_thread', run: async () => {
      const { page, people: { ana, bashir, nadia, mateo } } = await w.room({ ana: 'commenter', bashir: 'commenter', nadia: 'viewer', mateo: 'viewer' });
      await w.restrict(page);
      await w.grant(page, ana, 'commenter');
      await w.grant(page, bashir, 'commenter');
      await w.grant(page, nadia, 'viewer');

      for (const [label, open] of [
        ['anchored', (body: string) => w.thread(page, as(ana), { body, quote: 'revised travel numbers', anchor: w.wholeText })],
        ['page-level', (body: string) => w.pageThread(page, as(ana), body) as Promise<Thread | PageThread>],
      ] as const) {
        const tag = marker(`f42-${label}`);
        const t = await open(`Opening, ${label}. ${tag}-open`);
        w.ok(await w.reply(page, t.id, as(bashir), `Bashir replies on the ${label} thread. ${tag}-reply`), 'bashir replies');
        await until(async () => (await notes(ana, page, 'comment_reply')).some((n) => n.comment.excerpt.includes(`${tag}-reply`)), 10_000, `the ${label} thread: the creator is notified of the reply`);
        const note = (await notes(ana, page, 'comment_reply')).find((n) => n.comment.excerpt.includes(`${tag}-reply`));
        assert.equal(note.comment.threadId, t.id, `${label}: the notice names the thread`);
        assert.equal(note.comment.author.id, bashir.id, `${label}: the notice names the replier`);
        w.ok(await w.reply(page, t.id, as(ana), `Ana mentions @${nadia.username} and @${mateo.username}. ${tag}-mention`), 'ana mentions');
        await until(async () => (await notes(nadia, page, 'comment_mention')).some((n) => n.comment.excerpt.includes(`${tag}-mention`)), 10_000, `the ${label} thread: the mentioned reader is notified`);
        await until(async () => (await notes(bashir, page, 'comment_reply')).some((n) => n.comment.excerpt.includes(`${tag}-mention`)), 10_000, `the ${label} thread: the earlier participant is notified of Ana's reply`);
        await quiet();
        assert.ok(!(await w.commentNotes(mateo, page)).length, `${label}: a user who cannot read the restricted page is not notified`);
        assert.ok(!(await notes(ana, page)).some((n) => n.comment.excerpt.includes(`${tag}-mention`) || n.comment.excerpt.includes(`${tag}-open`)), `${label}: nobody is notified of their own comment`);
      }
    } },
  ];
}
