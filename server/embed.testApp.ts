import { textPage } from './content/fixture.js';
/**
 * Shared fixture of the embed tests (embed*.test.ts): the two Fastify apps (the
 * authenticated routes and the public site routes), the four users and the factory
 * of seeded spaces. None of these tests uses `vi.mock`.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import type { User } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { registerPublicSiteRoutes } from './publicSiteRoutes.js';
import { registerRoutes } from './routes.js';
import * as storage from './fixture.js';
import { requireIdentity } from './auth/identity.js';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerRoutes(scope);
  });
  await app.ready();

  return app;
}

async function buildPublicApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  registerPublicSiteRoutes(app);
  await app.ready();

  return app;
}

export interface SeededSpace {
  slug: string;
  put: (rel: string, text: string) => Promise<void>;
  id: (rel: string) => Promise<string>;
}

export interface EmbedFixture {
  teardownSchema: () => Promise<void>;
  owner: User;
  editor: User;
  granted: User;
  outsider: User;
  app: FastifyInstance;
  publicApp: FastifyInstance;
  /** A new space (owner admin, editor editor, granted viewer), deleted by the teardown. */
  newSpace: (name: string) => Promise<SeededSpace>;
  spaces: string[];
}

/** The per-file schema, the users and the two apps. */
export async function setUpEmbedFixture(): Promise<EmbedFixture> {
  const teardownSchema = await setUpTestSchema();
  const stamp = Date.now();
  const mk = (name: string) => authStore.createUser({ email: `embed-${name}-${stamp}@example.com`, name, isAdmin: false });
  const owner = await mk('owner');
  const editor = await mk('editor');
  const granted = await mk('granted');
  const outsider = await mk('outsider');
  const app = await buildApp();
  const publicApp = await buildPublicApp();
  const spaces: string[] = [];

  async function newSpace(name: string): Promise<SeededSpace> {
    const slug = (await storage.createSpace(`${name} ${Date.now()}`, owner.id)).slug;
    spaces.push(slug);
    await authStore.setMembership(slug, owner.id, 'admin');
    await authStore.setMembership(slug, editor.id, 'editor');
    await authStore.setMembership(slug, granted.id, 'viewer');

    return {
      slug,
      put: async (rel: string, text: string) => {
        await textPage(slug,rel,text);
      },
      id: async (rel: string) => {
        const found = await storage.getEntryIdByExactPath(slug, rel);

        if (!found) throw new Error(`no page ${rel}`);

        return found;
      },
    };
  }

  return { teardownSchema, owner, editor, granted, outsider, app, publicApp, newSpace, spaces };
}

/** Closes both apps, deletes the spaces and drops the schema. */
export async function tearDownEmbedFixture(fixture: Pick<EmbedFixture, 'app' | 'publicApp' | 'spaces' | 'teardownSchema'>): Promise<void> {
  await fixture.app.close();
  await fixture.publicApp.close();

  for (const slug of fixture.spaces) await deleteTestSpace(slug);
  await fixture.teardownSchema();
}
