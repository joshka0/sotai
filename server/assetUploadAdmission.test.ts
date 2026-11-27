/**
 * Final admission of a REST attachment upload. Real PG, the upload route via
 * fastify inject. A hook runs just before the upload enters the authorization
 * queue, the moment after the body was received.
 * R03: the initiating credential is checked again there (an ended session, an
 * expired token). R08: the asset mode is read inside that ordering.
 * R11: a tree-mode URL encodes its path components.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const hook = vi.hoisted(() => ({ beforeQueue: null as null | (() => Promise<void>) }));

vi.mock('./authorization/store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./authorization/store.js')>();

  return {
    ...actual,
    transaction: async <A>(work: () => Promise<A>): Promise<A> => {
      const before = hook.beforeQueue;
      hook.beforeQueue = null;

      if (before) await before();

      return actual.transaction(work);
    },
  };
});

const { setUpTestSchema, deleteTestSpace } = await import('./db/testSchema.js');

const fixture = await import('./fixture.js');

const { HttpError } = await import('./errors.js');

const { query } = await import('./db/pool.js');

const { setSpaceAssetMode } = await import('./content/assetFiles.js');

const { registerRoutes } = await import('./routes.js');

const { createTestSession, endTestSession } = await import('./auth/testSessions.js');

const { createPersonalToken } = await import('./auth/tokens.js');

const { requireIdentity } = await import('./auth/identity.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function multipart(filename: string, content: Buffer) {
  const boundary = '----sotai-upload-admission';
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`);

  return { payload: Buffer.concat([head, content, Buffer.from(`\r\n--${boundary}--\r\n`)]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

describe('final admission of a REST attachment upload', () => {
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let userId: string;
  const spaces: string[] = [];

  const newSpace = async (label: string) => {
    const space = (await fixture.createSpace(`Upload ${label} ${Date.now()}`, userId)).slug;
    spaces.push(space);
    await fixture.setMembership(space, userId, 'admin');

    return space;
  };

  const upload = (space: string, headers: Record<string, string>, filename = 'dot.png', bytes = PNG) => {
    const body = multipart(filename, bytes);

    return app.inject({ method: 'POST', url: `/api/spaces/${space}/assets`, payload: body.payload, headers: { ...body.headers, ...headers } });
  };

  const published = async (bytes: Buffer) => (await query('SELECT 1 FROM assets WHERE size = $1 AND created_by = $2', [bytes.length, userId])).length;

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    userId = (await fixture.createUser({ email: `upload-admission-${Date.now()}@test.local`, name: 'Uploader', isAdmin: false })).id;
    app = Fastify();
    app.decorateRequest('authUser', null);
    app.setErrorHandler((err, _request, reply) => reply.status(err instanceof HttpError ? err.status : 500).send({ error: err instanceof Error ? err.message : 'error' }));
    await app.register(fastifyCookieModule.default);
    await app.register(fastifyMultipartModule.default, { limits: { fileSize: 50 * 1024 * 1024 } });
    await app.register(async (scope) => { scope.addHook('onRequest', requireIdentity); registerRoutes(scope); });
    await app.ready();
  }, 30_000);

  afterAll(async () => {
    await Promise.all(spaces.map((s) => deleteTestSpace(s).catch(() => {})));
    await app?.close();
    await teardown();
  });

  it('refuses publication when the session ended or the token expired during receipt (R03)', async () => {
    const space = await newSpace('credential');
    const session = await createTestSession(userId);
    hook.beforeQueue = () => endTestSession(session.token);
    const bySession = Buffer.concat([PNG, Buffer.from('session')]);
    expect((await upload(space, session.headers, 'a.png', bySession)).statusCode).toBe(401);
    expect(await published(bySession)).toBe(0);

    const token = await createPersonalToken(userId, 'upload test', ['read', 'write']);
    hook.beforeQueue = async () => { await query("UPDATE api_keys SET expires_at = now() - interval '1 second' WHERE id = $1", [token.id]); };

    const byToken = Buffer.concat([PNG, Buffer.from('token!')]);
    expect((await upload(space, { authorization: `Bearer ${token.token}` }, 'b.png', byToken)).statusCode).toBe(401);
    expect(await published(byToken)).toBe(0);
  });

  it('publishes in the mode that is current when it enters the queue (R08)', async () => {
    const space = await newSpace('mode');
    const { headers } = await createTestSession(userId);
    hook.beforeQueue = () => setSpaceAssetMode(space, 'repo');
    const res = await upload(space, headers, 'late.png', Buffer.concat([PNG, Buffer.from('mode')]));
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ path: 'assets/late.png' });
  });

  it('encodes the path components of a tree-mode URL (R11)', async () => {
    const space = await newSpace('url');
    await setSpaceAssetMode(space, 'repo');
    const { headers } = await createTestSession(userId);
    const res = await upload(space, headers, 'diagram#1 (a).png', Buffer.concat([PNG, Buffer.from('url')]));
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ path: 'assets/diagram#1-(a).png', url: `/files/${space}/assets/diagram%231-(a).png` });
  });
});
