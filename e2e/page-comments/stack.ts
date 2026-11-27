// Disposable stack for the page comments gate: PostgreSQL 17 and Redis 7 in a
// new Compose project, and the repository server (`server/index.ts`) as a
// child process. The stack refuses occupied ports, an existing `data/` and an
// existing `.env`, and removes everything it started on close. `restart()`
// stops the server and starts it again on the same database (F08).

import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { randomBytes, randomUUID } from 'node:crypto';

export const ROOT = path.resolve(import.meta.dirname, '../..');

export const DATA = path.join(ROOT, 'data');

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

export const SCIM_TOKEN = 'comments-gate-local-scim-only';

// Distinct from the other gates (4870-4994, 5094-5998, 6379-6798, 8088-8311).
/** The machine can be heavily loaded: a cold `tsx server/index.ts` start has taken minutes. */
const START_TIMEOUT_MS = 600_000;

export const PORTS = { server: 5340, postgres: 5840, redis: 6740 };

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
    .replaceAll(ROOT, '<repository>')
    .replaceAll(SCIM_TOKEN, '[redacted]')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

export class Stack {
  readonly project = `sotai-comments-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  readonly base = `http://127.0.0.1:${PORTS.server}`;
  private compose: string[];
  private password = randomBytes(24).toString('base64url');
  private server: ChildProcess | undefined;
  private composeStarted = false;
  private ownData = false;
  private log: fs.WriteStream | undefined;
  serverPids: number[] = [];
  startMs: number[] = [];

  constructor(readonly logFile: string) {
    this.compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/page-comments/compose.yaml')];
  }
  private composeEnv() {
    return {
      ...process.env,
      COMMENTS_GATE_DATABASE_PASSWORD: this.password,
      COMMENTS_GATE_PG_PORT: String(PORTS.postgres),
      COMMENTS_GATE_REDIS_PORT: String(PORTS.redis),
    };
  }
  databaseUrl() {
    const url = new URL(`postgresql://127.0.0.1:${PORTS.postgres}/comments_gate`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }
  async open() {
    assert.ok(!fs.existsSync(DATA), 'data/ already exists; the gate needs a clean worktree');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the gate refuses to read local credentials');

    for (const port of Object.values(PORTS)) await freePort(port);
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
    this.log = fs.createWriteStream(this.logFile);
    this.ownData = true;
    this.composeStarted = true;

    try {
      execFileSync('docker', [...this.compose, 'up', '-d', '--wait', '--wait-timeout', '120'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 180_000,
        env: this.composeEnv(),
      });
    } catch (error) {
      const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : String(error);
      throw new Error(`private Compose startup failed: ${redact(stderr.replaceAll(this.password, '[redacted]'))}`);
    }

    await this.start();
  }
  private async start() {
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(PORTS.server),
      PUBLIC_URL: this.base,
      SOTAI_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      SOTAI_SESSION_TTL_SECONDS: '3600',
      SOTAI_SCIM_TOKEN: SCIM_TOKEN,
      DATABASE_URL: this.databaseUrl(),
      REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`,
      SOTAI_SECRET: 'comments-gate-local-fixture-only-32-bytes-minimum',
      SENTRY_DSN: '',
      SENTRY_AUTH_TOKEN: '',
      POSTHOG_API_KEY: '',
    };

    const begin = Date.now();
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    this.server = child;

    if (child.pid) this.serverPids.push(child.pid);
    this.log?.write(`START pid=${child.pid}\n`);

    for (const stream of [child.stdout, child.stderr]) {
      stream?.setEncoding('utf8');
      stream?.on('data', (chunk: string) => this.log?.write(redact(chunk.replaceAll(this.password, '[redacted]'))));
    }

    const deadline = Date.now() + START_TIMEOUT_MS;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see the server log`);

      try {
        if ((await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) {
          this.startMs.push(Date.now() - begin);

          return;
        }
      } catch {
        /* not listening yet */
      }

      await delay(250);
    }

    throw new Error(`server start timed out after ${START_TIMEOUT_MS / 1000} s; see the server log`);
  }
  async stopServer() {
    const child = this.server;
    this.server = undefined;

    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');

      if (!(await exited(child, 15_000))) {
        child.kill('SIGKILL');
        await exited(child, 3000);
      }
    }
  }
  /** Stop the server with SIGTERM and start it again on the same database and Redis. */
  async restart() {
    await this.stopServer();
    await this.start();
  }
  async close() {
    await this.stopServer();

    if (this.composeStarted) {
      this.composeStarted = false;
      execFileSync('docker', [...this.compose, 'down', '--volumes', '--remove-orphans'], { stdio: 'ignore', timeout: 90_000, env: this.composeEnv() });
    }

    if (this.ownData) {
      fs.rmSync(DATA, { recursive: true, force: true });
      this.ownData = false;
    }

    if (this.log) await new Promise<void>((resolve) => this.log!.end(resolve));
  }
}
