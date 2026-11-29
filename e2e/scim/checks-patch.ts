// Failure list items 55 to 59 (layer L2): PATCH /scim/v2/Users/:id, and the
// two Microsoft sample PATCH bodies for a user.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { clientError, freshEmail, type World } from './world.ts';
import { describe, expectScimError, expectStatus, PATCH_SCHEMA, patchOp, type Check, type Res } from './scim.ts';

const WORK_EMAIL = 'emails[type eq "work"].value';

const pathless = (op: string, value: unknown) => ({ schemas: [PATCH_SCHEMA], Operations: [{ op, value }] });

const operations = (...list: Array<{ op: string; path: string; value: unknown }>) => ({ schemas: [PATCH_SCHEMA], Operations: list });

export function patchChecks(w: World): Check[] {
  const { scim } = w;
  const patch = (id: string, body: unknown) => scim.patch(w.userUrl(id), body);
  const shown = async (id: string) => (await scim.get(w.userUrl(id))).body;
  const disabled = async (id: string) => (await w.sotaiUser(id))?.disabled;
  const workEmail = (user: any) => String((user?.emails ?? []).find((e: any) => e.type === 'work')?.value ?? '').toLowerCase();

  // Applies one body and proves it took effect on both sides, so a 2xx that did nothing fails.
  const toggles = async (id: string, label: string, off: unknown, on: unknown) => {
    expectStatus(await patch(id, off), [200, 204], `${label}: set inactive`);
    assert.strictEqual((await shown(id)).active, false, `${label}: GET /Users/:id still shows an active user`);
    assert.strictEqual(await disabled(id), true, `${label}: Sotai does not show the user as disabled`);
    expectStatus(await patch(id, on), [200, 204], `${label}: set active`);
    assert.strictEqual((await shown(id)).active, true, `${label}: GET /Users/:id still shows an inactive user`);
    assert.strictEqual(await disabled(id), false, `${label}: Sotai does not show the user as enabled`);
  };

  const refusedLocal = (r: Res, label: string) => {
    assert.ok(clientError(r), `${label}: a PATCH of a local account must be refused; ${describe(r)}`);
    assert.ok(typeof r.body?.reason === 'string' && r.body.reason.length > 0, `${label}: the refusal lost its reason code; ${describe(r)}`);
  };

  return [
    {
      id: '55', items: [55], title: 'PATCH accepts op in any case and a pathless value object',
      async run() {
        const u = await w.step('synced user', () => w.newUser('ops'));

        for (const op of ['Replace', 'replace', 'REPLACE']) await toggles(u.id, `op ${op}`, patchOp(op, 'active', false), patchOp(op, 'active', true));
        await toggles(u.id, 'pathless value object', pathless('Replace', { active: false }), pathless('replace', { active: true }));
        expectStatus(await patch(u.id, pathless('Replace', { displayName: 'Dana Okoye-Adeyemi' })), [200, 204], 'pathless displayName');
        assert.equal((await w.sotaiUser(u.id))?.name, 'Dana Okoye-Adeyemi', 'the pathless displayName did not rename the user');
      },
    },
    {
      id: '56', items: [56], title: 'active as the string "False" or "True" is read as a boolean',
      async run() {
        const u = await w.step('synced user', () => w.newUser('strings'));
        await toggles(u.id, 'path active', patchOp('Replace', 'active', 'False'), patchOp('Replace', 'active', 'True'));
        await toggles(u.id, 'pathless active', pathless('Replace', { active: 'False' }), pathless('Replace', { active: 'True' }));
      },
    },
    {
      id: '57', items: [57], title: 'The sync cannot change the display name or work email of a local account',
      async run() {
        const local = await w.localAccount('nosync');
        const before = await w.sotaiUser(local.id);
        const newEmail = freshEmail('nosync.new');

        const attempts: Array<[string, unknown]> = [
          ['Replace displayName', patchOp('Replace', 'displayName', 'Renamed By Sync')],
          ['pathless displayName', pathless('Replace', { displayName: 'Renamed By Sync' })],
          ['Replace work email', patchOp('Replace', WORK_EMAIL, newEmail)],
          ['pathless work email', pathless('Replace', { [WORK_EMAIL]: newEmail })],
        ];

        for (const [label, body] of attempts) refusedLocal(await patch(local.id, body), label);
        const after = await w.sotaiUser(local.id);
        assert.equal(after?.name, before?.name, 'the sync renamed a local account');
        assert.equal(after?.email, before?.email, 'the sync changed the email of a local account');
        assert.equal((await w.sotaiByEmail(newEmail)).length, 0, 'an account holds the email that the sync sent for a local account');
        const login = await w.login(local.email);
        assert.ok(login.r.status < 300 && login.browser.cookie, 'the local account cannot sign in after the refused PATCHes');
        // Positive control: the same PATCH renames a synced user.
        const synced = await w.step('synced user', () => w.newUser('rename'));
        expectStatus(await patch(synced.id, patchOp('Replace', 'displayName', 'Renamed By Sync')), [200, 204], 'positive control: rename of a synced user');
        assert.equal((await w.sotaiUser(synced.id))?.name, 'Renamed By Sync');
      },
    },
    {
      id: '58', items: [58], title: 'A work-email change to an address that another account holds answers 409',
      async run() {
        const user = await w.step('synced user', () => w.newUser('mail'));
        const peer = await w.step('synced user', () => w.newUser('mail.peer'));
        const local = await w.localAccount('mail.local');

        const taken: Array<[string, string]> = [
          ['the email of a local account', local.email],
          ['the email of a synced user', peer.email],
          ['the email of a synced user in upper case', peer.email.toUpperCase()],
        ];

        for (const [label, email] of taken) {
          expectScimError(await patch(user.id, patchOp('Replace', WORK_EMAIL, email)), 409, `Replace work email with ${label}`);
          assert.equal((await w.sotaiUser(user.id))?.email, user.email, `${label}: the refused PATCH changed the email`);
        }

        assert.equal((await w.sotaiByEmail(peer.email)).length, 1, 'two accounts hold the email of the peer');
        // Positive control: a free address is accepted and shows on both sides.
        const free = freshEmail('mail.free');
        expectStatus(await patch(user.id, patchOp('Replace', WORK_EMAIL, free)), [200, 204], 'positive control: change to a free email');
        assert.equal((await w.sotaiUser(user.id))?.email, free, 'Sotai does not show the new email');
        assert.equal(workEmail(await shown(user.id)), free, 'GET /Users/:id does not show the new email');
      },
    },
    {
      id: '59', items: [59], title: 'Unsupported attributes (userName, name.givenName) do not make PATCH fail',
      async run() {
        const u = await w.step('synced user', () => w.newUser('unsupported'));

        const unsupported = operations(
          { op: 'Replace', path: 'userName', value: `upn.${randomUUID().slice(0, 8)}@contoso.example` },
          { op: 'Replace', path: 'name.givenName', value: 'Renamed' },
          { op: 'Replace', path: 'name.familyName', value: 'Person' },
        );

        expectStatus(await patch(u.id, unsupported), [200, 204], 'PATCH of unsupported attributes only');
        assert.equal((await w.sotaiUser(u.id))?.email, u.email, 'an unsupported attribute changed the email');
        // The supported operation next to an unsupported one still applies.
        const mixed = operations({ op: 'Replace', path: 'userName', value: 'ignored@contoso.example' }, { op: 'Replace', path: 'active', value: false });
        expectStatus(await patch(u.id, mixed), [200, 204], 'PATCH of an unsupported and a supported attribute');
        assert.strictEqual((await shown(u.id)).active, false, 'the supported operation was dropped');
        assert.strictEqual(await disabled(u.id), true);
      },
    },
    {
      id: 'ms-user-patch', items: [], title: 'Microsoft sample: PATCH of a multi-valued email with a name, and of userName',
      async run() {
        const u = await w.step('synced user', () => w.newUser('sample'));
        const email = freshEmail('updatedEmail');
        expectStatus(await patch(u.id, operations(
          { op: 'Replace', path: WORK_EMAIL, value: email },
          { op: 'Replace', path: 'name.familyName', value: 'updatedFamilyName' },
        )), [200, 204], 'sample: Update User [Multi-valued properties]');
        // Sotai stores emails lower-cased (citext), so the stored address may differ from the sent one in case only.
        assert.equal(String((await w.sotaiUser(u.id))?.email).toLowerCase(), email.toLowerCase(), 'the sample email change did not apply');
        expectStatus(await patch(u.id, operations({ op: 'Replace', path: 'userName', value: '5b50642d-79fc-4410-9e90-4d77a8c9a4b6' })), [200, 204], 'sample: Update User [Single-valued properties]');
      },
    },
  ];
}
