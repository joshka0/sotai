// R1, R4, R5, R7: fixes of the first review round, seen through the SCIM read side and the database.
// R1: the fake Graph refuses what Graph refuses, and a run still reads every page of a group.
// R4: a group that returns after an unassignment is a new group. R5: an admin's disable wins. R7: convert applies the profile.

import assert from 'node:assert/strict';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import type { Ctx } from './types.ts';
import { APP_ID } from './fakeEntra.ts';
import { graphGet, graphToken } from './graphRaw.ts';
import { found, mailOf, okRun, settle } from './syncUtil.ts';
import { SCIM_TOKEN } from './stack.ts';
import { email, type World } from './world.ts';

const USER_FIELDS = '$select=id,displayName,mail,userPrincipalName,accountEnabled';

const GROUP_SCHEMA = 'urn:ietf:params:scim:schemas:core:2.0:Group';

export function fixCases(w: World, _c: Ctx): Case[] {
  const f = w.fake;

  const identity = (u: { id: string; mail: string | null; userPrincipalName: string; displayName: string | null }) => ({
    email: mailOf(u as never),
    oid: u.id,
    name: u.displayName ?? 'Person',
  });

  const spacesOf = async (u: Parameters<typeof identity>[0]) => {
    const signIn = await w.ssoHttp(identity(u));

    if (!signIn.user) return undefined; // not allowed in

    return (w.ok(await w.http('/api/spaces', 'GET', undefined, { cookie: signIn.cookie }), 'spaces').spaces as { slug: string }[]).map((s) => s.slug);
  };

  const scimIds = async (users: { id: string }[]) => {
    const all = await w.scimUsers();

    return users.map((u) => found(all, u.id)!.id).sort();
  };

  const members = async (key: string) => ((await w.scimGroups()).find((g) => g.id === key)?.members ?? []).map((m) => m.value).sort();

  return [
    {
      id: 'R1',
      name: 'the fake Graph answers 400 Request_UnsupportedQuery to an OData cast without $count=true and ConsistencyLevel: eventual (every page) and to unsupported appRoleAssignedTo parameters; a run still reads every page',
      run: async () => {
        await settle(w);
        const people = [1, 2, 3, 4, 5].map((n) => w.graphUser(`paged-${n}`, {}, false));

        const team = f.addGroup(
          'Paged team',
          people.map((p) => p.id),
        );

        f.assign(team.id);
        const token = await graphToken();
        const cast = `/groups/${team.id}/transitiveMembers/microsoft.graph.user`;

        const refused = async (what: string, route: string, headers?: Record<string, string>) => {
          const wire = await graphGet(token, route, headers);
          assert.equal(wire.status, 400, `${what}: status ${wire.status}`);
          assert.equal(wire.body?.error?.code, 'Request_UnsupportedQuery', `${what}: ${JSON.stringify(wire.body)}`);
        };

        const eventual = { ConsistencyLevel: 'eventual' };
        // The request that the product sent before the fix (7aad6f33): no $count, no header.
        await refused('the old request', `${cast}?${USER_FIELDS}&$top=999`);
        await refused('$count without the header', `${cast}?$count=true&${USER_FIELDS}`);
        await refused('the header without $count', `${cast}?${USER_FIELDS}`, eventual);
        await refused('the wrong consistency level', `${cast}?$count=true`, { ConsistencyLevel: 'strong' });
        const first = await graphGet(token, `${cast}?$count=true&${USER_FIELDS}&$top=999`, eventual);
        assert.equal(first.status, 200, `control: the documented request is accepted: ${JSON.stringify(first.body)}`);
        assert.equal(first.body.value.length, 2, 'control: the fake pages two items at a time');
        const next: string = first.body['@odata.nextLink'];
        assert.ok(next, 'control: a second page exists');
        await refused('the second page without the header', next);
        assert.equal((await graphGet(token, next, eventual)).status, 200, 'control: the second page with the header');
        // appRoleAssignedTo supports $select and $filter only.
        const assigned = `/servicePrincipals/${(await graphGet(token, `/servicePrincipals(appId='${APP_ID}')`)).body.id}/appRoleAssignedTo`;

        for (const query of ['$top=5', '$count=true', '$orderby=principalDisplayName', '$expand=resource', '$search="a"'])
          await refused(`appRoleAssignedTo ${query}`, `${assigned}?${query}`, eventual);
        assert.equal((await graphGet(token, `${assigned}?$select=principalId,principalType`)).status, 200, 'control: $select is allowed on appRoleAssignedTo');

        const mark = f.mark();
        const run = await okRun(w, 'run over a paged group');
        assert.equal(run.counts.provision, people.length, JSON.stringify(run.counts));
        const reads = f.since(mark, /transitiveMembers/).filter((r) => r.method === 'GET');
        assert.ok(reads.length >= 3, `a group of five pages three times, saw ${reads.length} reads`);
        assert.deepEqual([...new Set(reads.map((r) => r.status))], [200], 'every read of the members was accepted by the fake');
        assert.deepEqual(
          [...new Set(f.since(mark, /appRoleAssignedTo/).map((r) => r.status))],
          [200],
          'every read of the assignments was accepted by the fake',
        );
        note(`${reads.length} member reads, all 200; 8 requests refused with Request_UnsupportedQuery`);
      },
    },

    {
      id: 'R4',
      name: 'a synced group that is unassigned and assigned again is a new group with its members; its old space roles do not return; a second run applies nothing',
      run: async () => {
        await settle(w);
        const [u1, u2] = ['board-a', 'board-b'].map((l) => w.graphUser(l)); // assigned directly too: they stay enabled when the group goes, so "no access" is the group's doing
        const team = f.addGroup('Review Board', [u1.id, u2.id]);
        f.assign(team.id);
        const space = w.ok(await w.http('/api/spaces', 'POST', { name: `Board space ${email('x').slice(2, 8)}` }, { cookie: w.admin.cookie }), 'space');
        await okRun(w, 'create the group');
        assert.equal((await members(team.id)).length, 2, 'control: the group has its members');
        w.ok(await w.http(`/api/nodes/${space.id}/grants/group/${team.id}`, 'PUT', { role: 'editor' }, { cookie: w.admin.cookie }), 'grant the group');
        assert.ok((await spacesOf(u1))?.includes(space.slug), 'control: the group role gives its member the space');

        f.unassign(team.id);
        const gone = await okRun(w, 'unassign');
        assert.equal(gone.counts.deleteGroup, 1, JSON.stringify(gone.counts));
        assert.equal(
          (await w.scimGroups()).some((g) => g.id === team.id),
          false,
          'the unassigned group is deleted',
        );
        assert.ok(!((await spacesOf(u1)) ?? []).includes(space.slug), 'control: the deleted group gives no access');

        f.assign(team.id);
        const back = await okRun(w, 'assign again');
        assert.equal(back.counts.createGroup, 1, `a new group is created: ${JSON.stringify(back)}`);
        assert.deepEqual(back.refused, [], 'the reassignment is not refused');
        assert.deepEqual(await members(team.id), await scimIds([u1, u2]), 'the new group has the members');
        assert.equal((await w.scimGroups()).filter((g) => g.displayName === 'Review Board').length, 1, 'one group with that name, the old one stays deleted');
        assert.ok(!((await spacesOf(u1)) ?? []).includes(space.slug), "the old group's role on the space did not come back");
        assert.ok(!((await spacesOf(u2)) ?? []).includes(space.slug), "the old group's role on the space did not come back (second member)");
        const before = await w.fingerprint();
        const again = await okRun(w, 'second run');
        assert.deepEqual(again.counts, {}, `a second run applies ${JSON.stringify(again.counts)}`);
        assert.equal(await w.fingerprint(), before, 'the second run wrote rows');
      },
    },

    {
      id: 'R4',
      name: 'SCIM POST /Groups with the Entra id of a deleted synced group creates a new group; the old roles do not return',
      run: async () => {
        await settle(w);
        const user = w.graphUser('scim-board'); // assigned directly too: stays enabled and signs in
        const team = f.addGroup('Scim Board', [user.id]);
        f.assign(team.id);
        const space = w.ok(await w.http('/api/spaces', 'POST', { name: `Scim board space ${email('y').slice(2, 8)}` }, { cookie: w.admin.cookie }), 'space');
        await okRun(w, 'create the group');
        w.ok(await w.http(`/api/nodes/${space.id}/grants/group/${team.id}`, 'PUT', { role: 'editor' }, { cookie: w.admin.cookie }), 'grant the group');
        assert.ok((await spacesOf(user))?.includes(space.slug), 'control: the group role gives its member the space');
        f.unassign(team.id);
        await okRun(w, 'unassign');
        const [userId] = await scimIds([user]);

        const created = await w.http(
          '/scim/v2/Groups',
          'POST',
          { schemas: [GROUP_SCHEMA], externalId: team.id, displayName: 'Scim Board Again', members: [{ value: userId }] },
          { token: SCIM_TOKEN },
        );

        assert.equal(created.status, 201, `POST /Groups with the old externalId: ${created.status} ${created.text.slice(0, 200)}`);
        assert.equal((await w.scimGroups()).find((g) => g.id === team.id)?.displayName, 'Scim Board Again');
        assert.deepEqual(await members(team.id), [userId]);
        const slugs = await spacesOf(user);
        assert.ok(slugs, 'control: the member signs in');
        assert.ok(!slugs.includes(space.slug), "the old group's role on the space came back");
      },
    },

    {
      id: 'R5',
      name: 'a user an admin disabled in the wiki stays disabled while Graph says enabled and assigned; a second run applies nothing; leaving the scope sets the Sync cause so an admin re-enable does not activate them',
      run: async () => {
        await settle(w);
        const person = w.graphUser('admin-disabled');
        await okRun(w, 'provision');
        const row = async () => found(await w.scimUsers(), person.id)!;
        const id = (await row()).id;
        const disabledInDb = async () => (await w.rows('SELECT disabled FROM users WHERE id = $1', [id]))[0].disabled as boolean;
        const admin = (disabled: boolean) => w.http(`/api/users/${id}`, 'PATCH', { disabled }, { cookie: w.admin.cookie });

        // Control: with no Sync cause an admin can disable and enable, and a run leaves it so.
        w.ok(await admin(true), 'admin disables');
        assert.equal((await row()).active, false, 'control: the admin disable took effect');
        w.ok(await admin(false), 'admin enables');
        assert.equal((await row()).active, true, 'control: the admin enable took effect');
        assert.deepEqual((await okRun(w, 'run after the admin enable')).counts, {});

        w.ok(await admin(true), 'admin disables again');
        const first = await okRun(w, 'run after the admin disable');
        assert.deepEqual(first.counts, {}, `a run must not undo the admin's disable: ${JSON.stringify(first.counts)}`);
        assert.equal((await row()).active, false, 'the user stays disabled');
        const before = await w.fingerprint();
        const second = await okRun(w, 'second run');
        assert.deepEqual(second.counts, {}, `the second run applied ${JSON.stringify(second.counts)}`);
        assert.equal(await w.fingerprint(), before, 'the second run wrote rows');
        assert.equal(await disabledInDb(), true, 'users.disabled after the admin disable and two runs');

        f.unassign(person.id);
        const left = await okRun(w, 'the user leaves the scope');
        assert.equal(left.counts.disable, 1, `leaving the scope sets the Sync cause even for a user an admin disabled: ${JSON.stringify(left.counts)}`);
        const reenable = await admin(false);
        assert.ok(reenable.status < 500, `admin enable: ${reenable.status} ${reenable.text.slice(0, 120)}`);
        assert.equal((await row()).active, false, 'an admin enable must not activate a user the sync disabled');
        assert.equal(await disabledInDb(), true, 'users.disabled after the admin enable of a user the sync disabled');
        assert.equal(await spacesOf(person), undefined, 'the user cannot sign in');
        assert.deepEqual((await okRun(w, 'run while out of scope')).counts, {}, 'nothing more to do while out of scope');

        f.assign(person.id);
        const returned = await okRun(w, 'the user returns');
        assert.equal(returned.counts.enable, 1, `back in scope the sync clears its own cause: ${JSON.stringify(returned.counts)}`);
        assert.equal(
          (await row()).active,
          false,
          `the admin's own disable still stands after the sync clears its cause (the admin enable answered ${reenable.status})`,
        );
        assert.deepEqual((await okRun(w, 'run after the return')).counts, {}, 'nothing more to do');
        w.ok(await admin(false), 'the admin enables the user now that only their own disable is left');
        assert.equal((await row()).active, true, 'control: the admin enable works once the sync cause is gone');
        assert.equal(await disabledInDb(), false);
      },
    },

    {
      id: 'R7',
      name: 'converting a local account applies the Graph name in the first run; the second run applies nothing',
      run: async () => {
        await settle(w);
        const mail = email('convert-name');
        const local = await w.localAccount('Lena Old', mail);
        const nameOf = async () => (await w.rows('SELECT name FROM users WHERE id = $1', [local.id]))[0].name as string;
        assert.equal(await nameOf(), 'Lena Old', 'control: the local name differs from Graph');
        const twin = w.graphUser('lena-new', { mail: mail.toUpperCase(), displayName: 'Lena Kowalczyk-Brandt' });
        const run = await okRun(w, 'convert run');
        assert.equal(run.counts.convert, 1, JSON.stringify(run.counts));
        assert.equal(await nameOf(), 'Lena Kowalczyk-Brandt', 'the first run sets the Graph name');
        const synced = found(await w.scimUsers(), twin.id);
        assert.equal(synced?.id, local.id);
        assert.equal(synced?.displayName, 'Lena Kowalczyk-Brandt');
        const before = await w.fingerprint();
        const again = await okRun(w, 'second run');
        assert.deepEqual(again.counts, {}, `the second run applies ${JSON.stringify(again.counts)}`);
        assert.equal(await w.fingerprint(), before);
      },
    },
  ];
}
