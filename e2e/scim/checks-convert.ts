// Failure list items 43, 48 to 50 and 52 to 54 (layer L3): POST /scim/v2/Users
// with the work email of a local account converts it (INTENT rules 96, 97, 99,
// 103, 104). Items 44 to 47 and 51 are in checks-credentials.ts.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as auth from '../auth/client.ts';
import type { World } from './world.ts';
import {
  describe, expectList, expectScimError, expectStatus, need, patchOp, query, quoted, V2,
  type Check, type Res,
} from './scim.ts';

export function convertChecks(w: World): Check[] {
  const { scim } = w;
  const converts = [200, 201];
  const listed = async (id: string) => (await scim.get(w.userUrl(id))).status === 200;
  const setActive = (id: string, value: unknown) => scim.patch(w.userUrl(id), patchOp('Replace', 'active', value));
  const holders = async (externalId: string) => expectList(await scim.get(`${V2}/Users${query({ filter: `externalId eq ${quoted(externalId)}` })}`), 'filter on externalId').Resources;

  const refusedWithReason = (r: Res, status: number, what: string) => {
    expectScimError(r, status, what);
    assert.ok(typeof r.body?.reason === 'string' && r.body.reason.length > 0, `${what}: the refusal lost its reason code`);
  };

  return [
    {
      id: '43', items: [43], title: 'POST /Users with the work email of a non-admin local account converts that account',
      async run() {
        const local = await w.localAccount('convert');
        expectScimError(await scim.get(w.userUrl(local.id)), 404, 'before conversion the local account is not a SCIM user');
        const { res, externalId } = await w.convert(local, { userName: `upn.${randomUUID().slice(0, 8)}@contoso.example` });
        expectStatus(res, converts, 'POST /Users with the work email of a local account');
        assert.equal(res.body?.id, local.id, `a new user appeared instead of the conversion; ${describe(res)}`);
        assert.equal(res.body.externalId, externalId);
        assert.strictEqual(res.body.active, true);
        const one = await scim.get(w.userUrl(local.id));
        expectStatus(one, [200], 'GET /Users/:id after conversion');
        assert.equal(one.body.externalId, externalId);
        const accounts = await w.sotaiByEmail(local.email);
        assert.deepEqual(accounts.map((u) => u.id), [local.id], 'the conversion changed the number of accounts of that email');
        assert.strictEqual(accounts[0].isAdmin, false);
        assert.strictEqual(accounts[0].disabled, false);
      },
    },
    {
      id: '48', items: [48], title: 'An instance admin, active or disabled, is not converted: 403 forbidden',
      async run() {
        const active = await w.localAccount('admin.active', true);
        const disabled = await w.localAccount('admin.disabled', true);
        await w.step('disable the second admin', async () => auth.success(await auth.updateUser(w.admin, disabled.id, { disabled: true }), 'disable admin'));
        const before = (await w.sotaiUsers()).length;

        for (const [label, admin] of [['an active admin', active], ['a disabled admin', disabled]] as const) {
          const { res, externalId } = await w.convert(admin);
          refusedWithReason(res, 403, `POST /Users with the work email of ${label}`);
          assert.equal(res.body.reason, 'forbidden', `${label}: reason of the refusal`);
          assert.equal((await holders(externalId)).length, 0, `${label}: the refused POST left a user with its externalId`);
          expectScimError(await scim.get(w.userUrl(admin.id)), 404, `${label} must stay a local account`);
          const account = await w.sotaiUser(admin.id);
          assert.strictEqual(account?.isAdmin, true, `${label}: the account lost the admin role`);
          assert.strictEqual(account?.disabled, label === 'a disabled admin', `${label}: the refused POST changed the disabled flag`);
        }

        assert.equal((await w.sotaiUsers()).length, before, 'a refused conversion changed the number of accounts');
        const login = await w.login(active.email);
        assert.ok(login.r.status < 300 && login.browser.cookie, 'the active admin cannot sign in with its password after the refusal');
        // Positive control: the same request for a non-admin local account converts it.
        const plain = await w.localAccount('admin.control');
        expectStatus((await w.convert(plain)).res, converts, 'positive control: conversion of a non-admin account');
      },
    },
    {
      id: '49', items: [49], title: 'An account that is already synced is not converted again: 409',
      async run() {
        const local = await w.localAccount('twice');
        const first = await w.convert(local);
        expectStatus(first.res, converts, 'first conversion');
        const alice = need(w.fx.ms.alice, 'alice did not sign in');

        const again: Array<[string, string, string, string]> = [
          ['a converted account, another externalId', local.email, local.id, first.externalId],
          ['a converted account, work email in upper case', local.email.toUpperCase(), local.id, first.externalId],
          ['a Microsoft user', alice.email, alice.id, need(alice.oid, 'alice has no oid')],
        ];

        const before = (await w.sotaiUsers()).length;

        for (const [label, email, id, held] of again) {
          const other = randomUUID();
          const r = await w.provision({ email, externalId: other });
          expectScimError(r, 409, `POST /Users for ${label}`);
          assert.equal((await scim.get(w.userUrl(id))).body?.externalId, held, `${label}: the second POST changed its externalId`);
          assert.equal((await holders(other)).length, 0, `${label}: the refused POST left a user with the new externalId`);
        }

        assert.equal((await w.sotaiUsers()).length, before, 'a refused POST created an account');
      },
    },
    {
      id: '50', items: [50], title: 'The work email matches a local account without regard to case',
      async run() {
        for (const [label, change] of [['upper case', (e: string) => e.toUpperCase()], ['mixed case', (e: string) => e.replace(/^(.)(.*)@(.)/, (_m, a, b, c) => `${a.toUpperCase()}${b}@${c.toUpperCase()}`)]] as const) {
          const local = await w.localAccount('case');
          const sent = change(local.email);
          assert.notEqual(sent, local.email, 'fixture: the email must change by case');
          const { res } = await w.convert(local, { email: sent });
          expectStatus(res, converts, `POST /Users with the work email in ${label}`);
          assert.equal(res.body?.id, local.id, `the work email in ${label} did not match the local account; ${describe(res)}`);
          assert.equal((await w.sotaiByEmail(local.email)).length, 1, `${label}: a second account exists for the email`);
        }
      },
    },
    {
      id: '52', items: [52], title: 'A locally disabled account stays disabled after conversion',
      async run() {
        const disabled = await w.localAccount('disabled');
        await w.step('disable the account', async () => auth.success(await auth.updateUser(w.admin, disabled.id, { disabled: true }), 'disable'));
        const { res } = await w.convert(disabled, { active: true });
        assert.ok(res.status < 500, `conversion of a disabled account: ${describe(res)}`);

        if (res.status < 300) assert.notStrictEqual(res.body?.active, true, `the answer shows the converted disabled account as active; ${describe(res)}`);
        assert.strictEqual((await w.sotaiUser(disabled.id))?.disabled, true, 'the conversion enabled the disabled account');
        const shown = await scim.get(w.userUrl(disabled.id));

        if (shown.status === 200) assert.strictEqual(shown.body.active, false, 'GET /Users/:id shows the disabled account as active');
        // Positive control: an enabled account converted with the same body is active.
        const enabled = await w.localAccount('enabled');
        const control = await w.convert(enabled, { active: true });
        expectStatus(control.res, converts, 'positive control: conversion of an enabled account');
        assert.strictEqual(control.res.body?.active, true);
      },
    },
    {
      id: '53', items: [53], title: 'After conversion the sync can disable, enable and delete the account',
      async run() {
        const toggled = await w.localAccount('sync.toggle');
        const removed = await w.localAccount('sync.delete');
        expectStatus((await w.convert(toggled)).res, converts, 'convert the account that the sync toggles');
        expectStatus((await w.convert(removed)).res, converts, 'convert the account that the sync deletes');
        expectStatus(await setActive(toggled.id, false), [200, 204], 'sync disables the converted account');
        assert.strictEqual((await scim.get(w.userUrl(toggled.id))).body?.active, false);
        assert.strictEqual((await w.sotaiUser(toggled.id))?.disabled, true, 'Sotai does not show the converted account as disabled');
        expectStatus(await setActive(toggled.id, true), [200, 204], 'sync enables the converted account');
        assert.strictEqual((await scim.get(w.userUrl(toggled.id))).body?.active, true);
        assert.strictEqual((await w.sotaiUser(toggled.id))?.disabled, false, 'Sotai does not show the converted account as enabled');
        expectStatus(await scim.delete(w.userUrl(removed.id)), [200, 204], 'sync deletes the converted account');
        expectScimError(await scim.get(w.userUrl(removed.id)), 404, 'GET /Users/:id of the deleted converted account');
        assert.ok(!(await listed(removed.id)));
        const left = await w.sotaiUser(removed.id);
        assert.ok(!left || left.email !== removed.email, 'the deleted converted account still has its email');
      },
    },
    {
      id: '54', items: [54], title: 'After an admin removes the admin role, the sync converts the account',
      async run() {
        const admin = await w.localAccount('demoted', true);
        const refused = await w.convert(admin);
        refusedWithReason(refused.res, 403, 'positive control: conversion while the account is an admin');
        auth.success(await auth.updateUser(w.admin, admin.id, { isAdmin: false }), 'remove the admin role');
        const { res, externalId } = await w.convert(admin);
        expectStatus(res, converts, 'POST /Users after the admin role was removed');
        assert.equal(res.body?.id, admin.id, `the demoted account was not converted; ${describe(res)}`);
        assert.equal(res.body.externalId, externalId);
        // The role may be granted again; the account stays synced.
        auth.success(await auth.updateUser(w.admin, admin.id, { isAdmin: true }), 'grant the admin role again');
        assert.ok(await listed(admin.id), 'the converted account stopped being a synced user when it became admin again');
        assert.equal((await scim.get(w.userUrl(admin.id))).body?.externalId, externalId);
      },
    },
  ];
}
