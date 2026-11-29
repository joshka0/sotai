import Fastify, { type FastifyInstance } from 'fastify';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { setUpTestSchema } from './db/testSchema.js';
import * as fixture from './fixture.js';
import { query } from './db/pool.js';
import { requireIdentity } from './auth/identity.js';
import { registerRoutes } from './routes.js';
import { registerPublicShareRoutes } from './shareRoutes.js';
import { registerPublicAuthRoutes, registerProtectedAuthRoutes } from './auth/routes.js';
import { registerAuthHttp } from './auth/http.js';
import { registerMarkdownImportRoutes } from './markdownImport/routes.js';
import { HttpError } from './errors.js';
import { createTestSession } from './auth/testSessions.js';
import { registerAuthorizationRoutes } from './authorization/routes.js';
import { registerFormRoutes } from './forms/routes.js';
import { registerMcpRoutes } from './mcpRoutes.js';
import { registerTableRoutes } from './tables/routes.js';

export const HEADER = 'x-sotai-expected-principal';

export const ERROR = 'Your sign-in changed. This request was not applied. Reload to continue.';

export const refusal = (reason: 'missing' | 'invalid' | 'mismatch') => ({ error: ERROR, code: 'EXPECTED_PRINCIPAL_MISMATCH', reason });

export async function principalServer(install?: (scope: FastifyInstance) => void) {
  const teardown = await setUpTestSchema();
  const a = await fixture.createUser({ email: 'principal-a@example.com', name: 'First author', isAdmin: true });
  const b = await fixture.createUser({ email: 'principal-b@example.com', name: 'Second author', isAdmin: false });
  const space = await fixture.createSpace('Principal admission', a.id);
  await fixture.setMembership(space.slug, b.id, 'editor');
  const sa = await createTestSession(a.id), sb = await createTestSession(b.id);
  await query('CREATE TABLE expected_principal_probe (id serial PRIMARY KEY, actor text, body text)');
  const app = Fastify();
  // Baselines install only the owner shipped in their immutable product tree.
  const pinned = process.env.EXPECTED_PRINCIPAL_PRODUCT_REF;

  const ownsCredentialContext = pinned
    ? spawnSync('git', ['cat-file', '-e', `${pinned}:server/auth/writeCredential.ts`]).status === 0
    : existsSync(path.join(import.meta.dirname, 'auth/writeCredential.ts'));

  if (ownsCredentialContext) {
    const { registerWriteCredentialContext } = await import('./auth/writeCredential.js');
    registerWriteCredentialContext(app);
  }

  app.decorateRequest('authUser', null);
  app.setErrorHandler((error, _request, reply) => reply.status(error instanceof HttpError ? error.status : 500).send({ error: error instanceof Error ? error.message : 'error', ...(error instanceof HttpError && error.code ? { code: error.code } : {}), ...(error instanceof HttpError && error.reason ? { reason: error.reason } : {}) }));
  await app.register(cookie); await app.register(multipart);
  registerPublicAuthRoutes(app); registerPublicShareRoutes(app); await registerAuthHttp(app);
  await registerAuthorizationRoutes(app); registerMcpRoutes(app);
  await app.register(async scope => {
    scope.addHook('onRequest', requireIdentity);
    registerRoutes(scope); registerProtectedAuthRoutes(scope); registerMarkdownImportRoutes(scope); registerFormRoutes(scope); registerTableRoutes(scope);
    scope.route({ method: ['POST', 'PUT', 'PATCH', 'DELETE'], url: '/api/principal-probe', handler: async request => {
      await query('INSERT INTO expected_principal_probe(actor,body) VALUES ($1,$2)', [request.authUser?.id, JSON.stringify(request.body)]);

      return { actor: request.authUser?.id, applied: true };
    } });
    scope.get('/api/principal-probe', () => ({ read: true }));
    scope.options('/api/principal-probe', (_request, reply) => reply.status(204).send());
    install?.(scope);
  });
  await app.ready();
  const write = (cookieValue: string, declaration: string | string[] | undefined, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST') => app.inject({ method, url: '/api/principal-probe', payload: { intent: 'original action' }, headers: { cookie: cookieValue, ...(declaration === undefined ? {} : { [HEADER]: declaration }) } });

  const counts = async () => {
    const tables = ['expected_principal_probe', 'page_content', 'pages_index', 'assets', 'audit_log', 'import_jobs', 'page_change_history', 'authorization_retries'];
    const result: Record<string, number> = {};

    for (const name of tables) {
      const rows = await query<{ count: string }>(`SELECT count(*)::text AS count FROM ${name}`);
      result[name] = Number(rows[0].count);
    }

    return result;
  };

  return { app, a, b, sa, sb, space: space.slug, write, counts, async close() { await app.close(); await teardown(); } };
}
