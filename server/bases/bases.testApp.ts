import { textPage } from '../content/fixture.js';
/**
 * Shared fixture of the Bases tests (bases*.test.ts): the Fastify app with the page,
 * properties and base routes, the `.base` starter text, and a seeded space with an
 * owner, an editor, a viewer and a user holding an edit grant on one restricted page.
 * None of these tests uses `vi.mock`, so the fixture can live here.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import type { User } from '../../shared/contracts.js';
import * as authStore from '../fixture.js';
import { deleteTestSpace, setUpTestSchema } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import * as pageAccess from '../fixture.js';
import { registerRoutes } from '../routes.js';
import { registerPropertiesRoutes } from '../propertiesRoutes.js';
import * as storage from '../fixture.js';
import { registerBaseRoutes } from './routes.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { requireIdentity } from '../auth/identity.js';

export async function buildApp(): Promise<FastifyInstance> {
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
    registerPropertiesRoutes(scope);
    registerBaseRoutes(scope);
  });
  await app.ready();

  return app;
}

export const PROJECTS_BASE = `# Projects of the team
filters:
  and:
    - file.inFolder("projects")
    - '!file.hasTag("archived")'
formulas:
  late: 'if(due < date("2026-10-16") && status != "done", "late", "")'
properties:
  status:
    displayName: Status
views:
  # grouped by status
  - type: table
    name: By status
    order: [file.name, status, owner, due, formula.late]
    groupBy:
      property: status
      direction: ASC
    summaries:
      owner: Unique
  - type: cards
    name: Gallery
    order: [file.name, owner]
`;

export interface BasesFixture {
  teardownSchema: () => Promise<void>;
  app: FastifyInstance;
  owner: User;
  editor: User;
  viewer: User;
  granted: User;
  slug: string;
  ids: Record<string, string>;
  auth: Record<string, Record<string, string>>;
}

/** The per-file schema, the app, the users and the space with its pages; `ids` maps a path to its page id. */
export async function setUpBasesFixture(): Promise<BasesFixture> {
  const teardownSchema = await setUpTestSchema();
  const app = await buildApp();
  const ids: Record<string, string> = {};
  const auth: Record<string, Record<string, string>> = {};
  const stamp = Date.now();
  const mk = (name: string) => authStore.createUser({ email: `bases-${name}-${stamp}@example.com`, name, isAdmin: false });
  const owner = await mk('owner');
  const editor = await mk('editor');
  const viewer = await mk('viewer');
  const granted = await mk('granted');
  const slug = (await storage.createSpace(`Bases ${stamp}`, owner.id)).slug;
  await authStore.setMembership(slug, owner.id, 'admin');
  await authStore.setMembership(slug, editor.id, 'editor');
  await authStore.setMembership(slug, viewer.id, 'viewer');
  await authStore.setMembership(slug, granted.id, 'editor');
  const put = (rel: string, text: string) => textPage(slug,rel,text);
  await put('projects/alpha.md', '---\nstatus: doing\nowner: ann\ndue: 2026-10-01\ntags: [work]\n---\n# Alpha\n\nSee [[beta]].\n');
  await put('projects/beta.md', '---\nstatus: todo\nowner: bob\ndue: 2026-11-01\n---\n# Beta\n');
  await put('projects/gamma.md', '---\nstatus: done\nowner: ann\n---\n# Gamma\n');
  await put('projects/old.md', '---\nstatus: done\ntags: [archived]\n---\n# Old\n');
  await put('projects/secret.md', '---\nstatus: todo\nowner: eve\n---\n# Secret\n');
  await put('projects/nostatus.md', '# No status\n');
  await put('notes/other.md', '---\nstatus: todo\n---\n# Other\n');
  await put('.agent/rules.md', '---\nstatus: todo\n---\n# Rules\n');
  await put('_templates/projects/tpl.md', '---\nstatus: todo\n---\n# Template\n');
  await put('ops/index.md', '---\ntitle: Operations hub\n---\n# Operations hub\n');
  await put('ops/runbooks/restart.md', '# Restart\n');
  await put('Projects.base', PROJECTS_BASE);
  await put('Broken.base', 'views:\n  - type: table\n   name: x\n');

  for (const rel of ['projects/alpha.md', 'projects/beta.md', 'projects/gamma.md', 'projects/secret.md', 'projects/nostatus.md', 'Projects.base', 'Broken.base']) {
    const found = await storage.getEntryIdByExactPath(slug, rel);

    if (!found) throw new Error(`no page ${rel}`);
    ids[rel] = found;
  }

  // secret: restricted to the owner, an EDIT grant for `granted`.
  await pageAccess.setAccess(owner, (await storage.getEntry(ids['projects/secret.md']))!, 'restricted', [{ userId: granted.id, role: 'editor' }]);

  for (const [name, user] of Object.entries({ owner, editor, viewer, granted })) {
    auth[name] = await sessionHeadersFor(user.id);
  }

  return { teardownSchema, app, owner, editor, viewer, granted, slug, ids, auth };
}

/** Closes the app, deletes the space and drops the schema. */
export async function tearDownBasesFixture(fixture: Pick<BasesFixture, 'app' | 'slug' | 'teardownSchema'>): Promise<void> {
  await fixture.app.close();
  await deleteTestSpace(fixture.slug);
  await fixture.teardownSchema();
}
