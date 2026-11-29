// R01-R07: who reads, when an entry is written, and what the entry says (rules 105 to 107, 112, 114).
import assert from 'node:assert/strict';
import { type World, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { room, pageIn, audit, expectReads, expectNoReads, open, refused } from './helpers.ts';

const quiet = (ms = 1500) => new Promise((resolve) => setTimeout(resolve, ms));

export function readAuditCases(w: World): Case[] {
  return [
    { id: 'R01', name: 'R01_an_admin_opening_a_restricted_page_through_admin_read_writes_one_entry_with_actor_time_and_page', run: async () => {
      const r = await room(w);
      const tag = marker('r01');
      const page = await pageIn(w, r, 'Salary bands', `Salary bands ${tag}\n`);
      await w.restrict(page, as(r.mona));
      await expectReads(w, r, [page], () => open(w, `/api/pages/${page}`, [tag], 'R01 admin opens the page'), 'R01');
      const trail = await audit(w, r.space.id, r.mona);
      assert.equal(trail.reads.length, 1, 'the entry is on the audit of the space of the page');
    } },

    { id: 'R02', name: 'R02_an_admin_starting_a_live_session_writes_one_entry_per_session_and_a_refresh_writes_none', run: async () => {
      const r = await room(w);
      const tag = marker('r02');
      const page = await pageIn(w, r, 'Live minutes', `Live minutes ${tag}\n`);
      let first: Awaited<ReturnType<World['connect']>> | undefined;
      await expectReads(w, r, [page], async () => { first = await w.connect(page, w.admin); }, 'R02 first session');
      assert.ok(first!.text.includes(tag), 'control: the live session delivers the page text');
      // A role change in the space makes the server recheck every open session: that is a refresh, not a read.
      const edgar = await w.person('edgar');
      await expectNoReads(w, r, async () => {
        await w.grant(r.space.id, edgar, 'viewer', 'user', as(r.mona));
        await w.revoke(r.space.id, edgar, 'user', as(r.mona));
        await quiet();
      }, 'R02 live session refresh');
      await expectReads(w, r, [page], async () => { await w.connect(page, w.admin); }, 'R02 second session');
    } },

    { id: 'R04', name: 'R04_lists_search_backlinks_counts_and_graphs_show_a_restricted_page_to_an_admin_and_write_no_entry', run: async () => {
      const r = await room(w);
      const tag = marker('r04');
      const target = await pageIn(w, r, 'Hiring plan', `Hiring plan ${tag}\n`);
      await w.restrict(target, as(r.mona));
      const linker = await pageIn(w, r, 'Org notes', `See [[${(await w.http(`/api/pages/${target}`, 'GET', undefined, as(r.mona))).body.title}]] ${tag}\n`);
      const { slug } = r.space;
      const live = await w.connect(target, w.admin); // the session itself is a read; the checks below start after it
      assert.ok(live.text.includes(tag));

      const lists: [string, boolean][] = [
        [`/api/spaces/${slug}/tree`, true], [`/api/search?q=${encodeURIComponent(tag)}`, true], [`/api/pages/${target}/backlinks`, false],
        [`/api/pages/${target}/graph`, false], [`/api/pages/${target}/subtree`, false], [`/api/pages/${target}/history`, false],
        [`/api/spaces/${slug}/files`, false], [`/api/spaces/${slug}/graph`, false], ['/api/nodes?type=page', true], [`/api/nodes/${target}`, true],
        ['/api/spaces', false], ['/api/admin/spaces', false], ['/api/space-directory', false], ['/api/admin/access/matrix', false],
      ];

      await expectNoReads(w, r, async () => {
        for (const [route, shows] of lists) {
          const wire = await w.http(route, 'GET', undefined, as(w.admin));
          assert.equal(wire.status, 200, `${route} answers 200, got ${wire.status}`);

          if (shows) assert.ok(wire.text.includes(target), `control: ${route} shows the restricted page to the admin`);
        }

        const preview = await w.http(`/api/spaces/${slug}/base/preview`, 'POST', { source: 'views:\n  - type: table\n    name: All\n' }, as(w.admin));
        assert.equal(preview.status, 200, 'the base preview answers');
        assert.ok(preview.text.includes(linker) || preview.text.includes(target), 'control: the base preview lists pages');
      }, 'R04 lists');
    } },

    { id: 'R05', name: 'R05_a_disabled_admin_an_agent_of_an_admin_and_a_non_admin_get_no_admin_read_and_write_no_entry', run: async () => {
      const r = await room(w);
      const tag = marker('r05');
      const page = await pageIn(w, r, 'Board minutes', `Board minutes ${tag}\n`);
      const outsider = await w.person('outsider');
      const demoted = await w.otherAdmin('lapsed');
      assert.equal((await w.http(`/api/pages/${page}`, 'GET', undefined, as(demoted))).status, 200, 'control: an active second admin reads');
      const agent = await w.agent(w.admin, 'manager');
      await expectNoReads(w, r, async () => {
        refused(await w.http(`/api/pages/${page}`, 'GET', undefined, as(outsider)), 'a user with no grant opens the page', tag);
        refused(await w.http(`/api/pages/${page}`, 'GET', undefined, { token: agent }), 'an agent of the admin opens the page', tag);
        refused(await w.http(`/api/pages/${page}/export.md`, 'GET', undefined, { token: agent }), 'an agent of the admin exports the page', tag);
        refused(await w.http(`/api/pages/${page}/properties`, 'GET', undefined, { token: agent }), 'an agent of the admin reads properties', tag);
        w.ok(await w.http(`/api/users/${demoted.id}`, 'PATCH', { disabled: true }, as(w.admin)), 'disable the second admin');
        refused(await w.http(`/api/pages/${page}`, 'GET', undefined, as(demoted)), 'a disabled admin opens the page', tag);
        const live = await w.tryConnect(page, demoted);
        assert.notEqual(live.status, 101, 'a disabled admin cannot start a live session');
        const noGrant = await w.tryConnect(page, outsider);
        assert.notEqual(noGrant.status, 101, 'a user with no grant cannot start a live session');
      }, 'R05 refused readers');
    } },

    { id: 'R06', name: 'R06_an_active_admin_opens_a_restricted_page_in_a_space_without_a_manager_and_the_entry_is_kept', run: async () => {
      const r = await room(w);
      const tag = marker('r06');
      const page = await pageIn(w, r, 'Legal hold', `Legal hold ${tag}\n`);
      await w.restrict(page, as(r.mona));
      // Rule 108: the instance admin removes the last manager.
      await w.revoke(r.space.id, r.mona);
      assert.equal((await w.http(`/api/nodes/${r.space.id}/audit`, 'GET', undefined, as(r.mona))).body?.entries?.length ?? 0, 0, 'control: nobody manages the space any more');
      const before = await w.auditRowCount(r.space.id);
      await open(w, `/api/pages/${page}`, [tag], 'R06 admin opens');
      assert.equal(await w.auditRowCount(r.space.id) - before, 1, 'the open of a restricted page in an unmanaged space wrote one audit row on the space');
      // A manager appointed later reads the entry (rule 107).
      await w.grant(r.space.id, r.mona, 'manager');
      const trail = await audit(w, r.space.id, r.mona);
      assert.deepEqual(trail.reads.map((e) => e.resource), [page], 'the new manager reads the earlier admin read');
    } },

    { id: 'R07', name: 'R07_each_admin_read_entry_names_its_reader_and_page_once_and_only_managers_read_it', run: async () => {
      const r = await room(w);
      const tagA = marker('r07a');
      const tagB = marker('r07b');
      const pageA = await pageIn(w, r, 'Plan A', `Plan A ${tagA}\n`);
      const pageB = await pageIn(w, r, 'Plan B', `Plan B ${tagB}\n`);
      const second = await w.otherAdmin('second');
      const editor = await w.person('edgar');
      await w.grant(r.space.id, editor, 'editor', 'user', as(r.mona));
      await open(w, `/api/pages/${pageA}`, [tagA], 'first admin');
      await open(w, `/api/pages/${pageB}`, [tagB], 'second admin', second);
      const trail = await audit(w, r.space.id, r.mona);
      const pairs = trail.reads.map((e) => `${e.actor === w.admin.id ? 'first' : e.actor === second.id ? 'second' : e.actor}:${e.resource === pageA ? 'A' : e.resource === pageB ? 'B' : e.resource}`).sort();
      assert.deepEqual(pairs, ['first:A', 'second:B'], 'one entry per read, with the reader and the page it belongs to');
      const asEditor = await audit(w, r.space.id, editor);
      assert.deepEqual(asEditor.reads, [], 'an editor who does not manage the space does not see admin-read entries');
      // Eight opens at the same time give eight entries: none lost, none doubled.
      await expectReads(w, r, Array(8).fill(pageA), async () => {
        const answers = await Promise.all(Array.from({ length: 8 }, () => w.http(`/api/pages/${pageA}`, 'GET', undefined, as(w.admin))));

        for (const a of answers) assert.equal(a.status, 200);
      }, 'R07 parallel opens');
      // A read that fails writes nothing.
      await expectNoReads(w, r, async () => {
        const missing = await w.http('/api/pages/01NOSUCHPAGE000000000000', 'GET', undefined, as(w.admin));
        assert.ok(missing.status >= 400 && missing.status < 500, `a missing page answers 4xx, got ${missing.status}`);
      }, 'R07 failed read');
    } },
  ];
}
