/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, "Names that change and names that stay" (K1 to K8).
 *
 * The rename changes the product name but not the names that live outside this repository: tokens that people
 * already hold, settings in their deployments, scopes registered in Entra, data in their browsers and repositories.
 * Each test below uses a kept name the way its owner does and checks that it still works. K1 checks the opposite
 * side: the one place where the old name must be gone, the MCP tool names. K7 (browser storage names) is in
 * web/src/app/offline/legacyNames.test.ts, because it needs the browser type environment.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import * as fastifyCookieModule from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { ApiTokenScope, User } from '../shared/contracts.js';
import { createPersonalToken } from './auth/tokens.js';
import { cookieForSessionToken, createTestSession } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { verifyDelegatedToken } from './auth/entraDelegated.js';
import type { EntraConfig } from './auth/config.js';
import { query } from './db/pool.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { __resetDemoConfigForTests, isDemoMode } from './demo.js';
import { HttpError } from './errors.js';
import * as fixture from './fixture.js';
import { buildSotaiMcpServer } from './mcp.js';
import { decryptSecret, encryptSecret } from './secretCrypto.js';
import { readAsset } from './spaceAppearance.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const ROOT = path.resolve(import.meta.dirname, '..');

let teardown: () => Promise<void>;

let user: User;

let space: string;

let app: FastifyInstance;

beforeAll(async () => {
  teardown = await setUpTestSchema();
  user = await fixture.createUser({ email: `kept-${Date.now()}@test.local`, name: 'Ines Duarte', isAdmin: false });
  space = (await fixture.createSpace(`Kept ${Date.now()}`, user.id)).slug;
  app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    scope.get('/api/whoami', async (request) => ({ id: request.authUser?.id ?? null }));
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await deleteTestSpace(space).catch(() => {});
  await teardown?.();
});

describe('K1: no MCP tool is called folio_*, and nothing calls one', () => {
  const textFiles = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);

    if (name === 'node_modules') return [];

    if (statSync(full).isDirectory()) return textFiles(full);

    return /\.(md|json|ya?ml|ts|js|mjs|toml|txt|sh)$/i.test(name) ? [full] : [];
  });

  it('lists only sotai-named tools, for a reader and for a writer', async () => {
    for (const scopes of [['read'], ['read', 'write']] as ApiTokenScope[][]) {
      const server = buildSotaiMcpServer({ user, scopes, tokenId: 'kept-names' });
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'kept-names', version: '1.0.0' });
      await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

      try {
        const names = (await client.listTools()).tools.map((t) => t.name);
        expect(names.filter((n) => /^folio/i.test(n)), `${scopes.join('+')}: tools with the old name`).toEqual([]);
        expect(names, `${scopes.join('+')}: the table tools exist under the new name`).toContain('sotai_table_schema');
        expect(names).toContain('sotai_table_query');

        if (scopes.includes('write')) expect(names).toContain('sotai_table_insert');
      } finally {
        await client.close();
      }
    }
  });

  it('is not called by an integration or a skill: they name only tools the server lists', async () => {
    const server = buildSotaiMcpServer({ user, scopes: ['read', 'write'], tokenId: 'kept-names' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'kept-names', version: '1.0.0' });
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
    const listed = new Set((await client.listTools()).tools.map((t) => t.name));
    await client.close();

    const called = new Map<string, string>();

    for (const file of [...textFiles(path.join(ROOT, 'integrations')), ...textFiles(path.join(ROOT, 'skills'))]) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\b(?:folio|sotai)_table_[a-z_]*[a-z]\b/g)) called.set(m[0], path.relative(ROOT, file));

      for (const m of readFileSync(file, 'utf8').matchAll(/\bfolio_(?!pat_|oat_|ort_)[a-z]\w*/g)) called.set(m[0], path.relative(ROOT, file));
    }

    expect(called.size, 'setup: the integrations and skills name some tools').toBeGreaterThan(0);
    const missing = [...called].filter(([name]) => !listed.has(name)).map(([name, file]) => `${name} (${file})`);
    expect(missing, 'tools named in integrations or skills that the server does not list').toEqual([]);
  });
});

describe('K2: a token that starts with folio_pat_ works', () => {
  it('is issued with that prefix and signs in a request as its person', async () => {
    const created = await createPersonalToken(user.id, 'Release bot', ['read']);
    expect(created.token.startsWith('folio_pat_')).toBe(true);
    const ok = await app.inject({ method: 'GET', url: '/api/whoami', headers: { authorization: `Bearer ${created.token}` } });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ id: user.id });
    const wrong = await app.inject({ method: 'GET', url: '/api/whoami', headers: { authorization: `Bearer ${created.token.slice(0, -1)}x` } });
    expect(wrong.statusCode, 'a token with one wrong character must not sign in').toBe(401);
  });
});

describe('K3: .folio/ settings load', () => {
  it('serves a site asset that a repository holds under .folio/assets/', async () => {
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    const { treeFile } = await import('./content/fixture.js');
    await treeFile(space, '.folio/assets/logo.png', PNG);
    const served = await readAsset(space, 'logo.png');
    expect(served, 'the asset under .folio/assets/ was not found').not.toBeNull();
    expect(served?.headers['Content-Type']).toBe('image/png');
    expect(served?.bytes.equals(PNG)).toBe(true);
  });
});

describe('K4: FOLIO_* settings work', () => {
  const keep = { ...process.env };

  const restore = (): void => {
    for (const key of ['FOLIO_DEMO_MODE', 'FOLIO_SECRET']) {
      if (keep[key] === undefined) delete process.env[key]; else process.env[key] = keep[key];
    }

    __resetDemoConfigForTests();
  };

  it('reads FOLIO_DEMO_MODE', () => {
    try {
      delete process.env.FOLIO_DEMO_MODE;
      expect(isDemoMode()).toBe(false);
      process.env.FOLIO_DEMO_MODE = '1';
      expect(isDemoMode()).toBe(true);
    } finally { restore(); }
  });

  it('keys stored secrets with FOLIO_SECRET', () => {
    try {
      process.env.FOLIO_SECRET = 'first-secret-0123456789abcdef0123456789';
      const sealed = encryptSecret('glpat-example-token');
      expect(decryptSecret(sealed)).toBe('glpat-example-token');
      process.env.FOLIO_SECRET = 'other-secret-0123456789abcdef0123456789';
      expect(() => decryptSecret(sealed), 'another FOLIO_SECRET must not open the sealed value').toThrow();
    } finally { restore(); }
  });
});

describe('K5: a token with scope Folio.Read or Folio.Write is accepted', () => {
  let discovery: http.Server;
  let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
  let entra: EntraConfig;
  const oid = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const TENANT = '11111111-2222-3333-4444-555555555555';
  const APP = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
    discovery = http.createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      const origin = `http://127.0.0.1:${(discovery.address() as AddressInfo).port}`;
      res.end(JSON.stringify(req.url === '/keys' ? { keys: [jwk] } : { jwks_uri: `${origin}/keys` }));
    });
    await new Promise<void>((resolve) => discovery.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${(discovery.address() as AddressInfo).port}`;
    entra = {
      tenantIds: [TENANT], clientId: 'api-client', clientSecret: 'unused', issuer: `https://login.example.test/${TENANT}/v2.0`, apiAudience: null,
      delegatedClientIds: [APP], discoveryUrl: `${origin}/discovery`, graphUrl: 'https://graph.example.test', authority: 'https://login.example.test', syncIntervalMinutes: 0,
    };
    await query(`INSERT INTO accounts (account_id, provider_id, user_id, updated_at) VALUES ($1, 'entra', $2, now())`, [oid, user.id]);
  });
  afterAll(async () => {
    await new Promise<void>((resolve) => discovery.close(() => resolve()));
  });

  const tokenWith = (scp: string): Promise<string> => new SignJWT({ tid: TENANT, azp: APP, scp, oid })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(entra.issuer).setAudience('api-client').setExpirationTime('10m').sign(privateKey);

  it('grants read for Folio.Read and read plus write for Folio.Write, to the person of the token', async () => {
    expect(await verifyDelegatedToken(await tokenWith('Folio.Read'), entra)).toEqual({ userId: user.id, clientId: APP, scopes: ['read'] });
    expect(await verifyDelegatedToken(await tokenWith('openid Folio.Write'), entra)).toEqual({ userId: user.id, clientId: APP, scopes: ['read', 'write'] });
  });

  it('refuses a token that carries neither scope', async () => {
    expect(await verifyDelegatedToken(await tokenWith('Other.Read'), entra)).toBeNull();
  });
});

describe('K6: a request with the old session cookie gets a sign-in, not a server error', () => {
  it('answers 401 for a cookie of the old name, whether it holds a real session token or junk', async () => {
    const real = await createTestSession(user.id);
    const current = await app.inject({ method: 'GET', url: '/api/whoami', headers: { cookie: real.cookie } });
    expect(current.statusCode, 'setup: the current cookie signs in').toBe(200);

    const oldName = real.cookie.replace(/^[^=]+=/, 'folio.session_token=');
    expect(oldName).not.toBe(real.cookie);

    for (const cookie of [oldName, 'folio.session_token=garbage.value', 'folio.session_token=%E0%A4%A', `folio.session_data=abc; ${oldName}`]) {
      const res = await app.inject({ method: 'GET', url: '/api/whoami', headers: { cookie } });
      expect(res.statusCode, cookie.slice(0, 40)).toBe(401);
    }

    expect((await app.inject({ method: 'GET', url: '/api/whoami', headers: { cookie: await cookieForSessionToken('no-such-session') } })).statusCode).toBe(401);
  });
});

describe('K8: the rename script has nothing left to change', () => {
  it('prints 0 replacements and 0 file renames without --apply', () => {
    const out = execFileSync('python3', ['scripts/rename-sotai.py'], { cwd: ROOT, encoding: 'utf8' });
    expect(out.trim()).toBe('0 replacements, 0 file renames, apply=False');
  });
});
