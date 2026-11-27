/**
 * The world of the space home tests: an owner who may create spaces, a stranger, the HTTP app, and the lookups
 * the tests share (pages of a space, the tree as one user sees it, a page body, a space with no home).
 * Call `useSpaceHomeWorld()` inside a `describe`: it sets the schema up before the tests and drops it after
 * them. `owner`, `stranger` and `app` exist once `beforeAll` has run.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll, expect } from 'vitest';
import type { TreeNode, User } from '../shared/contracts.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { readPageContentRow } from './content/pageContent.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { query } from './db/pool.js';
import { HttpError } from './errors.js';
import { registerRoutes } from './routes.js';
import * as S from './authorization/store.js';
import * as rawStorage from './storage.js';
import * as storage from './fixture.js';

export interface PageRow {
  id: string;
  path: string;
  title: string;
  is_index: boolean;
  updated_at: string;
}

export interface SpaceHomeWorld {
  owner: User;
  stranger: User;
  app: FastifyInstance;
  /** Slugs to delete after the tests. */
  created: string[];
  call: (user: User, method: 'GET' | 'POST', url: string, payload?: Record<string, unknown>) => Promise<Awaited<ReturnType<FastifyInstance['inject']>>>;
  /** POST /api/spaces as the owner. */
  createViaApi: (name: string, template?: 'starter') => Promise<{ slug: string }>;
  /** Every node of the space's tree, as `user` sees it. */
  treeOf: (user: User, slug: string) => Promise<TreeNode[]>;
  pagesOf: (slug: string) => Promise<PageRow[]>;
  /** The text of a page without its front matter. */
  bodyOf: (id: string) => Promise<string>;
  /** A space the way an old install holds one: no pages, the owner its administrator. */
  homeless: (name: string) => Promise<string>;
}

export function useSpaceHomeWorld(): SpaceHomeWorld {
  const w = {} as SpaceHomeWorld;
  let teardownSchema: () => Promise<void>;
  w.created = [];

  w.call = async (user, method, url, payload) => w.app.inject({ method, url, payload, headers: await sessionHeadersFor(user.id) });
  w.createViaApi = async (name, template) => {
    const res = await w.call(w.owner, 'POST', '/api/spaces', { name, ...(template ? { template } : {}) });
    expect(res.statusCode, res.body).toBe(201);
    const slug = res.json<{ slug: string }>().slug;
    w.created.push(slug);

    return { slug };
  };

  const flatten = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((node) => [node, ...flatten(node.children)]);
  w.treeOf = async (user, slug) => flatten((await w.call(user, 'GET', `/api/spaces/${slug}/tree`)).json<{ tree: TreeNode[] }>().tree);
  w.pagesOf = (slug) => query<PageRow>('SELECT id, path, title, is_index, updated_at FROM pages_index WHERE space_slug = $1 ORDER BY path', [slug]);
  w.bodyOf = async (id) => (await readPageContentRow(id))!.body.replace(/^---\nid: [^\n]+\n---\n/, '');
  w.homeless = async (name) => {
    const slug = (await S.transaction(() => rawStorage.createSpace(`${name} ${Date.now()}`, w.owner.id))).slug;
    await storage.setMembership(slug, w.owner.id, 'admin');
    w.created.push(slug);

    return slug;
  };

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    w.owner = await storage.createUser({ email: `owner-${stamp}@space-home.local`, name: 'Owner', isAdmin: false });
    w.stranger = await storage.createUser({ email: `stranger-${stamp}@space-home.local`, name: 'Stranger', isAdmin: false });
    await storage.grantCreator(w.owner.id);

    w.app = Fastify();
    w.app.decorateRequest('authUser', null);
    w.app.setErrorHandler((err, _request, reply) => {
      if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

      return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
    });
    await w.app.register(fastifyCookieModule.default);
    await w.app.register(async (scope) => {
      scope.addHook('onRequest', requireIdentity);
      registerRoutes(scope);
    });
    await w.app.ready();
  }, 120_000);

  afterAll(async () => {
    await w.app?.close();

    for (const slug of w.created) await deleteTestSpace(slug).catch(() => undefined);
    await teardownSchema();
  });

  return w;
}
