import { textPage } from './content/fixture.js';
/**
 * `status` in a light-footprint space (16.10.2026, owner's decision): in an
 * Obsidian vault / a repository with files of its own, `status` is an ordinary
 * property — any value, editable from the panel and a base cell, typed by
 * `.obsidian/types.json` like other keys, never "foreign". Sotai's own page
 * status keeps reading the key: exactly draft / published / archived keep their
 * meaning, anything else is `published`. A native space keeps `status` as
 * Sotai's key (draft | published | archived, anything else foreign and
 * refused). Search: `status:draft|published|archived` is Sotai's page status,
 * any other value (`status:todo`) the front matter `status` — the same rule in
 * every space; the public site never matches front matter. Public visibility
 * does not depend on `status` at all, in either kind of space.
 *
 * Real PG + real git (a local bare repo as the vault's remote).
 */
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import { promisify } from 'node:util';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PagePropertiesResponse, User } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import { query, queryOne } from './db/pool.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { registerPropertiesRoutes } from './propertiesRoutes.js';
import { publicReadablePageIds } from './publicSites.js';
import { searchPages, searchPublicSpace } from './search.js';
import * as storage from './fixture.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';

const execFileAsync = promisify(execFile);

const RUN = `vault-status-${Date.now().toString(36)}`;

const tmpDirs: string[] = [];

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
    registerPropertiesRoutes(scope);
  });
  await app.ready();

  return app;
}

describe('status properties and visibility (real PG)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let owner: User;
  let cookie: Record<string, string>;
  let vault: string;
  let native: string;
  const ids = new Map<string, string>();

  const idOf = async (space: string, rel: string): Promise<string> => {
    const row = await queryOne<{ id: string }>('SELECT id FROM pages_index WHERE space_slug = $1 AND path = $2', [space, rel]);
    expect(row, `${space}/${rel}`).toBeDefined();

    return row!.id;
  };

  const get = async (id: string) => {
    const res = await app.inject({ method: 'GET', url: `/api/pages/${id}/properties`, headers: { ...cookie } });

    return res.json() as PagePropertiesResponse;
  };

  const put = async (id: string, properties: Record<string, unknown>, etag?: string | null) => {
    const res = await app.inject({ method: 'PUT', url: `/api/pages/${id}/properties`, headers: { ...cookie }, payload: { properties, ...(etag !== undefined ? { etag } : {}) } });

    return { status: res.statusCode, body: res.json() as PagePropertiesResponse & { error?: string } };
  };

  const pageStatus = async (id: string) => (await queryOne<{ status: string | null }>('SELECT status FROM pages_index WHERE id = $1', [id]))?.status ?? null;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await buildApp();
    owner = await authStore.createUser({ email: `${RUN}@t.local`, name: 'Vault Owner', isAdmin: false });
    cookie = await sessionHeadersFor(owner.id);

    vault = (await storage.createSpace(`Property status ${RUN}`,owner.id)).slug;
    await authStore.setMembership(vault,owner.id,'admin');
    await textPage(vault,'tasks/todo.md','---\nstatus: doing\n---\n# Write the brief\n');
    await textPage(vault,'tasks/draft.md','---\nstatus: doing\n---\n# Half an idea\n');
    await textPage(vault,'tasks/plain.md','# No status at all\n');

    for (const rel of ['tasks/todo.md','tasks/draft.md','tasks/plain.md']) ids.set(`vault:${rel}`,await idOf(vault,rel));

    native = (await storage.createSpace(`Native ${RUN}`, owner.id)).slug;
    await authStore.setMembership(native, owner.id, 'admin');
    await textPage(native,'todo.md','---\nstatus: todo\n---\n# Native todo\n');
    await textPage(native,'drafted.md','---\nstatus: draft\n---\n# Native draft\n');
    ids.set('native:todo.md', await idOf(native, 'todo.md'));
    ids.set('native:drafted.md', await idOf(native, 'drafted.md'));
  });

  afterAll(async () => {
    await app.close();

    for (const slug of [vault, native]) if (slug) await deleteTestSpace(slug);

    for (const dir of tmpDirs) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    await teardownSchema();
  });







  it('native: status stays Sotai\'s key — a vault value is foreign, kept by omission and refused as a new value', async () => {
    const id = ids.get('native:todo.md')!;
    const got = await get(id);
    expect(got.foreign).toEqual(['status']);
    expect(got.sotaiKeys).toEqual(['id', 'order', 'status', 'icon', 'cover']);
    const refused = await put(id, { ...got.properties, status: 'doing' }, got.etag);
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/status must be draft, published or archived/);
    const { status: _status, ...rest } = got.properties;
    expect((await put(id, { ...rest, note: 'x' }, got.etag)).status).toBe(200);
    expect((await get(id)).properties.status).toBe('todo');
  });

  it('search: status:todo is the front matter value in both kinds of space; status:draft and status:published are Sotai\'s page status', async () => {
    const titles = async (q: string, space: string) => (await searchPages(q, { userId: owner.id, space })).map((h) => h.path).sort();
    await textPage(vault,'tasks/todo2.md','---\nstatus: Todo\n---\n# Another todo\n');

    expect(await titles('status:todo', vault)).toEqual(['tasks/todo2.md']);
    expect(await titles('status:doing', vault)).toEqual(['tasks/draft.md', 'tasks/todo.md']);
    expect(await titles('status:doing,todo', vault)).toEqual(['tasks/draft.md', 'tasks/todo.md', 'tasks/todo2.md']);
    // Sotai's page status: a vault value counts as published.
    expect(await titles('status:published in:tasks/', vault)).toEqual(expect.arrayContaining(['tasks/todo.md', 'tasks/todo2.md']));
    expect(await titles('status:draft', vault)).toEqual([]);

    expect(await titles('status:todo', native)).toEqual(['todo.md']);
    expect(await titles('status:draft', native)).toEqual(['drafted.md']);
  });

  it('public site: visibility does not depend on status; front matter status values are never matched for anonymous readers', async () => {
    await authStore.setSpaceVisibility(vault, 'public');

    try {
      const readable = await publicReadablePageIds(vault);

      for (const rel of ['tasks/todo.md', 'tasks/draft.md', 'tasks/plain.md']) expect(readable.has(ids.get(`vault:${rel}`)!), rel).toBe(true);
      expect(await searchPublicSpace('status:doing', vault)).toEqual([]);
      expect((await searchPublicSpace('status:published brief', vault)).map((h) => h.path)).toEqual(['tasks/todo.md']);
    } finally {
      await authStore.setSpaceVisibility(vault, 'private');
    }

    const rows = await query<{ path: string }>('SELECT path FROM pages_index WHERE space_slug = $1 AND status IS NOT NULL', [vault]);
    expect(rows.map((r) => r.path).sort()).toEqual([]);
  });
});
