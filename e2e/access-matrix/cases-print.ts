// R18: a print ticket is a credential for one redemption. Issuing it writes no
// entry; redeeming it rechecks access to every included page, writes the
// admin-read entries then, and works once.
import assert from 'node:assert/strict';
import { type World, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { room, pageIn, expectReads, expectNoReads } from './helpers.ts';

const ticketPath = (wireBody: { url: string }) => new URL(wireBody.url).pathname;

const refusedTicket = (status: number, text: string, tag: string, label: string) => {
  assert.ok([401, 403, 404, 410].includes(status), `${label}: the ticket is refused (got ${status})`);
  assert.ok(!text.includes(tag), `${label}: the refusal delivers none of the pages`);
};

export function printCases(w: World): Case[] {
  return [
    { id: 'R18', name: 'R18_a_print_ticket_of_admin_only_pages_writes_entries_at_redemption_and_not_at_issuance', run: async () => {
      const r = await room(w, 'Print');
      const tag = marker('r18a');
      const parent = await pageIn(w, r, 'Board pack', `Board pack ${tag}\n`);
      const child = await pageIn(w, r, 'Board annex', `Board annex ${tag}\n`, parent);
      await w.restrict(child, as(r.mona));
      let route = '';
      await expectNoReads(w, r, async () => {
        route = ticketPath(w.ok(await w.http(`/api/pages/${parent}/print?ticket=1&children=1`, 'GET', undefined, as(w.admin)), 'issue ticket'));
      }, 'R18 issuance');
      await expectReads(w, r, [parent, child], async () => {
        const wire = await w.http(route, 'GET');
        assert.equal(wire.status, 200, 'the ticket is redeemed');
        assert.ok(wire.text.includes(tag), 'control: the ticket delivers the pages');
      }, 'R18 redemption');
    } },

    { id: 'R18', name: 'R18_a_print_ticket_works_once_and_a_second_redemption_delivers_nothing_and_writes_no_entry', run: async () => {
      const r = await room(w, 'Print');
      const tag = marker('r18b');
      const page = await pageIn(w, r, 'Single use', `Single use ${tag}\n`);
      const route = ticketPath(w.ok(await w.http(`/api/pages/${page}/print?ticket=1`, 'GET', undefined, as(w.admin)), 'issue ticket'));
      await expectReads(w, r, [page], async () => { assert.equal((await w.http(route, 'GET')).status, 200); }, 'R18 first redemption');
      await expectNoReads(w, r, async () => {
        const again = await w.http(route, 'GET');
        refusedTicket(again.status, again.text, tag, 'R18 second redemption');
      }, 'R18 second redemption');
    } },

    { id: 'R18', name: 'R18_a_print_ticket_of_an_admin_who_lost_admin_status_before_redemption_is_refused_and_writes_no_entry', run: async () => {
      const r = await room(w, 'Print');
      const tag = marker('r18c');
      const page = await pageIn(w, r, 'Lapsed admin', `Lapsed admin ${tag}\n`);
      const second = await w.otherAdmin('printer');
      const route = ticketPath(w.ok(await w.http(`/api/pages/${page}/print?ticket=1`, 'GET', undefined, as(second)), 'second admin issues ticket'));
      w.ok(await w.http(`/api/users/${second.id}`, 'PATCH', { isAdmin: false }, as(w.admin)), 'demote the second admin');
      await expectNoReads(w, r, async () => {
        const wire = await w.http(route, 'GET');
        refusedTicket(wire.status, wire.text, tag, 'R18 demoted admin');
      }, 'R18 demoted admin');
    } },

    { id: 'R18', name: 'R18_a_print_ticket_is_refused_after_the_issuer_grant_was_revoked_and_after_one_included_page_was_closed', run: async () => {
      const r = await room(w, 'Print');
      const tag = marker('r18d');
      const reader = await w.person('reader');
      await w.grant(r.space.id, reader, 'viewer', 'user', as(r.mona));
      const handout = await pageIn(w, r, 'Handout', `Handout ${tag}\n`);
      const single = ticketPath(w.ok(await w.http(`/api/pages/${handout}/print?ticket=1`, 'GET', undefined, as(reader)), 'member issues ticket'));
      const control = await w.http(`/api/pages/${handout}/print?ticket=1`, 'GET', undefined, as(reader));
      assert.equal((await w.http(ticketPath(control.body), 'GET')).status, 200, 'control: an unrevoked member ticket is redeemed');
      await w.revoke(r.space.id, reader, 'user', as(r.mona));
      const revoked = await w.http(single, 'GET');
      refusedTicket(revoked.status, revoked.text, tag, 'R18 revoked grant');

      const member = await w.person('member');
      await w.grant(r.space.id, member, 'viewer', 'user', as(r.mona));
      const pack = await pageIn(w, r, 'Packet', `Packet ${tag}\n`);
      const annex = await pageIn(w, r, 'Packet annex', `Packet annex ${tag}\n`, pack);
      const packet = ticketPath(w.ok(await w.http(`/api/pages/${pack}/print?ticket=1&children=1`, 'GET', undefined, as(member)), 'member issues ticket with children'));
      await w.restrict(annex, as(r.mona));
      const partial = await w.http(packet, 'GET');
      refusedTicket(partial.status, partial.text, tag, 'R18 one included page closed');
    } },
  ];
}
