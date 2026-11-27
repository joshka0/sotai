import { textPage } from '../content/fixture.js';
import { registerAuthorizationRoutes } from '../authorization/routes.js';
/**
 * Shared harness of the trash access tests (restoreAccess*.test.ts): the Fastify app
 * with the file, page, trash and page-change routes, the people of the fixture, and
 * the helpers that delete, restore and probe a page. Each test file keeps its own
 * `vi.mock('./backfill.js')`: a mock registered in this module would not apply.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { expect } from 'vitest';
import type { SpaceRole, User } from '../../shared/contracts.js';
import * as authStore from '../fixture.js';
import { query } from '../db/pool.js';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import { registerFileRoutes } from '../fileAccess.js';
import { registerPageChangeRoutes } from '../pageChangesRoutes.js';
import { registerRoutes } from '../routes.js';
import * as storage from '../fixture.js';
import { registerTrashRoutes } from './routes.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { requireIdentity } from '../auth/identity.js';

export type Auth = Record<string, string>;

export interface TrashListed {
  id: string;
  pageId: string;
  title: string;
  origPath: string;
  kind: string;
  restricted?: boolean;
}

export interface Probe {
  page: number;
  file: number;
  inTree: boolean;
  inSearch: boolean;
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(registerFileRoutes); // exactly as server/index.ts registers it
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerRoutes(protectedScope);
    registerTrashRoutes(protectedScope);
    registerPageChangeRoutes(protectedScope);
  });
  await registerAuthorizationRoutes(app);
  await app.ready();

  return app;
}

/** The per-file schema, the people of the fixture, the space and the app, with the helpers bound to them. */
export async function setUpTrashAccessHarness() {
  const teardownSchema = await setUpTestSchema();
  const stamp = Date.now();
  let counter = 0;
  const extraSpaces: string[] = [];

  const cookieFor = async (user: User): Promise<Auth> => (await sessionHeadersFor(user.id));
  const mkUser = (name: string, isAdmin = false) => authStore.createUser({ email: `trash-acl-${name}-${stamp}@example.com`, name, isAdmin });

  /** A unique word per page, so search and body checks cannot confuse two pages. */
  const word = (label: string) => `zq${label}${stamp.toString(36)}${counter++}`;

  const owner = await mkUser('Owner');
  const otherAdmin = await mkUser('OtherAdmin');
  const editor = await mkUser('Editor');
  const viewer = await mkUser('Viewer');
  const grantee = await mkUser('Grantee');
  const instAdmin = await mkUser('InstAdmin', true);
  const space = (await storage.createSpace(`Trash ACL ${stamp}`, owner.id)).slug;

  async function doc(parentPath: string, title: string, body: string, inSpace = space): Promise<storage.PageIndexEntry> {
    const meta = await storage.createPage({ space: inSpace, parentPath, title, kind: 'doc' });
    await storage.writeDocBody(meta.id, `# ${title}\n\n${body}\n`);

    return storage.requireEntry(meta.id);
  }

  async function putFile(relPath: string, content: string, inSpace = space): Promise<void> {
    await textPage(inSpace,relPath,content);
  }

  async function joinSpace(user: User, role: SpaceRole, inSpace = space): Promise<void> {
    await authStore.setMembership(inSpace, user.id, role);
  }

  await joinSpace(owner, 'admin');
  await joinSpace(otherAdmin, 'admin');
  await joinSpace(editor, 'editor');
  await joinSpace(viewer, 'viewer');
  await joinSpace(grantee, 'editor');
  const ownerAuth = await cookieFor(owner);
  const otherAdminAuth = await cookieFor(otherAdmin);
  const editorAuth = await cookieFor(editor);
  const viewerAuth = await cookieFor(viewer);
  const granteeAuth = await cookieFor(grantee);
  const instAdminAuth = await cookieFor(instAdmin);
  const app = await buildApp();

  function inject(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, headers: Auth, payload?: Record<string, unknown>) {
    return app.inject({ method, url, headers, payload });
  }

  /** Restricts a page through the real route; `visibility: 'restricted'` with no grants is "only me". */
  async function restrict(pageId: string, as: Auth, grants: Array<{ userId: string; role: 'viewer' | 'editor' }> = []) {
    const res = await inject('PUT', `/api/nodes/${pageId}/restriction`, as);
    expect(res.statusCode).toBe(200);

    for (const grant of grants) expect((await inject('PUT', `/api/nodes/${pageId}/grants/user/${grant.userId}`, as, {role:grant.role})).statusCode).toBe(200);
  }

  /** Deletes through the real route and returns the trash item it created. */
  async function trash(pageId: string, as: Auth = ownerAuth): Promise<string> {
    const res = await inject('DELETE', `/api/pages/${pageId}`, as);
    expect(res.statusCode).toBe(200);
    const rows = await query<{ id: string }>('SELECT id FROM trash_items WHERE page_id = $1 ORDER BY deleted_at DESC', [pageId]);
    expect(rows.length).toBeGreaterThan(0);

    return rows[0].id;
  }

  const restore = (itemId: string, as: Auth) => inject('POST', `/api/trash/${itemId}/restore`, as);

  async function listTrash(as: Auth, inSpace = space) {
    const res = await inject('GET', `/api/trash?space=${inSpace}&limit=500`, as);

    return { status: res.statusCode, items: ((res.json() as { items?: TrashListed[] }).items ?? []) as TrashListed[], body: res.body };
  }

  /** What `who` gets for one page: the page API, the raw file, the tree and search. */
  async function probe(pageId: string, searchWord: string | undefined, who: Auth, inSpace = space): Promise<Probe> {
    const entry = await storage.getEntry(pageId);
    const page = await inject('GET', `/api/pages/${pageId}`, who);
    const file = entry ? await inject('GET', `/files/${inSpace}/${encodeURI(entry.relPath)}`, who) : undefined;
    const tree = await inject('GET', `/api/spaces/${inSpace}/tree`, who);
    const search = searchWord ? await inject('GET', `/api/search?q=${searchWord}&space=${inSpace}`, who) : undefined;

    return {
      page: page.statusCode,
      file: file?.statusCode ?? 0,
      inTree: tree.body.includes(pageId),
      inSearch: search ? search.body.includes(pageId) : false,
    };
  }


  return {
    teardownSchema, app, stamp, extraSpaces, owner, otherAdmin, editor, viewer, grantee, instAdmin, space,
    ownerAuth, otherAdminAuth, editorAuth, viewerAuth, granteeAuth, instAdminAuth,
    cookieFor, mkUser, word, doc, putFile, joinSpace, inject, restrict, trash, restore, listTrash, probe,
  };
}

export type TrashAccessHarness = Awaited<ReturnType<typeof setUpTrashAccessHarness>>;

/** Closes the app, flushes pending syncs, deletes the spaces and drops the schema. */
export async function tearDownTrashAccessHarness(harness: Pick<TrashAccessHarness, 'app' | 'space' | 'extraSpaces' | 'teardownSchema'>): Promise<void> {
  await harness.app?.close();
  await deleteTestSpace(harness.space).catch(() => {});

  for (const extra of harness.extraSpaces) await deleteTestSpace(extra).catch(() => {});
  await harness.teardownSchema();
}
