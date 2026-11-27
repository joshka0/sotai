// Admin Activity gate, retention and persistence cases of FAILURE-LIST.md (R01-R08): the real server on a real
// database, started more than once. The clock is the real one: seeded ages keep 15 minutes of margin to the
// cutoff, so a wrong period (364 or 366 days, a calendar year, a trash setting) fails and a slow start does not.
// The server runs under TZ=America/Los_Angeles (harness.ts), so a cutoff built from local time is also wrong.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from '@playwright/test';
import { Stack, until } from './harness.ts';
import { World, type Person } from './world.ts';
import { BASE_REF, ROOT } from './env.ts';

const stack = new Stack('retention');

const w = new World(stack);

const DAY = 86_400_000;

const MIN = 60_000;

let admin2: Person;

let viewer: Person;

const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });

const idsOf = async (action: string) => (await stack.sql<{ id: string }>(`SELECT id::text AS id FROM audit_log WHERE action = $1 ORDER BY id`, [action])).map((r) => r.id);

test.afterAll(async () => {
  await stack.sql('DROP TRIGGER IF EXISTS gate_block_audit_delete ON audit_log').catch(() => undefined);
  await stack.close();
});

/** An empty database, a running server and its first admin. Each test starts from here, so one failure hides no other. */
async function freshInstance() {
  await stack.resetDatabase();
  await stack.startServer();
  await w.bootstrap();
}

test('[R06] a database at the pre-feature migrations upgrades with every audit row intact, adds its own migration and edits no older file', async () => {
  test.setTimeout(900_000);
  const changes = git('diff', '--name-status', BASE_REF, '--', 'db/migrations').trim().split('\n').filter(Boolean);
  const edited = changes.filter((line) => !line.startsWith('A\t'));
  assert.deepEqual(edited, [], 'an existing migration file was modified, renamed or deleted');
  const added = changes.map((line) => line.split('\t')[1]!.replace('db/migrations/', ''));
  assert.ok(added.length >= 1, 'the feature adds a migration for its audit_log indexes');

  // The "existing database": exactly the migrations of the base commit, applied as server/db/migrate.ts applies them.
  await stack.resetDatabase();
  const baseline = git('ls-tree', '-r', '--name-only', BASE_REF, 'db/migrations').trim().split('\n').filter((f) => f.endsWith('.sql')).sort();
  await stack.sql('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');

  for (const file of baseline) {
    const client = await stack.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(git('show', `${BASE_REF}:${file}`));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file.replace('db/migrations/', '')]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }

  const now = Date.now();
  await stack.auditMany(Array.from({ length: 300 }, (_, i) => ({ actorId: null, action: `gate.r06.${i % 7}`, target: i % 3 ? `t${i}` : null, meta: i % 2 ? { i } : null, at: new Date(now - i * 3600_000) })));
  const fingerprint = async () => (await stack.sql<{ n: string; h: string }>(`SELECT count(*)::text AS n, md5(string_agg(concat_ws('|', id, actor_id, action, target, meta::text, at), ';' ORDER BY id)) AS h FROM audit_log`))[0]!;
  const before = await fingerprint();
  assert.equal(before.n, '300');

  await stack.startServer();
  assert.deepEqual(await fingerprint(), before, 'the upgrade lost or changed audit rows');
  const applied = (await stack.sql<{ name: string }>('SELECT name FROM schema_migrations')).map((r) => r.name);

  for (const file of added) assert.ok(applied.includes(file), `${file} was not applied to the existing database`);
  await stack.stopServer();
});

test('[R07] audit_log has an index on its timestamp and one on actor then timestamp, and the list and cleanup queries use them', async () => {
  test.setTimeout(900_000);
  await freshInstance();
  viewer = await w.person('retviewer');
  admin2 = await w.otherAdmin('retadmin');

  const indexes = await stack.sql<{ name: string; cols: string[] }>(`
    SELECT i.relname::text AS name, array_agg(a.attname::text ORDER BY k.ord) AS cols -- ::text: node-postgres returns a name[] as the string '{at,id}'
    FROM pg_index ix JOIN pg_class t ON t.oid = ix.indrelid JOIN pg_class i ON i.oid = ix.indexrelid
    JOIN LATERAL unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord) ON true
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum
    WHERE t.relname = 'audit_log' AND ix.indpred IS NULL AND ix.indisvalid GROUP BY i.relname`);

  assert.ok(indexes.some((i) => i.cols[0] === 'at'), `no index on audit_log that starts with at: ${JSON.stringify(indexes)}`);
  assert.ok(indexes.some((i) => i.cols[0] === 'actor_id' && i.cols[1] === 'at'), `no index on audit_log (actor_id, at): ${JSON.stringify(indexes)}`);

  // 40 000 rows over two years and four actors: the planner must find an index even when it is told to avoid a sequential scan.
  await stack.sql(`INSERT INTO audit_log (actor_id, action, target, at)
    SELECT (ARRAY[$1, $2, $3, NULL]::uuid[])[1 + (g % 4)], 'gate.r07', 't' || g, now() - (g * interval '1 minute' * 26) FROM generate_series(1, 40000) g`, [w.admin.id, viewer.id, admin2.id]);
  await stack.sql('ANALYZE audit_log');
  const client = await stack.pool.connect();

  try {
    await client.query('SET enable_seqscan = off');
    const plan = async (sql: string, values: unknown[] = []) => (await client.query(`EXPLAIN ${sql}`, values)).rows.map((r) => r['QUERY PLAN']).join('\n');

    const queries: [string, string, unknown[]][] = [
      ['newest rows', 'SELECT id FROM audit_log ORDER BY at DESC, id DESC LIMIT 50', []],
      ['rows of one actor', 'SELECT id FROM audit_log WHERE actor_id = $1 ORDER BY at DESC, id DESC LIMIT 50', [viewer.id]],
      ['rows of one day', `SELECT id FROM audit_log WHERE at >= '2026-01-10' AND at < '2026-01-11' ORDER BY at DESC, id DESC LIMIT 50`, []],
      ['retention delete', `DELETE FROM audit_log WHERE at < now() - interval '365 days'`, []],
    ];

    for (const [name, sql, values] of queries) {
      const text = await plan(sql, values);
      assert.ok(!/Seq Scan on audit_log/.test(text), `${name} cannot use an index:\n${text}`);
    }
  } finally {
    await client.query('RESET enable_seqscan');
    client.release();
  }

  await stack.sql(`DELETE FROM audit_log WHERE action = 'gate.r07'`);
  await stack.stopServer();
});

test('[R01] [R02] [R04] startup deletes audit rows older than 365 days with no Activity visit, keeps the rest, and touches no other table', async () => {
  test.setTimeout(900_000);
  await freshInstance();
  viewer = await w.person('retviewer');
  // An administrator-adjustable period elsewhere must not shorten the audit retention.
  w.ok(await w.setup('/api/trash/settings', 'PUT', { retentionDays: 7 }, { cookie: w.admin.cookie }), 'set the trash retention to 7 days');
  await stack.stopServer();

  const now = Date.now();
  const expired = [now - 365 * DAY - 15 * MIN, now - 366 * DAY, now - 400 * DAY, now - 730 * DAY];
  const kept = [now - 365 * DAY + 15 * MIN, now - 364 * DAY, now - 200 * DAY, now - 30 * DAY, now - DAY, now];
  await stack.auditMany(expired.map((t, i) => ({ actorId: i % 2 ? viewer.id : null, action: 'gate.r.expired', target: `e${i}`, at: new Date(t) })));
  await stack.auditMany(kept.map((t, i) => ({ actorId: i % 2 ? viewer.id : w.admin.id, action: 'gate.r.keep', target: `k${i}`, at: new Date(t) })));
  const tables = ['users', 'spaces', 'pages_index', 'space_members', 'trash_items', 'page_versions', 'api_keys', 'trash_settings'];
  const counts = async () => Promise.all(tables.map((t) => stack.tableCount(t)));
  const beforeCounts = await counts();
  const keptIds = await idsOf('gate.r.keep');
  assert.equal((await idsOf('gate.r.expired')).length, 4);

  await stack.startServer();
  // No request to the Activity route is made: only the database is read.
  await until(async () => (await idsOf('gate.r.expired')).length === 0, 90_000, 'expired audit rows are still there after startup');
  assert.deepEqual(await idsOf('gate.r.keep'), keptIds, 'a row inside the 365-day window was deleted (the cutoff is fixed, whatever the trash retention says)');
  assert.deepEqual(await counts(), beforeCounts, 'cleanup changed a table other than audit_log');
});

test('[R08] a restart keeps audit rows and the Activity list shows them before their cutoff', async () => {
  test.setTimeout(900_000);
  await freshInstance();
  const now = Date.now();
  await stack.auditMany([now - 364 * DAY, now - 200 * DAY, now - 30 * DAY, now - DAY, now].map((t, i) => ({ actorId: w.admin.id, action: 'gate.r.keep', target: `k${i}`, at: new Date(t) })));
  const keptIds = await idsOf('gate.r.keep');
  assert.equal(keptIds.length, 5);
  await stack.stopServer();
  await stack.startServer();
  await delay(2000);
  assert.deepEqual(await idsOf('gate.r.keep'), keptIds, 'a restart deleted rows inside the window');
  const wire = await w.list({ action: 'gate.r.keep', limit: 200 });
  assert.equal(wire.status, 200, `the Activity list after a restart: ${wire.status}`);
  assert.deepEqual((wire.body.items as { id: string }[]).map((i) => i.id), (await stack.auditOracle(`action = 'gate.r.keep'`)).map((r) => r.id), 'the list differs from the stored rows');
});

test('[R03] a cleanup that fails at startup does not stop the server or the Activity list', async () => {
  test.setTimeout(900_000);
  await freshInstance();
  await stack.stopServer();
  await stack.audit({ actorId: null, action: 'gate.r.blocked', target: 'old', at: new Date(Date.now() - 500 * DAY) });
  await stack.sql(`CREATE OR REPLACE FUNCTION gate_block_audit_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'gate: audit_log delete refused'; END $$`);
  await stack.sql('CREATE TRIGGER gate_block_audit_delete BEFORE DELETE ON audit_log FOR EACH STATEMENT EXECUTE FUNCTION gate_block_audit_delete()');

  try {
    await stack.startServer();
    await delay(5000);
    assert.equal((await fetch(`${w.base}/api/health`, { signal: AbortSignal.timeout(3000) })).status, 200, 'the server stopped after a failed cleanup');
    const wire = await w.list({ action: 'gate.r.blocked' });
    assert.equal(wire.status, 200, `the Activity list after a failed cleanup: ${wire.status}`);
    assert.equal(wire.body.items.length, 1, 'the row that could not be deleted is still listed');
  } finally {
    await stack.sql('DROP TRIGGER IF EXISTS gate_block_audit_delete ON audit_log');
  }

  // With the block gone, the next startup removes the row: a failed attempt did not turn cleanup off for good.
  await stack.stopServer();
  await stack.startServer();
  await until(async () => (await idsOf('gate.r.blocked')).length === 0, 90_000, 'the row survived the next startup');
});
