import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import { z } from 'zod';
import type { Identity } from './auth/identity.js';
import type { PoolClient } from 'pg';
import type { Db } from './db/pool.js';
const hooks = vi.hoisted(() => ({
  queued: null as null | (() => void), afterResolution: null as null | ((identity: Identity) => Promise<void>),
  checks: [] as { credential: string; client?: PoolClient }[], failCheck: false,
}));
vi.mock('./authorization/store.js', async original => {
  const actual = await original<typeof import('./authorization/store.js')>();
  return { ...actual, transaction: <A>(fn: () => Promise<A>) => { const signal = hooks.queued; hooks.queued = null; const result = actual.transaction(fn); signal?.(); return result; } };
});
vi.mock('./auth/identity.js', async original => {
  const actual = await original<typeof import('./auth/identity.js')>();
  return { ...actual,
    resolveIdentity: async (...args: Parameters<typeof actual.resolveIdentity>) => { const identity = await actual.resolveIdentity(...args); if (identity && hooks.afterResolution) { const hook = hooks.afterResolution; hooks.afterResolution = null; await hook(identity); } return identity; },
    credentialHolds: async (...args: Parameters<typeof actual.credentialHolds>) => {
      const { activeTransactionClient } = await import('./db/pool.js'); hooks.checks.push({ credential: args[1].credentialId, client: args[3] ?? activeTransactionClient() });
      if (hooks.failCheck) throw new Error('Credential check fixture failure'); return actual.credentialHolds(...args);
    },
  };
});
const { principalServer } = await import('./expectedPrincipal.acceptance.steps.js');
const db = await import('./db/pool.js'), store = await import('./authorization/store.js');
const { latch, external, sessionCredential, personalCredential, oauthCredential } = await import('./expectedPrincipal.acceptance.credential.steps.js');
const { HttpError } = await import('./errors.js');
const { createPersonalToken } = await import('./auth/tokens.js');
type Pause = { arrived: ReturnType<typeof latch>; release: ReturnType<typeof latch> };
const pauses = new Map<string, Pause>(), deferred = new Map<string, Promise<unknown>>();
const observations = new Map<string, { before: number; after: number; sameClient: boolean; admissionClientSame: boolean }>();
const body = z.object({ key: z.string(), mode: z.enum(['queued', 'plain', 'raw', 'select-write', 'nested', 'nested-plain', 'long', 'successive', 'deferred', 'rollback', 'self-revoke']) });
let f: Awaited<ReturnType<typeof principalServer>>;
function pause(key: string) { const item = { arrived: latch(), release: latch() }; pauses.set(key, item); return item; }
async function wait(key: string) { const item = pauses.get(key); if (item) { item.arrived.release(); await item.release.promise; } }
beforeAll(async () => {
  f = await principalServer(scope => {
  scope.get('/api/credential-read', async request => {
    const { mode } = z.object({ mode: z.enum(['select', 'with', 'transaction', 'function', 'with-write']) }).parse(request.query);
    const select = "SELECT 1 AS value,current_setting('transaction_read_only') AS read_only";
    if (mode === 'transaction') return (await db.withReadTransaction(client => client.query(select))).rows;
    if (mode === 'with') return db.query("WITH input AS (SELECT 1 AS value) SELECT value,current_setting('transaction_read_only') AS read_only FROM input");
    if (mode === 'function') return db.query("SELECT credential_probe_write('read-only','read-function')");
    if (mode === 'with-write') return db.query("WITH inserted AS (INSERT INTO expected_principal_probe(actor,body) VALUES('read-only','read-cte') RETURNING id) SELECT * FROM inserted");
    return db.query(select);
  });
  scope.post('/api/credential-probe', async request => {
    const { key, mode } = body.parse(request.body); const identity = request.identity;
    if (!identity) throw new Error('credential fixture has no resolved identity');
    const allocate = async (suffix = '1') => { await db.query('INSERT INTO expected_principal_probe(actor,body) VALUES($1,$2)', [identity.user.id, `${key}-${suffix}`]); };
    if (mode === 'deferred') {
      const work = (async () => { await wait(key); await db.withTransaction(() => allocate()); })(); deferred.set(key, work.catch(error => error)); return { scheduled: true };
    }
    if (mode !== 'long' && mode !== 'successive') await wait(key);
    if (mode === 'raw') await allocate();
    else if (mode === 'select-write') await db.query('SELECT credential_probe_write($1,$2)', [identity.user.id, `${key}-1`]);
    else if (mode === 'queued') await store.transaction(() => allocate());
    else if (mode === 'nested' || mode === 'nested-plain') {
      const writes = async (client: PoolClient) => {
        const before = hooks.checks.length;
        const helper = async (transaction: Db, suffix: string) => {
          await transaction.query('INSERT INTO expected_principal_probe(actor,body) VALUES($1,$2)', [identity.user.id, `${key}-${suffix}`]);
        };
        await helper(client, '1');
        await helper(client, '2');
        observations.set(key, { before, after: hooks.checks.length, sameClient: db.activeTransactionClient() === client, admissionClientSame: hooks.checks.at(-1)?.client === client });
      };
      if (mode === 'nested') await store.transaction(() => writes(store.transactionDb()));
      else await db.withTransaction(writes);
    }
    else {
      await db.withTransaction(async () => {
        if (mode === 'long') await wait(key);
        if (mode === 'self-revoke') await db.query('DELETE FROM sessions WHERE token=$1', [identity.credentialId]);
        await allocate(); if (mode === 'rollback') throw new HttpError(409, 'fixture rollback');
      });
      if (mode === 'successive' || mode === 'self-revoke') { await wait(key); await db.withTransaction(() => allocate('2')); }
    }
    return { applied: true };
  }); });
  await external('CREATE FUNCTION credential_probe_write(text,text) RETURNS integer LANGUAGE sql AS $$ INSERT INTO expected_principal_probe(actor,body) VALUES($1,$2) RETURNING id $$');
}, 60_000);
afterEach(() => { for (const item of pauses.values()) item.release.release(); pauses.clear(); hooks.queued = null; hooks.afterResolution = null; hooks.failCheck = false; hooks.checks = []; });
afterAll(async () => { await Promise.all(deferred.values()); await f?.close(); });
const send = (headers: Record<string, string>, key: string, mode: z.infer<typeof body>['mode'] = 'queued') => f.app.inject({ method: 'POST', url: '/api/credential-probe', headers, payload: { key, mode } }).then(response => response);
const rows = async (key: string) => db.query<{ body: string }>('SELECT body FROM expected_principal_probe WHERE body LIKE $1 ORDER BY body', [`${key}-%`]);
async function reached(promise: Promise<void>, name: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { await Promise.race([promise, new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error(`Fixture did not reach ${name}`)), 5000); })]); }
  finally { clearTimeout(timer); }
}
const sequence = async () => (await external('SELECT last_value::text,is_called FROM expected_principal_probe_id_seq')).rows;

test('EP-66 a session revoked after principal resolution but before queue admission allocates nothing', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), blockerKey = `blocker-${key}`, gate = pause(blockerKey);
  const blocker = store.transaction(() => wait(blockerKey)); await reached(gate.arrived.promise, 'blocker');
  const queued = latch(); hooks.queued = queued.release; const before = await f.counts(), ids = await sequence(); const operation = send(credential.headers, key); await reached(queued.promise, 'authorization queue');
  await credential.revoke(); gate.release.release(); await blocker; const result = await operation;
  expect(result.statusCode).toBe(401); expect(await f.counts()).toEqual(before); expect(await sequence()).toEqual(ids);
});

test.each(['queued', 'plain', 'raw'] as const)('EP-66/73 a captured session cannot bypass the common %s write boundary', async mode => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key); const before = await f.counts(), ids = await sequence();
  const operation = send(credential.headers, key, mode); await reached(gate.arrived.promise, 'handler'); await credential.revoke(); gate.release.release(); const result = await operation;
  expect(result.statusCode).toBe(401); expect(await f.counts()).toEqual(before); expect(await sequence()).toEqual(ids);
});

test('EP-67 admission before revocation permits a long transaction to commit', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key); const operation = send(credential.headers, key, 'long');
  await reached(gate.arrived.promise, 'handler'); await credential.revoke(); gate.release.release(); expect((await operation).statusCode).toBe(200); expect(await rows(key)).toEqual([{ body: `${key}-1` }]);
});
test('EP-67/71 each successive transaction rechecks after an admitted predecessor commits', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key); const operation = send(credential.headers, key, 'successive');
  await reached(gate.arrived.promise, 'handler'); expect(await rows(key)).toEqual([{ body: `${key}-1` }]); await credential.revoke(); gate.release.release();
  expect((await operation).statusCode).toBe(401); expect(await rows(key)).toEqual([{ body: `${key}-1` }]);
});
test('EP-70 a new session for A does not rescue A queued request with the revoked old session', async () => {
  const old = await sessionCredential(f.a), replacement = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key);
  const operation = send(old.headers, key); await reached(gate.arrived.promise, 'handler'); await old.revoke(); gate.release.release(); expect((await operation).statusCode).toBe(401);
  expect(await rows(key)).toEqual([]); expect((await send(replacement.headers, key)).statusCode).toBe(200); expect(await rows(key)).toHaveLength(1);
});
test.each(['nested', 'nested-plain'] as const)('EP-71 %s explicit-client helpers use one admission and the same transaction client', async mode => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(); hooks.checks = [];
  expect((await send(credential.headers, key, mode)).statusCode).toBe(200); const observation = observations.get(key);
  expect(observation).toMatchObject({ sameClient: true, admissionClientSame: true }); expect(observation?.after).toBe(observation?.before);
  const checks = hooks.checks.filter(check => check.credential === credential.token); expect(checks).toHaveLength(1); expect(checks[0].client).toBeDefined(); expect(await rows(key)).toHaveLength(2);
});
test.each([false, true])('EP-72 interleaved request contexts keep distinct credentials; same user=%s', async sameUser => {
  const first = await sessionCredential(f.a), second = await sessionCredential(sameUser ? f.a : f.b), ka = crypto.randomUUID(), kb = crypto.randomUUID(), ga = pause(ka), gb = pause(kb);
  const a = send(first.headers, ka), b = send(second.headers, kb); await Promise.all([reached(ga.arrived.promise, 'first handler'), reached(gb.arrived.promise, 'second handler')]); await first.revoke(); ga.release.release(); gb.release.release();
  expect((await a).statusCode).toBe(401); expect((await b).statusCode).toBe(200); expect(await rows(ka)).toEqual([]); expect(await rows(kb)).toHaveLength(1);
});
test('EP-75 deferred request work rechecks the original credential after its response ends', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key); expect((await send(credential.headers, key, 'deferred')).statusCode).toBe(200);
  await reached(gate.arrived.promise, 'handler'); await credential.revoke(); gate.release.release(); expect(await deferred.get(key)).toMatchObject({ status: 401 }); expect(await rows(key)).toEqual([]);
});
test('EP-76 a credential-check exception occurs before domain allocation', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), before = await f.counts(), ids = await sequence(); hooks.failCheck = true;
  expect((await send(credential.headers, key)).statusCode).toBeGreaterThanOrEqual(400); expect(await f.counts()).toEqual(before); expect(await sequence()).toEqual(ids);
});
test('EP-76 an admitted transaction rollback publishes no row', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), before = await f.counts(); expect((await send(credential.headers, key, 'rollback')).statusCode).toBe(409); expect(await f.counts()).toEqual(before);
});
test('EP-77 valid self-revocation commits once and its next transaction refuses', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(); expect((await send(credential.headers, key, 'self-revoke')).statusCode).toBe(401);
  expect(await rows(key)).toEqual([{ body: `${key}-1` }]); expect((await external('SELECT 1 FROM sessions WHERE token=$1', [credential.token])).rows).toEqual([]);
});
test('EP-73 internal work without a request retains its existing authority', async () => {
  const before = hooks.checks.length; await db.withTransaction(() => db.query('INSERT INTO expected_principal_probe(actor,body) VALUES($1,$2)', ['internal', 'internal-fixture'])); expect(hooks.checks).toHaveLength(before);
});
test.each(['revoke', 'disable', 'expire', 'narrow', 'kernel'] as const)('EP-68 PAT %s after resolution cannot borrow the cookie or another token', async change => {
  const credential = await personalCredential(f.b, f.sa.cookie), key = crypto.randomUUID(), gate = pause(key), before = await f.counts(), ids = await sequence();
  const operation = send(credential.headers, key); await reached(gate.arrived.promise, 'handler'); await credential.changes[change](); gate.release.release(); expect((await operation).statusCode).toBe(401);
  expect(await f.counts()).toEqual(before); expect(await sequence()).toEqual(ids);
});
test.each(['revoke', 'expire', 'grant', 'client', 'narrow', 'audience'] as const)('EP-69/74 OAuth %s after resolution refuses the actual MCP create before allocation', async change => {
  const credential = await oauthCredential(f.a, f.sb.cookie), key = crypto.randomUUID(), gate = pause(key); hooks.afterResolution = () => wait(key);
  const before = await f.counts(); const operation = f.app.inject({ method: 'POST', url: '/mcp', headers: credential.headers, payload: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'sotai_create_page', arguments: { space: f.space, parentPath: '', title: 'Queued OAuth intent' } } } }).then(response => response);
  await reached(gate.arrived.promise, 'OAuth resolution'); await credential.changes[change](); gate.release.release(); const result = await operation;
  expect(result.statusCode >= 400 || result.body.includes('"isError":true')).toBe(true); expect(await f.counts()).toEqual(before);
});


test('EP-74 Better Auth rechecks a captured session before its outside-scope write', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key); hooks.afterResolution = () => wait(key);
  const before = await f.counts(); const operation = f.app.inject({ method: 'POST', url: '/api/auth/sign-out', headers: { ...credential.headers, origin: 'http://localhost:3000' }, payload: {} }).then(response => response);
  await reached(gate.arrived.promise, 'Better Auth resolution'); await credential.revoke(); gate.release.release();
  expect((await operation).statusCode).toBe(401); expect(await f.counts()).toEqual(before);
});
test('EP-77 the actual Better Auth self sign-out can commit without a route bypass', async () => {
  const credential = await sessionCredential(f.a); const result = await f.app.inject({ method: 'POST', url: '/api/auth/sign-out', headers: { ...credential.headers, origin: 'http://localhost:3000' }, payload: {} });
  expect(result.statusCode).toBe(200); expect((await external('SELECT 1 FROM sessions WHERE token=$1', [credential.token])).rows).toEqual([]);
});


test('EP-73 a SELECT spelling cannot hide a SQL-function write from the common boundary', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = pause(key), before = await f.counts(), ids = await sequence();
  const operation = send(credential.headers, key, 'select-write'); await reached(gate.arrived.promise, 'SQL function handler'); await credential.revoke(); gate.release.release();
  expect((await operation).statusCode).toBeGreaterThanOrEqual(400); expect(await f.counts()).toEqual(before); expect(await sequence()).toEqual(ids);
});


test.each(['select', 'with', 'transaction'])('EP-79 read-only PAT keeps %s access under PostgreSQL READ ONLY', async mode => {
  const token = await createPersonalToken(f.a.id, 'Read-only fixture', ['read']);
  const result = await f.app.inject({ method: 'GET', url: `/api/credential-read?mode=${mode}`, headers: { authorization: `Bearer ${token.token}`, cookie: f.sb.cookie } });
  expect(result.statusCode).toBe(200); expect(result.json()).toEqual([{ value: 1, read_only: 'on' }]);
});
test.each(['function', 'with-write'])('EP-79 PostgreSQL READ ONLY blocks %s side effects before allocation', async mode => {
  const token = await createPersonalToken(f.a.id, 'Read-only fixture', ['read']), before = await f.counts(), ids = await sequence();
  const result = await f.app.inject({ method: 'GET', url: `/api/credential-read?mode=${mode}`, headers: { authorization: `Bearer ${token.token}` } });
  expect(result.statusCode).toBeGreaterThanOrEqual(400); expect(await f.counts()).toEqual(before); expect(await sequence()).toEqual(ids);
});
