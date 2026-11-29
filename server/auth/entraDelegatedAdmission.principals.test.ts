/**
 * Entra delegated admission (issue #17), J15-J17: other credential kinds, discovery recovery and agent registration.
 * One test group per item of docs/design/entra-delegated-admission-FAILURE-LIST.md,
 * written from that list by an author who did not write the product change.
 * Real PostgreSQL, the real credential resolution and a fake Entra.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import * as store from '../authorization/store.js';
import { latch, oauthCredential, personalCredential, sessionCredential } from '../expectedPrincipal.acceptance.credential.steps.js';
import { advanceClock, KEY_SET_COOLDOWN_SECONDS } from '../../e2e/jwks-lock/fakeEntra.js';
import { pending, reached, timer } from '../../e2e/jwks-lock/lockProbe.js';
import { admissionServer, agentKey, bearer, sql, type Person } from '../../e2e/jwks-lock/admissionServer.js';
import { createTestSession } from './testSessions.js';

vi.setConfig({ testTimeout: 30_000 });

let s: Awaited<ReturnType<typeof admissionServer>>;

beforeAll(async () => { s = await admissionServer(); }, 120_000);
afterEach(async () => { await s.reset(); });
afterAll(async () => { await s?.close(); });

// ---- J15

test.each(['personal access token', 'MCP OAuth token', 'session'] as const)('J15 a %s keeps its recheck and needs no Entra proof', async (kind) => {
  const world = s.entra.world(), person = await s.person(), cookie = (await createTestSession(person.user.id)).cookie;
  s.entra.unavailable(world.keysPath);
  s.entra.unavailable(world.discoveryPath);
  const mark = s.entra.mark();

  const credentials = {
    'personal access token': async () => {
      const credential = await personalCredential(person.user, cookie);

      return { headers: credential.headers, surface: 'mcp', revoke: credential.changes.revoke } as const;
    },
    'MCP OAuth token': async () => {
      const credential = await oauthCredential(person.user, cookie);

      return { headers: credential.headers, surface: 'mcp', revoke: credential.changes.revoke } as const;
    },
    session: async () => {
      const credential = await sessionCredential(person.user);

      return { headers: credential.headers, surface: 'rest', revoke: credential.revoke } as const;
    },
  };

  const credential = await credentials[kind]();
  const admitted = randomUUID(), refused = randomUUID();
  expect((await s.write(credential.headers, admitted, { surface: credential.surface })).statusCode).toBe(200);
  expect(await s.probed(admitted)).toEqual([`${admitted}-1`]);
  const answer = await s.changedWhileQueued(credential.headers, refused, async () => { await credential.revoke(); }, { surface: credential.surface });
  expect(answer.response.statusCode).toBe(401);
  expect(await s.probed(refused)).toEqual([]);
  expect(await s.entra.since(mark), 'Entra requests for a credential that is not an Entra token').toEqual([]);
});

// ---- J16

test('J16 a request whose discovery fails is refused and stays refused; after discovery recovers, a later request resolves', async () => {
  const world = s.entra.world(), person = await s.person(), token = s.entra.token(world, person.oid), failed = randomUUID(), later = randomUUID();
  const mark = s.entra.mark(), before = await s.allocations();
  s.entra.unavailable(world.discoveryPath);
  expect((await s.write(bearer(token), failed)).statusCode).toBe(401);
  expect(await s.probed(failed)).toEqual([]);
  expect(await s.allocations()).toBe(before);
  expect((await s.entra.since(mark)).map((arrival) => arrival.path)).toContain(world.discoveryPath);
  s.entra.available(world.discoveryPath);
  expect((await s.write(bearer(token), later)).statusCode).toBe(200);
  expect(await s.probed(later)).toEqual([`${later}-1`]);
  expect(await s.probed(failed)).toEqual([]);
  expect(await s.entra.underLock(mark)).toEqual([]);
});

// ---- J17

const agentsOf = async (person: Person) => (await sql("SELECT id FROM authorization_ids WHERE kind = 'agent' AND id LIKE 'entra:%:' || $1 ORDER BY id", [person.user.id])).rows.map((row: { id: string }) => row.id);

/** The ceiling of each agent that `person` created. */
async function createdAgents(person: Person): Promise<string[]> {
  const owner = await store.id('user', person.user.id);
  const created = await sql("SELECT record->'command'->>'maximum' AS maximum FROM authorization_log WHERE record->'command'->>'$' = 'CreateAgent' AND record->'actor'->>'id' = $1 ORDER BY sequence", [String(owner)]);

  return created.rows.map((row: { maximum: string }) => row.maximum);
}

const revision = async () => (await sql('SELECT revision::text AS revision FROM authorization_revision', [])).rows.map((row: { revision: string }) => Number(row.revision))[0];

test('J17 two concurrent first requests of one app and person register one agent with the editor ceiling', async () => {
  const world = s.entra.world(), person = await s.person(), a = randomUUID(), b = randomUUID();
  const entered = latch(), gate = latch();

  const blocker = store.transaction(async () => {
    entered.release();
    await gate.promise;
  });

  await reached(entered.promise, 'the queue blocker');
  const requests = [s.write(bearer(s.entra.token(world, person.oid)), a), s.write(bearer(s.entra.token(world, person.oid)), b)];
  // Both requests verify their tokens and reach the queue behind the blocker.
  await timer(300);
  gate.release();
  await blocker;
  expect((await Promise.all(requests)).map((response) => response.statusCode)).toEqual([200, 200]);
  expect(await agentsOf(person)).toEqual([agentKey(world, person)]);
  expect(await createdAgents(person)).toEqual(['3']);
});

test('J17 a request that another request overtakes during its key fetch uses the agent that request registered', async () => {
  const world = s.entra.world(), person = await s.person(), slow = randomUUID(), fast = randomUUID();
  // Another person fills the key-set cache; the person under test has no agent yet.
  expect((await s.write(bearer(s.entra.token(world, (await s.person()).oid)), randomUUID())).statusCode).toBe(200);
  advanceClock(KEY_SET_COOLDOWN_SECONDS + 1);
  s.entra.publish(world, ['primary', 'rotated']);
  const hold = s.entra.hold(world.keysPath, 'headers');
  const overtaken = pending(s.write(bearer(s.entra.token(world, person.oid, {}, { key: 'rotated' })), slow));
  await reached(hold.arrived, 'the stalled key set');
  expect((await s.write(bearer(s.entra.token(world, person.oid)), fast)).statusCode).toBe(200);
  expect(await agentsOf(person)).toEqual([agentKey(world, person)]);
  expect(overtaken.settled()).toBe(false);
  hold.release();
  expect((await overtaken.promise).statusCode).toBe(200);
  expect(await agentsOf(person)).toEqual([agentKey(world, person)]);
  expect(await createdAgents(person)).toEqual(['3']);
  expect(await s.probed(slow)).toEqual([`${slow}-1`]);
});

test('J17 each app gets one agent per person, a repeated call registers nothing, and a registration is published only after its commit', async () => {
  const world = s.entra.world(), person = await s.person(), otherApp = randomUUID(), key = agentKey(world, person);
  s.entra.configure(world, { ENTRA_DELEGATED_CLIENT_IDS: `${world.caller},${otherApp}` });
  const committed = async () => (await sql("SELECT id FROM authorization_ids WHERE kind = 'agent' AND id = $1", [key])).rows.length === 1;
  const publications: Promise<{ known: boolean; committed: boolean }>[] = [];

  const stop = store.subscribe(() => {
    publications.push(Promise.all([store.id('agent', key), committed()]).then(([nat, visible]) => ({ known: nat !== store.UNKNOWN, committed: visible })));
  });

  const start = await revision();
  expect((await s.write(bearer(s.entra.token(world, person.oid)), randomUUID())).statusCode).toBe(200);
  stop();
  const published = await Promise.all(publications);
  expect(published.some((publication) => publication.known), 'a publication that knows the agent').toBe(true);
  expect(published.filter((publication) => publication.known && !publication.committed), 'publications before the commit').toEqual([]);
  const registered = await revision();
  expect(registered).toBe(start + 1);
  expect((await s.write(bearer(s.entra.token(world, person.oid)), randomUUID())).statusCode).toBe(200);
  expect(await revision(), 'a repeated call publishes no authorization change').toBe(registered);
  expect((await s.write(bearer(s.entra.token(world, person.oid, { azp: otherApp })), randomUUID())).statusCode).toBe(200);
  expect(await agentsOf(person)).toEqual([key, agentKey(world, person, otherApp)].sort());
  expect(await createdAgents(person)).toEqual(['3', '3']);
});
