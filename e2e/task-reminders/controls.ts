import assert from 'node:assert/strict';
import { randomUUID, generateKeyPairSync } from 'node:crypto';
import { Client } from 'pg';
import { exportJWK, SignJWT } from 'jose';
import { z } from 'zod';
import { FakeAgent, type Event, type Outcome } from './fake.ts';
import { retryOracle, scanLockOracle, exclusiveRequests, tokenOracle, type Row } from './oracles.ts';
import { Stack, until, audience, instant } from './stack.ts';

export async function controls(stack: Stack, fake: FakeAgent) {
  const results: { id: string; name: string; status: 'PASS'; evidence: unknown }[] = [];
  const record = (id: string, name: string, evidence: unknown) => results.push({ id, name, status: 'PASS', evidence });
  const a = new Client({ connectionString: stack.databaseUrl() }); const b = new Client({ connectionString: stack.databaseUrl() });
  await a.connect(); await b.connect();

  try {
    const key = 8473902;
    assert.equal((await a.query('SELECT pg_try_advisory_lock($1) AS held', [key])).rows[0].held, true);
    assert.equal((await b.query('SELECT pg_try_advisory_lock($1) AS held', [key])).rows[0].held, false);
    scanLockOracle(1, 1);

    for (const [holders, readers] of [[0, 0], [2, 2], [1, 2]]) assert.throws(() => scanLockOracle(holders, readers), assert.AssertionError);
    await a.query('SELECT pg_advisory_unlock($1)', [key]);
    assert.equal((await b.query('SELECT pg_try_advisory_lock($1) AS held', [key])).rows[0].held, true);
    await b.query('SELECT pg_advisory_unlock($1)', [key]);
    record('FIXTURE.O02', 'real PostgreSQL exclusion and lock oracle reject missing/parallel scans', { lockAcquired: true, secondRefused: true, acquiredAfterRelease: true, badSnapshotsRejected: 3 });
  } finally { await a.end(); await b.end(); }

  const now = Date.parse(instant); const id = randomUUID();
  const before: Row = { id, page_id: 'invented-task', user_id: randomUUID(), due_date: '2026-11-04', status: 'pending', attempts: 0, next_attempt_at: new Date(now), created_at: new Date(now), settled_at: null, claim_id: null };
  const good: Row = { ...before, attempts: 1, next_attempt_at: new Date(now + 120000) };
  retryOracle(before, good, now);
  const wrong: Row[] = [{ ...good, id: randomUUID() }, { ...good, status: 'delivered' }, { ...good, attempts: 0 }, { ...good, settled_at: new Date(now) }, { ...good, next_attempt_at: new Date(now) }];

  for (const row of wrong) assert.throws(() => retryOracle(before, row, now), assert.AssertionError);
  record('FIXTURE.W02', 'retry oracle accepts valid transition and rejects five plausible failures', { wrongId: true, prematureSettlement: true, missingAttempt: true, settledTimestamp: true, missingBackoff: true });

  const event: Event = { id, kind: 'task_due', due: '2026-11-04', user: { id: before.user_id, entraOid: null }, page: { id: 'invented-task', title: 'Invented fixture task', url: 'https://sotai.example/s/specimens/p/invented-task' } };
  const post = (events = [event], signal?: AbortSignal) => fetch(`${fake.url}/api/sotai/events`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer invented-control' }, body: JSON.stringify({ events }), signal });

  for (const outcome of ['delivered', 'no_chat', 'retry', 'missing', '5xx'] satisfies Outcome[]) {
    fake.plan(outcome); const response = await post(); const body: unknown = await response.json();
    assert.equal(response.status, outcome === '5xx' ? 503 : 200);

    if (outcome !== '5xx') assert.deepEqual(body, { results: outcome === 'missing' ? {} : { [id]: outcome } });
  }

  const second = { ...event, id: randomUUID() };
  fake.plan('delivered', undefined, { [second.id]: 'no_chat' });
  assert.deepEqual(await (await post([event, second])).json(), { results: { [id]: 'delivered', [second.id]: 'no_chat' } });
  const start = fake.requests.length; fake.plan('delivered', 'control-hold');
  const pending = post(); void pending.catch(() => undefined);
  await until(() => fake.requests.length > start, 'held fake request');
  assert.equal(fake.requests[start].active, true); exclusiveRequests([fake.requests[start]]);
  assert.throws(() => exclusiveRequests([fake.requests[start], fake.requests[start]]), assert.AssertionError);
  fake.release('control-hold'); assert.equal((await pending).status, 200);
  fake.plan('timeout'); const abort = new AbortController(); const timeout = post([event], abort.signal); void timeout.catch(() => undefined);
  await until(() => fake.requests.length === start + 2, 'timeout request accepted'); abort.abort(); await assert.rejects(timeout);
  await until(() => !fake.requests.at(-1)?.active, 'timeout client closed'); assert.deepEqual(fake.errors, []);
  record('FIXTURE.service', 'all reply modes, per-event mix, hold/release, overlap rejection and timeout abort', { modes: ['delivered', 'no_chat', 'retry', 'missing', '5xx', 'timeout'], mixedBatch: true, heldUntilRelease: true, duplicateInFlightRejected: true });
  fake.reset();

  const pair = generateKeyPairSync('ed25519'); const other = generateKeyPairSync('ed25519');
  const publicKey = { ...await exportJWK(pair.publicKey), kid: 'fixture-key', alg: 'EdDSA', use: 'sig' };
  const jwks = { keys: [publicKey] };
  const mint = (claims: Record<string, unknown> = {}, typ = 'sotai-events+jwt', privateKey = pair.privateKey) => new SignJWT({ iss: 'https://sotai.example', aud: audience, exp: now / 1000 + 60, ...claims }).setProtectedHeader({ alg: 'EdDSA', typ, kid: 'fixture-key' }).sign(privateKey);
  await tokenOracle(await mint(), jwks, 'https://sotai.example', audience, now);
  const invalid = [await mint({}, 'sotai-run+jwt'), await mint({ aud: 'urn:example:wrong' }), await mint({ exp: now / 1000 - 1 }), await mint({ exp: now / 1000 + 120 }), await mint({ sub: 'invented-user' }), await mint({ run: 'invented-run' }), await mint({ scp: 'read' }), await mint({}, 'sotai-events+jwt', other.privateKey)];

  for (const token of invalid) await assert.rejects(tokenOracle(token, jwks, 'https://sotai.example', audience, now));
  record('FIXTURE.W08', 'signed token positive control and eight claim/signature mutations', { goodVerified: true, wrongType: true, wrongAudience: true, expired: true, wrongLifetime: true, forbiddenSubject: true, forbiddenRun: true, forbiddenScope: true, badSignature: true });

  const instance = stack.live()[0]; assert.ok(instance);
  const probe = z.object({ date: z.string(), sql: z.string(), default: z.string() });
  await stack.clock('2026-11-04T06:59:59Z');
  assert.deepEqual(probe.parse(await stack.command(instance, 'probe')), { date: '2026-11-04T06:59:59.000Z', sql: '2026-11-04T06:59:59.000Z', default: '2026-11-04T06:59:59.000Z' });
  await stack.clock(instant);
  assert.deepEqual(probe.parse(await stack.command(instance, 'probe')), { date: instant, sql: instant, default: instant });
  record('FIXTURE.clock', 'preload controls JavaScript, SQL and existing defaults across 09:00 boundary', { before: '2026-11-04T06:59:59Z', at: instant, zone: 'Europe/Helsinki' });

  return results;
}
