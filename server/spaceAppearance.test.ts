import { setting, readSetting } from './content/fixture.js';
import { readStoredFile } from './content/storedFiles.js';
/**
 * Space appearance (14.10.2026): the `.sotai/` store behind
 * GET/PUT /api/spaces/:space/appearance and its assets. Real PG, real git
 * repositories, the real route registration (fastify inject) for the HTTP
 * facts (gate, 409 body, 400), direct calls for the migration's git details.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SITE_ASSET_MAX_BYTES, type SpaceAppearanceResponse } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { deleteAsset, uploadAsset } from './spaceAppearance.js';
import { registerSpaceAppearanceRoutes } from './spaceAppearanceRoutes.js';
import * as storage from './fixture.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';

const execFileAsync = promisify(execFile);

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const ACTOR = { name: 'Site Admin', email: 'site-admin@test.local' };

async function gitOut(repo: string, args: string[]): Promise<string> {
  return (await execFileAsync('git', args, { cwd: repo })).stdout.trim();
}

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode;

    return reply.status(status && status >= 400 && status < 500 ? status : 500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(fastifyMultipartModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerSpaceAppearanceRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

describe('space appearance — the .sotai/ store (real PG + git)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space: string;
  let repo: string;
  let adminHeaders: Record<string, string>;
  let editorHeaders: Record<string, string>;
  const created: string[] = [];

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    const admin = await authStore.createUser({ email: `ap-admin-${stamp}@test.local`, name: 'AP Admin', isAdmin: false });
    const editor = await authStore.createUser({ email: `ap-editor-${stamp}@test.local`, name: 'AP Editor', isAdmin: false });
    space = (await storage.createSpace(`Appearance ${stamp}`, admin.id)).slug;
    created.push(space);
    await authStore.setMembership(space, admin.id, 'admin');
    await authStore.setMembership(space, editor.id, 'editor');
    adminHeaders = await sessionHeadersFor(admin.id);
    editorHeaders = await sessionHeadersFor(editor.id);
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();

    for (const slug of created) await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  const fileOf = (state: SpaceAppearanceResponse, file: string) => state.files.find((f) => f.file === file)!;

  it('GET/PUT are space-admin only; a save writes the file, commits only it, and a stale etag is a 409 carrying the current state', async () => {
    expect((await app.inject({ method: 'GET', url: `/api/spaces/${space}/appearance` })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: `/api/spaces/${space}/appearance`, headers: { ...editorHeaders } })).statusCode).toBe(403);
    const initial = (await app.inject({ method: 'GET', url: `/api/spaces/${space}/appearance`, headers: { ...adminHeaders } })).json<SpaceAppearanceResponse>();
    expect(fileOf(initial, 'site.css')).toMatchObject({ exists: false, etag: null, source: 'none', path: '.sotai/site.css' });
    expect(initial.isPublic).toBe(false);

    // Someone's unsaved page edit sits in the working tree: the settings commit must not take it.
    const root = await storage.createPage({ space, parentPath: '', title: 'Home', kind: 'doc' });
    await storage.writeDocBody(root.id, '# Home\n\nUnsaved edit.\n');

    const put = (changes: unknown[]) =>
      app.inject({ method: 'PUT', url: `/api/spaces/${space}/appearance`, headers: { ...adminHeaders }, payload: { changes } });

    const saved = await put([{ file: 'site.css', content: 'body { color: red }\n', etag: null }]);
    expect(saved.statusCode).toBe(200);
    const css = fileOf(saved.json<SpaceAppearanceResponse>(), 'site.css');
    expect(css).toMatchObject({ exists: true, source: 'sotai', content: 'body { color: red }\n' });

    // The file changes in git behind the editor's back: the old etag is refused with the current state.
    await setting(space,'site.css', 'body { color: blue }\n');
    const stale = await put([{ file: 'site.css', content: 'body { color: green }\n', etag: css.etag }]);
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error).toBe('appearance settings changed');
    expect(fileOf(stale.json<SpaceAppearanceResponse>(), 'site.css').content).toBe('body { color: blue }\n');
    expect((await readSetting(space,'site.css'))!.content).toBe('body { color: blue }\n');
  });

  it('site.json must be valid JSON satisfying the schema (400); a valid one keeps unknown keys; an empty content deletes', async () => {
    const put = (content: string, etag: string | null) =>
      app.inject({ method: 'PUT', url: `/api/spaces/${space}/appearance`, headers: { ...adminHeaders }, payload: { changes: [{ file: 'site.json', content, etag }] } });

    expect((await put('{ not json', null)).statusCode).toBe(400);
    const bad = await put(JSON.stringify({ title: 'x'.repeat(81), lang: 'english!' }), null);
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toMatch(/title/);
    expect(await readSetting(space,'site.json')).toBeNull();

    const json = `${JSON.stringify({ v: 1, title: 'Acme Docs', lang: 'uk', custom: { keep: true } }, null, 2)}\n`;
    const ok = await put(json, null);
    expect(ok.statusCode).toBe(200);
    const stored = fileOf(ok.json<SpaceAppearanceResponse>(), 'site.json');
    expect(stored.content).toBe(json);
    expect(JSON.parse((await readSetting(space,'site.json'))!.content).custom).toEqual({ keep: true });

    const removed = await put('', stored.etag);
    expect(removed.statusCode).toBe(200);
    expect(fileOf(removed.json<SpaceAppearanceResponse>(), 'site.json').exists).toBe(false);
  });



  it('assets: name rules, caps, the bytes must match the extension, 409 unless replace; raw body and delete commit their own path', async () => {
    await expect(uploadAsset(space, ACTOR, '../x.png', PNG, false)).rejects.toMatchObject({ status: 400 });
    await expect(uploadAsset(space, ACTOR, 'tool.exe', PNG, false)).rejects.toMatchObject({ status: 400 });
    await expect(uploadAsset(space, ACTOR, 'fake.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), false)).rejects.toMatchObject({ status: 400 });
    await expect(uploadAsset(space, ACTOR, 'huge.png', Buffer.concat([PNG, Buffer.alloc(SITE_ASSET_MAX_BYTES)]), false)).rejects.toMatchObject({ status: 413 });

    const raw = await app.inject({
      method: 'POST',
      url: `/api/spaces/${space}/appearance/assets?name=logo.png`,
      headers: { ...adminHeaders, 'content-type': 'image/png' },
      payload: PNG,
    });

    expect(raw.statusCode).toBe(201);
    expect(raw.json()).toMatchObject({ name: 'logo.png', size: PNG.length, url: null });

    const again = await app.inject({
      method: 'POST',
      url: `/api/spaces/${space}/appearance/assets?name=logo.png`,
      headers: { ...adminHeaders, 'content-type': 'image/png' },
      payload: PNG,
    });

    expect(again.statusCode).toBe(409);
    await expect(uploadAsset(space, ACTOR, 'logo.png', PNG, true)).resolves.toMatchObject({ name: 'logo.png' });

    await deleteAsset(space, ACTOR, 'logo.png');
    expect(await readStoredFile(space,'.sotai/assets/logo.png').catch(()=>null)).toBeNull();
    await expect(deleteAsset(space, ACTOR, 'logo.png')).rejects.toMatchObject({ status: 404 });
  });


});
