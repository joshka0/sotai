// L3, L7-L21, L30: what the server refuses, at /link-social and at the callback, and the row it must not write.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { Case } from '../theme/evidence.ts';
import { note } from '../theme/evidence.ts';
import { APP_ID, ISSUER, OTHER_TENANT, TENANT } from './fakeEntra.ts';
import { email } from './world.ts';
import { EVIL, EXPIRED, type LinkKit } from './linkKit.ts';

export function refusalCases(k: LinkKit): Case[] {
  const { w, b, entraOf, allFor, states, userRow, person, linkBody, startLink, linkHttp, replay, second, succeeded, refusedWith, home, linkButton, signedIn, linkInBrowser, alertIn, f } = k;

  return [
    { id: 'L3', name: 'a signed-out POST /link-social is 401, writes no state and returns no Microsoft address', run: async () => {
      const before = await states(), mark = f.mark();
      const wire = await startLink(undefined);
      assert.equal(wire.status, 401, `signed out: ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(wire.body?.url, undefined, 'a Microsoft address came back');
      assert.doesNotMatch(wire.text, /oauth2\/v2\.0\/authorize/, 'the answer names the Microsoft authorize address');
      assert.equal(await states(), before, 'a state row was written');
      assert.equal(f.since(mark).length, 0, 'the server talked to Microsoft');
    } },

    { id: 'L15', name: 'POST /link-social for another provider (google, the built-in microsoft) is 400 LINK_NOT_ALLOWED and writes no state', run: async () => {
      const actor = await person('other-provider');

      for (const provider of ['google', 'microsoft']) {
        const before = await states();
        const wire = await startLink(actor.cookie, linkBody({ provider }));
        assert.equal(wire.status, 400, `${provider}: ${wire.status} ${wire.text.slice(0, 200)}`);
        assert.equal(wire.body?.code, 'LINK_NOT_ALLOWED', `${provider}: refused by another check: ${wire.text.slice(0, 200)}`);
        assert.equal(await states(), before, `${provider}: a state row was written`);
      }

      assert.equal(w.ok(await startLink(actor.cookie), 'control: entra').redirect, true, 'control: the same session may start an entra link');
    } },

    { id: 'L16', name: 'POST /link-social with an idToken (signed, matching email, allowed tenant) is 400 LINK_NOT_ALLOWED and writes no row', run: async () => {
      const actor = await person('id-token');
      const oid = randomUUID();
      const token = f.accessToken({ iss: ISSUER, aud: APP_ID, tid: TENANT, oid, sub: `sub-${oid}`, email: actor.email, preferred_username: actor.email, name: 'Id Token' });
      const wire = await startLink(actor.cookie, { provider: 'entra', idToken: { token } });
      assert.equal(wire.status, 400, `idToken: ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(wire.body?.code, 'LINK_NOT_ALLOWED', `refused by another check: ${wire.text.slice(0, 200)}`);
      assert.deepEqual(await allFor(oid), [], 'a row was written for the token');
      assert.deepEqual(await entraOf(actor.id), []);
    } },

    { id: 'L18', name: 'a foreign-origin callbackURL or errorCallbackURL is 403 and writes no state', run: async () => {
      const actor = await person('foreign-callback');

      for (const [field, value] of [['callbackURL', `${EVIL}/collect`], ['errorCallbackURL', `${EVIL}/collect`]] as const) {
        const before = await states();
        const wire = await startLink(actor.cookie, linkBody({ [field]: value }));
        assert.equal(wire.status, 403, `${field}: ${wire.status} ${wire.text.slice(0, 200)}`);
        assert.equal(await states(), before, `${field}: a state row was written`);
      }
    } },

    { id: 'L19', name: 'a cross-site POST /link-social (foreign Origin) is 403 and writes no state', run: async () => {
      const actor = await person('cross-site');
      const before = await states();
      const wire = await startLink(actor.cookie, linkBody(), { Origin: EVIL });
      assert.equal(wire.status, 403, `foreign Origin: ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(await states(), before, 'a state row was written');
    } },

    { id: 'L17', name: 'POST /api/auth/unlink-account is 404 and the linked row stays', run: async () => {
      const actor = await person('unlink');
      const oid = randomUUID();
      succeeded(await linkHttp(actor, { email: actor.email, oid }), 'link');

      for (const body of [{ providerId: 'entra' }, { providerId: 'entra', accountId: oid }]) {
        const wire = await w.http('/api/auth/unlink-account', 'POST', body, { cookie: actor.cookie });
        assert.equal(wire.status, 404, `unlink ${JSON.stringify(body)}: ${wire.status} ${wire.text.slice(0, 200)}`);
      }

      assert.deepEqual((await entraOf(actor.id)).map((r) => r.account_id), [oid], 'the row is gone');
    } },

    { id: 'L7', name: 'a Microsoft email that differs: no row, email_does_not_match, its own message, the user unchanged', run: async () => {
      const actor = await person('mismatch');
      const before = await userRow(actor.id);
      const oid = randomUUID();
      const { path } = await home(actor);
      const page = await signedIn(actor, path);
      await linkInBrowser(page, { email: email('someone-else'), oid });
      await b.shot(page, 'link-email-mismatch');
      assert.match(await alertIn(page), /different email address/, 'the email-mismatch message');
      assert.equal(await linkButton(page).isVisible(), true, 'the button is offered again');
      assert.deepEqual(await allFor(oid), [], 'a row was written');
      assert.equal(await userRow(actor.id), before, 'the user changed');
      const r = await linkHttp(actor, { email: email('someone-else'), oid });
      refusedWith(r, 'email_does_not_match', 'over HTTP');
      assert.deepEqual(await allFor(oid), []);
    } },

    { id: 'L8', name: 'a tenant that is not allowed: no row, tenant_not_allowed, the tenant message', run: async () => {
      const actor = await person('tenant');
      const oid = randomUUID();
      const { path } = await home(actor);
      const page = await signedIn(actor, path);
      await linkInBrowser(page, { email: actor.email, oid, tenant: OTHER_TENANT });
      await b.shot(page, 'link-tenant');
      assert.match(await alertIn(page), /organization can't be linked/, 'the tenant message');
      assert.deepEqual(await allFor(oid), []);
      refusedWith(await linkHttp(actor, { email: actor.email, oid, tenant: OTHER_TENANT }), 'tenant_not_allowed', 'over HTTP');
      assert.deepEqual(await allFor(oid), []);
    } },

    { id: 'L9', name: "an oid linked to user B: A's link adds no row, account_already_linked_to_different_user, the message, B's row unchanged", run: async () => {
      const oid = randomUUID();
      const blair = await w.ssoHttp({ email: email('blair'), oid, name: 'Blair Reed' });
      assert.ok(blair.user, 'control: B signs in with Microsoft');
      const rowB = JSON.stringify(await w.rows("SELECT user_id, account_id, tenant_id, updated_at, access_token FROM accounts WHERE provider_id = 'entra' AND account_id = $1", [oid]));
      const alex = await person('alex');
      const { path } = await home(alex);
      const page = await signedIn(alex, path);
      await linkInBrowser(page, { email: alex.email, oid });
      await b.shot(page, 'link-linked-elsewhere');
      assert.match(await alertIn(page), /already linked to another user/, 'the linked-elsewhere message');
      refusedWith(await linkHttp(alex, { email: alex.email, oid }), 'account_already_linked_to_different_user', 'over HTTP');
      assert.deepEqual((await allFor(oid)).map((r) => r.user_id), [blair.user.id], 'the oid has another owner or a second row');
      assert.equal(JSON.stringify(await w.rows("SELECT user_id, account_id, tenant_id, updated_at, access_token FROM accounts WHERE provider_id = 'entra' AND account_id = $1", [oid])), rowB, "B's row changed");
      assert.deepEqual(await entraOf(alex.id), []);
    } },

    { id: 'L10', name: 'a user with oid X who links oid Y: microsoft_already_linked, only X remains', run: async () => {
      const actor = await person('second-oid');
      const x = randomUUID(), y = randomUUID();
      succeeded(await linkHttp(actor, { email: actor.email, oid: x }), 'link X');
      refusedWith(await linkHttp(actor, { email: actor.email, oid: y }), 'microsoft_already_linked', 'link Y');
      assert.deepEqual((await entraOf(actor.id)).map((r) => r.account_id), [x]);
      assert.deepEqual(await allFor(y), []);
    } },

    { id: 'L11', name: 'linking the same oid again succeeds and keeps one row', run: async () => {
      const actor = await person('relink');
      const oid = randomUUID();
      succeeded(await linkHttp(actor, { email: actor.email, oid }), 'first link');
      succeeded(await linkHttp(actor, { email: actor.email, oid }), 'second link');
      assert.deepEqual((await allFor(oid)).map((r) => r.user_id), [actor.id]);
    } },

    { id: 'L12', name: 'a user disabled between the start and the callback: no row, ACCOUNT_DISABLED', run: async () => {
      const actor = await person('disabled-midway');
      const oid = randomUUID();

      const r = await linkHttp(actor, { email: actor.email, oid }, { beforeCallback: async () => {
        w.ok(await w.http(`/api/users/${actor.id}`, 'PATCH', { disabled: true }, { cookie: w.admin.cookie }), 'disable the user');
      } });

      note(`landed at ${r.landed.pathname}${r.landed.search}`);
      refusedWith(r, 'ACCOUNT_DISABLED', 'disabled');
      assert.deepEqual(await allFor(oid), []);
    } },

    { id: 'L13', name: 'a system user (marked in the database between the start and the callback): no row, SYSTEM_ACCOUNT', run: async () => {
      const actor = await person('system-midway');
      const oid = randomUUID();

      const r = await linkHttp(actor, { email: actor.email, oid }, { beforeCallback: async () => {
        await w.db.query('UPDATE users SET is_system = true WHERE id = $1', [actor.id]);
      } });

      refusedWith(r, 'SYSTEM_ACCOUNT', 'system');
      assert.deepEqual(await allFor(oid), []);
    } },

    { id: 'L14', name: "implicit linking stays off: a signed-out Microsoft sign-in for a password account's email is account_not_linked, no row, no session; the password works", run: async () => {
      const actor = await person('implicit');
      const oid = randomUUID();
      const sso = await w.ssoHttp({ email: actor.email, oid });
      assert.equal(new URL(sso.landed).searchParams.get('error'), 'account_not_linked', `landed at ${sso.landed}`);
      assert.ok(!sso.user, `the Microsoft sign-in got a session for ${JSON.stringify(sso.user)}`);
      assert.deepEqual(await allFor(oid), [], 'a row was written');
      assert.deepEqual(await entraOf(actor.id), []);
      assert.equal((await w.passwordLogin(actor.email)).status, 200, 'the password stopped working');
    } },

    { id: 'L20', name: 'a replayed callback is refused with an expired-state code and adds no row', run: async () => {
      const actor = await person('replay');
      const oid = randomUUID();
      const first = await linkHttp(actor, { email: actor.email, oid });
      succeeded(first, 'link');
      assert.ok(first.callback, 'the callback address was seen');
      const again = await replay(first.callback, actor.cookie);
      note(`replay landed at ${again.pathname}${again.search}`);
      assert.ok(EXPIRED.includes(again.searchParams.get('error') ?? ''), `replay: ${again.href}`);
      assert.deepEqual((await allFor(oid)).map((r) => r.user_id), [actor.id]);
      assert.equal(await w.count("SELECT count(*) n FROM accounts WHERE user_id = $1 AND provider_id = 'entra'", [actor.id]), 1);
    } },

    { id: 'L21', name: 'a callback completed in another browser (another session, no state cookie) is a state mismatch; no row for either user', run: async () => {
      const alex = await person('starter'), blair = await person('finisher');
      const oid = randomUUID();
      const r = await linkHttp(alex, { email: alex.email, oid }, { callbackCookie: blair.cookie });
      note(`landed at ${r.landed.pathname}${r.landed.search}`);
      assert.ok(EXPIRED.includes(r.landed.searchParams.get('error') ?? ''), `landed at ${r.landed.href}`);
      assert.deepEqual(await allFor(oid), []);
      assert.deepEqual(await entraOf(alex.id), []);
      assert.deepEqual(await entraOf(blair.id), []);
    } },

    { id: 'L30', name: 'an ID token without a UUID oid: unable_to_get_user_info, no row by sub or by the bad oid', run: async () => {
      const actor = await person('no-oid');
      const sub = `sub-${randomUUID()}`;

      for (const [label, claims] of [['no oid', { oid: undefined, sub }], ['oid is not a UUID', { oid: 'legacy-object-7', sub }]] as const) {
        const r = await linkHttp(actor, { email: actor.email, oid: randomUUID(), claims });
        refusedWith(r, 'unable_to_get_user_info', label);
      }

      assert.deepEqual(await allFor(sub), [], 'a row keyed by sub');
      assert.deepEqual(await allFor('legacy-object-7'), [], 'a row keyed by the bad oid');
      assert.deepEqual(await entraOf(actor.id), []);
    } },

  ];
}
