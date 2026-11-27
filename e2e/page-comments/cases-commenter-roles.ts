// F26-F28, F31, F32: what a commenter, a viewer and the other roles may do with comments. ADR 0021.
import assert from 'node:assert/strict';
import { type World, type Thread, type Person, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, forbidden, commenterHelpers } from './commenter-helpers.ts';

export function rolesCases(w: World): Case[] {
  const { assertNoWrites } = commenterHelpers(w);

  return [
    { id: 'F26', name: 'F26_commenter_creates_threads_replies_and_edits_and_deletes_own_comments', run: async () => {
      const { page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' });
      const tag = marker('f26');
      const theirs = await w.thread(page, as(editor), { body: `Editor opens the thread. ${tag}-editor` });
      const list = await w.list(page, as(commenter));
      assert.equal(list.status, 200);
      assert.equal(list.body.canComment, true, 'a commenter reports canComment');
      // Create: anchored and page-level.
      const anchored = await w.create(page, as(commenter), { body: `Commenter anchored. ${tag}-a`, quote: 'Q3 budget review' });
      assert.equal(anchored.status, 201, `commenter creates an anchored thread, got ${anchored.status} ${anchored.text.slice(0, 200)}`);
      const pageLevel = await w.createRaw(page, as(commenter), { body: `Commenter page-level. ${tag}-p` });
      assert.equal(pageLevel.status, 201, `commenter creates a page-level thread, got ${pageLevel.status} ${pageLevel.text.slice(0, 200)}`);
      // Reply to a thread of the editor.
      const reply = await w.reply(page, theirs.id, as(commenter), `Commenter replies. ${tag}-r`);
      assert.equal(reply.status, 201, `commenter replies, got ${reply.status} ${reply.text.slice(0, 200)}`);
      const ownReply = reply.body.thread.comments[1];
      assert.equal(ownReply.author.id, commenter.id, 'the reply is the commenter\'s');
      assert.deepEqual([ownReply.canEdit, ownReply.canDelete], [true, true], 'the commenter may change their own reply');
      // Edit own.
      const edited = w.ok(await w.edit(page, theirs.id, ownReply.id, as(commenter), `Commenter edited. ${tag}-e`), 'commenter edits own reply').thread;
      assert.equal(edited.comments[1].body, `Commenter edited. ${tag}-e`);
      assert.ok(edited.comments[1].editedAt, 'an edit sets editedAt');
      // Delete own reply: a tombstone. Delete own first comment: the thread goes.
      const afterDelete = w.ok(await w.remove(page, theirs.id, ownReply.id, as(commenter)), 'commenter deletes own reply').thread;
      assert.equal(afterDelete.comments[1].deleted, true);
      assert.equal(afterDelete.comments[1].body, '');
      const ownThread = anchored.body.thread as Thread;
      assert.equal(w.ok(await w.remove(page, ownThread.id, ownThread.comments[0].id, as(commenter)), 'commenter deletes own thread').thread, null, 'deleting the first comment deletes the thread');
      // The editor sees what is left.
      const left = await w.threads(page, as(editor));
      assert.deepEqual(left.map((t) => t.id).sort(), [theirs.id, pageLevel.body.thread.id].sort());
      assert.equal(left.find((t) => t.id === pageLevel.body.thread.id)!.comments[0].author.id, commenter.id);
      assert.equal(await w.rowsWith('page_comments', `${tag}-a`), 0, 'the deleted thread leaves no row');
    } },

    { id: 'F27', name: 'F27_commenter_cannot_resolve_or_reopen_any_thread_including_their_own', run: async () => {
      const { page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' });
      const tag = marker('f27');
      const own = w.ok(await w.create(page, as(commenter), { body: `Commenter thread. ${tag}` }), 'commenter creates a thread').thread as Thread;
      const theirs = await w.thread(page, as(editor), { body: `Editor thread. ${tag}` });
      assert.equal((await w.list(page, as(commenter))).body.canResolve, false, 'a commenter reports canResolve=false');
      forbidden((await w.resolve(page, own.id, as(commenter), true)).status, 'commenter resolves their own thread');
      forbidden((await w.resolve(page, theirs.id, as(commenter), true)).status, 'commenter resolves the editor thread');
      w.ok(await w.resolve(page, theirs.id, as(editor), true), 'control: the editor resolves');
      forbidden((await w.resolve(page, theirs.id, as(commenter), false)).status, 'commenter reopens');
      const after = await w.threads(page, as(editor));
      assert.equal(after.find((t) => t.id === own.id)!.resolvedAt, null, "the commenter's own thread is still open");
      assert.ok(after.find((t) => t.id === theirs.id)!.resolvedAt, 'the thread the editor resolved is still resolved');
      w.ok(await w.resolve(page, own.id, as(editor), true), 'control: the editor resolves the commenter thread');
    } },

    { id: 'F28', name: 'F28_viewer_cannot_create_anchored_or_page_level_threads_or_reply_and_nothing_is_stored', run: async () => {
      const { page, people: { viewer, editor } } = await w.room({ viewer: 'viewer', editor: 'editor' });
      const tag = marker('f28');
      const thread = await w.thread(page, as(editor), { body: `Editor opens. ${tag}-editor` });
      assert.equal((await w.list(page, as(viewer))).body.canComment, false, 'a viewer reports canComment=false');
      await assertNoWrites(page, as(viewer), thread, undefined, `${tag}-viewer`, 'viewer');
      const after = await w.threads(page, as(editor));
      assert.equal(after.length, 1, 'no thread was added');
      assert.equal(after[0].comments.length, 1, 'no reply was added');
      assert.equal(await w.rowsWith('page_comment_threads', page), 1, 'only the editor thread has a row');
    } },

    { id: 'F31', name: 'F31_commenter_cannot_edit_or_delete_comments_of_others_while_page_admin_deletes_but_never_edits', run: async () => {
      const { page, people: { carl, cora, editor, pilar } } = await w.room({ carl: 'commenter', cora: 'commenter', editor: 'editor', pilar: 'manager' });
      const tag = marker('f31');
      const t = await w.thread(page, as(editor), { body: `Editor opens. ${tag}-e` });
      const byCora = w.ok(await w.reply(page, t.id, as(cora), `Cora replies. ${tag}-c`), 'cora replies').thread.comments[1];
      const byEditor = t.comments[0];

      for (const [label, attempt] of [
        ['carl edits the editor comment', () => w.edit(page, t.id, byEditor.id, as(carl), 'Carl rewrites this.')],
        ['carl deletes the editor comment', () => w.remove(page, t.id, byEditor.id, as(carl))],
        ['carl edits the comment of cora', () => w.edit(page, t.id, byCora.id, as(carl), 'Carl rewrites this.')],
        ['carl deletes the comment of cora', () => w.remove(page, t.id, byCora.id, as(carl))],
        ['the editor edits the comment of cora', () => w.edit(page, t.id, byCora.id, as(editor), 'Editor rewrites this.')],
        ['the editor deletes the comment of cora', () => w.remove(page, t.id, byCora.id, as(editor))],
        ['the page admin edits the comment of cora', () => w.edit(page, t.id, byCora.id, as(pilar), 'Admin rewrites this.')],
      ] as [string, () => Promise<{ status: number }>][]) forbidden((await attempt()).status, label);
      const [now] = await w.threads(page, as(editor));
      assert.deepEqual(now.comments.map((c) => [c.body, c.deleted, c.editedAt]), [[byEditor.body, false, null], [byCora.body, false, null]], 'nothing changed');
      const seenByCarl = (await w.threads(page, as(carl)))[0];
      assert.deepEqual(seenByCarl.comments.map((c) => [c.canEdit, c.canDelete]), [[false, false], [false, false]], 'carl may change neither comment');
      const seenByCora = (await w.threads(page, as(cora)))[0];
      assert.deepEqual(seenByCora.comments.map((c) => [c.canEdit, c.canDelete]), [[false, false], [true, true]], 'cora may change only her own');
      const seenByPilar = (await w.threads(page, as(pilar)))[0];
      assert.deepEqual(seenByPilar.comments.map((c) => [c.canEdit, c.canDelete]), [[false, true], [false, true]], 'the page admin may delete, not edit');
      const gone = w.ok(await w.remove(page, t.id, byCora.id, as(pilar)), 'control: the page admin deletes the commenter comment').thread;
      assert.equal(gone.comments[1].deleted, true);
    } },

    { id: 'F32', name: 'F32_canComment_and_canResolve_match_what_the_write_routes_allow_for_every_role', run: async () => {
      const { page, people: { viewer, commenter, editor, manager } } = await w.room({ viewer: 'viewer', commenter: 'commenter', editor: 'editor', manager: 'manager' });
      const tag = marker('f32');
      const expected: [string, Person, boolean, boolean][] = [['viewer', viewer, false, false], ['commenter', commenter, true, false], ['editor', editor, true, true], ['manager', manager, true, true]];

      for (const [label, who, canComment, canResolve] of expected) {
        const list = await w.list(page, as(who));
        assert.equal(list.status, 200, `${label} lists`);
        assert.equal(list.body.canComment, canComment, `${label}: canComment`);
        assert.equal(list.body.canResolve, canResolve, `${label}: canResolve`);
        const seed = await w.thread(page, as(w.admin), { body: `Seed for ${label}. ${tag}-seed-${label}` });
        const create = await w.create(page, as(who), { body: `${label} creates. ${tag}-c-${label}` });
        assert.equal(create.status, canComment ? 201 : 403, `${label}: create must agree with canComment=${canComment}, got ${create.status}`);
        const reply = await w.reply(page, seed.id, as(who), `${label} replies. ${tag}-r-${label}`);
        assert.equal(reply.status, canComment ? 201 : 403, `${label}: reply must agree with canComment=${canComment}, got ${reply.status}`);
        const resolve = await w.resolve(page, seed.id, as(who), true);
        assert.equal(resolve.status, canResolve ? 200 : 403, `${label}: resolve must agree with canResolve=${canResolve}, got ${resolve.status}`);

        if (canResolve) assert.equal((await w.resolve(page, seed.id, as(who), false)).status, 200, `${label}: reopen must agree with canResolve`);
        assert.equal(await w.rowsWith('page_comments', `${tag}-c-${label}`), canComment ? 1 : 0, `${label}: rows stored only when allowed`);
      }
    } },
  ];
}
