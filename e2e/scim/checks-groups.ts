// Failure list items 23 to 29 (groups) and the Microsoft group samples
// (create, PATCH replace displayName, PATCH add and remove members).
// Read-only checks come first; the checks that change groups come last,
// and they keep `fx.groups` equal to what the server must list.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as auth from '../auth/client.ts';
import { NAMES, MS_GROUP_SCHEMA, type Fixture } from './seed.ts';
import {
  expectList, expectScimError, expectStatus, GROUP_SCHEMA, listAll, need, patchOp, query, quoted, V2,
  type Check, type ScimClient,
} from './scim.ts';

export function groupChecks(fx: Fixture, scim: ScimClient): { reads: Check[]; writes: Check[] } {
  const groups = async () => (await listAll(scim, 'Groups')).resources;
  const groupUrl = (key: string, extra: Record<string, string> = {}) => `${V2}/Groups/${encodeURIComponent(key)}${query(extra)}`;
  const named = (name: keyof typeof NAMES) => need(fx.key[name], `group "${NAMES[name]}" was not created`);
  const filterGroups = async (filter: string) => expectList(await scim.get(`${V2}/Groups${query({ filter })}`), `groups filtered by ${filter}`);
  const keysOf = (list: { Resources: any[] }) => list.Resources.map((g) => g.id);

  const reads: Check[] = [
    {
      id: '23', items: [23], title: 'GET /Groups lists the synced groups only: no local group and no everyone',
      async run() {
        const list = await groups();
        const local = need(fx.localGroup, 'the local group was not created');
        assert.deepEqual(list.map((g) => g.id).sort(), [...fx.groups.keys()].sort(), 'the listed groups are not exactly the synced groups that were created');
        assert.ok(!list.some((g) => g.id === local.key || g.displayName === local.name), `local group "${local.name}" appears in GET /Groups`);
        assert.ok(!list.some((g) => g.id === 'everyone' || String(g.displayName).toLowerCase() === 'everyone'), 'the system group everyone appears in GET /Groups');
      },
    },
    {
      id: '24', items: [24], title: 'displayName of a group is the displayName that POST /Groups sent',
      async run() {
        const list = await groups();

        for (const name of Object.keys(NAMES) as Array<keyof typeof NAMES>) {
          const key = named(name);
          assert.equal(list.find((g) => g.id === key)?.displayName, NAMES[name], `list: displayName of the group created as "${NAMES[name]}"`);
          const one = await scim.get(groupUrl(key));
          expectStatus(one, [200], `GET /Groups/${key}`);
          assert.equal(one.body.displayName, NAMES[name], `GET /Groups/:key displayName of "${NAMES[name]}"`);
          assert.equal(one.body.id, key, 'the group id is its key (the externalId that was sent)');
          assert.equal(one.body.externalId, key, 'the group externalId is the one that was sent');
        }
      },
    },
    {
      id: '26', items: [26], title: 'filter displayName eq finds the group and ignores case',
      async run() {
        const key = named('platform');

        for (const value of [NAMES.platform, NAMES.platform.toUpperCase(), NAMES.platform.toLowerCase()]) {
          assert.deepEqual(keysOf(await filterGroups(`displayName eq ${quoted(value)}`)), [key], `displayName eq ${value}`);
        }

        assert.deepEqual(keysOf(await filterGroups(`displayName eq ${quoted(NAMES.unicode)}`)), [named('unicode')], 'displayName with a non-ASCII letter');
      },
    },
    {
      id: '27', items: [27], title: 'excludedAttributes=members does not make the request fail',
      async run() {
        // Entra sends this on every group request, with and without a filter.
        const random = `Test_Group_${randomUUID()}`;
        const all = expectList(await scim.get(`${V2}/Groups${query({ excludedAttributes: 'members', count: 5 })}`), 'GET /Groups?excludedAttributes=members');
        assert.ok(all.Resources.length > 0, 'positive control: groups exist');
        const none = expectList(await scim.get(`${V2}/Groups${query({ excludedAttributes: 'members', filter: `displayName eq ${quoted(random)}` })}`), 'Test Connection on groups');
        assert.deepEqual([none.totalResults, none.Resources], [0, []]);
        const found = expectList(await scim.get(`${V2}/Groups${query({ excludedAttributes: 'members', filter: `displayName eq ${quoted(NAMES.platform)}` })}`), 'filter with excludedAttributes');
        assert.deepEqual(keysOf(found), [named('platform')]);
        const one = await scim.get(groupUrl(named('platform'), { excludedAttributes: 'members' }));
        expectStatus(one, [200], 'GET /Groups/:key?excludedAttributes=members');
        assert.equal(one.body.displayName, NAMES.platform);
      },
    },
    {
      id: '28', items: [28], title: 'GET /Groups/:key answers 404 for an unknown or local group',
      async run() {
        expectStatus(await scim.get(groupUrl(named('council'))), [200], 'positive control: GET /Groups/:key of a synced group');
        const local = need(fx.localGroup, 'the local group was not created');
        const cadmin = need(fx.admin, 'no admin session');
        const control = await auth.http(`/api/groups/${encodeURIComponent(local.key)}`, 'GET', undefined, { cookie: cadmin.cookie });
        assert.ok(control.status >= 200 && control.status < 300, `fixture: the local group must exist for the admin (${control.status})`);
        expectScimError(await scim.get(groupUrl(local.key)), 404, 'GET /Groups/:key of a local group');
        expectScimError(await scim.get(groupUrl(randomUUID())), 404, 'GET /Groups/:key of an unknown key');
      },
    },
  ];

  const writes: Check[] = [
    {
      id: '25', items: [25], title: 'After PATCH replace displayName, GET shows the new name (lower-case and PascalCase op)',
      async run() {
        const cases: Array<[Parameters<typeof named>[0], string, string]> = [
          ['platform', 'replace', 'Platform Engineering (renamed)'],
          ['data', 'Replace', 'Data Guild Renamed'], // Microsoft sample uses PascalCase
        ];

        for (const [name, op, next] of cases) {
          const key = named(name);
          const r = await scim.patch(groupUrl(key), patchOp(op, 'displayName', next));
          expectStatus(r, [200, 204], `PATCH ${op} displayName`);
          fx.groups.set(key, next);
          const one = await scim.get(groupUrl(key));
          expectStatus(one, [200], 'GET after rename');
          assert.equal(one.body.displayName, next, `GET /Groups/:key still shows the old name after ${op} displayName`);
          const list = await groups();
          assert.equal(list.find((g) => g.id === key)?.displayName, next, 'GET /Groups still shows the old name');
          assert.deepEqual(keysOf(await filterGroups(`displayName eq ${quoted(next)}`)), [key], 'filter by the new name');
          assert.equal((await filterGroups(`displayName eq ${quoted(NAMES[name])}`)).totalResults, 0, 'filter by the old name still matches');
        }
      },
    },
    {
      id: '29', items: [29], title: 'A refused POST /Groups does not store its display name',
      async run() {
        let refusals = 0;
        // 1. The key of a live group, with another name.
        const live = named('council');
        const dup = await scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA], externalId: live, displayName: 'Council Renamed By A Duplicate POST' });

        if (dup.status >= 400) {
          refusals++;
          assert.equal((await filterGroups('displayName eq "Council Renamed By A Duplicate POST"')).totalResults, 0, 'the refused duplicate POST stored its display name');
          assert.equal((await scim.get(groupUrl(live))).body?.displayName, NAMES.council, 'the refused duplicate POST changed the stored name');
        } else if (dup.status < 300) fx.groups.set(live, 'Council Renamed By A Duplicate POST');
        // 2. The key of a deleted group: keys are never reused.
        const gone = named('temporary');
        expectStatus(await scim.delete(groupUrl(gone)), [200, 204], 'DELETE /Groups/:key');
        fx.groups.delete(gone);
        const reuse = await scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA], externalId: gone, displayName: 'Reused Key Group' });

        if (reuse.status >= 400) {
          refusals++;
          assert.equal((await filterGroups('displayName eq "Reused Key Group"')).totalResults, 0, 'the refused POST of a deleted key stored its display name');
          expectStatus(await scim.get(groupUrl(gone)), [404], 'GET of the deleted key after a refused POST');
        } else if (reuse.status < 300) fx.groups.set(gone, 'Reused Key Group');
        need(refusals > 0 ? true : undefined, 'no POST /Groups was refused, so the kernel rejection path was not exercised');
      },
    },
    {
      id: 'ms-group-members', items: [], title: 'Microsoft sample: PATCH Add and Remove members with a bare value',
      async run() {
        const alice = need(fx.ms.alice, 'alice did not sign in');
        const key = named('data');

        const members = async () => {
          const r = await scim.get(groupUrl(key));
          expectStatus(r, [200], 'GET /Groups/:key');

          return ((r.body.members ?? []) as any[]).map((m) => m.value);
        };

        const body = (op: string) => patchOp(op, 'members', [{ $ref: null, value: alice.id }]);
        expectStatus(await scim.patch(groupUrl(key), body('Add')), [200, 204], 'PATCH Add members');
        assert.ok((await members()).includes(alice.id), 'the added member is not in GET /Groups/:key');
        expectStatus(await scim.patch(groupUrl(key), body('Remove')), [200, 204], 'PATCH Remove members');
        assert.ok(!(await members()).includes(alice.id), 'the removed member is still in GET /Groups/:key');
      },
    },
    {
      id: 'ms-group-create', items: [], title: 'Microsoft sample: POST /Groups answers 201 with the group',
      async run() {
        const externalId = randomUUID();
        const r = await scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA, MS_GROUP_SCHEMA], externalId, displayName: 'Équipe Création', members: [], meta: { resourceType: 'Group' } });
        expectStatus(r, [201], 'POST /Groups');
        fx.groups.set(externalId, 'Équipe Création');
        assert.equal(r.body?.id, externalId, 'the created group id is its externalId');
        assert.equal(r.body?.displayName, 'Équipe Création');
        assert.ok(r.body?.schemas?.includes(GROUP_SCHEMA), 'the group schema is missing');
        assert.equal(r.body?.meta?.resourceType, 'Group');
      },
    },
  ];

  return { reads, writes };
}
