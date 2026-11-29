// Failure list items 10 to 22 (users: what is visible, and filters) and the
// Microsoft user samples (PascalCase PATCH, DELETE, 404 body).

import assert from 'node:assert/strict';
import * as auth from '../auth/client.ts';
import type { Fixture } from './seed.ts';
import {
  describe, expectList, expectScimError, expectStatus, listAll, need, query, quoted, V2,
  type Check, type Res, type ScimClient,
} from './scim.ts';

export function userChecks(fx: Fixture, scim: ScimClient): Check[] {
  const people = () => {
    const { alice, bob, carol, dave, erin } = fx.ms;

    return {
      alice: need(alice, 'Microsoft user alice did not sign in'),
      bob: need(bob, 'Microsoft user bob did not sign in'),
      carol: need(carol, 'Microsoft user carol did not sign in'),
      dave: need(dave, 'Microsoft user dave did not sign in'),
      erin: need(erin, 'Microsoft user erin did not sign in'),
    };
  };

  const users = async () => (await listAll(scim, 'Users')).resources;
  const byId = (list: any[], id: string) => list.find((u) => u.id === id);
  const filterUsers = async (filter: string) => expectList(await scim.get(`${V2}/Users${query({ filter })}`), `users filtered by ${filter}`);

  const only = (list: { totalResults: number; Resources: any[] }, id: string, what: string) => {
    assert.deepEqual(list.Resources.map((u) => u.id), [id], `${what}: expected exactly user ${id}`);
    assert.equal(list.totalResults, 1, `${what}: totalResults`);
  };

  const none = (list: { totalResults: number; Resources: any[] }, what: string) => {
    assert.equal(list.totalResults, 0, `${what}: totalResults`);
    assert.deepEqual(list.Resources, [], `${what}: Resources`);
  };

  const mentions = (list: any[], person: { id: string; email: string }) =>
    list.some((u) => u.id === person.id || u.userName?.toLowerCase() === person.email || (u.emails ?? []).some((e: any) => e.value?.toLowerCase() === person.email));

  // The visible fixture user alice, with the attributes the filters use.
  const aliceAndBob = async () => {
    const { alice, bob } = people();
    const list = await users();
    const a = need(byId(list, alice.id), `alice (${alice.id}) is not in GET /Users`);
    const b = need(byId(list, bob.id), `bob (${bob.id}) is not in GET /Users`);

    return { a, b };
  };

  return [
    {
      id: '10', items: [10], title: 'Local email-and-password accounts are not listed',
      async run() {
        const { alice } = people();
        const list = await users();
        assert.ok(byId(list, alice.id), 'positive control: the Microsoft user alice must be listed');

        for (const local of [fx.admin, fx.local]) {
          const person = need(local, 'a local account was not created');
          assert.ok(!mentions(list, person), `local account ${person.email} (${person.id}) appears in GET /Users`);
        }
      },
    },
    {
      id: '11', items: [11], title: 'GET /Users lists exactly the synced users, so no visitor or system account',
      async run() {
        const { alice, bob, dave, erin } = people();
        const expected = new Set([alice.id, bob.id, dave.id, erin.id]);
        const list = await users();

        for (const id of expected) assert.ok(byId(list, id), `positive control: synced user ${id} must be listed`);
        const strays = list.filter((u) => !expected.has(u.id)).map((u) => ({ id: u.id, userName: u.userName }));
        assert.deepEqual(strays, [], 'GET /Users lists accounts that are not synced users (a visitor or system account)');
      },
    },
    {
      id: '12', items: [12], title: 'A removed user (UserDeleted) is not listed',
      async run() {
        const { alice, carol } = people();
        const removal = need(fx.seedCalls.removeCarol, 'DELETE /Users/:id was not sent');
        expectStatus(removal, [200, 204], 'removing carol with DELETE /scim/v2/Users/:id');
        const list = await users();
        assert.ok(byId(list, alice.id), 'positive control: alice must be listed');
        assert.ok(!mentions(list, carol), `removed user carol (${carol.id}) appears in GET /Users`);
      },
    },
    {
      id: '13', items: [13], title: 'A disabled synced user is listed with active false',
      async run() {
        const { alice, bob } = people();
        const disable = need(fx.seedCalls.disableBob, 'PATCH /Users/:id was not sent');
        expectStatus(disable, [200, 204], 'disabling bob with PATCH op Replace active false');
        const list = await users();
        const a = need(byId(list, alice.id), 'alice is not listed');
        assert.strictEqual(a.active, true, 'an active synced user must show active: true');
        const b = byId(list, bob.id);
        assert.ok(b, 'the disabled synced user bob is missing from GET /Users');
        assert.strictEqual(b.active, false, 'the disabled synced user must show active: false');
      },
    },
    {
      id: '14', items: [14], title: 'externalId of a synced user is the Entra object id (oid claim) of its sign-in',
      async run() {
        const p = people();
        const list = await users();

        for (const person of [p.alice, p.bob, p.dave, p.erin]) {
          const oid = need(person.oid, `${person.email} signed in without an oid`);
          assert.equal(byId(list, person.id)?.externalId, oid, `${person.email}: externalId in GET /Users is not the oid of its ID token`);
          const one = await scim.get(`${V2}/Users/${encodeURIComponent(person.id)}`);
          expectStatus(one, [200], `GET /Users/${person.id}`);
          assert.equal(one.body.externalId, oid, `${person.email}: externalId in GET /Users/:id is not the oid`);
          only(await filterUsers(`externalId eq ${quoted(oid)}`), person.id, `filter on the oid of ${person.email}`);
        }
      },
    },
    {
      id: '15', items: [15], title: 'A user id is the Sotai user id, and DELETE and PATCH take it',
      async run() {
        const p = people();
        const list = await users();
        const sotai = await auth.listUsers(need(fx.admin, 'no admin session').cookie);

        for (const person of [p.alice, p.bob, p.dave, p.erin]) {
          assert.equal(sotai.find((u) => u.email === person.email)?.id, person.id, 'test fixture: Sotai id of the user');
          assert.ok(byId(list, person.id), `${person.email}: the SCIM id is not the Sotai user id ${person.id}`);
          const one = await scim.get(`${V2}/Users/${encodeURIComponent(person.id)}`);
          expectStatus(one, [200], `GET /Users/${person.id}`);
          assert.equal(one.body.id, person.id);
        }

        // The seed sent PATCH (bob) and DELETE (carol) with these ids and both took effect.
        expectStatus(need(fx.seedCalls.disableBob, 'no PATCH sent'), [200, 204], 'PATCH /Users/:id with the Sotai id');
        expectStatus(need(fx.seedCalls.removeCarol, 'no DELETE sent'), [200, 204], 'DELETE /Users/:id with the Sotai id');
        assert.strictEqual(byId(list, p.bob.id)?.active, false, 'PATCH with the Sotai id did not disable the user');
        assert.ok(!byId(list, p.carol.id), 'DELETE with the Sotai id did not remove the user');
      },
    },
    {
      id: '16', items: [16], title: 'GET /Users/:id answers 404 for an unknown id, a local account and a removed user',
      async run() {
        const p = people();
        expectStatus(await scim.get(`${V2}/Users/${encodeURIComponent(p.alice.id)}`), [200], 'positive control: GET /Users/alice');
        const unknown = '6f1b8e0a-3c3d-4a53-9a55-0b0f2f0a7d11';

        const cases: Array<[string, string]> = [
          ['unknown id', unknown],
          ['local admin account', need(fx.admin, 'no admin').id],
          ['local invited account', need(fx.local, 'no local account').id],
          ['removed user', p.carol.id],
        ];

        for (const [label, id] of cases) expectScimError(await scim.get(`${V2}/Users/${encodeURIComponent(id)}`), 404, `GET /Users/:id of ${label}`);
      },
    },
    {
      id: '17', items: [17], title: 'Test Connection: a filter on a random userName answers 200 with no resources',
      async run() {
        // Microsoft's sample request, with and without excludedAttributes.
        const random = `Test_User_${crypto.randomUUID()}`;

        for (const extra of [{}, { excludedAttributes: 'members' }]) {
          const r = await scim.get(`${V2}/Users${query({ filter: `userName eq ${quoted(random)}`, ...extra })}`);
          const list = expectList(r, 'Test Connection');
          none(list, 'Test Connection');
        }
      },
    },
    {
      id: '18', items: [18], title: 'filter externalId eq matches the exact value only',
      async run() {
        const { a, b } = await aliceAndBob();
        const ext = need(a.externalId, 'alice has no externalId');
        only(await filterUsers(`externalId eq ${quoted(ext)}`), a.id, 'exact externalId');
        only(await filterUsers(`externalId eq ${quoted(b.externalId)}`), b.id, 'externalId of the disabled user');
        const flipped = ext.toUpperCase() === ext ? ext.toLowerCase() : ext.toUpperCase();
        need(flipped === ext ? undefined : flipped, 'the externalId has no letters, so a case flip cannot be tested');
        none(await filterUsers(`externalId eq ${quoted(flipped)}`), 'externalId with changed case');
      },
    },
    {
      id: '19', items: [19], title: 'userName, emails.value and emails[type eq "work"].value compare case-insensitively',
      async run() {
        const { a } = await aliceAndBob();
        const email = need(a.emails?.[0]?.value, 'alice has no email');

        const attrs: Array<[string, string]> = [
          ['userName', need(a.userName, 'alice has no userName')],
          ['emails.value', email],
          ['emails[type eq "work"].value', email],
        ];

        for (const [attr, value] of attrs) {
          only(await filterUsers(`${attr} eq ${quoted(value)}`), a.id, `${attr} exact (positive control)`);
          only(await filterUsers(`${attr} eq ${quoted(value.toUpperCase())}`), a.id, `${attr} in upper case`);
          only(await filterUsers(`${attr} eq ${quoted(value.toLowerCase())}`), a.id, `${attr} in lower case`);
        }
      },
    },
    {
      id: '20', items: [20], title: 'Two clauses joined by and (any case) both apply',
      async run() {
        const { a, b } = await aliceAndBob();
        const nameA = `userName eq ${quoted(a.userName)}`;
        const extA = `externalId eq ${quoted(a.externalId)}`;
        const extB = `externalId eq ${quoted(b.externalId)}`;

        for (const and of ['and', 'AND', 'And']) {
          only(await filterUsers(`${nameA} ${and} ${extA}`), a.id, `both clauses match (${and})`);
          none(await filterUsers(`${nameA} ${and} ${extB}`), `second clause does not match (${and})`);
          none(await filterUsers(`${extB} ${and} ${nameA}`), `first clause does not match (${and})`);
        }
      },
    },
    {
      id: '21', items: [21], title: 'A quoted value with escaped quotes, spaces or the word and is read whole',
      async run() {
        const { quote, ops } = fx.key;
        const q = need(quote, 'group with quotes was not created');
        const o = need(ops, 'group with "and" in its name was not created');
        const find = async (filter: string) => expectList(await scim.get(`${V2}/Groups${query({ filter })}`), `groups filtered by ${filter}`);
        const quotedName = 'Engineering "Platform" Leads';
        assert.deepEqual((await find(`displayName eq ${quoted(quotedName)}`)).Resources.map((g) => g.id), [q], 'value with escaped quotes');
        assert.deepEqual((await find('displayName eq "Ops and Reliability"')).Resources.map((g) => g.id), [o], 'value with spaces and the word and');
        assert.deepEqual((await find('displayName eq "Ops and Reliability" and displayName eq "Ops and Reliability"')).Resources.map((g) => g.id), [o], 'quoted and inside, real and outside');
        assert.equal((await find('displayName eq "Ops and"')).totalResults, 0, 'a prefix of the value must not match');
        assert.equal((await find('displayName eq "Engineering \\"Platform\\""')).totalResults, 0, 'a cut-off value must not match');
      },
    },
    {
      id: '22', items: [22], title: 'A malformed or unsupported filter answers 400 invalidFilter',
      async run() {
        const bad: Array<[string, string]> = [
          ['Users', 'foo eq "x"'],
          ['Users', 'userName ne "x"'],
          ['Users', 'userName co "x"'],
          ['Users', 'userName sw "x"'],
          ['Users', 'userName pr'],
          ['Users', 'userName eq "x'],
          ['Users', 'userName eq x'],
          ['Users', 'userName eq "x" and'],
          ['Users', 'and userName eq "x"'],
          ['Users', 'userName eq "x" and foo eq "y"'],
          ['Groups', 'foo eq "x"'],
          ['Groups', 'displayName co "x"'],
          ['Groups', 'displayName eq "x'],
          ['Groups', 'displayName eq "x" and'],
        ];

        for (const [route, filter] of bad) {
          const r: Res = await scim.get(`${V2}/${route}${query({ filter })}`);
          expectScimError(r, 400, `${route} filter ${filter}`, 'invalidFilter');
        }
      },
    },
    {
      id: 'ms-user-404', items: [], title: 'Microsoft sample: a removed user answers the 404 SCIM error of the sample',
      async run() {
        const { carol } = people();
        const r = await scim.get(`${V2}/Users/${encodeURIComponent(carol.id)}`);
        expectScimError(r, 404, 'GET of the user that DELETE removed');
        assert.equal(typeof r.body.detail, 'string', `the Microsoft sample error carries a detail string; ${describe(r)}`);
      },
    },
  ];
}
