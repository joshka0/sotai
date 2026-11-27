// B01-B10: POST /api/admin/access/batch (rules 108, 110, 111, 117, 118).
import assert from 'node:assert/strict';
import { type World, type Person, as, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { audit, batch, change, everyone, matrixRole, roleOf, user, ROLE, type Change } from './helpers.ts';

type Refusal = { index: number; reason: string };

const kind = (reason: string) => (/not.?found/i.test(reason) ? 'notfound' : /invalid/i.test(reason) ? 'invalid' : /forbidden/i.test(reason) ? 'forbidden' : reason);

const refusals = (body: any): { index: number; kind: string }[] => (body?.refusals as Refusal[] ?? []).map((r) => ({ index: r.index, kind: kind(r.reason) }));

/** A space with a manager who reads its audit; the admin keeps her creator grant. */
async function spaceWithManager(w: World) {
  const space = await w.space('Matrix');
  const mgr = await w.person('marta');
  await w.grant(space.id, mgr, 'manager');

  return { space, mgr };
}

const grantsOf = async (w: World, s: { space: { id: string }; mgr: Person }) => (await audit(w, s.space.id, s.mgr)).grants;

export function batchCases(w: World): Case[] {
  return [
    { id: 'B01', name: 'B01_tokens_agents_anonymous_non_admins_and_disabled_admins_cannot_submit_a_batch', run: async () => {
      const s = await spaceWithManager(w);
      const ursula = await w.person('ursula');
      const second = await w.otherAdmin('lapsed');
      const valid = [change(s.space.id, user(ursula.id), 'viewer')];
      const pat = await w.pat(w.admin, ['read', 'write']);
      const agent = await w.agent(w.admin, 'manager');
      w.ok(await w.http(`/api/users/${second.id}`, 'PATCH', { disabled: true }, as(w.admin)), 'disable the second admin');
      const before = await grantsOf(w, s);

      const attempts: [string, { cookie?: string; token?: string }][] = [
        ['anonymous', {}], ['a token of the admin', { token: pat }], ['an agent of the admin', { token: agent }],
        ['a user with no role', as(ursula)], ['the manager of the space', as(s.mgr)], ['a disabled admin', as(second)],
      ];

      for (const [label, auth] of attempts) {
        const wire = await batch(w, valid, auth);
        assert.ok([401, 403].includes(wire.status), `${label}: expected 401 or 403, got ${wire.status} ${wire.text.slice(0, 160)}`);

        if (label.includes('token') || label.includes('agent')) assert.equal(wire.status, 403, `${label}: tokens get 403`);
      }

      assert.equal(await roleOf(w, s.space.id, ursula), 'none', 'no refused batch granted a role');
      assert.deepEqual(await grantsOf(w, s), before, 'no refused batch wrote an audit entry');
    } },

    { id: 'B02', name: 'B02_an_admin_with_a_cookie_session_applies_grants_and_revokes_for_users_and_groups_as_one_batch', run: async () => {
      const s = await spaceWithManager(w);
      const [ana, ben, cleo] = [await w.person('ana'), await w.person('ben'), await w.person('cleo')];
      await w.grant(s.space.id, cleo, 'viewer');

      const wire = await batch(w, [
        change(s.space.id, user(ana.id), 'editor'), change(s.space.id, user(ben.id), 'commenter'),
        change(s.space.id, everyone, 'viewer'), change(s.space.id, user(cleo.id), 'none'),
      ]);

      assert.equal(wire.status, 200, `the batch answers 200, got ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(wire.body?.ok, true, 'the batch is accepted');
      assert.equal(await matrixRole(w, s.space.id, 'user', ana.id), 'editor');
      assert.equal(await matrixRole(w, s.space.id, 'user', ben.id), 'commenter');
      assert.equal(await matrixRole(w, s.space.id, 'group', 'everyone'), 'viewer');
      assert.equal(await matrixRole(w, s.space.id, 'user', cleo.id), 'none', 'the revoke removed the grant');
      assert.equal(await roleOf(w, s.space.id, ana), 'editor', 'the grant takes effect for the user');
      assert.equal(await roleOf(w, s.space.id, cleo), 'viewer', 'control: cleo now reads through everyone, as a viewer only');
    } },

    { id: 'B03', name: 'B03_an_empty_or_malformed_batch_is_invalid_and_writes_no_audit_entry', run: async () => {
      const s = await spaceWithManager(w);
      const before = await grantsOf(w, s);

      for (const [label, payload] of [['empty list', []], ['no list', undefined], ['not a list', 'x'], ['null', null]] as const) {
        const wire = await w.http('/api/admin/access/batch', 'POST', payload === undefined ? {} : { changes: payload }, as(w.admin));
        assert.equal(wire.status, 400, `${label}: expected 400, got ${wire.status} ${wire.text.slice(0, 160)}`);
        assert.notEqual(wire.body?.ok, true, `${label}: not accepted`);
      }

      assert.deepEqual(await grantsOf(w, s), before, 'no audit entry for refused batches');
    } },

    { id: 'B04', name: 'B04_a_batch_with_one_refused_change_applies_nothing_and_records_nothing', run: async () => {
      const s1 = await spaceWithManager(w);
      const s2 = await spaceWithManager(w);
      const ana = await w.person('ana');
      const before = [await grantsOf(w, s1), await grantsOf(w, s2)];

      for (const [label, changes] of [
        ['valid then refused', [change(s1.space.id, user(ana.id), 'viewer'), change(s2.space.id, user(ana.id), 'owner')]],
        ['refused then valid', [change(s2.space.id, user(ana.id), 'owner'), change(s1.space.id, user(ana.id), 'viewer')]],
      ] as [string, Change[]][]) {
        const wire = await batch(w, changes);
        assert.ok(wire.status === 400 || wire.body?.ok === false, `${label}: the batch is refused (got ${wire.status} ${wire.text.slice(0, 160)})`);
        assert.equal(await roleOf(w, s1.space.id, ana), 'none', `${label}: the valid change was not applied`);
        assert.equal(await matrixRole(w, s1.space.id, 'user', ana.id), 'none', `${label}: the matrix shows no grant`);
      }

      assert.deepEqual([await grantsOf(w, s1), await grantsOf(w, s2)], before, 'no audit entry in either space');
    } },

    { id: 'B05', name: 'B05_the_answer_names_every_refused_change_by_zero_based_index_with_its_reason_in_list_order', run: async () => {
      const s = await spaceWithManager(w);
      const ana = await w.person('ana');
      const page = await w.page(s.mgr.cookie, s.space.id, `Notes ${marker('b05')}`, 'x');
      const folder = w.ok(await w.http('/api/folders', 'POST', { parent: s.space.id, name: `Reports ${marker('f')}` }, as(s.mgr)), 'folder').id as string;
      const agent = w.ok(await w.http('/api/agents', 'POST', { maximum: 'viewer', scopes: null }, as(w.admin)), 'agent').id as string;

      const wire = await batch(w, [
        change(s.space.id, user(ana.id), 'viewer'),            // 0 valid
        change(s.space.id, user(ana.id), 'owner'),             // 1 invalid role
        change(s.space.id, everyone, 'commenter'),             // 2 valid
        change('no-such-space-0000', user(ana.id), 'viewer'),  // 3 missing space
        change(page, user(ana.id), 'viewer'),                  // 4 a page, not a space
        change(s.space.id, { type: 'agent', id: agent }, 'viewer'), // 5 agent recipient
        change(folder, user(ana.id), 'viewer'),                // 6 a folder, not a space
      ]);

      assert.equal(wire.body?.ok, false, `the batch is refused: ${wire.text.slice(0, 200)}`);
      assert.deepEqual(refusals(wire.body), [
        { index: 1, kind: 'invalid' }, { index: 3, kind: 'notfound' }, { index: 4, kind: 'invalid' }, { index: 5, kind: 'invalid' }, { index: 6, kind: 'invalid' },
      ], 'each refused change appears once, by zero-based index, in list order, with the reason the single command gets');
      assert.equal(await roleOf(w, s.space.id, ana), 'none', 'nothing of the batch applied');
    } },

    { id: 'B06', name: 'B06_a_batch_refuses_invalid_roles_recipients_and_resource_types_and_a_missing_space_without_detail', run: async () => {
      const s = await spaceWithManager(w);
      const ana = await w.person('ana');
      const page = await w.page(s.mgr.cookie, s.space.id, `Notes ${marker('b06')}`, 'x');

      const cases: [string, Change][] = [
        ['role owner', change(s.space.id, user(ana.id), 'owner')], ['role MANAGER', change(s.space.id, user(ana.id), 'MANAGER')],
        ['empty role', change(s.space.id, user(ana.id), '')], ['unknown user', change(s.space.id, user('no-such-user-0000'), 'viewer')],
        ['unknown group', change(s.space.id, { type: 'group', id: 'no-such-group' }, 'viewer')], ['anonymous recipient', change(s.space.id, { type: 'anonymous', id: 'anyone' }, 'viewer')],
        ['unknown recipient type', change(s.space.id, { type: 'robot', id: ana.id }, 'viewer')], ['a page as the resource', change(page, user(ana.id), 'viewer')],
        ['a missing space', change('no-such-space-0000', user(ana.id), 'viewer')],
      ];

      for (const [label, one] of cases) {
        const wire = await batch(w, [one]);
        assert.ok(wire.status === 400 || (wire.body?.ok === false && refusals(wire.body).length === 1 && refusals(wire.body)[0].index === 0), `${label}: refused at index 0 or invalid (got ${wire.status} ${wire.text.slice(0, 160)})`);
        assert.ok(!wire.text.includes(s.space.name) && !wire.text.includes(ana.name), `${label}: the refusal leaks no names`);
      }

      assert.equal(await roleOf(w, s.space.id, ana), 'none', 'no refused change applied');
      const missing = await batch(w, [change('no-such-space-0000', user(ana.id), 'viewer')]);
      assert.deepEqual(refusals(missing.body), [{ index: 0, kind: 'notfound' }], 'a missing space is not found');
    } },

    { id: 'B07', name: 'B07_each_change_is_decided_on_the_state_before_the_batch_so_an_earlier_change_neither_helps_nor_blocks_a_later_one', run: async () => {
      const s = await spaceWithManager(w);
      const [ana, ben] = [await w.person('ana'), await w.person('ben')];
      // An earlier refused change does not decide the later change for the same recipient.
      const first = await batch(w, [change(s.space.id, user(ana.id), 'owner'), change(s.space.id, user(ana.id), 'viewer')]);
      assert.deepEqual(refusals(first.body), [{ index: 0, kind: 'invalid' }], 'only the invalid change is refused');
      const second = await batch(w, [change(s.space.id, user(ben.id), 'viewer'), change(s.space.id, user(ana.id), 'owner')]);
      assert.deepEqual(refusals(second.body), [{ index: 1, kind: 'invalid' }], 'a valid earlier change does not shift or hide the refusal');
      assert.equal(await roleOf(w, s.space.id, ben), 'none', 'the valid change of a refused batch is not applied');
      // Revoking a grant that the same batch creates is decided like revoking a grant that does not exist yet.
      const alone = await w.http(`/api/nodes/${s.space.id}/grants/user/${ana.id}`, 'DELETE', undefined, as(w.admin));
      const both = await batch(w, [change(s.space.id, user(ana.id), 'editor'), change(s.space.id, user(ana.id), 'none')]);

      if (alone.status < 300) {
        assert.equal(both.body?.ok, true, `a revoke of an absent grant is accepted alone, so it is accepted after a grant in a batch (got ${both.text.slice(0, 160)})`);
        assert.equal(await matrixRole(w, s.space.id, 'user', ana.id), 'none');
      } else assert.deepEqual(refusals(both.body), [{ index: 1, kind: kind(String(alone.body?.reason ?? 'invalid')) }], 'the revoke is refused as it is alone, whatever the earlier change did');
    } },

    { id: 'B08', name: 'B08_changes_apply_in_list_order_so_the_last_change_to_one_grant_wins', run: async () => {
      const s = await spaceWithManager(w);
      const [ana, ben, cleo] = [await w.person('ana'), await w.person('ben'), await w.person('cleo')];
      await w.grant(s.space.id, cleo, 'manager');

      const wire = await batch(w, [
        change(s.space.id, user(ana.id), 'viewer'), change(s.space.id, user(ana.id), 'manager'), change(s.space.id, user(ana.id), 'editor'),
        change(s.space.id, user(ben.id), 'editor'), change(s.space.id, user(ben.id), 'none'),
        change(s.space.id, user(cleo.id), 'none'), change(s.space.id, user(cleo.id), 'commenter'),
        change(s.space.id, everyone, 'viewer'), change(s.space.id, everyone, 'commenter'),
      ]);

      assert.equal(wire.body?.ok, true, `the batch is accepted: ${wire.text.slice(0, 200)}`);
      assert.equal(await matrixRole(w, s.space.id, 'user', ana.id), 'editor', 'viewer, manager, editor ends as editor');
      assert.equal(await matrixRole(w, s.space.id, 'user', ben.id), 'none', 'editor then none ends as none');
      assert.equal(await matrixRole(w, s.space.id, 'user', cleo.id), 'commenter', 'none then commenter ends as commenter');
      assert.equal(await matrixRole(w, s.space.id, 'group', 'everyone'), 'commenter');
    } },

    { id: 'B09', name: 'B09_each_accepted_change_writes_its_own_audit_entry_on_the_space_it_changes', run: async () => {
      const s1 = await spaceWithManager(w);
      const s2 = await spaceWithManager(w);
      const [ana, ben] = [await w.person('ana'), await w.person('ben')];
      await w.grant(s1.space.id, ben, 'viewer');
      const before = [(await grantsOf(w, s1)).length, (await grantsOf(w, s2)).length];
      const wire = await batch(w, [change(s1.space.id, user(ana.id), 'editor'), change(s2.space.id, everyone, 'viewer'), change(s1.space.id, user(ben.id), 'none')]);
      assert.equal(wire.body?.ok, true, `the batch is accepted: ${wire.text.slice(0, 200)}`);
      const [a1, a2] = [await grantsOf(w, s1), await grantsOf(w, s2)];
      assert.equal(a1.length - before[0], 2, 'two entries on the first space');
      assert.equal(a2.length - before[1], 1, 'one entry on the second space');
      const fresh1 = a1.slice(0, 2);
      assert.ok(fresh1.every((e) => e.actor === w.admin.id), 'the entries name the admin');
      assert.ok(fresh1.some((e) => e.kind === 'Grant' && e.grantee === ana.id && e.role === ROLE.editor), 'the grant to ana is recorded with its role');
      assert.ok(fresh1.some((e) => e.kind === 'Revoke' && e.grantee === ben.id), 'the revoke of ben is recorded');
      assert.ok(a2[0].kind === 'Grant' && a2[0].actor === w.admin.id && a2[0].role === ROLE.viewer, 'the grant to everyone is on the second space');
      assert.ok(!a2.slice(0, 1).some((e) => e.grantee === ana.id), 'the first space entries are not in the second audit');
    } },

    { id: 'B10', name: 'B10_neither_a_batch_nor_a_single_admin_grant_reaches_agents_folders_or_pages', run: async () => {
      const s = await spaceWithManager(w);
      const ana = await w.person('ana');
      const agentBody = w.ok(await w.http('/api/agents', 'POST', { maximum: 'editor', scopes: null }, as(ana)), 'an agent of ana');
      const folder = w.ok(await w.http('/api/folders', 'POST', { parent: s.space.id, name: `Reports ${marker('f')}` }, as(s.mgr)), 'folder').id as string;
      const page = await w.page(s.mgr.cookie, s.space.id, `Notes ${marker('b10')}`, 'x');
      // The admin has no role beyond admin read on the space.
      await w.revoke(s.space.id, w.admin);
      const before = await grantsOf(w, s);

      for (const [label, one] of [['agent recipient', change(s.space.id, { type: 'agent', id: agentBody.id }, 'viewer')], ['folder target', change(folder, user(ana.id), 'viewer')], ['page target', change(page, user(ana.id), 'viewer')]] as [string, Change][]) {
        const wire = await batch(w, [one]);
        assert.ok(wire.status === 400 || wire.body?.ok === false, `${label}: refused by the batch (got ${wire.status} ${wire.text.slice(0, 160)})`);
      }

      for (const [label, node, type, who] of [['folder', folder, 'user', ana.id], ['page', page, 'user', ana.id], ['agent on the space', s.space.id, 'agent', agentBody.id]] as const) {
        const wire = await w.http(`/api/nodes/${node}/grants/${type}/${who}`, 'PUT', { role: 'viewer' }, as(w.admin));
        assert.ok([403, 404].includes(wire.status), `${label}: the admin exception does not reach it (got ${wire.status})`);
      }

      assert.equal(await roleOf(w, folder, ana), 'none', 'no folder grant');
      assert.equal(await roleOf(w, page, ana), 'none', 'no page grant');
      assert.equal(await roleOf(w, s.space.id, ana), 'none', 'no space grant');
      assert.deepEqual(await grantsOf(w, s), before, 'no audit entry for refused grants');
    } },
  ];
}
