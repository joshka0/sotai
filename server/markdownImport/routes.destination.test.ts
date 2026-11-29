/**
 * R12, operator decision 2026-10-28: a Markdown import goes to the space root
 * or to an existing folder in which the caller may create pages. Preflight
 * refuses a page, a hidden folder and an absent folder with one error, before
 * any input part is read. The dialog lists the allowed folders. Real PG.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const store = await import('../authorization/store.js');

const resources = await import('../authorization/resources.js');

const { actorFor } = await import('../authorization/identity.js');

const { HttpError } = await import('../errors.js');

const { query } = await import('../db/pool.js');

const { getStoredJob } = await import('../importJobs.js');

const { registerMarkdownImportRoutes } = await import('./routes.js');

const { createTestSession } = await import('../auth/testSessions.js');

const { requireIdentity } = await import('../auth/identity.js');

const BOUNDARY = '----sotai-import-destination';

const part = (head: string) => Buffer.from(`--${BOUNDARY}\r\n${head}\r\n\r\n`);

describe('Markdown import destinations (R12)', () => {
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let cookie: Record<string, string>;
  let space: string;
  let folder: { id: string; path: string };

  /** Without `filePart`, the file part stops after its header: only a refusal before reading input answers it. */
  const start = (targetPath: string, filePart = false) => {
    const manifest = { kind: 'folder', name: 'Notes', targetSpace: space, targetPath, retryKey: randomUUID(), files: [{ path: 'a.md', size: 4, field: 'file0' }] };
    const head = Buffer.concat([part('Content-Disposition: form-data; name="manifest"'), Buffer.from(JSON.stringify(manifest)), Buffer.from('\r\n')]);
    const file = Buffer.concat([part('Content-Disposition: form-data; name="file0"; filename="a.md"'), Buffer.from('# A\n\r\n'), Buffer.from(`--${BOUNDARY}--\r\n`)]);

    return app.inject({ method: 'POST', url: '/api/import/markdown', payload: filePart ? Buffer.concat([head, file]) : Buffer.concat([head, part('Content-Disposition: form-data; name="file0"; filename="a.md"')]), headers: { ...cookie, 'content-type': `multipart/form-data; boundary=${BOUNDARY}` } })
      .then((res) => ({ res, retryKey: manifest.retryKey }));
  };

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const user = await fixture.createUser({ email: `import-destination-${Date.now()}@test.local`, name: 'Importer', isAdmin: false });
    cookie = (await createTestSession(user.id)).headers;
    space = (await fixture.createSpace(`Import destination ${Date.now()}`, user.id)).slug;
    await fixture.setMembership(space, user.id, 'admin');
    await fixture.createPage({ space, parentPath: '', title: 'Plan', kind: 'doc' });
    const created = await resources.createFolder(await actorFor(user), space, 'Docs');
    folder = { id: created.id, path: (await store.node(created.id))!.path };
    app = Fastify();
    app.decorateRequest('authUser', null);
    app.setErrorHandler((err, _request, reply) => reply.status(err instanceof HttpError ? err.status : 500).send({ error: err instanceof Error ? err.message : 'error' }));
    await app.register(fastifyCookieModule.default);
    await app.register(fastifyMultipartModule.default);
    await app.register(async (scope) => { scope.addHook('onRequest', requireIdentity); registerMarkdownImportRoutes(scope); });
    await app.ready();
  }, 30_000);

  afterAll(async () => {
    await deleteTestSpace(space).catch(() => {});
    await app?.close();
    await teardown();
  });

  it('refuses a page and an absent folder with one error before reading the input', async () => {
    const page = await start('plan');
    const absent = await start('no-such-folder');
    expect(page.res.statusCode).toBe(400);
    expect(page.res.json()).toEqual(absent.res.json());
    expect(page.res.json()).toMatchObject({ reasonCode: 'invalid_destination' });
    expect(await query('SELECT 1 FROM import_jobs WHERE retry_key = ANY($1)', [[page.retryKey, absent.retryKey]])).toEqual([]);
  });

  it('lists the space root and the folders, not pages, and imports into a listed folder', async () => {
    const listed = await app.inject({ method: 'GET', url: `/api/import/markdown/destinations?space=${space}`, headers: cookie });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().destinations.map((d: { path: string }) => d.path)).toEqual(['', folder.path]);

    const { res } = await start(folder.path, true);
    expect(res.statusCode).toBe(201);

    for (let i = 0; i < 200 && ['queued', 'running'].includes((await getStoredJob(res.json().id))!.status); i++) await new Promise((r) => setTimeout(r, 50));
    expect((await getStoredJob(res.json().id))!.status).toBe('done');
    const root = (await store.current()).nodes.find((n) => n.space === space && n.type === 'folder' && n.name === 'Notes');
    expect(root?.parent).toBe(folder.id);
  });
});
