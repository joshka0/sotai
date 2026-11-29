/**
 * MT42/MT43: a finalization permit lives as long as its dedicated connection.
 * When Postgres ends that connection, it frees the advisory locks at once. The
 * guarded work must then stop, and its fence must refuse a publication, even
 * though another holder can already take the permit. Real PG.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestSchema } from '../db/testSchema.js';
import { getPool } from '../db/pool.js';
import { TRANSFER_PERMIT_PROBE_COUNT, TRANSFER_PERMIT_PROBE_IDLE_MS, TRANSFER_PERMIT_PROBE_INTERVAL_MS, TRANSFER_UPLOAD_PERMIT_NAMESPACE } from './limits.js';
import { withFinalizationPermits } from './permits.js';

async function holderOf(uploadId: string): Promise<number | null> {
  const row = await getPool().query<{ pid: number }>(
    `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND classid = $1 AND objid = hashtext($2)::oid AND objsubid = 2 AND granted`,
    [TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId],
  );

  return row.rows[0]?.pid ?? null;
}

async function eventually(check: () => Promise<boolean>): Promise<void> {
  const until = Date.now() + 5000;

  while (!(await check())) {
    if (Date.now() > until) throw new Error('condition not reached');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('finalization permit lifetime', () => {
  let teardown: () => Promise<void>;
  beforeAll(async () => {
    teardown = await setUpTestSchema();
  });
  afterAll(async () => teardown());

  it('stops and fences the guarded work when the permit connection is lost', async () => {
    const uploadId = `lost-${Date.now()}`;
    const other = await getPool().connect();

    try {
      const outcome = withFinalizationPermits(uploadId, async (permit) => {
        const pid = await holderOf(uploadId);
        expect(pid).not.toBeNull();
        await getPool().query('SELECT pg_terminate_backend($1)', [pid]);
        // Postgres freed the permit: a later finalizer can take it.
        await eventually(
          async () =>
            (await other.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1, hashtext($2)) AS ok', [TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId])).rows[0]
              .ok,
        );
        await eventually(async () => permit.signal.aborted);
        await permit.fence();

        return 'published';
      });

      await expect(outcome).rejects.toThrow(/permit/);
    } finally {
      await other.query('SELECT pg_advisory_unlock_all()');
      other.release();
    }
  });

  it('sets the keepalive window on the permit session', async () => {
    const settings = await withFinalizationPermits(
      `keepalive-${Date.now()}`,
      async (permit) =>
        (await permit.read<{ name: string; setting: string }>("SELECT name, setting FROM pg_settings WHERE name LIKE 'tcp_keepalives_%' ORDER BY name", []))
          .rows,
    );

    expect(settings).toEqual([
      { name: 'tcp_keepalives_count', setting: String(TRANSFER_PERMIT_PROBE_COUNT) },
      { name: 'tcp_keepalives_idle', setting: String(TRANSFER_PERMIT_PROBE_IDLE_MS / 1000) },
      { name: 'tcp_keepalives_interval', setting: String(TRANSFER_PERMIT_PROBE_INTERVAL_MS / 1000) },
    ]);
  });

  it('treats a read that stalls past the probe interval as a lost permit', async () => {
    const uploadId = `stall-${Date.now()}`;
    const started = Date.now();

    const outcome = withFinalizationPermits(uploadId, async (permit) => {
      await permit.read('SELECT pg_sleep(60)', []);

      return 'published';
    });

    await expect(outcome).rejects.toThrow(/permit/);
    expect(Date.now() - started).toBeLessThan(TRANSFER_PERMIT_PROBE_INTERVAL_MS + 3000);
    // The stalled connection was destroyed, so Postgres freed its locks.
    await eventually(async () => (await holderOf(uploadId)) === null);
  }, 20_000);

  it('lets a fence pass while the permit is held', async () => {
    const uploadId = `held-${Date.now()}`;
    await expect(
      withFinalizationPermits(uploadId, async (permit) => {
        await permit.fence();

        return 'published';
      }),
    ).resolves.toBe('published');
    expect(await holderOf(uploadId)).toBeNull();
  });
});
