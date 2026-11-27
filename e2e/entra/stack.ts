// Disposable stack for the Entra gate: PostgreSQL 17 and Redis 7 in a new Compose
// project, the repository server as a child process, and a second server on the
// same database (a second pod). `instance()` gives an empty instance: a new
// database, an empty data/ and a flushed Redis. Same isolation rules as
// e2e/onboarding: busy ports, an existing data/ or .env are refused.

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { APP_ID, ISSUER, SECRET, TENANT, GRAPH } from './fakeEntra.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const DATA = path.join(ROOT, 'data');

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

export const SCIM_TOKEN = 'entra-gate-scim-fixture-token';

// Distinct from every other gate (4870-4994, 5094-5998, 6379-6730, 8088-8311).
export const PORTS = { server: 5330, second: 5331, postgres: 5830, redis: 6730 };

export type Env = Record<string, string | null>;

export async function freePort(port: number) {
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

export class Stack {
  readonly project = `sotai-entra-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  readonly base = `http://127.0.0.1:${PORTS.server}`;
  readonly secondBase = `http://127.0.0.1:${PORTS.second}`;
  private compose: string[];
  private password = randomBytes(24).toString('base64url');
  private servers = new Map<number, ChildProcess>();
  private composeStarted = false;
  private ownData = false;
  private database = 'entra_gate';
  private databases = 0;
  private lastEnv: Env = {};
  logFile = '';
  serverPids: number[] = [];

  constructor(readonly folder: string) {
    this.compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/entra/compose.yaml')];
  }
  private composeEnv() {
    return {
      ...process.env,
      ENTRA_GATE_DATABASE_PASSWORD: this.password,
      ENTRA_GATE_PG_PORT: String(PORTS.postgres),
      ENTRA_GATE_REDIS_PORT: String(PORTS.redis),
    };
  }
  private docker(args: string[], timeout = 60_000) {
    return execFileSync('docker', [...this.compose, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout, env: this.composeEnv() });
  }
  async open() {
    assert.ok(!fs.existsSync(DATA), 'data/ already exists; the gate needs a clean worktree');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the gate refuses to read local credentials');

    for (const port of Object.values(PORTS)) await freePort(port);
    fs.mkdirSync(this.folder, { recursive: true });
    this.composeStarted = true;

    try {
      this.docker(['up', '-d', '--wait', '--wait-timeout', '120'], 180_000);
    } catch (error) {
      const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : String(error);
      throw new Error(`private Compose startup failed: ${stderr.replaceAll(this.password, '[redacted]')}`);
    }
  }
  databaseUrl(name = this.database) {
    const url = new URL(`postgresql://127.0.0.1:${PORTS.postgres}/${name}`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }
  /** Stop every server and start one on an empty instance. `env` overrides the defaults; `null` removes a variable. */
  async instance(label: string, env: Env = {}) {
    await this.stopAll();
    this.database = `entra_${++this.databases}`;
    this.docker(['exec', '-T', 'postgres', 'createdb', '-U', 'gate', this.database]);
    this.docker(['exec', '-T', 'redis', 'redis-cli', 'FLUSHALL']);

    if (this.ownData) fs.rmSync(DATA, { recursive: true, force: true });
    fs.mkdirSync(DATA, { recursive: true });
    this.ownData = true;
    this.lastEnv = env;
    this.logFile = path.join(this.folder, `server-${label.replace(/[^a-z0-9-]+/gi, '-')}.txt`);
    fs.writeFileSync(this.logFile, `INSTANCE ${label} database=${this.database}\n`);
    await this.start(PORTS.server, env);
  }
  /** A second server on the same database, as a second pod would be. */
  async startSecond(env: Env = {}) {
    await this.start(PORTS.second, { ...this.lastEnv, ...env });
  }
  /** Restart the first server on the current database with other settings. */
  async restart(env: Env = {}) {
    await this.stopAll();
    this.lastEnv = env;
    await this.start(PORTS.server, env);
  }
  log() {
    return fs.readFileSync(this.logFile, 'utf8');
  }

  private async start(port: number, extra: Env) {
    const base: Record<string, string | undefined> = {
      PATH: process.env.PATH,
      HOME: path.join(DATA, 'gate-home'),
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(port),
      PUBLIC_URL: this.base,
      SOTAI_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      SOTAI_SESSION_TTL_SECONDS: '3600',
      SOTAI_SCIM_TOKEN: SCIM_TOKEN,
      ENTRA_TENANT_ID: TENANT,
      ENTRA_CLIENT_ID: APP_ID,
      ENTRA_CLIENT_SECRET: SECRET,
      ENTRA_ISSUER: ISSUER,
      ENTRA_GRAPH_URL: GRAPH,
      ENTRA_SYNC_INTERVAL_MINUTES: '0',
      DATABASE_URL: this.databaseUrl(),
      REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`,
      SOTAI_SECRET: 'entra-gate-local-fixture-only-32-bytes-minimum',
      SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
      POSTHOG_API_KEY: '',
    };

    const env: Record<string, string> = {};

    for (const [k, v] of Object.entries({ ...base, ...extra })) if (v !== null && v !== undefined) env[k] = v;
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    this.servers.set(port, child);

    if (child.pid) this.serverPids.push(child.pid);

    for (const stream of [child.stdout, child.stderr])
      createInterface({ input: stream, crlfDelay: Infinity }).on('line', (line) =>
        fs.appendFileSync(this.logFile, `[${port}] ${line.replaceAll(this.password, '[redacted]')}\n`),
      );
    const deadline = Date.now() + 180_000;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see ${path.basename(this.logFile)}`);

      try {
        if ((await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) return;
      } catch {
        /* not listening yet */
      }

      await delay(250);
    }

    throw new Error('server start timed out after 180 s; see the server log');
  }
  async stopAll() {
    const children = [...this.servers.values()];
    this.servers.clear();

    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGTERM');

        if (!(await exited(child, 10_000))) {
          child.kill('SIGKILL');
          assert.ok(await exited(child, 3000), `owned server ${child.pid} did not stop`);
        }
      }
    }
  }
  async close() {
    await this.stopAll();

    if (this.composeStarted) {
      execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: this.composeEnv() });
      this.composeStarted = false;
      const left = execFileSync('docker', ['ps', '-aq', '--filter', `label=com.docker.compose.project=${this.project}`], { encoding: 'utf8' }).trim();
      assert.equal(left, '', 'owned containers remain after cleanup');
    }

    if (this.ownData) {
      fs.rmSync(DATA, { recursive: true, force: true });
      this.ownData = false;
    }
  }
}
