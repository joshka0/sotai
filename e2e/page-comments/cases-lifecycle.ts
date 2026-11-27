// F20-F25: lifecycle and client behaviour.
import assert from 'node:assert/strict';
import { type World, type Thread, marker, until } from './client.ts';
import { type Case } from './evidence.ts';

const as = (p: { cookie: string }) => ({ cookie: p.cookie });

const gone = (status: number, label: string) => assert.ok(status === 404 || status === 403 || status === 410, `${label}: expected the page to be gone (404), got ${status}`);

async function trashed(w: World, pageId: string) {
  const items = w.ok(await w.http('/api/trash', 'GET', undefined, as(w.admin)), 'list trash').items as { id: string; pageId: string }[];
  const item = items.find((i) => i.pageId === pageId);
  assert.ok(item, `the page ${pageId} must be in the trash`);

  return item.id;
}

export function lifecycleCases(w: World): Case[] {
  return [
    { id: 'F20', name: 'F20_comments_of_a_trashed_page_are_not_readable_through_the_comment_api_or_notifications', run: async () => {
      const title = `Offsite plan ${marker('f20')}`;
      const { space, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const page = await w.page(w.admin.cookie, space.id, title, 'Offsite agenda and venue.\n');
      const tag = marker('f20-secret');
      const t = await w.thread(page, as(ana), { body: `Venue budget is 8,000 EUR. ${tag}` });
      w.ok(await w.reply(page, t.id, as(bashir), 'Bashir: that fits.'), 'reply');
      await until(async () => (await w.commentNotes(ana, page)).length === 1, 10_000, 'control: a notification exists before the trash');
      assert.equal((await w.list(page, as(ana))).status, 200, 'control: the comments are readable before the trash');
      w.ok(await w.http(`/api/pages/${page}`, 'DELETE', undefined, as(ana)), 'ana moves the page to the trash');

      for (const [label, who] of [['the author', ana], ['a participant', bashir], ['the instance admin', w.admin]] as const) {
        const list = await w.list(page, as(who));
        gone(list.status, `${label} lists the comments of a trashed page`);
        assert.ok(!list.text.includes(tag), `${label}: no comment text leaks from the trashed page`);
      }

      gone((await w.create(page, as(ana), { body: 'Comment on a trashed page.' })).status, 'create on a trashed page');
      gone((await w.reply(page, t.id, as(bashir), 'Reply on a trashed page.')).status, 'reply on a trashed page');
      gone((await w.edit(page, t.id, t.comments[0].id, as(ana), 'Edit on a trashed page.')).status, 'edit on a trashed page');
      gone((await w.remove(page, t.id, t.comments[0].id, as(ana))).status, 'delete on a trashed page');
      const feed = await w.http('/api/notifications', 'GET', undefined, as(ana));
      assert.deepEqual(await w.commentNotes(ana, page), [], 'the notification of a trashed page is hidden');
      assert.ok(!feed.text.includes(tag));
    } },

    { id: 'F21', name: 'F21_restoring_a_page_from_trash_brings_back_every_thread_comment_and_resolved_state', run: async () => {
      const title = `Quarterly summary ${marker('f21')}`;
      const { space, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const page = await w.page(w.admin.cookie, space.id, title, 'Quarterly summary of results.\n\nNext steps are unclear.\n');
      const open = await w.thread(page, as(ana), { body: 'Which results are final?', quote: 'Quarterly summary' });
      w.ok(await w.reply(page, open.id, as(bashir), 'Revenue is final, costs are not.'), 'reply');
      const doneT = await w.thread(page, as(bashir), { body: 'Typo in the title.', quote: 'summary of results' });
      w.ok(await w.resolve(page, doneT.id, as(ana), true), 'resolve');
      const dropped = w.ok(await w.reply(page, open.id, as(ana), 'A reply that I take back.'), 'reply to delete').thread.comments[2];
      w.ok(await w.remove(page, open.id, dropped.id, as(ana)), 'delete a reply');
      const before = await w.threads(page, as(w.admin));
      assert.equal(before.length, 2);
      w.ok(await w.http(`/api/pages/${page}`, 'DELETE', undefined, as(ana)), 'trash the page');
      gone((await w.list(page, as(ana))).status, 'while trashed');
      const restored = w.ok(await w.http(`/api/trash/${await trashed(w, page)}/restore`, 'POST', {}, as(w.admin)), 'restore');
      // A restored page may come back under a new id; its comments must follow it.
      const restoredId = String(restored.pageId);
      assert.ok(restoredId, 'the restore answers the id of the restored page');
      const after = await w.threads(restoredId, as(w.admin));
      const key = (list: Thread[]) => JSON.stringify([...list].sort((a, b) => a.id.localeCompare(b.id)));
      assert.equal(key(after), key(before), 'every thread, comment, anchor, quote, tombstone and resolved state is back unchanged');
      w.ok(await w.reply(restoredId, open.id, as(bashir), 'Works after the restore.'), 'a reply after the restore');
    } },

    { id: 'F22', name: 'F22_permanent_page_deletion_deletes_its_comment_rows', run: async () => {
      const title = `Disposable page ${marker('f22')}`;
      const { space, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const page = await w.page(w.admin.cookie, space.id, title, 'Page that will be purged.\n');
      const tag = marker('f22');
      const t = await w.thread(page, as(ana), { body: `First comment ${tag}-first` });
      w.ok(await w.reply(page, t.id, as(bashir), `Reply ${tag}-reply`), 'reply');
      assert.equal(await w.rowsWith('page_comments', tag), 2, 'control: both comment rows exist');
      assert.equal(await w.rowsWith('page_comment_threads', page), 1, 'control: the thread row exists');
      w.ok(await w.http(`/api/pages/${page}`, 'DELETE', undefined, as(ana)), 'trash the page');
      assert.equal(await w.rowsWith('page_comments', tag), 2, 'the trash keeps the comments for a restore');
      w.ok(await w.http(`/api/trash/${await trashed(w, page)}`, 'DELETE', undefined, as(w.admin)), 'purge the page');
      assert.equal(await w.rowsWith('page_comments', tag), 0, 'no comment row survives the purge');
      assert.equal(await w.rowsWith('page_comment_threads', page), 0, 'no thread row survives the purge');
      gone((await w.list(page, as(w.admin))).status, 'after the purge');
    } },

    { id: 'F23', name: 'F23_removed_user_comments_stay_and_show_former_member_with_no_name_leak', run: async () => {
      for (const mode of ['admin'] as const) {
        const { page, people: { remover, keeper } } = await w.room({ remover: 'editor', keeper: 'editor' });
        const tag = marker(`f23-${mode}`);
        const own = await w.thread(page, as(remover), { body: `Opened by the user who leaves. ${tag}-open` });
        w.ok(await w.reply(page, own.id, as(keeper), `Keeper reply ${tag}-keeper`), 'keeper replies');
        w.ok(await w.reply(page, own.id, as(remover), `Leaver reply ${tag}-leaver`), 'leaver replies');
        const other = await w.thread(page, as(keeper), { body: `Keeper thread ${tag}-other`, quote: 'Finance needs the revised travel numbers' });
        w.ok(await w.resolve(page, other.id, as(remover), true), 'the leaver resolves the keeper thread');
        const removal = await w.http(`/api/users/${remover.id}`, 'DELETE', { confirmSelfRemoval: false }, as(w.admin));
        assert.ok(removal.status >= 200 && removal.status < 300, `${mode}: removal answers 2xx, got ${removal.status} ${removal.text.slice(0, 200)}`);
        const read = await w.list(page, as(keeper));
        assert.equal(read.status, 200, `${mode}: the comments still load after the removal (no foreign-key failure)`);
        const threads = read.body.threads as Thread[];
        const mine = threads.find((t) => t.id === own.id)!;
        const theirs = threads.find((t) => t.id === other.id)!;
        assert.ok(mine && theirs, `${mode}: both threads stay`);
        assert.deepEqual(mine.comments.map((c) => c.body), [`Opened by the user who leaves. ${tag}-open`, `Keeper reply ${tag}-keeper`, `Leaver reply ${tag}-leaver`], `${mode}: no comment of the removed user was deleted`);

        for (const c of [mine.comments[0], mine.comments[2]]) {
          assert.equal(c.author.name, 'Former member', `${mode}: the removed author shows as Former member`);
          assert.ok(!c.author.username, `${mode}: the removed author has no username`);
        }

        assert.equal(mine.comments[1].author.name, keeper.name, `${mode}: other authors keep their name`);
        assert.ok(theirs.resolvedAt, `${mode}: the thread the leaver resolved stays resolved`);
        assert.equal(theirs.resolvedBy?.name, 'Former member', `${mode}: the removed resolver shows as Former member`);

        for (const leak of [remover.name, remover.email, remover.username]) assert.ok(!read.text.includes(leak), `${mode}: the response does not contain "${leak}"`);
      }
    } },

    { id: 'F25', name: 'F25_two_quick_replies_from_one_user_are_both_stored_exactly_once', run: async () => {
      const { page, people: { ana, bashir } } = await w.room({ ana: 'editor', bashir: 'editor' });
      const t = await w.thread(page, as(ana), { body: 'Who owns the launch checklist?' });
      const sent: string[] = [];

      for (let round = 0; round < 3; round++) {
        const first = `Bashir round ${round}: I take the first half. ${marker('a')}`;
        const second = `Bashir round ${round}: and Dalia takes the second. ${marker('b')}`;
        sent.push(first, second);
        const [one, two] = await Promise.all([w.reply(page, t.id, as(bashir), first), w.reply(page, t.id, as(bashir), second)]);
        assert.equal(one.status, 201, `round ${round}: first reply status ${one.status} ${one.text.slice(0, 200)}`);
        assert.equal(two.status, 201, `round ${round}: second reply status ${two.status} ${two.text.slice(0, 200)}`);
      }

      const [now] = await w.threads(page, as(ana));
      const bodies = now.comments.slice(1).map((c) => c.body);
      assert.equal(bodies.length, sent.length, 'every reply is stored, none twice');
      assert.deepEqual([...bodies].sort(), [...sent].sort(), 'the stored replies are exactly the replies sent');
      assert.equal(new Set(now.comments.map((c) => c.id)).size, now.comments.length, 'comment ids are unique');
      await until(async () => (await w.commentNotes(ana, page)).length === sent.length, 10_000, 'the creator is notified of each reply');
      await new Promise((resolve) => setTimeout(resolve, 1500));
      assert.equal((await w.commentNotes(ana, page)).length, sent.length, 'each reply notifies the creator exactly once');
    } },
  ];
}
