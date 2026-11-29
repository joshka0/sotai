/**
 * Shared fixture of the shared-AI-key tests (sharedKeys*.test.ts): the operating
 * environment (temp workspace and state dirs, the test FOLIO_SECRET, a faked Node
 * version), the lazily imported server modules, the Fastify app and the base users
 * and spaces. Each test file keeps its own `vi.hoisted` / `vi.mock` blocks for the
 * Cursor SDK: a mock registered in this module would not apply.
 */
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import type { User } from '../../shared/contracts.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { requireIdentity } from '../auth/identity.js';

// cursorRuntime.ts gates on Node >= 22.13 (what the real SDK needs). The SDK is mocked here, so on an older
// Node the version is faked for the duration of this file.
export const realNodeVersions = process.versions;

{
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);

  if (major < 22 || (major === 22 && minor < 13)) {
    Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '22.13.0' }, configurable: true });
  }
}

export const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-shared-keys-ws-'));

export const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-shared-keys-state-'));

process.env.CURSOR_AGENT_WORKSPACE_ROOT = workspaceRoot;

process.env.CURSOR_AGENT_STATE_DIR = stateDir;

// Keys are encrypted for real; no operator key until a test sets one. Load .env first so it cannot add either back later.
const { loadEnv } = await import('../env.js');

loadEnv();

export const realSotaiSecret = process.env.FOLIO_SECRET;

export const realCursorKey = process.env.CURSOR_API_KEY;

process.env.FOLIO_SECRET = 'shared-keys-test-secret-0123456789abcdef';

delete process.env.CURSOR_API_KEY;

export const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

export const { query } = await import('../db/pool.js');

export const authStore = await import('../fixture.js');

export const storage = await import('../fixture.js');

export const session = await import('../auth/session.js');

export const { HttpError } = await import('../errors.js');

export const assistantStore = await import('./store.js');

export const runs = await import('./runs.js');

export const sharedKeys = await import('./sharedKeys.js');

export const { registerAssistantRoutes } = await import('./routes.js');

export const { resolveApiKey } = await import('./cursorKeys.js');

export const { registerAssistantAdminRoutes } = await import('./adminRoutes.js');

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerAssistantRoutes(protectedScope);
    registerAssistantAdminRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

export async function waitUntil(predicate: () => boolean | Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const start = Date.now();

  while (!(await predicate())) {
    if (Date.now() - start > timeoutMs) throw new Error('waitUntil: condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

export interface SharedKeysFixture {
  teardownSchema: () => Promise<void>;
  app: FastifyInstance;
  owner: User; // instance admin
  spaceAdmin: User; // explicit admin of space 1 only
  member: User; // editor in space 1
  outsider: User; // no membership anywhere
  ownerHeaders: Record<string, string>;
  spaceAdminHeaders: Record<string, string>;
  memberHeaders: Record<string, string>;
  outsiderHeaders: Record<string, string>;
  slug1: string;
  slug2: string;
}

const cookieFor = async (user: User): Promise<Record<string, string>> => await sessionHeadersFor(user.id);

/** The per-file schema, the four users, two spaces (recorded in `createdSpaces` for the teardown) and the app. */
export async function setUpSharedKeysFixture(stamp: number, createdSpaces: string[]): Promise<SharedKeysFixture> {
  const teardownSchema = await setUpTestSchema();
  const mk = (name: string, isAdmin = false) => authStore.createUser({ email: `shared-${name}-${stamp}@test.local`, name: `User ${name}`, isAdmin });
  const [owner, spaceAdmin, member, outsider] = await Promise.all([mk('owner', true), mk('spaceadmin'), mk('member'), mk('outsider')]);
  const [ownerHeaders, spaceAdminHeaders, memberHeaders, outsiderHeaders] = await Promise.all([cookieFor(owner), cookieFor(spaceAdmin), cookieFor(member), cookieFor(outsider)]);
  // Every instance starts with the assistant off (ADR 0016); shared keys are a Cursor runtime feature.
  await (await import('./runtimePolicy.js')).savePolicy({ runtime: 'cursor' }, owner.id);

  const space1 = await storage.createSpace(`Shared Keys One ${stamp}`, owner.id);
  const space2 = await storage.createSpace(`Shared Keys Two ${stamp}`, owner.id);
  const [slug1, slug2] = [space1.slug, space2.slug];
  createdSpaces.push(slug1, slug2);
  await authStore.setMembership(slug1, spaceAdmin.id, 'admin');
  await authStore.setMembership(slug1, member.id, 'editor');
  await authStore.setMembership(slug2, member.id, 'editor');

  const app = await buildApp();

  return { teardownSchema, app, owner, spaceAdmin, member, outsider, ownerHeaders, spaceAdminHeaders, memberHeaders, outsiderHeaders, slug1, slug2 };
}

/** Closes the app, deletes the spaces, drops the schema and puts the process environment back. */
export async function tearDownSharedKeysFixture(fixture: Pick<SharedKeysFixture, 'app' | 'teardownSchema'>, createdSpaces: string[]): Promise<void> {
  await fixture.app?.close();

  for (const slug of createdSpaces) await deleteTestSpace(slug).catch(() => {});
  await fixture.teardownSchema();
  const restore = (name: string, value: string | undefined) => (value === undefined ? delete process.env[name] : (process.env[name] = value));
  restore('FOLIO_SECRET', realSotaiSecret);
  restore('CURSOR_API_KEY', realCursorKey);
  Object.defineProperty(process, 'versions', { value: realNodeVersions, configurable: true });
  await fs.rm(workspaceRoot, { recursive: true, force: true }).catch(() => {});
  await fs.rm(stateDir, { recursive: true, force: true }).catch(() => {});
}
