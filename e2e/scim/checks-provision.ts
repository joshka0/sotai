// Failure list items 35 to 42 (layer L2): POST /scim/v2/Users with no
// matching work email provisions a new user (INTENT rules 95, 97, 98, 99, 102),
// and the Microsoft sample POST of a user.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as auth from '../auth/client.ts';
import {
  clientError, ENTERPRISE_SCHEMA, freshEmail, memberRef, signInWithMicrosoft, USER_SCHEMA, userBody, valuesOf, type UserSpec, type World,
} from './world.ts';
import {
  describe, expectList, expectScimError, expectStatus, GROUP_SCHEMA, need, patchOp, query, quoted, V2,
  type Check,
} from './scim.ts';

export function provisionChecks(w: World): Check[] {
  const { scim } = w;
  const workEmail = (user: any) => (user?.emails ?? []).find((e: any) => e.type === 'work')?.value;
  const byExternalId = async (externalId: string) => expectList(await scim.get(`${V2}/Users${query({ filter: `externalId eq ${quoted(externalId)}` })}`), 'filter on externalId');
  const setActive = (id: string, value: unknown) => scim.patch(w.userUrl(id), patchOp('Replace', 'active', value));

  return [
    {
      id: '35', items: [35], title: 'POST /Users of a new work email answers 201 with the full user resource',
      async run() {
        const email = freshEmail('prov.full');
        const externalId = randomUUID();
        const r = await w.provision({ email, externalId, displayName: 'Priya Raman' });
        expectStatus(r, [201], 'POST /Users');
        const id = need(r.body?.id, `no id in the answer: ${describe(r)}`);
        assert.equal(typeof id, 'string');
        assert.equal(r.body.externalId, externalId, 'externalId of the answer is not the one that was sent');
        assert.strictEqual(r.body.active, true, 'a provisioned active user must show active: true');
        assert.equal(String(workEmail(r.body)).toLowerCase(), email, 'the answer lacks the work email');
        assert.ok(r.body.schemas?.includes(USER_SCHEMA), `the answer lacks the User schema; ${describe(r)}`);
        assert.equal(r.body.meta?.resourceType, 'User');
        const one = await scim.get(w.userUrl(id));
        expectStatus(one, [200], 'GET /Users/:id of the new user');
        assert.equal(one.body.externalId, externalId);
        const sotai = await w.sotaiUser(id);
        assert.ok(sotai, 'the new user is not a Sotai user (GET /api/users)');
        assert.equal(sotai.email, email, 'Sotai email of the new user');
        assert.strictEqual(sotai.isAdmin, false, 'a provisioned user must not be an instance admin');
        assert.strictEqual(sotai.disabled, false, 'an active provisioned user is disabled');
      },
    },
    {
      id: '36', items: [36], title: 'A user provisioned with active false (boolean or "False") is disabled, and only the sync enables it',
      async run() {
        for (const active of [false, 'False']) {
          const label = `active ${JSON.stringify(active)}`;
          const u = await w.newUser('inactive', { active });
          const made = await scim.get(w.userUrl(u.id));
          assert.strictEqual(made.body?.active, false, `${label}: GET /Users/:id shows an active user`);
          assert.strictEqual((await w.sotaiUser(u.id))?.disabled, true, `${label}: the Sotai user is not disabled`);
          const enable = await auth.updateUser(w.admin, u.id, { disabled: false });
          assert.ok(clientError(enable), `${label}: an instance admin enabled the user (${enable.status})`);
          assert.strictEqual((await w.sotaiUser(u.id))?.disabled, true, `${label}: the refused enable changed the user`);
          // Positive control: the sync can enable the same user.
          expectStatus(await setActive(u.id, true), [200, 204], `${label}: sync enable`);
          assert.strictEqual((await scim.get(w.userUrl(u.id))).body?.active, true, `${label}: the sync could not enable the user`);
          assert.strictEqual((await w.sotaiUser(u.id))?.disabled, false, `${label}: Sotai still shows the user disabled after the sync enabled it`);
        }

        const active = await w.newUser('active-string', { active: 'True' });
        assert.strictEqual((await scim.get(w.userUrl(active.id))).body?.active, true, 'active "True" gave a disabled user');
      },
    },
    {
      id: '37', items: [37], title: 'A provisioned user is in everyone, can join a synced group and can receive a grant',
      async run() {
        const u = await w.step('provisioned user', () => w.newUser('member'));
        const session = await signInWithMicrosoft(u.email, u.externalId);
        need(session.user?.id === u.id ? true : undefined, `the Microsoft sign-in of the provisioned user did not open its account (see check 41): ${JSON.stringify(session.user)}`);
        const groupsOf = async () => auth.success(await auth.http('/api/me/groups', 'GET', undefined, { cookie: session.cookie }), 'GET /api/me/groups').body.groups as string[];
        assert.ok((await groupsOf()).includes('everyone'), 'the provisioned user is not a member of everyone');
        const key = randomUUID();
        expectStatus(await scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA], externalId: key, displayName: `Provisioned Members ${key.slice(0, 6)}` }), [201], 'fixture: POST /Groups');
        expectStatus(await scim.patch(w.groupUrl(key), patchOp('Add', 'members', [memberRef(u.id, 'User')])), [200, 204], 'PATCH add the provisioned user to a synced group');
        assert.deepEqual(valuesOf((await scim.get(w.groupUrl(key))).body), [u.id], 'the synced group does not list the provisioned user');
        assert.ok((await groupsOf()).includes(key), 'the provisioned user does not see the synced group in /api/me/groups');
        const space = await w.newSpace('Provisioned Access');
        await w.grant(space.id, u.id, 'viewer');
        const node = await auth.http(`/api/nodes/${space.id}`, 'GET', undefined, { cookie: session.cookie });
        assert.equal(node.status, 200, 'the provisioned user cannot read the space it was granted');
        assert.equal(node.body?.role, 'viewer');
      },
    },
    {
      id: '38', items: [38], title: 'POST /Users without a work email answers 400 and creates nothing',
      async run() {
        const stray = freshEmail('stray');
        const noEmails = userBody({ email: stray });
        delete noEmails.emails;

        const cases: Array<[string, Record<string, unknown>]> = [
          ['no emails attribute', noEmails],
          ['an empty emails array', { ...userBody({ email: stray }), emails: [] }],
          ['only a home email', { ...userBody({ email: stray }), emails: [{ primary: true, type: 'home', value: stray }] }],
          ['a work email with an empty value', { ...userBody({ email: stray }), emails: [{ primary: true, type: 'work', value: '' }] }],
          ['an email address as userName and no emails', { ...noEmails, userName: stray }],
        ];

        const before = (await w.sotaiUsers()).length;

        for (const [label, body] of cases) {
          expectScimError(await scim.post(`${V2}/Users`, body), 400, `POST /Users with ${label}`);
          assert.equal((await byExternalId(String(body.externalId))).totalResults, 0, `${label}: the refused POST created a user`);
        }

        assert.equal((await w.sotaiUsers()).length, before, 'refused POSTs changed the Sotai user list');
        assert.equal((await w.sotaiByEmail(stray)).length, 0, 'a refused POST created a user with the userName as email');
        // Positive control: the same body with a work email is accepted.
        expectStatus(await w.provision({ email: stray }), [201], 'positive control: POST /Users with a work email');
      },
    },
    {
      id: '39', items: [39], title: 'userName never finds or matches an account: a userName equal to a local email provisions a new user',
      async run() {
        const local = await w.localAccount('upn');

        for (const userName of [local.email, local.email.toUpperCase()]) {
          const email = freshEmail('upn.new');
          const externalId = randomUUID();
          const r = await w.provision({ email, externalId, userName });
          expectStatus(r, [201], `POST /Users with userName ${userName}`);
          assert.notEqual(r.body?.id, local.id, `userName ${userName} matched the local account`);
          assert.equal((await w.sotaiByEmail(email)).length, 1, 'the new user is not a separate Sotai user');
        }

        const kept = (await w.sotaiByEmail(local.email)).map((u) => u.id);
        assert.deepEqual(kept, [local.id], 'the local account changed or was duplicated');
        expectScimError(await scim.get(w.userUrl(local.id)), 404, 'the local account must stay local after the userName POSTs');
        const login = await w.login(local.email);
        assert.ok(login.r.status < 300 && login.browser.cookie, `the local password stopped working (${login.r.status})`);
        // Positive control: the work email of the same account does match it.
        const control = await w.convert(local);
        expectStatus(control.res, [200, 201], 'positive control: POST /Users with the work email of the local account');
        assert.equal(control.res.body?.id, local.id, 'positive control: the work email did not match the local account');
      },
    },
    {
      id: '40', items: [40], title: 'A second POST /Users with the same externalId creates no second user',
      async run() {
        const first = await w.step('provisioned user', () => w.newUser('twice'));
        const alice = need(w.fx.ms.alice, 'alice did not sign in');
        const before = (await w.sotaiUsers()).length;

        const retries: Array<[string, string, string]> = [
          ['the same externalId and email', first.externalId, first.email],
          ['the same externalId and another email', first.externalId, freshEmail('twice.other')],
          ['the externalId of a Microsoft user', need(alice.oid, 'alice has no oid'), freshEmail('twice.alice')],
        ];

        for (const [label, externalId, email] of retries) {
          const r = await w.provision({ externalId, email });
          const owner = externalId === first.externalId ? first.id : alice.id;
          assert.ok(r.status < 500, `${label}: ${describe(r)}`);
          assert.ok(r.status === 409 || (r.status < 300 && r.body?.id === owner), `${label}: the answer is neither 409 nor the existing user; ${describe(r)}`);
          const found = await byExternalId(externalId);
          assert.deepEqual(found.Resources.map((u) => u.id), [owner], `${label}: externalId is not held by one user`);
          assert.equal((await w.sotaiUsers()).length, before, `${label}: the Sotai user count changed`);
        }

        assert.equal((await w.sotaiUser(first.id))?.email, first.email, 'a second POST changed the email of the first user');
      },
    },
    {
      id: '41', items: [41], title: 'A Microsoft sign-in with the oid of a provisioned user opens its account',
      async run() {
        const same = await w.step('provisioned user', () => w.newUser('signin'));
        const other = await w.step('provisioned user', () => w.newUser('signin.other'));
        const before = (await w.sotaiUsers()).length;
        const a = await signInWithMicrosoft(same.email, same.externalId);
        assert.equal(a.user?.id, same.id, 'the sign-in with the oid and the work email did not open the provisioned account');
        // Entra can send another address than the one the sync sent; the oid still joins.
        const differentEmail = freshEmail('signin.upn');
        const b = await signInWithMicrosoft(differentEmail, other.externalId);
        assert.equal(b.user?.id, other.id, 'the sign-in with the oid and another email did not open the provisioned account');
        assert.equal((await w.sotaiUsers()).length, before, 'a sign-in created a new account');
        assert.equal((await w.sotaiByEmail(differentEmail)).length, 0, 'a sign-in created an account for the email claim');
        // Positive control: an oid that no user holds still creates a new account.
        const fresh = await signInWithMicrosoft(freshEmail('signin.new'), randomUUID());
        assert.ok(fresh.user && ![same.id, other.id].includes(fresh.user.id), 'positive control: a new oid must create a new account');
        assert.equal((await w.sotaiUsers()).length, before + 1);
      },
    },
    {
      id: '42', items: [42], title: 'The display name is displayName, else name.formatted, else "givenName familyName"',
      async run() {
        const name = { formatted: 'Dana A. Okoye', givenName: 'Dana', familyName: 'Okoye' };

        const cases: Array<[string, { displayName?: string; name: UserSpec['name'] }, string]> = [
          ['displayName, formatted and parts', { displayName: 'Dana Okoye (Lagos)', name }, 'Dana Okoye (Lagos)'],
          ['formatted and parts', { displayName: undefined, name }, 'Dana A. Okoye'],
          ['parts only', { displayName: undefined, name: { givenName: 'Dana', familyName: 'Okoye' } }, 'Dana Okoye'],
        ];

        for (const [label, spec, expected] of cases) {
          const u = await w.newUser('name', spec);
          assert.equal((await w.sotaiUser(u.id))?.name, expected, `${label}: Sotai display name`);
          const shown = (await scim.get(w.userUrl(u.id))).body?.displayName;

          if (shown !== undefined) assert.equal(shown, expected, `${label}: displayName in GET /Users/:id`);
        }
      },
    },
    {
      id: 'ms-user-create', items: [], title: 'Microsoft sample: POST /Users with the sample body (enterprise schema, roles, meta)',
      async run() {
        const body = userBody({ email: freshEmail('Test_User'), name: { formatted: 'givenName familyName', familyName: 'familyName', givenName: 'givenName' } });
        assert.ok((body.schemas as string[]).includes(ENTERPRISE_SCHEMA));
        const r = await scim.post(`${V2}/Users`, body);
        expectStatus(r, [201], 'POST /Users with the Microsoft sample');
        assert.equal(r.body?.externalId, body.externalId);
      },
    },
  ];
}
