import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import { z } from 'zod';
import { until, instant } from './stack.ts';
import { scanLockOracle } from './oracles.ts';
import type { CaseContext } from './case-context.ts';

export function scannerCases(context: CaseContext) {
  const { w, add, peer, asyncWork, oneDelivery, eventCount } = context;
  add('O01.repeat', 'repeated scans retain a single key forever after settlement', async () => {
    const page = await w.baseline();
    const id = (await w.row(page)).id;

    for (let i = 0; i < 5; i++) await w.scan();
    await w.work();
    await w.settled(page, 'delivered');

    for (let i = 0; i < 3; i++) {
      await w.scan();
      await w.work();
    }

    assert.equal((await w.row(page)).id, id);
    assert.equal((await w.sent(page)).length, 1);
  });
  add('O02.concurrent-scans', 'one scanner lock and one key across two replicas', async () => {
    await w.need();
    await w.stack.clock('2026-11-04T06:59:00Z');
    const page = await w.task();
    const replica = await peer();
    await w.stack.clock(instant);
    const blocker = new Client({ connectionString: w.stack.databaseUrl() });
    await blocker.connect();
    let scan: Promise<void> | undefined;

    try {
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE pages_index IN ACCESS EXCLUSIVE MODE');
      scan = w.scan();
      void scan.catch(() => undefined);
      await until(
        async () =>
          Number((await w.db.query("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted AND pid<>pg_backend_pid()")).rows[0].count) > 0,
        'scanner holds advisory lock',
      );
      await w.scan(replica);
      const holders = Number((await w.db.query("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted")).rows[0].count);
      const readers = Number((await w.db.query("SELECT count(*) FROM pg_locks WHERE relation='pages_index'::regclass AND NOT granted")).rows[0].count);
      scanLockOracle(holders, readers);
      w.save('O02-locks.json', { holders, readers });
    } finally {
      await blocker.query('ROLLBACK');
      await blocker.end();

      if (scan) await scan;
    }

    assert.equal((await w.rows(page)).length, 1);
    w.fake.plan('delivered', 'scan-send');
    const sending = asyncWork();

    try {
      await w.sent(page);
      await Promise.all([w.scan(), w.scan(replica)]);
      assert.equal((await w.rows(page)).length, 1);
    } finally {
      w.fake.release('scan-send');
      await sending;
    }
  });
  add('O03.re-date', 'old key drops; new due day creates a new key', async () => {
    const page = await w.baseline();
    const old = await w.row(page);
    await w.change(page, { due: '2026-11-05' });
    await w.work();
    await w.settled(page, 'dropped');
    assert.equal(eventCount(), 0);
    await w.stack.clock('2026-11-05T07:00:00Z');
    await w.scan();
    await w.work();
    const rows = await w.rows(page);
    assert.equal(rows.length, 2);
    assert.equal(rows.find((r) => r.id === old.id)?.status, 'dropped');
    assert.equal(rows.find((r) => r.due_date === '2026-11-05')?.status, 'delivered');
    assert.equal((await w.sent(page)).length, 1);
  });
  add('O04.disabled', 'empty service URL leaves scanner and worker idle', async () => {
    // The enabled control prevents absent jobs from passing a negative-only test.
    await oneDelivery();
    await w.reset();
    const disabled = await w.stack.restart({ AGENT_SERVICE_URL: '' });

    try {
      const page = await w.task();

      for (const ms of [300000, 30000]) for (const i of w.stack.live()) await w.stack.command(i, 'tick', { ms });
      assert.deepEqual(await w.rows(page), []);
      assert.equal(eventCount(), 0);
      const file = path.join(w.folder, 'sql.jsonl');

      const queries = fs.existsSync(file)
        ? fs
            .readFileSync(file, 'utf8')
            .trim()
            .split('\n')
            .filter(Boolean)
            .map((line) => z.object({ pid: z.number() }).parse(JSON.parse(line)))
        : [];

      assert.ok(!queries.some((query) => query.pid === disabled.child.pid), 'disabled instance never queries the reminder outbox');
    } finally {
      await w.stack.restart();
    }
  });
}
