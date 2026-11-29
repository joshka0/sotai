/**
 * Entra delegated admission (issue #17), J01-J04: no network work under advisory lock 590161.
 * One test group per item of docs/design/entra-delegated-admission-FAILURE-LIST.md,
 * written from that list by an author who did not write the product change.
 * Real PostgreSQL, the real credential resolution and a fake Entra.
 */
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { advanceClock, KEY_SET_CACHE_SECONDS, KEY_SET_COOLDOWN_SECONDS, type Hold } from '../../e2e/jwks-lock/fakeEntra.js';
import { evidence, expectUnblocked, measured, pending, reached, timer } from '../../e2e/jwks-lock/lockProbe.js';
import { admissionServer, bearer } from '../../e2e/jwks-lock/admissionServer.js';

const DISCOVERY_TIMEOUT_MS = 5000;

/** A request that waits for discovery longer than this has no five-second timeout. */
const DISCOVERY_DEADLINE_MS = 9000;

vi.setConfig({ testTimeout: 30_000 });

let s: Awaited<ReturnType<typeof admissionServer>>;

beforeAll(async () => { s = await admissionServer(); }, 120_000);
afterEach(async () => { await s.reset(); });
afterAll(async () => { await s?.close(); });

// ---- J01

test.each(['an expired key-set cache', 'a rotated key id'] as const)('J01 %s is fetched during initial resolution, before queue entry: the stalled key set holds neither lock 590161 nor the local queue', async (trigger) => {
  const world = s.entra.world(), person = await s.person();
  expect((await s.write(bearer(s.entra.token(world, person.oid)), randomUUID())).statusCode).toBe(200);
  let token: string;

  if (trigger === 'a rotated key id') {
    advanceClock(KEY_SET_COOLDOWN_SECONDS + 1);
    s.entra.publish(world, ['primary', 'rotated']);
    token = s.entra.token(world, person.oid, {}, { key: 'rotated' });
  } else {
    advanceClock(KEY_SET_CACHE_SECONDS + 1);
    token = s.entra.token(world, person.oid);
  }

  const key = randomUUID(), mark = s.entra.mark(), hold = s.entra.hold(world.keysPath, 'headers');
  const request = pending(s.write(bearer(token), key));
  await reached(hold.arrived, 'the stalled key set');
  const during = await measured(s, `J01 ${trigger}`);
  expect(request.settled(), 'the request waits for the key set').toBe(false);
  hold.release();
  expect((await request.promise).statusCode).toBe(200);
  expectUnblocked(during);
  expect(await s.entra.underLock(mark)).toEqual([]);
  expect(await s.probed(key)).toEqual([`${key}-1`]);
});

// ---- J02

test('J02 a key-set cache that expires after resolution and before admission: admission uses the verified key and fetches nothing', async () => {
  const world = s.entra.world(), person = await s.person(), key = randomUUID(), gate = s.pause(key);
  const request = s.write(bearer(s.entra.token(world, person.oid)), key);
  await reached(gate.arrived, 'credential resolution');
  advanceClock(KEY_SET_CACHE_SECONDS + 1);
  s.entra.unavailable(world.keysPath);
  s.entra.unavailable(world.discoveryPath);
  const mark = s.entra.mark();
  gate.release();
  expect((await request).statusCode).toBe(200);
  expect(await s.entra.since(mark), 'Entra requests during admission').toEqual([]);
  expect(await s.probed(key)).toEqual([`${key}-1`]);
});

// ---- J03

test.each([['an empty discovery cache', 'headers'], ['a failed previous discovery', 'body']] as const)('J03 with %s, a discovery that stalls in its %s runs before queue entry and refuses authentication after five seconds', async (state, stall) => {
  const world = s.entra.world(), person = await s.person(), token = s.entra.token(world, person.oid), key = randomUUID();

  if (state === 'a failed previous discovery') {
    s.entra.unavailable(world.discoveryPath);
    expect((await s.write(bearer(token), randomUUID())).statusCode).toBe(401);
    s.entra.available(world.discoveryPath);
  }

  const mark = s.entra.mark(), hold = s.entra.hold(world.discoveryPath, stall), started = performance.now();
  const request = s.write(bearer(token), key).then((response) => ({ statusCode: response.statusCode, elapsedMs: performance.now() - started }));
  await reached(hold.arrived, 'the stalled discovery');
  const holders = await s.lock.holders();
  const answeredInTime = await Promise.race([request.then(() => true), timer(DISCOVERY_DEADLINE_MS).then(() => false)]);
  hold.release();
  const answer = await request;
  evidence(`J03 ${state}, stalled ${stall}`, { answeredInTime, statusCode: answer.statusCode, elapsedMs: Math.round(answer.elapsedMs), lockHoldersDuringDiscovery: holders });
  expect(holders, 'backends that held lock 590161 during discovery').toEqual([]);
  expect(answeredInTime, 'the request ended while discovery was still stalled').toBe(true);
  expect(answer.statusCode).toBe(401);
  expect(answer.elapsedMs).toBeGreaterThanOrEqual(DISCOVERY_TIMEOUT_MS - 500);
  expect(answer.elapsedMs).toBeLessThan(DISCOVERY_DEADLINE_MS);
  expect(await s.entra.underLock(mark)).toEqual([]);
  expect(await s.probed(key)).toEqual([]);
});

// ---- J04

test.each([['key-set', 'resolution'], ['discovery', 'resolution'], ['key-set', 'admission'], ['discovery', 'admission']] as const)('J04 a %s fetch that stalls during %s: another replica obtains lock 590161 without waiting', async (endpoint, phase) => {
  const world = s.entra.world(), person = await s.person(), token = s.entra.token(world, person.oid), key = randomUUID();
  const path = endpoint === 'key-set' ? world.keysPath : world.discoveryPath;
  const mark = s.entra.mark();
  let hold: Hold;
  let request: ReturnType<typeof pending<{ statusCode: number }>>;

  if (phase === 'resolution') {
    hold = s.entra.hold(path, 'headers');
    request = pending(s.write(bearer(token), key));
  } else {
    const gate = s.pause(key);
    request = pending(s.write(bearer(token), key));
    await reached(gate.arrived, 'credential resolution');

    // What makes the recheck need this endpoint again: an expired key-set cache, or a discovery cache emptied by a failed discovery.
    if (endpoint === 'key-set') advanceClock(KEY_SET_CACHE_SECONDS + 1);
    else await s.entra.forgetDiscovery(world, token);
    hold = s.entra.hold(path, 'headers');
    gate.release();
  }

  const first = await Promise.race([hold.arrived.then(() => 'the fetch stalled' as const), request.promise.then(() => 'the request ended' as const)]);
  const during = await measured(s, `J04 ${endpoint} during ${phase}: ${first}`);
  hold.release();
  expect((await request.promise).statusCode).toBe(200);
  expectUnblocked(during);
  expect(await s.entra.underLock(mark)).toEqual([]);
  // During resolution the fetch is needed, so the stall is real. During admission no fetch is allowed at all.
  expect(first).toBe(phase === 'resolution' ? 'the fetch stalled' : 'the request ended');
  expect(await s.probed(key)).toEqual([`${key}-1`]);
});
