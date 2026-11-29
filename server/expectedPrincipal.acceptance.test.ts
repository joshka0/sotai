import { afterAll, beforeAll, expect, test } from 'vitest';
import { principalServer, HEADER, refusal } from './expectedPrincipal.acceptance.steps.js';
import * as fixture from './fixture.js';
import { query } from './db/pool.js';
import { createTestSession, endTestSession } from './auth/testSessions.js';
import { createPersonalToken } from './auth/tokens.js';
import { authConfig } from './auth/config.js';
import { removeUser } from './authorization/removeUser.js';
import { actorFor } from './authorization/identity.js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { MCP_ACCESS_TOKEN_PREFIX } from './auth/betterAuth.js';
import { createShareLink } from './shares.js';

let f: Awaited<ReturnType<typeof principalServer>>;

beforeAll(async () => { f = await principalServer(); }, 30_000);

afterAll(async () => { await f?.close(); });

test('EP-01/13 a new route in the authenticated scope admits the matching actor and writes once', async () => {
  const before = await f.counts(); const r = await f.write(f.sa.cookie, `user:${f.a.id}`);
  expect(r.statusCode).toBe(200); expect(r.json()).toEqual({ actor: f.a.id, applied: true });
  expect((await f.counts()).expected_principal_probe).toBe(before.expected_principal_probe + 1);
});

test('EP-02/05/22 replacement cookie is refused without allocation, audit, job or publication', async () => {
  for (const declaration of [`user:${f.a.id}`, 'anonymous']) {
    const before = await f.counts(); const r = await f.write(f.sb.cookie, declaration);
    expect.soft(r.statusCode).toBe(409); expect.soft(r.json()).toEqual(refusal('mismatch'));
    expect.soft(r.body).not.toContain(f.a.id); expect.soft(r.body).not.toContain(f.b.id);
    expect.soft(await f.counts()).toEqual(before);
  }
});

test('EP-03 a missing declaration cannot downgrade a resolved session', async () => {
  const before = await f.counts(); const r = await f.write(f.sa.cookie, undefined);
  expect(r.statusCode).toBe(409); expect(r.json()).toEqual(refusal('missing')); expect(await f.counts()).toEqual(before);
});

test.each(['', ' ', 'anonymous ', 'user:', 'USER:A', 'user: A', ' user:A', 'user:A ', 'user:A,user:B', 'user:A\t', 'user:' + 'x'.repeat(4096), ['user:A', 'user:B']])('EP-04/23 invalid declaration %j never selects the matching value', async declaration => {
  const before = await f.counts(); const r = await f.write(f.sa.cookie, declaration);
  expect.soft(r.statusCode).toBe(409); expect.soft(r.json()).toEqual(refusal('invalid')); expect.soft(await f.counts()).toEqual(before);
});

test.each(['absent', 'revoked', 'expired', 'disabled', 'removed'] as const)('EP-06 declaration cannot recover authority from a %s session', async state => {
  const user = await fixture.createUser({ email: `${state}@example.com`, name: 'Unavailable author', isAdmin: false });
  const session = await createTestSession(user.id); let cookie = session.cookie;

  if (state === 'absent') cookie = '';

  if (state === 'revoked') await endTestSession(session.token);

  if (state === 'expired') await query('UPDATE sessions SET expires_at = now() - interval \'1 day\' WHERE token = $1', [session.token]);

  if (state === 'disabled') await fixture.updateUser(user.id, { disabled: true });

  if (state === 'removed') await removeUser(await actorFor(f.a), user.id);
  const before = await f.counts(); const r = await f.write(cookie, `user:${user.id}`);
  expect(r.statusCode).toBe(401); expect(await f.counts()).toEqual(before);
});

test('EP-07 a new valid session for the same user is not a new principal', async () => {
  const old = await createTestSession(f.a.id); await endTestSession(old.token); const next = await createTestSession(f.a.id);
  expect(next.token).not.toBe(old.token); expect((await f.write(next.cookie, `user:${f.a.id}`)).statusCode).toBe(200);
});

test('EP-08 the administrator declares the actor, not the edited account', async () => {
  const request = (declaration: string, name: string) => f.app.inject({ method: 'PATCH', url: `/api/users/${f.b.id}`, payload: { name }, headers: { cookie: f.sa.cookie, [HEADER]: declaration } });
  const old = await fixture.findUserById(f.b.id);
  const refused = await request(`user:${f.b.id}`, 'Wrong actor');
  expect.soft(refused.statusCode).toBe(409); expect.soft((await fixture.findUserById(f.b.id))?.name).toBe(old?.name);
  const admitted = await request(`user:${f.a.id}`, 'Allowed administrator edit');
  expect(admitted.statusCode).toBe(200); expect((await fixture.findUserById(f.b.id))?.name).toBe('Allowed administrator edit');
});

test('EP-09 explicit PAT overrides the cookie, but an accompanying declaration must match its owner', async () => {
  const token = await createPersonalToken(f.a.id, 'Principal fixture', ['read', 'write']);
  const send = (declaration?: string) => f.app.inject({ method: 'POST', url: '/api/principal-probe', payload: {}, headers: { cookie: f.sb.cookie, authorization: `Bearer ${token.token}`, ...(declaration === undefined ? {} : { [HEADER]: declaration }) } });
  expect((await send()).json()).toEqual({ actor: f.a.id, applied: true });
  expect((await send(`user:${f.a.id}`)).statusCode).toBe(200);
  const before = await f.counts(); const r = await send(`user:${f.b.id}`);
  expect(r.statusCode).toBe(409); expect(r.json()).toEqual(refusal('mismatch')); expect(await f.counts()).toEqual(before);
});

test('EP-10 invalid bearer never borrows a valid cookie', async () => {
  const before = await f.counts(); const r = await f.app.inject({ method: 'POST', url: '/api/principal-probe', payload: {}, headers: { cookie: f.sa.cookie, authorization: 'Bearer folio_pat_invalid', [HEADER]: `user:${f.a.id}` } });
  expect(r.statusCode).toBe(401); expect(await f.counts()).toEqual(before);
});

test.each(['GET', 'HEAD', 'OPTIONS'] as const)('EP-12 %s retains authenticated read/preflight behavior without a declaration', async method => {
  const r = await f.app.inject({ method, url: '/api/principal-probe', headers: { cookie: f.sa.cookie } });
  expect(r.statusCode).toBe(method === 'OPTIONS' ? 204 : 200);
});

test.each(['doc', 'board'] as const)('EP-14 %s creation refuses before any durable allocation', async kind => {
  const send = (cookie: string) => f.app.inject({ method: 'POST', url: '/api/pages', payload: { space: f.space, parentPath: '', kind, title: `Principal ${kind}` }, headers: { cookie, [HEADER]: `user:${f.a.id}` } });
  const before = await f.counts(); const r = await send(f.sb.cookie);
  expect.soft(r.statusCode).toBe(409); expect.soft(r.json()).toEqual(refusal('mismatch')); expect.soft(await f.counts()).toEqual(before);
  const matching = await send(f.sa.cookie); expect(matching.statusCode).toBe(201);
  expect((await f.counts()).page_content).toBe(before.page_content + 1);
});

test.each(['/api/auth/sign-out', '/api/auth/change-password', '/api/auth/revoke-session'])('EP-17 %s refuses before Better Auth touches the replacement session', async path => {
  const session = await createTestSession(f.b.id);
  const r = await f.app.inject({ method: 'POST', url: path, payload: { currentPassword: 'Old-fixture-1!', newPassword: 'New-fixture-2!', token: session.token }, headers: { cookie: session.cookie, origin: authConfig().publicOrigin, [HEADER]: `user:${f.a.id}` } });
  expect.soft(r.statusCode).toBe(409); expect.soft(r.json()).toEqual(refusal('mismatch'));
  const read = await f.app.inject({ url: '/api/auth/state', headers: { cookie: session.cookie } });
  expect(read.json().user?.id).toBe(f.b.id);
});

test('EP-17 anonymous sign-in keeps its credential refusal, not a principal mismatch', async () => {
  const r = await f.app.inject({ method: 'POST', url: '/api/auth/sign-in/email', payload: { email: 'missing@example.com', password: 'Neutral-fixture-1!' }, headers: { origin: authConfig().publicOrigin, [HEADER]: 'anonymous' } });
  expect(r.statusCode).toBe(401); expect(r.json().code).not.toBe('EXPECTED_PRINCIPAL_MISMATCH');
});

test('EP-11 explicit SCIM authority ignores the browser cookie and cannot be forged by a declaration', async () => {
  const key = `principal-group-${crypto.randomUUID()}`;
  const send = (token: string) => f.app.inject({ method: 'POST', url: '/scim/v2/Groups', payload: { externalId: key, displayName: 'Principal fixture group' }, headers: { cookie: f.sb.cookie, authorization: `Bearer ${token}`, [HEADER]: `user:${f.a.id}` } });
  expect((await send('invalid-sync-credential')).statusCode).toBe(401);
  const accepted = await send('expected-principal-test-scim'); expect(accepted.statusCode).toBe(201);
  expect(accepted.json()).toEqual({ schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'], id: key, externalId: key,
    displayName: 'Principal fixture group', members: [], meta: { resourceType: 'Group' } });
  const { id, UNKNOWN } = await import('./authorization/store.js'); expect(await id('group', key)).not.toBe(UNKNOWN);
});

test.each(['attachment', 'board-save', 'form', 'markdown-import'] as const)('EP-16 the actual %s route refuses before its write handler', async kind => {
  const page = await fixture.createPage({ space: f.space, parentPath: '', title: `Transport ${kind}`, kind: kind === 'board-save' ? 'board' : 'doc' });
  const route = kind === 'attachment' ? `/api/spaces/${f.space}/assets` : kind === 'board-save' ? `/api/pages/${page.id}` : kind === 'form' ? `/api/forms/${page.id}/submit` : '/api/import/markdown';
  const before = await f.counts();
  const r = await f.app.inject({ method: kind === 'board-save' ? 'PUT' : 'POST', url: route, payload: kind === 'form' ? { values: {} } : kind === 'board-save' ? { svg: '<svg/>' } : {}, headers: { cookie: f.sb.cookie, [HEADER]: `user:${f.a.id}` } });
  expect(r.statusCode).toBe(409); expect(r.json()).toEqual(refusal('mismatch')); expect(await f.counts()).toEqual(before);
});

test('EP-09 MCP OAuth remains authoritative over B cookie; mismatch never reaches the create tool', async () => {
  const client = `principal-${randomUUID()}`, raw = randomBytes(32).toString('base64url');
  await query('INSERT INTO oauth_clients(client_id,name,scopes,redirect_uris,created_at,updated_at) VALUES ($1,$2,$3,$4,now(),now())', [client, 'Principal fixture client', JSON.stringify(['read', 'write']), JSON.stringify(['https://client.example/callback'])]);
  await query('INSERT INTO oauth_consents(client_id,user_id,scopes,created_at,updated_at) VALUES ($1,$2,$3,now(),now())', [client, f.a.id, JSON.stringify(['read', 'write'])]);
  await query('INSERT INTO oauth_access_tokens(token,client_id,user_id,resources,expires_at,created_at,scopes) VALUES ($1,$2,$3,$4,now()+interval \'1 hour\',now(),$5)', [createHash('sha256').update(raw).digest('base64url'), client, f.a.id, JSON.stringify([authConfig().mcpResource]), JSON.stringify(['read', 'write'])]);
  const send = (declaration?: string) => f.app.inject({ method: 'POST', url: '/mcp', headers: { cookie: f.sb.cookie, authorization: `Bearer ${MCP_ACCESS_TOKEN_PREFIX}${raw}`, accept: 'application/json, text/event-stream', ...(declaration === undefined ? {} : { [HEADER]: declaration }) }, payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sotai_create_page', arguments: { space: f.space, parentPath: '', title: 'MCP principal page' } } } });
  const before = await f.counts(); const matching = await send(); expect(matching.statusCode).toBe(200);
  expect(matching.body).not.toContain('"isError":true'); expect((await f.counts()).page_content).toBe(before.page_content + 1);
  const created = await query<{ id: string }>('SELECT id FROM pages_index WHERE space_slug=$1 AND title=$2', [f.space, 'MCP principal page']);

  if (created.length !== 1) throw new Error('Matching OAuth create fixture must identify one page');
  // Accepted MCP writes record their audit asynchronously, before the refusal snapshot is taken.
  await expect.poll(() => query<{ count: string }>("SELECT count(*)::text AS count FROM audit_log WHERE actor_id=$1 AND action='page.created' AND target=$2 AND meta->>'tool'='sotai_create_page'", [f.a.id, created[0].id]), { timeout: 2000 }).toEqual([{ count: '1' }]);
  const admitted = await f.counts(); const refused = await send(`user:${f.b.id}`);
  expect(refused.statusCode).toBe(409); expect(refused.json()).toEqual(refusal('mismatch')); expect(await f.counts()).toEqual(admitted);
});

test('EP-01/02 matching principal keeps page permissions; both racing users can otherwise create', async () => {
  const viewer = await fixture.createUser({ email: 'principal-viewer@example.com', name: 'Viewer', isAdmin: false }); await fixture.setMembership(f.space, viewer.id, 'viewer');
  const session = await createTestSession(viewer.id); const before = await f.counts();
  const send = (cookie: string, id: string) => f.app.inject({ method: 'POST', url: '/api/pages', payload: { space: f.space, parentPath: '', title: 'Permission control', kind: 'doc' }, headers: { cookie, [HEADER]: `user:${id}` } });
  expect((await send(session.cookie, viewer.id)).statusCode).toBe(403); expect(await f.counts()).toEqual(before);
  expect((await send(f.sb.cookie, f.b.id)).statusCode).toBe(201); expect((await f.counts()).page_content).toBe(before.page_content + 1);
});

test('EP-23 duplicate HTTP declarations cannot select the valid first value', async () => {
  const before = await f.counts(); const r = await f.write(f.sa.cookie, [`user:${f.a.id}`, `user:${f.b.id}`]);
  expect(r.statusCode).toBe(409); expect(r.json()).toEqual(refusal('invalid')); expect(await f.counts()).toEqual(before);
});

test.each(['PUT', 'PATCH', 'DELETE'] as const)('EP-15 the shared server guard covers %s before the handler', async method => {
  const before = await f.counts(); const rejected = await f.write(f.sb.cookie, `user:${f.a.id}`, method);
  expect(rejected.statusCode).toBe(409); expect(rejected.json()).toEqual(refusal('mismatch')); expect(await f.counts()).toEqual(before);
  expect((await f.write(f.sb.cookie, `user:${f.b.id}`, method)).statusCode).toBe(200);
});

test('EP-10 MCP refuses invalid or absent bearer credentials despite a matching cookie declaration', async () => {
  for (const bearer of [undefined, 'Bearer folio_pat_invalid', 'Bearer folio_oat_invalid']) {
    const before = await f.counts(); const response = await f.app.inject({ method: 'POST', url: '/mcp', payload: { jsonrpc: '2.0', id: 1, method: 'ping' }, headers: { cookie: f.sa.cookie, [HEADER]: `user:${f.a.id}`, ...(bearer ? { authorization: bearer } : {}) } });
    expect(response.statusCode).toBe(401); expect(await f.counts()).toEqual(before);
  }
});

test('EP-11 a share capability ignores declared user authority and still refuses an unrelated page', async () => {
  const page = await fixture.createPage({ space: f.space, parentPath: '', title: 'Shared resource', kind: 'doc' });
  const sibling = await fixture.createPage({ space: f.space, parentPath: '', title: 'Unshared resource', kind: 'doc' });
  const link = await createShareLink(page.id, f.a.id, 'view', authConfig().publicOrigin);
  const guest = await f.app.inject({ url: `/api/share/${link.id}` }); expect(guest.statusCode).toBe(200);
  const marked = await f.app.inject({ url: `/api/share/${link.id}`, headers: { cookie: f.sb.cookie, [HEADER]: `user:${f.a.id}` } });
  expect(marked.statusCode).toBe(200); expect(marked.json()).toEqual(guest.json());
  const hidden = await f.app.inject({ url: `/api/share/${link.id}?page=${sibling.id}`, headers: { [HEADER]: `user:${f.a.id}` } });
  expect(hidden.statusCode).toBe(404); expect(hidden.body).not.toContain('Unshared resource');
});
