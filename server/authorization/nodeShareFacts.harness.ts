/**
 * Shared harness of the share-facts tests (nodeShareFacts.*.test.ts): the Fastify
 * app with the page and authorization routes, and the helpers that create people,
 * spaces, pages and folders, change grants, and read GET /api/nodes/:id.
 * Each test builds its own space, so the counts it expects are known exactly.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { expect } from 'vitest';
import type { User } from '../../shared/contracts.js';
import * as fixture from '../fixture.js';
import { setUpTestSchema } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import { registerRoutes } from '../routes.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { requireIdentity } from '../auth/identity.js';
import { registerAuthorizationRoutes } from './routes.js';

export type RequestHeaders = Record<string, string>;

export type Role = 'viewer' | 'commenter' | 'editor' | 'manager';

export interface Node {
  id: string;
  type: string;
  role: string;
  can: Record<string, boolean>;
  restricted?: boolean;
  space?: { id: string; name: string; people: number; editors: number };
}

export interface Space { slug: string; name: string; ownerId: string; ownerHeaders: RequestHeaders }

export const OLD_SHAPE = ['can', 'id', 'role', 'type'];

export const WITH_FACTS = [...OLD_SHAPE, 'restricted', 'space'].sort();

export const SPACE_KEYS = ['editors', 'id', 'name', 'people'];

export const keys = (value: object) => Object.keys(value).sort();

/** The per-file schema and the app, with the helpers bound to them. */
export async function setUpShareFactsHarness() {
  const teardownSchema = await setUpTestSchema();
  const stamp = Date.now();
  let counter = 0;

  const instance = Fastify();
  instance.decorateRequest('authUser', null);
  instance.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await instance.register(fastifyCookieModule.default);
  await instance.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerRoutes(protectedScope);
  });
  await registerAuthorizationRoutes(instance);
  await instance.ready();
  const app: FastifyInstance = instance;

  async function person(name: string, isAdmin = false): Promise<User> {
    return fixture.createUser({ email: `share-facts-${counter++}-${stamp}@example.com`, name, isAdmin });
  }

  const asUser = async (user: User | string): Promise<RequestHeaders> => (await sessionHeadersFor(typeof user === 'string' ? user : user.id));

  async function send(method: 'GET' | 'PUT' | 'DELETE' | 'POST', url: string, headers: RequestHeaders = {}, payload?: unknown) {
    return app.inject({ method, url, headers, ...(payload === undefined ? {} : { payload: payload as object }) });
  }

  async function ok(method: 'PUT' | 'DELETE' | 'POST', url: string, headers: RequestHeaders, payload?: unknown) {
    const res = await send(method, url, headers, payload);
    expect(res.statusCode, `${method} ${url}: ${res.body}`).toBeLessThan(300);

    return res;
  }

  async function node(id: string, headers: RequestHeaders = {}, search = ''): Promise<Node> {
    const res = await send('GET', `/api/nodes/${id}${search}`, headers);
    expect(res.statusCode, `GET ${id}: ${res.body}`).toBe(200);

    return res.json() as Node;
  }

  const grant = (id: string, who: User, role: Role, by: RequestHeaders) => ok('PUT', `/api/nodes/${id}/grants/user/${who.id}`, by, { role });
  const revoke = (id: string, who: User, by: RequestHeaders) => ok('DELETE', `/api/nodes/${id}/grants/user/${who.id}`, by);

  /** A space whose only member is its owner (a manager). The label keeps names and slugs distinct. */
  async function newSpace(label: string): Promise<Space> {
    const owner = await person(`Owner ${label}`);
    const name = `Atlas Roadmap ${label}`;
    const created = await fixture.createSpace(name, owner.id);

    return { slug: created.slug, name, ownerId: owner.id, ownerHeaders: await asUser(owner) };
  }

  async function newPage(space: Space, title = 'Launch plan'): Promise<string> {
    return (await fixture.createPage({ space: space.slug, parentPath: '', title, kind: 'doc' })).id;
  }

  async function newFolder(space: Space, name = 'Quarterly'): Promise<string> {
    return (await ok('POST', '/api/folders', space.ownerHeaders, { parent: space.slug, name })).json().id as string;
  }

  async function newPageIn(space: Space, folderId: string, title = 'Budget'): Promise<string> {
    return (await ok('POST', '/api/pages', space.ownerHeaders, { space: space.slug, parent: folderId, title, kind: 'doc' })).json().id as string;
  }

  const counts = async (space: Space, viaPage?: string) => (await node(viaPage ?? space.slug, space.ownerHeaders)).space!;

  return {
    app, person, asUser, send, ok, node, grant, revoke, newSpace, newPage, newFolder, newPageIn, counts,
    close: async () => { await app.close(); await teardownSchema(); },
  };
}
