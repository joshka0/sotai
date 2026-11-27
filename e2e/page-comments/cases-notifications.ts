// F16-F19: notifications.
import assert from 'node:assert/strict';
import { type World, marker, until, type Person } from './client.ts';
import { type Case } from './evidence.ts';

const as = (p: { cookie: string }) => ({ cookie: p.cookie });

const quiet = () => new Promise((resolve) => setTimeout(resolve, 1500));

const noteTexts = (notes: any[]) => notes.map((n) => n.comment?.excerpt ?? '').join('\n');

export function notificationCases(w: World): Case[] {
  const notes = (who: Person, page: string, kind?: string) => w.commentNotes(who, page).then((all) => all.filter((n) => !kind || n.kind === kind));

  return [
    { id: 'F16', name: 'F16_reply_notifies_every_earlier_participant_of_the_thread_but_not_outsiders', run: async () => {
      const { page, people: { ana, bashir, chen, dalia } } = await w.room({ ana: 'editor', bashir: 'editor', chen: 'editor', dalia: 'editor' });
      const t = await w.thread(page, as(ana), { body: 'Do we ship the export on Monday?' });
      const b1 = marker('b-reply');
      const c1 = marker('c-reply');
      const a2 = marker('a-reply');
      w.ok(await w.reply(page, t.id, as(bashir), `Bashir: only if QA signs off. ${b1}`), 'bashir replies');
      await until(async () => (await notes(ana, page, 'comment_reply')).length === 1, 10_000, 'the creator is notified of the first reply');
      w.ok(await w.reply(page, t.id, as(chen), `Chen: QA is done. ${c1}`), 'chen replies');
      await until(async () => (await notes(ana, page, 'comment_reply')).length === 2 && (await notes(bashir, page, 'comment_reply')).length === 1, 10_000, 'the creator and the earlier replier are notified of the second reply');
      w.ok(await w.reply(page, t.id, as(ana), `Ana: then Monday. ${a2}`), 'ana replies');
      await until(async () => (await notes(bashir, page, 'comment_reply')).length === 2 && (await notes(chen, page, 'comment_reply')).length === 1, 10_000, 'both earlier repliers are notified of the third reply');
      await quiet();
      const forAna = await notes(ana, page, 'comment_reply');
      assert.deepEqual(forAna.map((n) => n.comment.author.id).sort(), [bashir.id, chen.id].sort(), "Ana (creator) is notified of Bashir's and Chen's replies, not her own");
      assert.ok(forAna.every((n) => n.comment.threadId === t.id && n.comment.pageId === page), 'each notice names the thread and the page');
      assert.ok(noteTexts(forAna).includes(b1) && noteTexts(forAna).includes(c1), 'each notice carries the start of the reply');
      assert.deepEqual((await notes(bashir, page, 'comment_reply')).map((n) => n.comment.author.id).sort(), [chen.id, ana.id].sort(), 'Bashir is notified of the later replies by Chen and Ana');
      assert.deepEqual((await notes(chen, page, 'comment_reply')).map((n) => n.comment.author.id), [ana.id], "Chen is notified of Ana's later reply only");
      assert.deepEqual(await w.commentNotes(dalia, page), [], 'an editor who never took part is not notified');
    } },

    { id: 'F16', name: 'F16_author_whose_only_reply_was_deleted_is_still_notified_of_later_replies', run: async () => {
      const { page, people: { ana, bashir, chen } } = await w.room({ ana: 'editor', bashir: 'editor', chen: 'editor' });
      const t = await w.thread(page, as(ana), { body: 'Who books the venue?' });
      const first = w.ok(await w.reply(page, t.id, as(bashir), 'Bashir: I can, if the budget is approved.'), 'bashir replies').thread.comments[1];
      w.ok(await w.remove(page, t.id, first.id, as(bashir)), 'bashir deletes his only reply');
      const later = marker('chen-later');
      w.ok(await w.reply(page, t.id, as(chen), `Chen: budget is approved. ${later}`), 'chen replies later');
      await until(async () => (await notes(ana, page, 'comment_reply')).some((n) => n.comment.excerpt.includes(later)), 10_000, 'control: the creator is notified of the later reply');
      await quiet();
      const forBashir = await notes(bashir, page, 'comment_reply');
      assert.ok(forBashir.some((n) => n.comment.excerpt.includes(later) && n.comment.author.id === chen.id), 'Bashir took part in the thread, so he is notified of Chen\'s later reply');
    } },

    { id: 'F16', name: 'F16_reply_stays_consistent_when_the_notification_write_fails_and_the_participant_is_not_silently_dropped', run: async () => {
      const { page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(ana), { body: 'Is the venue deposit paid?' });
      // A database fault, as the user-removal gate injects one: inserting a notification for Ana fails.
      await w.pool.query('DROP TRIGGER IF EXISTS comments_gate_fail ON notifications');
      await w.pool.query('DROP FUNCTION IF EXISTS comments_gate_fail()');
      await w.pool.query(`CREATE FUNCTION comments_gate_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = '${ana.id}'::uuid THEN RAISE EXCEPTION 'comments gate: injected notification failure'; END IF; RETURN NEW; END $$`);
      await w.pool.query('CREATE TRIGGER comments_gate_fail BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION comments_gate_fail()');
      const tag = marker('f16-fault');
      let answer: { status: number };

      try {
        answer = await w.reply(page, t.id, as(bashir), `Bashir: deposit is paid. ${tag}`);
      } finally {
        await w.pool.query('DROP TRIGGER IF EXISTS comments_gate_fail ON notifications');
        await w.pool.query('DROP FUNCTION IF EXISTS comments_gate_fail()');
      }

      const stored = (await w.threads(page, as(ana)))[0].comments.some((c) => c.body.includes(tag));

      if (answer.status >= 200 && answer.status < 300) {
        // The reply was accepted: the notification may come late, but it must come.
        assert.ok(stored, 'an accepted reply is stored');
        await until(async () => (await notes(ana, page, 'comment_reply')).some((n) => n.comment.excerpt.includes(tag)), 60_000,
          'the reply succeeded while the notification write failed, and the participant was never notified, not even after the fault cleared');
      } else {
        assert.ok(answer.status >= 400, `refusal status ${answer.status}`);
        assert.equal(stored, false, 'a refused reply is not stored');
      }
    } },

    { id: 'F17', name: 'F17_nobody_is_notified_about_their_own_comment_reply_or_self_mention', run: async () => {
      const { page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(ana), { body: `Opening the thread, @${ana.username} to follow up.` });
      w.ok(await w.reply(page, t.id, as(ana), `Second note by me, @${ana.username}.`), 'ana replies to her own thread');
      w.ok(await w.edit(page, t.id, t.comments[0].id, as(ana), `Edited opening, @${ana.username}.`), 'ana edits');
      w.ok(await w.resolve(page, t.id, as(ana), true), 'ana resolves');
      w.ok(await w.resolve(page, t.id, as(ana), false), 'ana reopens');
      await quiet();
      assert.deepEqual(await w.commentNotes(ana, page), [], 'Ana is not notified about her own actions or her own @mention');
      // Control: another person replying does notify her, once, and her next reply does not notify her again.
      w.ok(await w.reply(page, t.id, as(bashir), 'Bashir: noted.'), 'bashir replies');
      await until(async () => (await notes(ana, page, 'comment_reply')).length === 1, 10_000, 'control: a reply by someone else notifies Ana');
      w.ok(await w.reply(page, t.id, as(ana), 'Thanks Bashir.'), 'ana replies again');
      await until(async () => (await notes(bashir, page, 'comment_reply')).length === 1, 10_000, 'control: Bashir is notified of her reply');
      await quiet();
      assert.equal((await w.commentNotes(ana, page)).length, 1, 'Ana still holds exactly the one notification, about Bashir');
      assert.deepEqual((await w.commentNotes(bashir, page)).map((n) => n.comment.author.id), [ana.id], "Bashir holds one notification, about Ana's reply, not about his own");
    } },

    { id: 'F18', name: 'F18_mention_notifies_a_reader_but_never_a_user_who_cannot_read_the_page', run: async () => {
      const { page, people: { ana, nadia, mateo } } = await w.room({ ana: 'editor', nadia: 'viewer', mateo: 'viewer' });
      const xavier = await w.person('xavier'); // never granted anything
      await w.restrict(page);
      await w.grant(page, ana, 'editor');
      await w.grant(page, nadia, 'viewer');
      assert.equal((await w.list(page, as(mateo))).status, 404, 'precondition: Mateo cannot read the restricted page');
      assert.equal((await w.list(page, as(xavier))).status, 404, 'precondition: Xavier cannot read the restricted page');
      const tag = marker('f18');
      const t = await w.thread(page, as(ana), { body: `Please look at this, @${nadia.username} @${mateo.username} @${xavier.username} @nobody-with-this-handle ${tag}` });
      await until(async () => (await notes(nadia, page, 'comment_mention')).length === 1, 10_000, 'control: the reader is notified of the mention');
      w.ok(await w.reply(page, t.id, as(ana), `Again for @${mateo.username} and @${xavier.username}`), 'ana mentions them in a reply');
      await quiet();
      const forNadia = await notes(nadia, page, 'comment_mention');
      assert.equal(forNadia.length, 1);
      assert.ok(forNadia[0].comment.excerpt.includes(tag), 'the mention notice carries the comment start');

      for (const [label, who] of [['Mateo (space member, page restricted)', mateo], ['Xavier (no access at all)', xavier]] as const) {
        const feed = await w.http('/api/notifications', 'GET', undefined, as(who));
        assert.equal(feed.status, 200);
        assert.deepEqual(await w.commentNotes(who, page), [], `${label} is not notified`);
        assert.ok(!feed.text.includes(tag) && !feed.text.includes(page), `${label}: the feed reveals nothing about the page`);
      }
    } },

    { id: 'F19', name: 'F19_notification_of_a_deleted_comment_or_thread_disappears_and_exposes_no_text', run: async () => {
      const { page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(ana), { body: 'Is the Lisbon venue booked?' });
      const secret = marker('regretted-reply');
      const reply = w.ok(await w.reply(page, t.id, as(bashir), `Bashir: not yet. ${secret}`), 'bashir replies').thread.comments[1];
      await until(async () => (await notes(ana, page, 'comment_reply')).some((n) => n.comment.commentId === reply.id), 10_000, 'control: Ana is notified of the reply');
      w.ok(await w.remove(page, t.id, reply.id, as(bashir)), 'bashir deletes the reply');
      const feed = await w.http('/api/notifications', 'GET', undefined, as(ana));
      assert.equal(feed.status, 200, 'the feed still loads');
      assert.ok(!feed.body.items.some((n: any) => n.comment?.commentId === reply.id), 'the deleted comment has no notification');
      assert.ok(!feed.text.includes(secret), 'the feed holds no text of the deleted comment');
      assert.equal(feed.body.unread, feed.body.items.filter((n: any) => !n.readAt).length, 'the unread count matches the listed items');
      // A deleted thread (first comment deleted): the mention of Bashir goes with it.
      const secret2 = marker('deleted-thread');
      const t2 = await w.thread(page, as(ana), { body: `@${bashir.username} please confirm. ${secret2}` });
      await until(async () => (await notes(bashir, page, 'comment_mention')).length === 1, 10_000, 'control: Bashir is notified of the mention');
      w.ok(await w.remove(page, t2.id, t2.comments[0].id, as(w.admin)), 'the page admin deletes the thread');
      const feed2 = await w.http('/api/notifications', 'GET', undefined, as(bashir));
      assert.equal(feed2.status, 200);
      assert.deepEqual(await w.commentNotes(bashir, page), [], 'the notification of the deleted thread is gone');
      assert.ok(!feed2.text.includes(secret2), 'the feed holds no text of the deleted thread');
    } },
  ];
}
