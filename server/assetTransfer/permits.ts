/**
 * Finalization permits: session advisory locks on one dedicated database
 * connection, taken without waiting and before any chunk is read. One permit
 * per upload, then one of TRANSFER_ASSEMBLY_SLOTS instance-wide slots. They bound
 * concurrent file assembly across replicas.
 *
 * A permit lives exactly as long as its connection: when Postgres ends that
 * backend, it frees both locks at once, and another finalizer may take them.
 * So the guarded work reads its chunks on the permit connection, and the work
 * stops when the connection reports an error or its end, when a read stalls
 * past one probe interval, or when TRANSFER_PERMIT_PROBE_COUNT probes in a row
 * miss: a silent partition is detected within IDLE + INTERVAL * COUNT (MT42
 * amendment). The session's TCP keepalive uses the same values, so Postgres
 * frees the locks of a vanished holder within a matching bound; during a
 * running query, client_connection_check_interval lets it notice a closed socket. The work calls
 * `fence` last in its publishing transaction. The fence
 * proves under the authorization queue that this backend still holds both
 * locks; every later publication of the upload queues behind that commit.
 */
import type { PoolClient, QueryConfig, QueryResult, QueryResultRow } from 'pg';
import { getPool, query } from '../db/pool.js';
import {
  TRANSFER_ASSEMBLY_SLOTS, TRANSFER_PERMIT_PROBE_COUNT, TRANSFER_PERMIT_PROBE_IDLE_MS, TRANSFER_PERMIT_PROBE_INTERVAL_MS,
  TRANSFER_SLOT_PERMIT_NAMESPACE, TRANSFER_UPLOAD_PERMIT_NAMESPACE,
} from './limits.js';

export class PermitLost extends Error {
  constructor() { super('the finalization permit connection was lost'); }
}

export interface Permit {
  /** Aborted when the permit connection fails or ends: Postgres has freed both locks. */
  readonly signal: AbortSignal;
  /** A read on the permit connection. A read that takes longer than one probe interval loses the permit. */
  read<R extends QueryResultRow>(text: string, params: unknown[]): Promise<QueryResult<R>>;
  /** Fails unless this permit's backend still holds both locks. Call it last in the publishing transaction. */
  fence(): Promise<void>;
}

/**
 * Runs `work` while this process holds both permits, or answers 'busy' without
 * running it. The connection is unlocked and returned in `finally`; when it was
 * lost or unlocking fails, it is destroyed instead, so no locked connection
 * reaches the pool. An error of `work` after the loss becomes PermitLost.
 */
export async function withFinalizationPermits<A>(uploadId: string, work: (permit: Permit) => Promise<A>): Promise<A | 'busy'> {
  const client: PoolClient = await getPool().connect();
  const lost = new AbortController();
  const done = new AbortController();
  const onLost = () => lost.abort(new PermitLost());
  client.on('error', onLost);
  client.on('end', onLost);

  try {
    const acquire = async (namespace: number, key: number | string, hashed: boolean): Promise<boolean> =>
      (await client.query<{ ok: boolean }>(`SELECT pg_try_advisory_lock($1, ${hashed ? 'hashtext($2)' : '$2::int'}) AS ok`, [namespace, key])).rows[0].ok;

    // The upload permit is one exclusive lock: at most one assembly per upload.
    if (!(await acquire(TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId, true))) return 'busy';
    let slot = 0;

    for (let n = 1; n <= TRANSFER_ASSEMBLY_SLOTS && slot === 0; n++) if (await acquire(TRANSFER_SLOT_PERMIT_NAMESPACE, n, false)) slot = n;

    if (slot === 0) return 'busy';
    const pid = (await client.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await client.query(`SET tcp_keepalives_idle = ${TRANSFER_PERMIT_PROBE_IDLE_MS / 1000}; SET tcp_keepalives_interval = ${TRANSFER_PERMIT_PROBE_INTERVAL_MS / 1000}; SET tcp_keepalives_count = ${TRANSFER_PERMIT_PROBE_COUNT}; SET client_connection_check_interval = ${TRANSFER_PERMIT_PROBE_INTERVAL_MS}`);

    // pg reads query_timeout per query (pg/lib/client.js); @types/pg declares it on the client config only.
    const timed = <R extends QueryResultRow>(text: string, values: unknown[]) => {
      const config: QueryConfig & { query_timeout: number } = { text, values, query_timeout: TRANSFER_PERMIT_PROBE_INTERVAL_MS };

      return client.query<R>(config);
    };

    void probe(timed, lost, done.signal);

    const permit: Permit = {
      signal: lost.signal,
      read: async (text, params) => {
        lost.signal.throwIfAborted();

        try {
          return await timed(text, params);
        } catch (error) {
          onLost();
          throw error;
        }
      },
      fence: async () => {
        lost.signal.throwIfAborted();

        const held = await query<{ count: number }>(`SELECT count(*)::int AS count FROM pg_locks WHERE locktype = 'advisory' AND pid = $1 AND granted AND objsubid = 2
          AND ((classid = $2 AND objid = hashtext($3)::oid) OR (classid = $4 AND objid = $5::int::oid))`,
          [pid, TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId, TRANSFER_SLOT_PERMIT_NAMESPACE, slot]);

        if (held[0].count !== 2) throw new PermitLost();
      },
    };

    try {
      return await work(permit);
    } catch (error) {
      throw lost.signal.aborted ? new PermitLost() : error;
    }
  } finally {
    done.abort();
    client.off('error', onLost);
    client.off('end', onLost);

    if (lost.signal.aborted) client.release(new PermitLost());
    else {
      try {
        await client.query('SELECT pg_advisory_unlock_all()');
        client.release();
      } catch (error) {
        client.release(error instanceof Error ? error : new Error('advisory unlock failed'));
      }
    }
  }
}

const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
});

/** Probes the permit connection until `done`: COUNT missed probes in a row lose the permit. */
async function probe(timed: (text: string, params: unknown[]) => Promise<unknown>, lost: AbortController, done: AbortSignal): Promise<void> {
  await sleep(TRANSFER_PERMIT_PROBE_IDLE_MS, done);
  let missed = 0;

  while (!done.aborted && !lost.signal.aborted) {
    const started = Date.now();
    missed = await timed('SELECT 1', []).then(() => 0, () => missed + 1);

    if (missed >= TRANSFER_PERMIT_PROBE_COUNT) lost.abort(new PermitLost());
    await sleep(Math.max(0, started + TRANSFER_PERMIT_PROBE_INTERVAL_MS - Date.now()), done);
  }
}
