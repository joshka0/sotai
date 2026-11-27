// F11-F15: thread state and comment bodies.
import assert from 'node:assert/strict';
import { type World, marker } from './client.ts';
import { type Case } from './evidence.ts';

const as = (p: { cookie: string }) => ({ cookie: p.cookie });

const rejected = (status: number, label: string) => assert.ok(status >= 400 && status < 500, `${label}: expected a 4xx refusal, got ${status}`);

const filler = (n: number) => 'Budget note for the quarter. '.repeat(Math.ceil(n / 29)).slice(0, n);

export function threadCases(w: World): Case[] {
  return [
    { id: 'F11', name: 'F11_resolved_thread_takes_no_reply_until_reopened_and_deleted_thread_cannot_be_resolved', run: async () => {
      const { page, people: { ines, omar } } = await w.room({ ines: 'editor', omar: 'editor' });
      const t = await w.thread(page, as(ines), { body: 'Should the offsite be in Porto?' });
      const resolved = w.ok(await w.resolve(page, t.id, as(omar), true), 'omar resolves').thread;
      assert.ok(resolved.resolvedAt && resolved.resolvedBy?.id === omar.id, 'resolvedAt and resolvedBy are set together');
      const stamp = resolved.resolvedAt;
      // A reply to the resolved thread is refused and changes nothing.
      const blocked = await w.reply(page, t.id, as(ines), 'One more thing before we close this.');
      rejected(blocked.status, 'reply to a resolved thread');
      const [same] = await w.threads(page, as(ines));
      assert.equal(same.comments.length, 1, 'no reply was stored');
      assert.equal(same.resolvedAt, stamp, 'the thread is still resolved, unchanged');
      assert.equal(same.resolvedBy?.id, omar.id);
      // Reopen clears both fields; then a reply works.
      const reopened = w.ok(await w.resolve(page, t.id, as(ines), false), 'ines reopens').thread;
      assert.equal(reopened.resolvedAt, null);
      assert.equal(reopened.resolvedBy, null);
      const replied = w.ok(await w.reply(page, t.id, as(ines), 'Yes, Porto, in the second week.'), 'reply after reopening').thread;
      assert.equal(replied.comments.length, 2);
      // Resolve and reply on a deleted thread.
      const doomed = await w.thread(page, as(ines), { body: 'A thread that will be deleted.' });
      assert.equal(w.ok(await w.remove(page, doomed.id, doomed.comments[0].id, as(w.admin)), 'the page admin deletes the first comment').thread, null);

      for (const [label, wire] of [
        ['resolve', await w.resolve(page, doomed.id, as(omar), true)],
        ['reopen', await w.resolve(page, doomed.id, as(omar), false)],
        ['reply', await w.reply(page, doomed.id, as(omar), 'Anyone there?')],
        ['edit', await w.edit(page, doomed.id, doomed.comments[0].id, as(ines), 'Edit after delete.')],
      ] as const) assert.equal(wire.status, 404, `${label} on a deleted thread must be 404, got ${wire.status}`);
      const ids = (await w.threads(page, as(ines))).map((x) => x.id);
      assert.deepEqual(ids, [t.id], 'the deleted thread did not come back');
    } },

    { id: 'F12', name: 'F12_deleting_first_comment_removes_the_whole_thread_with_no_orphan_replies', run: async () => {
      const { page, people: { ines, omar, pilar } } = await w.room({ ines: 'editor', omar: 'editor', pilar: 'manager' });
      const tag = marker('f12');
      const t = await w.thread(page, as(ines), { body: `Opening comment ${tag}` });
      const r1 = w.ok(await w.reply(page, t.id, as(omar), `Omar reply ${tag}-omar`), 'omar replies').thread.comments[1];
      w.ok(await w.reply(page, t.id, as(ines), `Ines reply ${tag}-ines`), 'ines replies');
      // Deleting a reply keeps the thread; the text is gone.
      const afterReply = w.ok(await w.remove(page, t.id, r1.id, as(omar)), 'omar deletes his reply').thread;
      assert.equal(afterReply.comments.length, 3);
      assert.equal(afterReply.comments[1].deleted, true);
      assert.ok(!JSON.stringify(afterReply).includes(`${tag}-omar`), 'the deleted reply text is not returned');
      assert.equal(await w.rowsWith('page_comments', `${tag}-ines`), 1, 'control: the comment rows exist');
      assert.equal(await w.rowsWith('page_comment_threads', page), 1, 'control: the thread row exists');
      // A page administrator who deletes the first comment deletes the thread and every reply.
      const gone = w.ok(await w.remove(page, t.id, t.comments[0].id, as(pilar)), 'the page admin deletes the first comment');
      assert.equal(gone.thread, null);
      assert.deepEqual(await w.threads(page, as(ines)), [], 'no thread remains');
      assert.deepEqual(await w.threads(page, as(w.admin)), [], 'no orphan replies are visible to an administrator');
      assert.equal(await w.rowsWith('page_comments', tag), 0, 'no text of the thread or its replies is kept, so no reply is orphaned');
      assert.equal((await w.remove(page, t.id, r1.id, as(omar))).status, 404, 'a reply of the deleted thread cannot be reached');
    } },

    { id: 'F13', name: 'F13_empty_or_whitespace_only_comment_is_refused_on_create_reply_and_edit', run: async () => {
      const { page, people: { ines } } = await w.room({ ines: 'editor' });
      const blanks = ['', ' ', '   \n\t  ', '\n\n\n', '   '];

      for (const blank of blanks) {
        const label = JSON.stringify(blank);
        rejected((await w.create(page, as(ines), { body: blank })).status, `create thread with ${label}`);
      }

      assert.deepEqual(await w.threads(page, as(ines)), [], 'no thread was stored from a blank body');
      assert.equal(await w.rowsWith('page_comment_threads', page), 0, 'no thread row was stored');
      const t = await w.thread(page, as(ines), { body: 'Real comment about the roadmap.' });

      for (const blank of blanks) {
        const label = JSON.stringify(blank);
        rejected((await w.reply(page, t.id, as(ines), blank)).status, `reply with ${label}`);
        rejected((await w.edit(page, t.id, t.comments[0].id, as(ines), blank)).status, `edit to ${label}`);
      }

      rejected((await w.http(`/api/pages/${page}/comment-threads/${t.id}/comments`, 'POST', {}, as(ines))).status, 'reply without a body');
      rejected((await w.http(`/api/pages/${page}/comment-threads/${t.id}/comments`, 'POST', { body: null }, as(ines))).status, 'reply with a null body');
      const [now] = await w.threads(page, as(ines));
      assert.equal(now.comments.length, 1, 'no blank reply was stored');
      assert.equal(now.comments[0].body, 'Real comment about the roadmap.', 'no blank edit was stored');
      assert.equal(now.comments[0].editedAt, null);
    } },

    { id: 'F14', name: 'F14_comment_above_the_size_limit_is_refused_not_truncated_and_the_limit_itself_is_stored_whole', run: async () => {
      // The documented limit (docs/FEATURES.md, page comments): 10,000 characters.
      const { page, people: { ines } } = await w.room({ ines: 'editor' });
      const exact = filler(10_000);
      const over = `${filler(10_000)}!`;
      assert.equal(over.length, 10_001);
      const made = w.ok(await w.create(page, as(ines), { body: exact }), 'a 10,000 character comment is accepted').thread;
      assert.equal(made.comments[0].body.length, 10_000, 'the stored body is whole');
      assert.equal(made.comments[0].body, exact);
      const accented = 'é'.repeat(10_000);
      const replied = w.ok(await w.reply(page, made.id, as(ines), accented), 'a 10,000 character multi-byte reply is accepted').thread;
      assert.equal(replied.comments[1].body, accented);
      // 10,001 characters: refused everywhere, stored nowhere.
      rejected((await w.create(page, as(ines), { body: over })).status, 'create with 10,001 characters');
      rejected((await w.reply(page, made.id, as(ines), over)).status, 'reply with 10,001 characters');
      rejected((await w.edit(page, made.id, made.comments[0].id, as(ines), over)).status, 'edit to 10,001 characters');
      const after = await w.threads(page, as(ines));
      assert.equal(after.length, 1, 'the refused create stored nothing, not even a truncated thread');
      assert.equal(after[0].comments.length, 2, 'the refused reply stored nothing');
      assert.equal(after[0].comments[0].body, exact, 'the refused edit changed nothing');
      assert.equal(after[0].comments[0].editedAt, null);
      const refusal = await w.reply(page, made.id, as(ines), over);
      assert.ok(String(refusal.body?.error ?? refusal.text).length > 0, 'the refusal carries an error message');
    } },
  ];
}
