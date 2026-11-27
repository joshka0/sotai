// Failure list items 60 to 69 (layer L3): POST, PATCH, PUT and DELETE on
// /scim/v2/Groups, with members, as Entra sends them.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as auth from '../auth/client.ts';
import { MS_GROUP_SCHEMA } from './seed.ts';
import { clientError, memberRef, valuesOf, type World } from './world.ts';
import {
  describe, expectList, expectScimError, expectStatus, GROUP_SCHEMA, need, PATCH_SCHEMA, patchOp, query, quoted, V2,
  type Check, type Res,
} from './scim.ts';

export function groupWriteChecks(w: World): Check[] {
  const { scim } = w;
  const url = w.groupUrl;
  const users = (n: number) => w.users(n);
  const add = (members: unknown[]) => patchOp('Add', 'members', members);
  const patch = (key: string, body: unknown) => scim.patch(url(key), body);
  const ok = [200, 204];

  async function create(members?: unknown[], displayName = `Writers ${randomUUID().slice(0, 8)}`) {
    const key = randomUUID();
    const res = await scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA, MS_GROUP_SCHEMA], externalId: key, displayName, ...(members ? { members } : {}), meta: { resourceType: 'Group' } });

    return { key, displayName, res };
  }

  async function made(members?: unknown[], displayName?: string) {
    const g = await w.step('group fixture', async () => {
      const group = await create(members, displayName);
      expectStatus(group.res, [201], 'fixture: POST /Groups');

      return group;
    });

    return g;
  }

  const read = async (key: string) => {
    const r = await scim.get(url(key));
    expectStatus(r, [200], `GET /Groups/${key}`);

    return { name: r.body.displayName as string, members: valuesOf(r.body) };
  };

  const refused = (r: Res, what: string) => {
    assert.ok(clientError(r), `${what}: expected a 4xx refusal; ${describe(r)}`);
    assert.ok(typeof r.body?.reason === 'string' && r.body.reason.length > 0, `${what}: the refusal lost its reason code; ${describe(r)}`);
  };

  const sorted = (...ids: string[]) => [...ids].sort();

  return [
    {
      id: '60', items: [60], title: 'POST /Groups answers 201 with the full group and applies the members of the body',
      async run() {
        const [u1, u2] = await users(2);
        const { key, displayName, res } = await create([memberRef(u1.id, 'User'), memberRef(u2.id, 'User')], 'Reviewers Écrits');
        expectStatus(res, [201], 'POST /Groups with members');
        assert.equal(res.body?.id, key, `the answer id is not the key; ${describe(res)}`);
        assert.equal(res.body.externalId, key);
        assert.equal(res.body.displayName, displayName);
        assert.ok(res.body.schemas?.includes(GROUP_SCHEMA), 'the answer lacks the Group schema');
        assert.equal(res.body.meta?.resourceType, 'Group');

        if (res.body.members !== undefined) assert.deepEqual(valuesOf(res.body), sorted(u1.id, u2.id), 'members in the 201 answer');
        assert.deepEqual((await read(key)).members, sorted(u1.id, u2.id), 'GET /Groups/:key does not list the members of the POST');
        const view = await auth.http(`/api/groups/${key}`, 'GET', undefined, { cookie: w.admin.cookie });
        assert.equal(view.status, 200, 'the kernel group view does not know the group');
        assert.ok(view.text.includes(u1.id) && view.text.includes(u2.id), 'the kernel group view lacks the members of the POST');
      },
    },
    {
      id: '61', items: [61], title: 'A member sent as a bare {value} (user id or synced group key) is accepted',
      async run() {
        const [u1, u2] = await users(2);
        const inner = await made();
        const later = await made();
        const outer = await create([memberRef(u1.id), memberRef(inner.key)]);
        expectStatus(outer.res, [201], 'POST /Groups with bare members');
        assert.deepEqual((await read(outer.key)).members, sorted(u1.id, inner.key), 'bare user id and group key from the POST');
        expectStatus(await patch(outer.key, add([memberRef(u2.id)])), ok, 'PATCH Add of a bare user id');
        expectStatus(await patch(outer.key, add([memberRef(later.key)])), ok, 'PATCH Add of a bare group key');
        assert.deepEqual((await read(outer.key)).members, sorted(u1.id, u2.id, inner.key, later.key), 'members after the bare PATCH Add');
      },
    },
    {
      id: '62', items: [62], title: 'PATCH remove with path members[value eq "<id>"] and no value removes that member',
      async run() {
        const [u1, u2, u3] = await users(3);
        const g = await made([memberRef(u1.id, 'User'), memberRef(u2.id, 'User'), memberRef(u3.id, 'User')]);
        assert.deepEqual((await read(g.key)).members, sorted(u1.id, u2.id, u3.id), 'positive control: three members');
        expectStatus(await patch(g.key, patchOp('Remove', `members[value eq ${quoted(u1.id)}]`, undefined)), ok, 'Remove members[value eq id]');
        assert.deepEqual((await read(g.key)).members, sorted(u2.id, u3.id), 'the member was not removed (PascalCase op)');
        expectStatus(await patch(g.key, patchOp('remove', `members[value eq ${quoted(u2.id)}]`, undefined)), ok, 'remove members[value eq id]');
        assert.deepEqual((await read(g.key)).members, [u3.id], 'the member was not removed (lower-case op)');
      },
    },
    {
      id: '63', items: [63], title: 'PATCH remove with path members and no value empties the group',
      async run() {
        const [u1, u2] = await users(2);

        for (const op of ['Remove', 'remove']) {
          const g = await made([memberRef(u1.id, 'User'), memberRef(u2.id, 'User')]);
          assert.equal((await read(g.key)).members.length, 2, 'positive control: two members');
          expectStatus(await patch(g.key, patchOp(op, 'members', undefined)), ok, `${op} members`);
          const after = await read(g.key);
          assert.deepEqual(after.members, [], `${op}: the group still has members`);
          assert.equal(after.name, g.displayName, `${op}: the group lost its name`);
        }
      },
    },
    {
      id: '64', items: [64], title: 'PATCH of a group answers 204 with no body',
      async run() {
        const [u1, u2] = await users(2);
        const g = await made([memberRef(u1.id, 'User')]);

        const requests: Array<[string, unknown]> = [
          ['Add members', add([memberRef(u2.id, 'User')])],
          ['Remove one member', patchOp('Remove', `members[value eq ${quoted(u2.id)}]`, undefined)],
          ['Replace displayName', patchOp('Replace', 'displayName', `Renamed ${g.displayName}`)],
          ['Remove all members', patchOp('Remove', 'members', undefined)],
        ];

        for (const [label, body] of requests) {
          const r = await patch(g.key, body);
          assert.equal(r.status, 204, `PATCH ${label} must answer 204; ${describe(r)}`);
          assert.equal(r.text, '', `PATCH ${label} must have no body; ${describe(r)}`);
        }
      },
    },
    {
      id: '65', items: [65], title: 'A pathless replace with {"displayName": ...} renames the group',
      async run() {
        for (const op of ['replace', 'Replace']) {
          const g = await made();
          const next = `Renamed Without Path (${op}) ${g.key.slice(0, 6)}`;
          expectStatus(await patch(g.key, { schemas: [PATCH_SCHEMA], Operations: [{ op, value: { displayName: next } }] }), ok, `${op} with a pathless value`);
          assert.equal((await read(g.key)).name, next, `${op}: GET still shows the old name`);
          const found = expectList(await scim.get(`${V2}/Groups${query({ filter: `displayName eq ${quoted(next)}` })}`), 'filter by the new name');
          assert.deepEqual(found.Resources.map((x) => x.id), [g.key]);
          assert.equal(expectList(await scim.get(`${V2}/Groups${query({ filter: `displayName eq ${quoted(g.displayName)}` })}`), 'filter by the old name').totalResults, 0);
        }
      },
    },
    {
      id: '66', items: [66], title: 'A replace of externalId to another value answers 400 and changes nothing',
      async run() {
        const g = await made();
        const other = randomUUID();

        const bodies: Array<[string, unknown]> = [
          ['with a path', patchOp('Replace', 'externalId', other)],
          ['without a path', { schemas: [PATCH_SCHEMA], Operations: [{ op: 'Replace', value: { externalId: other } }] }],
        ];

        for (const [label, body] of bodies) {
          expectScimError(await patch(g.key, body), 400, `Replace externalId ${label}`);
          const one = await scim.get(url(g.key));
          assert.equal(one.body?.externalId, g.key, `${label}: the externalId changed`);
          assert.equal(one.body?.displayName, g.displayName, `${label}: the refused PATCH changed the name`);
          expectScimError(await scim.get(url(other)), 404, `${label}: the group exists under the new externalId`);
        }

        // Positive control: the group accepts another replace.
        expectStatus(await patch(g.key, patchOp('Replace', 'displayName', `Still Editable ${g.key.slice(0, 6)}`)), ok, 'positive control: rename');
      },
    },
    {
      id: '67', items: [67], title: 'PUT replaces the group: without members the old members are gone',
      async run() {
        const [u1, u2] = await users(2);
        const g = await made([memberRef(u1.id, 'User'), memberRef(u2.id, 'User')]);
        assert.equal((await read(g.key)).members.length, 2, 'positive control: two members');
        const put = (body: Record<string, unknown>) => scim.request('PUT', url(g.key), { body: { schemas: [GROUP_SCHEMA], externalId: g.key, ...body } });
        const renamed = `Replaced By Put ${g.key.slice(0, 6)}`;
        expectStatus(await put({ displayName: renamed }), ok, 'PUT without members');
        const bare = await read(g.key);
        assert.deepEqual(bare.members, [], 'PUT without members kept the old members');
        assert.equal(bare.name, renamed, 'PUT did not set the display name');
        expectStatus(await put({ displayName: renamed, members: [memberRef(u2.id, 'User')] }), ok, 'PUT with one member');
        assert.deepEqual((await read(g.key)).members, [u2.id], 'PUT with one member did not set exactly that member');
      },
    },
    {
      id: '68', items: [68], title: 'DELETE /Groups/:key answers 204 and the group is gone',
      async run() {
        const [u1] = await users(1);
        const g = await made([memberRef(u1.id, 'User')]);
        const keep = await made();
        const r = await scim.delete(url(g.key));
        assert.equal(r.status, 204, `DELETE must answer 204; ${describe(r)}`);
        assert.equal(r.text, '', 'DELETE must have no body');
        expectScimError(await scim.get(url(g.key)), 404, 'GET after DELETE');
        assert.equal(expectList(await scim.get(`${V2}/Groups${query({ filter: `displayName eq ${quoted(g.displayName)}` })}`), 'filter after DELETE').totalResults, 0, 'the deleted group still lists');
        expectScimError(await scim.delete(url(g.key)), 404, 'second DELETE');
        expectStatus(await scim.get(url(keep.key)), [200], 'another group after the DELETE');
        expectStatus(await scim.get(w.userUrl(u1.id)), [200], 'the former member after the DELETE');
      },
    },
    {
      id: '69', items: [69], title: 'A refused operation in a multi-operation PATCH leaves the group unchanged',
      async run() {
        const [u1, u2] = await users(2);
        const local = need(w.fx.local, 'no local account');
        const g = await made([memberRef(u1.id, 'User')]);
        const first = await read(g.key);
        const rename = patchOp('Replace', 'displayName', 'Changed By A Partial PATCH').Operations[0];

        const bodies: Array<[string, unknown[]]> = [
          ['refused operation last (local account)', [add([memberRef(u2.id, 'User')]).Operations[0], rename, add([memberRef(local.id, 'User')]).Operations[0]]],
          ['refused operation first (local account)', [add([memberRef(local.id, 'User')]).Operations[0], add([memberRef(u2.id, 'User')]).Operations[0], rename]],
          ['refused operation last (unknown user)', [rename, add([memberRef(randomUUID(), 'User')]).Operations[0]]],
        ];

        for (const [label, list] of bodies) {
          refused(await patch(g.key, { schemas: [PATCH_SCHEMA], Operations: list }), label);
          assert.deepEqual(await read(g.key), first, `${label}: the refused PATCH changed the group`);
        }

        // Positive control: the valid operations alone apply.
        expectStatus(await patch(g.key, { schemas: [PATCH_SCHEMA], Operations: [add([memberRef(u2.id, 'User')]).Operations[0], rename] }), ok, 'positive control: valid operations');
        assert.deepEqual(await read(g.key), { name: 'Changed By A Partial PATCH', members: sorted(u1.id, u2.id) });
      },
    },
  ];
}
