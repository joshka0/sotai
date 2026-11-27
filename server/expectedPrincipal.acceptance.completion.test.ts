import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { z } from 'zod';
import { principalServer } from './expectedPrincipal.acceptance.steps.js';
import { latch, external, sessionCredential } from './expectedPrincipal.acceptance.credential.steps.js';
import * as db from './db/pool.js';
import * as store from './authorization/store.js';
import { afterWriteCommit } from './db/afterWriteCommit.js';
const publications = new Set<string>(), pending = new Map<string, Promise<unknown>>(), activeAfterEnd = new Map<string, boolean>();
const gates = new Map<string, ReturnType<typeof latch>>();
let f: Awaited<ReturnType<typeof principalServer>>;
beforeAll(async () => {
  f = await principalServer(scope => scope.post('/api/credential-completion', async request => {
    const { key, mode } = z.object({ key: z.string(), mode: z.enum(['swallowed', 'commit', 'rollback']) }).parse(request.body);
    const identity = request.identity; if (!identity) throw new Error('completion fixture has no identity');
    const write = (suffix: string) => db.query('INSERT INTO expected_principal_probe(actor,body) VALUES($1,$2)', [identity.user.id, `${key}-${suffix}`]);
    if (mode === 'swallowed') {
      await db.withTransaction(async client => {
        await write('rolled-back'); afterWriteCommit(() => { publications.add(key); });
        try { await client.query('SELECT 1/0'); } catch { /* PostgreSQL now rejects this transaction's COMMIT. */ }
      });
      return { applied: true };
    }
    const rollback = new Error('completion rollback fixture');
    try {
      await store.transaction(async () => {
        await write('first'); const gate = gates.get(key); if (!gate) throw new Error('missing completion gate');
        const work = (async () => {
          await gate.promise; activeAfterEnd.set(key, db.activeTransactionClient() !== undefined);
          await store.transaction(() => write('later').then(() => undefined));
        })(); pending.set(key, work.catch(error => error));
        if (mode === 'rollback') throw rollback;
      });
    } catch (error) { if (error !== rollback) throw error; }
    return { scheduled: true };
  }));
}, 60_000);
afterEach(() => { for (const gate of gates.values()) gate.release(); gates.clear(); });
afterAll(async () => { await Promise.all(pending.values()); await f?.close(); });
const rows = (key: string) => db.query<{ body: string }>('SELECT body FROM expected_principal_probe WHERE body LIKE $1 ORDER BY body', [`${key}-%`]);
test('EP-84 PostgreSQL ROLLBACK as the COMMIT answer rejects without publishing callbacks', async () => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID();
  const response = await f.app.inject({ method: 'POST', url: '/api/credential-completion', headers: credential.headers, payload: { key, mode: 'swallowed' } });
  expect(response.statusCode).toBeGreaterThanOrEqual(400); expect(publications.has(key)).toBe(false); expect(await rows(key)).toEqual([]);
  expect((await external('SELECT 1 AS alive')).rows).toEqual([{ alive: 1 }]);
});
test.each([['commit', true], ['rollback', true], ['commit', false], ['rollback', false]] as const)('EP-85 deferred scope after %s expires; revoked=%s', async (mode, revoked) => {
  const credential = await sessionCredential(f.a), key = crypto.randomUUID(), gate = latch(); gates.set(key, gate);
  const response = await f.app.inject({ method: 'POST', url: '/api/credential-completion', headers: credential.headers, payload: { key, mode } }); expect(response.statusCode).toBe(200);
  if (revoked) await credential.revoke(); gate.release(); const outcome = await pending.get(key);
  expect(activeAfterEnd.get(key)).toBe(false);
  if (revoked) expect(outcome).toMatchObject({ status: 401 }); else expect(outcome).toBeUndefined();
  const expected = [...(mode === 'commit' ? [{ body: `${key}-first` }] : []), ...(!revoked ? [{ body: `${key}-later` }] : [])]; expect(await rows(key)).toEqual(expected);
});
