// One disposable Sotai stack for the live-session and scale gates:
// PostgreSQL 17 and Redis 7 in a new Compose project, and the repository
// server (`server/index.ts`) as a child process. The stack refuses occupied
// ports, an existing `data/` and an existing `.env`, and removes everything
// it started on close. Same isolation rules as `e2e/auth/run.ts`.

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

export interface Ports {
  server: number;
  postgres: number;
  redis: number;
}

// Defaults avoid the ports of e2e/auth and e2e/authz-http (4880-4884, 5480, 6380, 8088).
export const DEFAULT_PORTS: Ports = { server: 5298, postgres: 5898, redis: 6798 };

export function portsFromEnv(): Ports {
  const n = (name: string, fallback: number) => (process.env[name] ? Number(process.env[name]) : fallback);

  return {
    server: n('REMOVAL_GATE_SERVER_PORT', DEFAULT_PORTS.server),
    postgres: n('REMOVAL_GATE_PG_PORT', DEFAULT_PORTS.postgres),
    redis: n('REMOVAL_GATE_REDIS_PORT', DEFAULT_PORTS.redis),
  };
}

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
    .replace(/(\/api\/auth\/[^?\s"]+)\?[^"\s]+/g, '$1?[redacted]')
    .replace(/(\/api\/invite\/)[^/\s"?]+/g, '$1[redacted]')
    .replaceAll(ROOT, '<repository>')
    .replace(/("url":\s*"[^"?]*)\?[^"\n]*/g, '$1?[redacted]')
    .replace(/(share=)[^&\s"]+/g, '$1[redacted]')
    .replace(/(Bearer\s+)[^\s"]+/gi, '$1[redacted]')
    .replace(/((?:access_token|refresh_token|client_secret|password|cookie|authorization|token)["']?\s*[:=]\s*["']?)[^\s,"']+/gi, '$1[redacted]');
}

export class Stack {
  readonly project = `sotai-removal-gate-${process.pid}-${randomUUID().slice(0, 8)}`;
  readonly ports: Ports;
  readonly base: string;
  private compose: string[];
  private password = randomBytes(24).toString('base64url');
  private server: ChildProcess | undefined;
  private oidc: ChildProcess | undefined;
  private composeStarted = false;
  private ownData = false;
  private log: fs.WriteStream | undefined;
  serverPids: number[] = [];
  startupMs = 0;

  constructor(
    readonly logFile: string,
    ports = portsFromEnv(),
  ) {
    this.ports = ports;
    this.base = `http://127.0.0.1:${ports.server}`;
    this.compose = ['compose', '-p', this.project, '-f', path.join(ROOT, 'e2e/user-removal/compose.yaml')];
  }

  private composeEnv() {
    return {
      ...process.env,
      REMOVAL_GATE_DATABASE_PASSWORD: this.password,
      REMOVAL_GATE_PG_PORT: String(this.ports.postgres),
      REMOVAL_GATE_REDIS_PORT: String(this.ports.redis),
    };
  }

  async open() {
    assert.ok(!fs.existsSync(DATA), 'data/ already exists; the gate needs a clean worktree');
    assert.ok(!fs.existsSync(path.join(ROOT, '.env')), '.env exists; the gate refuses to read local credentials');

    for (const port of [this.ports.server, this.ports.postgres, this.ports.redis, 8198, 8298]) await freePort(port);
    fs.mkdirSync(path.dirname(this.logFile), { recursive: true });
    this.log = fs.createWriteStream(this.logFile);
    this.ownData = true;
    this.composeStarted = true;
    execFileSync('docker', [...this.compose, 'up', '-d', '--wait', '--wait-timeout', '120'], { stdio: 'ignore', timeout: 180_000, env: this.composeEnv() });
    this.oidc = spawn(process.execPath, ['e2e/user-removal/mock-oidc.mjs'], { cwd: ROOT, stdio: 'ignore' });

    if (this.oidc.pid) this.serverPids.push(this.oidc.pid);
    await this.start();
  }

  databaseUrl() {
    const url = new URL(`postgresql://127.0.0.1:${this.ports.postgres}/live_gate`);
    url.username = 'gate';
    url.password = this.password;

    return url.href;
  }

  private async start() {
    const env = {
      PATH: process.env.PATH,
      HOME: path.join(DATA, 'gate-home'),
      TMPDIR: process.env.TMPDIR,
      NODE_ENV: 'production',
      PORT: String(this.ports.server),
      PUBLIC_URL: this.base,
      SOTAI_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
      SOTAI_SESSION_TTL_SECONDS: '3600',
      SOTAI_SCIM_TOKEN: 'removal-gate-local-scim-only',
      ENTRA_TENANT_ID: 'gate-tenant',
      ENTRA_CLIENT_ID: 'gate-client',
      ENTRA_CLIENT_SECRET: 'local-fixture-client-secret',
      ENTRA_ISSUER: 'http://127.0.0.1:8198',
      DATABASE_URL: this.databaseUrl(),
      REDIS_URL: `redis://127.0.0.1:${this.ports.redis}`,
      SOTAI_SECRET: 'authz-live-gate-local-fixture-only-32-bytes-minimum',
      CURSOR_BACKEND_URL: 'http://127.0.0.1:8298',
      CURSOR_SDK_LOCAL_MODEL_CATALOG_JSON: '[{"id":"auto"}]',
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
      stream?.on('data', (chunk: string) => this.log?.write(redact(chunk)));
    }

    const deadline = Date.now() + 180_000;

    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null)
        throw new Error(`server exited during startup (${child.exitCode ?? child.signalCode}); see the server log`);

      try {
        const r = await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1000) });

        if (r.ok) {
          this.startupMs = Date.now() - begin;

          return;
        }
      } catch {
        // The server has not opened its listener yet.
      }

      await delay(250);
    }

    throw new Error('server start timed out after 180 s; see the server log');
  }

  async close() {
    const child = this.server;
    this.server = undefined;

    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');

      if (!(await exited(child, 8000))) {
        child.kill('SIGKILL');
        await exited(child, 3000);
      }
    }

    if (this.oidc) {
      this.oidc.kill('SIGTERM');
      await exited(this.oidc, 3000);
      this.oidc = undefined;
    }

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
