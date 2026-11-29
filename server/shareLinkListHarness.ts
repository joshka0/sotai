import { afterAll, beforeAll, vi } from 'vitest';
/**
 * Shared harness for the `GET /api/me/share-links` tests: a real Fastify app with the real routes, a real isolated
 * Postgres schema, real sessions, and the people and roles below. Links are made and revoked only through the HTTP
 * routes a browser uses, never by writing authorization facts.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import type { ManagedShareLink, ManagedShareLinksResponse } from '../shared/managedShareLink.js';
import * as store from './fixture.js';
import { HttpError } from './errors.js';
import { requireIdentity } from './auth/identity.js';
import { createTestSession } from './auth/testSessions.js';
import { createPersonalToken } from './auth/tokens.js';
import { registerAuthorizationRoutes } from './authorization/routes.js';
import { registerRoutes } from './routes.js';
import { registerPublicShareRoutes } from './shareRoutes.js';
import { registerShareLinkListRoutes } from './shareLinkListRoutes.js';
import * as shares from './shares.js';

export const ORIGIN = 'http://wiki.example.com';

beforeAll(() => { vi.stubEnv('PUBLIC_URL', ''); });

afterAll(() => { vi.unstubAllEnvs(); });

export async function startApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode;

    return reply.status(status ?? 500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  registerPublicShareRoutes(app); // the guest routes: no session, as in `publicRoutes.ts`
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerRoutes(scope);
    registerAuthorizationRoutes(scope);
    registerShareLinkListRoutes(scope);
  });
  await app.ready();

  return app;
}

export interface Person {
  id: string;
  name: string;
  cookie: string;
  headers: Record<string, string>;
}

export async function makePerson(name: string, stamp: string, isAdmin = false): Promise<Person> {
  const slug = name.toLowerCase().replace(/\s+/g, '-');
  const user = await store.createUser({ email: `${slug}-${stamp}@example.com`, name, isAdmin });
  const session = await createTestSession(user.id);

  return { id: user.id, name, cookie: session.cookie, headers: session.headers };
}

export async function makeSpace(name: string, ownerId: string, members: Record<string, 'admin' | 'editor' | 'viewer'>) {
  const space = await store.createSpace(name, ownerId);
  await store.setMembership(space.slug, ownerId, 'admin');

  for (const [userId, role] of Object.entries(members)) await store.setMembership(space.slug, userId, role);

  return space;
}

export async function makePage(space: string, title: string) {
  return store.createPage({ space, parentPath: '', title, kind: 'doc' });
}

/** Create a link through `POST /api/nodes/:id/share-links`; returns the token (which is also the link id). */
export async function createLink(app: FastifyInstance, by: Person, pageId: string, expiresAt?: string): Promise<string> {
  const res = await app.inject({
    method: 'POST', url: `/api/nodes/${pageId}/share-links`, headers: { ...by.headers, host: 'wiki.example.com' },
    payload: expiresAt ? { expiresAt } : {},
  });

  if (res.statusCode !== 201) throw new Error(`create link as ${by.name}: ${res.statusCode} ${res.body}`);

  return (res.json() as { id: string }).id;
}

export async function revokeAs(app: FastifyInstance, by: Person, linkId: string) {
  return app.inject({ method: 'DELETE', url: `/api/share-links/${linkId}`, headers: by.headers });
}

export async function listAs(app: FastifyInstance, by: Person): Promise<ManagedShareLink[]> {
  const res = await app.inject({ method: 'GET', url: '/api/me/share-links', headers: { ...by.headers, host: 'wiki.example.com' } });

  if (res.statusCode !== 200) throw new Error(`list as ${by.name}: ${res.statusCode} ${res.body}`);

  return (res.json() as ManagedShareLinksResponse).shares;
}

/** What a guest without a session gets from `GET /api/share/:token`. */
export async function openAsGuest(app: FastifyInstance, token: string): Promise<{ status: number; title?: string }> {
  const res = await app.inject({ method: 'GET', url: `/api/share/${token}` });

  return res.statusCode === 200 ? { status: 200, title: (res.json() as { page: { title: string } }).page.title } : { status: res.statusCode };
}

/** Whether the link is still unrevoked: the ground truth for the effect of a revoke (a guest may not be able to open a live link whose creator lost rights, so guest access cannot serve here). */
export async function isUnrevoked(token: string): Promise<boolean> {
  return (await shares.getShareForRevoke(token)) !== undefined;
}

export async function patFor(userId: string, scopes: Array<'read' | 'write'>): Promise<string> {
  return (await createPersonalToken(userId, `list ${scopes.join('+')}`, scopes)).token;
}
