// F33-F35: tokens, agents, share links and public visitors. ADR 0021.
import assert from 'node:assert/strict';
import { type World, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, forbidden, commenterHelpers } from './commenter-helpers.ts';

export function credentialCases(w: World): Case[] {
  const { assertNoWrites } = commenterHelpers(w);

  return [
    { id: 'F33', name: 'F33_read_only_token_of_a_commenter_cannot_write_while_write_token_comments_but_cannot_resolve', run: async () => {
      const { page, people: { commenter, editor } } = await w.room({ commenter: 'commenter', editor: 'editor' });
      const tag = marker('f33');
      const readOnly = { token: await w.pat(commenter, ['read']) };
      const readWrite = { token: await w.pat(commenter, ['read', 'write']) };
      const base = await w.thread(page, as(editor), { body: `Editor opens. ${tag}-base` });
      const own = w.ok(await w.reply(page, base.id, as(commenter), `Commenter reply. ${tag}-own`), 'commenter replies').thread.comments[1];
      const list = await w.list(page, readOnly);
      assert.equal(list.status, 200, 'a read token reads');
      assert.equal(list.body.canComment, false, 'a read token reports canComment=false even for a commenter');
      await assertNoWrites(page, readOnly, base, own, `${tag}-ro`, 'read token');
      forbidden((await w.resolve(page, base.id, readOnly, true)).status, 'read token resolves');
      const [now] = await w.threads(page, as(editor));
      assert.equal(now.comments[1].body, `Commenter reply. ${tag}-own`);
      assert.equal(now.comments[1].deleted, false);
      // Controls.
      assert.equal((await w.list(page, readWrite)).body.canComment, true);
      assert.equal((await w.create(page, readWrite, { body: `Write token. ${tag}-rw` })).status, 201, 'a write token of a commenter creates');
      assert.equal((await w.createRaw(page, readWrite, { body: `Write token page-level. ${tag}-rwp` })).status, 201);
      assert.equal((await w.reply(page, base.id, readWrite, `Write token reply. ${tag}-rwr`)).status, 201);
      forbidden((await w.resolve(page, base.id, readWrite, true)).status, 'a write token of a commenter still cannot resolve');
    } },

    { id: 'F34', name: 'F34_agent_token_with_viewer_ceiling_cannot_comment_for_commenter_or_editor_while_higher_ceiling_can', run: async () => {
      const { page, people: { viewer, commenter, editor } } = await w.room({ viewer: 'viewer', commenter: 'commenter', editor: 'editor' });
      const tag = marker('f34');
      const base = await w.thread(page, as(editor), { body: `Editor opens. ${tag}-base` });

      for (const [label, owner] of [['commenter', commenter], ['editor', editor]] as const) {
        const agent = { token: await w.agent(owner, 'viewer') };
        assert.equal((await w.list(page, agent)).status, 200, `${label}'s viewer agent reads`);
        assert.equal((await w.list(page, agent)).body.canComment, false, `${label}'s viewer agent: canComment=false`);
        forbidden((await w.create(page, agent, { body: `Viewer agent ${tag}-${label}-1` })).status, `${label}'s viewer agent creates`);
        forbidden((await w.createRaw(page, agent, { body: `Viewer agent page-level ${tag}-${label}-2` })).status, `${label}'s viewer agent creates a page-level thread`);
        forbidden((await w.reply(page, base.id, agent, `Viewer agent reply ${tag}-${label}-3`)).status, `${label}'s viewer agent replies`);
        assert.equal(await w.rowsWith('page_comments', `${tag}-${label}`), 0, `${label}'s viewer agent stored nothing`);
      }

      // Controls: the ceiling limits and never raises.
      const cc = { token: await w.agent(commenter, 'commenter') };
      assert.equal((await w.create(page, cc, { body: `Commenter agent ${tag}-ok1` })).status, 201, 'a commenter agent of a commenter comments');
      const ec = { token: await w.agent(editor, 'commenter') };
      assert.equal((await w.reply(page, base.id, ec, `Commenter agent of an editor ${tag}-ok2`)).status, 201, 'a commenter agent of an editor comments');
      forbidden((await w.resolve(page, base.id, ec, true)).status, 'a commenter ceiling does not resolve, even for an editor');
      const vc = { token: await w.agent(viewer, 'commenter') };
      forbidden((await w.create(page, vc, { body: `Raised ceiling ${tag}-up` })).status, 'an agent never exceeds its owner: a viewer owner with a commenter agent');
      assert.equal(await w.rowsWith('page_comments', `${tag}-up`), 0);
    } },

    { id: 'F35', name: 'F35_share_link_and_public_site_visitors_cannot_comment_even_when_everyone_may', run: async () => {
      const { space, page, people: { editor } } = await w.room({ editor: 'editor' });
      const tag = marker('f35');
      const base = await w.thread(page, as(editor), { body: `Editor opens. ${tag}-base` });
      const link = w.ok(await w.http(`/api/nodes/${page}/share-links`, 'POST', {}, as(w.admin)), 'create share link');
      w.ok(await w.http(`/api/nodes/${space.id}/publication`, 'PUT', undefined, as(w.admin)), 'publish the space');

      const visit = async (when: string) => {
        const guest = `?share=${encodeURIComponent(link.token)}`;
        const n = marker(when);

        for (const [label, wire] of [
          ['share-link visitor creates', await w.http(`/api/pages/${page}/comment-threads${guest}`, 'POST', { body: `Guest ${tag}-${n}-1`, quote: 'Q3 budget review', anchor: w.wholeText })],
          ['share-link visitor creates page-level', await w.http(`/api/pages/${page}/comment-threads${guest}`, 'POST', { body: `Guest ${tag}-${n}-2` })],
          ['share-link visitor replies', await w.http(`/api/pages/${page}/comment-threads/${base.id}/comments${guest}`, 'POST', { body: `Guest ${tag}-${n}-3` })],
          ['share-link bearer visitor creates', await w.http(`/api/pages/${page}/comment-threads`, 'POST', { body: `Guest ${tag}-${n}-4` }, { token: link.token })],
          ['public visitor creates', await w.http(`/api/pages/${page}/comment-threads`, 'POST', { body: `Public ${tag}-${n}-5` })],
          ['public visitor creates page-level', await w.http(`/api/public/spaces/${space.slug}/pages/${page}/comment-threads`, 'POST', { body: `Public ${tag}-${n}-6` })],
          ['public visitor replies', await w.http(`/api/pages/${page}/comment-threads/${base.id}/comments`, 'POST', { body: `Public ${tag}-${n}-7` })],
        ] as const) {
          assert.ok(wire.status >= 400 && wire.status < 500, `${when}: ${label} must be refused, got ${wire.status}`);
        }

        assert.equal(await w.rowsWith('page_comments', `${tag}-${n}`), 0, `${when}: no visitor comment was stored`);
      };

      await visit('before-everyone');
      // Granting commenter to everyone covers active users only, not visitors.
      w.ok(await w.http(`/api/nodes/${space.id}/grants/group/everyone`, 'PUT', { role: 'commenter' }, as(w.admin)), 'grant commenter to everyone');
      await visit('with-everyone');
      assert.equal((await w.threads(page, as(editor))).length, 1, 'only the editor thread exists');
    } },
  ];
}
