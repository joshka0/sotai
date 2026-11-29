/**
 * The app and the wait helper of publicRoutes.test.ts. Import it dynamically,
 * after that file's mocks and environment are in place.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { HttpError } from '../errors.js';
import { registerPublicAuthRoutes } from '../auth/routes.js';
import { registerAuthHttp } from '../auth/http.js';
import { registerPublicAssistantRoutes } from './publicRoutes.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  registerPublicAuthRoutes(app);
  await registerAuthHttp(app);
  registerPublicAssistantRoutes(app); // public scope, exactly as server/index.ts registers it
  await app.ready();

  return app;
}

export async function waitUntil(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();

  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitUntil: condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
