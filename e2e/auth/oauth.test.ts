import assert from 'node:assert/strict';
import { beforeEach } from 'vitest';
import * as api from './client.js';
import { gate } from './fixtures.js';

beforeEach(async () => { await api.reset(); });

gate(24, 'OAuth metadata describes MCP and PKCE authorization server', async () => {
  const { resource, server } = await api.discovery();
  assert.equal(resource.resource, `${api.base}/mcp`);
  assert.ok(resource.authorization_servers.includes(server.issuer));
  assert.equal(server.issuer, api.authorizationIssuer);

  for (const key of ['authorization_endpoint', 'token_endpoint', 'registration_endpoint']) assert.equal(new URL(api.field(server, key)).origin, api.base);
  assert.ok(server.code_challenge_methods_supported.includes('S256'));
  assert.ok(!server.code_challenge_methods_supported.includes('plain'));
  assert.equal((await api.mcp({})).status, 401);
});

gate(25, 'dynamic client completes S256 code flow; code is single use', async () => {
  const a = await api.admin();
  const client = await api.oauthClient(); const authz = api.authzUrl(client);
  const consent = await api.consentRequest(client, authz, a.cookie);
  const approved = await api.approve(consent, { cookie: a.cookie });
  const code = api.codeFrom(approved, authz.state);
  const issued = api.success(await api.exchange(client, code, authz.verifier), 'S256 token exchange');
  assert.ok(api.field(issued.body, 'access_token'));
  assert.ok(api.field(issued.body, 'refresh_token'));
  api.refused(await api.exchange(client, code, authz.verifier), [400, 401]);
});

for (const method of ['plain', 'none'] as const) gate(25, `OAuth refuses ${method} PKCE and creates no grant`, async () => {
  const a = await api.admin(); const client = await api.oauthClient();
  const before = api.array(api.success(await api.http(api.routes.connections, 'GET', undefined, { cookie: a.cookie }), 'observe connections').body, 'connections');
  const r = await api.http(api.authzUrl(client, method).url, 'GET', undefined, { cookie: a.cookie });
  const target = api.authorizeRedirect(r);
  const rejected = [400, 401, 403].includes(r.status) || Boolean(target?.searchParams.has('error'));
  assert.ok(rejected, 'invalid PKCE must fail before consent');
  const after = api.array(api.success(await api.http(api.routes.connections, 'GET', undefined, { cookie: a.cookie }), 'observe connections').body, 'connections');
  assert.equal(after.length, before.length, 'invalid PKCE must not create an OAuth connection');
});

gate(25, 'S256 exchange refuses the wrong verifier', async () => {
  const a = await api.admin(); const client = await api.oauthClient(); const authz = api.authzUrl(client);
  const body = await api.consentRequest(client, authz, a.cookie);
  const code = api.codeFrom(await api.approve(body, { cookie: a.cookie }), authz.state);
  api.refused(await api.exchange(client, code, 'wrong-verifier-that-is-at-least-43-characters-long'), [400, 401]);
});

for (const kind of ['anonymous', 'PAT', 'OAuth']) gate(26, `${kind} cannot approve browser consent`, async () => {
  const a = await api.admin();
  const auth: api.Auth = kind === 'anonymous' ? {} : kind === 'PAT' ? { token: (await api.token(a.cookie)).secret } : { token: (await api.grant(a)).access };
  const client = await api.oauthClient(); const authz = api.authzUrl(client);
  const body = await api.consentRequest(client, authz, a.cookie);
  const denied = await api.approve(body, auth);
  api.refused(denied, [401, 403]);
  // A bearer must not consume a browser's pending request or approve a grant.
  const code = api.codeFrom(await api.approve(body, { cookie: a.cookie }), authz.state);
  api.success(await api.exchange(client, code, authz.verifier), 'cookie can still approve after rejected consent');
});

gate(27, 'OAuth access token initializes MCP but is refused on REST', async () => {
  const a = await api.admin(); const g = await api.grant(a);
  const r = api.success(await api.mcp({ token: g.access }), 'MCP initialize with OAuth token');
  assert.ok(r.body?.result?.serverInfo || /"serverInfo"/.test(r.text), 'MCP must return initialize result');
  await api.noProtected({ token: g.access });
});

gate(28, 'refresh token rotates; replay revokes the whole grant', async () => {
  const a = await api.admin(); const g = await api.grant(a);
  const rotated = api.success(await api.refresh(g), 'first refresh');
  const nextAccess = api.field(rotated.body, 'access_token'); const nextRefresh = api.field(rotated.body, 'refresh_token');
  assert.ok(nextRefresh !== g.refresh, 'refresh must rotate its secret');
  api.success(await api.mcp({ token: nextAccess }), 'refreshed access token control');
  api.refused(await api.refresh(g), [400, 401]);
  assert.equal((await api.mcp({ token: nextAccess })).status, 401, 'replay revokes latest access token');
  assert.equal((await api.mcp({ token: g.access })).status, 401, 'replay revokes original access token');
  api.refused(await api.refresh(g, nextRefresh), [400, 401]);
});

gate(29, 'revoking an OAuth connection revokes its access and refresh tokens', async () => {
  const a = await api.admin(); const g = await api.grant(a);
  api.success(await api.mcp({ token: g.access }), 'OAuth access before revocation');
  const connections = api.array(api.success(await api.http(api.routes.connections, 'GET', undefined, { cookie: a.cookie }), 'list connections').body, 'connections');
  assert.equal(connections.length, 1, 'fixture owns one connection');
  const id = api.field(connections[0], 'id');
  api.success(await api.http(`${api.routes.connections}/${id}`, 'DELETE', undefined, { cookie: a.cookie }), 'revoke connection');
  assert.equal((await api.mcp({ token: g.access })).status, 401);
  api.refused(await api.refresh(g), [400, 401]);
});

gate(30, 'MCP refuses a live cookie without a bearer token', async () => {
  const a = await api.admin();
  await api.protectedOK({ cookie: a.cookie });
  assert.equal((await api.mcp({ cookie: a.cookie })).status, 401);
});
