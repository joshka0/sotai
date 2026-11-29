// Black-box harness of the admin Activity gate: a real server (`server/index.ts`) on a real PostgreSQL
// database that the runner started, spoken to over HTTP, plus direct SQL for what only the database can
// show (audit rows, seeds with a chosen time, row counts). It imports no server module, except the run grant
// signer that mints one credential kind a test cannot get over HTTP.
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { Redis } from 'ioredis';
import { ARTIFACTS, BASE, BOOTSTRAP_EMAIL, PORTS, ROOT } from './env.ts';
import type { World } from './world.ts';

const SERVER_START_MS = 600_000;

const SERVER_SECRET = 'activity-gate-local-fixture-only-32-bytes-minimum';

export const databaseUrl = () => {
  const url = process.env.ACTIVITY_GATE_DATABASE_URL;
  assert.ok(url, 'ACTIVITY_GATE_DATABASE_URL is not set: run this through `npm run gate:admin-activity`');

  return url;
};

const redisUrl = () => `redis://127.0.0.1:${PORTS.redis}`;

export interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  target: string | null;
  meta: Record<string, unknown> | null;
  at: Date;
}

async function assertPortFree(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is occupied; the gate does not stop its owner`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

/** The port the server binds. Only a check of this suite itself moves it, behind a proxy on PORTS.server (see README). */
const serverPort = () => Number(process.env.ACTIVITY_GATE_SERVER_PORT ?? PORTS.server);

const PID_FILE = path.join(ARTIFACTS, 'server.pid');

function readPid(): number | undefined {
  try {
    const n = Number(fs.readFileSync(PID_FILE, 'utf8'));

    return n > 0 ? n : undefined;
  } catch {
    return undefined;
  }
}

function alive(pid: number) {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
}

export const unique = () => randomUUID().slice(0, 8);

export const until = async (check: () => Promise<boolean>, ms: number, label: string) => {
  const deadline = Date.now() + ms;

  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(100);
  }

  assert.fail(`${label} (waited ${ms} ms)`);
};

export function redact(text: string) {
  return text
    .replaceAll(ROOT, '<repository>')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

/** The server of one spec file, on a database that starts empty. */
export class Stack {
  readonly base = BASE;
  readonly pool = new pg.Pool({ connectionString: databaseUrl(), max: 4, allowExitOnIdle: true });
  private server: ChildProcess | undefined;
  startedAt: Date | undefined;
  constructor(readonly label: string) {}

  async resetDatabase() {
    await this.pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    const redis = new Redis(redisUrl(), { lazyConnect: true, maxRetriesPerRequest: 1 });

    try {
      await redis.connect();
      await redis.flushdb();
    } finally {
      redis.disconnect();
    }
  }
  async startServer(extraEnv: Record<string, string> = {}) {
    if (readPid() && alive(readPid()!)) await this.stopServer(); // a server of an earlier worker
    fs.mkdirSync(ARTIFACTS, { recursive: true });
    const logFd = fs.openSync(path.join(ARTIFACTS, `server-${this.label}.log`), 'a');

    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      // A server clock far from UTC: a cutoff or day bound built from local time is wrong here.
      TZ: 'America/Los_Angeles',
      NODE_ENV: 'production',
      PORT: String(serverPort()),
      PUBLIC_URL: BASE,
      ASSET_BACKEND: 'local',
      FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      FOLIO_SESSION_TTL_SECONDS: '3600',
      DATABASE_URL: databaseUrl(),
      REDIS_URL: redisUrl(),
      FOLIO_SECRET: SERVER_SECRET,
      SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
      POSTHOG_API_KEY: '',
      ...extraEnv,
    };

    await assertPortFree(serverPort());
    const spawned = Date.now();
    this.startedAt = new Date(spawned);
    // Detached: Playwright replaces its worker after every failed test, and the server must outlive that worker.
    // The runner (run.ts) stops the server by the pid file when the run ends.
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', logFd, logFd], detached: true });
    child.unref();
    fs.closeSync(logFd);
    this.server = child;
    fs.writeFileSync(PID_FILE, String(child.pid));
    fs.appendFileSync(path.join(ARTIFACTS, `server-${this.label}.log`), `START pid=${child.pid} at=${this.startedAt.toISOString()}\n`);
    const deadline = Date.now() + SERVER_START_MS;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see artifacts/server-${this.label}.log`);

      try {
        if ((await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) return;
      } catch {
        /* not listening yet */
      }

      await delay(250);
    }

    throw new Error(`server start timed out after ${SERVER_START_MS / 1000} s; see artifacts/server-${this.label}.log`);
  }
  /** SIGTERM, then SIGKILL after the 15 s shutdown deadline of server/shutdown.ts. Returns how long the process took to end. */
  async stopServer(): Promise<{ ms: number } | undefined> {
    const pid = readPid();
    this.server = undefined;

    if (!pid) return undefined;

    if (!alive(pid)) {
      fs.rmSync(PID_FILE, { force: true });

      return undefined;
    }

    const begin = Date.now();
    process.kill(pid, 'SIGTERM');

    const ended = async (ms: number) => {
      for (let t = 0; t < ms; t += 100) {
        if (!alive(pid)) return true;
        await delay(100);
      }

      return !alive(pid);
    };

    if (!(await ended(20_000))) {
      process.kill(pid, 'SIGKILL');
      await ended(3000);
    }

    fs.rmSync(PID_FILE, { force: true });

    return { ms: Date.now() - begin };
  }
  async close() {
    await this.pool.end();
  }
  /**
   * The spec file's fixtures. A server that an earlier worker of this file started, with its fixtures, is reused;
   * otherwise any other server is stopped, the database is emptied, the server starts and `build` makes the fixtures.
   */
  async session<T>(world: World, build: () => Promise<T>): Promise<T> {
    const stateFile = path.join(ARTIFACTS, `state-${this.label}.json`);

    if (fs.existsSync(stateFile) && readPid() && alive(readPid()!)) {
      try {
        if ((await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(2000) })).ok) {
          const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
          world.restore(saved.world);

          return saved.fixtures as T;
        }
      } catch {
        /* the server is gone: build again */
      }
    }

    await this.stopServer();
    await this.resetDatabase();
    await this.startServer();
    const fixtures = await build();
    fs.writeFileSync(stateFile, JSON.stringify({ world: world.snapshot(), fixtures }));

    return fixtures;
  }

  // ---- SQL ----------------------------------------------------------------
  async sql<T extends pg.QueryResultRow = any>(text: string, values: unknown[] = []): Promise<T[]> {
    return (await this.pool.query<T>(text, values)).rows;
  }
  /** One seeded audit row. `at` and `id` are chosen by the test; they default to the database's own. */
  async audit(row: {
    actorId?: string | null;
    action: string;
    target?: string | null;
    meta?: Record<string, unknown> | null;
    at?: Date | string;
    id?: string;
  }): Promise<string> {
    const columns = ['actor_id', 'action', 'target', 'meta'];
    const values: unknown[] = [row.actorId ?? null, row.action, row.target ?? null, row.meta ? JSON.stringify(row.meta) : null];

    if (row.at !== undefined) {
      columns.push('at');
      values.push(row.at);
    }

    if (row.id !== undefined) {
      columns.push('id');
      values.push(row.id);
    }

    const rows = await this.sql<{ id: string }>(
      `INSERT INTO audit_log (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id::text AS id`,
      values,
    );

    return rows[0]!.id;
  }
  /** Many seeded rows at once. */
  async auditMany(
    rows: { actorId?: string | null; action: string; target?: string | null; meta?: Record<string, unknown> | null; at: Date | string }[],
  ): Promise<string[]> {
    const ids: string[] = [];

    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const values: unknown[] = [];

      const tuples = chunk.map((r, j) => {
        values.push(r.actorId ?? null, r.action, r.target ?? null, r.meta ? JSON.stringify(r.meta) : null, r.at);

        return `($${j * 5 + 1}, $${j * 5 + 2}, $${j * 5 + 3}, $${j * 5 + 4}, $${j * 5 + 5})`;
      });

      const out = await this.sql<{ id: string }>(
        `INSERT INTO audit_log (actor_id, action, target, meta, at) VALUES ${tuples.join(', ')} RETURNING id::text AS id`,
        values,
      );

      ids.push(...out.map((r) => r.id));
    }

    return ids;
  }
  /** Every audit row in the order that the Activity list promises. */
  async auditOracle(where = 'true', values: unknown[] = []): Promise<AuditRow[]> {
    return this.sql<AuditRow>(
      `SELECT id::text AS id, actor_id, action, target, meta, at FROM audit_log WHERE ${where} ORDER BY at DESC, audit_log.id DESC`,
      values,
    ); // audit_log.id: a bare id would sort by the text alias
  }
  async viewEvents(actorId: string): Promise<AuditRow[]> {
    return this.auditOracle(`action = 'activity.viewed' AND actor_id = $1`, [actorId]);
  }
  async tableCount(table: string) {
    return Number((await this.sql<{ n: string }>(`SELECT count(*) AS n FROM ${table}`))[0]!.n);
  }
}
