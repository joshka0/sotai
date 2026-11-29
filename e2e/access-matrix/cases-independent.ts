// R03, R13: a read that a grant, publication, a share link or a public site allows
// on its own writes no admin-read entry, also when an instance admin makes it
// (rules 107 and 115). A page that none of these opens still writes one.
import assert from 'node:assert/strict';
import { type World, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { room, pageIn, expectReads, expectNoReads, open } from './helpers.ts';

export function independentCases(w: World): Case[] {
  return [
    { id: 'R03', name: 'R03_an_admin_with_a_user_grant_a_group_grant_or_a_published_page_writes_no_entry_and_a_restricted_page_still_writes_one', run: async () => {
      // A user grant on the space.
      const user = await room(w, 'Granted');
      const tag = marker('r03');
      const open1 = await pageIn(w, user, 'Open page', `Open page ${tag}\n`);
      const closed1 = await pageIn(w, user, 'Closed page', `Closed page ${tag}\n`);
      await w.restrict(closed1, as(user.mona));
      await w.grant(user.space.id, w.admin, 'viewer', 'user', as(user.mona));
      await expectNoReads(w, user, async () => {
        await open(w, `/api/pages/${open1}`, [tag], 'user grant');
        await open(w, `/api/pages/${open1}/export.md`, [tag], 'user grant export');
        await w.connect(open1, w.admin);
      }, 'R03 user grant');
      await expectReads(w, user, [closed1], () => open(w, `/api/pages/${closed1}`, [tag], 'restricted page'), 'R03 restricted page next to a grant');
      // A group grant: the admin is a member of the group.
      const group = await room(w, 'Group');
      const key = `finance-${marker('g')}`;
      w.ok(await w.http('/api/groups', 'POST', { key, name: 'Finance team' }, as(w.admin)), 'create group');
      w.ok(await w.http(`/api/groups/${key}/managers/${w.admin.id}`, 'PUT', {}, as(w.admin)), 'appoint the admin group manager');
      w.ok(await w.http(`/api/groups/${key}/members/user/${w.admin.id}`, 'PUT', {}, as(w.admin)), 'add the admin to the group');
      const page2 = await pageIn(w, group, 'Group page', `Group page ${tag}\n`);
      await w.grant(group.space.id, { id: key }, 'viewer', 'group', as(group.mona));
      await expectNoReads(w, group, () => open(w, `/api/pages/${page2}`, [tag], 'group grant'), 'R03 group grant');
      // Publication of the page.
      const pub = await room(w, 'Published');
      const page3 = await pageIn(w, pub, 'Press page', `Press page ${tag}\n`);
      const draft = await pageIn(w, pub, 'Draft page', `Draft page ${tag}\n`);
      await w.restrict(draft, as(pub.mona));
      w.ok(await w.http(`/api/nodes/${pub.space.id}/publication`, 'PUT', undefined, as(pub.mona)), 'publish the space');
      await expectNoReads(w, pub, () => open(w, `/api/pages/${page3}`, [tag], 'publication'), 'R03 publication');
      await expectReads(w, pub, [draft], () => open(w, `/api/pages/${draft}`, [tag], 'draft next to publication'), 'R03 unpublished page of a published space');
    } },

    { id: 'R13', name: 'R13_public_site_share_link_and_print_ticket_reads_of_a_page_open_by_publication_or_link_write_no_entry', run: async () => {
      const r = await room(w, 'Public');
      const tag = marker('r13');
      const published = await pageIn(w, r, 'Public page', `Public page ${tag}\n`);
      const linked = await pageIn(w, r, 'Linked page', `Linked page ${tag}\n`);
      await w.restrict(linked, as(r.mona));
      w.ok(await w.http(`/api/nodes/${r.space.id}/publication`, 'PUT', undefined, as(r.mona)), 'publish the space');
      w.ok(await w.http(`/api/spaces/${r.space.slug}/public-settings`, 'PUT', { subdomain: null, domain: null, allowDownload: true, allowAssistant: false }, as(r.mona)), 'allow downloads');
      const link = w.ok(await w.http(`/api/nodes/${linked}/share-links`, 'POST', {}, as(r.mona)), 'share link').token as string;
      const slug = r.space.slug;
      await expectNoReads(w, r, async () => {
        for (const route of [`/api/public/spaces/${slug}/pages/${published}`, `/api/public/spaces/${slug}/pages/${published}/embed`, `/api/public/spaces/${slug}/pages/${published}/export.md`, `/api/public/spaces/${slug}/pages/${published}/export.docx`]) {
          const wire = await w.http(route, 'GET', undefined, as(w.admin));
          assert.equal(wire.status, 200, `${route} answers 200, got ${wire.status}`);
        }

        const asPublic = await w.http(`/api/public/spaces/${slug}/pages/${published}`, 'GET', undefined, as(w.admin));
        assert.ok(asPublic.text.includes(tag), 'control: the public site delivers the page text');

        for (const route of [`/api/share/${link}`, `/share/${link}.md`]) {
          const wire = await w.http(route, 'GET', undefined, as(w.admin));
          assert.equal(wire.status, 200, `${route} answers 200, got ${wire.status}`);
          assert.ok(wire.text.includes(tag), `control: ${route} delivers the shared page`);
        }

        await w.connect(published, w.admin);
        // A print ticket of a published page: the page opens by publication, not by admin read.
        const ticket = w.ok(await w.http(`/api/pages/${published}/print?ticket=1`, 'GET', undefined, as(w.admin)), 'issue ticket').url as string;
        const redeemed = await w.http(new URL(ticket).pathname, 'GET');
        assert.equal(redeemed.status, 200, 'the ticket of a published page is redeemed');
        assert.ok(redeemed.text.includes(tag), 'control: the ticket delivers the page');
      }, 'R13 independent access');
      // Contrast: the same admin on the restricted page by session needs admin read and is logged.
      await expectReads(w, r, [linked], () => open(w, `/api/pages/${linked}`, [tag], 'restricted page'), 'R13 same admin on the unpublished page');
    } },
  ];
}
