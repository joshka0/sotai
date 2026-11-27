/**
 * Audit retention against real PostgreSQL (admin Activity failure list R01, R02, R03, R05). Only the interval
 * timer and the clock are faked: setTimeout stays real because pg's connection timeout uses it.
 *
 * Run: DATABASE_URL=postgres://... npx vitest run server/activity/retention.test.ts
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '../db/pool.js';
import { setUpTestSchema } from '../db/testSchema.js';
import { AuditRetention, deleteExpiredAudit } from './retention.js';
import { auditRetentionCutoff } from './rules.pure.js';

const DAY = 86_400_000;

const originalTz = process.env.TZ;

let tearDown: () => Promise<void>;

beforeAll(async () => { tearDown = await setUpTestSchema(); });

afterAll(async () => { await tearDown(); });

beforeEach(async () => { await query('TRUNCATE audit_log'); });

afterEach(async () => {
  vi.useRealTimers();

  if (originalTz === undefined) delete process.env.TZ;
  else process.env.TZ = originalTz;
});

const seed = (action: string, atMs: number) =>
  query('INSERT INTO audit_log (action, at) VALUES ($1, $2::timestamptz)', [action, new Date(atMs).toISOString()]);

const actions = async () => (await query<{ action: string }>('SELECT action FROM audit_log ORDER BY action')).map(r => r.action);

const logger = () => ({ error: vi.fn() });

const fakeClock = (nowMs: number) => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(nowMs);
};

/** Waits (in real time) until the DB holds exactly these actions. Fake timers are not advanced. */
async function expectActionsSoon(expected: string[]) {
  let last: string[] = [];

  for (let i = 0; i < 400; i++) {
    last = await actions();

    if (JSON.stringify(last) === JSON.stringify(expected)) return;
    await new Promise(resolve => setImmediate(resolve));
  }

  expect(last).toEqual(expected);
}

/** Holds audit_log so that every DELETE queues behind it; release() lets them run. */
async function holdAuditLog() {
  const { getPool } = await import('../db/pool.js');
  const client = await getPool().connect();
  await client.query('BEGIN');
  await client.query('LOCK TABLE audit_log IN ACCESS EXCLUSIVE MODE');
  let released = false;

  return {
    /** Safe to call twice: a failing test must still free the lock in its `finally`, or the run hangs. */
    release: async () => { if (released) return; released = true; await client.query('ROLLBACK'); client.release(); },
  };
}

const queuedDeletes = async () => Number((await query<{ n: string }>(
  `SELECT count(*) AS n FROM pg_stat_activity
    WHERE datname = current_database() AND pid <> pg_backend_pid()
      AND state = 'active' AND wait_event_type = 'Lock' AND query LIKE 'DELETE FROM audit_log%'`,
))[0]!.n);

async function waitForQueuedDeletes(n: number) {
  for (let i = 0; i < 400; i++) {
    if (await queuedDeletes() === n) return;
    await new Promise(resolve => setImmediate(resolve));
  }

  expect(await queuedDeletes()).toBe(n);
}

describe('R01: deleteExpiredAudit keeps a row at the cutoff and deletes one millisecond older', () => {
  const nows = [
    ['an ordinary day', Date.UTC(2026, 10, 9, 14, 30, 15, 123)],
    ['across a leap day', Date.UTC(2024, 2, 1)],
    ['across a US daylight-saving start', Date.UTC(2026, 2, 8, 12)],
    ['across a European daylight-saving end', Date.UTC(2026, 9, 25, 1)],
  ] as const;

  const zones = ['UTC', 'America/New_York', 'Pacific/Auckland'];

  for (const [name, now] of nows) {
    for (const zone of zones) {
      it(`R01: ${name}, server in ${zone}`, async () => {
        process.env.TZ = zone;
        const cutoff = auditRetentionCutoff(now);
        await seed('older_by_1ms', cutoff - 1);
        await seed('at_cutoff', cutoff);
        await seed('newer_by_1ms', cutoff + 1);
        await seed('recent', now - DAY);
        await seed('two_years_old', now - 730 * DAY);

        await deleteExpiredAudit(now);

        expect(await actions()).toEqual(['at_cutoff', 'newer_by_1ms', 'recent']);
      });
    }
  }

  it('R01: a second run with the same clock deletes nothing more', async () => {
    const now = Date.UTC(2026, 10, 9, 14, 30);
    await seed('at_cutoff', auditRetentionCutoff(now));
    await seed('older_by_1ms', auditRetentionCutoff(now) - 1);
    await deleteExpiredAudit(now);
    await deleteExpiredAudit(now);
    expect(await actions()).toEqual(['at_cutoff']);
  });

  it('R03: audit rows inserted while cleanup runs all survive', async () => {
    const now = Date.UTC(2026, 10, 9, 14, 30);
    await seed('expired', now - 400 * DAY);
    const inserts = Array.from({ length: 30 }, (_, i) => seed(`fresh_${String(i).padStart(2, '0')}`, now - i * 1000));
    await Promise.all([deleteExpiredAudit(now), ...inserts]);
    const left = await actions();
    expect(left).toHaveLength(30);
    expect(left).not.toContain('expired');
  });
});

describe('R02: AuditRetention cleans at startup and every 24 hours, without any request', () => {
  const t0 = Date.UTC(2026, 10, 9, 14, 30);

  it('R02: start() deletes rows that are already expired', async () => {
    fakeClock(t0);
    await seed('expired_long_ago', t0 - 900 * DAY);
    await seed('older_by_1ms', auditRetentionCutoff(t0) - 1);
    await seed('at_cutoff', auditRetentionCutoff(t0));
    const retention = new AuditRetention(logger());
    await retention.start();
    await retention.stop();
    expect(await actions()).toEqual(['at_cutoff']);
  });

  it('R02: a row that expires later is deleted on the tick 24 hours after start, not before', async () => {
    fakeClock(t0);
    // Not expired at start; expired by one millisecond once the clock has moved a day.
    await seed('expires_on_day_1', t0 - 364 * DAY - 1);
    await seed('expires_on_day_2', t0 - 363 * DAY - 1);
    const retention = new AuditRetention(logger());
    await retention.start();
    expect(await actions()).toEqual(['expires_on_day_1', 'expires_on_day_2']);

    await vi.advanceTimersByTimeAsync(DAY - 1);
    await retention.stop(); // waits for any run in flight
    expect(await actions()).toEqual(['expires_on_day_1', 'expires_on_day_2']);
  });

  it('R02: repeats every 24 hours and keeps repeating', async () => {
    fakeClock(t0);
    await seed('expires_on_day_1', t0 - 364 * DAY - 1);
    await seed('expires_on_day_2', t0 - 363 * DAY - 1);
    await seed('expires_on_day_3', t0 - 362 * DAY - 1);
    await seed('kept', t0 - 361 * DAY);
    const retention = new AuditRetention(logger());
    await retention.start();

    await vi.advanceTimersByTimeAsync(DAY);
    await expectActionsSoon(['expires_on_day_2', 'expires_on_day_3', 'kept']);
    await vi.advanceTimersByTimeAsync(DAY);
    await expectActionsSoon(['expires_on_day_3', 'kept']);
    await vi.advanceTimersByTimeAsync(DAY);
    await expectActionsSoon(['kept']);
    await retention.stop();
  });
});

describe('R03: failed and overlapping cleanup', () => {
  const t0 = Date.UTC(2026, 10, 9, 14, 30);

  it('R03: a failed cleanup does not reject start(), is reported, and the next daily run still happens', async () => {
    fakeClock(t0);
    await seed('expired_after_recovery', t0 - 364 * DAY - 1);
    await query(`CREATE FUNCTION refuse_audit_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit delete refused'; END $$`);
    await query('CREATE TRIGGER refuse_audit_delete BEFORE DELETE ON audit_log FOR EACH STATEMENT EXECUTE FUNCTION refuse_audit_delete()');
    const log = logger();
    const retention = new AuditRetention(log);

    try {
      await expect(retention.start()).resolves.toBeUndefined();
      expect(log.error).toHaveBeenCalledTimes(1);
      expect(await actions()).toEqual(['expired_after_recovery']);

      await query('DROP TRIGGER refuse_audit_delete ON audit_log');
      await vi.advanceTimersByTimeAsync(DAY);
      await retention.stop();
      expect(await actions()).toEqual([]);
      expect(log.error).toHaveBeenCalledTimes(1);
    } finally {
      await retention.stop();
      await query('DROP TRIGGER IF EXISTS refuse_audit_delete ON audit_log');
      await query('DROP FUNCTION IF EXISTS refuse_audit_delete()');
    }
  });

  it('R03: no run starts while one is in progress, and the daily run resumes after it ends', async () => {
    fakeClock(t0);
    await seed('expired_at_start', t0 - 400 * DAY);
    await seed('expires_on_day_4', t0 - 361 * DAY - 1);
    const hold = await holdAuditLog();
    const retention = new AuditRetention(logger());

    try {
      const started = retention.start();
      await waitForQueuedDeletes(1);

      await vi.advanceTimersByTimeAsync(3 * DAY); // three ticks while the first run is still blocked
      await waitForQueuedDeletes(1);
      expect(await queuedDeletes()).toBe(1);

      await hold.release();
      await started;
      expect(await actions()).toEqual(['expires_on_day_4']);

      await vi.advanceTimersByTimeAsync(DAY); // clock is now start + 4 days
      await expectActionsSoon([]);
    } finally {
      await hold.release();
      await retention.stop();
    }
  });
});

describe('R05: the retention timer', () => {
  const t0 = Date.UTC(2026, 10, 9, 14, 30);

  it('R05: stop() leaves no timer and no later cleanup', async () => {
    fakeClock(t0);
    await seed('expires_on_day_1', t0 - 364 * DAY - 1);
    const retention = new AuditRetention(logger());
    await retention.start();
    expect(vi.getTimerCount()).toBe(1);

    await retention.stop();
    expect(vi.getTimerCount()).toBe(0);

    await vi.advanceTimersByTimeAsync(5 * DAY);
    expect(await actions()).toEqual(['expires_on_day_1']);
  });

  it('R05: start() twice leaves exactly one timer', async () => {
    fakeClock(t0);
    const retention = new AuditRetention(logger());
    await retention.start();
    await retention.start();
    expect(vi.getTimerCount()).toBe(1);
    await retention.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('R05: concurrent start() calls leave exactly one timer', async () => {
    fakeClock(t0);
    const retention = new AuditRetention(logger());
    await Promise.all([retention.start(), retention.start(), retention.start()]);
    expect(vi.getTimerCount()).toBe(1);
    await retention.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('R05: a restart after stop() never leaves more than one timer', async () => {
    fakeClock(t0);
    const retention = new AuditRetention(logger());
    await retention.start();
    await retention.stop();
    await retention.start();
    await retention.start();
    expect(vi.getTimerCount()).toBeLessThanOrEqual(1);
    await retention.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('R05: stop() resolves only after the delete in flight has finished', async () => {
    fakeClock(t0);
    await seed('expired', t0 - 400 * DAY);
    const hold = await holdAuditLog();
    const retention = new AuditRetention(logger());

    try {
      void retention.start();
      await waitForQueuedDeletes(1);
      let stopped = false;
      const stopping = retention.stop().then(() => { stopped = true; });
      expect(vi.getTimerCount()).toBe(0);
      await new Promise(resolve => setImmediate(resolve));
      expect(stopped).toBe(false);

      await hold.release();
      await stopping;
      expect(await actions()).toEqual([]);
    } finally {
      await hold.release();
      await retention.stop();
    }
  });
});
