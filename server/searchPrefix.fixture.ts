/**
 * The world of the search tests that need a database: three spaces (A and B of the owner, C of someone else),
 * the pages the tests search, and the HTTP app. Call `useSearchWorld()` inside a `describe`: it sets the schema
 * up before the tests and drops it after them. The values on the returned object exist once `beforeAll` has run.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll } from 'vitest';
import type { User } from '../shared/contracts.js';
import { requireIdentity } from './auth/identity.js';
import { textPage } from './content/fixture.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { registerRoutes } from './routes.js';
import { searchPages } from './search.js';
import * as storage from './fixture.js';

export interface SearchWorld {
  owner: User;
  grantee: User;
  editor: User;
  instanceAdmin: User;
  spaceA: string;
  spaceB: string;
  spaceC: string;
  app: FastifyInstance;
  /** Paths of the hits for `q` in space A, as the owner. */
  paths: (q: string, extra?: { limit?: number }) => Promise<string[]>;
}

export function useSearchWorld(): SearchWorld {
  const w = {} as SearchWorld;
  let teardownSchema: () => Promise<void>;
  const ids: Record<string, string> = {};
  w.paths = async (q, extra = {}) => (await searchPages(q, { userId: w.owner.id, space: w.spaceA, limit: extra.limit })).map((hit) => hit.path);

  const put = async (slug: string, rel: string, text: string): Promise<void> => {
    ids[`${slug}:${rel}`] = await textPage(slug, rel, text);
  };

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    const user = (name: string, isAdmin = false) => storage.createUser({ email: `${name}-${stamp}@search-prefix.local`, name, isAdmin });
    const other = await user('Other');
    const owner = (w.owner = await user('Owner'));
    const grantee = (w.grantee = await user('Grantee'));
    const editor = (w.editor = await user('Editor'));
    w.instanceAdmin = await user('Instance admin', true);

    const spaceA = (w.spaceA = (await storage.createSpace(`Search Prefix A ${stamp}`, owner.id)).slug);
    const spaceB = (w.spaceB = (await storage.createSpace(`Search Prefix B ${stamp}`, owner.id)).slug);
    const spaceC = (w.spaceC = (await storage.createSpace(`Search Prefix C ${stamp}`, other.id)).slug);
    await storage.setMembership(spaceA, owner.id, 'admin');
    await storage.setMembership(spaceA, editor.id, 'editor');
    await storage.setMembership(spaceB, owner.id, 'admin');
    await storage.setMembership(spaceC, other.id, 'admin'); // the owner has no role in C

    await put(spaceA, 'karpenter.md', '# Karpenter\n\nNode provisioning for the autoscaler.\n');
    await put(spaceA, 'nodes.md', '# Pool notes\n\nWe run karpenter nodes in the pool.\n');
    await put(spaceA, 'only-karpenter.md', '# Autoscaling\n\nkarpenter handles the scale-up.\n');
    await put(spaceA, 'migration.md', '# Karpenter migration plan for the production cluster\n\nSteps follow.\n');
    await put(spaceA, 'typo.md', '# Karpentar\n\nA page with a typo in its title.\n');
    await put(spaceA, 'pool-karpenter.md', '# Karpenter pools\n\nThe node pool uses karpenter.\n');
    await put(spaceA, 'cafe.md', '# Café\n\nCoffee menu.\n');
    await put(spaceA, 'cyr.md', '# Карпентер\n\nВузли кластера.\n');
    await put(spaceA, 'host.md', '# Hosting\n\nSee example.com for details, version v1.2 and foo_bar.\n');
    await put(spaceA, 'wk.md', '# Well-known issues\n\nA list.\n');
    await put(spaceA, 'dashboard.md', '# Dashboard\n\nCharts.\n');
    await put(spaceA, 'kubernetes.md', '# Kubernetes\n\nCluster docs.\n');
    await put(spaceA, 'pools.md', '# Pools\n\nThe node pool is big.\n');
    await put(spaceA, 'emoji.md', '# 🚀 Launch plan\n\nCountdown.\n');
    await put(spaceA, '2026-10-meeting-notes.md', 'Agenda items without a heading.\n');
    await put(spaceA, 'ops/runbook.md', '---\nstatus: draft\nteam: x\n---\n# Karpenter runbook\n\nOn call. #ops\n');
    await put(spaceA, '.agent/rules.md', '# Karpenter agent rules\n\nInternal.\n');
    await put(spaceA, '_templates/karp.md', '# Karpenter template\n\nTemplate.\n');
    await put(spaceA, 'secret.md', '# Karpenter secret\n\nRestricted.\n');
    await storage.setAccess(owner, (await storage.getEntry(ids[`${spaceA}:secret.md`]))!, 'restricted', []);

    await put(spaceB, 'b-karp.md', '# Karpenter in B\n\nSecond space.\n');
    await put(spaceC, 'c-confidential.md', '# Karpenter confidential\n\nOnly C.\n');
    await put(spaceC, 'c-shared.md', '# Karpenter shared page\n\nShared with one person.\n');
    await storage.setAccess(other, (await storage.getEntry(ids[`${spaceC}:c-shared.md`]))!, 'restricted', [{ userId: grantee.id, role: 'viewer' }]);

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

    for (const slug of [w.spaceA, w.spaceB, w.spaceC]) if (slug) await deleteTestSpace(slug);
    await teardownSchema();
  });

  return w;
}
