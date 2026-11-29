// psql-like lock holders and the observations that prove an interleaving: who waits for whom
// (`pg_blocking_pids`), which row a waiter queues on (`pg_locks`, locktype tuple), which backend holds
// a row lock (`pgrowlocks`), and which replica owns a backend (`application_name`).

import assert from 'node:assert/strict';
import pg from 'pg';

/** A session that took row locks and keeps its transaction open until `release()` (ROLLBACK). */
export class Hold {
  private done = false;
  private constructor(readonly client: pg.Client, readonly pid: number, readonly ctids: string[], readonly label: string) {}
  static async open(url: string, label: string, select: string, params: unknown[]) {
    const client = new pg.Client({ connectionString: url, application_name: 'pi-holder' });
    client.on('error', () => { /* the database may be paused or gone at cleanup */ });
    await client.connect();
    await client.query('BEGIN');
    const pid = (await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid as number;
    const rows = (await client.query(select, params)).rows as Array<{ ctid: string }>;
    assert.ok(rows.length > 0, `hold ${label}: the row to lock does not exist`);

    return new Hold(client, pid, rows.map((r) => r.ctid), label);
  }
  get ctid() { return this.ctids[0]; }
  async release() {
    if (this.done) return;
    this.done = true;

    try { await this.client.query('ROLLBACK'); } catch { /* connection already ended */ }

    await this.client.end().catch(() => undefined);
  }
}

export interface Backend { pid: number; app: string; state: string | null; waitType: string | null; xid: string | null; query: string; blockers: number[]; xactStart: Date | null }

const BACKEND_SQL = `SELECT a.pid, a.application_name AS app, a.state, a.wait_event_type AS "waitType", a.backend_xid::text AS xid,
  left(a.query, 160) AS query, pg_blocking_pids(a.pid) AS blockers, a.xact_start AS "xactStart"
  FROM pg_stat_activity a WHERE a.datname = current_database() AND a.pid <> pg_backend_pid()`;

export async function backends(pool: pg.Pool, where = 'true', params: unknown[] = []): Promise<Backend[]> {
  return (await pool.query(`${BACKEND_SQL} AND (${where}) ORDER BY a.pid`, params)).rows as Backend[];
}

/** Backends that wait, directly, for a lock the session `pid` holds. */
export function blockedBy(pool: pg.Pool, pid: number) {
  return backends(pool, '$1 = ANY(pg_blocking_pids(a.pid))', [pid]);
}

/** The tuple locks a backend holds while it queues for a row: the row it waits on, as `relation (page,tuple)`. */
export async function queuedRows(pool: pg.Pool, pid: number): Promise<string[]> {
  const rows = (await pool.query(
    `SELECT c.relname || ' (' || l.page || ',' || l.tuple || ')' AS row FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
      WHERE l.pid = $1 AND l.locktype = 'tuple' AND l.granted`, [pid])).rows as Array<{ row: string }>;

  return rows.map((r) => r.row);
}

/** Backends and lock modes on one row, from `pgrowlocks`. */
export async function rowLockers(pool: pg.Pool, table: 'page_content' | 'pages_index' | 'page_links', ctid: string) {
  const rows = (await pool.query(`SELECT modes, pids FROM pgrowlocks('${table}') WHERE locked_row::text = $1`, [ctid])).rows as Array<{ modes: string[]; pids: number[] }>;

  return { pids: rows.flatMap((r) => r.pids ?? []), modes: rows.flatMap((r) => r.modes ?? []) };
}

export async function ctidOf(pool: pg.Pool, table: 'page_content' | 'pages_index', pageId: string) {
  const col = table === 'page_content' ? 'page_id' : 'id';

  return (await pool.query(`SELECT ctid::text AS ctid FROM ${table} WHERE ${col} = $1`, [pageId])).rows[0]?.ctid as string | undefined;
}

export const describe = (b: Backend) => `pid ${b.pid} ${b.app || '(no app name)'} ${b.state}/${b.waitType ?? '-'} xid=${b.xid ?? '-'} blockedBy=[${b.blockers}] "${b.query.replace(/\s+/g, ' ')}"`;
