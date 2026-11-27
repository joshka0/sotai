/**
 * Shared set-up of the import authority tests: a Fastify app with the
 * Confluence import routes behind the identity guard and the write-credential context, as
 * `server/index.ts` installs them, on an isolated PostgreSQL schema. A job
 * started through `app.inject` therefore runs its worker inside the
 * credential context of its request, as in production.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import type { ImportJob, SpaceRole, User } from '../../shared/contracts.js';
import { requireIdentity } from '../auth/identity.js';
import { createTestSession } from '../auth/testSessions.js';
import { registerWriteCredentialContext } from '../auth/writeCredential.js';
import { registerImportRoutes } from '../confluenceImportRoutes.js';
import { deleteTestSpace, setUpTestSchema } from '../db/testSchema.js';
import { query } from '../db/pool.js';
import { HttpError } from '../errors.js';
import * as fixture from '../fixture.js';
import { getJob } from '../importJobs.js';

export interface ImportApp {
  app: FastifyInstance;
  /** A new user who holds `role` in a new space. */
  member: (role: SpaceRole) => Promise<{ user: User; space: string; cookie: Record<string, string> }>;
  close: () => Promise<void>;
}

let serial = 0;

const unique = () => `${Date.now()}-${++serial}`;

export async function startImportApp(): Promise<ImportApp> {
  const teardown = await setUpTestSchema();
  const spaces: string[] = [];
  const app = Fastify();
  registerWriteCredentialContext(app);
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => reply.status(err instanceof HttpError ? err.status : 500).send({ error: err instanceof Error ? err.message : 'error' }));
  await app.register(cookie);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerImportRoutes(scope);
  });
  await app.ready();

  return {
    app,
    member: async (role) => {
      const user = await fixture.createUser({ email: `importer-${unique()}@example.com`, name: 'Importer', isAdmin: false });
      const space = (await fixture.createSpace(`Import authority ${unique()}`, user.id)).slug;
      spaces.push(space);
      await fixture.setMembership(space, user.id, role);

      return { user, space, cookie: (await createTestSession(user.id)).headers };
    },
    close: async () => {
      await Promise.all(spaces.map((space) => deleteTestSpace(space).catch(() => {})));
      await app.close();
      await teardown();
    },
  };
}

export interface ConfluenceStart { pageUrl: string; targetSpace: string; targetPath?: string; includeChildren?: boolean }

/** POST /api/import/confluence with a one-off Confluence credential. */
export function startConfluence(app: FastifyInstance, headers: Record<string, string>, body: ConfluenceStart) {
  return app.inject({ method: 'POST', url: '/api/import/confluence', headers, payload: { auth: { kind: 'pat', token: 'mock-confluence-token' }, ...body } });
}

/** The job once it left `queued` and `running`, or as it is after `timeoutMs`: a stuck job is an observation, not a set-up error. */
export async function settledJob(id: string, timeoutMs = 20_000): Promise<ImportJob> {
  const deadline = Date.now() + timeoutMs;

  for (;;) {
    const job = (await getJob(id))!;

    if ((job.status !== 'queued' && job.status !== 'running') || Date.now() >= deadline) return job;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** The page bodies of `space`, by path. */
export async function bodies(space: string): Promise<Record<string, string>> {
  const rows = await query<{ path: string; body: string }>('SELECT path, body FROM page_content WHERE space_slug = $1 AND NOT deleted ORDER BY path', [space]);

  return Object.fromEntries(rows.map((row) => [row.path, row.body]));
}

/** Every text a job report shows its reader: outcome titles and reasons, warnings and the job error. */
export function reportText(job: ImportJob): string {
  const outcomes = [...job.report.skipped, ...job.report.failed].map((entry) => `${entry.title} ${entry.reason}`);

  return [...outcomes, ...job.warnings, job.error ?? ''].join('\n');
}
