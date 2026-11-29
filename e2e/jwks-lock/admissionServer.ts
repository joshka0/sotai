/**
 * The server of the Entra delegated admission acceptance tests (issue #17; contract:
 * docs/design/entra-delegated-admission-FAILURE-LIST.md, J01-J17): a Fastify app with
 * the real /mcp mount and a probe route that resolves the credential and then writes,
 * as an MCP write tool does. It calls only the public entry points of the product.
 */
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import Fastify from 'fastify';
import { vi } from 'vitest';
import { z } from 'zod';
import type { User } from '../../shared/contracts.js';
import { setUpTestSchema } from '../../server/db/testSchema.js';
import { getPool, withTransaction } from '../../server/db/pool.js';
import { HttpError } from '../../server/errors.js';
import * as fixture from '../../server/fixture.js';
import * as store from '../../server/authorization/store.js';
import { latch } from '../../server/expectedPrincipal.acceptance.credential.steps.js';
import { registerMcpRoutes } from '../../server/mcpRoutes.js';
import { __resetAuthConfigForTests } from '../../server/auth/config.js';
import { EntraEndpoints, type EntraWorld, type Hold } from './fakeEntra.js';
import { AuthorizationLock, pending, reached, timer } from './lockProbe.js';
import { httpWritePrecondition } from '../../server/auth/expectedPrincipal.js';
import { resolveIdentity, type Identity } from '../../server/auth/identity.js';
import { registerWriteCredentialContext, runWithWriteCredential } from '../../server/auth/writeCredential.js';

/** Past the five-minute tolerance of `exp`, and inside it. */
export const BEYOND_TOLERANCE_SECONDS = 330;

export const WITHIN_TOLERANCE_SECONDS = 240;

export interface Person {
  user: User;
  /** The Entra object id of the person's linked account. */
  oid: string;
}

const probeBody = z.object({
  key: z.string(),
  surface: z.enum(['mcp', 'rest']),
  transactions: z.number().int().min(1).max(2),
  mode: z.enum(['queued', 'plain']),
});

export type ProbeOptions = Partial<Omit<z.infer<typeof probeBody>, 'key'>>;

const INSERT_PROBE = 'INSERT INTO entra_admission_probe(actor, body) VALUES ($1, $2)';

export async function admissionServer() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) throw new Error('DATABASE_URL is not set: these tests need a private PostgreSQL');
  const teardown = await setUpTestSchema();
  const sql = getPool();
  await sql.query('CREATE TABLE entra_admission_probe (id serial PRIMARY KEY, actor text NOT NULL, body text NOT NULL)');
  const owner = await fixture.createUser({ email: `entra-admission-owner-${randomUUID()}@example.com`, name: 'Space owner', isAdmin: true });
  const space = (await fixture.createSpace(`Entra admission ${randomUUID()}`, owner.id)).slug;
  const lock = new AuthorizationLock(connectionString);
  await lock.connect();
  const entra = new EntraEndpoints(lock);
  await entra.listen();

  const pauses = new Map<string, { arrived: ReturnType<typeof latch>; release: ReturnType<typeof latch> }>();
  const background: Promise<unknown>[] = [];

  const paused = async (key: string) => {
    const item = pauses.get(key);

    if (!item) return;
    item.arrived.release();
    await item.release.promise;
  };

  const app = Fastify();
  registerWriteCredentialContext(app);
  app.setErrorHandler((error, _request, reply) => reply.status(error instanceof HttpError ? error.status : 500).send({ error: error instanceof Error ? error.message : 'error' }));
  registerMcpRoutes(app);
  // What an MCP write tool does: resolve the request's credential on the `mcp` surface, then open write transactions.
  // `key:<n>` pauses before the n-th transaction: after resolution, before queue entry and admission.
  app.post('/probe/write', async (request, reply) => {
    const probe = probeBody.parse(request.body);
    const identity = await resolveIdentity(request.headers, probe.surface, httpWritePrecondition(request));

    if (!identity) return reply.status(401).send({ error: 'authentication required' });

    for (let step = 1; step <= probe.transactions; step++) {
      await paused(`${probe.key}:${step}`);
      const values = [identity.user.id, `${probe.key}-${step}`];

      if (probe.mode === 'queued') await store.transaction(() => store.transactionDb().query(INSERT_PROBE, values));
      else await withTransaction((db) => db.query(INSERT_PROBE, values));
    }

    return { applied: probe.transactions };
  });
  await app.ready();

  const write = (headers: Record<string, string>, key: string, options: ProbeOptions = {}) => app
    .inject({ method: 'POST', url: '/probe/write', headers, payload: { key, surface: 'mcp', transactions: 1, mode: 'queued', ...options } })
    .then((response) => ({ statusCode: response.statusCode }));

  /** Before the n-th write transaction of the probe request `key`: `arrived` resolves there, and the request waits for `release()`. */
  const pause = (key: string, transaction = 1): Hold => {
    const item = { arrived: latch(), release: latch() };
    pauses.set(`${key}:${transaction}`, item);

    return { arrived: item.arrived.promise, release: item.release.release };
  };

  return {
    app, entra, lock, space, owner, write, pause,

    /** A new person with the editor role in the space and a linked Entra account. */
    async person(): Promise<Person> {
      const user = await fixture.createUser({ email: `entra-admission-${randomUUID()}@example.com`, name: 'Delegating person', isAdmin: false });
      await fixture.setMembership(space, user.id, 'editor');
      const oid = randomUUID();
      await sql.query("INSERT INTO accounts (account_id, provider_id, user_id, updated_at) VALUES ($1, 'entra', $2, now())", [oid, user.id]);

      return { user, oid };
    },

    /** One call of an MCP tool through the real /mcp mount. */
    async tool(headers: Record<string, string>, name: string, args: Record<string, string>): Promise<{ statusCode: number; refused: boolean }> {
      const response = await app.inject({
        method: 'POST', url: '/mcp', headers: { ...headers, accept: 'application/json, text/event-stream' },
        payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
      });

      return { statusCode: response.statusCode, refused: response.statusCode !== 200 || response.body.includes('"isError":true') };
    },

    /** The probe rows that the request `key` committed. */
    async probed(key: string): Promise<string[]> {
      const rows = await sql.query<{ body: string }>('SELECT body FROM entra_admission_probe WHERE body LIKE $1 ORDER BY body', [`${key}-%`]);

      return rows.rows.map((row) => row.body);
    },

    /** The probe id sequence: it moves when a transaction allocates a row, also one that rolls back. */
    async allocations(): Promise<string> {
      const rows = await sql.query<{ state: string }>("SELECT last_value::text || ':' || is_called::text AS state FROM entra_admission_probe_id_seq");

      return rows.rows[0].state;
    },

    /** How long a second request of this replica waits for the local authorization queue, up to `capMs`. */
    async localQueueWait(capMs: number): Promise<{ finished: boolean; waitMs: number }> {
      const started = performance.now();
      const queued = store.transaction(async () => undefined).then(() => true);
      background.push(queued);
      const finished = await Promise.race([queued, timer(capMs).then(() => false)]);

      return { finished, waitMs: performance.now() - started };
    },

    /**
     * The probe request `key` with `change` applied after its resolution: a blocker holds the
     * authorization queue, the request waits behind it, `change` commits, then the blocker ends
     * and the request is admitted. `waiting` tells that the request was still open before that.
     */
    async changedWhileQueued(headers: Record<string, string>, key: string, change: () => Promise<void>, options: ProbeOptions = {}) {
      const resolved = pause(key);
      const entered = latch();
      const gate = latch();
      const request = pending(write(headers, key, options));
      await reached(resolved.arrived, 'credential resolution');

      const blocker = store.transaction(async () => {
        entered.release();
        await gate.promise;
      });

      background.push(blocker);
      await reached(entered.promise, 'the queue blocker');
      resolved.release();
      await change();
      await timer(100);
      const waiting = !request.settled();
      gate.release();
      await blocker;

      return { response: await request.promise, waiting };
    },

    /** After each test: open requests finish, and the clock and the Entra configuration are the real ones again. */
    async reset(): Promise<void> {
      for (const item of pauses.values()) item.release.release();
      pauses.clear();
      entra.reset();
      await Promise.allSettled(background.splice(0));
      vi.useRealTimers();
      vi.unstubAllEnvs();
      __resetAuthConfigForTests();
    },

    async close(): Promise<void> {
      await app.close();
      await entra.close();
      await lock.close();
      await teardown();
    },
  };
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** The process clock in seconds, as a token claim counts time. */
export const seconds = () => Math.floor(Date.now() / 1000);

export const sql = (text: string, values: string[]) => getPool().query(text, values);

/** The agent key of `app` (default: the calling app of `world`) for `person`. */
export const agentKey = (world: EntraWorld, person: Person, app = world.caller) => `entra:${app}:${person.user.id}`;

export const unlinkAccount = (person: Person) => sql("DELETE FROM accounts WHERE provider_id = 'entra' AND account_id = $1", [person.oid]);

/** The identity that `headers` resolve to on the `mcp` surface. */
export async function resolved(headers: Record<string, string>): Promise<Identity> {
  const identity = await resolveIdentity(headers, 'mcp');

  if (!identity) throw new Error('The fixture credential did not resolve');

  return identity;
}

/** Write admission of `identity` with the request headers `headers`, as the common admission helper runs it. */
export async function admission(identity: Identity, headers: Record<string, string>): Promise<{ admitted: boolean; refused?: number }> {
  let admitted = false;
  const refusal: unknown = await runWithWriteCredential(identity, headers, () => store.transaction(async () => { admitted = true; })).then(() => undefined, (cause: unknown) => cause);

  if (refusal === undefined) return { admitted };

  if (!(refusal instanceof HttpError)) throw refusal;

  return { admitted, refused: refusal.status };
}
