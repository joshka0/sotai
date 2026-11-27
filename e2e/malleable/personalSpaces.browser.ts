import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { type Schema } from 'effect';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { z } from 'zod';
import { personalSpacesResultSchema, spaceKindSchema, type PersonalSpacesResult } from '../../shared/personalSpaces.js';
import type { SpaceInfo } from '../../shared/pageModel.js';

// Matches AUTHORIZATION_QUEUE_NAMESPACE in server/authorization/store.ts (importing server/ pulls server/theme/assets.ts into tsrs).
const AUTHORIZATION_QUEUE_NAMESPACE = 590161;

const origin = `http://127.0.0.1:${process.env.MALLEABLE_WEB_PORT}`;
const apiOrigin = `http://127.0.0.1:${process.env.MALLEABLE_API_PORT}`;
const password = 'Acme-browser-fixture-5821!';

type AuthActor = { id: string; email: string; name: string; cookie: string };

const userResponseSchema = z.object({ user: z.object({ id: z.string(), email: z.string(), name: z.string() }) });
const inviteResponseSchema = z.object({ url: z.string() });
const spaceCreatedSchema = z.object({ slug: z.string() });
const pageCreatedSchema = z.object({ id: z.string(), path: z.string() });
const tokenCreatedSchema = z.object({ token: z.string() });
const spacesListSchema = z.object({ spaces: z.array(z.custom<SpaceInfo>()) });
const searchResponseSchema = z.object({ hits: z.array(z.object({ id: z.string(), space: z.string(), title: z.string() })) });
const backlinksResponseSchema = z.object({ backlinks: z.array(z.object({ id: z.string(), space: z.string().optional() }).passthrough()) });
const auditEntrySchema = z.object({ $: z.string() }).passthrough();
const auditResponseSchema = z.object({ entries: z.array(auditEntrySchema), people: z.array(z.object({ id: z.string() }).passthrough()) });
const accessMatrixSchema = z.object({
  groups: z.array(z.object({ id: z.string(), name: z.string() })),
  spaces: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: spaceKindSchema,
      owner: z.string().optional(),
      grants: z.array(
        z.object({
          type: z.enum(['user', 'group']),
          id: z.string(),
          role: z.enum(['viewer', 'commenter', 'editor', 'manager']),
        }),
      ),
    }),
  ),
});

let db: pg.Client;
let admin: AuthActor;
let handbookSlug = '';
let referenceSlug = '';
let userA: AuthActor;
let userB: AuthActor;
let personalA = '';
let personalB = '';

function extractCookies(response: Response): string {
  return response.headers.getSetCookie().map((item) => item.split(';')[0]).join('; ');
}

type HttpOptions = { cookie?: string; token?: string; principal?: string; headers?: Record<string, string> };

async function http(route: string, method = 'GET', body?: Schema.Json, opts: HttpOptions = {}): Promise<Response> {
  const headers = new Headers(opts.headers);
  headers.set('Origin', origin);
  if (opts.cookie) headers.set('Cookie', opts.cookie);
  if (opts.token) headers.set('Authorization', `Bearer ${opts.token}`);
  if (opts.principal) headers.set('x-sotai-expected-principal', `user:${opts.principal}`);
  if (body !== undefined) headers.set('content-type', 'application/json');

  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  return fetch(`${origin}${route}`, init);
}

type JsonOptions = HttpOptions & { method?: string; body?: Schema.Json };

async function okJson<T>(schema: z.ZodType<T>, route: string, opts: JsonOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';
  const response = await http(route, method, opts.body, opts);
  const text = await response.text();
  expect(response.ok, `${method} ${route} -> ${response.status}: ${text}`).toBe(true);
  return schema.parse(JSON.parse(text));
}

async function setContextCookie(context: BrowserContext, cookieValue: string): Promise<void> {
  await context.clearCookies();
  await context.addCookies(
    cookieValue
      .split('; ')
      .filter(Boolean)
      .map((part) => {
        const at = part.indexOf('=');
        return { name: part.slice(0, at), value: part.slice(at + 1), url: origin };
      }),
  );
}

async function signInOrSignUpAdmin(): Promise<AuthActor> {
  let response = await http('/api/auth/sign-in/email', 'POST', { email: 'admin@acme.example', password });
  if (!response.ok) {
    response = await http('/api/auth/sign-up/email', 'POST', { email: 'admin@acme.example', name: 'Acme Admin', password });
  }
  expect(response.ok, `admin auth failed: ${response.status}`).toBe(true);
  const cookie = extractCookies(response);
  const state = await okJson(userResponseSchema, '/api/auth/state', { cookie });
  return { id: state.user.id, email: state.user.email, name: state.user.name, cookie };
}

async function inviteUser(email: string, name: string, username: string): Promise<AuthActor> {
  const invited = await okJson(inviteResponseSchema, '/api/invites', {
    method: 'POST',
    body: { email, grants: [] },
    cookie: admin.cookie,
    principal: admin.id,
  });
  const token = new URL(invited.url, origin).pathname.split('/').pop();
  expect(token).toBeTruthy();

  const accepted = await http(`/api/invite/${token}/accept`, 'POST', { email, name, username, password });
  expect(accepted.ok, `accept invite ${email}: ${accepted.status}`).toBe(true);
  const cookie = extractCookies(accepted);
  const state = await okJson(userResponseSchema, '/api/auth/state', { cookie });
  return { id: state.user.id, email: state.user.email, name: state.user.name, cookie };
}

async function runPersonalSpacesBatch(): Promise<PersonalSpacesResult> {
  return okJson(personalSpacesResultSchema, '/api/admin/personal-spaces', {
    method: 'POST',
    body: {},
    cookie: admin.cookie,
    principal: admin.id,
  });
}

async function createPat(actor: AuthActor, name: string): Promise<string> {
  const created = await okJson(tokenCreatedSchema, '/api/me/tokens', {
    method: 'POST',
    body: { name, scopes: ['read', 'write'] },
    cookie: actor.cookie,
    principal: actor.id,
  });
  return created.token;
}

async function createOAuthToken(actor: AuthActor): Promise<string> {
  const metadataRes = await fetch(`${apiOrigin}/.well-known/oauth-authorization-server`, { headers: { Origin: apiOrigin } });
  expect(metadataRes.ok, `GET /.well-known/oauth-authorization-server -> ${metadataRes.status}`).toBe(true);
  const metadata = z
    .object({
      registration_endpoint: z.string(),
      authorization_endpoint: z.string(),
      token_endpoint: z.string(),
    })
    .parse(await metadataRes.json());
  const redirectUri = `${origin}/gate-oauth-callback`;
  const regUrl = metadata.registration_endpoint.startsWith('http')
    ? metadata.registration_endpoint
    : `${origin}${metadata.registration_endpoint}`;
  const clientRes = await fetch(regUrl, {
    method: 'POST',
    headers: { Origin: origin, 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Personal Spaces Gate',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  });
  expect(clientRes.ok, `POST ${regUrl} -> ${clientRes.status}`).toBe(true);
  const client = z.object({ client_id: z.string() }).parse(await clientRes.json());

  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(12).toString('hex');
  const query = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'read write',
    resource: `${origin}/mcp`,
    state,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });

  const authUrl = metadata.authorization_endpoint.startsWith('http')
    ? metadata.authorization_endpoint
    : `${origin}${metadata.authorization_endpoint}`;
  const consent = await fetch(`${authUrl}?${query.toString()}`, {
    method: 'GET',
    headers: { Origin: origin, Cookie: actor.cookie },
    redirect: 'manual',
  });
  const consentLocation = consent.headers.get('location') ?? z.object({ url: z.string() }).parse(await consent.json()).url;
  const target = new URL(consentLocation, origin);
  const approved = await fetch(`${origin}/api/auth/oauth2/consent`, {
    method: 'POST',
    headers: { Origin: origin, Cookie: actor.cookie, 'x-sotai-expected-principal': `user:${actor.id}`, 'content-type': 'application/json' },
    body: JSON.stringify({ accept: true, oauth_query: target.search.slice(1) }),
    redirect: 'manual',
  });
  const approvedBody = await approved.text();
  expect(approved.status < 400, `POST /api/auth/oauth2/consent -> ${approved.status}: ${approvedBody}`).toBe(true);
  const parsedApproved = z.object({ redirect_uri: z.string().optional(), url: z.string().optional() }).safeParse(
    approvedBody ? JSON.parse(approvedBody) : {},
  );
  const approvedLocation =
    approved.headers.get('location') ?? (parsedApproved.success ? parsedApproved.data.redirect_uri ?? parsedApproved.data.url : undefined);
  expect(approvedLocation).toBeTruthy();
  const callback = new URL(approvedLocation!);
  expect(callback.searchParams.get('state')).toBe(state);

  const tokenResponse = await fetch(
    metadata.token_endpoint.startsWith('http') ? metadata.token_endpoint : `${origin}${metadata.token_endpoint}`,
    {
      method: 'POST',
      headers: { Origin: origin, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: client.client_id,
        code: callback.searchParams.get('code') ?? '',
        code_verifier: verifier,
        redirect_uri: redirectUri,
        resource: `${origin}/mcp`,
      }),
    },
  );
  expect(tokenResponse.ok, `oauth token: ${tokenResponse.status}`).toBe(true);
  const tokenJson = z.object({ access_token: z.string() }).parse(await tokenResponse.json());
  return tokenJson.access_token;
}

async function getAccessMatrix() {
  return okJson(accessMatrixSchema, '/api/admin/access/matrix', { cookie: admin.cookie, principal: admin.id });
}

async function personalSlugFor(userId: string): Promise<string | undefined> {
  const matrix = await getAccessMatrix();
  return matrix.spaces.find((s) => s.kind === 'personal' && s.owner === userId)?.id;
}

async function openSpacePage(page: Page, slug: string): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('sotai:locale', 'en');
  });
  await page.goto(`/s/${slug}`);
  await expect(page.locator('#sidebar-switcher-trigger')).toBeVisible({ timeout: 30_000 });
}

test.beforeAll(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  expect(databaseUrl, 'DATABASE_URL must be set by run.mjs').toBeTruthy();
  db = new pg.Client({ connectionString: databaseUrl });
  await db.connect();

  admin = await signInOrSignUpAdmin();

  const existingSpaces = await okJson(spacesListSchema, '/api/spaces', { cookie: admin.cookie });
  const existingHandbook = existingSpaces.spaces.find((s) => s.name === 'Acme Handbook' && s.kind === 'team');
  const existingReference = existingSpaces.spaces.find((s) => s.name === 'Acme Reference' && s.kind === 'team');

  handbookSlug =
    existingHandbook?.slug ??
    (await okJson(spaceCreatedSchema, '/api/spaces', { method: 'POST', body: { name: 'Acme Handbook' }, cookie: admin.cookie, principal: admin.id })).slug;
  referenceSlug =
    existingReference?.slug ??
    (await okJson(spaceCreatedSchema, '/api/spaces', { method: 'POST', body: { name: 'Acme Reference' }, cookie: admin.cookie, principal: admin.id })).slug;

  const tag = randomBytes(3).toString('hex');
  userA = await inviteUser(`alice-${tag}@acme.example`, 'Alice Example', `alice_${tag}`);
  userB = await inviteUser(`bob-${tag}@acme.example`, 'Bob Example', `bob_${tag}`);

  for (const actor of [userA, userB]) {
    const grant = await http(
      `/api/nodes/${handbookSlug}/grants/user/${actor.id}`,
      'PUT',
      { role: 'editor' },
      { cookie: admin.cookie, principal: admin.id },
    );
    expect(grant.ok, `grant editor on ${handbookSlug}: ${grant.status}`).toBe(true);
  }

  const grantBRef = await http(
    `/api/nodes/${referenceSlug}/grants/user/${userB.id}`,
    'PUT',
    { role: 'manager' },
    { cookie: admin.cookie, principal: admin.id },
  );
  expect(grantBRef.ok, `grant manager on ${referenceSlug}: ${grantBRef.status}`).toBe(true);
});

test.afterAll(async () => {
  await db.end();
});

test('S1 migration 082 is forward-only and existing team spaces keep kind team with null owner_id', async () => {
  const migrationPath = path.resolve(import.meta.dirname, '../../db/migrations/082_personal_spaces.sql');
  const sql = fs.readFileSync(migrationPath, 'utf8');
  expect(sql).not.toMatch(/\b(DROP\s+COLUMN|ALTER\s+COLUMN|RENAME\s+COLUMN|DROP\s+TABLE|TRUNCATE)\b/i);

  const dbSpaces = await db.query<{ slug: string; kind: string; owner_id: string | null }>(
    'SELECT slug, kind, owner_id FROM spaces WHERE slug = ANY($1::text[])',
    [[handbookSlug, referenceSlug]],
  );
  expect(dbSpaces.rows).toHaveLength(2);
  for (const row of dbSpaces.rows) {
    expect(row.kind).toBe('team');
    expect(row.owner_id).toBeNull();
  }

  const listed = await okJson(spacesListSchema, '/api/spaces', { cookie: admin.cookie });
  for (const slug of [handbookSlug, referenceSlug]) {
    expect(listed.spaces.find((s) => s.slug === slug)?.kind).toBe('team');
  }
});

test('S2 at most one personal space per owner across repeated and concurrent batches', async () => {
  const tag = randomBytes(3).toString('hex');
  const s2User = await inviteUser(`s2-${tag}@acme.example`, 'S2 Member', `s2_${tag}`);

  const [first, second] = await Promise.all([runPersonalSpacesBatch(), runPersonalSpacesBatch()]);
  const createdForUser = [...first.created, ...second.created].filter((c) => c.userId === s2User.id);
  expect(createdForUser).toHaveLength(1);

  const third = await runPersonalSpacesBatch();
  expect(third.created.some((c) => c.userId === s2User.id)).toBe(false);

  const dupes = await db.query<{ owner_id: string; c: number }>(
    "SELECT owner_id, count(*)::int AS c FROM spaces WHERE kind = 'personal' AND owner_id IS NOT NULL GROUP BY owner_id HAVING count(*) > 1",
  );
  expect(dupes.rows).toHaveLength(0);

  const owned = await db.query<{ c: number }>(
    "SELECT count(*)::int AS c FROM spaces WHERE kind = 'personal' AND owner_id = $1",
    [s2User.id],
  );
  expect(owned.rows[0]?.c).toBe(1);
});

test('S3 batch refuses non-admin session, PAT, OAuth token, and assistant run grant', async () => {
  const tag = randomBytes(3).toString('hex');
  const pendingUser = await inviteUser(`s3-pending-${tag}@acme.example`, 'S3 Pending', `s3_${tag}`);

  const pat = await createPat(admin, `s3-pat-${tag}`);
  const oauth = await createOAuthToken(admin);
  const fakeRunGrant = `${Buffer.from('{"alg":"EdDSA","typ":"JWT"}').toString('base64url')}.${Buffer.from('{"sub":"run","scope":"mcp"}').toString('base64url')}.${Buffer.from('sig').toString('base64url')}`;

  const unauth = await http('/api/admin/personal-spaces', 'POST', {});
  expect([401, 403]).toContain(unauth.status);

  const nonAdmin = await http('/api/admin/personal-spaces', 'POST', {}, { cookie: userA.cookie, principal: userA.id });
  expect(nonAdmin.status).toBe(403);

  const patRes = await http('/api/admin/personal-spaces', 'POST', {}, { token: pat });
  expect(patRes.status).toBe(403);

  const oauthRes = await http('/api/admin/personal-spaces', 'POST', {}, { token: oauth });
  expect(oauthRes.status).toBe(403);

  const runGrantRes = await http('/api/admin/personal-spaces', 'POST', {}, { token: fakeRunGrant });
  expect(runGrantRes.status).toBe(403);

  const owned = await db.query<{ c: number }>(
    "SELECT count(*)::int AS c FROM spaces WHERE kind = 'personal' AND owner_id = $1",
    [pendingUser.id],
  );
  expect(owned.rows[0]?.c).toBe(0);
});

test('S4 owner is manager of their personal space and administrator holds no grant on it', async () => {
  const tag = randomBytes(3).toString('hex');
  const s4User = await inviteUser(`s4-${tag}@acme.example`, 'S4 Member', `s4_${tag}`);

  const batch = await runPersonalSpacesBatch();
  const created = batch.created.find((c) => c.userId === s4User.id);
  expect(created).toBeDefined();
  const slug = created!.slug;

  const ownerSpaces = await okJson(spacesListSchema, '/api/spaces', { cookie: s4User.cookie });
  const entry = ownerSpaces.spaces.find((s) => s.slug === slug);
  expect(entry?.kind).toBe('personal');
  expect(entry?.myRole).toBe('admin');

  const matrix = await getAccessMatrix();
  const matrixSpace = matrix.spaces.find((s) => s.id === slug);
  expect(matrixSpace).toBeDefined();
  expect(matrixSpace!.grants).toContainEqual({ type: 'user', id: s4User.id, role: 'manager' });
  expect(matrixSpace!.grants.some((g) => g.type === 'user' && g.id === admin.id)).toBe(false);
});

test('S5 refused step leaves no half-made space and names the refused person', async () => {
  const ghostId = randomUUID();
  const tag = randomBytes(3).toString('hex');
  await db.query(
    "INSERT INTO users (id, email, name, username, is_admin, disabled, is_system) VALUES ($1, $2, 'Ghost Member', $3, false, false, false)",
    [ghostId, `ghost-${tag}@acme.example`, `ghost_${tag}`],
  );

  try {
    const beforeCount = (await db.query<{ c: number }>('SELECT count(*)::int AS c FROM spaces')).rows[0]!.c;
    const result = await runPersonalSpacesBatch();
    const afterCount = (await db.query<{ c: number }>('SELECT count(*)::int AS c FROM spaces')).rows[0]!.c;

    const refused = result.refused.find((r) => r.userId === ghostId);
    expect(refused).toBeDefined();
    expect(refused!.reason.length).toBeGreaterThan(0);

    const ghostSpaces = await db.query<{ slug: string }>('SELECT slug FROM spaces WHERE owner_id = $1', [ghostId]);
    expect(ghostSpaces.rows).toHaveLength(0);
    expect(afterCount - beforeCount).toBe(result.created.length);
  } finally {
    await db.query('DELETE FROM users WHERE id = $1', [ghostId]);
  }
});

test('S6 disabled user gets no personal space and active user without one is not skipped', async () => {
  const tag = randomBytes(3).toString('hex');
  const activeUser = await inviteUser(`s6-active-${tag}@acme.example`, 'S6 Active', `s6a_${tag}`);
  const disabledUser = await inviteUser(`s6-disabled-${tag}@acme.example`, 'S6 Disabled', `s6d_${tag}`);

  const disableRes = await http(
    `/api/users/${disabledUser.id}`,
    'PATCH',
    { disabled: true },
    { cookie: admin.cookie, principal: admin.id },
  );
  expect(disableRes.ok, `disable user: ${disableRes.status}`).toBe(true);

  const batch = await runPersonalSpacesBatch();
  expect(batch.created.some((c) => c.userId === activeUser.id)).toBe(true);
  expect(batch.created.some((c) => c.userId === disabledUser.id)).toBe(false);
  expect(batch.refused.some((r) => r.userId === activeUser.id)).toBe(false);

  const dbActive = await db.query<{ c: number }>("SELECT count(*)::int AS c FROM spaces WHERE kind = 'personal' AND owner_id = $1", [activeUser.id]);
  const dbDisabled = await db.query<{ c: number }>("SELECT count(*)::int AS c FROM spaces WHERE kind = 'personal' AND owner_id = $1", [disabledUser.id]);
  expect(dbActive.rows[0]?.c).toBe(1);
  expect(dbDisabled.rows[0]?.c).toBe(0);
});

test('S7 personal space slug excludes owner identifiers and stays unchanged on rename', async () => {
  const tag = randomBytes(3).toString('hex');
  const s7User = await inviteUser(`zaphod-${tag}@acme.example`, `Zaphod Beeblebrox ${tag}`, `zaphod_${tag}`);

  const batch = await runPersonalSpacesBatch();
  const created = batch.created.find((c) => c.userId === s7User.id);
  expect(created).toBeDefined();
  const slug = created!.slug;

  expect(slug).toMatch(/^personal-[0-9a-f]+$/i);
  const lower = slug.toLowerCase();
  expect(lower).not.toContain('zaphod');
  expect(lower).not.toContain('beeblebrox');
  expect(lower).not.toContain(tag.toLowerCase());
  expect(lower).not.toContain('acme');

  const renameRes = await http(
    '/api/me/preferences',
    'PATCH',
    { name: 'Ford Prefect', username: `ford_${tag}` },
    { cookie: s7User.cookie, principal: s7User.id },
  );
  expect(renameRes.ok, `rename user: ${renameRes.status}`).toBe(true);

  const afterSlug = await personalSlugFor(s7User.id);
  expect(afterSlug).toBe(slug);
});

test('S8 create, owner grant, and administrator revoke appear in personal space audit', async () => {
  const tag = randomBytes(3).toString('hex');
  const s8User = await inviteUser(`s8-${tag}@acme.example`, 'S8 Member', `s8_${tag}`);

  const batch = await runPersonalSpacesBatch();
  const created = batch.created.find((c) => c.userId === s8User.id);
  expect(created).toBeDefined();
  const slug = created!.slug;

  const audit = await okJson(auditResponseSchema, `/api/nodes/${slug}/audit`, { cookie: s8User.cookie });
  const serialized = JSON.stringify(audit.entries);
  expect(serialized).toContain('"CreateSpace"');
  expect(serialized).toContain('"Grant"');
  expect(serialized).toContain('"Revoke"');
  expect(serialized).toContain(s8User.id);
  expect(serialized).toContain(admin.id);
});

test('S9 publishing personal space is refused with 409, stays non-public, and matches team-space 404/403 for non-publishers', async () => {
  const tag = randomBytes(3).toString('hex');
  const privateTeam = await okJson(spaceCreatedSchema, '/api/spaces', {
    method: 'POST',
    body: { name: `S9 Private Team ${tag}` },
    cookie: admin.cookie,
    principal: admin.id,
  });
  const s9Owner = await inviteUser(`s9-owner-${tag}@acme.example`, 'S9 Owner', `s9o_${tag}`);
  const s9Viewer = await inviteUser(`s9-viewer-${tag}@acme.example`, 'S9 Viewer', `s9v_${tag}`);

  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';
  personalB = (await personalSlugFor(userB.id)) ?? '';
  const s9Personal = (await personalSlugFor(s9Owner.id)) ?? '';
  expect(personalA).toBeTruthy();
  expect(personalB).toBeTruthy();
  expect(s9Personal).toBeTruthy();

  const grantViewer = await http(
    `/api/nodes/${s9Personal}/grants/user/${s9Viewer.id}`,
    'PUT',
    { role: 'viewer' },
    { cookie: s9Owner.cookie, principal: s9Owner.id },
  );
  expect(grantViewer.ok, `grant viewer on ${s9Personal}: ${grantViewer.status}`).toBe(true);

  const ownerPublish = await http(
    `/api/nodes/${personalA}/publication`,
    'PUT',
    undefined,
    { cookie: userA.cookie, principal: userA.id },
  );
  expect(ownerPublish.status).toBe(409);

  const anonTree = await http(`/api/public/spaces/${personalA}/tree`, 'GET');
  expect(anonTree.ok).toBe(false);
  const anonSpace = await http(`/api/public/spaces/${personalA}`, 'GET');
  expect(anonSpace.ok).toBe(false);

  const teamInvisiblePublish = await http(
    `/api/nodes/${privateTeam.slug}/publication`,
    'PUT',
    undefined,
    { cookie: userB.cookie, principal: userB.id },
  );
  expect(teamInvisiblePublish.status).toBe(404);

  const personalInvisiblePublish = await http(
    `/api/nodes/${personalA}/publication`,
    'PUT',
    undefined,
    { cookie: userB.cookie, principal: userB.id },
  );
  expect(personalInvisiblePublish.status).toBe(teamInvisiblePublish.status);

  const teamEditorPublish = await http(
    `/api/nodes/${handbookSlug}/publication`,
    'PUT',
    undefined,
    { cookie: userB.cookie, principal: userB.id },
  );
  expect(teamEditorPublish.status).toBe(403);

  const personalViewerPublish = await http(
    `/api/nodes/${s9Personal}/publication`,
    'PUT',
    undefined,
    { cookie: s9Viewer.cookie, principal: s9Viewer.id },
  );
  expect(personalViewerPublish.status).toBe(teamEditorPublish.status);
});

test('S10 GET /api/spaces returns kind and hides other peoples personal spaces', async () => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';
  personalB = (await personalSlugFor(userB.id)) ?? '';
  expect(personalA).toBeTruthy();
  expect(personalB).toBeTruthy();

  const aSpaces = await okJson(spacesListSchema, '/api/spaces', { cookie: userA.cookie });
  for (const s of aSpaces.spaces) {
    expect(['team', 'personal']).toContain(s.kind);
  }
  expect(aSpaces.spaces.some((s) => s.slug === personalA && s.kind === 'personal')).toBe(true);
  expect(aSpaces.spaces.some((s) => s.slug === personalB)).toBe(false);

  const bSpaces = await okJson(spacesListSchema, '/api/spaces', { cookie: userB.cookie });
  expect(bSpaces.spaces.some((s) => s.slug === personalB && s.kind === 'personal')).toBe(true);
  expect(bSpaces.spaces.some((s) => s.slug === personalA)).toBe(false);
});

test('S11 removal committing between batch list read and per-person transaction leaves no personal space', async () => {
  const databaseUrl = process.env.DATABASE_URL;
  expect(databaseUrl, 'DATABASE_URL must be set by run.mjs').toBeTruthy();

  const tag = randomBytes(3).toString('hex');
  const target = await inviteUser(`s11-${tag}@acme.example`, `S11 Member ${tag}`, `s11_${tag}`);

  const lockDb = new pg.Client({ connectionString: databaseUrl });
  await lockDb.connect();
  let locked = false;

  try {
    await lockDb.query('SELECT pg_advisory_lock($1, 0)', [AUTHORIZATION_QUEUE_NAMESPACE]);
    locked = true;

    const removePromise = http(
      `/api/users/${target.id}`,
      'DELETE',
      { confirmSelfRemoval: false },
      { cookie: admin.cookie, principal: admin.id },
    );

    await expect
      .poll(
        async () => {
          const res = await lockDb.query<{ waiting: string }>(
            `SELECT count(*)::text AS waiting
             FROM pg_locks
             WHERE locktype = 'advisory'
               AND classid = $1
               AND objid = 0
               AND NOT granted`,
            [AUTHORIZATION_QUEUE_NAMESPACE],
          );
          return Number(res.rows[0]?.waiting ?? 0);
        },
        { timeout: 10_000, intervals: [20, 50, 100] },
      )
      .toBeGreaterThanOrEqual(1);

    await lockDb.query('SELECT pg_stat_clear_snapshot()');
    const beforeScansRes = await lockDb.query<{ scans: string }>(
      `SELECT (COALESCE(seq_scan, 0) + COALESCE(idx_scan, 0))::text AS scans
       FROM pg_stat_user_tables
       WHERE relname = 'spaces'`,
    );
    const beforeScans = Number(beforeScansRes.rows[0]?.scans ?? 0);

    const batchPromise = runPersonalSpacesBatch();

    await expect
      .poll(
        async () => {
          await lockDb.query('SELECT pg_stat_clear_snapshot()');
          const res = await lockDb.query<{ scans: string }>(
            `SELECT (COALESCE(seq_scan, 0) + COALESCE(idx_scan, 0))::text AS scans
             FROM pg_stat_user_tables
             WHERE relname = 'spaces'`,
          );
          return Number(res.rows[0]?.scans ?? 0);
        },
        { timeout: 10_000, intervals: [25, 50, 100] },
      )
      .toBeGreaterThan(beforeScans);

    await lockDb.query('SELECT pg_advisory_unlock($1, 0)', [AUTHORIZATION_QUEUE_NAMESPACE]);
    locked = false;

    const [removeRes, batch] = await Promise.all([removePromise, batchPromise]);
    expect(removeRes.ok, `S11 remove user: ${removeRes.status}`).toBe(true);

    const userRow = await db.query<{ disabled: boolean }>('SELECT disabled FROM users WHERE id = $1', [target.id]);
    expect(userRow.rows[0]?.disabled).toBe(true);

    const owned = await db.query<{ slug: string }>(
      "SELECT slug FROM spaces WHERE kind = 'personal' AND owner_id = $1",
      [target.id],
    );
    expect(owned.rows).toHaveLength(0);

    expect(batch.created.find((c) => c.userId === target.id)).toBeUndefined();
    const refusedEntry = batch.refused.find((r) => r.userId === target.id);
    expect(refusedEntry).toBeDefined();
    expect(refusedEntry!.reason.length).toBeGreaterThan(0);
  } finally {
    if (locked) {
      await lockDb.query('SELECT pg_advisory_unlock($1, 0)', [AUTHORIZATION_QUEUE_NAMESPACE]).catch(() => {});
    }
    await lockDb.end().catch(() => {});
  }
});

test('E1 A sees Personal heading with As personal space and not Bs', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';
  personalB = (await personalSlugFor(userB.id)) ?? '';

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    await setContextCookie(contextA, userA.cookie);
    await setContextCookie(contextB, userB.cookie);

    const pageA = await contextA.newPage();
    await openSpacePage(pageA, handbookSlug);
    await pageA.locator('#sidebar-switcher-trigger').click();
    await expect(pageA.locator('#sidebar-switcher-personal')).toHaveText('Personal');
    const groupA = pageA.locator('[aria-labelledby="sidebar-switcher-personal"]');
    await expect(groupA.locator(`[data-msg='sidebar.PickedItem:{"item":"go:${personalA}"}']`)).toBeVisible();
    await expect(groupA.locator(`[data-msg='sidebar.PickedItem:{"item":"go:${personalB}"}']`)).toHaveCount(0);

    const pageB = await contextB.newPage();
    await openSpacePage(pageB, handbookSlug);
    await pageB.locator('#sidebar-switcher-trigger').click();
    const groupB = pageB.locator('[aria-labelledby="sidebar-switcher-personal"]');
    await expect(groupB.locator(`[data-msg='sidebar.PickedItem:{"item":"go:${personalB}"}']`)).toBeVisible();
    await expect(groupB.locator(`[data-msg='sidebar.PickedItem:{"item":"go:${personalA}"}']`)).toHaveCount(0);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test('E2 B cannot find As personal space or page via switcher, tree, search, quick switcher, backlinks, URL, or MCP', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';

  const secretTitle = `Confidential Personal Note ${randomBytes(3).toString('hex')}`;
  const secretPhrase = `secret-personal-phrase-${randomBytes(4).toString('hex')}`;
  const targetTitle = `Shared Target ${randomBytes(3).toString('hex')}`;

  const sharedTarget = await okJson(pageCreatedSchema, '/api/pages', {
    method: 'POST',
    body: { parent: handbookSlug, title: targetTitle, kind: 'doc' },
    cookie: userA.cookie,
    principal: userA.id,
  });
  const personalPage = await okJson(pageCreatedSchema, '/api/pages', {
    method: 'POST',
    body: { parent: personalA, title: secretTitle, kind: 'doc' },
    cookie: userA.cookie,
    principal: userA.id,
  });
  const updatePersonal = await http(
    `/api/pages/${personalPage.id}`,
    'PUT',
    { markdown: `# ${secretTitle}\n\n${secretPhrase}\n\nSee [shared](/s/${handbookSlug}/${sharedTarget.path}).\n` },
    { cookie: userA.cookie, principal: userA.id },
  );
  expect(updatePersonal.ok, `update personal page: ${updatePersonal.status}`).toBe(true);

  const bPat = await createPat(userB, `e2-pat-${randomBytes(3).toString('hex')}`);
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    await setContextCookie(contextA, userA.cookie);
    await setContextCookie(contextB, userB.cookie);

    const pageA = await contextA.newPage();
    await openSpacePage(pageA, personalA);

    const pageB = await contextB.newPage();
    await openSpacePage(pageB, handbookSlug);

    // 1. Switcher
    await pageB.locator('#sidebar-switcher-trigger').click();
    await expect(pageB.locator(`[data-msg='sidebar.PickedItem:{"item":"go:${personalA}"}']`)).toHaveCount(0);
    await pageB.keyboard.press('Escape');

    // 2. Tree
    const bTree = await http(`/api/spaces/${personalA}/tree`, 'GET', undefined, { cookie: userB.cookie });
    expect([403, 404]).toContain(bTree.status);

    // 3. Search (API + UI)
    const bSearch = await okJson(searchResponseSchema, `/api/search?q=${encodeURIComponent(secretPhrase)}`, { cookie: userB.cookie });
    expect(bSearch.hits).toHaveLength(0);

    // 4. Quick switcher
    await pageB.keyboard.press('Control+k');
    const quickInput = pageB.getByRole('combobox').or(pageB.getByPlaceholder(/search/i)).first();
    await quickInput.fill(secretTitle);
    await pageB.waitForTimeout(400);
    await expect(pageB.getByText(secretTitle)).toHaveCount(0);
    await pageB.keyboard.press('Escape');

    // 5. Backlinks of shared page that personal page links to
    const bBacklinks = await okJson(backlinksResponseSchema, `/api/pages/${sharedTarget.id}/backlinks`, { cookie: userB.cookie });
    expect(bBacklinks.backlinks.some((b) => b.id === personalPage.id)).toBe(false);

    // 6. Direct URL
    await pageB.goto(`/s/${personalA}/${personalPage.path}`);
    await expect(pageB.getByText(secretPhrase)).toHaveCount(0);

    // 7. MCP with B's token
    const mcp = new Client({ name: 'personal-spaces-gate', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL('/mcp', apiOrigin), {
      requestInit: { headers: { Authorization: `Bearer ${bPat}` } },
    });
    await mcp.connect(transport);
    try {
      const searchResult = await mcp.callTool({ name: 'sotai_search', arguments: { query: secretPhrase } });
      expect(JSON.stringify(searchResult)).not.toContain(secretPhrase);
      expect(JSON.stringify(searchResult)).not.toContain(personalA);

      const readResult = await mcp.callTool({ name: 'sotai_read_page', arguments: { id: personalPage.id } });
      expect(readResult.isError || !JSON.stringify(readResult).includes(secretPhrase)).toBe(true);
    } finally {
      await mcp.close();
    }
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test('E3 B as manager of another space cannot grant B a role on As personal space or see it in any list', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    await setContextCookie(contextA, userA.cookie);
    await setContextCookie(contextB, userB.cookie);

    const directGrant = await http(
      `/api/nodes/${personalA}/grants/user/${userB.id}`,
      'PUT',
      { role: 'manager' },
      { cookie: userB.cookie, principal: userB.id },
    );
    expect([403, 404]).toContain(directGrant.status);

    const batchGrant = await http(
      '/api/admin/access/batch',
      'POST',
      { changes: [{ space: personalA, subject: { type: 'user', id: userB.id }, role: 'manager' }] },
      { cookie: userB.cookie, principal: userB.id },
    );
    expect(batchGrant.status).toBe(403);

    const matrixAsB = await http('/api/admin/access/matrix', 'GET', undefined, { cookie: userB.cookie });
    expect(matrixAsB.status).toBe(403);

    const spacesAsB = await okJson(spacesListSchema, '/api/spaces', { cookie: userB.cookie });
    expect(spacesAsB.spaces.some((s) => s.slug === personalA)).toBe(false);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test('E4 admin read of As personal page writes an audit entry that A as manager can read', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';

  const created = await okJson(pageCreatedSchema, '/api/pages', {
    method: 'POST',
    body: { parent: personalA, title: `Audit Target ${randomBytes(3).toString('hex')}`, kind: 'doc' },
    cookie: userA.cookie,
    principal: userA.id,
  });

  const contextA = await browser.newContext();
  const contextAdmin = await browser.newContext();
  try {
    await setContextCookie(contextA, userA.cookie);
    await setContextCookie(contextAdmin, admin.cookie);

    const adminPage = await contextAdmin.newPage();
    await adminPage.goto(`/s/${personalA}/${created.path}`);
    const adminReadRes = await http(`/api/pages/${created.id}`, 'GET', undefined, { cookie: admin.cookie });
    expect(adminReadRes.ok, `admin read page: ${adminReadRes.status}`).toBe(true);

    const pageA = await contextA.newPage();
    await openSpacePage(pageA, personalA);

    const audit = await okJson(auditResponseSchema, `/api/nodes/${personalA}/audit`, { cookie: userA.cookie });
    expect(audit.entries.some((e) => e.$ === 'AdminRead')).toBe(true);
  } finally {
    await contextA.close();
    await contextAdmin.close();
  }
});

test('E5 personal space menu omits Publish as website and public URL does not answer signed out', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';

  const contextA = await browser.newContext();
  const contextAnon = await browser.newContext();
  try {
    await setContextCookie(contextA, userA.cookie);

    const pageA = await contextA.newPage();
    await openSpacePage(pageA, personalA);
    await pageA.locator('#sidebar-space-menu-trigger').click();
    await expect(pageA.locator(`[data-msg='sidebar.PickedItem:{"item":"space:settings"}']`)).toBeVisible();
    await expect(pageA.locator(`[data-msg='sidebar.PickedItem:{"item":"space:publish"}']`)).toHaveCount(0);
    await expect(pageA.getByRole('menuitem', { name: 'Publish as website' })).toHaveCount(0);

    const anonPage = await contextAnon.newPage();
    await anonPage.goto(`/public/${personalA}`);
    const apiPublicSpace = await http(`/api/public/spaces/${personalA}`, 'GET');
    expect(apiPublicSpace.ok).toBe(false);
    const apiPublic = await http(`/api/public/spaces/${personalA}/tree`, 'GET');
    expect(apiPublic.ok).toBe(false);
    await expect(anonPage.getByText(userA.name)).toHaveCount(0);
  } finally {
    await contextA.close();
    await contextAnon.close();
  }
});

test('E6 admin spaces list groups personal spaces apart with owner name and excludes them from team spaces', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';
  personalB = (await personalSlugFor(userB.id)) ?? '';

  const contextAdmin = await browser.newContext();
  const contextA = await browser.newContext();
  try {
    await setContextCookie(contextAdmin, admin.cookie);
    await setContextCookie(contextA, userA.cookie);

    const adminPage = await contextAdmin.newPage();
    await adminPage.addInitScript(() => localStorage.setItem('sotai:locale', 'en'));
    await adminPage.goto('/admin/access');
    await expect(adminPage.locator('#admin-personal-spaces')).toBeVisible({ timeout: 30_000 });

    const personalSection = adminPage.locator('section[aria-labelledby="admin-personal-spaces"]');
    await expect(personalSection).toContainText(userA.name);
    await expect(personalSection).toContainText(userB.name);

    const teamList = adminPage.locator('section[aria-labelledby="admin-personal-spaces"]').locator('xpath=preceding-sibling::ul[1]');
    await expect(teamList).toContainText('Acme Handbook');
    await expect(teamList).not.toContainText(userA.name);
    await expect(teamList).not.toContainText(personalA);
  } finally {
    await contextAdmin.close();
    await contextA.close();
  }
});

test('E7 team space never appears under Personal heading and user without personal space sees no empty heading', async ({ browser }) => {
  const tag = randomBytes(3).toString('hex');
  const noPersonalUser = await inviteUser(`e7-${tag}@acme.example`, 'E7 No Personal', `e7_${tag}`);
  const grant = await http(
    `/api/nodes/${handbookSlug}/grants/user/${noPersonalUser.id}`,
    'PUT',
    { role: 'editor' },
    { cookie: admin.cookie, principal: admin.id },
  );
  expect(grant.ok).toBe(true);

  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';

  // Invite another user AFTER the batch so they genuinely have no personal space yet.
  const tag2 = randomBytes(3).toString('hex');
  const freshUser = await inviteUser(`e7-fresh-${tag2}@acme.example`, 'E7 Fresh', `e7f_${tag2}`);
  const grant2 = await http(
    `/api/nodes/${handbookSlug}/grants/user/${freshUser.id}`,
    'PUT',
    { role: 'editor' },
    { cookie: admin.cookie, principal: admin.id },
  );
  expect(grant2.ok).toBe(true);

  const contextFresh = await browser.newContext();
  const contextA = await browser.newContext();
  try {
    await setContextCookie(contextFresh, freshUser.cookie);
    await setContextCookie(contextA, userA.cookie);

    const pageFresh = await contextFresh.newPage();
    await openSpacePage(pageFresh, handbookSlug);
    await pageFresh.locator('#sidebar-switcher-trigger').click();
    await expect(pageFresh.locator('#sidebar-switcher-panel')).toBeVisible();
    await expect(pageFresh.locator('#sidebar-switcher-personal')).toHaveCount(0);

    const pageA = await contextA.newPage();
    await openSpacePage(pageA, handbookSlug);
    await pageA.locator('#sidebar-switcher-trigger').click();
    const personalGroup = pageA.locator('[aria-labelledby="sidebar-switcher-personal"]');
    await expect(personalGroup).toBeVisible();
    await expect(personalGroup.locator(`[data-msg='sidebar.PickedItem:{"item":"go:${handbookSlug}"}']`)).toHaveCount(0);
  } finally {
    await contextFresh.close();
    await contextA.close();
  }
});

test('E8 after owner is removed, personal space keeps no manager, lists do not fail, and B cannot see it', async ({ browser }) => {
  await runPersonalSpacesBatch();
  personalA = (await personalSlugFor(userA.id)) ?? '';
  expect(personalA).toBeTruthy();

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  try {
    await setContextCookie(contextA, userA.cookie);
    await setContextCookie(contextB, userB.cookie);

    const removeRes = await http(
      `/api/users/${userA.id}`,
      'DELETE',
      { confirmSelfRemoval: false },
      { cookie: admin.cookie, principal: admin.id },
    );
    expect(removeRes.ok, `remove userA: ${removeRes.status}`).toBe(true);

    const matrixRes = await http('/api/admin/access/matrix', 'GET', undefined, { cookie: admin.cookie, principal: admin.id });
    expect(matrixRes.status).toBe(200);
    const matrix = accessMatrixSchema.parse(await matrixRes.json());
    const orphan = matrix.spaces.find((s) => s.id === personalA);
    expect(orphan).toBeDefined();
    expect(orphan!.owner).toBe(userA.id);
    expect(orphan!.grants.some((g) => g.role === 'manager')).toBe(false);

    const adminSpacesRes = await http('/api/spaces', 'GET', undefined, { cookie: admin.cookie });
    expect(adminSpacesRes.status).toBe(200);

    const usersRes = await http('/api/users', 'GET', undefined, { cookie: admin.cookie });
    expect(usersRes.status).toBe(200);

    const bSpacesRes = await http('/api/spaces', 'GET', undefined, { cookie: userB.cookie });
    expect(bSpacesRes.status).toBe(200);
    const bSpaces = spacesListSchema.parse(await bSpacesRes.json());
    expect(bSpaces.spaces.some((s) => s.slug === personalA)).toBe(false);

    const bTreeRes = await http(`/api/spaces/${personalA}/tree`, 'GET', undefined, { cookie: userB.cookie });
    expect([403, 404]).toContain(bTreeRes.status);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
