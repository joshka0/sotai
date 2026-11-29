/**
 * MT44: hashing and byte classification of an attachment run before its
 * publication enters the authorization queue. Only the bounded store write and
 * the metadata rows run under admission. Real PG, the REST upload route via
 * fastify inject, in both asset modes.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const admission = vi.hoisted(() => ({ depth: 0, inside: [] as string[] }));

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>();

  return {
    ...actual,
    createHash: (algorithm: string, ...rest: never[]) => {
      if (algorithm === 'sha256' && admission.depth > 0) admission.inside.push('sha256');

      return actual.createHash(algorithm, ...rest);
    },
  };
});

vi.mock('./safeServe.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./safeServe.js')>();

  return {
    ...actual,
    classifyForServing: (...args: Parameters<typeof actual.classifyForServing>) => {
      if (admission.depth > 0) admission.inside.push('classifyForServing');

      return actual.classifyForServing(...args);
    },
  };
});

vi.mock('./authorization/store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./authorization/store.js')>();

  return {
    ...actual,
    transaction: async <A>(work: () => Promise<A>): Promise<A> => actual.transaction(async () => {
      admission.depth++;

      try { return await work(); } finally { admission.depth--; }
    }),
  };
});

const { setUpTestSchema, deleteTestSpace } = await import('./db/testSchema.js');

const authStore = await import('./fixture.js');

const { HttpError } = await import('./errors.js');

const { setSpaceAssetMode } = await import('./content/assetFiles.js');

const { registerRoutes } = await import('./routes.js');

const { sessionHeadersFor } = await import('./auth/testSessions.js');

const { requireIdentity } = await import('./auth/identity.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

function multipart(filename: string, content: Buffer) {
  const boundary = '----sotai-admission-test';
  const head = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: application/octet-stream\r\n\r\n`);

  return { payload: Buffer.concat([head, content, Buffer.from(`\r\n--${boundary}--\r\n`)]), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

describe('attachment publication admission (MT44)', () => {
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let cookie: Record<string, string>;
  let adminId: string;
  const spaces: string[] = [];

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const admin = await authStore.createUser({ email: `mt44-${Date.now()}@test.local`, name: 'MT44 Admin', isAdmin: false });
    adminId = admin.id;
    cookie = await sessionHeadersFor(admin.id);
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

  beforeEach(() => { admission.inside.length = 0; });

  it.each(['store', 'repo'] as const)('hashes and classifies the bytes outside the queue in %s mode', async (mode) => {
    const space = (await authStore.createSpace(`MT44 ${mode} ${Date.now()}`, adminId)).slug;
    spaces.push(space);
    await authStore.setMembership(space, adminId, 'admin');

    if (mode === 'repo') await setSpaceAssetMode(space, 'repo');
    admission.inside.length = 0;

    const { payload, headers } = multipart('dot.png', PNG);
    const res = await app.inject({ method: 'POST', url: `/api/spaces/${space}/assets`, payload, headers: { ...headers, ...cookie } });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ contentType: 'image/png', insertion: 'image', size: PNG.length });
    expect(admission.inside).toEqual([]);
  });
});
