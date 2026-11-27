/**
 * Retries of a Markdown import start with the same actor and retry key. Real
 * PG, the route via fastify inject, the worker replaced by a promise the test
 * holds open.
 * F04: a same-key job admitted between the preflight retry lookup and the
 * busy check is returned, not refused as busy.
 * F05: a same-key start waiting on this process's input holder gets the job
 * as soon as the holder's admission commits, not when its worker ends.
 */
import { randomUUID } from 'node:crypto';
import { PassThrough } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const hook = vi.hoisted(() => ({ beforeBusyCheck: null as null | (() => Promise<void>), workers: [] as Array<() => void> }));

vi.mock('../db/pool.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/pool.js')>();

  return { ...actual, queryOne: async (...args: Parameters<typeof actual.queryOne>) => {
    if (hook.beforeBusyCheck && args[0].includes("job->>'status' IN ('queued', 'running')")) { const run = hook.beforeBusyCheck; hook.beforeBusyCheck = null; await run(); }

    return actual.queryOne(...args);
  } };
});

vi.mock('./job.js', () => ({ runMarkdownImport: () => new Promise<void>((resolve) => { hook.workers.push(resolve); }) }));

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const store = await import('../authorization/store.js');

const { HttpError } = await import('../errors.js');

const { insertJob, newJob, setJob } = await import('../importJobs.js');

const { registerMarkdownImportRoutes } = await import('./routes.js');

const { createTestSession } = await import('../auth/testSessions.js');

const { requireIdentity } = await import('../auth/identity.js');

const BOUNDARY = '----sotai-import-retry';

const part = (head: string) => Buffer.from(`--${BOUNDARY}\r\n${head}\r\n\r\n`);

const FILE_HEAD = 'Content-Disposition: form-data; name="file0"; filename="a.md"\r\nContent-Type: text/markdown';

const BODY = '# A\n\nx\n';

describe('Markdown import retries with one key', () => {
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let userId: string;
  let cookie: Record<string, string>;
  let space: string;

  const manifestPart = (retryKey: string) => Buffer.concat([part('Content-Disposition: form-data; name="manifest"'),
    Buffer.from(JSON.stringify({ kind: 'folder', name: 'Notes', targetSpace: space, targetPath: '', retryKey, files: [{ path: 'a.md', size: BODY.length, field: 'file0' }] })), Buffer.from('\r\n')]);

  const whole = (retryKey: string) => Buffer.concat([manifestPart(retryKey), part(FILE_HEAD), Buffer.from(`${BODY}\r\n--${BOUNDARY}--\r\n`)]);

  const start = (payload: Buffer | PassThrough) =>
    app.inject({ method: 'POST', url: '/api/import/markdown', payload, headers: { ...cookie, 'content-type': `multipart/form-data; boundary=${BOUNDARY}` } });

  const within = <A>(work: Promise<A>, ms: number) => Promise.race([work, new Promise<'late'>((resolve) => setTimeout(() => resolve('late'), ms))]);

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    userId = (await fixture.createUser({ email: `import-retry-${Date.now()}@test.local`, name: 'Importer', isAdmin: false })).id;
    cookie = (await createTestSession(userId)).headers;
    space = (await fixture.createSpace(`Import retry ${Date.now()}`, userId)).slug;
    await fixture.setMembership(space, userId, 'admin');
    app = Fastify();
    app.decorateRequest('authUser', null);
    app.setErrorHandler((err, _request, reply) => reply.status(err instanceof HttpError ? err.status : 500).send({ error: err instanceof Error ? err.message : 'error' }));
    await app.register(fastifyCookieModule.default);
    await app.register(fastifyMultipartModule.default);
    await app.register(async (scope) => { scope.addHook('onRequest', requireIdentity); registerMarkdownImportRoutes(scope); });
    await app.ready();
  }, 30_000);

  afterAll(async () => {
    for (const finish of hook.workers) finish();
    await deleteTestSpace(space).catch(() => {});
    await app?.close();
    await teardown();
  });

  it('returns a same-key job admitted between the retry lookup and the busy check (F04)', async () => {
    const retryKey = randomUUID();
    const other = newJob(randomUUID(), 'markdown', space);
    other.status = 'running';
    hook.beforeBusyCheck = async () => {
      // Another request admits the job through the queue, as admission does, from its own async context.
      const admitted = store.withoutTransactionClient(() => store.transaction(() => insertJob(other, userId, { actor: 'person', key: retryKey })));
      await within(admitted, 500);
    };

    try {
      const res = await start(whole(retryKey));
      expect([res.statusCode, res.json().id]).toEqual([201, other.id]);
    } finally {
      await setJob(other.id, { status: 'done' });
    }
  });

  it('refuses a start as busy at once while a page commit holds the authorization queue', async () => {
    const running = newJob(randomUUID(), 'markdown', space);
    running.status = 'running';
    await insertJob(running, userId, { actor: 'person', key: randomUUID() });
    let releaseQueue!: () => void;
    const held = store.transaction(() => new Promise<void>((resolve) => { releaseQueue = resolve; }));

    try {
      const answer = await within(start(whole(randomUUID())), 2000);
      expect(answer === 'late' ? 'late' : answer.statusCode).toBe(409);
    } finally {
      releaseQueue?.();
      await held;
      await setJob(running.id, { status: 'done' });
    }
  });

  it('gives a waiting same-key start the job once the holder is admitted (F05)', async () => {
    const retryKey = randomUUID();
    const slow = new PassThrough();
    slow.write(manifestPart(retryKey));
    slow.write(part(FILE_HEAD));
    const first = start(slow);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const second = start(whole(retryKey));
    await new Promise((resolve) => setTimeout(resolve, 300));

    slow.end(Buffer.from(`${BODY}\r\n--${BOUNDARY}--\r\n`));
    const admitted = await first;
    expect(admitted.statusCode).toBe(201);
    const answer = await within(second, 5000);
    expect(answer === 'late' ? 'late' : [answer.statusCode, answer.json().id]).toEqual([201, admitted.json().id]);
  }, 30_000);
});
