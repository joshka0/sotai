/**
 * PostgreSQL connection pool + query helpers. Lazy singleton: getPool()
 * reads DATABASE_URL (and the optional DB_SCHEMA test override) the first
 * time it's actually needed, not at module-import time, so a test file can
 * set process.env.DB_SCHEMA before its first query and get an isolated
 * per-run schema (CREATE SCHEMA test_xxx + this pool's search_path) without
 * this module needing to know anything about tests.
 */
import { Client, Pool, type PoolClient } from 'pg';
import { loadEnv } from '../env.js';
import { transactionClient } from '../authorization/store.js';
import { personalTransactionClient } from './personalTransaction.js';
import { commitRunWrite, inRunWrites, toolStatementBounds } from './runWrites.js';
import { inSqlTransaction, sqlTransactionClient } from './transactionContext.js';
import { admitCredentialWrite } from '../auth/writeAdmission.js';
import { currentWriteCredential } from '../auth/writeCredential.js';

export function activeTransactionClient(): PoolClient | undefined {
  return transactionClient() ?? personalTransactionClient() ?? sqlTransactionClient();
}

let pool: Pool | undefined;

/** Every client the pool has handed out and that is not back: shutdown closes their connections when its budget ends. */
const handedOut = new Set<PoolClient>();

let clientsClosed = false;

/**
 * Closes a client's socket at once. Its query in flight fails; a pool client's owner releases it, which removes it
 * from the pool. pg's own client.end() only half-closes and waits for a server that may not answer; the socket is
 * pg's Connection.stream, which its public types do not name.
 */
export function closeConnection(client: Client | PoolClient, reason: Error): void {
  (client as unknown as { connection: { stream: { destroy(error?: Error): void } } }).connection.stream.destroy(reason);
}

/**
 * Shutdown, when its budget for admitted requests and the collab flush is over: closes the connection of every client
 * the pool has handed out, and of every client it hands out from now on (one still connecting arrives closed, so its
 * owner fails before BEGIN). Postgres rolls back each open transaction; a COMMIT already sent may still have
 * committed. pool.end() then waits only for owners to release what failed.
 */
export function closeHandedOutClients(reason: Error): void {
  clientsClosed = true;

  for (const client of handedOut) closeConnection(client, reason);
}

function connectionOptions(): string | undefined {
  const schema = process.env.DB_SCHEMA;

  return schema ? `-c search_path=${schema},public` : undefined;
}

export function getPool(): Pool {
  if (!pool) {
    loadEnv();
    const connectionString = process.env.DATABASE_URL;

    if (!connectionString) throw new Error('DATABASE_URL is not set (check .env)');
    // No caller waits forever for a connection (ADR 0026 runtime contract).
    pool = new Pool({ connectionString, options: connectionOptions(), connectionTimeoutMillis: 5_000 });
    // A client that loses its connection emits 'error': on itself while a caller
    // holds it, and also on the pool while it is idle. With no listener Node
    // turns that into an uncaught exception and the process exits. A Postgres
    // outage or a terminated backend must not take the server down (failure F1;
    // the flush retries with capped backoff, rule 14; ADR 0026 runtime contract).
    // The holder sees the error on its query, and pg-pool destroys the client
    // when it is released.
    pool.on('connect', (client) => {
      client.on('error', (err) => {
        // eslint-disable-next-line no-console
        console.error('[db] client connection lost (the server keeps running):', err.message);
      });
    });
    // The client's own listener above logs the error of an idle client too.
    pool.on('error', () => undefined);
    pool.on('acquire', (client) => {
      if (clientsClosed) closeConnection(client, new Error('server shutdown: the pool hands out no more clients'));
      else handedOut.add(client);
    });
    pool.on('release', (_err: Error | undefined, client: PoolClient) => handedOut.delete(client));
  }

  return pool;
}

/**
 * A connection of its own, OUTSIDE the pool, for LISTEN: a listener holds its
 * connection for the life of the process, and a pooled connection that never
 * comes back would silently shrink the pool by one. Same database, same
 * search_path (the DB_SCHEMA override) as the pool, so `current_schema()` on it
 * answers the same as on any query the app runs. The caller connects it and
 * owns its errors.
 */
export function newListenClient(): Client {
  loadEnv();
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) throw new Error('DATABASE_URL is not set (check .env)');

  return new Client({ connectionString, options: connectionOptions(), keepAlive: true, keepAliveInitialDelayMillis: 30_000, connectionTimeoutMillis: 10_000 });
}

/** A statement that looks like a read; toolQuery makes PostgreSQL enforce it. */
const SELECT_STATEMENT = /^\s*SELECT\b/i;

function readOnlyStatement(text: string): boolean {
  const identity = currentWriteCredential()?.identity;
  const readOnlyCredential = identity && identity.kind !== 'session' && !identity.scopes?.includes('write');

  return SELECT_STATEMENT.test(text) || Boolean(readOnlyCredential);
}

async function commitSqlWrite(client: PoolClient, readOnly: boolean): Promise<void> {
  const result = await commitRunWrite(() => client.query('COMMIT'), readOnly);

  if (result.command !== 'COMMIT') throw new Error('SQL transaction did not commit');
}

/**
 * One autocommit statement of a tool call, as a transaction of its own with the tool statement bounds. A read runs
 * READ ONLY: a function that writes a table, or SELECT INTO, fails instead of writing. NOTIFY is still allowed. Its
 * COMMIT is guarded again: a run aborted while the statement ran rolls it back.
 */
async function toolQuery(text: string, params: unknown[] | undefined, readOnly: boolean) {
  const client = await getPool().connect();

  try {
    await client.query(readOnly ? 'BEGIN READ ONLY' : 'BEGIN');
    await client.query(toolStatementBounds());

    const res = await inSqlTransaction(client, async () => {
      if (!readOnly) await admitCredentialWrite(client);

      return client.query(text, params);
    }, () => commitSqlWrite(client, readOnly));

    return res;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Inside a transaction: one of its statements. Outside one: an autocommit
 * statement. Inside an assistant tool call it is guarded like a COMMIT and
 * bounded (runWrites.ts): a SELECT runs read-only and is not tracked, so a
 * read blocked by a lock never holds the run's end; every other statement is
 * tracked.
 */
export async function query<T extends object = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> {
  const client = activeTransactionClient();
  let res;

  if (client) res = await client.query(text, params);
  else if (inRunWrites()) {
    const readOnly = readOnlyStatement(text);
    res = await commitRunWrite(() => toolQuery(text, params, readOnly), readOnly);
  } else if (currentWriteCredential()?.identity) {
    const transaction = readOnlyStatement(text) ? withReadTransaction : withTransaction;
    res = await transaction(client => client.query(text, params));
  } else res = await getPool().query(text, params);

  return res.rows as T[];
}

let savepointSequence = 0;

/** Keep a recoverable file-index error from aborting the outer domain transaction. */
export async function withSavepoint<T>(fn: () => Promise<T>): Promise<T> {
  const client = activeTransactionClient();

  if (!client) return fn();
  const name = `file_index_${++savepointSequence}`;
  await client.query(`SAVEPOINT ${name}`);

  try {
    const value = await fn();
    await client.query(`RELEASE SAVEPOINT ${name}`);

    return value;
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
    await client.query(`RELEASE SAVEPOINT ${name}`);
    throw error;
  }
}

export async function queryOne<T extends object = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T | undefined> {
  const rows = await query<T>(text, params);

  return rows[0];
}

/**
 * The client of one transaction (ADR 0025 R6). A helper that runs inside a transaction takes it as a required
 * argument and sends every statement through it: a read through the pool would need a second connection while the
 * first one is held.
 */
export type Db = Pick<PoolClient, 'query'>;

/**
 * Runs `fn` inside a BEGIN/COMMIT on one pooled client, ROLLBACK on throw, and also when it runs for an assistant
 * run that has ended (runWrites.ts). It never nests: inside another transaction, pass that transaction's client
 * to the helper instead. A COMMIT that Postgres answers with ROLLBACK (a statement failed and was caught) throws.
 */
export function withTransaction<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  return runTransaction(fn, false);
}

export function withReadTransaction<T>(fn: (db: PoolClient) => Promise<T>): Promise<T> {
  return runTransaction(fn, true);
}

async function runTransaction<T>(fn: (db: PoolClient) => Promise<T>, readOnly: boolean): Promise<T> {
  if (activeTransactionClient()) throw new Error('withTransaction does not nest: pass the open transaction\'s client');
  const client = await getPool().connect();

  try {
    await client.query(readOnly ? 'BEGIN READ ONLY' : 'BEGIN');
    const bounds = toolStatementBounds();

    if (bounds) await client.query(bounds);

    const result = await inSqlTransaction(client, async () => {
      if (!readOnly) await admitCredentialWrite(client);

      return fn(client);
    }, () => commitSqlWrite(client, readOnly));

    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

function redact(url: string): string {
  try {
    const u = new URL(url);

    if (u.password) u.password = '***';

    return u.toString();
  } catch {
    return url;
  }
}

/** Fail-fast connectivity check — call once at boot (DEV-PLAN: "PG unreachable -> fail-fast with a clear hint"). */
export async function ensurePgReachable(): Promise<void> {
  try {
    await getPool().query('SELECT 1');
  } catch (err) {
    const url = process.env.DATABASE_URL ?? '(DATABASE_URL is not set)';
    throw new Error(
      `Cannot reach PostgreSQL at ${redact(url)}. Is it running? Try: docker compose up -d\n` + `Original error: ${(err as Error).message}`,
    );
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}
