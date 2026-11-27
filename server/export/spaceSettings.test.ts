import { query } from '../db/pool.js';
import { readSetting } from '../content/fixture.js';
/**
 * R23 tail (headers and footers) — GET/PUT /api/spaces/:space/export-settings.
 * Since 14.10.2026 a thin wrapper over the `.sotai/` store (spaceAppearance.ts):
 * the templates land in `.sotai/pdf-header.html` / `.sotai/pdf-footer.html` and
 * `<slug>.sotai` is never rewritten by a save that has nothing to migrate.
 * Fastify harness per ./routes.test.ts (the admin gate and the 401/403 split
 * are HTTP facts); the file-preservation properties are checked against the
 * raw bytes on disk.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as authStore from '../fixture.js';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import * as storage from '../fixture.js';
import { registerExportRoutes } from './routes.js';
import { buildPrintDocument } from './print.js';
import { MAX_HEADER_FOOTER_BYTES } from './spaceSettings.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { requireIdentity } from '../auth/identity.js';

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerExportRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

describe('R23 tail — space export settings (real PG, fastify inject)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space: string;
  let sotaiFile: string;
  let adminHeaders: Record<string, string>;
  let editorHeaders: Record<string, string>;
  let rootEntry: storage.PageIndexEntry;

  function get(cookie?: Record<string, string>) {
    return app.inject({ method: 'GET', url: `/api/spaces/${space}/export-settings`, headers: cookie ? { ...cookie } : {} });
  }

  function put(body: unknown, cookie?: Record<string, string>) {
    return app.inject({ method: 'PUT', url: `/api/spaces/${space}/export-settings`, payload: body as Record<string, unknown>, headers: cookie ? { ...cookie } : {} });
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();

    const admin = await authStore.createUser({ email: `hf-admin-${Date.now()}@test.local`, name: 'HF Admin', isAdmin: false });
    const editor = await authStore.createUser({ email: `hf-editor-${Date.now()}@test.local`, name: 'HF Editor', isAdmin: false });

    const created = await storage.createSpace(`Header Footer ${Date.now()}`, admin.id);
    space = created.slug;
    await authStore.setMembership(space, admin.id, 'admin');
    await authStore.setMembership(space, editor.id, 'editor');

    adminHeaders = await sessionHeadersFor(admin.id);
    editorHeaders = await sessionHeadersFor(editor.id);

    const rootMeta = await storage.createPage({ space, parentPath: '', title: 'Front Page', kind: 'doc' });
    await storage.writeDocBody(rootMeta.id, '# Front Page\n\nBody.\n');
    rootEntry = await storage.requireEntry(rootMeta.id);

    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(space);
    await teardownSchema();
  });

  it('is gated: 401 without a session, 403 for an editor, 200 for the space admin — GET and PUT alike', async () => {
    expect((await get()).statusCode).toBe(401);
    expect((await get(editorHeaders)).statusCode).toBe(403);
    expect((await get(adminHeaders)).statusCode).toBe(200);

    expect((await put({ headerHtml: 'x' })).statusCode).toBe(401);
    expect((await put({ headerHtml: 'x' }, editorHeaders)).statusCode).toBe(403);
  });

  it('survives a round-trip: PUT stores the raw templates and GET returns them verbatim', async () => {
    const headerHtml = '<span>{{space}} — {{title}}</span>';
    const footerHtml = '<span>{{date}}</span><span>{{page}} / {{pages}}</span>';

    const saved = await put({ headerHtml, footerHtml }, adminHeaders);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual({ headerHtml, footerHtml });

    const read = await get(adminHeaders);
    expect(read.json()).toEqual({ headerHtml, footerHtml });
  });

  it('the saved templates actually reach the PDF path (print.ts reads the same file)', async () => {
    await put({ headerHtml: '<b>HDR {{space}}</b>', footerHtml: '<i>FTR {{page}}</i>' }, adminHeaders);
    const doc = await buildPrintDocument({ markdown: '# Front Page\n\nBody.\n', entry: rootEntry, baseUrl: 'https://sotai.test' });
    expect(doc.headerTemplate).toContain('HDR');
    expect(doc.footerTemplate).toContain('FTR');
    expect(doc.footerTemplate).toContain('pageNumber'); // {{page}} became chromium's own span
  });



  it('renaming the space keeps the export templates and every other key — only `name` changes', async () => {
    const headerHtml = '<span>Kept {{space}}</span>';
    const footerHtml = '<span>{{page}}</span>';
    await put({ headerHtml, footerHtml }, adminHeaders);
    const before = (await storage.getSpaceInfo(space))!;

    await storage.renameSpace(space, 'Renamed Header Footer');

    const after = await storage.getSpaceInfo(space);
    expect(after).toEqual({ ...before, name: 'Renamed Header Footer' });
    expect((await get(adminHeaders)).json()).toEqual({ headerHtml, footerHtml });
  });



  it('blanking both templates removes the export section entirely (and blank-only strings count as blank)', async () => {
    await put({ headerHtml: '<span>H</span>', footerHtml: '<span>F</span>' }, adminHeaders);
    await put({ headerHtml: '', footerHtml: '   ' }, adminHeaders);

    expect(await readSetting(space,'pdf-header.html')).toBeNull();
    expect(await readSetting(space,'pdf-footer.html')).toBeNull();
    expect((await get(adminHeaders)).json()).toEqual({});
  });

  it('rejects garbage and oversized bodies per the schema/cap, and a rejected PUT changes nothing on disk', async () => {
    await put({ footerHtml: '<span>keep</span>' }, adminHeaders);
    const before = await query('SELECT name,content FROM space_settings WHERE space_slug=$1 ORDER BY name',[space]);

    expect((await put({ headerHtml: 42 }, adminHeaders)).statusCode).toBe(400);
    expect((await put({ headerHtml: { nested: true } }, adminHeaders)).statusCode).toBe(400);
    const oversized = 'x'.repeat(MAX_HEADER_FOOTER_BYTES + 1);
    expect((await put({ headerHtml: oversized }, adminHeaders)).statusCode).toBe(400);

    expect(await query('SELECT name,content FROM space_settings WHERE space_slug=$1 ORDER BY name',[space])).toEqual(before);
    expect((await get(adminHeaders)).json()).toEqual({ footerHtml: '<span>keep</span>' });
  });



  it('owner follow-up: a header image pointing at a private/loopback address is rejected end-to-end (400), disk untouched', async () => {
    await put({ footerHtml: '<span>keep-me</span>' }, adminHeaders);
    const before = await query('SELECT name,content FROM space_settings WHERE space_slug=$1 ORDER BY name',[space]);

    const res = await put({ headerHtml: '<img src="http://127.0.0.1:1/logo.png">' }, adminHeaders);
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/failed to load header\/footer image/);
    expect(res.json().error).toMatch(/private\/loopback/);

    // The error is never swallowed AND the file is never half-written.
    expect(await query('SELECT name,content FROM space_settings WHERE space_slug=$1 ORDER BY name',[space])).toEqual(before);
    expect((await get(adminHeaders)).json()).toEqual({ footerHtml: '<span>keep-me</span>' });
  });

  it('an unknown space 404s (requireSpaceRole existence check first)', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/spaces/definitely-not-a-space/export-settings', headers: { ...adminHeaders } });
    expect(res.statusCode).toBe(404);
  });
});
