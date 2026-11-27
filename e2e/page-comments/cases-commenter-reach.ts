// F29, F30, F36: where the commenter right reaches, and when it stops. ADR 0021.
import assert from 'node:assert/strict';
import { type World, type Thread, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, forbidden, refused, PAGE_TEXT, commenterHelpers } from './commenter-helpers.ts';

export function reachCases(w: World): Case[] {
  const { assertNoWrites } = commenterHelpers(w);

  return [
    { id: 'F29', name: 'F29_space_commenter_grant_reaches_its_pages_but_not_restricted_pages_folders_or_other_spaces', run: async () => {
      const { space, page, people: { cora } } = await w.room({ cora: 'commenter' });
      const tag = marker('f29');
      const ok = await w.create(page, as(cora), { body: `Inherited from the space. ${tag}-ok` });
      assert.equal(ok.status, 201, `control: a space commenter comments on a page of the space, got ${ok.status}`);
      // A restricted page below the space, no grant of its own.
      const locked = await w.page(w.admin.cookie, space.id, `Hiring plan ${tag}`, PAGE_TEXT);
      await w.restrict(locked);
      refused((await w.list(locked, as(cora))).status, 'cora reads the restricted page');
      refused((await w.create(locked, as(cora), { body: `Restricted page ${tag}-page` })).status, 'cora comments on the restricted page');
      refused((await w.createRaw(locked, as(cora), { body: `Restricted page-level ${tag}-page` })).status, 'cora page-level comments on the restricted page');
      // A page below a restricted folder.
      const folder = String(w.ok(await w.setup('/api/folders', 'POST', { parent: space.id, name: `Finance ${tag}` }, { cookie: w.admin.cookie }), 'create folder').id);
      await w.restrict(folder);
      const below = await w.page(w.admin.cookie, folder, `Payroll ${tag}`, PAGE_TEXT);
      refused((await w.list(below, as(cora))).status, 'cora reads a page below the restricted folder');
      refused((await w.create(below, as(cora), { body: `Restricted folder ${tag}-folder` })).status, 'cora comments below the restricted folder');
      // Another space without any grant.
      const other = await w.room({});
      refused((await w.create(other.page, as(cora), { body: `Other space ${tag}-other` })).status, 'cora comments in a space without a grant');

      for (const t of ['-page', '-folder', '-other']) assert.equal(await w.rowsWith('page_comments', `${tag}${t}`), 0, `no row for ${t}`);
      // Control: a grant of its own on the restricted page opens it.
      await w.grant(locked, cora, 'commenter');
      assert.equal((await w.create(locked, as(cora), { body: `Own grant ${tag}-own` })).status, 201, 'a commenter grant on the restricted page itself works');
    } },

    { id: 'F30', name: 'F30_everyone_commenter_grant_lets_active_users_comment_but_not_disabled_removed_or_anonymous', run: async () => {
      const space = await w.space();
      const page = await w.page(w.admin.cookie, space.id, `Handbook ${marker('f30')}`, PAGE_TEXT);
      const tag = marker('f30');
      const active = await w.person('active');
      const disabled = await w.person('disabled');
      const removed = await w.person('removed');
      const disabledToken = { token: await w.pat(disabled, ['read', 'write']) };
      const removedToken = { token: await w.pat(removed, ['read', 'write']) };
      refused((await w.create(page, as(active), { body: `Before the grant ${tag}-before` })).status, 'a user with no grant');
      w.ok(await w.http(`/api/nodes/${space.id}/grants/group/everyone`, 'PUT', { role: 'commenter' }, as(w.admin)), 'grant commenter to everyone');
      const list = await w.list(page, as(active));
      assert.equal(list.status, 200);
      assert.equal(list.body.canComment, true, 'an active user reports canComment through everyone');
      assert.equal(list.body.canResolve, false, 'everyone-commenter does not resolve');
      const t = await w.create(page, as(active), { body: `Through everyone ${tag}-active` });
      assert.equal(t.status, 201, `an active user comments through the everyone grant, got ${t.status} ${t.text.slice(0, 200)}`);
      forbidden((await w.resolve(page, t.body.thread.id, as(active), true)).status, 'an everyone-commenter resolves');
      // Control for the tokens: both hold the right while active.
      assert.equal((await w.create(page, disabledToken, { body: `Before disabling ${tag}-live` })).status, 201, 'control: the token of an active user comments');
      // A disabled user, by cookie and by a token issued earlier.
      w.ok(await w.http(`/api/users/${disabled.id}`, 'PATCH', { disabled: true }, as(w.admin)), 'admin disables the user');
      refused((await w.create(page, as(disabled), { body: `Disabled cookie ${tag}-dis1` })).status, 'a disabled user by cookie');
      refused((await w.create(page, disabledToken, { body: `Disabled token ${tag}-dis2` })).status, 'a disabled user by token');
      refused((await w.reply(page, t.body.thread.id, disabledToken, `Disabled reply ${tag}-dis3`)).status, 'a disabled user replies by token');
      // A removed user.
      assert.equal((await w.create(page, removedToken, { body: `Before removal ${tag}-live2` })).status, 201, 'control: the token of a user before removal comments');
      const removal = await w.http(`/api/users/${removed.id}`, 'DELETE', { confirmSelfRemoval: false }, as(w.admin));
      assert.ok(removal.status >= 200 && removal.status < 300, `admin removes the user, got ${removal.status}`);
      refused((await w.create(page, as(removed), { body: `Removed cookie ${tag}-rem1` })).status, 'a removed user by cookie');
      refused((await w.create(page, removedToken, { body: `Removed token ${tag}-rem2` })).status, 'a removed user by token');
      // Anonymous visitors are not "everyone".
      refused((await w.create(page, {}, { body: `Anonymous ${tag}-anon` })).status, 'an anonymous visitor');

      for (const s of ['dis1', 'dis2', 'dis3', 'rem1', 'rem2', 'anon']) assert.equal(await w.rowsWith('page_comments', `${tag}-${s}`), 0, `no row for ${s}`);
      // Another space is not reached by the grant.
      const other = await w.room({});
      refused((await w.create(other.page, as(active), { body: `Other space ${tag}-other` })).status, 'the grant of one space does not reach another');
      // Revoking the grant takes the right back at once.
      await w.revoke(space.id, 'group', 'everyone');
      refused((await w.create(page, as(active), { body: `After revoke ${tag}-after` })).status, 'an active user after the everyone grant is revoked');
      assert.equal(await w.rowsWith('page_comments', `${tag}-after`), 0);
    } },

    { id: 'F36', name: 'F36_lowering_commenter_to_viewer_or_revoking_the_grant_stops_the_next_comment_write', run: async () => {
      const { space, page, people: { lena, rudi } } = await w.room({ lena: 'commenter', rudi: 'commenter' });
      const tag = marker('f36');
      const lenaToken = { token: await w.pat(lena, ['read', 'write']) };
      const t = w.ok(await w.create(page, as(lena), { body: `Lena opens. ${tag}-open` }), 'lena creates while commenter').thread as Thread;
      const own = w.ok(await w.reply(page, t.id, as(lena), `Lena replies. ${tag}-reply`), 'lena replies while commenter').thread.comments[1];
      await w.grant(space.id, lena, 'viewer');
      const list = await w.list(page, as(lena));
      assert.equal(list.status, 200, 'a viewer still reads');
      assert.equal(list.body.canComment, false, 'the next list says canComment=false');
      await assertNoWrites(page, as(lena), t, own, `${tag}-cookie`, 'lowered commenter (session)');
      await assertNoWrites(page, lenaToken, t, own, `${tag}-token`, 'lowered commenter (token)');
      const [now] = await w.threads(page, as(w.admin));
      assert.deepEqual(now.comments.map((c) => [c.deleted, c.editedAt]), [[false, null], [false, null]], 'the comments of the lowered user are untouched');
      // Control: raising the role again restores the write.
      await w.grant(space.id, lena, 'commenter');
      assert.equal((await w.reply(page, t.id, as(lena), `Lena is back. ${tag}-back`)).status, 201, 'control: the same session comments again after the raise');
      // Revoking the grant removes the right as well.
      const t2 = w.ok(await w.create(page, as(rudi), { body: `Rudi opens. ${tag}-rudi` }), 'rudi creates while commenter').thread as Thread;
      await w.revoke(space.id, 'user', rudi.id);
      refused((await w.reply(page, t2.id, as(rudi), `Rudi after revoke. ${tag}-gone`)).status, 'a user whose grant was revoked');
      refused((await w.create(page, as(rudi), { body: `Rudi after revoke. ${tag}-gone2` })).status, 'a user whose grant was revoked starts a thread');
      assert.equal(await w.rowsWith('page_comments', `${tag}-gone`), 0);
    } },
  ];
}
