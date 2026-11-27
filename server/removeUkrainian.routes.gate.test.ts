import Fastify, { type FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { setUpTestSchema } from './db/testSchema.js';
import * as store from './fixture.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { registerProtectedAuthRoutes } from './auth/routes.js';
import { registerInstanceLanguageRoutes } from './instanceLanguageRoutes.js';
import { HttpError } from './errors.js';

let teardown: (() => Promise<void>) | undefined;
let app: FastifyInstance | undefined;
let headers: Record<string, string>;
let userId: string;

beforeAll(async () => {
  teardown = await setUpTestSchema();
  const admin = await store.createUser({ email: 'language-admin@example.com', name: 'Admin', isAdmin: true });
  userId = admin.id;
  headers = await sessionHeadersFor(admin.id);
  app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof HttpError) return reply.status(error.status).send({ error: error.message });
    throw error;
  });
  await app.register(fastifyCookie);
  await app.register(async scope => {
    scope.addHook('onRequest', requireIdentity);
    registerProtectedAuthRoutes(scope);
    registerInstanceLanguageRoutes(scope);
  });
  await app.ready();
});
afterAll(async () => { await app?.close(); await teardown?.(); });

it('L9 authenticated language writes refuse a retired language with 400 and leave both choices unchanged', async () => {
  if (!app) throw new Error('The HTTP test server has not started.');
  const pool = (await import('./db/pool.js')).getPool();
  for (const route of [{ method: 'PATCH', url: '/api/me/preferences' }, { method: 'PUT', url: '/api/admin/instance-language' }] as const) {
    const accepted = await app.inject({ ...route, headers, payload: { lang: 'de' } });
    expect(accepted.statusCode, route.url).toBe(200);
    const refused = await app.inject({ ...route, headers, payload: { lang: 'uk' } });
    expect(refused.statusCode, route.url).toBe(400);
  }
  expect((await store.findUserById(userId))?.lang).toBe('de');
  expect((await pool.query('SELECT ui_lang FROM instance_settings WHERE id = 1')).rows).toEqual([{ ui_lang: 'de' }]);
});
