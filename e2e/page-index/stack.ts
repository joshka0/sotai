// Disposable stack for the page-index gate: PostgreSQL 17 and Redis 7 in a new Compose project, and
// up to two server replicas (`server/index.ts`) on that one database. Each replica sets PGAPPNAME, so
// `pg_stat_activity` shows which replica owns a backend. The stack refuses occupied ports and an existing
// `.env`, and removes everything it started on close.
//
// `PAGE_INDEX_SERVER_ROOT` points at another checkout of the repository (its `server/index.ts` runs
// with that checkout as the working directory). The default is this repository.

import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes, randomUUID } from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const SERVER_ROOT = path.resolve(process.env.PAGE_INDEX_SERVER_ROOT ?? ROOT);

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

export const PORTS = { servers: [5370, 5371], postgres: 5870, redis: 6770 };

const START_TIMEOUT_MS = 600_000;

async function freePort(port: number) {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', () => reject(new Error(`port ${port} is in use; the gate does not stop its owner`)));
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve()));
  });
}

async function exited(child: ChildProcess, ms: number) {
  if (child.exitCode !== null || child.signalCode !== null) return true;

  return Promise.race([once(child, 'exit').then(() => true), delay(ms).then(() => false)]);
}

export function redact(text: string) {
  return text
    .replaceAll(SERVER_ROOT, '<server-root>')
    .replaceAll(ROOT, '<repository>')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

export class Replica {
  child?: ChildProcess;
  pids: number[] = [];
  startMs: number[] = [];
  constructor(
    readonly index: number,
    readonly logFile: string,
  ) {}
  get port() {
    return PORTS.servers[this.index];
  }
  get base() {
    return `http://127.0.0.1:${this.port}`;
  }
  get appName() {
    return `pi-r${this.index}`;
  }
  get running() {
    return !!this.child && this.child.exitCode === null && this.child.signalCode === null;
  }
  get pid() {
    return this.child?.pid;
  }
}

export class Stack {
  readonly project = `sotai-page-index-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  readonly replicas: Replica[];
  private compose: string[];
  private password = randomBytes(24).toString('base64url');
  private composeStarted = false;
  private ownData = false;
  paused = false;
  private readonly data = path.join(SERVER_ROOT, 'data');

  constructor(readonly folder: string) {
    this.compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/page-index/compose.yaml')];
    this.replicas = PORTS.servers.map((_, i) => new Replica(i, path.join(folder, `server-r${i}.txt`)));
  }
  get base() {
    return this.replicas[0].base;
  }
  private composeEnv() {
    return {
      ...process.env,
      PAGE_INDEX_GATE_DATABASE_PASSWORD: this.password,
      PAGE_INDEX_GATE_PG_PORT: String(PORTS.postgres),
      PAGE_INDEX_GATE_REDIS_PORT: String(PORTS.redis),
    };
  }
  databaseUrl(database = 'page_index_gate') {
    const url = new URL(`postgresql://127.0.0.1:${PORTS.postgres}/${database}`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }
  private docker(args: string[], timeout = 60_000) {
    return execFileSync('docker', args, { stdio: ['ignore', 'pipe', 'pipe'], timeout, env: this.composeEnv(), encoding: 'utf8' });
  }
  pgContainer() {
    return this.docker([...this.compose, 'ps', '-q', 'postgres']).trim();
  }

  async open() {
    assert.ok(fs.existsSync(path.join(SERVER_ROOT, 'server/index.ts')), `PAGE_INDEX_SERVER_ROOT has no server/index.ts: ${SERVER_ROOT}`);
    assert.ok(!fs.existsSync(path.join(SERVER_ROOT, '.env')), '.env exists; the gate refuses to read local credentials');

    for (const port of [...PORTS.servers, PORTS.postgres, PORTS.redis]) await freePort(port);
    fs.mkdirSync(this.folder, { recursive: true });
    this.ownData = !fs.existsSync(this.data);
    this.composeStarted = true;

    try {
      this.docker([...this.compose, 'up', '-d', '--wait', '--wait-timeout', '120'], 180_000);
    } catch (error) {
      const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : String(error);
      throw new Error(`private Compose startup failed: ${redact(stderr.replaceAll(this.password, '[redacted]'))}`);
    }

    // Row-lock observation (`pgrowlocks`) is gate instrumentation in the gate's own database.
    this.docker(['exec', this.pgContainer(), 'psql', '-U', 'gate', '-d', 'page_index_gate', '-c', 'CREATE EXTENSION IF NOT EXISTS pgrowlocks']);
    await this.start(0);
  }
  /** `docker exec <db> psql`, for the statements the case files quote. */
  psql(sql: string) {
    return this.docker(['exec', this.pgContainer(), 'psql', '-U', 'gate', '-d', 'page_index_gate', '-tA', '-c', sql]);
  }
  pause() {
    this.docker(['pause', this.pgContainer()]);
    this.paused = true;
  }
  unpause() {
    if (this.paused) {
      this.docker(['unpause', this.pgContainer()]);
      this.paused = false;
    }
  }
  /** Postgres log lines since the ISO time. */
  pgLogSince(iso: string) {
    // Postgres logs to stderr, which `docker logs` passes on to its own stderr: read both.
    const run = spawnSync('docker', ['logs', '--since', iso, this.pgContainer()], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    assert.equal(run.status, 0, `docker logs failed: ${run.stderr.slice(0, 200)}`);

    return `${run.stdout}\n${run.stderr}`;
  }
  /** Server log text of every replica from the byte offsets taken by `logMark`. */
  logMark() {
    return this.replicas.map((r) => (fs.existsSync(r.logFile) ? fs.statSync(r.logFile).size : 0));
  }
  logsSince(mark: number[]) {
    return this.replicas.map((r, i) => (fs.existsSync(r.logFile) ? fs.readFileSync(r.logFile).subarray(mark[i]).toString('utf8') : '')).join('\n');
  }

  /** `root` and `database` run a replica from another checkout or on another database of the same Postgres (the migration case). */
  async start(index: number, opts: { root?: string; database?: string } = {}) {
    const replica = this.replicas[index];
    assert.ok(!replica.running, `replica ${index} already runs`);

    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(replica.port),
      PUBLIC_URL: replica.base,
      FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      FOLIO_SESSION_TTL_SECONDS: '3600',
      DATABASE_URL: this.databaseUrl(opts.database),
      REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`,
      PGAPPNAME: replica.appName,
      FOLIO_SECRET: 'page-index-gate-local-fixture-only-32-bytes-minimum',
      SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
      POSTHOG_API_KEY: '',
    };

    const begin = Date.now();
    const log = fs.createWriteStream(replica.logFile, { flags: 'a' });
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: opts.root ?? SERVER_ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    replica.child = child;

    if (child.pid) replica.pids.push(child.pid);
    log.write(`START pid=${child.pid}\n`);

    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8');
      stream?.on('data', (chunk: string) => log.write(redact(chunk.replaceAll(this.password, '[redacted]'))));
    }

    child.once('exit', (code, signal) => log.end(`EXIT code=${code} signal=${signal}\n`));
    const deadline = Date.now() + START_TIMEOUT_MS;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`replica ${index} exited during startup (${child.exitCode ?? child.signalCode}); see its log`);

      try {
        if ((await fetch(`${replica.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) {
          replica.startMs.push(Date.now() - begin);

          return;
        }
      } catch {
        /* not listening yet */
      }

      await delay(250);
    }

    throw new Error(`replica ${index} start timed out after ${START_TIMEOUT_MS / 1000} s`);
  }
  /** SIGKILL: the process dies with no shutdown code. Resolves when it has exited. */
  async kill(index: number) {
    const child = this.replicas[index].child;
    assert.ok(child && this.replicas[index].running, `replica ${index} is not running`);
    child.kill('SIGKILL');
    await exited(child, 10_000);
  }
  /** SIGTERM, then SIGKILL after `graceMs`. Answers the milliseconds until exit and whether SIGKILL was needed. */
  async stop(index: number, graceMs = 30_000) {
    const replica = this.replicas[index];
    const child = replica.child;

    if (!child || !replica.running) return { ms: 0, killed: false };
    const begin = Date.now();
    child.kill('SIGTERM');
    let killed = false;

    if (!(await exited(child, graceMs))) {
      killed = true;
      child.kill('SIGKILL');
      await exited(child, 5000);
    }

    return { ms: Date.now() - begin, killed };
  }
  async close() {
    for (const r of this.replicas) await this.stop(r.index, 20_000);

    try {
      this.unpause();
    } catch {
      /* container already gone */
    }

    if (this.composeStarted) {
      this.composeStarted = false;
      execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: this.composeEnv() });
    }

    if (this.ownData) {
      fs.rmSync(this.data, { recursive: true, force: true });
      this.ownData = false;
    }
  }
}
