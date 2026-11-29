import assert from 'node:assert/strict';
import { beforeEach } from 'vitest';
import * as api from './client.js';
import { gate, unchanged } from './fixtures.js';

beforeEach(async () => { await api.reset(); });

function sameTokenInventory(before: any[], after: any[]) {
  assert.deepEqual(after.map(t => t.id).sort(), before.map(t => t.id).sort(), 'rejected token operation must not change token inventory');
}

gate(19, 'PAT is shown once, is absent from listing, and can be revoked', async () => {
  const a = await api.admin();
  const pat = await api.token(a.cookie);
  const listing = await api.tokens(a.cookie);
  assert.ok(listing.some(t => t.id === pat.id));
  assert.ok(!JSON.stringify(listing).includes(pat.secret), 'PAT list must never return the secret');
  await api.protectedOK({ token: pat.secret });
  api.success(await api.http(`${api.routes.tokens}/${pat.id}`, 'DELETE', undefined, { cookie: a.cookie }), 'revoke PAT');
  assert.equal((await api.tokens(a.cookie)).some(t => t.id === pat.id), false, 'a revoked PAT leaves the list');
  await api.noProtected({ token: pat.secret });
});

gate(20, 'PAT bearer authenticates REST and a false bearer does not', async () => {
  const a = await api.admin();
  const pat = await api.token(a.cookie);
  await api.protectedOK({ token: pat.secret });
  await api.noProtected({ token: 'made-up-token' });
});

for (const kind of ['revoked', 'made-up', 'disabled']) gate(21, `${kind} PAT is refused with 401`, async () => {
  const a = await api.admin(); const m = await api.member(a);
  const pat = await api.token(m.cookie);
  await api.protectedOK({ token: pat.secret });

  if (kind === 'revoked') api.success(await api.http(`${api.routes.tokens}/${pat.id}`, 'DELETE', undefined, { cookie: m.cookie }), 'revoke token');

  if (kind === 'disabled') api.success(await api.updateUser(a, m.id, { disabled: true }), 'disable owner');
  await api.noProtected({ token: kind === 'made-up' ? 'made-up-token' : pat.secret });
});

for (const action of ['create', 'list', 'revoke', 'account', 'admin']) gate(22, `PAT cannot perform cookie-only ${action}`, async () => {
  const a = await api.admin();
  const pat = await api.token(a.cookie); // Admin-owned read+write token isolates credential type from role/scope.
  const beforeTokens = await api.tokens(a.cookie);
  const beforeUsers = await api.listUsers(a.cookie);

  const operations: Record<string, [string, string, object | undefined]> = {
    create: [api.routes.tokens, 'POST', { name: 'Forbidden token', scopes: ['read'] }],
    list: [api.routes.tokens, 'GET', undefined],
    revoke: [`${api.routes.tokens}/${pat.id}`, 'DELETE', undefined],
    account: [api.routes.account, 'PATCH', { name: 'Forbidden rename' }],
    admin: [api.routes.users, 'GET', undefined],
  };

  const [path, method, body] = operations[action];
  api.refused(await api.http(path, method, body, { token: pat.secret }), [401, 403]);
  sameTokenInventory(beforeTokens, await api.tokens(a.cookie));
  await unchanged(a, beforeUsers);
  await api.protectedOK({ token: pat.secret });
});

gate(23, 'member cookie plus admin PAT cannot obtain admin rights', async () => {
  const a = await api.admin(); const m = await api.member(a);
  const pat = await api.token(a.cookie);
  const before = await api.listUsers(a.cookie);
  api.refused(await api.http(api.routes.users, 'GET', undefined, { cookie: m.cookie, token: pat.secret }), [401, 403]);
  api.refused(await api.http(`${api.routes.users}/${m.id}`, 'PATCH', { isAdmin: true }, { cookie: m.cookie, token: pat.secret }), [401, 403]);
  await unchanged(a, before);
});
