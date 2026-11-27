import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import type { PoolClient } from 'pg';

const { principalServer } = await import('./expectedPrincipal.acceptance.steps.js');

const { external, oauthCredential } = await import('./expectedPrincipal.acceptance.credential.steps.js');

const store = await import('./authorization/store.js');

let f: Awaited<ReturnType<typeof principalServer>>;

const locks: PoolClient[] = [];

const { getPool } = await import('./db/pool.js');

const operations: Promise<unknown>[] = [];

async function reached(name: string, promise: Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_r, reject) => {
        timer = setTimeout(() => reject(new Error(`OAuth fixture await: ${name}`)), 2500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

beforeAll(async () => {
  f = await principalServer();
}, 60_000);

afterEach(async () => {
  for (const client of locks.splice(0)) {
    await client.query('ROLLBACK');
    client.release();
  }

  await reached('completed request cleanup', Promise.all(operations.splice(0)));
});

afterAll(async () => {
  await f?.close();
});

async function registrations() {
  const ids = (await external("SELECT count(*)::int AS count FROM authorization_ids WHERE kind='agent'")).rows;
  const log = (await external('SELECT count(*)::int AS count FROM authorization_log')).rows;

  return { ids, log };
}

const invoke = (headers: Record<string, string>) =>
  f.app
    .inject({
      method: 'POST',
      url: '/mcp',
      headers,
      payload: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'sotai_create_page', arguments: { space: f.space, parentPath: '', title: 'First-use OAuth intent' } },
      },
    })
    .then((response) => response);

test.each(['revoke', 'grant', 'client', 'replacement'] as const)(
  'EP-86 first-use OAuth %s before registration creates no agent or domain write',
  async (change) => {
    const credential = await oauthCredential(f.a, f.sb.cookie, { register: false }),
      lock = await getPool().connect();

    locks.push(lock);
    await lock.query('BEGIN');
    await lock.query('SELECT pg_advisory_xact_lock($1,0)', [store.AUTHORIZATION_QUEUE_NAMESPACE]);

    const before = await registrations(),
      domain = await f.counts(),
      operation = invoke(credential.headers);

    operations.push(operation);
    await expect
      .poll(
        async () =>
          Number(
            (
              await external("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid=$1::oid AND objid=0 AND NOT granted", [
                store.AUTHORIZATION_QUEUE_NAMESPACE,
              ])
            ).rows[0].count,
          ),
        { timeout: 2500 },
      )
      .toBeGreaterThan(0);

    if (change === 'replacement') {
      await credential.changes.grant();
      await external('INSERT INTO oauth_consents(client_id,user_id,scopes,created_at,updated_at) VALUES($1,$2,$3,now(),now())', [
        credential.client,
        f.a.id,
        JSON.stringify(['read', 'write']),
      ]);
    } else await credential.changes[change]();
    await lock.query('COMMIT');
    locks.splice(locks.indexOf(lock), 1);
    lock.release();
    const response = await operation;
    expect.soft(response.statusCode).toBe(401);
    expect.soft(response.headers['www-authenticate']).toContain('Bearer resource_metadata=');
    expect.soft(await registrations()).toEqual(before);
    expect(await f.counts()).toEqual(domain);
  },
);

test('EP-86 matching valid first-use OAuth registers once and keeps its existing authority', async () => {
  const credential = await oauthCredential(f.a, f.sb.cookie, { register: false }),
    before = await registrations();

  const first = await invoke(credential.headers);
  expect(first.statusCode).toBe(200);
  expect(first.body).not.toContain('"isError":true');
  const after = await registrations();
  expect(after.ids[0].count).toBe(before.ids[0].count + 1);
  const second = await invoke(credential.headers);
  expect(second.statusCode).toBe(200);
  expect(second.body).not.toContain('"isError":true');
  expect((await registrations()).ids).toEqual(after.ids);
});
