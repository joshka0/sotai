// Failure list items 44 to 47 and 51 (layer L3): what conversion keeps (id,
// access, history), what it ends (password, browser sessions), what it leaves
// (personal access tokens, OAuth connections), and its audit entry
// (INTENT rules 96, 100, 101). The credentials are real: a password sign-in
// before conversion, a personal access token, an OAuth grant through consent.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import * as auth from '../auth/client.ts';
import { auditRows, signInWithMicrosoft, type World } from './world.ts';
import { describe, expectScimError, expectStatus, need, patchOp, type Check } from './scim.ts';

export function credentialChecks(w: World): Check[] {
  const { scim } = w;
  const converts = [200, 201];

  const signedIn = async (email: string) => {
    const { r, browser } = await w.login(email);

    return w.step(`password sign-in of ${email}`, async () => {
      auth.success(r, 'password sign-in');
      assert.ok(browser.cookie, 'no session cookie');

      return browser.cookie;
    });
  };

  const pageHistory = async (page: string, cookie: string) => auth.success(await auth.http(`/api/pages/${page}/history`, 'GET', undefined, { cookie }), 'page history').body.history as unknown[];

  return [
    {
      id: '44', items: [44], title: 'Conversion keeps the id, grants, group memberships, agents and page history',
      async run() {
        const local = await w.localAccount('keeps');
        const space = await w.newSpace('Keeps Access');
        await w.grant(space.id, local.id, 'editor');
        const groupKey = `keeps-${randomUUID().slice(0, 8)}`;
        await w.step('local group', async () => {
          auth.success(await auth.http('/api/groups', 'POST', { key: groupKey, name: 'Keeps Group' }, { cookie: w.admin.cookie }), 'create group');
          // Rule 8: only a group manager changes members; an instance admin appoints managers.
          auth.success(await auth.http(`/api/groups/${groupKey}/managers/${w.admin.id}`, 'PUT', undefined, { cookie: w.admin.cookie }), 'appoint the admin as manager');
          auth.success(await auth.http(`/api/groups/${groupKey}/members/user/${local.id}`, 'PUT', undefined, { cookie: w.admin.cookie }), 'add member');
        });
        const agent = await w.step('agent', async () => auth.success(await auth.http('/api/agents', 'POST', { maximum: 'editor', scopes: null }, { cookie: local.cookie }), 'create agent').body);

        const page = await w.step('page with history', async () => {
          const made = auth.success(await auth.http(auth.routes.pages, 'POST', { space: space.slug, parentPath: '', title: 'Quarterly plan' }, { cookie: local.cookie }), 'create page').body;
          auth.success(await auth.http(`/api/pages/${made.id}`, 'PUT', { markdown: '# Quarterly plan\n\nWritten before the conversion.' }, { cookie: local.cookie }), 'write page');

          return auth.field(made, 'id');
        });

        let before: unknown[] = [];

        for (let i = 0; i < 20 && before.length === 0; i++) {
          before = await pageHistory(page, local.cookie);

          if (before.length === 0) await delay(500);
        }

        need(before.length > 0 ? true : undefined, 'the page has no history entry before conversion');
        await auth.protectedOK({ token: auth.field(agent, 'token') });

        const { res, externalId } = await w.convert(local);
        expectStatus(res, converts, 'conversion');
        assert.equal(res.body?.id, local.id, `the converted account changed id; ${describe(res)}`);

        const session = await signInWithMicrosoft(local.email, externalId);
        assert.equal(session.user?.id, local.id, 'the Microsoft sign-in did not open the converted account');
        const node = await auth.http(`/api/nodes/${space.id}`, 'GET', undefined, { cookie: session.cookie });
        assert.equal(node.status, 200, 'the converted account lost its grant');
        assert.equal(node.body?.role, 'editor', 'the converted account has another role on the space');
        const groups = auth.success(await auth.http('/api/me/groups', 'GET', undefined, { cookie: session.cookie }), 'GET /api/me/groups').body.groups as string[];
        assert.ok(groups.includes(groupKey), 'the converted account left its local group');
        const viaAgent = await auth.http(`/api/nodes/${space.id}`, 'GET', undefined, { token: auth.field(agent, 'token') });
        assert.equal(viaAgent.status, 200, 'the agent of the converted account stopped working');
        assert.deepEqual(await pageHistory(page, session.cookie), before, 'the page history changed');
        assert.equal(auth.success(await auth.http(`/api/pages/${page}`, 'GET', undefined, { cookie: session.cookie }), 'read the page').status, 200);
      },
    },
    {
      id: '45', items: [45], title: 'After conversion the old password does not sign in',
      async run() {
        const local = await w.localAccount('password');
        const control = await w.login(local.email);
        assert.ok(control.r.status < 300 && control.browser.cookie, 'positive control: the password must sign in before conversion');
        const { res, externalId } = await w.convert(local);
        expectStatus(res, converts, 'conversion');

        for (const email of [local.email, local.email.toUpperCase()]) {
          const { r, browser } = await w.login(email);
          assert.ok(r.status >= 400 && r.status < 500, `the old password signed in as ${email} after conversion (${r.status})`);
          await auth.noProtected({ cookie: browser.cookie });
        }

        // The account itself lives on: the person signs in through Microsoft.
        assert.equal((await signInWithMicrosoft(local.email, externalId)).user?.id, local.id, 'the converted account cannot sign in through Microsoft');
      },
    },
    {
      id: '46', items: [46], title: 'After conversion the browser sessions of the account are refused',
      async run() {
        const local = await w.localAccount('sessions');
        const cookies = { invitation: local.cookie, password: await signedIn(local.email) };

        for (const [label, cookie] of Object.entries(cookies)) await w.step(`session ${label} works`, () => auth.protectedOK({ cookie }));
        const { res, externalId } = await w.convert(local);
        expectStatus(res, converts, 'conversion');

        for (const [label, cookie] of Object.entries(cookies)) {
          await auth.noProtected({ cookie });
          const session = await auth.http(auth.routes.session, 'GET', undefined, { cookie });
          assert.ok(!session.body?.user, `the ${label} session still identifies the user after conversion`);
        }

        // Positive controls: other sessions and a new Microsoft session work.
        await auth.protectedOK({ cookie: w.admin.cookie });
        await auth.protectedOK({ cookie: (await signInWithMicrosoft(local.email, externalId)).cookie });
      },
    },
    {
      id: '47', items: [47], title: 'A personal access token and an OAuth connection keep working after conversion, until the sync disables the user',
      async run() {
        const local = await w.localAccount('tokens');
        const cookie = await signedIn(local.email);
        const pat = await w.step('personal access token', () => auth.token(cookie));
        const grant = await w.step('OAuth connection', () => auth.grant({ id: local.id, email: local.email, cookie }));
        await w.step('token and connection work before conversion', async () => {
          await auth.protectedOK({ token: pat.secret });
          auth.success(await auth.mcp({ token: grant.access }), 'MCP with the OAuth token');
        });
        const { res } = await w.convert(local);
        expectStatus(res, converts, 'conversion');
        await auth.protectedOK({ token: pat.secret });
        auth.success(await auth.mcp({ token: grant.access }), 'MCP with the OAuth token after conversion');
        const refreshed = auth.success(await auth.refresh(grant), 'OAuth refresh after conversion');
        auth.success(await auth.mcp({ token: auth.field(refreshed.body, 'access_token') }), 'MCP with the refreshed OAuth token');
        // Control: the sync disabling the user does end both.
        expectStatus(await scim.patch(w.userUrl(local.id), patchOp('Replace', 'active', false)), [200, 204], 'sync disables the converted account');
        need((await auth.http(auth.routes.protected[0], 'GET', undefined, { token: pat.secret })).status === 401 ? true : undefined, 'control: the token still works after the sync disabled its owner');
        need((await auth.mcp({ token: auth.field(refreshed.body, 'access_token') })).status === 401 ? true : undefined, 'control: the OAuth token still works after the sync disabled its owner');
      },
    },
    {
      id: '51', items: [51], title: 'Each conversion writes one user.converted audit entry without personal data; a refused one writes none',
      async run() {
        const local = await w.localAccount('audit');
        const admin = await w.localAccount('audit.admin', true);
        const userName = `upn.${randomUUID().slice(0, 8)}@contoso.example`;
        const refused = await w.convert(admin);
        expectScimError(refused.res, 403, 'conversion of an admin');
        const first = await w.convert(local, { userName, displayName: 'Audited Person' });
        expectStatus(first.res, converts, 'conversion');
        let rows = auditRows('user.converted', local.id);

        for (let i = 0; i < 20 && rows.length === 0; i++) {
          await delay(500);
          rows = auditRows('user.converted', local.id);
        }

        assert.equal(rows.length, 1, `expected one user.converted entry for the account, found ${rows.length}`);
        const row = rows[0];
        assert.ok(row.at, 'the entry has no time');
        assert.equal(row.target, local.id, 'the entry names another target');
        assert.equal(row.actor_id, null, 'the actor of a sync conversion is not a user');
        assert.match(JSON.stringify(row.meta ?? ''), /scim|sync/i, 'the entry does not name the sync as actor');
        const text = JSON.stringify(row).toLowerCase();
        assert.ok(text.includes(first.externalId.toLowerCase()), 'the entry lacks the Entra object id');

        for (const secret of [local.email, local.email.split('@')[0], 'invited user', 'audited person', userName]) {
          assert.ok(!text.includes(secret.toLowerCase()), `the entry holds personal data: ${secret}`);
        }

        // A second POST for the same account is refused and writes nothing.
        expectScimError((await w.convert(local)).res, 409, 'second conversion');
        assert.equal(auditRows('user.converted', local.id).length, 1, 'a refused second conversion wrote an entry');
        assert.equal(auditRows('user.converted', admin.id).length, 0, 'the refused conversion of an admin wrote an entry');
      },
    },
  ];
}
