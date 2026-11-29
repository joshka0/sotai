import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { beforeEach } from 'vitest';
import * as api from './client.js';
import { gate, unchanged } from './fixtures.js';

beforeEach(async () => { await api.reset(); });

async function invites(cookie: string) {
  return api.array(api.success(await api.http(api.routes.invites, 'GET', undefined, { cookie }), 'observe invitations').body, 'invites');
}

gate(1, 'uninvited signup creates no account', async () => {
  const attempted = await api.signup('uninvited@example.com');
  api.refused(attempted.r);
  const a = await api.admin();
  assert.ok(!(await api.listUsers(a.cookie)).some(u => u.email === 'uninvited@example.com'), 'uninvited email must have no user row');
  await api.noProtected({ cookie: attempted.browser.cookie });
});

gate(2, 'bootstrap creates exactly one admin and refuses other addresses', async () => {
  const a = await api.admin();
  const before = await api.listUsers(a.cookie);
  api.refused((await api.signup(api.bootstrapEmail)).r);
  api.refused((await api.signup('other@example.com')).r);
  await unchanged(a, before);
  assert.equal(before.filter(u => u.isAdmin && u.email === api.bootstrapEmail).length, 1);
});

gate(3, 'empty instance with bootstrap unset refuses every signup', async () => {
  await api.reset({ bootstrap: false });
  const attempted = await api.signup(api.bootstrapEmail);
  api.refused(attempted.r);
  const other = await api.signup('other@example.com');
  api.refused(other.r);
  await api.noProtected({ cookie: attempted.browser.cookie });
  // Enable the observer only AFTER the attempts, without resetting storage.
  await api.reset({ keepDatabase: true });
  const a = await api.admin();
  const users = await api.listUsers(a.cookie);
  assert.deepEqual(users.map(u => u.email), [api.bootstrapEmail], 'only the later bootstrap observer may exist');
});

gate(4, 'invitation is bound to its email and a refusal does not consume it', async () => {
  const a = await api.admin();
  const invitation = await api.invite(a.cookie, 'invited@example.com');
  const before = await api.listUsers(a.cookie);
  const rejected = await api.accept(invitation.token, 'intruder@example.com');
  api.refused(rejected.r);
  await unchanged(a, before);
  await api.noProtected({ cookie: rejected.browser.cookie });
  api.success((await api.accept(invitation.token, 'invited@example.com')).r, 'right email can still accept');
});

gate(4, 'expired invitation creates no account', async () => {
  const a = await api.admin();
  const expiresAt = new Date(Date.now() + 1500).toISOString();
  const invitation = await api.invite(a.cookie, 'expired@example.com', { expiresAt });
  assert.equal(Date.parse(invitation.expiresAt), Date.parse(expiresAt), 'adapter expiresAt must be honored; do not silently test a seven-day invite');
  const before = await api.listUsers(a.cookie);
  await delay(Math.max(0, Date.parse(expiresAt) - Date.now() + 200));
  api.refused((await api.accept(invitation.token, 'expired@example.com')).r);
  await unchanged(a, before);
});

gate(4, 'revoked invitation creates no account', async () => {
  const a = await api.admin();
  const invitation = await api.invite(a.cookie, 'revoked@example.com');
  api.success(await api.http(`${api.routes.invites}/${invitation.id}`, 'DELETE', undefined, { cookie: a.cookie }), 'revoke invite');
  const before = await api.listUsers(a.cookie);
  api.refused((await api.accept(invitation.token, 'revoked@example.com')).r);
  await unchanged(a, before);
});

gate(4, 'an invitation can be accepted only once', async () => {
  const a = await api.admin();
  const invitation = await api.invite(a.cookie, 'once@example.com');
  assert.equal(await api.invitationValid(invitation.token), true);
  api.success((await api.accept(invitation.token, 'once@example.com')).r, 'first invitation acceptance');
  assert.equal(await api.invitationValid(invitation.token), false, 'used invitation must no longer be valid');
  const before = await api.listUsers(a.cookie);
  api.refused((await api.accept(invitation.token, 'once@example.com')).r);
  api.refused((await api.accept(invitation.token, 'second@example.com')).r);
  await unchanged(a, before);
});

gate(5, 'only instance admin can create invitations', async () => {
  const a = await api.admin();
  const m = await api.member(a);
  const pageId = await api.socketPage(a, { actor: m, role: 'manager' }); // A space admin still cannot invite at instance scope.
  assert.ok(pageId);
  const before = await invites(a.cookie);

  for (const auth of [{}, { cookie: m.cookie }]) {
    api.refused(await api.http(api.routes.invites, 'POST', { email: 'forbidden@example.com', memberships: [] }, auth), [401, 403]);
    assert.equal((await invites(a.cookie)).length, before.length, 'denied creation must not add an invitation');
  }

  await api.invite(a.cookie, 'allowed@example.com');
});

gate(6, 'unknown email and wrong password have identical refusals', async () => {
  const a = await api.admin();
  const wrong = await api.login(a.email, 'Wrong-password-123!');
  const missing = await api.login('unknown@example.com', 'Wrong-password-123!');
  assert.equal(wrong.r.status, 401);
  assert.equal(missing.r.status, 401);
  assert.ok(JSON.stringify(wrong.r.body) === JSON.stringify(missing.r.body), 'refusal bodies must not reveal account existence');
  assert.ok(wrong.r.body && missing.r.body, 'both refusals must have JSON bodies');
  await api.noProtected({ cookie: wrong.browser.cookie });
  await api.noProtected({ cookie: missing.browser.cookie });
});

gate(7, 'failed attempts rate-limit even a correct password', async () => {
  const a = await api.admin();
  api.success((await api.login(a.email)).r, 'successful login before the rate limit');
  let limited = false;

  for (let i = 0; i < api.limits.loginAttempts; i++) {
    const { r } = await api.login(a.email, 'Wrong-password-123!');
    assert.ok([401, 429].includes(r.status), 'failed login must be refused');

    if (r.status === 429) { limited = true; break; }
  }

  assert.ok(limited, 'at most 30 failures must trigger a temporary limit');
  const correct = await api.login(a.email);
  assert.equal(correct.r.status, 429, 'correct password must not bypass the active limit');
  await api.noProtected({ cookie: correct.browser.cookie });
  const retry = correct.r.headers.get('retry-after');

  if (retry !== null) assert.ok(Number(retry) > 0, 'a supplied Retry-After must be positive');
});

for (const https of [false, true]) gate(8, `session cookie protects API with PUBLIC_URL ${https ? 'https' : 'http'}`, async () => {
  const a = await api.admin();

  if (https) await api.reset({ https: true, keepDatabase: true });
  const origin = `${https ? 'https' : 'http'}://127.0.0.1:4880`;
  const signed = await api.login(a.email, api.password, origin);
  api.success(signed.r, 'sign in');
  let authenticatingCookies = 0;

  for (const cookie of signed.r.headers.getSetCookie()) {
    const probe = await api.http(api.routes.protected[0], 'GET', undefined, { cookie: cookie.split(';')[0] });

    if (probe.status === 401) continue;
    api.success(probe, 'single-cookie authentication probe');
    authenticatingCookies++;
    assert.ok(/;\s*HttpOnly(?:;|$)/i.test(cookie), 'the authenticating cookie must be HttpOnly');
    assert.ok(/;\s*SameSite=Lax(?:;|$)/i.test(cookie), 'the authenticating cookie must be SameSite=Lax');

    if (https) assert.ok(/;\s*Secure(?:;|$)/i.test(cookie), 'the authenticating cookie must be Secure for HTTPS');
  }

  assert.ok(authenticatingCookies > 0, 'sign-in must set a cookie that authenticates the protected API');
  await api.protectedOK({ cookie: signed.browser.cookie });
  await api.noProtected({});
});

gate(9, 'sign-out revokes the captured session on all protected route families', async () => {
  const a = await api.admin();
  await api.protectedOK({ cookie: a.cookie });
  api.success(await api.http(api.routes.logout, 'POST', {}, { cookie: a.cookie }), 'sign out');
  await api.noProtected({ cookie: a.cookie });
  assert.equal((await api.http(api.routes.users, 'GET', undefined, { cookie: a.cookie })).status, 401);
  assert.equal((await api.http(api.routes.tokens, 'GET', undefined, { cookie: a.cookie })).status, 401);
});

gate(10, 'missing and made-up sessions are refused with 401', async () => {
  await api.noProtected({});
  // Obtain the actual cookie name, rather than guessing a legacy or secure prefix.
  const a = await api.admin();
  const fake = a.cookie.replace(/=[^;]*/g, '=made-up-session');
  await api.protectedOK({ cookie: a.cookie });
  await api.noProtected({ cookie: fake });
});

gate(10, 'an issued session expires and is refused with 401', async () => {
  await api.reset({ shortSession: true });
  const a = await api.admin();
  await api.protectedOK({ cookie: a.cookie });
  await delay(api.limits.sessionWaitMs);
  await api.noProtected({ cookie: a.cookie });
});

gate(11, 'foreign Origin cannot change the account', async () => {
  const a = await api.admin();
  const before = await api.listUsers(a.cookie);
  api.refused(await api.http(api.routes.account, 'PATCH', { name: 'Forged account name' }, { cookie: a.cookie, origin: 'https://attacker.example' }), [400, 403]);
  await unchanged(a, before);
  api.success(await api.http(api.routes.account, 'PATCH', { name: 'Allowed account name' }, { cookie: a.cookie }), 'same-origin control');
  assert.equal((await api.listUsers(a.cookie)).find(u => u.id === a.id)?.name, 'Allowed account name');
});

gate(12, 'disable revokes the existing session, password login and PAT', async () => {
  const a = await api.admin();
  const m = await api.member(a);
  const pat = await api.token(m.cookie);
  await api.protectedOK({ cookie: m.cookie }); await api.protectedOK({ token: pat.secret });
  api.success(await api.updateUser(a, m.id, { disabled: true }), 'disable user');
  await api.noProtected({ cookie: m.cookie });
  await api.noProtected({ token: pat.secret });
  const signed = await api.login(m.email);
  api.refused(signed.r, [401, 403]); await api.noProtected({ cookie: signed.browser.cookie });
});

gate(12, 'disable revokes issued MCP OAuth access and refresh tokens', async () => {
  const a = await api.admin(); const m = await api.member(a); const g = await api.grant(m);
  api.success(await api.mcp({ token: g.access }), 'OAuth access before disable');
  api.success(await api.updateUser(a, m.id, { disabled: true }), 'disable OAuth owner');
  assert.equal((await api.mcp({ token: g.access })).status, 401);
  api.refused(await api.refresh(g), [400, 401]);
});

for (const patch of [{ disabled: true }, { isAdmin: false }]) gate(13, `last admin cannot be ${'disabled' in patch ? 'disabled' : 'demoted'}`, async () => {
  const a = await api.admin();
  const before = await api.listUsers(a.cookie);
  api.refused(await api.updateUser(a, a.id, patch), [400, 403, 409]);
  await unchanged(a, before);
  api.success(await api.http(api.routes.users, 'GET', undefined, { cookie: a.cookie }), 'last admin retains access');
  const second = await api.member(a, 'second-admin@example.com', true);
  api.success(await api.updateUser(a, second.id, patch), 'another admin can be removed while one stays active');
});
