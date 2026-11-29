// G1, G3, G4, G5, G6: what a run does to users and groups, seen through the SCIM
// read side and the database. The fake directory is the only input.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { found, mailOf, okRun, same, settle } from './syncUtil.ts';
import { email, type World } from './world.ts';

export function reconcileCases(w: World, _c: Ctx): Case[] {
  const f = w.fake;

  return [
    { id: 'G1', name: 'assigned users and the users of an assigned group are provisioned, nobody else is; the email falls back to the principal name only when mail is empty', run: async () => {
      await settle(w);
      const direct = ['direct-a', 'direct-b', 'direct-c'].map((l) => w.graphUser(l)); // three users: the assignment list pages
      const members = ['member-a', 'member-b', 'member-c'].map((l) => w.graphUser(l, {}, false));
      const group = f.addGroup('Wiki Team', members.map((m) => m.id)); f.assign(group.id);
      const noMail = w.graphUser('no-mail', { mail: null, userPrincipalName: 'no.mail@contoso.example' });
      const emptyMail = w.graphUser('empty-mail', { mail: '', userPrincipalName: 'empty.mail@contoso.example' });
      const both = w.graphUser('both', { userPrincipalName: 'upn.differs@contoso.example' });
      const outsider = w.graphUser('outsider', {}, false);
      const ungrouped = w.graphUser('ungrouped', {}, false); f.addGroup('Not assigned', [ungrouped.id]);
      const run = await okRun(w, 'first run');
      const users = await w.scimUsers();
      const inScope = [...direct, ...members, noMail, emptyMail, both];

      for (const g of inScope) {
        const u = found(users, g.id);
        assert.ok(u, `${g.displayName} (${g.id}) is in scope but has no synced user`);
        assert.ok(u.active, `${g.displayName} must be active`);
        assert.ok(same(u.userName, mailOf(g)), `work email of ${g.id}: ${u.userName} is not ${mailOf(g)}`);
        assert.equal(u.displayName, g.displayName);
        assert.equal((await w.entraAccounts(g.id)).length, 1, `${g.id} must have one Entra account row`);
      }

      assert.ok(same(found(users, noMail.id)!.userName, 'no.mail@contoso.example'));
      assert.ok(same(found(users, emptyMail.id)!.userName, 'empty.mail@contoso.example'));
      assert.ok(!same(found(users, both.id)!.userName, 'upn.differs@contoso.example'), 'mail wins over the principal name');

      for (const g of [outsider, ungrouped]) assert.ok(!found(users, g.id), `${g.displayName} is not assigned and must not be provisioned`);
      assert.equal(run.counts.provision, inScope.length, JSON.stringify(run.counts));
    } },

    { id: 'G6', name: 'a second run with no Graph change applies no command and writes no audit or authorization row', run: async () => {
      await settle(w);
      const g = w.graphUser('idem'); const team = f.addGroup('Idempotent team', [g.id]); f.assign(team.id);
      await okRun(w, 'run that applies');
      const before = await w.fingerprint();

      for (let i = 0; i < 2; i++) {
        const run = await okRun(w, `repeat run ${i + 1}`);
        assert.deepEqual(run.counts, {}, `repeat run ${i + 1} applied ${JSON.stringify(run.counts)}`);
        assert.deepEqual(run.refused, []);
      }

      assert.equal(await w.fingerprint(), before, 'the repeat runs changed users, accounts, audit_log or authorization_log');
    } },

    { id: 'G3', name: 'a disabled Entra account or a user removed from scope is disabled, and comes back enabled when Entra says so', run: async () => {
      await settle(w);
      const blocked = w.graphUser('blocked'), unassigned = w.graphUser('unassigned'), stays = w.graphUser('stays');
      await okRun(w, 'provision');
      const active = async (id: string) => found(await w.scimUsers(), id)?.active;
      assert.equal(await active(blocked.id), true); assert.equal(await active(unassigned.id), true);
      blocked.accountEnabled = false; f.unassign(unassigned.id);
      await okRun(w, 'disable');
      assert.equal(await active(blocked.id), false, 'accountEnabled false must disable');
      assert.equal(await active(unassigned.id), false, 'removal from scope must disable');
      assert.equal(await active(stays.id), true, 'an untouched user stays enabled');
      const loginState = await w.rows('SELECT email, disabled FROM users WHERE lower(email) = ANY($1)', [[mailOf(blocked), mailOf(unassigned)]]);
      assert.ok(loginState.length === 2 && loginState.every((r) => r.disabled), 'the users table must show both as disabled');
      blocked.accountEnabled = true; f.assign(unassigned.id);
      await okRun(w, 're-enable');
      assert.equal(await active(blocked.id), true, 'accountEnabled true again must enable');
      assert.equal(await active(unassigned.id), true, 'assigning again must enable');
    } },

    { id: 'G4', name: 'a user deleted in Entra (Graph answers 404) is deleted in the wiki; a user that is only out of scope is not', run: async () => {
      await settle(w);
      const gone = w.graphUser('deleted'), parked = w.graphUser('parked');
      await okRun(w, 'provision');
      const goneId = found(await w.scimUsers(), gone.id)!.id, parkedId = found(await w.scimUsers(), parked.id)!.id;
      f.deleteUser(gone.id); f.unassign(parked.id);
      const run = await okRun(w, 'delete');
      assert.equal(run.counts.delete, 1, JSON.stringify(run.counts));
      assert.equal(found(await w.scimUsers(), gone.id), undefined, 'the deleted user must leave the synced users');
      assert.equal((await w.http(`/scim/v2/Users/${goneId}`, 'GET', undefined, { token: 'entra-gate-scim-fixture-token' })).status, 404, 'SCIM must answer 404 for the deleted user');
      const parkedRow = found(await w.scimUsers(), parked.id);
      assert.ok(parkedRow, 'the user who only left the scope must still exist');
      assert.equal(parkedRow.active, false);
      assert.equal(await w.count('SELECT count(*) n FROM users WHERE id = $1 AND disabled', [parkedId]), 1);
    } },

    { id: 'G5', name: 'a synced group follows the assigned group: name, members (nested ones too), deletion; a nested group is not synced', run: async () => {
      await settle(w);
      const [a, b, c, d] = ['ga', 'gb', 'gc', 'gd'].map((l) => w.graphUser(l, {}, false));
      const nested = f.addGroup('Nested helpers', [c.id]);
      const team = f.addGroup('Docs Team', [a.id, b.id, nested.id]); f.assign(team.id);
      const localKey = `local-${email('grp').slice(0, 14)}`;
      w.ok(await w.http('/api/groups', 'POST', { key: localKey, name: 'Local review group' }, { cookie: w.admin.cookie }), 'local group');
      await okRun(w, 'create');
      const synced = async () => (await w.scimGroups()).filter((g) => g.id === team.id || g.displayName === team.displayName || g.displayName === 'Docs Team 2');
      const idOf = async (oid: string) => found(await w.scimUsers(), oid)!.id;
      let groups = await synced();
      assert.equal(groups.length, 1, `one synced group expected, got ${groups.length}`);
      assert.deepEqual((groups[0].members ?? []).map((m) => m.value).sort(), (await Promise.all([a, b, c].map((u) => idOf(u.id)))).sort(), 'members include the user of the nested group');
      assert.ok(!(await w.scimGroups()).some((g) => g.displayName === 'Nested helpers'), 'a nested group must not become a synced group');
      team.displayName = 'Docs Team 2'; team.members = [a.id, d.id, nested.id]; d.accountEnabled = true; f.assign(d.id);
      await okRun(w, 'rename and members');
      groups = await synced();
      assert.equal(groups.length, 1); assert.equal(groups[0].displayName, 'Docs Team 2');
      assert.deepEqual((groups[0].members ?? []).map((m) => m.value).sort(), (await Promise.all([a, d, c].map((u) => idOf(u.id)))).sort(), 'members follow Graph');
      nested.members = []; // the nested group empties: its user leaves the assigned group
      await okRun(w, 'nested empties');
      assert.deepEqual(((await synced())[0].members ?? []).map((m) => m.value).sort(), (await Promise.all([a, d].map((u) => idOf(u.id)))).sort());
      f.deleteGroup(team.id);
      await okRun(w, 'delete group');
      assert.equal((await synced()).length, 0, 'an unassigned or deleted group must be deleted');
      assert.equal((await w.http(`/api/groups/${localKey}`, 'GET', undefined, { cookie: w.admin.cookie })).status, 200, 'a local group must survive the runs');
    } },
  ];
}
