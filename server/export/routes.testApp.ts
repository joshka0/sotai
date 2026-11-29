/**
 * Shared fixture of the export route tests (routes.test.ts, pageExportRoutes.test.ts):
 * the Fastify app that mirrors server/index.ts's scope structure, and a space with a
 * root page, a child and a sibling whose path starts with the root's. None of these
 * tests uses `vi.mock`.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as authStore from '../fixture.js';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import * as storage from '../fixture.js';
import { registerExportRoutes, registerPublicExportRoutes } from './routes.js';
import { requireIdentity } from '../auth/identity.js';
import { cookieForSessionToken, createTestSession } from '../auth/testSessions.js';

export const PUBLIC_URL = 'https://sotai.test';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);

  registerPublicExportRoutes(app);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerExportRoutes(protectedScope);
  });

  await app.ready();

  return app;
}

export interface ExportFixture {
  teardownSchema: () => Promise<void>;
  app: FastifyInstance;
  space: string;
  userId: string;
  sessionCookie: string;
  originalPublicUrl: string | undefined;
  root: storage.PageIndexEntry;
  child: storage.PageIndexEntry;
  outsider: storage.PageIndexEntry;
}

/** The per-file schema, PUBLIC_URL, the user, the space with its three pages and the app. */
export async function setUpExportFixture(): Promise<ExportFixture> {
  const teardownSchema = await setUpTestSchema();
  const originalPublicUrl = process.env.PUBLIC_URL;
  process.env.PUBLIC_URL = PUBLIC_URL;

  const user = await authStore.createUser({ email: `export-http-${Date.now()}@test.local`, name: 'HTTP Exporter', isAdmin: false });
  const userId = user.id;
  const created = await storage.createSpace(`Export HTTP ${Date.now()}`, userId);
  const space = created.slug;
  await authStore.setMembership(space, userId, 'admin');
  const { token } = await createTestSession(userId);
  const sessionCookie = await cookieForSessionToken(token);

  const rootMeta = await storage.createPage({ space, parentPath: '', title: 'Manual', kind: 'doc' });
  await storage.writeDocBody(rootMeta.id, '# Manual\n\nRoot text.\n\n![pic](assets/pic.png)\n');
  const root = await storage.requireEntry(rootMeta.id);

  const childMeta = await storage.createPage({ space, parentPath: 'manual', title: 'Chapter One', kind: 'doc' });
  await storage.writeDocBody(childMeta.id, '# Chapter One\n\nChild text.\n\n![sub](sub.png)\n');
  const child = await storage.requireEntry(childMeta.id);

  // Sibling whose PATH starts with the root's — the prefix trap.
  const outsiderMeta = await storage.createPage({ space, parentPath: '', title: 'Manual Extra', kind: 'doc' });
  await storage.writeDocBody(outsiderMeta.id, '# Manual Extra\n\nOutside text.\n');
  const outsider = await storage.requireEntry(outsiderMeta.id);

  const app = await buildApp();

  return { teardownSchema, app, space, userId, sessionCookie, originalPublicUrl, root, child, outsider };
}

/** Closes the app, puts PUBLIC_URL back, deletes the space and drops the schema. */
export async function tearDownExportFixture(fixture: Pick<ExportFixture, 'app' | 'originalPublicUrl' | 'space' | 'teardownSchema'>): Promise<void> {
  await fixture.app?.close();

  if (fixture.originalPublicUrl === undefined) delete process.env.PUBLIC_URL;
  else process.env.PUBLIC_URL = fixture.originalPublicUrl;
  await deleteTestSpace(fixture.space);
  await fixture.teardownSchema();
}
