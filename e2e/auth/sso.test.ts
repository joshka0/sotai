import assert from 'node:assert/strict';
import { beforeEach } from 'vitest';
import * as api from './client.js';
import { gate, unchanged } from './fixtures.js';

beforeEach(async () => { await api.reset(); });

gate(14, 'configured-tenant SSO provisions once with everyone and no admin rights', async () => {
  const a = await api.admin();
  const first = await api.sso('sso@example.com');
  await api.protectedOK({ cookie: first.browser.cookie });
  const users = await api.listUsers(a.cookie);
  const user = users.find(u => u.email === 'sso@example.com');
  assert.equal(user?.isAdmin, false);
  const state = await api.sessionPolicy(first.browser.cookie);
  // Sotai's session adapter exposes effective groups and explicit grants.
  assert.deepEqual(state.groups, ['everyone'], 'SSO account gets only everyone');
  assert.deepEqual(state.grants, [], 'SSO account gets no explicit grant');
  api.refused(await api.http(api.routes.users, 'GET', undefined, { cookie: first.browser.cookie }), [403]);
  const again = await api.sso('sso@example.com');
  await api.protectedOK({ cookie: again.browser.cookie });
  assert.equal((await api.listUsers(a.cookie)).filter(u => u.email === 'sso@example.com').length, 1);
});

gate(15, 'another tenant cannot provision an account', async () => {
  const a = await api.admin();
  await api.protectedOK({ cookie: (await api.sso('control@example.com')).browser.cookie });
  const before = await api.listUsers(a.cookie);
  const rejected = await api.sso('outside@example.com', 'valid', api.otherTenant);
  await api.ssoDenied(rejected); await unchanged(a, before);
});

for (const mode of ['signature', 'issuer', 'audience', 'nonce', 'expiry']) gate(16, `OIDC rejects wrong ${mode} without provisioning`, async () => {
  const a = await api.admin();
  await api.protectedOK({ cookie: (await api.sso('control@example.com')).browser.cookie });
  const before = await api.listUsers(a.cookie);
  const rejected = await api.sso('malformed@example.com', mode);
  assert.equal(rejected.stats.mode, mode);
  await api.ssoDenied(rejected); await unchanged(a, before);
});

gate(17, 'SSO cannot link an existing password account or change its login', async () => {
  const a = await api.admin();
  const m = await api.member(a, 'collision@example.com');
  await api.protectedOK({ cookie: (await api.sso('control@example.com')).browser.cookie });
  const before = await api.listUsers(a.cookie);
  const rejected = await api.sso(m.email);
  await api.ssoDenied(rejected); await unchanged(a, before);
  const errorText = `${rejected.last.text} ${new URL(rejected.url, api.base).search}`;
  assert.ok(/account|link|exist|email/i.test(errorText), 'collision must give a clear account-link error');
  const signed = await api.login(m.email);
  api.success(signed.r, 'original password still works');
  await api.protectedOK({ cookie: signed.browser.cookie });
});

gate(18, 'disabled SSO account cannot sign in again', async () => {
  const a = await api.admin();
  const first = await api.sso('disabled-sso@example.com');
  await api.protectedOK({ cookie: first.browser.cookie });
  const user = (await api.listUsers(a.cookie)).find(u => u.email === 'disabled-sso@example.com');
  api.success(await api.updateUser(a, api.field(user, 'id'), { disabled: true }), 'disable SSO account');
  const before = await api.listUsers(a.cookie);
  await api.ssoDenied(await api.sso('disabled-sso@example.com'));
  await unchanged(a, before); await api.noProtected({ cookie: first.browser.cookie });
});
