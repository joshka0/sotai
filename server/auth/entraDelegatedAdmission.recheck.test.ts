/**
 * Entra delegated admission (issue #17), J10-J13: scope, account, kernel state and successive transactions.
 * One test group per item of docs/design/entra-delegated-admission-FAILURE-LIST.md,
 * written from that list by an author who did not write the product change.
 * Real PostgreSQL, the real credential resolution and a fake Entra.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import * as store from '../authorization/store.js';
import { getPool } from '../db/pool.js';
import * as fixture from '../fixture.js';
import { advanceClock, KEY_SET_CACHE_SECONDS } from '../../e2e/jwks-lock/fakeEntra.js';
import { reached } from '../../e2e/jwks-lock/lockProbe.js';
import { admission, admissionServer, agentKey, bearer, resolved, seconds, sql, unlinkAccount, BEYOND_TOLERANCE_SECONDS } from '../../e2e/jwks-lock/admissionServer.js';

vi.setConfig({ testTimeout: 30_000 });

let s: Awaited<ReturnType<typeof admissionServer>>;

beforeAll(async () => { s = await admissionServer(); }, 120_000);
afterEach(async () => { await s.reset(); });
afterAll(async () => { await s?.close(); });

// ---- J10

test('J10 a read-scope token is refused write admission while a write-scope token of the same app and person, on the same agent, is admitted', async () => {
  const world = s.entra.world(), person = await s.person();
  const writer = bearer(s.entra.token(world, person.oid)), reader = bearer(s.entra.token(world, person.oid, { scp: 'Sotai.Read' }));
  const first = randomUUID(), refused = randomUUID(), second = randomUUID(), title = `J10 ${randomUUID()}`;
  expect((await s.write(writer, first)).statusCode).toBe(200);
  expect((await s.write(reader, refused)).statusCode).toBe(401);
  expect(await s.probed(refused)).toEqual([]);
  // The read-scope token still authenticates on /mcp; its write tool is refused and creates nothing.
  expect(await s.tool(reader, 'sotai_list_spaces', {})).toEqual({ statusCode: 200, refused: false });
  expect(await s.tool(reader, 'sotai_create_page', { space: s.space, parentPath: '', title })).toEqual({ statusCode: 200, refused: true });
  expect((await sql('SELECT id FROM pages_index WHERE title = $1', [title])).rows).toEqual([]);
  expect((await s.write(writer, second)).statusCode).toBe(200);
  expect(await admission(await resolved(reader), reader)).toEqual({ admitted: false, refused: 401 });
  expect((await sql("SELECT id FROM authorization_ids WHERE kind = 'agent' AND id = $1", [agentKey(world, person)])).rows).toHaveLength(1);
});

test.each([['no scp claim', { scp: undefined }], ['no Sotai scope', { scp: 'User.Read' }], ['app-only roles', { scp: undefined, roles: ['Sotai.Write'] }]] as const)('J10 a token with %s is refused', async (_name, claims) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID();
  expect((await s.write(bearer(s.entra.token(world, person.oid, { ...claims })), key)).statusCode).toBe(401);
  expect(await s.probed(key)).toEqual([]);
});

// ---- J11

test.each(['is deleted', 'points to another person'] as const)('J11 an Entra account mapping that %s before admission refuses the original identity', async (change) => {
  const world = s.entra.world(), person = await s.person(), other = await s.person(), key = randomUUID(), before = await s.allocations();

  const changes = {
    'is deleted': async () => { await unlinkAccount(person); },
    'points to another person': async () => {
      await unlinkAccount(other);
      await sql("UPDATE accounts SET user_id = $2 WHERE provider_id = 'entra' AND account_id = $1", [person.oid, other.user.id]);
    },
  };

  const mark = s.entra.mark();
  const answer = await s.changedWhileQueued(bearer(s.entra.token(world, person.oid)), key, changes[change]);
  expect(answer.waiting, 'the request waited in the queue while the account changed').toBe(true);
  expect(answer.response.statusCode).toBe(401);
  expect(await s.probed(key)).toEqual([]);
  expect(await s.allocations()).toBe(before);
  expect(await s.entra.underLock(mark)).toEqual([]);
});

test('J11 admission reads the account on the write client: it needs no second pool connection', async () => {
  const world = s.entra.world(), person = await s.person(), headers = bearer(s.entra.token(world, person.oid));
  const identity = await resolved(headers);
  const pool = getPool();
  const others = await Promise.all(Array.from({ length: (pool.options.max ?? 10) - 1 }, () => pool.connect()));

  try {
    expect(await admission(identity, headers)).toEqual({ admitted: true });
  } finally {
    for (const client of others) client.release();
  }
});

// ---- J12

test.each(['the person is disabled', 'the agent is revoked'] as const)('J12 when %s after resolution, the request is refused before allocation', async (change) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID();
  const headers = bearer(s.entra.token(world, person.oid));
  // The agent exists before the change, as after any earlier call of this app for this person.
  expect((await s.write(headers, randomUUID())).statusCode).toBe(200);
  const before = await s.allocations();

  const changes = {
    'the person is disabled': async () => { await fixture.updateUser(person.user.id, { disabled: true }); },
    'the agent is revoked': async () => {
      await store.transaction(async () => store.apply({ $: 'Person', id: await store.id('user', person.user.id) }, { $: 'RevokeAgent', id: await store.id('agent', agentKey(world, person)) }));
    },
  };

  const gate = s.pause(key), request = s.write(headers, key);
  await reached(gate.arrived, 'credential resolution');
  await changes[change]();
  gate.release();
  expect((await request).statusCode).toBe(401);
  expect(await s.probed(key)).toEqual([]);
  expect(await s.allocations()).toBe(before);
});

// ---- J13

test.each(['the account mapping is deleted', 'the token expires', 'the configuration drops the calling app'] as const)('J13 after %s, the next write transaction of the same request is refused', async (change) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID();

  const changes = {
    'the account mapping is deleted': async () => { await unlinkAccount(person); },
    'the token expires': async () => advanceClock(60 + BEYOND_TOLERANCE_SECONDS),
    'the configuration drops the calling app': async () => s.entra.configure(world, { ENTRA_DELEGATED_CLIENT_IDS: randomUUID() }),
  };

  const second = s.pause(key, 2);
  const request = s.write(bearer(s.entra.token(world, person.oid, { exp: seconds() + 60 })), key, { transactions: 2 });
  await reached(second.arrived, 'the second transaction');
  expect(await s.probed(key)).toEqual([`${key}-1`]);
  await changes[change]();
  second.release();
  expect((await request).statusCode).toBe(401);
  expect(await s.probed(key)).toEqual([`${key}-1`]);
});

test.each(['queued', 'plain'] as const)('J13 successive %s transactions recheck locally: with an expired key-set cache and no reachable Entra, both are admitted', async (mode) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID(), gate = s.pause(key);
  const request = s.write(bearer(s.entra.token(world, person.oid)), key, { transactions: 2, mode });
  await reached(gate.arrived, 'credential resolution');
  advanceClock(KEY_SET_CACHE_SECONDS + 1);
  s.entra.unavailable(world.keysPath);
  s.entra.unavailable(world.discoveryPath);
  const mark = s.entra.mark();
  gate.release();
  expect((await request).statusCode).toBe(200);
  expect(await s.entra.since(mark), 'Entra requests during the two admissions').toEqual([]);
  expect(await s.probed(key)).toEqual([`${key}-1`, `${key}-2`]);
});
