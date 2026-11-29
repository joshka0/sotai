/**
 * Entra delegated admission (issue #17), J05-J09: the verified token result, its claims and the current configuration.
 * One test group per item of docs/design/entra-delegated-admission-FAILURE-LIST.md,
 * written from that list by an author who did not write the product change.
 * Real PostgreSQL, the real credential resolution and a fake Entra.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { advanceClock, KEY_SET_CACHE_SECONDS } from '../../e2e/jwks-lock/fakeEntra.js';
import { admission, admissionServer, agentKey, bearer, resolved, seconds, BEYOND_TOLERANCE_SECONDS, WITHIN_TOLERANCE_SECONDS } from '../../e2e/jwks-lock/admissionServer.js';
import type { Identity } from './identity.js';
import { createPersonalToken } from './tokens.js';

vi.setConfig({ testTimeout: 30_000 });

let s: Awaited<ReturnType<typeof admissionServer>>;

beforeAll(async () => { s = await admissionServer(); }, 120_000);
afterEach(async () => { await s.reset(); });
afterAll(async () => { await s?.close(); });

// ---- J05

test.each(['another token for the same app and person', 'a token of another person', 'a token of the same person from another allowed app', 'a personal access token of the same person', 'no bearer token'] as const)('J05 a resolved identity with %s is refused', async (replacement) => {
  const world = s.entra.world(), person = await s.person(), otherApp = randomUUID();
  s.entra.configure(world, { ENTRA_DELEGATED_CLIENT_IDS: `${world.caller},${otherApp}` });
  const original = bearer(s.entra.token(world, person.oid));
  const identity = await resolved(original);

  const replacements = {
    'another token for the same app and person': async () => bearer(s.entra.token(world, person.oid)),
    'a token of another person': async () => bearer(s.entra.token(world, (await s.person()).oid)),
    'a token of the same person from another allowed app': async () => bearer(s.entra.token(world, person.oid, { azp: otherApp })),
    'a personal access token of the same person': async () => bearer((await createPersonalToken(person.user.id, `J05 ${randomUUID()}`, ['read', 'write'])).token),
    'no bearer token': async () => ({}),
  };

  const headers: Record<string, string> = await replacements[replacement]();

  // The replacement is a valid credential of its own: only its use with the first identity is refused.
  if (replacement !== 'no bearer token') await resolved(headers);
  expect(await admission(identity, headers)).toEqual({ admitted: false, refused: 401 });
  expect(await admission(identity, original)).toEqual({ admitted: true });
});

// ---- J06

test.each(['copied', 'constructed'] as const)('J06 a %s identity has no verified token result: it is refused without a network request', async (origin) => {
  const world = s.entra.world(), person = await s.person(), headers = bearer(s.entra.token(world, person.oid));
  const identity = await resolved(headers);
  const candidate: Identity = origin === 'copied' ? { ...identity } : { user: identity.user, kind: 'entraDelegated', scopes: ['read', 'write'], credentialId: agentKey(world, person) };
  // With an expired key-set cache, a recheck that verified the raw token again would have to fetch.
  advanceClock(KEY_SET_CACHE_SECONDS + 1);
  const mark = s.entra.mark();
  expect(await admission(candidate, headers)).toEqual({ admitted: false, refused: 401 });
  expect(await s.entra.since(mark), 'Entra requests during the refused admission').toEqual([]);
  expect(await admission(identity, headers)).toEqual({ admitted: true });
});

// ---- J07

test.each([['beyond the five-minute tolerance', 401, BEYOND_TOLERANCE_SECONDS], ['within the five-minute tolerance', 200, WITHIN_TOLERANCE_SECONDS]] as const)('J07 a token that expires while its request waits for admission, %s, answers %i', async (_tolerance, statusCode, pastExpiry) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID(), before = await s.allocations();
  const token = s.entra.token(world, person.oid, { exp: seconds() + 60 });
  const answer = await s.changedWhileQueued(bearer(token), key, async () => advanceClock(60 + pastExpiry));
  expect(answer.waiting, 'the request waited in the queue while the token expired').toBe(true);
  expect(answer.response.statusCode).toBe(statusCode);
  expect(await s.probed(key)).toEqual(statusCode === 200 ? [`${key}-1`] : []);
  expect((await s.allocations()) !== before, 'a row was allocated').toBe(statusCode === 200);
});

// ---- J08

test.each(['not valid yet', 'the wrong issuer', 'the wrong audience', 'a signature of a key outside the key set', 'the RS384 algorithm', 'a changed payload'] as const)('J08 a token with %s is refused authentication', async (defect) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID(), before = await s.allocations();
  const valid = s.entra.token(world, person.oid);
  const [head, , signature] = valid.split('.');
  const elevated = s.entra.token(world, (await s.person()).oid).split('.')[1];

  const tokens = {
    'not valid yet': s.entra.token(world, person.oid, { nbf: seconds() + 360 }),
    'the wrong issuer': s.entra.token(world, person.oid, { iss: s.entra.issuer().issuer }),
    'the wrong audience': s.entra.token(world, person.oid, { aud: 'api://another-resource' }),
    'a signature of a key outside the key set': s.entra.token(world, person.oid, {}, { key: 'outside', publishedAs: 'primary' }),
    'the RS384 algorithm': s.entra.token(world, person.oid, {}, { alg: 'RS384' }),
    'a changed payload': `${head}.${elevated}.${signature}`,
  };

  expect((await s.write(bearer(tokens[defect]), key)).statusCode).toBe(401);
  expect(await s.probed(key)).toEqual([]);
  expect(await s.allocations()).toBe(before);
  expect((await s.write(bearer(valid), key)).statusCode).toBe(200);
});

test('J08 a token inside the five-minute tolerance of nbf and exp is admitted', async () => {
  const world = s.entra.world(), person = await s.person();

  for (const claims of [{ nbf: seconds() + WITHIN_TOLERANCE_SECONDS }, { exp: seconds() - WITHIN_TOLERANCE_SECONDS }]) {
    expect((await s.write(bearer(s.entra.token(world, person.oid, claims)), randomUUID())).statusCode).toBe(200);
  }
});

// ---- J09

test.each(['tenant', 'calling app', 'audience', 'issuer', 'delegation switch'] as const)('J09 a configuration whose %s no longer accepts the token refuses the request at admission', async (setting) => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID(), before = await s.allocations();

  const changes = {
    tenant: { ENTRA_TENANT_ID: randomUUID() },
    'calling app': { ENTRA_DELEGATED_CLIENT_IDS: randomUUID() },
    audience: { ENTRA_API_AUDIENCE: 'api://another-resource' },
    // An issuer with a working discovery document and the same key set: only the issuer differs.
    issuer: { ENTRA_ISSUER: s.entra.issuer().issuer },
    'delegation switch': { ENTRA_DELEGATED_CLIENT_IDS: '' },
  };

  const mark = s.entra.mark();
  const answer = await s.changedWhileQueued(bearer(s.entra.token(world, person.oid)), key, async () => s.entra.configure(world, changes[setting]));
  expect(answer.waiting, 'the request waited in the queue while the configuration changed').toBe(true);
  expect(answer.response.statusCode).toBe(401);
  expect(await s.probed(key)).toEqual([]);
  expect(await s.allocations()).toBe(before);
  expect(await s.entra.underLock(mark)).toEqual([]);
});
