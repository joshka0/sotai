/**
 * Start of a Markdown import: preflight and job admission. Real PG, the route
 * via fastify inject. A hook runs just before the request enters the
 * authorization queue to admit its job.
 * R02: a second start is refused before its input is buffered while another
 * import holds the preflight capacity. R03: admission checks the initiating
 * credential again. R05: a hidden destination answers like an absent one.
 * R07: a retry key that another process admitted meanwhile returns that job.
 */
import { randomUUID } from 'node:crypto';
import { PassThrough } from 'node:stream';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const hook = vi.hoisted(() => ({ beforeQueue: null as null | (() => Promise<void>) }));

vi.mock('../authorization/store.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../authorization/store.js')>();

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

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { HttpError } = await import('../errors.js');

const { query } = await import('../db/pool.js');

const { getJob, insertJob, newJob } = await import('../importJobs.js');

const { registerMarkdownImportRoutes } = await import('./routes.js');

const { createTestSession, endTestSession } = await import('../auth/testSessions.js');

const { requireIdentity } = await import('../auth/identity.js');

const BOUNDARY = '----sotai-import-admission';

const part = (head: string) => Buffer.from(`--${BOUNDARY}\r\n${head}\r\n\r\n`);

const manifestPart = (manifest: object) => Buffer.concat([part('Content-Disposition: form-data; name="manifest"'), Buffer.from(JSON.stringify(manifest)), Buffer.from('\r\n')]);

const filePart = (bytes: Buffer) => Buffer.concat([part('Content-Disposition: form-data; name="file0"; filename="a.md"\r\nContent-Type: text/markdown'), bytes, Buffer.from('\r\n')]);

const END = Buffer.from(`--${BOUNDARY}--\r\n`);

describe('Markdown import admission', () => {
  let teardown: () => Promise<void>;
  let app: FastifyInstance;
  let user: Awaited<ReturnType<typeof fixture.createUser>>;
  let space: string;

  const manifest = (overrides: object = {}) => ({ kind: 'folder', name: 'Notes', targetSpace: space, targetPath: '', retryKey: randomUUID(), files: [{ path: 'a.md', size: 7, field: 'file0' }], ...overrides });

  const start = (payload: Buffer | PassThrough, cookie: Record<string, string>) =>
    app.inject({ method: 'POST', url: '/api/import/markdown', payload, headers: { ...cookie, 'content-type': `multipart/form-data; boundary=${BOUNDARY}` } });

  const whole = (m: object) => Buffer.concat([manifestPart(m), filePart(Buffer.from('# A\n\nx\n')), END]);

  const settled = async (id: string) => {
    for (let i = 0; i < 200; i++) {
      const job = await getJob(id);

      if (job && job.status !== 'queued' && job.status !== 'running') return job;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    throw new Error('the job did not finish');
  };

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    user = await fixture.createUser({ email: `import-admission-${Date.now()}@test.local`, name: 'Importer', isAdmin: false });
    space = (await fixture.createSpace(`Import admission ${Date.now()}`, user.id)).slug;
    await fixture.setMembership(space, user.id, 'admin');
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

  it('refuses a second start before buffering while another start receives its input (R02)', async () => {
    const { headers } = await createTestSession(user.id);
    const slow = new PassThrough();
    slow.write(manifestPart(manifest()));
    slow.write(part('Content-Disposition: form-data; name="file0"; filename="a.md"\r\nContent-Type: text/markdown'));
    const first = start(slow, headers);
    await new Promise((resolve) => setTimeout(resolve, 300));

    const second = await start(whole(manifest()), headers);
    expect(second.statusCode).toBe(409);
    expect(second.json()).toMatchObject({ reasonCode: 'busy' });

    slow.end(Buffer.concat([Buffer.from('# A\n\nx\n\r\n'), END]));
    const admitted = await first;
    expect(admitted.statusCode).toBe(201);
    await settled(admitted.json().id);
  });

  it('refuses admission when the session ended during receipt (R03)', async () => {
    const session = await createTestSession(user.id);
    const m = manifest();
    hook.beforeQueue = () => endTestSession(session.token);
    expect((await start(whole(m), session.headers)).statusCode).toBe(401);
    expect(await query('SELECT 1 FROM import_jobs WHERE retry_key = $1', [m.retryKey])).toEqual([]);
  });

  it('answers a hidden destination like an absent one (R05)', async () => {
    const { headers } = await createTestSession(user.id);
    const owner = await fixture.createUser({ email: `import-owner-${Date.now()}@test.local`, name: 'Owner', isAdmin: false });
    await fixture.setMembership(space, owner.id, 'admin');
    await fixture.setMembership(space, user.id, 'editor');

    try {
      const secret = await fixture.createPage({ space, parentPath: '', title: 'Secret', kind: 'doc' });
      await fixture.setAccess(owner, (await fixture.getEntry(secret.id))!, 'restricted', []);
      const hidden = await start(whole(manifest({ targetPath: 'secret' })), headers);
      const absent = await start(whole(manifest({ targetPath: 'no-such-folder' })), headers);
      expect([hidden.statusCode, hidden.json()]).toEqual([absent.statusCode, absent.json()]);
      expect(absent.json()).toMatchObject({ reasonCode: 'invalid_destination' });
    } finally {
      await fixture.setMembership(space, user.id, 'admin');
    }
  });

  it('returns the job another process admitted with the same retry key (R07)', async () => {
    const { headers } = await createTestSession(user.id);
    const m = manifest();
    const other = newJob(randomUUID(), 'markdown', space);
    other.status = 'done';
    hook.beforeQueue = () => insertJob(other, user.id, { actor: 'person', key: m.retryKey });
    const res = await start(whole(m), headers);
    expect(res.statusCode).toBe(201);
    expect(res.json().id).toBe(other.id);
  });
});
